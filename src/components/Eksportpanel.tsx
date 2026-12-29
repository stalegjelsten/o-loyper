import { ChevronLeft, FileDown, Files, FileText, FolderDown, Image, Images, Map as MapIcon, MapPin, Route, Table, Timer } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { feltendringer } from '../lib/commit'
import { csvBlob, lastNedFil, oversiktFilnavn, pdfBlob } from '../lib/eksport'
import { iofXmlBlob } from '../lib/iofXml'
import type { Løperlister } from '../lib/loperliste'
import { Foldbolk } from './Foldbolk'
import { lesJson, skrivJson } from '../lib/lagring'
import type { Eksportark, Eksportutsnitt } from '../lib/trykk/eksportutsnitt'
import type { Gaflingsbilder, Liveloxløypefil, Liveloxtrykk } from '../lib/trykk/livelox'
import type { Trykkdekning, Trykkmåte } from '../lib/trykk/loypeTegner'
import { RELIEFFSTYRKE, type Relieffstyrke } from '../lib/trykk/relieff'
import { BILDE_DPI } from '../lib/worldfil'
import { brukerEnheter } from '../lib/postmarkering'
import { oppsummer, postoversikt, type OversiktArg } from '../lib/postoversikt'
import {
  erOcadSkrevetAvAppen,
  extensionOf,
  revisionFileName,
  type EventNaming,
  type Revision,
} from '../lib/revisions'
import { type Verktoy, Verktoyliste } from './VerktoyMeny'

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
  /** Hvordan løypetrykket ligger på kartet: blandet (multiply), gjennomsiktig eller heldekkende. */
  dekning: Trykkdekning
  /** Hvit kant på postnumrene i løypetrykket. */
  nummerkant: boolean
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
  /** Radene som står i bolken «Kartet» etter bildet, som Garmin-klokka. */
  kartverktøy?: Verktoy[]
  /** Et kart uten løp: bare kartet og filene står framme. */
  bareKart?: boolean
  /**
   * Eksporten som er åpnet på sin egen side, eller null for lista. Ligger i App,
   * siden panelet er borte på en telefon mens utsnittet dras i kartet.
   */
  side: Eksportside | null
  onSide: (side: Eksportside | null) => void
}

/** Eksportene med valg, som har hver sin side i panelet. */
export type Eksportside = 'livelox' | 'løypebilder' | 'kartbilde' | 'ocad'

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
      // Uten localStorage huskes valget bare så lenge siden er åpen.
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

/** Oppløsningen til bildene, husket på enheten. */
function useHuskaDpi(nøkkel: string, standard: number) {
  const [dpi, setDpi] = useState(() => {
    const v = lesJson<number>(nøkkel)
    return v !== null && (BILDE_DPI as readonly number[]).includes(v) ? v : standard
  })
  const velg = (v: number) => {
    setDpi(v)
    skrivJson(nøkkel, v)
  }
  return [dpi, velg] as const
}

/** Hvordan det gikk med en eksport: det den ga, eller feilen. */
type Utfall = { id: string; svar: string[]; feil?: undefined } | { id: string; feil: string }

/** Kjører en eksport. `gjør` gir det brukeren skal få vite etterpå. */
type Kjør = (id: string, gjør: () => Promise<string[]>, feiltekst?: string) => Promise<void>

function Utfallstekst({ utfall }: { utfall: Utfall }) {
  if (utfall.feil !== undefined) {
    return (
      <p className="feil" role="alert">
        {utfall.feil}
      </p>
    )
  }
  if (utfall.svar.length === 0) return null
  return (
    <div className="hjelp eksport-svar" role="status">
      {utfall.svar.map((m) => (
        <p key={m}>{m}</p>
      ))}
    </div>
  )
}

/**
 * Alt som kan tas med ut av appen, i sidepanelet i Eksport, med kartet framme.
 *
 * Eksportene er rader som i Oppsett, i bolkene Postene, Løypene, Kartet og
 * Filene. En rad med nedlastingstegnet gir fila med ett trykk; en rad med pil
 * åpner eksporten på sin egen side i panelet, med valgene og knappen, og
 * «Alle eksportene» går tilbake. Valgene sto før i lista, og gjorde den så lang at
 * bolkene måtte legges sammen.
 *
 * Postoversikten beholder sine egne knapper: der har man tabellen foran seg,
 * og å måtte lukke den for å laste den ned ville vært en omvei.
 */
