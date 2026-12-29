import { Check, Link, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from './Dialog'
import { FlyttedePoster } from './FlyttedePoster'
import { Resultatretting } from './Resultatretting'
import {
  fraLokalTid,
  Hjelpfelt,
  KlokkelopInnstillinger,
  Offentligfelt,
  Opplastingsfelt,
  Radiusfelt,
} from './KlokkelopInnstillinger'
import { KlokkelopOppslag } from './KlokkelopOppslag'
import {
  besøksrekkefølge,
  DAGER_STANDARD,
  dragliste,
  type Dragresultat,
  erPoengløp,
  postmerke,
  GRENSE_STANDARD_MIN,
  grunnløype,
  MAKS_TILDELTE,
  type Løpsløype,
  type Løpsresultat,
  MAKSTID_STANDARD_MIN,
  minuttTekst,
  poengregler,
  type Opplasting,
  RADIUS_STANDARD,
  medBrikketider,
  somGafling,
  resultatgrupper,
  sammenlign,
  stemplingsposter,
  tidTekst,
  visesFra,
} from '../lib/klokkelop'
import { tildelingAvLista } from '../lib/klokkelopgafling'
import type { Løperlister } from '../lib/loperliste'
import {
  hentBrikketider,
  hentKlokkekartmerke,
  hentKlokkeløp,
  hentArrangørløp,
  type Arrangørløp,
  type Klokkeløpendring,
  type KlokkeløpMedResultater,
  lagKlokkeløp,
  type ServerConfig,
  endreKlokkeløp,
  rettResultat,
  slettKlokkeløp,
  slettResultat,
} from '../lib/server'
import { lastNedFil, tabellBlob } from '../lib/eksport'
import { resultattabell, resultatXml } from '../lib/klokkelopeksport'
import { erPoengløype, poengsum } from '../lib/etikett'
import { klubbprofil } from '../lib/klubbprofil'
import { medNyVersjon } from '../lib/nyversjon'
import { fileNameSafe } from '../lib/revisions'
import { MAKS_GAFLINGER } from '../lib/klokkelopgafling'
import { kolonneFor, strekkolonner } from '../lib/strekkanalyse'
import type { Resultatendring } from '../lib/resultatretting'
import type { Course } from '../lib/types'
import { iBiblioteket } from '../lib/bibliotek'

/** Det som kan vises av et løp i lista, én del om gangen. */
type Løpsdel = 'resultater' | 'innstillinger' | 'oppslag'
const DELER: { id: Løpsdel; navn: string }[] = [
  { id: 'resultater', navn: 'Resultater' },
  { id: 'innstillinger', navn: 'Innstillinger' },
  { id: 'oppslag', navn: 'Oppslag' },
]

/** Reglene verten setter for en poengløype i løpet, i minutter. */
interface Poengvalg {
  makstid: number
  /** Tomt: den minste postverdien. */
  trekk: number | null
  /** `null`: ingen grense. */
  grense: number | null
}

/** Skjemaet for et nytt løp. */
interface NyttSkjema {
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
  /** Gaflingene som er med av hver gaflet løype, på løype-id. Uten: de som er standard. */
  gaflinger: Record<string, string[]>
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
   * `kode` er gaflingen, når løypa er gaflet.
   */
  lagLøype: (løype: Course, kode?: string) => Løpsløype | null
  /**
   * Gaflingene til en gaflet løype: alle kodene, de som er med til å begynne
   * med, og `antall` jevnt fordelte. `null` for en løype uten gafling.
   */
  gaflinger?: (løype: Course) => { alle: string[]; standard: string[]; jevne: (antall: number) => string[] } | null
  /**
   * Arrangementet har et løp der løperne kan se kartet: appen skal tegne
   * kartflisene klokkene henter før start (`lib/useKlokkeSynk.ts`).
   */
  onTrengerKart?: () => void
  /** Løperlistene i arrangementet: gaflingene der følger med inn i et nytt løp. */
  løperlister?: Løperlister
  onClose: () => void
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
export function KlokkelopDialog({
  config,
  kode,
  tittel,
  løyper,
  lagLøype,
  gaflinger,
  onTrengerKart,
  løperlister,
  onClose,
}: KlokkelopDialogProps) {
  const [løp, setLøp] = useState<KlokkeløpMedResultater[] | null>(null)
  const [nytt, setNytt] = useState<NyttSkjema | null>(null)
  const tomtLøp = (): NyttSkjema => ({
    tittel,
    valgte: new Set(løyper.map((l) => l.id)),
    radius: RADIUS_STANDARD,
    dager: DAGER_STANDARD,
    hjelp: true,
    visningFra: '',
    opplasting: 'klubb',
    offentlig: false,
    poeng: {},
    gaflinger: {},
  })
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  const [kopiert, setKopiert] = useState<string | null>(null)
  /** Løpet som er åpent i lista, og hva av det som vises. */
  const [åpen, setÅpen] = useState<{ id: string; del: Løpsdel } | null>(null)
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
          setNytt(tomtLøp())
        } else {
          setÅpen({ id: svar[0].id, del: 'resultater' })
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

  /** Gjør arbeidet, og svarer om det gikk. */
  const jobb = async (arbeid: () => Promise<void>): Promise<boolean> => {
    setJobber(true)
    setFeil(null)
    try {
      await arbeid()
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setJobber(false)
    }
  }

  const lag = () =>
    jobb(async () => {
      if (!nytt) return
      const valgte = løyper.filter((l) => nytt.valgte.has(l.id))
      const bygget = valgte.flatMap((l): { navn: string; løype: Løpsløype | null }[] => {
        // Hver gafling er en egen løype i løpet, så klokka kan velge den.
        const g = gaflinger?.(l)
        if (g) {
          return (nytt.gaflinger[l.id] ?? g.standard).map((k) => {
            const løype = lagLøype(l, k)
            return { navn: `${l.name} ${k}`, løype: løype && somGafling(løype, l, k) }
          })
        }
        const løype = lagLøype(l)
        if (!løype?.poeng) return [{ navn: l.name, løype }]
        const valg = nytt.poeng[l.id] ?? POENGVALG_STANDARD
        const regler = poengregler(løype.poeng.verdier, {
          makstid: valg.makstid * 60,
          ...(valg.trekk !== null ? { trekk: valg.trekk } : {}),
          grense: valg.grense,
        })
        return [{ navn: l.name, løype: { ...løype, poeng: regler } }]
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
      // De som har fått en gafling i løperlista, har den klar når de taster koden.
      const tildeling = valgte
        .flatMap((l) =>
          tildelingAvLista(løperlister?.[l.id] ?? [], med.filter((x) => x.gafling && grunnløype(x) === l.id)),
        )
        .slice(0, MAKS_TILDELTE)
      if (tildeling.length > 0) await endreKlokkeløp(config, kode, laget.id, { tildeling })
      await lesInn()
      setNytt(null)
      // Gaflingene kan fordeles på løperne nå, før de taster koden.
      setÅpen({ id: laget.id, del: med.some((l) => l.gafling) ? 'innstillinger' : 'resultater' })
      if (uten.length > 0) setFeil(`Ikke med (uten poster å stemple): ${uten.join(', ')}`)
    })

  /** Endrer valgene ved et løp som er laget. */
  const endre = (l: KlokkeløpMedResultater, endring: Klokkeløpendring) =>
    jobb(async () => {
      const ny = await endreKlokkeløp(config, kode, l.id, endring)
      setLøp((før) => (før ?? []).map((x) => (x.id === l.id ? { ...ny, resultater: x.resultater } : x)))
      // Nye plasser eller en ny radius endrer resultatene, og hjelpen og hvor lenge
      // koden virker, om klokkene trenger kartet.
      if ('løyper' in endring || 'radius' in endring || 'hjelp' in endring || 'utløper' in endring) await lesInn()
    })

  /** Oppslaget til samlingsplassen, som PDF. */
  const lagOppslag = (l: KlokkeløpMedResultater, gaflinger: boolean) =>
    void jobb(async () => {
      const { oppslagPdf } = await medNyVersjon(() => import('../lib/trykk/oppslagPdf'))
      const pdf = await oppslagPdf(l, {
        adresse: config.url.replace(/\/+$/, ''),
        gaflinger,
        farge: klubbprofil()?.farger[0],
      })
      lastNedFil(new Blob([pdf as BlobPart], { type: 'application/pdf' }), `${fileNameSafe(l.tittel)} oppslag ${l.kode}.pdf`)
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
          Lag et løp, og gi løperne koden. De løper med klokka, uten å logge inn, og resultatene
          kommer hit.
        </p>
        {/* Åpen for den som ikke har laget noe løp ennå. */}
        <details className="klokkelop-slik" open={løp?.length === 0}>
          <summary>Slik løper de</summary>
          <p className="hjelp">
            Løperne taster koden i klokkeappen («Løp en løype» i menyen, eller START før klokka er
            koblet), velger løype på klokka og løper. Tida starter i starttrekanten og stopper i mål,
            og klokka stempler posten når den er innenfor radiusen, i rekkefølgen løypa har (i en
            poengløype i den rekkefølgen løperen vil, innen makstida). Vil ikke GPS-en, stempler
            løperen for hånd med LAP og så START. Aktiviteten på klokka går videre etter mål, så
            nedjoggen kommer med, til løperen trykker BACK og velger «Lagre og lukk appen». Navnet på
            resultatet er det som står i klokkeappens innstillinger i Garmin Connect.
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
        </details>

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
                  {(!over || åpen?.id === l.id) && (
                    <FlyttedePoster
                      løp={l}
                      åpent={!over}
                      løyper={løyper}
                      gjeldende={(løype, variant) =>
                        variant && !gaflinger?.(løype)?.alle.includes(variant) ? null : lagLøype(løype, variant)
                      }
                      jobber={jobber}
                      onOppdater={(nye) => void endre(l, { løyper: nye })}
                    />
                  )}
                  <div className="brikker klokkelop-deler" role="group" aria-label={`Vis for ${l.tittel}`}>
                    {DELER.map((d) => {
                      const valgt = åpen?.id === l.id && åpen.del === d.id
                      return (
                        <button
                          key={d.id}
                          aria-pressed={valgt}
                          title={valgt ? `Skjul ${d.navn.toLowerCase()}` : undefined}
                          onClick={() => setÅpen(valgt ? null : { id: l.id, del: d.id })}
                        >
                          {d.navn}
                        </button>
                      )
                    })}
                  </div>
                  {åpen?.id === l.id && åpen.del === 'innstillinger' && (
                    <KlokkelopInnstillinger
                      løp={l}
                      jobber={jobber}
                      løperlister={løperlister}
                      onEndre={(endring) => endre(l, endring)}
                    />
                  )}
                  {åpen?.id === l.id && åpen.del === 'oppslag' && (
                    <KlokkelopOppslag
                      løp={l}
                      over={over}
                      jobber={jobber}
                      onLag={(gaflinger) => lagOppslag(l, gaflinger)}
                    />
                  )}
                  {åpen?.id === l.id && åpen.del === 'resultater' && (
                    <>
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
                      <Resultater
                        løp={l}
                        jobber={jobber}
                        onRett={(resultat, endring) =>
                          jobb(async () => {
                            const ny =
                              endring === 'slett'
                                ? await slettResultat(config, kode, l.id, resultat)
                                : await rettResultat(config, kode, l.id, resultat, endring)
                            setLøp((før) => (før ?? []).map((x) => (x.id === l.id ? ny : x)))
                          })
                        }
                      />
                    </>
                  )}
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
                .filter((l) => nytt.valgte.has(l.id))
                .map((l) => {
                  const g = gaflinger?.(l)
                  if (!g) return null
                  return (
                    <Gaflingsvalg
                      key={`gafling-${l.id}`}
                      navn={l.name}
                      gaflinger={g}
                      valgte={nytt.gaflinger[l.id] ?? g.standard}
                      onVelg={(koder) => setNytt({ ...nytt, gaflinger: { ...nytt.gaflinger, [l.id]: koder } })}
                    />
                  )
                })}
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
            <details className="klokkelop-flere">
              <summary>
                Flere valg{' '}
                <span className="hjelp">
                  · stempler innenfor {nytt.radius} m · {nytt.hjelp ? 'med' : 'uten'} hjelp på klokka ·{' '}
                  {nytt.offentlig ? 'offentlig' : 'bare for innloggede'}
                </span>
              </summary>
              <Radiusfelt
                id="klokkelop-radius"
                verdi={nytt.radius}
                onVelg={(radius) => setNytt({ ...nytt, radius })}
              />
              <Hjelpfelt id="klokkelop-hjelp" verdi={nytt.hjelp} onVelg={(hjelp) => setNytt({ ...nytt, hjelp })} />
              <Offentligfelt
                id="klokkelop-offentlig"
                verdi={nytt.offentlig}
                onVelg={(offentlig) => setNytt({ ...nytt, offentlig })}
              />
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
              <Opplastingsfelt
                id="klokkelop-opplasting"
                verdi={nytt.opplasting}
                onVelg={(opplasting) => setNytt({ ...nytt, opplasting })}
              />
            </details>
            <p className="hjelp">
              Hvilke løyper som er med, og poengreglene ligger fast når løpet er laget. Resten kan endres
              etterpå, under «Innstillinger» ved løpet.
            </p>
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
              <button onClick={() => setNytt(tomtLøp())}>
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

/** Hvilke gaflinger av en gaflet løype som er med i løpet. */
function Gaflingsvalg({
  navn,
  gaflinger: { alle, jevne },
  valgte,
  onVelg,
}: {
  navn: string
  gaflinger: { alle: string[]; jevne: (antall: number) => string[] }
  valgte: string[]
  onVelg: (koder: string[]) => void
}) {
  const maks = Math.min(alle.length, MAKS_GAFLINGER)
  return (
    <div className="klokkelop-poeng" data-omvisning="klokkelop-gaflingsvalg">
      <strong>{navn}</strong>
      <label>
        Gaflinger
        <input
          type="number"
          min={1}
          max={maks}
          value={valgte.length}
          onChange={(e) => {
            const n = Math.min(maks, Math.max(1, Math.round(Number(e.target.value)) || 1))
            onVelg(n === alle.length ? alle : jevne(n))
          }}
        />
        av {alle.length}
      </label>
      <details>
        <summary>{valgte.length > 12 ? `${valgte.slice(0, 12).join(', ')} …` : valgte.join(', ')}</summary>
        <div className="klokkelop-gaflingskoder">
          {(alle.length > MAKS_GAFLINGER ? valgte : alle).map((k) => (
            <label key={k} className="avkryss">
              <input
                type="checkbox"
                checked={valgte.includes(k)}
                disabled={valgte.length === 1 && valgte[0] === k}
                onChange={(e) =>
                  onVelg(alle.filter((x) => (x === k ? e.target.checked : valgte.includes(x))))
                }
              />
              {k}
            </label>
          ))}
        </div>
      </details>
      <p className="hjelp">
        Hver gafling står for seg på klokka. Har løperne utskrevne kart, må de samme gaflingene være
        med her. Når løpet er laget, kan du gi hver løper sin.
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
    <details className="felt klokkelop-brikke">
      <summary>
        Brikketider fra Eventor
        {h && <span className="hjelp"> · hentet {tidspunkt(h.hentet)}</span>}
      </summary>
      <label htmlFor={`eventor-${løp.id}`}>Lenka til løpet i Eventor</label>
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
    </details>
  )
}

/** Resultatene og strekktidene for hver klasse i løpet (`resultatgrupper`). */
function Resultater({
  løp,
  jobber,
  onRett,
}: {
  løp: KlokkeløpMedResultater
  jobber: boolean
  /** Lagrer en rettelse, eller sletter resultatet. Svarer om det gikk. */
  onRett: (resultat: string, endring: Resultatendring | 'slett') => Promise<boolean>
}) {
  const [rettes, setRettes] = useState<string | null>(null)
  // Fra løpet, ikke tabellen: der er tidene uten pausene i en intervalløype.
  const resultat = løp.resultater.find((r) => r.id === rettes) ?? null
  const rettknapp = (r: Løpsresultat) => (
    <button
      className="klokkelop-rett"
      aria-label={`Rett resultatet til ${r.navn}`}
      title="Rett eller slett resultatet"
      aria-expanded={rettes === r.id}
      onClick={() => setRettes(rettes === r.id ? null : r.id)}
    >
      <Pencil aria-hidden="true" />
    </button>
  )
  const lastNed = (format: 'csv' | 'xml') =>
    lastNedFil(
      format === 'csv'
        ? tabellBlob(resultattabell(løp))
        : new Blob([resultatXml(løp, new Date())], { type: 'application/xml' }),
      `${fileNameSafe(løp.tittel)} resultater ${løp.kode}.${format}`,
    )
  const retting = (iTabellen: readonly { resultat: Løpsresultat }[]) =>
    resultat &&
    iTabellen.some((s) => s.resultat.id === resultat.id) && (
      <Resultatretting
        // Et nytt skjema når resultatet er et annet enn det som ble åpnet.
        key={resultat.id}
        resultat={resultat}
        løyper={løp.løyper}
        jobber={jobber}
        // Gikk det ikke, står skjemaet med det som er skrevet.
        onLagre={(endring) => void onRett(resultat.id, endring).then((ok) => ok && setRettes(null))}
        onSlett={() => void onRett(resultat.id, 'slett').then((ok) => ok && setRettes(null))}
        onLukk={() => setRettes(null)}
      />
    )
  return (
    <div className="klokkelop-resultater">
      <p className="hjelp">
        Blyanten retter eller sletter et resultat. * er stemplet for hånd, ≈ er funnet i sporet når
        klokka ikke stemplet posten, ‡ er rettet og ✓ godkjent uten tid av arrangøren, † er løpt med
        hjelp på klokka (pil eller kart), «fil» er tider regnet av et spor lastet opp på
        resultatsida, og «brikke» er brikketidene fra Eventor.
      </p>
      {løp.resultater.length > 0 && (
        <div className="klokkelop-filer" data-omvisning="klokkelop-filer">
          <span>Last ned resultatene</span>
          <button className="liten" onClick={() => lastNed('csv')} title="Én rad per løper med strekktidene, til Excel og andre regneark">
            Regneark (CSV)
          </button>
          <button className="liten" onClick={() => lastNed('xml')} title="Resultatliste med strekktider, til Livelox og andre programmer for orientering">
            IOF XML
          </button>
        </div>
      )}
      {resultatgrupper(løp.løyper, medBrikketider(løp.resultater)).map(({ løype, klasse, navn, resultater, varianter }) => {
        const tabell = sammenlign(resultater, løype, varianter)
        const lengst = varianter.reduce((a, b) => (b.poster.length > a.poster.length ? b : a), løype)
        const poster = stemplingsposter(lengst)
        // Er løypa gaflet, står koden til posten i ruta der gaflingene har ulike poster.
        const kolonner = varianter.length > 1 ? strekkolonner(varianter) : null
        const koder = new Map(varianter.map((l) => [l.id, stemplingsposter(l).map((p) => p[0])]))
        const løypenavn = løype.gafling?.navn ?? løype.navn
        const drag = dragliste(resultater, varianter)
        if (erPoengløp(løype)) {
          return (
            <Poengresultater
              key={`${løype.id}|${klasse ?? ''}`}
              løype={løype}
              klasse={klasse}
              navn={navn}
              tabell={tabell}
              rettknapp={rettknapp}
              retting={retting(tabell)}
            />
          )
        }
        return (
          <section key={`${løype.id}|${klasse ?? ''}`}>
            <h4>
              {navn}{' '}
              <span className="hjelp">
                · {klasse && klasse !== løypenavn ? `${løypenavn} · ` : ''}
                {poster.length} poster{varianter.length > 1 ? ` · ${varianter.length} gaflinger` : ''}
              </span>
            </h4>
            {drag && drag.length > 0 && <Dragtabell rader={drag} />}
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
                          <small>{p[3] === 'm' ? '' : !kolonner || kolonner[n].sammePost ? p[0] : 'ulik'}</small>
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
                              : !s.resultat.ferdig
                                ? 'ikke i mål'
                                : s.resultat.tider.includes(null)
                                  ? 'mangler'
                                  : 'fri rekkefølge'}
                        </td>
                        <th scope="row">
                          {rettknapp(s.resultat)}
                          {s.resultat.navn}
                          {s.resultat.gafling && (
                            <span
                              className="merke"
                              title={
                                s.resultat.valgtGafling
                                  ? `Valgte ${s.resultat.valgtGafling} på klokka, men sporet viser ${s.resultat.gafling.kode}`
                                  : 'Gaflingen løperen løp'
                              }
                            >
                              {' '}
                              {s.resultat.gafling.kode}
                              {s.resultat.valgtGafling ? '≈' : ''}
                            </span>
                          )}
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
                        {s.strekk.flatMap((st, n) => [
                          // En gafling med færre poster har målet under de andres.
                          ...(kolonner && n === s.strekk.length - 1
                            ? Array.from({ length: kolonner.length - s.strekk.length }, (_, i) => (
                                <td key={`tom-${i}`} className="tom" />
                              ))
                            : []),
                          <td
                            key={n}
                            className={st.tid === null ? 'tom' : st.plass === 1 ? 'best' : undefined}
                            title={
                              [
                                postmerke(s.resultat, n)?.tekst ?? '',
                                st.hjelp ? 'Løpt med hjelp på klokka' : '',
                              ]
                                .filter(Boolean)
                                .join('. ') || undefined
                            }
                          >
                            {st.tid !== null ? tidTekst(st.tid) : s.resultat.godkjent?.includes(n) ? '' : '–'}
                            {postmerke(s.resultat, n)?.tegn}
                            {st.hjelp ? '†' : ''}
                            {st.tid !== null && <small>{st.bak ? `+${tidTekst(st.bak)}` : 'beste'}</small>}
                            {kolonner && !kolonner[kolonneFor(s.strekk.length, kolonner.length, n)].sammePost && (
                              <small>{koder.get(s.resultat.løype)?.[n]}</small>
                            )}
                          </td>,
                        ])}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {retting(tabell)}
          </section>
        )
      })}
    </div>
  )
}

/** Tiden på hvert drag i en intervalløype, uten pausene, og dem lagt sammen. */
function Dragtabell({ rader }: { rader: Dragresultat[] }) {
  return (
    <div className="klokkelop-rull">
      <table className="klokkelop-tabell">
        <thead>
          <tr>
            <th />
            <th scope="col">Navn</th>
            <th scope="col">Drag i alt</th>
            {rader[0].drag.map((_, i) => (
              <th key={i} scope="col">
                Drag {i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rader.map((x) => (
            <tr key={x.resultat.id}>
              <td>{x.plass !== null ? `${x.plass}.` : ''}</td>
              <th scope="row">
                {x.resultat.navn}
                {x.resultat.gafling && <span className="merke"> {x.resultat.gafling.kode}</span>}
              </th>
              <td className="sum">{x.sum !== null ? tidTekst(x.sum) : '–'}</td>
              {x.drag.map((d, i) => (
                <td key={i} className={d.tid === null ? 'tom' : d.plass === 1 ? 'best' : undefined}>
                  {d.tid === null ? '–' : tidTekst(d.tid)}
                  {d.tid !== null && <small>{d.bak ? `+${tidTekst(d.bak)}` : 'beste'}</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Resultatene i en poengløype: poengene, trekket og når hver post ble tatt. */
function Poengresultater({
  løype,
  klasse,
  navn,
  tabell,
  rettknapp,
  retting,
}: {
  løype: Løpsløype & { poeng: NonNullable<Løpsløype['poeng']> }
  klasse: string | null
  navn: string
  tabell: ReturnType<typeof sammenlign>
  rettknapp: (r: Løpsresultat) => ReactNode
  retting: ReactNode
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
                      {rettknapp(s.resultat)}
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
                        {t === null ? (s.resultat.godkjent?.includes(k) ? '' : '–') : poster[k]?.[3] === 'm' ? '' : `${rekke.indexOf(k) + 1}.`}
                        {postmerke(s.resultat, k)?.tegn}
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
      {retting}
    </section>
  )
}
