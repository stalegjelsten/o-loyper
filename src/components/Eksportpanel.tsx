import { RELIEFFSTYRKE, type Relieffstyrke } from '../lib/trykk/relieff'
import { Foldbolk } from './Foldbolk'
import { useMemo, useState, type ReactNode } from 'react'
import { feltendringer } from '../lib/commit'
import { csvBlob, lastNedFil, oversiktFilnavn, pdfBlob } from '../lib/eksport'
import { iofXmlBlob } from '../lib/iofXml'
import type { Løperlister } from '../lib/loperliste'
import { lesJson, skrivJson } from '../lib/lagring'
import type { Eksportark, Eksportutsnitt } from '../lib/trykk/eksportutsnitt'
import type { Gaflingsbilder, Liveloxløypefil, Liveloxtrykk } from '../lib/trykk/livelox'
import { BILDE_DPI } from '../lib/worldfil'
import { oppsummer, postoversikt, type OversiktArg } from '../lib/postoversikt'
import {
  erOcadSkrevetAvAppen,
  extensionOf,
  revisionFileName,
  type EventNaming,
  type Revision,
} from '../lib/revisions'

/** Bildeformatene kartet og løypene kan lastes ned i. */
export type Bildeformat = 'png' | 'jpeg'

/** Det som er valgt for filene til Livelox. */
export interface Liveloxeksportvalg {
  /** Styrken på høyderelieffet under kartet, eller null uten. */
  relieff: Relieffstyrke | null
  utenNordlinjer: boolean
  /** Kartet uten ramma, tittelen og logoene på arket. */
  utenLayout: boolean
  /** Kartet i oppløsningen Livelox anbefaler, framfor i 300 dpi. */
  anbefaltOppløsning: boolean
  løypetrykk: Liveloxtrykk
  løypefil: Liveloxløypefil
}

/** Det som er valgt for løypene som bilder til kartarkivet. */
export interface Løypebildeeksportvalg {
  format: Bildeformat
  dpi: number
  relieff: Relieffstyrke | null
  utenNordlinjer: boolean
  utenBeskrivelse: boolean
  /** Alle bildene får det egne utsnittet i `utsnitt`, framfor arket hver løype har. */
  egetUtsnitt: boolean
  /** Kartet uten løype også. */
  medUtenLøype: boolean
  /** Bildene av de gaflede løypene. Null når ingen løyper er gaflet. */
  gaflinger: { slag: Gaflingsbilder['slag']; medSamlet: boolean; bareValgte: boolean } | null
}

export interface EksportpanelProps extends OversiktArg {
  naming: EventNaming
  /**
   * Løypa som er valgt i toppbaren, når det er én.
   *
   * Står bare i teksten, men det er nettopp der det trengs: GPX-fila følger
   * valget, og den som tror han laster ned hele arrangementet skal se at han
   * får én løype før han går ut med klokka.
   */
  løypenavn?: string
  /**
   * Bygger og laster ned GPX-fila. Mangler når kartet verken er georeferert
   * eller kalibrert, for da finnes det ingen posisjoner å skrive.
   */
  onEksportGpx?: () => void
  /**
   * Kartets georeferering, til `Position` på postene i IOF XML-fila. Med den
   * legger løypa seg på plass i Livelox uten at postene må flyttes for hånd.
   * Mangler når kartet verken er georeferert eller kalibrert.
   */
  tilWgs84?: (x: number, y: number) => { lat: number; lon: number }
  /**
   * Lager og laster ned ZIP-en til Livelox: kartet uten løyper som
   * georeferert PNG, løypetrykket uten kart per løype og løypene, se
   * lib/trykk/livelox.ts. Mangler når kartfila ikke finnes.
   */
  onLivelox?: (valg: Liveloxeksportvalg) => Promise<{ løyper: number; målestokk?: number; advarsler: string[] }>
  /**
   * Kartet er georeferert i en UTM-sone Kartverket har terrengmodellen i, så
   * bildene av kartet kan få høyderelieff (lib/trykk/relieff.ts).
   */
  kanRelieff?: boolean
  /**
   * Antall poster GPX-fila vil inneholde.
   *
   * Eget tall fordi GPX-en følger løypevalget mens oversikten alltid tar med
   * alle postene: den som velger én løype vil ikke ha hele arrangementet på
   * klokka, men vil fortsatt ha kodelista komplett når enhetene programmeres.
   */
  gpxAntall: number
  /** Løperne og gaflingene deres, som kan følge med i IOF XML-fila. */
  løperlister?: Løperlister
  /**
   * Tegner hele kartet som PNG eller JPEG og laster det ned med world-fil og
   * .prj, i en ZIP eller hver for seg, se lib/worldfil.ts. Mangler når kartet
   * ikke er georeferert i UTM.
   */
  onKartbilde?: (valg: {
    format: Bildeformat
    dpi: number
    /** Én ZIP, eller bildet, world-fila og .prj lastet ned hver for seg. */
    somZip: boolean
    relieff: Relieffstyrke | null
  }) => Promise<{ bredde: number; høyde: number; dpi: number; epsg: number; advarsler?: string[] }>
  /**
   * Løypene som georefererte bilder med kartet under, ett per løype, i en
   * ZIP — til et kartarkiv, se lib/trykk/loypebildeEksport.ts. Mangler når
   * kartfila ikke finnes.
   */
  onLøypebilder?: (valg: Løypebildeeksportvalg) => Promise<{ bilder: number; advarsler: string[] }>
  /** Variantene av de gaflede løypene: hvor mange det er, og hvor mange som er valgt i Utskrift. */
  gaflinger?: { alle: number; valgte: number } | null
  /** Kartet er georeferert i UTM, så bildene av løypene får world-fil. */
  georeferert?: boolean
  /**
   * Løype- og kartversjonen som er i bruk nå, i den rekkefølgen de skal stå.
   * Eldre versjoner hentes i versjonsdialogen — det er historikk, ikke eksport.
   */
  gjeldendeFiler: Revision[]
  /** Versjoner det finnes en fil å laste ned for. Se db.listDownloadable. */
  nedlastbare: Set<string>
  /**
   * Kartversjoner fra kartarkivet brukeren bare kan bruke, ikke laste ned
   * (`låsteVersjoner` i `lib/kartfilrett.ts`).
   */
  låste?: Set<string>
  onLastNedFil: (revisionId: string) => Promise<void>
  /**
   * Laster ned løypefila og kartet etter hverandre. Løypefila peker på kartet
   * under navnet det lastes ned med (lib/kartreferanse.ts). Mangler uten kart.
   */
  onLastNedBegge?: () => Promise<void>
  /** OCAD-løypefila som Purple Pen-fil. Mangler når løypefila ikke er fra OCAD. */
  onSomPurplePen?: () => Promise<string[] | undefined>
  /** Løypene som en ny OCAD-løypefil. Mangler når løypefila alt er fra OCAD. */
  onSomOcad?: (versjon: OcadUtformat) => Promise<string[] | undefined>
  /** Om nye versjoner lastes ned av seg selv på denne enheten. Se lib/sikkerhetskopi.ts. */
  lastNedVedLagring?: boolean
  /** Slår det av eller på. Slås det på, lastes filene som er i bruk ned med én gang. */
  onLastNedVedLagring?: (på: boolean) => Promise<void>
  /**
   * Hvor mye av kartet som er med: arket til en av utskriftene, eller et eget
   * utsnitt dratt ut i kartet, se lib/trykk/eksportutsnitt.ts.
   */
  utsnitt?: {
    valg: Eksportutsnitt
    ark: Eksportark[]
    onVelg: (valgt: Eksportutsnitt['valgt']) => void
    /** Setter i gang eller avslutter draget av utsnittet i kartet. */
    onEndre: (på: boolean) => void
    endrer: boolean
    /** Størrelsen på det egne utsnittet i terrenget, som «2,1 × 1,4 km». */
    størrelse: string | null
  }
  /** Det som står i bolken «Kartet» etter bildet, som Garmin-klokka. */
  kartverktøy?: ReactNode
}