export function Eksportpanel(props: EksportpanelProps) {
  const { side, onSide } = props
  const [jobber, setJobber] = useState<string | null>(null)
  const [utfall, setUtfall] = useState<Utfall | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  // Fokus følger med inn på siden og tilbake til raden den ble åpnet fra.
  const forrige = useRef(side)
  useEffect(() => {
    const fra = forrige.current
    forrige.current = side
    if (fra === side) return
    if (side) {
      // Siden begynner øverst, også når raden sto langt nede i lista.
      panel.current?.querySelector<HTMLElement>('.eksportside-tittel')?.focus({ preventScroll: true })
      panel.current?.scrollIntoView?.({ block: 'start' })
    } else panel.current?.querySelector<HTMLElement>(`[data-verktoy="${fra}"]`)?.focus()
  }, [side])

  const kjør: Kjør = async (id, gjør, feiltekst = 'Klarte ikke å laste ned fila.') => {
    setUtfall(null)
    setJobber(id)
    try {
      setUtfall({ id, svar: await gjør() })
    } catch (e) {
      setUtfall({ id, feil: e instanceof Error ? e.message : feiltekst })
    } finally {
      setJobber(null)
    }
  }

  const felles = {
    p: props,
    kjør,
    jobber: jobber === side,
    låst: jobber !== null,
    utfall: utfall?.id === side ? utfall : null,
    onTilbake: () => onSide(null),
  }

  return (
    <div className="eksportpanel" ref={panel}>
      {side === 'livelox' && props.onLivelox ? (
        <Liveloxside {...felles} lag={props.onLivelox} />
      ) : side === 'løypebilder' && props.onLøypebilder ? (
        <Løypebildeside {...felles} lag={props.onLøypebilder} />
      ) : side === 'kartbilde' && props.onKartbilde ? (
        <Kartbildeside {...felles} lag={props.onKartbilde} />
      ) : side === 'ocad' && props.onSomOcad ? (
        <Ocadside {...felles} lag={props.onSomOcad} />
      ) : (
        <Eksportliste p={props} kjør={kjør} jobber={jobber} utfall={utfall} />
      )}
    </div>
  )
}

