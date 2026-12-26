import { Check, Link, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from './Dialog'
import {
  besøksrekkefølge,
  DAGER_STANDARD,
  erPoengløp,
  GRENSE_STANDARD_MIN,
  type Løpsløype,
  MAKSTID_STANDARD_MIN,
  minuttTekst,
  poengregler,
  OPPLASTINGER,
  type Opplasting,
  RADIUS_STANDARD,
  medBrikketider,
  resultatgrupper,
  sammenlign,
  stemplingsposter,
  tidTekst,
  visesFra,
} from '../lib/klokkelop'
import {
  hentBrikketider,
  hentKlokkekartmerke,
  hentKlokkeløp,
  hentArrangørløp,
  type Arrangørløp,
  type KlokkeløpMedResultater,
  lagKlokkeløp,
  type ServerConfig,
  endreKlokkeløp,
  settVisningFra,
  slettKlokkeløp,
} from '../lib/server'
import { erPoengløype, poengsum } from '../lib/etikett'
import type { Course } from '../lib/types'
import {
  type Bibliotekvalg,
  iBiblioteket,
  MAKS_BIBLIOTEKBESKRIVELSE,
  sluttAvDagen,
  somDato,
} from '../lib/bibliotek'

/** Reglene verten setter for en poengløype i løpet, i minutter. */
interface Poengvalg {
  makstid: number
  /** Tomt: den minste postverdien. */
  trekk: number | null
  /** `null`: ingen grense. */
  grense: number | null
}

const POENGVALG_STANDARD: Poengvalg = { makstid: MAKSTID_STANDARD_MIN, trekk: null, grense: GRENSE_STANDARD_MIN }

export interface KlokkelopDialogProps {
  config: ServerConfig
  /** Delingsnøkkelen til arrangementet. */
  kode: string
  /** Standardtittel på et nytt løp. */
  tittel: string
  /** Løypene i versjonen som er i bruk, i løypeorden. */
  løyper: readonly Course[]
  /**
   * Løypa med postene i grader, eller `null` når den ikke kan regnes ut
   * (kartet er ikke georeferert, eller løypa har ingen poster å stemple).
   */
  lagLøype: (løype: Course) => Løpsløype | null
  /**
   * Arrangementet har et løp der løperne kan se kartet: appen skal tegne
   * kartflisene klokkene henter før start (`lib/useKlokkeSynk.ts`).
   */
  onTrengerKart?: () => void
  onClose: () => void
}

const RADIUSER = [10, 15, 20, 25, 30]

const OFFENTLIGHJELP =
  'Offentlige: resultatsida kan ses av alle med koden med en gang, og fra tidspunktet over sporene også. Først da står løpet i løpsarkivet for dem som ikke er logget inn, siden koden der gir postene. Ellers, som er standard for et nytt løp, bare av dem som er logget inn. Resultatene og sporene er personopplysninger om løperne: gjør løpet offentlig bare når de vet det. Løperne kan også holde sitt eget løp privat på klokka: da kommer verken tidene eller sporet hit.'

/** Hva hvert valg for opplasting betyr, under velgeren. */
const OPPLASTINGSHJELP: Record<Opplasting, string> = {
  klubb:
    'På resultatsida kan de som er logget inn i appen, laste opp spor (GPX eller FIT), for seg selv eller andre løpere.',
  eventor:
    'Også løpere fra andre klubber kan laste opp, med brukeren sin i Eventor. Gjelder når tjenesten har Eventor-innlogging.',
  alle: 'Hvem som helst med koden kan laste opp spor på resultatsida, uten å logge inn.',
}

/** Et tidspunkt i ms som verdi i et `datetime-local`-felt, i lokal tid. */
export function somLokalTid(ms: number): string {
  const d = new Date(ms)
  const to = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())}T${to(d.getHours())}:${to(d.getMinutes())}`
}

/** Verdien i et `datetime-local`-felt som ms, eller `null` når det er tomt eller ugyldig. */
export function fraLokalTid(verdi: string): number | null {
  if (!verdi) return null
  const ms = new Date(verdi).getTime()
  return Number.isFinite(ms) ? ms : null
}

const tidspunkt = (ms: number) =>
  new Date(ms).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const DAGER = [1, 3, 7, 14, 30]

/** Om løperne kan se kartet på klokka i løpet, og løpet fortsatt er åpent. */
const trengerKart = (l: KlokkeløpMedResultater) =>
  l.hjelp && (l.utløper >= Date.now() || iBiblioteket(l.bibliotek, Date.now()))

/** Hvor ofte resultatene hentes på nytt mens dialogen er åpen. */
const OPPDATER_MS = 20_000

/**
 * Løp med klokka: verten lager et løp med noen løyper og får en kode på seks
 * sifre. Løperne taster koden i klokkeappen, velger løype på klokka og
 * løper — uten innlogging. Klokka stempler postene selv, og resultatene kommer
 * hit og på resultatsida `/lop/<kode>`. Se lib/klokkelop.ts.
 */
export function KlokkelopDialog({ config, kode, tittel, løyper, lagLøype, onTrengerKart, onClose }: KlokkelopDialogProps) {
  const [løp, setLøp] = useState<KlokkeløpMedResultater[] | null>(null)
  const [nytt, setNytt] = useState<{
    tittel: string
    valgte: Set<string>
    radius: number
    dager: number
    hjelp: boolean
    /** `datetime-local`; tomt: når koden går ut. */
    visningFra: string
    opplasting: Opplasting
    offentlig: boolean
    /** Reglene for hver poengløype, på løype-id. */
    poeng: Record<string, Poengvalg>
  } | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  const [kopiert, setKopiert] = useState<string | null>(null)
  const [åpen, setÅpen] = useState<string | null>(null)
  /** Løpet i Eventor fra arrangørsystemet: hentes første gang et løp åpnes. `undefined`: ikke spurt ennå. */
  const [arrangørløp, setArrangørløp] = useState<Arrangørløp | null | undefined>(undefined)
  useEffect(() => {
    if (åpen === null || arrangørløp !== undefined) return
    let avbrutt = false
    hentArrangørløp(config, kode)
      .then((svar) => !avbrutt && setArrangørløp(svar))
      .catch(() => !avbrutt && setArrangørløp(null))
    return () => {
      avbrutt = true
    }
  }, [åpen, arrangørløp, config, kode])

  /** Om kartflisene til klokkene er på serveren. `null`: ukjent, eller ikke spurt. */
  const [kartKlart, setKartKlart] = useState<boolean | null>(null)
  const onTrengerKartRef = useRef(onTrengerKart)
  useEffect(() => {
    onTrengerKartRef.current = onTrengerKart
  })

  const lesInn = useCallback(async () => {
    const svar = await hentKlokkeløp(config, kode)
    setLøp(svar)
    if (svar.some((l) => trengerKart(l))) {
      onTrengerKartRef.current?.()
      setKartKlart(await hentKlokkekartmerke(config, kode).then((m) => Boolean(m.fv), () => null))
    }
    return svar
  }, [config, kode])

  useEffect(() => {
    let avbrutt = false
    lesInn()
      .then((svar) => {
        if (avbrutt) return
        if (svar.length === 0) {
          setNytt({
            tittel,
            valgte: new Set(løyper.map((l) => l.id)),
            radius: RADIUS_STANDARD,
            dager: DAGER_STANDARD,
            hjelp: true,
            visningFra: '',
            opplasting: 'klubb',
            offentlig: false,
            poeng: {},
          })
        } else {
          setÅpen(svar[0].id)
        }
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    const tikk = setInterval(() => {
      void lesInn().catch(() => {
        // Uten dekning: prøver igjen ved neste tikk.
      })
    }, OPPDATER_MS)
    return () => {
      avbrutt = true
      clearInterval(tikk)
    }
    // Bare ved åpning: tittelen og løypene er standardverdier.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesInn])

  const jobb = async (arbeid: () => Promise<void>) => {
    setJobber(true)
    setFeil(null)
    try {
      await arbeid()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  const lag = () =>
    jobb(async () => {
      if (!nytt) return
      const valgte = løyper.filter((l) => nytt.valgte.has(l.id))
      const bygget = valgte.map((l) => {
        const løype = lagLøype(l)
        if (!løype?.poeng) return { navn: l.name, løype }
        const valg = nytt.poeng[l.id] ?? POENGVALG_STANDARD
        const regler = poengregler(løype.poeng.verdier, {
          makstid: valg.makstid * 60,
          ...(valg.trekk !== null ? { trekk: valg.trekk } : {}),
          grense: valg.grense,
        })
        return { navn: l.name, løype: { ...løype, poeng: regler } }
      })
      const uten = bygget.filter((b) => !b.løype).map((b) => b.navn)
      const med = bygget.flatMap((b) => (b.løype ? [b.løype] : []))
      if (med.length === 0) {
        throw new Error('Fant ikke postene i grader. Er kartet georeferert eller kalibrert?')
      }
      const laget = await lagKlokkeløp(config, kode, {
        tittel: nytt.tittel.trim(),
        radius: nytt.radius,
        dager: nytt.dager,
        løyper: med,
        hjelp: nytt.hjelp,
        visningFra: fraLokalTid(nytt.visningFra),
        opplasting: nytt.opplasting,
        offentlig: nytt.offentlig,
      })
      await lesInn()
      setNytt(null)
      setÅpen(laget.id)
      if (uten.length > 0) setFeil(`Ikke med (uten poster å stemple): ${uten.join(', ')}`)
    })

  const slett = (l: KlokkeløpMedResultater) => {
    if (!confirm(`Slette «${l.tittel}» med resultatene? Koden slutter å virke med en gang.`)) return
    void jobb(async () => {
      await slettKlokkeløp(config, kode, l.id)
      setLøp((før) => (før ?? []).filter((x) => x.id !== l.id))
    })
  }

  const resultatlenke = (l: KlokkeløpMedResultater) => `${config.url.replace(/\/+$/, '')}/lop/${l.kode}`

  const kopier = async (l: KlokkeløpMedResultater) => {
    try {
      await navigator.clipboard.writeText(resultatlenke(l))
      setKopiert(l.id)
      setTimeout(() => setKopiert((k) => (k === l.id ? null : k)), 2000)
    } catch {
      setFeil(`Fikk ikke kopiert. Lenka er ${resultatlenke(l)}`)
    }
  }

  const kanLage = nytt !== null && nytt.tittel.trim().length > 0 && nytt.valgte.size > 0 && !jobber

  return (
    <Dialog
      label="Løp med klokka"
      className="klokkelop-dialog"
      onClose={onClose}
      lukkPåBakgrunn={false}
    >
      <h2>Løp med klokka</h2>
        <p className="hjelp">
          Lag et løp, og gi løperne koden. De taster den i klokkeappen («Løp en løype» i menyen,
          eller START før klokka er koblet), velger løype på klokka og løper. Tida starter i
          starttrekanten og stopper i mål, og klokka stempler posten når den er innenfor
          radiusen, i rekkefølgen løypa har (i en poengløype i den rekkefølgen løperen vil, innen
          makstida). Vil ikke GPS-en, stempler løperen for hånd med LAP
          og så START. Ingen trenger å logge
          inn, og navnet på resultatet er det som står i klokkeappens innstillinger i Garmin
          Connect.
        </p>
        <p className="hjelp">
          Første gang i klokkeappen O-løyper skriver løperen{' '}
          <strong>{config.url.replace(/\/+$/, '')}</strong> under «Serveradresse» i innstillingene
          til appen i Connect IQ på telefonen. Alle løpene i klubben står i{' '}
          <a href={`${config.url.replace(/\/+$/, '')}/lop`} target="_blank" rel="noreferrer">
            løpsarkivet
          </a>
          .
        </p>

        {!løp && !feil && <p className="hjelp">Henter …</p>}

        {løp && løp.length > 0 && (
          <ul className="tilgangsliste gjestelenker klokkelop">
            {løp.map((l) => {
              const iBibl = iBiblioteket(l.bibliotek, Date.now())
              const over = l.utløper < Date.now() && !iBibl
              return (
                <li key={l.id}>
                  <div className="gjestelenke-topp">
                    <div className="gjestelenke-tekst">
                      <strong>{l.tittel}</strong>
                      <span className="passnøkkeltid">
                        {iBibl
                          ? l.bibliotek?.til
                            ? `I treningsbiblioteket til ${new Date(l.bibliotek.til).toLocaleDateString('nb-NO')}`
                            : 'I treningsbiblioteket'
                          : over
                            ? 'Koden er gått ut'
                            : `Åpent til ${new Date(l.utløper).toLocaleDateString('nb-NO')}`}{' '}
                        · {l.radius} m{l.hjelp ? '' : ' · uten hjelp'} · {l.resultater.length}{' '}
                        {l.resultater.length === 1 ? 'løper' : 'løpere'} ·{' '}
                        {visesFra(l) <= Date.now()
                          ? 'kartet og sporene er åpne'
                          : `kartet og sporene fra ${tidspunkt(visesFra(l))}`}
                      </span>
                    </div>
                    <div className="knapperad">
                      <button
                        onClick={() => void kopier(l)}
                        aria-label={`Kopier lenka til resultatene for ${l.tittel}`}
                        title="Kopier lenka til resultatsida"
                      >
                        {kopiert === l.id ? <Check aria-hidden="true" /> : <Link aria-hidden="true" />}
                      </button>
                      <button
                        onClick={() => void jobb(async () => void (await lesInn()))}
                        disabled={jobber}
                        aria-label="Hent resultatene på nytt"
                        title="Hent på nytt"
                      >
                        <RefreshCw aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => slett(l)}
                        disabled={jobber}
                        aria-label={`Slett ${l.tittel}`}
                        title="Slett løpet"
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="klokkelop-kode" aria-label={`Koden er ${l.kode}`}>
                    {l.kode}
                  </p>
                  {kartKlart !== null && trengerKart(l) && (
                    <p className="hjelp">
                      {kartKlart
                        ? 'Kartet er klart til klokkene. De henter det over telefonen når løypa velges.'
                        : 'Kartet til klokkene er ikke lastet opp ennå. La appen stå åpen, så tegner den det og sender det.'}
                    </p>
                  )}
                  <button className="liten" onClick={() => setÅpen(åpen === l.id ? null : l.id)}>
                    {åpen === l.id ? 'Skjul resultatene' : 'Vis resultatene'}
                  </button>
                  {åpen === l.id && (
                    <Bibliotekfelt
                      løp={l}
                      jobber={jobber}
                      onSett={(bibliotek) =>
                        void jobb(async () => {
                          const ny = await endreKlokkeløp(config, kode, l.id, { bibliotek })
                          setLøp((før) =>
                            (før ?? []).map((x) =>
                              x.id === l.id ? { ...x, bibliotek: ny.bibliotek, offentlig: ny.offentlig } : x,
                            ),
                          )
                        })
                      }
                    />
                  )}
                  {åpen === l.id && (
                    <Visningsfelt
                      løp={l}
                      jobber={jobber}
                      onSett={(visningFra) =>
                        void jobb(async () => {
                          const ny = await settVisningFra(config, kode, l.id, visningFra)
                          setLøp((før) =>
                            (før ?? []).map((x) => (x.id === l.id ? { ...x, visningFra: ny.visningFra } : x)),
                          )
                        })
                      }
                    />
                  )}
                  {åpen === l.id && (
                    <div className="felt">
                      <label className="avkryss">
                        <input
                          type="checkbox"
                          checked={l.offentlig !== false}
                          disabled={jobber}
                          onChange={(e) => {
                            const offentlig = e.target.checked
                            void jobb(async () => {
                              const ny = await endreKlokkeløp(config, kode, l.id, { offentlig })
                              setLøp((før) =>
                                (før ?? []).map((x) => (x.id === l.id ? { ...x, offentlig: ny.offentlig } : x)),
                              )
                            })
                          }}
                        />
                        Resultatene og sporene er offentlige
                      </label>
                      <p className="hjelp">{OFFENTLIGHJELP}</p>
                    </div>
                  )}
                  {åpen === l.id && (
                    <div className="felt">
                      <label htmlFor={`opplasting-${l.id}`}>Hvem kan laste opp spor</label>
                      <select
                        id={`opplasting-${l.id}`}
                        value={l.opplasting ?? 'klubb'}
                        disabled={jobber}
                        onChange={(e) => {
                          const verdi = e.target.value as Opplasting
                          void jobb(async () => {
                            const ny = await endreKlokkeløp(config, kode, l.id, { opplasting: verdi })
                            setLøp((før) =>
                              (før ?? []).map((x) => (x.id === l.id ? { ...x, opplasting: ny.opplasting } : x)),
                            )
                          })
                        }}
                      >
                        {OPPLASTINGER.map((o) => (
                          <option key={o.verdi} value={o.verdi}>
                            {o.navn}
                          </option>
                        ))}
                      </select>
                      <p className="hjelp">{OPPLASTINGSHJELP[l.opplasting ?? 'klubb']}</p>
                    </div>
                  )}
                  {åpen === l.id && (
                    <Brikkefelt
                      løp={l}
                      arrangørløp={arrangørløp}
                      jobber={jobber}
                      onHent={(eventorId) =>
                        void jobb(async () => {
                          const ny = await hentBrikketider(config, kode, l.id, eventorId)
                          setLøp((før) => (før ?? []).map((x) => (x.id === l.id ? ny : x)))
                        })
                      }
                    />
                  )}
                  {åpen === l.id && <Resultater løp={l} />}
                </li>
              )
            })}
          </ul>
        )}

        {nytt ? (
          <div className="kort" style={{ marginTop: 'var(--rom-2)' }}>
            <h3 style={{ marginTop: 0 }}>Nytt løp</h3>
            <div className="felt">
              <label htmlFor="klokkelop-tittel">Navn</label>
              <input
                id="klokkelop-tittel"
                type="text"
                value={nytt.tittel}
                maxLength={80}
                onChange={(e) => setNytt({ ...nytt, tittel: e.target.value })}
              />
            </div>
            <fieldset className="gjestelenke-løyper">
              <legend>Løyper</legend>
              {løyper.length === 0 && <p className="hjelp">Arrangementet har ingen løyper ennå.</p>}
              {løyper.map((l) => (
                <label key={l.id} className="avkryss">
                  <input
                    type="checkbox"
                    checked={nytt.valgte.has(l.id)}
                    onChange={(e) => {
                      const valgte = new Set(nytt.valgte)
                      if (e.target.checked) valgte.add(l.id)
                      else valgte.delete(l.id)
                      setNytt({ ...nytt, valgte })
                    }}
                  />
                  {l.name}
                  {erPoengløype(l) && <span className="hjelp"> · poengløype, {poengsum(l)} p</span>}
                </label>
              ))}
              {løyper
                .filter((l) => erPoengløype(l) && nytt.valgte.has(l.id))
                .map((l) => {
                  const valg = nytt.poeng[l.id] ?? POENGVALG_STANDARD
                  const sett = (endring: Partial<Poengvalg>) =>
                    setNytt({ ...nytt, poeng: { ...nytt.poeng, [l.id]: { ...valg, ...endring } } })
                  const minste = Math.min(...Object.values(l.poeng ?? {}).filter((p) => p > 0), Infinity)
                  return (
                    <div key={`poeng-${l.id}`} className="klokkelop-poeng" data-omvisning="klokkelop-poeng">
                      <strong>{l.name}</strong>
                      <label>
                        Makstid
                        <input
                          type="number"
                          min={5}
                          max={600}
                          value={valg.makstid}
                          onChange={(e) => sett({ makstid: Math.max(1, Number(e.target.value) || MAKSTID_STANDARD_MIN) })}
                        />
                        min
                      </label>
                      <label>
                        Trekk
                        <input
                          type="number"
                          min={0}
                          placeholder={String(Number.isFinite(minste) ? minste : 1)}
                          value={valg.trekk ?? ''}
                          onChange={(e) => sett({ trekk: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
                        />
                        p per påbegynte minutt over
                      </label>
                      <label>
                        Teller ikke etter
                        <input
                          type="number"
                          min={0}
                          placeholder="ingen grense"
                          value={valg.grense ?? ''}
                          onChange={(e) => sett({ grense: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
                        />
                        min over
                      </label>
                    </div>
                  )
                })}
              {løyper.some((l) => erPoengløype(l) && nytt.valgte.has(l.id)) && (
                <p className="hjelp">
                  Poengløyper løpes som poengorientering: klokka stempler postene i den rekkefølgen
                  løperen vil, og viser hvor lang tid som er igjen. Poengene er de som står på postene
                  i løypa. Den som kommer for sent i mål, får trukket poeng for hvert påbegynte minutt
                  (tomt: den minste postverdien), og over grensen teller ikke resultatet. Flest poeng
                  vinner; ved likt vinner den raskeste.
                </p>
              )}
            </fieldset>
            <div className="felt">
              <label htmlFor="klokkelop-radius">Stempler innenfor</label>
              <select
                id="klokkelop-radius"
                value={nytt.radius}
                onChange={(e) => setNytt({ ...nytt, radius: Number(e.target.value) })}
              >
                {RADIUSER.map((r) => (
                  <option key={r} value={r}>
                    {r} meter
                  </option>
                ))}
              </select>
              <p className="hjelp">
                GPS-en på klokka bommer gjerne 5–15 meter i skog. For tett gir poster som ikke
                stempler; for vidt stempler før du er der.
              </p>
            </div>
            <div className="felt">
              <label htmlFor="klokkelop-dager">Koden virker i</label>
              <select
                id="klokkelop-dager"
                value={nytt.dager}
                onChange={(e) => setNytt({ ...nytt, dager: Number(e.target.value) })}
              >
                {DAGER.map((d) => (
                  <option key={d} value={d}>
                    {d === 1 ? '1 dag' : `${d} dager`}
                  </option>
                ))}
              </select>
            </div>
            <div className="felt">
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={nytt.hjelp}
                  onChange={(e) => setNytt({ ...nytt, hjelp: e.target.checked })}
                />
                Løperne kan få hjelp på klokka
              </label>
              <p className="hjelp">
                «Vis vei» (pil og avstand) og kartet i menyen på klokka. Strekkene der løperen så på
                dem, merkes med † og teller ikke når beste strekk regnes ut.
              </p>
            </div>
            <div className="felt">
              <label htmlFor="klokkelop-visning">Kartet og sporene kan ses fra</label>
              <input
                id="klokkelop-visning"
                type="datetime-local"
                value={nytt.visningFra}
                onChange={(e) => setNytt({ ...nytt, visningFra: e.target.value })}
              />
              <p className="hjelp">
                Da får resultatsida «Se sporene», som viser løypene i kartet og spiller av sporene.
                Tomt: når koden går ut, så kartet ikke slipper ut mens noen ennå ikke har løpt.
              </p>
            </div>
            <div className="felt">
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={nytt.offentlig}
                  onChange={(e) => setNytt({ ...nytt, offentlig: e.target.checked })}
                />
                Resultatene og sporene er offentlige
              </label>
              <p className="hjelp">{OFFENTLIGHJELP}</p>
            </div>
            <div className="felt">
              <label htmlFor="klokkelop-opplasting">Hvem kan laste opp spor</label>
              <select
                id="klokkelop-opplasting"
                value={nytt.opplasting}
                onChange={(e) => setNytt({ ...nytt, opplasting: e.target.value as Opplasting })}
              >
                {OPPLASTINGER.map((o) => (
                  <option key={o.verdi} value={o.verdi}>
                    {o.navn}
                  </option>
                ))}
              </select>
              <p className="hjelp">{OPPLASTINGSHJELP[nytt.opplasting]}</p>
            </div>
            <div className="knapperad">
              <button className="primar" disabled={!kanLage} onClick={() => void lag()}>
                Lag løpet
              </button>
              {løp && løp.length > 0 && (
                <button onClick={() => setNytt(null)} disabled={jobber}>
                  Avbryt
                </button>
              )}
            </div>
          </div>
        ) : (
          løp && (
            <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
              <button
                onClick={() =>
                  setNytt({
                    tittel,
                    valgte: new Set(løyper.map((l) => l.id)),
                    radius: RADIUS_STANDARD,
                    dager: DAGER_STANDARD,
                    hjelp: true,
                    visningFra: '',
                    opplasting: 'klubb',
                    offentlig: false,
                    poeng: {},
                  })
                }
              >
                Nytt løp …
              </button>
            </div>
          )
        )}

        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" onClick={onClose}>
            Ferdig
          </button>
        </div>
    </Dialog>
  )
}

/**
 * Treningsbiblioteket (lib/bibliotek.ts): å legge løpet ut for klubben, med
 * en beskrivelse, eller ta det ut igjen.
 */
export function Bibliotekfelt({
  løp,
  jobber,
  onSett,
}: {
  løp: Pick<KlokkeløpMedResultater, 'id' | 'bibliotek'>
  jobber: boolean
  onSett: (bibliotek: Bibliotekvalg | null) => void
}) {
  const [tekst, setTekst] = useState(løp.bibliotek?.beskrivelse ?? '')
  const [dato, setDato] = useState(somDato(løp.bibliotek?.til))
  useEffect(() => setTekst(løp.bibliotek?.beskrivelse ?? ''), [løp.bibliotek?.beskrivelse])
  useEffect(() => setDato(somDato(løp.bibliotek?.til)), [løp.bibliotek?.til])
  const inne = Boolean(løp.bibliotek)
  const til = sluttAvDagen(dato)
  const passert = til !== null && til <= Date.now()
  const uendret =
    tekst.trim() === (løp.bibliotek?.beskrivelse ?? '') && (til ?? null) === (løp.bibliotek?.til ?? null)
  const ute = inne && !iBiblioteket(løp.bibliotek, Date.now())
  return (
    <div className="felt">
      <label htmlFor={`bibliotek-${løp.id}`}>Treningsbiblioteket</label>
      <textarea
        id={`bibliotek-${løp.id}`}
        rows={3}
        maxLength={MAKS_BIBLIOTEKBESKRIVELSE}
        value={tekst}
        placeholder="Hvor starten er, hva treningen øver på, om noe i terrenget er verdt å vite …"
        onChange={(e) => setTekst(e.target.value)}
      />
      <label htmlFor={`bibliotek-til-${løp.id}`}>Sluttdato (valgfritt)</label>
      <div className="knapperad">
        <input
          id={`bibliotek-til-${løp.id}`}
          type="date"
          value={dato}
          min={somDato(Date.now())}
          onChange={(e) => setDato(e.target.value)}
        />
        {dato && (
          <button type="button" disabled={jobber} onClick={() => setDato('')}>
            Uten sluttdato
          </button>
        )}
      </div>
      <div className="knapperad">
        {inne ? (
          <>
            <button
              disabled={jobber || uendret || passert}
              onClick={() => onSett({ beskrivelse: tekst, til })}
            >
              Lagre
            </button>
            <button disabled={jobber} onClick={() => onSett(null)}>
              Ta ut av biblioteket
            </button>
          </>
        ) : (
          <button
            className="primar"
            disabled={jobber || passert}
            onClick={() => onSett({ beskrivelse: tekst, til })}
          >
            Legg i treningsbiblioteket
          </button>
        )}
      </div>
      <p className="hjelp">
        {passert
          ? 'Sluttdatoen er passert. Velg en senere dato, eller ingen.'
          : ute
            ? 'Sluttdatoen er passert: treningen står ikke lenger i biblioteket, og koden slipper ingen inn. Velg en ny dato og lagre for å legge den ut igjen.'
            : inne
              ? `Klubben ser treningen under «Treningsbiblioteket» på startsida, skriver ut løypene og løper med koden når det passer. Koden går ikke ut ${
                  løp.bibliotek?.til ? `før sluttdatoen; etter den forsvinner treningen fra biblioteket` : 'så lenge treningen ligger der'
                }.`
              : 'Legg løpet ut for klubben: alle som er logget inn, ser det på startsida, skriver ut løypene og løper med koden når det passer. Koden går da ikke ut, og resultatene og sporene blir bare for innloggede. Med en sluttdato forsvinner treningen fra biblioteket og koden stenger etter den dagen; uten står den til du tar den ut.'}
      </p>
    </div>
  )
}

/** Når kartet og sporene kan ses av alle med koden, og knapper for å flytte det. */
function Visningsfelt({
  løp,
  jobber,
  onSett,
}: {
  løp: KlokkeløpMedResultater
  jobber: boolean
  onSett: (visningFra: number | null) => void
}) {
  const [verdi, setVerdi] = useState(somLokalTid(visesFra(løp)))
  useEffect(() => setVerdi(somLokalTid(visesFra(løp))), [løp.visningFra, løp.utløper, løp.bibliotek]) // eslint-disable-line react-hooks/exhaustive-deps
  const åpent = visesFra(løp) <= Date.now()
  return (
    <div className="felt">
      <label htmlFor={`visning-${løp.id}`}>Kartet og sporene kan ses fra</label>
      <div className="knapperad">
        <input
          id={`visning-${løp.id}`}
          type="datetime-local"
          value={verdi}
          onChange={(e) => setVerdi(e.target.value)}
        />
        <button
          disabled={jobber || fraLokalTid(verdi) === null || fraLokalTid(verdi) === visesFra(løp)}
          onClick={() => onSett(fraLokalTid(verdi))}
        >
          Lagre
        </button>
        {!åpent && (
          <button disabled={jobber} onClick={() => onSett(Date.now())}>
            Åpne nå
          </button>
        )}
      </div>
      <p className="hjelp">
        {åpent
          ? 'Åpent: «Se sporene» på resultatsida viser løypene i kartet og spiller av sporene. Flytt tidspunktet fram for å stenge igjen.'
          : 'Før det viser resultatsida bare resultatlista.'}
      </p>
    </div>
  )
}

/**
 * Brikketidene fra Eventor: løpet der (tomt: det som er koblet til
 * arrangementet i arrangørsystemet), knappen som henter dem, og hvordan det gikk
 * sist.
 */
function Brikkefelt({
  løp,
  arrangørløp,
  jobber,
  onHent,
}: {
  løp: KlokkeløpMedResultater
  arrangørløp: Arrangørløp | null | undefined
  jobber: boolean
  onHent: (eventorId: string | null) => void
}) {
  const [verdi, setVerdi] = useState(løp.eventorId ?? '')
  useEffect(() => setVerdi(løp.eventorId ?? ''), [løp.eventorId])
  const h = løp.brikketider
  const fraArrangørsystem = arrangørløp && 'eventorId' in arrangørløp ? arrangørløp : null
  const egen = verdi.trim() !== ''
  return (
    <div className="felt">
      <label htmlFor={`eventor-${løp.id}`}>Brikketider fra Eventor</label>
      <div className="knapperad">
        <input
          id={`eventor-${løp.id}`}
          value={verdi}
          placeholder={fraArrangørsystem ? `Fra arrangørsystemet: løp ${fraArrangørsystem.eventorId}` : 'Lenka til løpet i Eventor'}
          onChange={(e) => setVerdi(e.target.value)}
        />
        <button disabled={jobber} onClick={() => onHent(verdi.trim() || null)}>
          {h ? 'Hent på nytt' : 'Hent brikketider'}
        </button>
      </div>
      {fraArrangørsystem && (
        <p className="hjelp">
          {egen ? 'Lenka over går foran løpet i arrangørsystemet: ' : 'Fra arrangørsystemet'}
          {fraArrangørsystem.løp ? ` («${fraArrangørsystem.løp}»)` : ''}
          {': '}
          {fraArrangørsystem.url ? (
            <a href={fraArrangørsystem.url} target="_blank" rel="noreferrer">
              {fraArrangørsystem.url.replace(/^https?:\/\//, '')}
            </a>
          ) : (
            `løp ${fraArrangørsystem.eventorId} i Eventor`
          )}
          {egen ? '' : '. Feltet kan stå tomt.'}
        </p>
      )}
      {arrangørløp && 'feil' in arrangørløp && !egen && <p className="hjelp">Arrangørsystemet: {arrangørløp.feil}</p>}
      <p className="hjelp">
        {h
          ? `Hentet ${tidspunkt(h.hentet)} fra ${h.kilde === 'eventor' ? 'Eventor' : 'arrangørsystemet'} (løp ${h.eventorId}): ${h.antall} ${
              h.antall === 1 ? 'løper' : 'løpere'
            }${h.utenLøype > 0 ? `, og ${h.utenLøype} som ikke passet i noen av løypene` : ''}. `
          : ''}
        Løperne som stemplet med brikke, kommer i resultatlista med strekktidene derfra, og den som også har et spor,
        spilles av med brikketidene.
      </p>
    </div>
  )
}

/** Resultatene og strekktidene for hver klasse i løpet (`resultatgrupper`). */
function Resultater({ løp }: { løp: KlokkeløpMedResultater }) {
  return (
    <div className="klokkelop-resultater">
      <p className="hjelp">
        * er stemplet for hånd, † er løpt med hjelp på klokka (pil eller kart), «fil» er tider
        regnet av et spor lastet opp på resultatsida, og «brikke» er brikketidene fra Eventor.
      </p>
      {resultatgrupper(løp.løyper, medBrikketider(løp.resultater)).map(({ løype, klasse, navn, resultater }) => {
        const tabell = sammenlign(resultater, løype)
        const poster = stemplingsposter(løype)
        if (erPoengløp(løype)) {
          return (
            <Poengresultater
              key={`${løype.id}|${klasse ?? ''}`}
              løype={løype}
              klasse={klasse}
              navn={navn}
              tabell={tabell}
            />
          )
        }
        return (
          <section key={`${løype.id}|${klasse ?? ''}`}>
            <h4>
              {navn}{' '}
              <span className="hjelp">
                · {klasse && klasse !== løype.navn ? `${løype.navn} · ` : ''}
                {poster.length} poster
              </span>
            </h4>
            {tabell.length === 0 ? (
              <p className="hjelp">Ingen har løpt den ennå.</p>
            ) : (
              <div className="klokkelop-rull">
                <table className="klokkelop-tabell">
                  <thead>
                    <tr>
                      <th />
                      <th scope="col">Navn</th>
                      <th scope="col">Tid</th>
                      {poster.map((p, n) => (
                        <th key={n} scope="col">
                          {p[3] === 'm' ? 'Mål' : n + 1}
                          <small>{p[3] === 'm' ? '' : p[0]}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tabell.map((s) => (
                      <tr key={s.resultat.id}>
                        <td>
                          {s.plass !== null
                            ? `${s.plass}.`
                            : s.status === 'underveis'
                              ? 'ute'
                              : s.poeng || s.resultat.tider.includes(null)
                                ? 'mangler'
                                : 'fri rekkefølge'}
                        </td>
                        <th scope="row">
                          {s.resultat.navn}
                          {s.resultat.kilde === 'fil' && (
                            <span className="merke" title="Tidene er regnet av et opplastet spor">
                              {' '}
                              fil
                            </span>
                          )}
                          {s.resultat.kilde === 'eventor' && (
                            <span
                              className="merke"
                              title={`Brikketider fra Eventor${s.resultat.spor ? '. Sporet finnes også' : ''}`}
                            >
                              {' '}
                              brikke{s.resultat.spor ? ' + spor' : ''}
                            </span>
                          )}
                          {s.resultat.klubb && <small>{s.resultat.klubb}</small>}
                        </th>
                        <td className="sum">
                          {s.tid !== null ? tidTekst(s.tid) : s.status === 'underveis' ? '…' : '–'}
                          {s.bak ? <small>+{tidTekst(s.bak)}</small> : null}
                        </td>
                        {s.strekk.map((st, n) => (
                          <td
                            key={n}
                            className={st.tid === null ? 'tom' : st.plass === 1 ? 'best' : undefined}
                            title={
                              [
                                s.resultat.manuelle.includes(n) ? 'Stemplet for hånd' : '',
                                st.hjelp ? 'Løpt med hjelp på klokka' : '',
                              ]
                                .filter(Boolean)
                                .join('. ') || undefined
                            }
                          >
                            {st.tid === null ? '–' : tidTekst(st.tid)}
                            {s.resultat.manuelle.includes(n) ? '*' : ''}
                            {st.hjelp ? '†' : ''}
                            {st.tid !== null && <small>{st.bak ? `+${tidTekst(st.bak)}` : 'beste'}</small>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** Resultatene i en poengløype: poengene, trekket og når hver post ble tatt. */
function Poengresultater({
  løype,
  klasse,
  navn,
  tabell,
}: {
  løype: Løpsløype & { poeng: NonNullable<Løpsløype['poeng']> }
  klasse: string | null
  navn: string
  tabell: ReturnType<typeof sammenlign>
}) {
  const poster = stemplingsposter(løype)
  const regler = løype.poeng
  return (
    <section>
      <h4>
        {navn}{' '}
        <span className="hjelp">
          · {klasse && klasse !== løype.navn ? `${løype.navn} · ` : ''}poengløype · makstid{' '}
          {minuttTekst(regler.makstid)} · −{regler.trekk} p per påbegynte minutt over
          {regler.grense !== null ? ` · teller ikke over ${regler.grense} min` : ''}
        </span>
      </h4>
      {tabell.length === 0 ? (
        <p className="hjelp">Ingen har løpt den ennå.</p>
      ) : (
        <div className="klokkelop-rull">
          <table className="klokkelop-tabell">
            <thead>
              <tr>
                <th />
                <th scope="col">Navn</th>
                <th scope="col">Poeng</th>
                <th scope="col">Tid</th>
                {poster.map((p, n) => (
                  <th key={n} scope="col">
                    {p[3] === 'm' ? 'Mål' : p[0]}
                    <small>{p[3] === 'm' ? '' : `${regler.verdier[n] ?? 0} p`}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabell.map((s) => {
                const p = s.poeng!
                const rekke = besøksrekkefølge(s.resultat)
                return (
                  <tr key={s.resultat.id}>
                    <td>
                      {s.plass !== null
                        ? `${s.plass}.`
                        : s.status === 'underveis'
                          ? 'ute'
                          : p.forSent
                            ? 'for sent'
                            : 'ikke i mål'}
                    </td>
                    <th scope="row">
                      {s.resultat.navn}
                      {s.resultat.klubb && <small>{s.resultat.klubb}</small>}
                    </th>
                    <td className="sum">
                      {s.status === 'underveis' ? `${p.poeng} …` : p.sum}
                      {p.trekk > 0 && <small>{`${p.poeng} − ${p.trekk}`}</small>}
                    </td>
                    <td className="sum">
                      {p.tid !== null ? tidTekst(p.tid) : '–'}
                      {p.over > 0 && <small>+{tidTekst(p.over)} over</small>}
                    </td>
                    {s.resultat.tider.map((t, k) => (
                      <td key={k} className={t === null ? 'tom' : undefined}>
                        {t === null ? '–' : poster[k]?.[3] === 'm' ? '' : `${rekke.indexOf(k) + 1}.`}
                        {s.resultat.manuelle.includes(k) ? '*' : ''}
                        {s.strekk[k]?.hjelp ? '†' : ''}
                        {t !== null && <small>{tidTekst(t)}</small>}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
