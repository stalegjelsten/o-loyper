import { ClipboardPaste, Trash2, TriangleExclamationPoint, Undo2 } from 'lucide-react'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties } from 'react'
import { lastNedFil, tabellBlob } from '../lib/eksport'
import { lengsteKode } from '../lib/gafling'
import { fordelPåLøperne } from '../lib/gaflingsfordeling'
import { flettLøpere, innlimteLøpere, KOLONNESLAG, lesInnliming, type Kolonneslag } from '../lib/loperinnliming'
import {
  antallPerGafling,
  etterStartnummer,
  listeinnhold,
  listetabell,
  løpernavn,
  type Listeløper,
  medStartnummer,
  raderUtenNavn,
  sjekkLøpere,
  vaskLøper,
} from '../lib/loperliste'
import './Loperliste.css'

export interface LøperlisteProps {
  løpere: readonly Listeløper[]
  /** Kodene til gaflingene løperne kan få, i variantorden. */
  koder: readonly string[]
  /** `antall` gaflinger der greinene kommer med like ofte, når løypa har mange. */
  jevntUtvalg?: (antall: number) => readonly string[]
  /** Greiner som bare løpes på én etappe, fra stafettoppsettet. */
  etappeGreiner?: Record<string, number>
  maks: number
  /** Klokka kjenner bare navnet: rader uten navn eller gafling kan ikke stå i lista. */
  kreverNavn?: boolean
  /** Navnet på fila lista lastes ned som, uten endelse. */
  filnavn: string
  /** Lagrer lista. Svarer `false` når det ikke gikk, og lista går da tilbake. */
  onEndre: (løpere: Listeløper[]) => void | Promise<boolean>
}

const nyId = () => crypto.randomUUID()
/** Så mange gaflinger kan stå som knapper og i en nedtrekksliste. */
const FÅ_GAFLINGER = 24
const MAKS_ANGRE = 30

/**
 * Radene som redigeres. De holdes her og ikke hos den som lagrer: to raske
 * endringer etter hverandre skal ikke gå ut fra lista slik den var før den
 * første var lagret. Kommer det noe annet utenfra enn det som ble sendt, har
 * noen andre i laget endret lista, og da gjelder det.
 */
function useRader(løpere: readonly Listeløper[], onEndre: LøperlisteProps['onEndre']) {
  const [rader, setRader] = useState(løpere)
  const siste = useRef(løpere)
  const utenfra = useRef(løpere)
  utenfra.current = løpere
  const sendt = useRef<string[]>([])
  const [angre, setAngre] = useState<(readonly Listeløper[])[]>([])

  const vis = useCallback((neste: readonly Listeløper[]) => {
    siste.current = neste
    setRader(neste)
  }, [])

  useEffect(() => {
    const nå = listeinnhold(løpere)
    const i = sendt.current.indexOf(nå)
    if (i >= 0) {
      sendt.current.splice(0, i + 1)
      return
    }
    if (nå === listeinnhold(siste.current)) return
    sendt.current = []
    vis(løpere)
  }, [løpere, vis])

  const lagre = useCallback(
    (neste: readonly Listeløper[]) => {
      vis(neste)
      sendt.current.push(listeinnhold(neste))
      void Promise.resolve(onEndre([...neste])).then((gikk) => {
        if (gikk !== false) return
        sendt.current = []
        vis(utenfra.current)
      })
    },
    [onEndre, vis],
  )
  const endre = useCallback(
    (hvordan: (før: readonly Listeløper[]) => readonly Listeløper[]) => {
      const før = siste.current
      const neste = hvordan(før)
      if (listeinnhold(neste) === listeinnhold(før)) return
      setAngre((a) => [...a, før].slice(-MAKS_ANGRE))
      lagre(neste)
    },
    [lagre],
  )
  const angreSiste = () => {
    const før = angre.at(-1)
    if (!før) return
    setAngre(angre.slice(0, -1))
    lagre(før)
  }
  return { rader, endre, kanAngre: angre.length > 0, angreSiste }
}

/** «1 løper», «3 løpere» eller «1–2 løpere», av hvor mange som har hver gafling. */
function perGafling(antall: readonly number[]): string {
  const færrest = Math.min(...antall)
  const flest = Math.max(...antall)
  if (færrest < flest) return `${færrest}–${flest} løpere`
  return flest === 1 ? '1 løper' : `${flest} løpere`
}