/** Lista over eksportene. */
function Eksportliste({
  p,
  kjør,
  jobber,
  utfall,
}: {
  p: EksportpanelProps
  kjør: Kjør
  jobber: string | null
  utfall: Utfall | null
}) {
  const { event, statuses, annotations, controls, postmarkering, naming, gjeldendeFiler, løperlister } = p
  const [autoNedlasting, setAutoNedlasting] = useState(p.lastNedVedLagring ?? false)
  const [autofeil, setAutofeil] = useState<string | null>(null)
  const [medLøpere, setMedLøpere] = useState(true)

  const rader = useMemo(
    () => postoversikt({ event, statuses, annotations, controls, postmarkering }),
    [event, statuses, annotations, controls, postmarkering],
  )
  const sum = useMemo(() => oppsummer(rader), [rader])
  const venter = useMemo(() => feltendringer(event, statuses).length, [event, statuses])
  const antallLøpere = event.courses.reduce(
    (n, l) => n + (løperlister?.[l.id]?.filter((r) => r.gafling).length ?? 0),
    0,
  )
  const utenLøyper = event.courses.length === 0

  // Samme fil som arrangørsystemet henter fra serveren: versjonen som er i bruk,
  // uten feltrettelsene. To veier til «løypene som IOF XML» som ga hver sin fil,
  // ville vært verre enn ingen. Det eneste denne har i tillegg, er GPS-posisjonen
  // på postene, som serveren ikke kan regne ut (se iofXml.ts).
  const løyperevisjon = gjeldendeFiler.find((r) => r.kind === 'løype')
  const lastNedIof = () =>
    lastNedFil(
      iofXmlBlob(event, {
        navn: naming.title,
        dato: naming.eventDate,
        laget: løyperevisjon?.at,
        tilWgs84: p.tilWgs84,
        ...(antallLøpere > 0 && medLøpere ? { løperlister } : {}),
      }),
      løyperevisjon
        ? revisionFileName(løyperevisjon, naming, '.xml')
        : `${naming.eventDate} ${naming.title} løyper.xml`,
    )

  const byttAutoNedlasting = async (på: boolean) => {
    const forrige = autoNedlasting
    setAutoNedlasting(på)
    setAutofeil(null)
    try {
      await p.onLastNedVedLagring?.(på)
    } catch (e) {
      setAutoNedlasting(forrige)
      setAutofeil(e instanceof Error ? e.message : 'Klarte ikke å laste ned filene.')
    }
  }

  /** Raden for en eksport med egne valg: den åpner siden sin. */
  const medSide = (rad: Omit<Verktoy, 'onClick' | 'ariaLabel' | 'ende'> & { id: Eksportside }): Verktoy => ({
    ...rad,
    hjelp: jobber === rad.id ? 'Lager filene …' : rad.hjelp,
    ariaLabel: rad.navn,
    ende: 'videre',
    onClick: () => p.onSide(rad.id),
  })

  const poster: Verktoy[] = [
    {
      id: 'gpx',
      bolk: 'Postene',
      ikon: MapPin,
      navn: 'GPX til GPS-klokke',
      hjelp: !p.onEksportGpx
        ? 'Kartet må georefereres eller kalibreres først, så appen vet hvor postene ligger i terrenget'
        : p.løypenavn
          ? `Veipunkter med koden som navn: løypa ${p.løypenavn}, ${p.gpxAntall} poster`
          : `Veipunkter med koden som navn: alle de ${p.gpxAntall} postene. Velg løype øverst for bare én`,
      ariaLabel: 'Last ned postene som GPX',
      ende: 'last-ned',
      av: !p.onEksportGpx || p.gpxAntall === 0,
      onClick: () => p.onEksportGpx?.(),
    },
    {
      id: 'csv',
      bolk: 'Postene',
      ikon: Table,
      navn: 'Postoversikt som regneark',
      hjelp: brukerEnheter(postmarkering)
        ? `Kode, rolle, status, enheter og notater: ${sum.poster} poster og ${sum.enheter} stemplingsenheter`
        : `Kode, rolle, status og notater: ${sum.poster} poster`,
      ariaLabel: 'Last ned postoversikten som CSV',
      ende: 'last-ned',
      av: rader.length === 0,
      onClick: () => lastNedFil(csvBlob(rader), oversiktFilnavn(naming, '.csv')),
    },
    {
      id: 'pdf',
      bolk: 'Postene',
      ikon: FileText,
      navn: 'Postoversikt som PDF',
      hjelp: 'Den samme lista på liggende A4, til å ha med i bilen',
      ariaLabel: 'Last ned postoversikten som PDF',
      ende: 'last-ned',
      av: rader.length === 0,
      onClick: () => lastNedFil(pdfBlob(rader, naming), oversiktFilnavn(naming, '.pdf')),
    },
  ]

  const løyper: Verktoy[] = [
    {
      id: 'iof',
      bolk: 'Løypene',
      ikon: Timer,
      navn: 'Løypene som IOF XML',
      hjelp: utenLøyper
        ? 'Arrangementet har ingen løyper ennå'
        : 'Til tidtaking og arrangørsystemer: poster, lengder, strekk og klasser' +
          (p.tilWgs84 ? '' : '. Uten GPS-posisjon på postene, siden kartet ikke er georeferert'),
      ariaLabel: 'Last ned løypene som IOF XML',
      ende: 'last-ned',
      av: utenLøyper,
      onClick: lastNedIof,
      under: (venter > 0 || antallLøpere > 0) && (
        <>
          {venter > 0 && (
            <p className="hjelp">
              {venter === 1 ? '1 post' : `${venter} poster`} med rettelser gjort i appen er ikke med
              før de er skrevet inn i en ny versjon.
            </p>
          )}
          {antallLøpere > 0 && (
            <Avkryss navn={`Ta med løperne fra løperlista (${antallLøpere})`} på={medLøpere} onVelg={setMedLøpere} />
          )}
        </>
      ),
    },
    medSide({
      id: 'livelox',
      bolk: 'Løypene',
      ikon: Route,
      navn: 'Til Livelox',
      hjelp: utenLøyper
        ? 'Arrangementet har ingen løyper ennå'
        : p.onLivelox
          ? 'Kartet, løypetrykket og løypene i én ZIP'
          : 'Arrangementet har ingen kartfil',
      av: !p.onLivelox || utenLøyper,
    }),
    medSide({
      id: 'løypebilder',
      bolk: 'Løypene',
      ikon: Images,
      navn: 'Løypene som bilder',
      hjelp: utenLøyper
        ? 'Arrangementet har ingen løyper ennå'
        : p.onLøypebilder
          ? 'Til kartarkivet: kartet med løypa på, ett bilde per løype'
          : 'Arrangementet har ingen kartfil',
      av: !p.onLøypebilder || utenLøyper,
    }),
  ]

  const kart: Verktoy[] = [
    medSide({
      id: 'kartbilde',
      bolk: 'Kartet',
      ikon: Image,
      navn: 'Kartet som georeferert bilde',
      hjelp: p.onKartbilde
        ? 'Hele kartet uten løyper, til QGIS, OCAD og andre kartprogrammer'
        : 'Kartet må være georeferert i UTM, fra kartfila eller med en kalibrering',
      av: !p.onKartbilde,
    }),
    ...(p.kartverktøy ?? []).map((v) => ({ ...v, bolk: 'Kartet', ende: 'videre' as const })),
  ]

  const filrad = (revision: Revision): Verktoy => {
    const løype = revision.kind === 'løype'
    const hva = løype ? 'Løypefil' : 'Bakgrunnskart'
    const finnes = p.nedlastbare.has(revision.id)
    // Kartet er fra kartarkivet, og brukeren kan bare bruke det.
    const bareBruk = p.låste?.has(revision.id) ?? false
    return {
      id: revision.id,
      bolk: 'Filene',
      ikon: løype ? FileDown : MapIcon,
      navn: `${hva} v${revision.n}`,
      hjelp: bareBruk
        ? 'Kartet er fra kartarkivet. Du kan legge løyper på det og skrive ut, men ikke laste ned kartfila.'
        : !finnes
          ? 'Fila ligger ikke på denne enheten.'
          : jobber === revision.id
            ? 'Laster ned …'
            : revisionFileName(revision, naming, extensionOf(revision.fileName) || (løype ? '' : '.ocd')),
      ariaLabel: `Last ned ${hva.toLowerCase()} v${revision.n}`,
      ende: bareBruk ? undefined : 'last-ned',
      av: bareBruk || !finnes || jobber !== null,
      onClick: () => void kjør(revision.id, async () => (await p.onLastNedFil(revision.id), [])),
      under: erOcadSkrevetAvAppen(revision) && (
        <div className="varsel" role="note">
          <strong>Skrevet av appen — ikke bruk den som ny originalfil</strong>
          <p>
            Fila er til feltarbeid og utskrift. Appen er ikke OCAD, og en feil i fila synes ikke
            alltid med en gang. Behold originalen, og la {løype ? 'løypeleggeren' : 'karttegneren'}{' '}
            gjøre endringene der, i OCAD eller OpenOrienteering Mapper.
          </p>
        </div>
      ),
    }
  }

  const filer: Verktoy[] = [
    ...gjeldendeFiler.map(filrad),
    ...(p.onLastNedBegge
      ? [
          {
            id: 'begge',
            bolk: 'Filene',
            ikon: Files,
            navn: 'Løypefila og kartet sammen',
            hjelp:
              jobber === 'begge'
                ? 'Laster ned …'
                : 'Legg dem i samme mappe, så finner Purple Pen og OCAD kartet med en gang',
            ariaLabel: 'Last ned begge filene',
            ende: 'last-ned',
            av: jobber !== null,
            onClick: () => void kjør('begge', async () => (await p.onLastNedBegge!(), [])),
          } satisfies Verktoy,
        ]
      : []),
    ...(p.onSomPurplePen
      ? [
          {
            id: 'ppen',
            bolk: 'Filene',
            ikon: FolderDown,
            navn: 'Løypene som Purple Pen-fil',
            hjelp:
              jobber === 'ppen'
                ? 'Laster ned …'
                : 'OCAD-løypefila gjort om til .ppen. Last ned kartet til samme mappe',
            ariaLabel: 'Last ned løypene som Purple Pen-fil',
            ende: 'last-ned',
            av: jobber !== null,
            onClick: () => void kjør('ppen', async () => (await p.onSomPurplePen!()) ?? []),
          } satisfies Verktoy,
        ]
      : []),
    ...(p.onSomOcad && !p.bareKart
      ? [
          medSide({
            id: 'ocad',
            bolk: 'Filene',
            ikon: FolderDown,
            navn: 'Løypene som OCAD-løypefil',
            hjelp: 'For OCAD 2018 og nyere, eller OCAD 9',
          }),
        ]
      : []),
  ]

  const alle = [...(p.bareKart ? [] : [...poster, ...løyper]), ...kart, ...filer].map((v) =>
    utfall?.id === v.id
      ? {
          ...v,
          under: (
            <>
              <Utfallstekst utfall={utfall} />
              {v.under}
            </>
          ),
        }
      : v,
  )

  return (
    <>
      <Verktoyliste verktoy={alle} />
      <div className="eksport-merknad">
        <p className="hjelp">
          Filene er versjonene i bruk nå. Eldre løyper ligger under «Versjoner» i Løyper, og eldre
          kart under «Kartfil og kartversjoner» i Kart.
        </p>
        {p.onLastNedVedLagring && (
          <label className="avkryss">
            <input
              type="checkbox"
              checked={autoNedlasting}
              onChange={(e) => void byttAutoNedlasting(e.target.checked)}
            />
            <span>
              Last ned hver ny versjon på denne enheten
              <small>
                En sikkerhetskopi på egen disk: fila lastes ned når en løype- eller kartversjon
                lages her. Slås det på, lastes filene i bruk ned nå.
              </small>
            </span>
          </label>
        )}
        {autofeil && (
          <p className="feil" role="alert">
            {autofeil}
          </p>
        )}
      </div>
    </>
  )
}