/** Formatet OCAD-løypefila lages i: 2018 for nyere OCAD, 9 for OCAD 9 og nyere. */
export type OcadUtformat = 9 | 2018

/**
 * Høyderelieffet huskes på enheten, for hver eksport for seg: den som vil ha
 * terrenget i kartarkivet, vil ikke nødvendigvis ha det i Livelox.
 */
function lesRelieffvalg(nøkkel: string): Relieffstyrke | null {
  try {
    const v = localStorage.getItem(nøkkel)
    return v !== null && v in RELIEFFSTYRKE ? (v as Relieffstyrke) : null
  } catch {
    return null
  }
}

function useRelieffvalg(nøkkel: string) {
  const [valg, setValg] = useState<Relieffstyrke | null>(() => lesRelieffvalg(nøkkel))
  const velg = (v: Relieffstyrke | null) => {
    setValg(v)
    try {
      localStorage.setItem(nøkkel, v ?? 'av')
    } catch {
      // Uten localStorage huskes valget bare så lenge panelet er åpent.
    }
  }
  return [valg, velg] as const
}

/** Et av/på-valg husket på enheten. */
function useHuskaBryter(nøkkel: string, standard: boolean) {
  const [på, setPå] = useState(() => lesJson<boolean>(nøkkel) ?? standard)
  const velg = (v: boolean) => {
    setPå(v)
    skrivJson(nøkkel, v)
  }
  return [på, velg] as const
}

/** Ett av flere valg husket på enheten. Noe annet enn `lovlige` er det første av dem. */
function useHuskaValg<T extends string>(nøkkel: string, lovlige: readonly [T, ...T[]]) {
  const [valg, setValg] = useState<T>(() => {
    const v = lesJson<T>(nøkkel)
    return v !== null && lovlige.includes(v) ? v : lovlige[0]
  })
  const velg = (v: T) => {
    setValg(v)
    skrivJson(nøkkel, v)
  }
  return [valg, velg] as const
}

function Avkryss({ navn, på, onVelg }: { navn: string; på: boolean; onVelg: (på: boolean) => void }) {
  return (
    <label className="avkryss">
      <input type="checkbox" checked={på} onChange={(e) => onVelg(e.target.checked)} />
      <span>{navn}</span>
    </label>
  )
}

function Velger<T extends string>({
  etikett,
  verdi,
  valg,
  onVelg,
}: {
  etikett: string
  verdi: T
  valg: readonly (readonly [T, string])[]
  onVelg: (v: T) => void
}) {
  return (
    <select aria-label={etikett} value={verdi} onChange={(e) => onVelg(e.target.value as T)}>
      {valg.map(([v, navn]) => (
        <option key={v} value={v}>
          {navn}
        </option>
      ))}
    </select>
  )
}