/** Et felt som lagres når man går ut av det, eller med Enter. */
function Cellefelt({
  verdi,
  navn,
  tall = false,
  liste,
  onLagre,
}: {
  verdi: string
  navn: string
  tall?: boolean
  liste?: string
  /** Svarer hva feltet skal vise etterpå, når det ikke er det som ble skrevet. */
  onLagre: (verdi: string) => string | void
}) {
  const [tekst, setTekst] = useState(verdi)
  useEffect(() => setTekst(verdi), [verdi])
  return (
    <input
      value={tekst}
      aria-label={navn}
      inputMode={tall ? 'numeric' : undefined}
      list={liste}
      autoComplete="off"
      onChange={(e) => setTekst(e.target.value)}
      onBlur={() => {
        if (tekst === verdi) return
        const vis = onLagre(tekst)
        if (vis !== undefined) setTekst(vis)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

/** Gaflingen til en løper: en nedtrekksliste, eller et felt med forslag når det er mange. */
function Gaflingsvelger({
  verdi,
  navn,
  koder,
  kodeliste,
  kanVæreUten,
  onVelg,
}: {
  verdi: string | undefined
  navn: string
  koder: readonly string[]
  kodeliste: string
  kanVæreUten: boolean
  onVelg: (kode: string | undefined) => void
}) {
  if (koder.length > FÅ_GAFLINGER) {
    return (
      <Cellefelt
        verdi={verdi ?? ''}
        navn={navn}
        liste={kodeliste}
        onLagre={(t) => {
          const kode = t.trim().toUpperCase()
          if (!kode && kanVæreUten) onVelg(undefined)
          else if (koder.includes(kode)) onVelg(kode)
          else return verdi ?? ''
          return kode
        }}
      />
    )
  }
  const ukjent = verdi && !koder.includes(verdi)
  return (
    <select value={verdi ?? ''} aria-label={navn} onChange={(e) => onVelg(e.target.value || undefined)}>
      {(kanVæreUten || !verdi) && <option value="">–</option>}
      {ukjent && <option value={verdi}>{verdi} (finnes ikke)</option>}
      {koder.map((k) => (
        <option key={k} value={k}>
          {k}
        </option>
      ))}
    </select>
  )
}

const Løperrad = memo(function Løperrad({
  løper,
  koder,
  kodeliste,
  medLag,
  medEtappe,
  kreverNavn,
  merket,
  onFelt,
  onTaBort,
}: {
  løper: Listeløper
  koder: readonly string[]
  kodeliste: string
  medLag: boolean
  medEtappe: boolean
  kreverNavn: boolean
  merket: boolean
  onFelt: (id: string, felt: Partial<Listeløper>) => boolean
  onTaBort: (id: string) => void
}) {
  const hvem = løpernavn(løper)
  const lagre = (felt: Partial<Listeløper>, før: string) => (onFelt(løper.id, felt) ? undefined : før)
  return (
    <tr className={merket ? 'merket' : undefined}>
      <td className="nr">
        <Cellefelt
          verdi={løper.startnr ?? ''}
          navn={`Startnummeret til ${hvem}`}
          onLagre={(startnr) => lagre({ startnr }, løper.startnr ?? '')}
        />
      </td>
      <td className="navn">
        <Cellefelt verdi={løper.navn} navn={`Navnet til ${hvem}`} onLagre={(navn) => lagre({ navn }, løper.navn)} />
      </td>
      {medLag && (
        <td className="lag">
          <Cellefelt verdi={løper.lag ?? ''} navn={`Laget til ${hvem}`} onLagre={(lag) => lagre({ lag }, løper.lag ?? '')} />
        </td>
      )}
      {medEtappe && (
        <td className="etappe">
          <Cellefelt
            verdi={løper.etappe ? String(løper.etappe) : ''}
            navn={`Etappen til ${hvem}`}
            tall
            onLagre={(t) => {
              const etappe = Number(t)
              const gyldig = t.trim() === '' || (Number.isInteger(etappe) && etappe >= 1 && etappe <= 99)
              if (!gyldig) return løper.etappe ? String(løper.etappe) : ''
              return lagre({ etappe: etappe || undefined }, String(løper.etappe ?? ''))
            }}
          />
        </td>
      )}
      <td className="gafling">
        <Gaflingsvelger
          verdi={løper.gafling}
          navn={`Gaflingen til ${hvem}`}
          koder={koder}
          kodeliste={kodeliste}
          kanVæreUten={!kreverNavn}
          onVelg={(gafling) => onFelt(løper.id, { gafling })}
        />
      </td>
      <td className="bort">
        <button className="liten ikonknapp" aria-label={`Ta bort ${hvem}`} title={`Ta bort ${hvem}`} onClick={() => onTaBort(løper.id)}>
          <Trash2 aria-hidden="true" />
        </button>
      </td>
    </tr>
  )
})

/** Så mange rader vises av det som limes inn, til å se at kolonnene stemmer. */
const PRØVERADER = 4

/** En liste limt inn eller lest av en fil: hva kolonnene er lest som, og hvor mange det blir. */
function Innlimingsfelt({
  start,
  koder,
  fraFør,
  kreverNavn,
  onLeggInn,
  onAvbryt,
}: {
  start: string
  koder: readonly string[]
  fraFør: readonly Listeløper[]
  kreverNavn: boolean
  onLeggInn: (nye: Listeløper[], erstatt: boolean) => void
  onAvbryt: () => void
}) {
  const id = useId()
  const [tekst, setTekst] = useState(start)
  const [valgte, setValgte] = useState<Kolonneslag[] | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const filRef = useRef<HTMLInputElement>(null)
  const inn = useMemo(() => lesInnliming(tekst, koder), [tekst, koder])
  const kolonner = valgte ?? inn?.kolonner ?? []
  const lest = useMemo(
    () =>
      inn
        ? innlimteLøpere(
            { rader: inn.rader, kolonner },
            koder,
            nyId,
            fraFør.flatMap((l) => l.lag ?? []),
          )
        : [],
    // `kolonner` er enten `valgte` eller lest av `inn`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inn, valgte, koder, fraFør],
  )
  const løpere = kreverNavn ? lest.filter((l) => l.navn) : lest
  const { lagtTil, oppdatert } = useMemo(() => flettLøpere(fraFør, løpere), [fraFør, løpere])
  const antall = (n: number) => (n === 1 ? '1 løper' : `${n} løpere`)

  const lesFil = async (fil: File) => {
    setFeil(null)
    if (/\.(xlsx?|ods|numbers)$/i.test(fil.name)) {
      setFeil('Et regneark kan ikke leses rett. Merk cellene der, kopier dem og lim dem inn her, eller lagre det som CSV.')
      return
    }
    const data = await fil.arrayBuffer()
    let innholdet: string
    try {
      innholdet = new TextDecoder('utf-8', { fatal: true }).decode(data)
    } catch {
      // Excel lagrer CSV i Windows sitt eget tegnsett.
      innholdet = new TextDecoder('windows-1252').decode(data)
    }
    setValgte(null)
    setTekst(innholdet)
  }

  return (
    <section className="løperinnliming" aria-label="Lim inn liste">
      <label htmlFor={id}>Lim inn fra et regneark, en påmeldingsliste eller en melding</label>
      <textarea
        id={id}
        rows={5}
        autoFocus
        value={tekst}
        placeholder={'12\tKari Nordmann\tHeimby OK\n13\tOla Hansen\tFjellby IL\n\neller et stafettlag på linja:\nHeimby 1: Kari Nordmann, Ola Hansen, Per Lie'}
        onChange={(e) => {
          setTekst(e.target.value)
          setValgte(null)
        }}
      />
      {inn && (
        <div className="løperliste-rull">
          <table className="innlimt">
            <thead>
              <tr>
                {kolonner.map((slag, k) => (
                  <th key={k}>
                    <select
                      aria-label={`Kolonne ${k + 1}${inn.overskrift?.[k] ? ` (${inn.overskrift[k]})` : ''} er`}
                      value={slag}
                      onChange={(e) => {
                        const ny = e.target.value as Kolonneslag
                        // Bare navnet kan stå i flere kolonner: da er de etappene.
                        setValgte(
                          kolonner.map((s, i) => (i === k ? ny : ny !== 'navn' && ny !== 'hopp' && s === ny ? 'hopp' : s)),
                        )
                      }}
                    >
                      {KOLONNESLAG.map((s) => (
                        <option key={s.slag} value={s.slag}>
                          {s.navn}
                        </option>
                      ))}
                    </select>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {inn.rader.slice(0, PRØVERADER).map((r, i) => (
                <tr key={i}>
                  {r.map((c, k) => (
                    <td key={k} className={kolonner[k] === 'hopp' ? 'utelatt' : undefined}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {inn && (
        <p className="hjelp" role="status">
          {løpere.length === 0
            ? 'Fant ingen løpere. Velg hvilken kolonne som er navnet.'
            : [
                kolonner.filter((k) => k === 'navn').length > 1 ? 'Navnene på linja er etappene på laget' : null,
                fraFør.length === 0 ? antall(løpere.length) : `${antall(lagtTil)} ${lagtTil === 1 ? 'er ny' : 'er nye'}`,
                fraFør.length > 0 && løpere.length > lagtTil
                  ? `${løpere.length - lagtTil} står i lista fra før${oppdatert ? ', og får det nye fylt inn' : ''}`
                  : null,
                lest.length > løpere.length ? `${lest.length - løpere.length} uten navn er ikke med` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </p>
      )}
      {feil && <p className="feil">{feil}</p>}
      <div className="knapperad">
        <button className="primar" disabled={løpere.length === 0} onClick={() => onLeggInn(løpere, false)}>
          Legg til {løpere.length > 0 ? antall(løpere.length) : ''}
        </button>
        {fraFør.length > 0 && (
          <button disabled={løpere.length === 0} onClick={() => onLeggInn(løpere, true)}>
            Erstatt lista
          </button>
        )}
        <button onClick={() => filRef.current?.click()}>Hent fil …</button>
        <button onClick={onAvbryt}>Avbryt</button>
        <input
          ref={filRef}
          type="file"
          hidden
          aria-label="Fil med løpere"
          onChange={(e) => {
            const fil = e.target.files?.[0]
            e.target.value = ''
            if (fil) void lesFil(fil)
          }}
        />
      </div>
    </section>
  )
}

/** Skjemaet for én løper: Enter legger til, og neste navn kan skrives med en gang. */
function NyLøper({
  medLag,
  medEtappe,
  kreverNavn,
  onLeggTil,
  onLimInn,
}: {
  medLag: boolean
  medEtappe: boolean
  kreverNavn: boolean
  onLeggTil: (l: Omit<Listeløper, 'id'>) => void
  onLimInn: (e: ClipboardEvent) => void
}) {
  const tom = { startnr: '', navn: '', lag: '', etappe: '' }
  const [ny, setNy] = useState(tom)
  const navnRef = useRef<HTMLInputElement>(null)
  const klar = Boolean(ny.navn.trim() || (!kreverNavn && (ny.startnr.trim() || ny.lag.trim())))
  const felt = (nøkkel: keyof typeof tom, navn: string, bredde: string, tall = false) => (
    <input
      ref={nøkkel === 'navn' ? navnRef : undefined}
      className={bredde}
      value={ny[nøkkel]}
      aria-label={navn}
      placeholder={navn}
      inputMode={tall ? 'numeric' : undefined}
      autoComplete="off"
      onChange={(e) => setNy({ ...ny, [nøkkel]: e.target.value })}
    />
  )
  return (
    <form
      className="ny-løper"
      onPaste={onLimInn}
      onSubmit={(e) => {
        e.preventDefault()
        if (!klar) return
        const etappe = Number(ny.etappe)
        onLeggTil({ navn: ny.navn, startnr: ny.startnr, lag: ny.lag, ...(etappe >= 1 ? { etappe } : {}) })
        // Neste på laget: samme lag og nummer, og etappen etter.
        const iStafett = medEtappe && etappe >= 1
        const nr = /^\d+$/.test(ny.startnr.trim()) ? String(Number(ny.startnr) + 1) : ''
        setNy({
          navn: '',
          lag: iStafett ? ny.lag : '',
          startnr: iStafett ? ny.startnr : nr,
          etappe: iStafett ? String(etappe + 1) : '',
        })
        navnRef.current?.focus()
      }}
    >
      {felt('startnr', 'Startnr', 'nr')}
      {felt('navn', 'Navn', 'navn')}
      {medLag && felt('lag', 'Lag', 'lag')}
      {medEtappe && felt('etappe', 'Etappe', 'etappe', true)}
      <button type="submit" disabled={!klar}>
        Legg til
      </button>
    </form>
  )
}

/**
 * Løperne og gaflingen hver av dem har: skrives inn, limes inn eller hentes
 * fra en fil, fordeles jevnt, og byttes for hånd. Brukes av løperlista i
 * arrangementet (`LoperlisteDialog.tsx`) og av tildelingen i et klokkeløp
 * (`Gaflingstildeling.tsx`).
 */
export function Løperliste({
  løpere,
  koder,
  jevntUtvalg,
  etappeGreiner,
  maks,
  kreverNavn = false,
  filnavn,
  onEndre,
}: LøperlisteProps) {
  const id = useId()
  const { rader, endre, kanAngre, angreSiste } = useRader(løpere, onEndre)
  const [innlimt, setInnlimt] = useState<string | null>(null)
  const [visLag, setVisLag] = useState(false)
  // Gaflingene som deles ut: alle, uten dem som er slått av, eller et utvalg.
  const [avslått, setAvslått] = useState<ReadonlySet<string>>(new Set())
  const [høyst, setHøyst] = useState('')
  const [fra, setFra] = useState('1')
  const [utenNavn, setUtenNavn] = useState({ fra: '1', til: '20', etapper: '1' })
  const [melding, setMelding] = useState<string | null>(null)

  const kjente = useMemo(() => new Set(koder), [koder])
  const mange = koder.length > FÅ_GAFLINGER
  const tak = Number(høyst)
  const iBruk = useMemo(() => {
    if (mange) return jevntUtvalg && Number.isInteger(tak) && tak >= 1 && tak < koder.length ? jevntUtvalg(tak) : koder
    const med = koder.filter((k) => !avslått.has(k))
    return med.length > 0 ? med : koder
  }, [mange, tak, koder, jevntUtvalg, avslått])
  const medLag = visLag || rader.some((l) => l.lag || l.etappe)
  // En klubb uten etapper trenger ikke kolonnen.
  const medEtappe = visLag || rader.some((l) => l.etappe)
  const utenGafling = rader.filter((l) => !l.gafling || !kjente.has(l.gafling)).length
  const merknader = useMemo(() => sjekkLøpere(rader, kjente), [rader, kjente])
  const merkede = useMemo(() => new Set(merknader.flatMap((m) => m.ider)), [merknader])
  const antall = useMemo(() => antallPerGafling(rader, koder), [rader, koder])
  const delt = antall.filter((a) => a.antall > 0)

  /** De nye løperne får en gafling med en gang; resten av lista står. */
  const medGafling = useCallback(
    (alle: readonly Listeløper[], nye: ReadonlySet<string>): Listeløper[] => {
      const fordelt = fordelPåLøperne(alle, iBruk, { hvem: 'mangler', etappeGreiner }, kjente)
      return alle.map((l, i) => (nye.has(l.id) ? fordelt[i]! : l))
    },
    [iBruk, etappeGreiner, kjente],
  )
  const innenforTaket = (n: number) => {
    if (n <= maks) return true
    setMelding(`Lista kan ha høyst ${maks} løpere.`)
    return false
  }
  const leggTil = (nye: Listeløper[], erstatt: boolean) => {
    const fraFør = erstatt ? [] : rader
    const { løpere: neste } = flettLøpere(fraFør, nye)
    if (!innenforTaket(neste.length)) return false
    setMelding(null)
    const før = new Set(fraFør.map((l) => l.id))
    endre(() => medGafling(neste, new Set(neste.filter((l) => !før.has(l.id)).map((l) => l.id))))
    return true
  }

  const settFelt = useCallback(
    (radId: string, felt: Partial<Listeløper>): boolean => {
      let gikk = true
      endre((alle) =>
        alle.map((l) => {
          if (l.id !== radId) return l
          const ny = vaskLøper({ ...l, ...felt })
          if (!ny || (kreverNavn && !ny.navn)) {
            gikk = false
            return l
          }
          return ny
        }),
      )
      return gikk
    },
    [endre, kreverNavn],
  )
  const taBort = useCallback((radId: string) => endre((alle) => alle.filter((l) => l.id !== radId)), [endre])
  /** Flere linjer limt inn i et av feltene er en liste, ikke et navn. */
  const limInn = (e: ClipboardEvent) => {
    const tekst = e.clipboardData.getData('text')
    if (!/[\r\n\t]/.test(tekst.trim())) return
    e.preventDefault()
    setInnlimt(tekst)
  }

  const kopier = async () => {
    try {
      await navigator.clipboard.writeText(listetabell(rader).map((r) => r.join('\t')).join('\n'))
      setMelding('Lista er kopiert, og kan limes inn i et regneark.')
    } catch {
      setMelding('Fikk ikke kopiert. Last ned lista i stedet.')
    }
  }
  const nummer = Number(fra)
  const nr = { fra: Number(utenNavn.fra), til: Number(utenNavn.til), etapper: Number(utenNavn.etapper) }
  const antallUtenNavn = (nr.til - nr.fra + 1) * nr.etapper
  const gyldigUtenNavn =
    Object.values(nr).every((n) => Number.isInteger(n) && n >= 1) && nr.til >= nr.fra && nr.etapper <= 25 && antallUtenNavn <= maks

  return (
    <div className="løperliste">
      {innlimt === null ? (
        <div className="løperliste-nye">
          <NyLøper
            medLag={medLag}
            medEtappe={medEtappe}
            kreverNavn={kreverNavn}
            onLimInn={limInn}
            onLeggTil={(l) => {
              const ny = vaskLøper({ ...l, id: nyId() })
              if (ny) leggTil([ny], false)
            }}
          />
          <button onClick={() => setInnlimt('')}>
            <ClipboardPaste className="i-tekst" aria-hidden="true" /> Lim inn liste …
          </button>
        </div>
      ) : (
        <Innlimingsfelt
          key={innlimt}
          start={innlimt}
          koder={koder}
          fraFør={rader}
          kreverNavn={kreverNavn}
          onAvbryt={() => setInnlimt(null)}
          onLeggInn={(nye, erstatt) => {
            if (leggTil(nye, erstatt)) setInnlimt(null)
          }}
        />
      )}

      {rader.length === 0 && innlimt === null && (
        <p className="hjelp">
          Ingen løpere ennå. Skriv navnene ett for ett, eller lim inn lista. Hver løper får en gafling med en gang: de
          blir så ulike hverandre som mulig, og de på samme lag løper hver sine greiner.
        </p>
      )}

      {rader.length > 0 && (
        <>
          <div className="gaflingsantall" role="group" aria-label="Løpere per gafling">
            {mange ? (
              <>
                <span>
                  {delt.length} av {koder.length} gaflinger i bruk
                  {delt.length > 0 && `, ${perGafling(delt.map((a) => a.antall))} på hver`}
                </span>
                {jevntUtvalg && (
                  <label>
                    Del ut høyst{' '}
                    <input
                      type="number"
                      min={1}
                      max={koder.length}
                      inputMode="numeric"
                      placeholder="alle"
                      value={høyst}
                      onChange={(e) => setHøyst(e.target.value)}
                    />{' '}
                    ulike
                  </label>
                )}
              </>
            ) : (
              antall.map(({ kode, antall: n }) => {
                const med = iBruk.includes(kode)
                return (
                  <button
                    key={kode}
                    className="gaflingsbrikke"
                    aria-pressed={med}
                    aria-label={`Gafling ${kode}, ${n} løpere`}
                    title={med ? `Ikke del ut ${kode}` : `Del ut ${kode} også`}
                    onClick={() =>
                      setAvslått((før) => {
                        const neste = new Set(før)
                        if (!neste.delete(kode)) neste.add(kode)
                        // Minst én må være igjen å dele ut.
                        return neste.size < koder.length ? neste : før
                      })
                    }
                  >
                    {kode} <strong>{n}</strong>
                  </button>
                )
              })
            )}
          </div>
          <div className="knapperad">
            {utenGafling > 0 && (
              <button
                className="primar"
                onClick={() => endre((alle) => fordelPåLøperne(alle, iBruk, { hvem: 'mangler', etappeGreiner }, kjente))}
              >
                Fordel gaflingene ({utenGafling} mangler)
              </button>
            )}
            <button
              title="Gir alle en ny gafling, også dem som er satt for hånd"
              onClick={() => endre((alle) => fordelPåLøperne(alle, iBruk, { hvem: 'alle', etappeGreiner }, kjente))}
            >
              Fordel alle på nytt
            </button>
            <button disabled={!kanAngre} onClick={angreSiste}>
              <Undo2 className="i-tekst" aria-hidden="true" /> Angre
            </button>
          </div>
          {merknader.length > 0 && (
            <ul className="løpermerknader">
              {merknader.slice(0, 5).map((m) => (
                <li key={m.slag + m.ider.join()}>
                  <TriangleExclamationPoint className="i-tekst advarseltekst" aria-label="Merk:" /> {m.tekst}
                </li>
              ))}
              {merknader.length > 5 && <li>… og {merknader.length - 5} til. Radene er merket i lista.</li>}
            </ul>
          )}
          <div className="løperliste-rull løpertabell-rull" onPaste={limInn}>
            <table
              className={medLag ? 'løpertabell med-lag' : 'løpertabell'}
              style={{ '--kodelengde': lengsteKode(koder) } as CSSProperties}
            >
              <thead>
                <tr>
                  <th className="nr">Startnr</th>
                  <th className="navn">Navn</th>
                  {medLag && <th className="lag">Lag</th>}
                  {medEtappe && <th className="etappe">Etappe</th>}
                  <th className="gafling">Gafling</th>
                  <th className="bort" aria-label="Ta bort" />
                </tr>
              </thead>
              <tbody>
                {rader.map((l) => (
                  <Løperrad
                    key={l.id}
                    løper={l}
                    koder={koder}
                    kodeliste={`${id}-koder`}
                    medLag={medLag}
                    medEtappe={medEtappe}
                    kreverNavn={kreverNavn}
                    merket={merkede.has(l.id)}
                    onFelt={settFelt}
                    onTaBort={taBort}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {mange && (
            <datalist id={`${id}-koder`}>
              {koder.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          )}
          <p className="hjelp løperliste-sum">
            {rader.length === 1 ? '1 løper' : `${rader.length} løpere`}
          </p>
        </>
      )}
      {melding && (
        <p className="hjelp" role="status">
          {melding}
        </p>
      )}

      <details className="løperliste-flere">
        <summary>Startnummer, lag og nedlasting</summary>
        <label className="avkryss">
          <input
            type="checkbox"
            checked={medEtappe}
            disabled={medEtappe && !visLag}
            onChange={(e) => setVisLag(e.target.checked)}
          />
          <span>Lag og etapper, for stafett</span>
        </label>
        <form
          className="løperliste-linje"
          onSubmit={(e) => {
            e.preventDefault()
            if (Number.isInteger(nummer) && nummer >= 1) endre((alle) => medStartnummer(alle, nummer))
          }}
        >
          <label htmlFor={`${id}-fra`}>Gi startnummer fra</label>
          <input id={`${id}-fra`} type="number" min={1} inputMode="numeric" value={fra} onChange={(e) => setFra(e.target.value)} />
          <button type="submit" disabled={rader.length === 0}>
            Nummerer
          </button>
          <button type="button" disabled={rader.length < 2} onClick={() => endre(etterStartnummer)}>
            Ordne etter startnummer
          </button>
        </form>
        {!kreverNavn && (
          <form
            className="løperliste-linje"
            onSubmit={(e) => {
              e.preventDefault()
              if (gyldigUtenNavn) leggTil(raderUtenNavn(nr.fra, nr.til, nr.etapper, nyId), false)
            }}
          >
            <span>Rader uten navn, startnummer</span>
            <input
              type="number"
              min={1}
              aria-label="Fra startnummer"
              value={utenNavn.fra}
              onChange={(e) => setUtenNavn({ ...utenNavn, fra: e.target.value })}
            />
            <span>til</span>
            <input
              type="number"
              min={1}
              aria-label="Til startnummer"
              value={utenNavn.til}
              onChange={(e) => setUtenNavn({ ...utenNavn, til: e.target.value })}
            />
            <span>med</span>
            <input
              type="number"
              min={1}
              max={25}
              aria-label="Antall etapper"
              value={utenNavn.etapper}
              onChange={(e) => setUtenNavn({ ...utenNavn, etapper: e.target.value })}
            />
            <span>{nr.etapper === 1 ? 'etappe' : 'etapper'}</span>
            <button type="submit" disabled={!gyldigUtenNavn}>
              Lag radene
            </button>
          </form>
        )}
        {!kreverNavn && (
          <p className="hjelp">
            Da kan kartene trykkes før påmeldingen er klar. Lim inn lista med startnummer etterpå: navnene fylles inn,
            og gaflingene står.
          </p>
        )}
        <div className="knapperad">
          <button disabled={rader.length === 0} onClick={() => void kopier()}>
            Kopier lista
          </button>
          <button
            disabled={rader.length === 0}
            onClick={() => lastNedFil(tabellBlob(listetabell(rader)), `${filnavn}.csv`)}
          >
            Last ned som CSV
          </button>
          <button disabled={rader.length === 0} onClick={() => endre(() => [])}>
            Tøm lista
          </button>
        </div>
      </details>
    </div>
  )
}