/** Det hver side får av panelet. `lag` er eksporten den gjelder. */
interface Sideprops<Lag> {
  p: EksportpanelProps
  lag: Lag
  kjør: Kjør
  /** Denne eksporten lages nå. */
  jobber: boolean
  /** En eksport lages nå, denne eller en annen. */
  låst: boolean
  utfall: Utfall | null
  onTilbake: () => void
}

/**
 * En eksport på sin egen side: tilbake til lista øverst, valgene, og knappen
 * fast nederst med svaret over seg.
 */
function Side({
  tittel,
  ingress,
  knapp,
  onLag,
  jobber,
  låst,
  utfall,
  onTilbake,
  children,
}: Pick<Sideprops<unknown>, 'jobber' | 'låst' | 'utfall' | 'onTilbake'> & {
  tittel: string
  ingress: ReactNode
  /** Teksten på knappen, og mens filene lages. */
  knapp: [string, string]
  onLag: () => void
  children: ReactNode
}) {
  return (
    <section className="eksportside" aria-label={tittel}>
      <button type="button" className="lenkeknapp" onClick={onTilbake}>
        <ChevronLeft className="i-tekst" aria-hidden="true" /> Alle eksportene
      </button>
      <h2 className="eksportside-tittel" tabIndex={-1}>
        {tittel}
      </h2>
      <p className="hjelp">{ingress}</p>
      {children}
      <div className="eksportside-bunn">
        {utfall && <Utfallstekst utfall={utfall} />}
        <button type="button" className="primar" disabled={låst} onClick={onLag}>
          {jobber ? knapp[1] : knapp[0]}
        </button>
      </div>
    </section>
  )
}

/** Valg som hører sammen, under en overskrift som de i lista. */
function Gruppe({ tittel, children }: { tittel: string; children: ReactNode }) {
  return (
    <section className="eksportgruppe">
      <h3 className="verktoybolk-tittel">{tittel}</h3>
      {children}
    </section>
  )
}

function Avkryss({ navn, på, onVelg }: { navn: string; på: boolean; onVelg: (på: boolean) => void }) {
  return (
    <label className="avkryss">
      <input type="checkbox" checked={på} onChange={(e) => onVelg(e.target.checked)} />
      <span>{navn}</span>
    </label>
  )
}