/** Det egne utsnittet: hvor stort det er, og knappen som lar det dras i kartet. */
function Utsnittslinje({ utsnitt }: { utsnitt: NonNullable<EksportpanelProps['utsnitt']> }) {
  return (
    <span className="eksportvalg-valg">
      <button type="button" className="liten" aria-pressed={utsnitt.endrer} onClick={() => utsnitt.onEndre(!utsnitt.endrer)}>
        {utsnitt.endrer ? 'Ferdig med utsnittet' : 'Endre utsnittet i kartet'}
      </button>
      {utsnitt.størrelse && <small>{utsnitt.størrelse}</small>}
    </span>
  )
}

/** Velgeren for høyderelieffet, felles for bildene av kartet. */
function Relieffvelger({
  verdi,
  onVelg,
  etikett = 'Høyderelieff',
}: {
  verdi: Relieffstyrke | null
  onVelg: (v: Relieffstyrke | null) => void
  etikett?: string
}) {
  return (
    <select
      aria-label={etikett}
      value={verdi ?? 'av'}
      onChange={(e) => onVelg(e.target.value === 'av' ? null : (e.target.value as Relieffstyrke))}
    >
      <option value="av">Uten høyderelieff</option>
      <option value="svak">Høyderelieff, svakt</option>
      <option value="middels">Høyderelieff, middels</option>
      <option value="sterk">Høyderelieff, sterkt</option>
    </select>
  )
}

const RELIEFFTEKST =
  ' Med høyderelieff ligger terrenget skyggelagt i morgenlys (alpenglow) under kartet, fra Kartverkets terrengmodell, som nettleseren henter mens kartet tegnes.'

/**
 * Alt som kan tas med ut av appen, i sidepanelet i Eksport.
 *
 * Eksportene lå i en lang dialog før, og før det spredt: GPX-en øverst i
 * postlista, regneark og PDF nederst i postoversikten, og løype- og kartfila
 * som en knapp per rad i versjonsdialogen. Nå står de i panelet til høyre,
 * med kartet framme, i fire bolker som legges sammen — Postene, Løypene,
 * Kartet og Filene — så man finner fram uten å rulle gjennom alt.
 *
 * Postoversikten beholder sine egne knapper: der har man tabellen foran seg,
 * og å måtte lukke den for å laste den ned ville vært en omvei.
 */