/** En nedtrekksliste med navnet over. To smale står ved siden av hverandre. */
function Velger<T extends string>({
  navn,
  verdi,
  valg,
  onVelg,
  bred = false,
}: {
  navn: string
  verdi: T
  valg: readonly (readonly [T, string])[]
  onVelg: (v: T) => void
  bred?: boolean
}) {
  return (
    <label className={bred ? 'eksportfelt bred' : 'eksportfelt'}>
      <span>{navn}</span>
      <select value={verdi} onChange={(e) => onVelg(e.target.value as T)}>
        {valg.map(([v, tekst]) => (
          <option key={v} value={v}>
            {tekst}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Et valg med en forklaring under på hva det gjør. */
function Forklart({ hjelp, children }: { hjelp: string; children: ReactNode }) {
  return (
    <div className="eksportforklart">
      {children}
      <p className="hjelp">{hjelp}</p>
    </div>
  )
}

const FORMATER = [
  ['png', 'PNG'],
  ['jpeg', 'JPEG'],
] as const

function Dpivelger({ verdi, onVelg }: { verdi: number; onVelg: (v: number) => void }) {
  return (
    <Velger
      navn="Oppløsning"
      verdi={String(verdi)}
      onVelg={(v) => onVelg(Number(v))}
      valg={BILDE_DPI.map((d) => [String(d), `${d} dpi`] as const)}
    />
  )
}

/** Velgeren for høyderelieffet, felles for bildene av kartet. */
function Relieffvelger({
  verdi,
  onVelg,
}: {
  verdi: Relieffstyrke | null
  onVelg: (v: Relieffstyrke | null) => void
}) {
  return (
    <>
      <Velger
        navn="Høyderelieff"
        verdi={verdi ?? 'av'}
        onVelg={(v) => onVelg(v === 'av' ? null : v)}
        valg={[
          ['av', 'Uten'],
          ['svak', 'Svakt'],
          ['middels', 'Middels'],
          ['sterk', 'Sterkt'],
        ]}
      />
      {verdi && (
        <p className="hjelp">
          Terrenget ligger skyggelagt i morgenlys under kartet. Det hentes fra Kartverket mens
          kartet tegnes.
        </p>
      )}
    </>
  )
}

/** Det egne utsnittet: hvor stort det er, og knappen som lar det dras i kartet. */
function Utsnittslinje({ utsnitt }: { utsnitt: NonNullable<EksportpanelProps['utsnitt']> }) {
  return (
    <div className="eksportutsnitt">
      <button
        type="button"
        className="liten"
        aria-pressed={utsnitt.endrer}
        onClick={() => utsnitt.onEndre(!utsnitt.endrer)}
      >
        {utsnitt.endrer ? 'Ferdig med utsnittet' : 'Endre utsnittet i kartet'}
      </button>
      {utsnitt.størrelse && <small>{utsnitt.størrelse}</small>}
    </div>
  )
}

const tegner = (relieff: Relieffstyrke | null) => (relieff ? 'Henter terrenget …' : 'Tegner …')

/**
 * Hvordan løypetrykket kan ligge på kartet: blandet (multiply), heldekkende,
 * eller dekningen i prosent. Under 40 er det vanskelig å se. Det første er
 * standard, som i `liveloxSider`.
 */
const STREKMÅTER = ['blandet', '100', '85', '70', '55', '40'] as const
const NUMMERMÅTER = ['100', 'blandet', '85', '70', '55', '40'] as const
type Måtevalg = (typeof STREKMÅTER)[number]

const somTrykkmåte = (v: Måtevalg): Trykkmåte => (v === 'blandet' ? v : Number(v) / 100)

const måtevalg = (måter: readonly Måtevalg[]) =>
  måter.map(
    (v) => [v, v === '100' ? 'Heldekkende' : v === 'blandet' ? 'Blandet (multiply)' : `${v} %`] as const,
  )

/**
 * Filene til Livelox. Bare utsnittet og høyderelieffet står framme: standardene
 * passer til vanlig, og resten ligger i «Avanserte innstillinger» med en
 * forklaring til hvert valg. Hvor mange som er endret, står i overskriften, så et
 * valg fra en annen gang ikke gjemmer seg der.
 */
function Liveloxside({ p, lag, kjør, ...side }: Sideprops<NonNullable<EksportpanelProps['onLivelox']>>) {
  const { utsnitt, kanRelieff = false } = p
  const [relieffvalg, velgRelieff] = useRelieffvalg('livelox.relieff')
  const [nord, setNord] = useHuskaBryter('livelox.nordlinjer', false)
  const [layout, setLayout] = useHuskaBryter('livelox.layout', true)
  const [oppløsning, setOppløsning] = useHuskaValg('livelox.opplosning', ['300', 'anbefalt'])
  const [trykk, setTrykk] = useHuskaValg('livelox.loypetrykk', ['svg', 'pdf', 'uten'])
  const [strektrykk, setStrektrykk] = useHuskaValg('livelox.trykk.strek', STREKMÅTER)
  const [nummertrykk, setNummertrykk] = useHuskaValg('livelox.trykk.numre', NUMMERMÅTER)
  const [nummerkant, setNummerkant] = useHuskaBryter('livelox.trykk.kant', true)
  const [løypefil, setLøypefil] = useHuskaValg('livelox.loypefil', ['iof', 'ppen', 'uten'])
  const relieff = kanRelieff ? relieffvalg : null
  const ark = utsnitt?.valg.valgt === 'eget' ? null : (utsnitt?.valg.valgt.ark ?? '')
  const medTrykk = trykk !== 'uten'

  const endret = [
    oppløsning !== '300',
    ark !== null && !layout,
    nord,
    trykk !== 'svg',
    medTrykk && strektrykk !== 'blandet',
    medTrykk && nummertrykk !== '100',
    medTrykk && !nummerkant,
    løypefil !== 'iof',
  ].filter(Boolean).length
  const tilStandard = () => {
    setOppløsning('300')
    setLayout(true)
    setNord(false)
    setTrykk('svg')
    setStrektrykk('blandet')
    setNummertrykk('100')
    setNummerkant(true)
    setLøypefil('iof')
  }

  const lagFilene = () =>
    kjør(
      'livelox',
      async () => {
        const r = await lag({
          relieff,
          utenNordlinjer: !nord,
          utenLayout: !layout,
          anbefaltOppløsning: oppløsning === 'anbefalt',
          løypetrykk: trykk,
          dekning: { strek: somTrykkmåte(strektrykk), numre: somTrykkmåte(nummertrykk) },
          nummerkant,
          løypefil,
        })
        return [
          `${r.løyper === 1 ? '1 løype' : `${r.løyper} løyper`} lastet ned.` +
            (r.målestokk
              ? ` Målestokken i Livelox er 1:${r.målestokk.toLocaleString('nb-NO')}, for kartet og løypetrykket.`
              : ''),
          ...r.advarsler,
        ]
      },
      'Klarte ikke å lage filene til Livelox.',
    )

  return (
    <Side
      {...side}
      tittel="Til Livelox"
      ingress={
        'Én ZIP med mappene «Kart» og «Løyper», etter de to sidene i Livelox filene lastes opp på. ' +
        (p.tilWgs84
          ? 'Kartet er georeferert, så alt legger seg på plass av seg selv.'
          : 'Kartet er ikke georeferert, så kartet og postene må legges på plass der.')
      }
      knapp={['Last ned til Livelox', tegner(relieff)]}
      onLag={() => void lagFilene()}
    >
      <div className="eksportfelter">
        {utsnitt && (
          <label className="eksportfelt bred">
            <span>Utsnitt</span>
            <select
              value={ark === null ? 'eget' : `ark:${utsnitt.ark.some((a) => a.nøkkel === ark) ? ark : ''}`}
              onChange={(e) => utsnitt.onVelg(e.target.value === 'eget' ? 'eget' : { ark: e.target.value.slice(4) })}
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
          </label>
        )}
        {utsnitt && ark === null && <Utsnittslinje utsnitt={utsnitt} />}
        {kanRelieff && <Relieffvelger verdi={relieffvalg} onVelg={velgRelieff} />}
      </div>
      <Foldbolk
        nøkkel="eksport.livelox.avansert"
        tittel="Avanserte innstillinger"
        overskrift=""
        {...(endret > 0 ? { sammendrag: `${endret} endret` } : {})}
      >
        <div className="eksport-avansert">
          <Gruppe tittel="Kartet">
            <Forklart hjelp="300 dpi er skarpest når man zoomer inn. Livelox anbefaler 0,75 piksler per meter i terrenget, og 2,5 for sprint: et mindre bilde, som gjør avspillingen raskere.">
              <Velger
                navn="Oppløsning"
                verdi={oppløsning}
                onVelg={setOppløsning}
                valg={[
                  ['300', '300 dpi'],
                  ['anbefalt', 'Som Livelox anbefaler'],
                ]}
              />
            </Forklart>
            {ark !== null && (
              <Forklart hjelp="Ramma, tittelen og logoene fra arket i Utskrift. Uten er det bare kartet.">
                <Avkryss navn="Ramme og tittel på kartet" på={layout} onVelg={setLayout} />
              </Forklart>
            )}
            <Forklart hjelp="Tegner nordlinjene på kartet. De er ikke med til vanlig.">
              <Avkryss navn="Nordlinjer" på={nord} onVelg={setNord} />
            </Forklart>
          </Gruppe>
          <Gruppe tittel="Løypene">
            <Forklart hjelp="Løypa slik du har tegnet den, med kuttede ringer og streker, forbudte områder og flyttede postnumre. SVG og PDF viser det samme. Uten løypetrykk tegner Livelox løypene selv.">
              <Velger
                navn="Løypetrykk"
                verdi={trykk}
                onVelg={setTrykk}
                valg={[
                  ['svg', 'SVG'],
                  ['pdf', 'PDF'],
                  ['uten', 'Uten'],
                ]}
              />
            </Forklart>
            {medTrykk && (
              <>
                <Forklart hjelp="Blandet legger lilla på kartet som trykkfarge, så stier og kurver synes gjennom. Heldekkende skjuler det som er under. En prosent gjør løypa gjennomsiktig, og blekere.">
                  <Velger
                    navn="Ringer og streker"
                    verdi={strektrykk}
                    onVelg={setStrektrykk}
                    valg={måtevalg(STREKMÅTER)}
                  />
                </Forklart>
                <Forklart hjelp="De samme valgene for tallene. Heldekkende er lettest å lese.">
                  <Velger
                    navn="Postnumre"
                    verdi={nummertrykk}
                    onVelg={setNummertrykk}
                    valg={måtevalg(NUMMERMÅTER)}
                  />
                </Forklart>
                <Forklart hjelp="Skiller tallene fra kartet under. Kanten er så bred som omrisset i «Kartpåtrykk», eller 0,25 mm når det ikke er satt.">
                  <Avkryss navn="Hvit kant på postnumrene" på={nummerkant} onVelg={setNummerkant} />
                </Forklart>
              </>
            )}
            <Forklart hjelp="IOF XML har GPS-posisjonen til postene, så de legger seg på plass selv. Med Purple Pen-fila må postene dras på plass i Livelox. Uten poster må løypene alt ligge der.">
              <Velger
                navn="Poster"
                verdi={løypefil}
                onVelg={setLøypefil}
                valg={[
                  ['iof', 'IOF XML'],
                  ['ppen', 'Purple Pen-fil'],
                  ['uten', 'Uten'],
                ]}
              />
            </Forklart>
          </Gruppe>
          {endret > 0 && (
            <button type="button" className="liten" onClick={tilStandard}>
              Tilbake til standard
            </button>
          )}
        </div>
      </Foldbolk>
    </Side>
  )
}

function Løypebildeside({ p, lag, kjør, ...side }: Sideprops<NonNullable<EksportpanelProps['onLøypebilder']>>) {
  const { utsnitt, kanRelieff = false, gaflinger = null } = p
  const [format, setFormat] = useHuskaValg<Bildeformat>('loypebilder.format', ['png', 'jpeg'])
  const [dpi, setDpi] = useHuskaDpi('loypebilder.dpi', BILDE_DPI[BILDE_DPI.length - 1])
  const [relieffvalg, velgRelieff] = useRelieffvalg('loypebilder.relieff')
  const [nord, setNord] = useHuskaBryter('loypebilder.nordlinjer', false)
  const [beskrivelse, setBeskrivelse] = useHuskaBryter('loypebilder.beskrivelse', false)
  const [blankt, setBlankt] = useHuskaBryter('loypebilder.utenloype', false)
  const [slag, setSlag] = useHuskaValg('loypebilder.gaflinger', ['tonet', 'hver', 'samlet'])
  const [medSamlet, setMedSamlet] = useHuskaBryter('loypebilder.gaflinger.samlet', true)
  const [bareValgte, setBareValgte] = useHuskaBryter('loypebilder.gaflinger.valgte', true)
  const [egetValgt, setEgetValgt] = useHuskaBryter('loypebilder.egetutsnitt', false)
  const relieff = kanRelieff ? relieffvalg : null
  const harEget = Boolean(utsnitt?.valg.eget)
  const eget = egetValgt && harEget

  const lagBildene = () =>
    kjør(
      'løypebilder',
      async () => {
        const r = await lag({
          format,
          dpi,
          relieff,
          utenNordlinjer: !nord,
          utenBeskrivelse: !beskrivelse,
          egetUtsnitt: eget,
          medUtenLøype: blankt,
          gaflinger: gaflinger
            ? {
                slag,
                medSamlet: slag !== 'samlet' && medSamlet,
                bareValgte: bareValgte && gaflinger.valgte < gaflinger.alle,
              }
            : null,
        })
        return [`${r.bilder === 1 ? '1 bilde' : `${r.bilder} bilder`} lastet ned.`, ...r.advarsler]
      },
      'Klarte ikke å tegne løypene.',
    )

  return (
    <Side
      {...side}
      tittel="Løypene som bilder"
      ingress={
        'Kartet med løypetrykket på, ett bilde per løype i én ZIP, til kartarkivet. ' +
        (p.georeferert
          ? 'Bildene har plasseringen i seg, og world-fil og .prj ved siden av, så kartarkivet, QGIS og OCAD legger dem rett på plass.'
          : 'Kartet er ikke georeferert i UTM, så bildene får ingen world-fil.')
      }
      knapp={['Last ned bildene', tegner(relieff)]}
      onLag={() => void lagBildene()}
    >
      <Gruppe tittel="Bildet">
        <div className="eksportfelter">
          {utsnitt && (
            <Velger
              bred
              navn="Utsnitt"
              verdi={eget ? 'eget' : 'ark'}
              onVelg={(v) => {
                setEgetValgt(v === 'eget')
                if (v === 'eget' && !harEget) utsnitt.onEndre(true)
              }}
              valg={[
                ['ark', 'Arket hver løype har i Utskrift'],
                ['eget', 'Eget utsnitt'],
              ]}
            />
          )}
          {utsnitt && eget && <Utsnittslinje utsnitt={utsnitt} />}
          <Velger navn="Format" verdi={format} onVelg={setFormat} valg={FORMATER} />
          <Dpivelger verdi={dpi} onVelg={setDpi} />
          {kanRelieff && <Relieffvelger verdi={relieffvalg} onVelg={velgRelieff} />}
        </div>
      </Gruppe>
      <Gruppe tittel="Ta med">
        <div className="avkryssliste">
          <Avkryss navn="Nordlinjer" på={nord} onVelg={setNord} />
          <Avkryss navn="Postbeskrivelse" på={beskrivelse} onVelg={setBeskrivelse} />
          <Avkryss navn="Også kartet uten løype" på={blankt} onVelg={setBlankt} />
        </div>
      </Gruppe>
      {gaflinger && (
        <Gruppe tittel="Gaflede løyper">
          <div className="eksportfelter">
            <Velger
              bred
              navn="Bilder av gaflingene"
              verdi={slag}
              onVelg={setSlag}
              valg={[
                ['tonet', 'Hver gafling, de andre tonet ned'],
                ['hver', 'Hver gafling for seg'],
                ['samlet', 'Alle gaflingene på ett kart'],
              ]}
            />
            {slag === 'tonet' && (
              <p className="hjelp">
                Postene i greinene løypa ikke går, er halvt gjennomsiktige, i fargen til greina og med
                bokstaven dens.
              </p>
            )}
          </div>
          {slag !== 'samlet' && (
            <div className="avkryssliste">
              <Avkryss navn="Også alle gaflingene på ett kart" på={medSamlet} onVelg={setMedSamlet} />
              {gaflinger.valgte < gaflinger.alle && (
                <Avkryss
                  navn={`Bare de ${gaflinger.valgte} av ${gaflinger.alle} gaflingene som er valgt i Utskrift`}
                  på={bareValgte}
                  onVelg={setBareValgte}
                />
              )}
            </div>
          )}
        </Gruppe>
      )}
    </Side>
  )
}

function Kartbildeside({ p, lag, kjør, ...side }: Sideprops<NonNullable<EksportpanelProps['onKartbilde']>>) {
  const { kanRelieff = false } = p
  const [format, setFormat] = useHuskaValg<Bildeformat>('kartbilde.format', ['png', 'jpeg'])
  const [dpi, setDpi] = useHuskaDpi('kartbilde.dpi', BILDE_DPI[0])
  const [pakking, setPakking] = useHuskaValg('kartbilde.pakking', ['zip', 'filer'])
  const [relieffvalg, velgRelieff] = useRelieffvalg('kartbilde.relieff')
  const relieff = kanRelieff ? relieffvalg : null

  const lagBildet = () =>
    kjør(
      'kartbilde',
      async () => {
        const r = await lag({ format, dpi, somZip: pakking === 'zip', relieff })
        return [
          `${r.bredde} × ${r.høyde} piksler, ${r.dpi} dpi, EPSG:${r.epsg}` +
            (r.dpi < dpi ? ' — oppløsningen er satt ned, for kartet er stort.' : '.'),
          ...(r.advarsler ?? []),
        ]
      },
      'Klarte ikke å tegne kartet.',
    )

  return (
    <Side
      {...side}
      tittel="Kartet som georeferert bilde"
      ingress={`Hele kartet uten løyper, med world-fil (${format === 'png' ? '.pgw' : '.jgw'}) og .prj, så QGIS, OCAD og OpenOrienteering Mapper legger det rett på plass.`}
      knapp={['Last ned bildet', tegner(relieff)]}
      onLag={() => void lagBildet()}
    >
      <Gruppe tittel="Bildet">
        <div className="eksportfelter">
          <Velger navn="Format" verdi={format} onVelg={setFormat} valg={FORMATER} />
          <Dpivelger verdi={dpi} onVelg={setDpi} />
          {/* Tre nedlastinger på rad kan få nettleseren til å spørre om
              lov først; ZIP-en er derfor standard. */}
          <Velger
            navn="Pakking"
            verdi={pakking}
            onVelg={setPakking}
            valg={[
              ['zip', 'I en ZIP'],
              ['filer', 'Egne filer'],
            ]}
          />
          {kanRelieff && <Relieffvelger verdi={relieffvalg} onVelg={velgRelieff} />}
        </div>
      </Gruppe>
    </Side>
  )
}

function Ocadside({ lag, kjør, p: _p, ...side }: Sideprops<NonNullable<EksportpanelProps['onSomOcad']>>) {
  const [versjon, setVersjon] = useHuskaValg('ocadloypefil.versjon', ['2018', '9'])
  return (
    <Side
      {...side}
      tittel="Løypene som OCAD-løypefil"
      ingress="Postene, beskrivelsene, løypene, knekk og flyttede nummer, georeferert som kartet. Påtrykk, layout, klasser og merket løype er ikke med. Last ned kartet til samme mappe."
      knapp={['Last ned .ocd', 'Laster ned …']}
      onLag={() =>
        void kjør('ocad', async () => [
          'Løypefila er lastet ned.',
          ...((await lag(Number(versjon) as OcadUtformat)) ?? []),
        ])
      }
    >
      <Gruppe tittel="Fila">
        <div className="eksportfelter">
          <Velger
            bred
            navn="Format"
            verdi={versjon}
            onVelg={setVersjon}
            valg={[
              ['2018', 'OCAD 2018 (og nyere)'],
              ['9', 'OCAD 9 (og nyere)'],
            ]}
          />
        </div>
      </Gruppe>
    </Side>
  )
}