export function Eksportpanel({
  event,
  statuses,
  annotations,
  controls,
  naming,
  løypenavn,
  onEksportGpx,
  tilWgs84,
  onLivelox,
  kanRelieff = false,
  gpxAntall,
  løperlister,
  onKartbilde,
  onLøypebilder,
  gaflinger = null,
  georeferert = false,
  gjeldendeFiler,
  nedlastbare,
  låste,
  onLastNedFil,
  onLastNedBegge,
  onSomPurplePen,
  onSomOcad,
  lastNedVedLagring = false,
  onLastNedVedLagring,
  utsnitt,
  kartverktøy,
}: EksportpanelProps) {
  const [jobber, setJobber] = useState<string | null>(null)
  const [autoNedlasting, setAutoNedlasting] = useState(lastNedVedLagring)
  const [feil, setFeil] = useState<string | null>(null)
  const [bildeformat, setBildeformat] = useState<Bildeformat>('png')
  const [bildeDpi, setBildeDpi] = useState<number>(BILDE_DPI[0])
  const [bildeZip, setBildeZip] = useState(true)
  const [bildeSvar, setBildeSvar] = useState<string | null>(null)
  const [løypeformat, setLøypeformat] = useState<Bildeformat>('png')
  const [løypeDpi, setLøypeDpi] = useState<number>(BILDE_DPI[BILDE_DPI.length - 1])
  const [løypeSvar, setLøypeSvar] = useState<string | null>(null)
  const [ocadformat, setOcadformat] = useState<OcadUtformat>(2018)
  const [liveloxRelieff, velgLiveloxRelieff] = useRelieffvalg('livelox.relieff')
  const [liveloxNord, setLiveloxNord] = useHuskaBryter('livelox.nordlinjer', false)
  const [liveloxLayout, setLiveloxLayout] = useHuskaBryter('livelox.layout', true)
  const [liveloxOppløsning, setLiveloxOppløsning] = useHuskaValg('livelox.opplosning', ['300', 'anbefalt'])
  const [liveloxTrykk, setLiveloxTrykk] = useHuskaValg('livelox.loypetrykk', ['svg', 'pdf', 'uten'])
  const [liveloxLøypefil, setLiveloxLøypefil] = useHuskaValg('livelox.loypefil', ['iof', 'ppen', 'uten'])
  const [løypeNord, setLøypeNord] = useHuskaBryter('loypebilder.nordlinjer', false)
  const [løypeBeskrivelse, setLøypeBeskrivelse] = useHuskaBryter('loypebilder.beskrivelse', false)
  const [løypeBlankt, setLøypeBlankt] = useHuskaBryter('loypebilder.utenloype', false)
  const [gaflingsslag, setGaflingsslag] = useHuskaValg('loypebilder.gaflinger', ['tonet', 'hver', 'samlet'])
  const [gaflingSamlet, setGaflingSamlet] = useHuskaBryter('loypebilder.gaflinger.samlet', true)
  const [bareValgte, setBareValgte] = useHuskaBryter('loypebilder.gaflinger.valgte', true)
  const [løypeEget, setLøypeEget] = useHuskaBryter('loypebilder.egetutsnitt', false)
  const harEget = Boolean(utsnitt?.valg.eget)
  const liveloxArk = utsnitt?.valg.valgt === 'eget' ? null : (utsnitt?.valg.valgt.ark ?? '')
  const [kartRelieff, velgKartRelieff] = useRelieffvalg('kartbilde.relieff')
  const [løypeRelieff, velgLøypeRelieff] = useRelieffvalg('loypebilder.relieff')

  const rader = useMemo(
    () => postoversikt({ event, statuses, annotations, controls }),
    [event, statuses, annotations, controls],
  )
  const sum = useMemo(() => oppsummer(rader), [rader])

  const lastNed = (blob: Blob, endelse: string) => {
    lastNedFil(blob, oversiktFilnavn(naming, endelse))
  }

  const [svar, setSvar] = useState<string[] | null>(null)

  /** Kjører en nedlasting, med «Tegner …» på knappen og feilen over panelet. */
  const kjør = async (hva: string, gjør: () => Promise<void>, feiltekst = 'Klarte ikke å laste ned fila.') => {
    setFeil(null)
    setJobber(hva)
    try {
      await gjør()
    } catch (e) {
      setFeil(e instanceof Error ? e.message : feiltekst)
    } finally {
      setJobber(null)
    }
  }

  // Samme fil som arrangørsystemet henter fra serveren: versjonen som er i bruk,
  // uten feltrettelsene. To veier til «løypene som IOF XML» som ga hver sin fil,
  // ville vært verre enn ingen. Det eneste denne har i tillegg, er GPS-posisjonen
  // på postene, som serveren ikke kan regne ut (se iofXml.ts).
  const løyperevisjon = gjeldendeFiler.find((r) => r.kind === 'løype')
  const venter = useMemo(
    () => feltendringer(event, statuses).length,
    [event, statuses],
  )
  const antallLøpere = event.courses.reduce(
    (sum, l) => sum + (løperlister?.[l.id]?.filter((r) => r.gafling).length ?? 0),
    0,
  )
  const [medLøpere, setMedLøpere] = useState(true)
  const lastNedIof = () => {
    lastNedFil(
      iofXmlBlob(event, {
        navn: naming.title,
        dato: naming.eventDate,
        laget: løyperevisjon?.at,
        tilWgs84,
        ...(antallLøpere > 0 && medLøpere ? { løperlister } : {}),
      }),
      løyperevisjon
        ? revisionFileName(løyperevisjon, naming, '.xml')
        : `${naming.eventDate} ${naming.title} løyper.xml`,
    )
  }

  const [liveloxSvar, setLiveloxSvar] = useState<string | null>(null)
  const lagLivelox = () =>
    kjør(
      'livelox',
      async () => {
        if (!onLivelox) return
        setLiveloxSvar(null)
        const r = await onLivelox({
          relieff: kanRelieff ? liveloxRelieff : null,
          utenNordlinjer: !liveloxNord,
          utenLayout: !liveloxLayout,
          anbefaltOppløsning: liveloxOppløsning === 'anbefalt',
          løypetrykk: liveloxTrykk,
          løypefil: liveloxLøypefil,
        })
        setLiveloxSvar(
          `${r.løyper === 1 ? '1 løype' : `${r.løyper} løyper`} lastet ned.` +
            (r.målestokk ? ` Målestokken i Livelox er 1:${r.målestokk.toLocaleString('nb-NO')}, for kartet og løypetrykket.` : '') +
            (r.advarsler.length > 0 ? ` ${r.advarsler.join(' ')}` : ''),
        )
      },
      'Klarte ikke å lage filene til Livelox.',
    )

  const lagLøypebilder = () =>
    kjør(
      'løypebilder',
      async () => {
        if (!onLøypebilder) return
        setLøypeSvar(null)
        const r = await onLøypebilder({
          format: løypeformat,
          dpi: løypeDpi,
          relieff: kanRelieff ? løypeRelieff : null,
          utenNordlinjer: !løypeNord,
          utenBeskrivelse: !løypeBeskrivelse,
          egetUtsnitt: løypeEget && harEget,
          medUtenLøype: løypeBlankt,
          gaflinger: gaflinger
            ? {
                slag: gaflingsslag,
                medSamlet: gaflingsslag !== 'samlet' && gaflingSamlet,
                bareValgte: bareValgte && gaflinger.valgte < gaflinger.alle,
              }
            : null,
        })
        setLøypeSvar(
          `${r.bilder === 1 ? '1 bilde' : `${r.bilder} bilder`} lastet ned.` +
            (r.advarsler.length > 0 ? ` ${r.advarsler.join(' ')}` : ''),
        )
      },
      'Klarte ikke å tegne løypene.',
    )

  const lagKartbilde = () =>
    kjør(
      'kartbilde',
      async () => {
        if (!onKartbilde) return
        setBildeSvar(null)
        const r = await onKartbilde({
          format: bildeformat,
          dpi: bildeDpi,
          somZip: bildeZip,
          relieff: kanRelieff ? kartRelieff : null,
        })
        setBildeSvar(
          `${r.bredde} × ${r.høyde} piksler, ${r.dpi} dpi, EPSG:${r.epsg}` +
            (r.dpi < bildeDpi ? ' — oppløsningen er satt ned, for kartet er stort.' : '.') +
            (r.advarsler?.length ? ` ${r.advarsler.join(' ')}` : ''),
        )
      },
      'Klarte ikke å tegne kartet.',
    )

  const byttAutoNedlasting = async (på: boolean) => {
    const forrige = autoNedlasting
    setAutoNedlasting(på)
    setFeil(null)
    try {
      await onLastNedVedLagring?.(på)
    } catch (e) {
      setAutoNedlasting(forrige)
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å laste ned filene.')
    }
  }

  const gjelder = løypenavn
    ? `løypa ${løypenavn}, ${gpxAntall} poster`
    : `alle postene i arrangementet, ${gpxAntall} i alt`

  const tegner = (relieff: Relieffstyrke | null) => (relieff && kanRelieff ? 'Henter terrenget …' : 'Tegner …')

  return (
    <div className="eksportpanel">
      {feil && (
        <p className="feil" role="alert">
          {feil}
        </p>
      )}

      {/* Rekkefølgen følger hvor tidlig i forberedelsene formatet brukes:
          klokka programmeres før man drar ut, regnearket når enhetene
          settes opp, og papiret sist — det skrives ut når resten er klart. */}
      <Foldbolk nøkkel="eksport.poster" tittel="Postene" sammendrag="GPX, CSV, PDF">
        <Valg
          tittel="GPX til GPS-klokke"
          forklaring={
            onEksportGpx
              ? `Ett veipunkt per post, med koden som navn og postbeskrivelsen som detalj. Gjelder ${gjelder}.`
              : 'Kartet må georefereres eller kalibreres først — uten det vet ikke appen hvor postene ligger i virkeligheten.'
          }
          knapp="Last ned GPX"
          disabled={!onEksportGpx || gpxAntall === 0}
          onClick={() => onEksportGpx?.()}
        />

        <Valg
          tittel="Postoversikt som regneark"
          forklaring={`Én linje per post med kode, rolle, status, antall enheter og notater. ${sum.poster} poster, ${sum.enheter} stemplingsenheter.`}
          knapp="Last ned CSV"
          disabled={rader.length === 0}
          onClick={() => lastNed(csvBlob(rader), '.csv')}
        />

        <Valg
          tittel="Postoversikt som PDF"
          forklaring="Den samme lista satt opp som en tabell på liggende A4, til den som vil ha den på papir i bilen."
          knapp="Last ned PDF"
          disabled={rader.length === 0}
          onClick={() => lastNed(pdfBlob(rader, naming), '.pdf')}
        />
      </Foldbolk>

      <Foldbolk nøkkel="eksport.loyper" tittel="Løypene" sammendrag="IOF XML, Livelox, bilder">
        <Valg
          tittel="Løypene som IOF XML"
          forklaring={
            'Poster, løyper med lengde og strekk, og klassene per løype — formatet tidtaker- og arrangørsystemer leser. ' +
            (tilWgs84
              ? 'Postene har GPS-posisjon, så de legger seg på plass i kartprogrammer og Livelox. '
              : 'Kartet er ikke georeferert, så Livelox får ikke vite hvor postene ligger — georeferer eller kalibrer kartet først. ') +
            (venter > 0
              ? `Gjelder versjonen som er i bruk: ${venter === 1 ? '1 post' : `${venter} poster`} med rettelser gjort i appen er ikke med før de er skrevet inn i en ny versjon.`
              : 'Gjelder versjonen som er i bruk.')
          }
          knapp="Last ned IOF XML"
          disabled={event.courses.length === 0}
          onClick={lastNedIof}
        />
        {antallLøpere > 0 && (
          <label className="avkryss">
            <input type="checkbox" checked={medLøpere} onChange={(e) => setMedLøpere(e.target.checked)} />
            <span>
              Ta med løperne fra løperlista ({antallLøpere})
              <small> Navn, startnummer og gafling, så tidtakersystemet vet hvem som løper hva.</small>
            </span>
          </label>
        )}

        <div className="eksportvalg">
          <div className="eksportvalg-tekst">
            <strong>Løypene som bilder, til kartarkivet</strong>
            <small>
              {'Kartet med løypetrykket oppå, ett bilde per løype på arket den har i Utskrift, eller i et eget utsnitt, i én ZIP. ' +
                (georeferert
                  ? 'Bildene har plasseringen i seg, og world-fil og .prj ved siden av, så kartarkivet, QGIS og OCAD legger dem rett på plass.'
                  : 'Kartet er ikke georeferert i UTM, så bildene får ingen world-fil.') +
                (kanRelieff ? RELIEFFTEKST : '')}
              {løypeSvar && <> {løypeSvar}</>}
            </small>
            {utsnitt && (
              <span className="eksportvalg-valg">
                <select
                  aria-label="Utsnitt for løypene"
                  value={løypeEget && harEget ? 'eget' : 'ark'}
                  onChange={(e) => {
                    setLøypeEget(e.target.value === 'eget')
                    if (e.target.value === 'eget' && !harEget) utsnitt.onEndre(true)
                  }}
                >
                  <option value="ark">Arket til hver løype</option>
                  <option value="eget">Eget utsnitt</option>
                </select>
              </span>
            )}
            {utsnitt && løypeEget && harEget && <Utsnittslinje utsnitt={utsnitt} />}
            <span className="eksportvalg-valg">
              <Avkryss navn="Nordlinjer" på={løypeNord} onVelg={setLøypeNord} />
              <Avkryss navn="Postbeskrivelse" på={løypeBeskrivelse} onVelg={setLøypeBeskrivelse} />
              <Avkryss navn="Også kartet uten løype" på={løypeBlankt} onVelg={setLøypeBlankt} />
            </span>
            {gaflinger && (
              <>
                <span className="eksportvalg-valg">
                  <Velger
                    etikett="Gaflede løyper"
                    verdi={gaflingsslag}
                    onVelg={setGaflingsslag}
                    valg={[
                      ['tonet', 'Hver gafling, de andre tonet ned'],
                      ['hver', 'Hver gafling for seg'],
                      ['samlet', 'Alle gaflingene på ett kart'],
                    ]}
                  />
                  {gaflingsslag !== 'samlet' && (
                    <Avkryss navn="Også alle gaflingene på ett kart" på={gaflingSamlet} onVelg={setGaflingSamlet} />
                  )}
                  {gaflingsslag !== 'samlet' && gaflinger.valgte < gaflinger.alle && (
                    <Avkryss
                      navn={`Bare de ${gaflinger.valgte} av ${gaflinger.alle} gaflingene som er valgt i Utskrift`}
                      på={bareValgte}
                      onVelg={setBareValgte}
                    />
                  )}
                </span>
                {gaflingsslag === 'tonet' && (
                  <small>
                    Løypa står som på utskriften. Postene i greinene den ikke går, er halvt gjennomsiktige, i
                    fargen til greina og med bokstaven dens.
                  </small>
                )}
              </>
            )}
            <span className="eksportvalg-valg">
              <Formatvelger etikett="Bildeformat for løypene" verdi={løypeformat} onVelg={setLøypeformat} />
              <Dpivelger etikett="Oppløsning for løypene" verdi={løypeDpi} onVelg={setLøypeDpi} />
              {kanRelieff && (
                <Relieffvelger etikett="Høyderelieff for løypene" verdi={løypeRelieff} onVelg={velgLøypeRelieff} />
              )}
            </span>
          </div>
          <button
            disabled={!onLøypebilder || event.courses.length === 0 || jobber !== null}
            onClick={() => void lagLøypebilder()}
          >
            {jobber === 'løypebilder' ? tegner(løypeRelieff) : 'Last ned bildene'}
          </button>
        </div>

        <div className="eksportvalg">
          <div className="eksportvalg-tekst">
            <strong>Til Livelox</strong>
            <small>
              {'Kartet uten poster, løypetrykket uten kart og løypene, i én ZIP med mappene «Kart» og «Løyper», etter de to sidene i Livelox de lastes opp på. ' +
                (tilWgs84
                  ? 'Kartet har plasseringen i seg og i world-fila, og postene GPS-posisjon, så alt legger seg på plass. '
                  : 'Kartet er ikke georeferert, så kartet og postene må legges på plass der. ') +
                'Postene står der de er satt ut.'}
              {kanRelieff ? RELIEFFTEKST : ''}
              {liveloxSvar && <> {liveloxSvar}</>}
            </small>
            {utsnitt && (
              <span className="eksportvalg-valg">
                <select
                  aria-label="Utsnitt for kartet til Livelox"
                  value={liveloxArk === null ? 'eget' : `ark:${utsnitt.ark.some((a) => a.nøkkel === liveloxArk) ? liveloxArk : ''}`}
                  onChange={(e) =>
                    utsnitt.onVelg(e.target.value === 'eget' ? 'eget' : { ark: e.target.value.slice(4) })
                  }
                >
                  <optgroup label="Utsnittet fra Utskrift">
                    {utsnitt.ark.map((a) => (
                      <option key={a.nøkkel} value={`ark:${a.nøkkel}`}>
                        Arket til {a.navn}
                      </option>
                    ))}
                  </optgroup>
                  <option value="eget">Eget utsnitt</option>
                </select>
              </span>
            )}
            {utsnitt && liveloxArk === null && <Utsnittslinje utsnitt={utsnitt} />}
            <span className="eksportvalg-valg">
              <Velger
                etikett="Oppløsning for kartet til Livelox"
                verdi={liveloxOppløsning}
                onVelg={setLiveloxOppløsning}
                valg={[
                  ['300', 'Kart i 300 dpi'],
                  ['anbefalt', 'Kart som Livelox anbefaler'],
                ]}
              />
              {kanRelieff && <Relieffvelger verdi={liveloxRelieff} onVelg={velgLiveloxRelieff} />}
              <Avkryss navn="Nordlinjer" på={liveloxNord} onVelg={setLiveloxNord} />
              {liveloxArk !== null && (
                <Avkryss navn="Ramme og tittel på kartet" på={liveloxLayout} onVelg={setLiveloxLayout} />
              )}
            </span>
            <span className="eksportvalg-valg">
              <Velger
                etikett="Løypetrykk"
                verdi={liveloxTrykk}
                onVelg={setLiveloxTrykk}
                valg={[
                  ['svg', 'Løypetrykk som SVG'],
                  ['pdf', 'Løypetrykk som PDF'],
                  ['uten', 'Uten løypetrykk'],
                ]}
              />
              <Velger
                etikett="Løypefil"
                verdi={liveloxLøypefil}
                onVelg={setLiveloxLøypefil}
                valg={[
                  ['iof', 'Poster som IOF XML'],
                  ['ppen', 'Poster som Purple Pen-fil'],
                  ['uten', 'Uten poster'],
                ]}
              />
            </span>
            <small>
              {liveloxTrykk === 'uten'
                ? 'Uten løypetrykk tegner Livelox løypene selv, uten kuttede ringer og streker, forbudte områder og flyttede postnumre.'
                : 'Løypetrykket gir kuttede ringer og streker, forbudte områder og flyttede postnumre, også sammen med IOF XML.'}
              {liveloxLøypefil === 'ppen' &&
                ' Purple Pen-fila har ingen georeferering, så postene må dras på plass i Livelox. IOF XML gjør det av seg selv.'}
              {liveloxLøypefil === 'uten' && ' Uten poster må løypene alt ligge i Livelox.'}
            </small>
          </div>
          <button
            disabled={!onLivelox || event.courses.length === 0 || jobber !== null}
            onClick={() => void lagLivelox()}
          >
            {jobber === 'livelox' ? tegner(liveloxRelieff) : 'Last ned til Livelox'}
          </button>
        </div>
      </Foldbolk>

      <Foldbolk nøkkel="eksport.kart" tittel="Kartet" sammendrag="Bilde, klokke">
        <div className="eksportvalg">
          <div className="eksportvalg-tekst">
            <strong>Kartet som georeferert bilde</strong>
            <small>
              {onKartbilde
                ? `Hele kartet uten løyper, med world-fil (${bildeformat === 'png' ? '.pgw' : '.jgw'}) og .prj, i en ZIP eller som tre filer — QGIS, OCAD og OpenOrienteering Mapper legger det rett på plass. PNG er skarpest, JPEG minst.`
                : 'Kartet må være georeferert i UTM, fra kartfila eller med en kalibrering, for at bildet skal kunne legges på plass.'}
              {onKartbilde && kanRelieff ? RELIEFFTEKST : ''}
              {bildeSvar && <> {bildeSvar}</>}
            </small>
            {onKartbilde && (
              <span className="eksportvalg-valg">
                <Formatvelger etikett="Bildeformat" verdi={bildeformat} onVelg={setBildeformat} />
                <Dpivelger etikett="Oppløsning" verdi={bildeDpi} onVelg={setBildeDpi} />
                {/* Tre nedlastinger på rad kan få nettleseren til å spørre om
                    lov først; ZIP-en er derfor standard. */}
                <select
                  aria-label="Pakking"
                  value={bildeZip ? 'zip' : 'filer'}
                  onChange={(e) => setBildeZip(e.target.value === 'zip')}
                >
                  <option value="zip">I en ZIP</option>
                  <option value="filer">Egne filer</option>
                </select>
                {kanRelieff && (
                  <Relieffvelger etikett="Høyderelieff for kartet" verdi={kartRelieff} onVelg={velgKartRelieff} />
                )}
              </span>
            )}
          </div>
          <button disabled={!onKartbilde || jobber !== null} onClick={() => void lagKartbilde()}>
            {jobber === 'kartbilde' ? tegner(kartRelieff) : 'Last ned bilde'}
          </button>
        </div>
        {kartverktøy}
      </Foldbolk>

      <Foldbolk nøkkel="eksport.filer" tittel="Filene" sammendrag="Løypefil og kart">
        {gjeldendeFiler.some(erOcadSkrevetAvAppen) && (
          <div className="varsel" role="note">
            <strong>OCAD-filer skrevet av appen</strong>
            <p>
              Filene merket under har appen skrevet endringer inn i. De er til feltarbeid og
              utskrift, ikke nye originalfiler: appen er ikke OCAD, og en feil i fila synes
              ikke alltid med en gang. Behold originalfilene, og la karttegneren eller
              løypeleggeren gjøre endringene der, i OCAD eller OpenOrienteering Mapper.
            </p>
          </div>
        )}

        {gjeldendeFiler.map((revision) => (
          <Filvalg
            key={revision.id}
            revision={revision}
            naming={naming}
            finnes={nedlastbare.has(revision.id)}
            bareBruk={låste?.has(revision.id) ?? false}
            jobber={jobber === revision.id}
            låst={jobber !== null}
            onClick={() => void kjør(revision.id, () => onLastNedFil(revision.id))}
          />
        ))}

        {onLastNedBegge && (
          <Valg
            tittel="Løypefila og kartet sammen"
            forklaring="Begge filene etter hverandre. Løypefila peker på kartet under navnet det får her, så Purple Pen og OCAD finner det med en gang når de ligger i samme mappe."
            knapp={jobber === 'begge' ? 'Laster ned …' : 'Last ned begge'}
            disabled={jobber !== null}
            onClick={() => void kjør('begge', onLastNedBegge)}
          />
        )}

        {onSomPurplePen && (
          <Valg
            tittel="Løypene som Purple Pen-fil"
            forklaring="OCAD-løypefila gjort om til .ppen, med kartet over som bakgrunn. Last ned kartet til samme mappe."
            knapp={jobber === 'ppen' ? 'Laster ned …' : 'Last ned .ppen'}
            disabled={jobber !== null}
            onClick={() =>
              void kjør('ppen', async () => setSvar((await onSomPurplePen()) ?? []))
            }
          />
        )}
        {onSomOcad && (
          <div className="eksportvalg">
            <div className="eksportvalg-tekst">
              <strong>Løypene som OCAD-løypefil</strong>
              <small>
                {ocadformat === 2018
                  ? 'En løypefil i OCAD 2018-format, som OCAD 2018 og nyere åpner,'
                  : 'En løypefil i OCAD 9-format, som OCAD 9 og nyere åpner,'}{' '}
                med postene, beskrivelsene, løypene, knekk og flyttede nummer, georeferert som kartet.
                Påtrykk, layout, klasser og merket løype er ikke med. Last ned kartet til samme mappe.
              </small>
              <span className="eksportvalg-valg">
                <select
                  aria-label="OCAD-versjon"
                  value={ocadformat}
                  onChange={(e) => setOcadformat(Number(e.target.value) as OcadUtformat)}
                >
                  <option value={2018}>OCAD 2018</option>
                  <option value={9}>OCAD 9</option>
                </select>
              </span>
            </div>
            <button
              disabled={jobber !== null}
              onClick={() =>
                void kjør('ocad', async () => setSvar((await onSomOcad(ocadformat)) ?? []))
              }
            >
              {jobber === 'ocad' ? 'Laster ned …' : 'Last ned .ocd'}
            </button>
          </div>
        )}
        {svar && svar.length > 0 && (
          <ul className="hjelp">
            {svar.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}

        <p className="hjelp">
          Dette er versjonene som er i bruk nå. Løypefila peker på kartet under
          navnet det får her. Eldre versjoner hentes i versjonsdialogen.
        </p>

        {onLastNedVedLagring && (
          <label className="eksportvalg avkryssing">
            <input
              type="checkbox"
              checked={autoNedlasting}
              onChange={(e) => void byttAutoNedlasting(e.target.checked)}
            />
            <span className="eksportvalg-tekst">
              <strong>Last ned hver ny versjon på denne enheten</strong>
              <small>
                Når en løypeversjon lagres eller en kartversjon lages her, lastes
                fila ned med én gang — kartet følger med løypa når det er nytt.
                En sikkerhetskopi på egen disk, om serveren skulle bli borte før
                løpet. Slås det på, lastes filene som er i bruk ned nå.
              </small>
            </span>
          </label>
        )}
      </Foldbolk>
    </div>
  )
}

function Formatvelger({
  etikett,
  verdi,
  onVelg,
}: {
  etikett: string
  verdi: Bildeformat
  onVelg: (v: Bildeformat) => void
}) {
  return (
    <select aria-label={etikett} value={verdi} onChange={(e) => onVelg(e.target.value as Bildeformat)}>
      <option value="png">PNG</option>
      <option value="jpeg">JPEG</option>
    </select>
  )
}

function Dpivelger({ etikett, verdi, onVelg }: { etikett: string; verdi: number; onVelg: (v: number) => void }) {
  return (
    <select aria-label={etikett} value={verdi} onChange={(e) => onVelg(Number(e.target.value))}>
      {BILDE_DPI.map((d) => (
        <option key={d} value={d}>
          {d} dpi
        </option>
      ))}
    </select>
  )
}

/** En eksport: hva den er, hvorfor man vil ha den, og knappen som gir den. */
function Valg({
  tittel,
  forklaring,
  knapp,
  disabled,
  onClick,
}: {
  tittel: string
  forklaring: string
  knapp: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <div className="eksportvalg">
      <div className="eksportvalg-tekst">
        <strong>{tittel}</strong>
        <small>{forklaring}</small>
      </div>
      <button disabled={disabled} onClick={onClick}>
        {knapp}
      </button>
    </div>
  )
}

/**
 * Løype- eller kartfila slik den ble lastet opp.
 *
 * Arrangementer fra før originalfilene ble tatt vare på, og versjoner appen
 * selv har laget av feltrettelser, har ingen fil å gi tilbake. Da sier raden
 * det framfor å tilby en knapp som feiler når den trykkes.
 */
function Filvalg({
  revision,
  naming,
  finnes,
  bareBruk,
  jobber,
  låst,
  onClick,
}: {
  revision: Revision
  naming: EventNaming
  finnes: boolean
  /** Kartet er fra kartarkivet, og brukeren kan bare bruke det. */
  bareBruk: boolean
  jobber: boolean
  låst: boolean
  onClick: () => void
}) {
  const hva = revision.kind === 'løype' ? 'Løypefil' : 'Bakgrunnskart'
  const navn = revisionFileName(
    revision,
    naming,
    extensionOf(revision.fileName) || (revision.kind === 'kart' ? '.ocd' : ''),
  )

  return (
    <div className="eksportvalg">
      <div className="eksportvalg-tekst">
        <strong>
          {hva} v{revision.n}
        </strong>
        <small>
          {bareBruk
            ? 'Kartet er fra kartarkivet. Du kan legge løyper på det og skrive ut, men ikke laste ned kartfila.'
            : finnes
              ? navn
              : 'Fila ligger ikke på denne enheten.'}
        </small>
        {erOcadSkrevetAvAppen(revision) && (
          <small className="eksport-appfil">
            Skrevet av appen — ikke bruk den som ny originalfil
          </small>
        )}
      </div>
      {/* Knappeteksten er den samme på begge radene, og «Last ned, Last ned»
          sier ingenting til den som hører lista framfor å se den. Filnavnet
          står i `title` og i teksten ved siden av. */}
      {!bareBruk && (
        <button
          disabled={!finnes || låst}
          onClick={onClick}
          title={navn}
          aria-label={`Last ned ${hva.toLowerCase()} v${revision.n}`}
        >
          {jobber ? 'Laster ned …' : 'Last ned'}
        </button>
      )}
    </div>
  )
}
