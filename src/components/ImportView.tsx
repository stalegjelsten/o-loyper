import { Fragment, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from './Dialog'
import { SlettArrangementDialog } from './SlettArrangementDialog'
import { useArrangørsystem } from '../lib/arrangorsystem'
import {
  BookOpen,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  Cloud,
  CloudDownload,
  Download,
  Folder,
  Library,
  Map as MapIcon,
  MapPinned,
  Plus,
  Printer,
  Route,
  Search,
  Share2,
  Smartphone,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
} from 'lucide-react'
import { readCourseFile } from '../lib/courseFile'
import { parsePpen } from '../lib/ppen'
import { ArkHank, Portal } from './Ark'
import type { StoredEvent } from '../lib/db'
import { NIVÅNAVN, type MittArrangement } from '../lib/tilgang'
import {
  erSeriekort,
  grupperStartliste,
  samleSerier,
  type Seriekort,
  silStartliste,
  slagFor,
  STARTFILTER,
  type Startfilter,
  type Startoppføring,
  tellSlag,
  VERKTØY_FRA,
  ÅR_FRA,
} from '../lib/startliste'
import { nøkkelFraInnliming } from '../lib/deling'
import type {
  DelingsFramdrift,
  MeldFramdrift,
  VentendeArrangement,
} from '../lib/deltarrangement'
import type { ControlStatus, EventData } from '../lib/types'
import {
  løpsstatus,
  statuslinje,
  type Løpsstatus,
  type Statuslinje,
} from '../lib/lopsstatus'
import { aktiveSteg } from '../lib/status'
import {
  BRIKKESYSTEMNAVN,
  kodeområder,
  sjekkMotRegister,
  type Postregister,
} from '../lib/postregister'
import type { Klasseplan } from '../lib/utkast'
import { Planvarsel } from './Planvarsel'
import { Installforslag } from './Installforslag'
import { Modulvalg } from './Modulvalg'
import { STANDARDMODULER, erBareKart, moduleneTil, type Modul } from '../lib/moduler'
import { displayName, type Person } from '../lib/user'
import { rollenavn } from '../lib/rolle'
import { extensionOf, fileNameSafe } from '../lib/revisions'
import { lastNedFil } from '../lib/eksport'
import { byggUtkastCsv, byggUtkastPpen, byggUtkastTekst } from '../lib/utkast'
import {
  bildestørrelse,
  pikselTilWgs84,
  plasserMedWorldfil,
  rasterDpi,
  rasterformat,
  utmNavn,
} from '../lib/rasterkart'
import {
  epsgFraPrj,
  erPrjnavn,
  erWorldfilnavn,
  filstamme,
  lesWorldfil,
  type Worldtall,
} from '../lib/worldfil'
import { haversineM } from '../lib/geo'
import { GAMMEL_OMAP_FEIL, omapFormat } from '../lib/omapLes'
import { seEtterOppdatering } from '../lib/oppdatering'
import { VANLIGE_MALESTOKKER, målestokkTekst } from '../lib/kartnorm'
import type { Kartvisning } from '../lib/bakgrunnskart'
import { erLøypefil, filtype, useFilslipp, type Slipp } from '../lib/filslipp'
import type { Rasterplassering } from '../lib/types'
import { annenKlubb, type Arkivkart, kartslag, normnavn, slagfarge } from '../lib/kartarkiv'
import { medAndreKlubber, useAndreKlubber } from './AndreKlubber'
import { ekvidistanseTekst, type Kartinfo } from '../lib/kartinfo'
import { lazyNamed } from './lazyNamed'
import { Treningsbibliotek } from './Treningsbibliotek'
import type { Bibliotektrening } from '../lib/bibliotek'
const GeorefDialog = lazyNamed(() => import('./GeorefDialog'), 'GeorefDialog')
const KartarkivVelger = lazyNamed(() => import('./KartarkivVelger'), 'KartarkivVelger')
const BakgrunnsutsnittDialog = lazyNamed(
  () => import('./BakgrunnsutsnittDialog'),
  'BakgrunnsutsnittDialog',
)

export interface ImportViewProps {
  existing: StoredEvent[]
  /**
   * Statusene til postene i et løp på enheten (`db.getStatuses`), til
   * statuslinja på løpskortene (`lib/lopsstatus.ts`). Uten den har kortene ingen.
   */
  hentStatuser?: (eventId: string) => Promise<ControlStatus[]>
  /**
   * Id-ene til postene i en løypeversjon på enheten, så statuser for poster
   * som er tatt ut av løypefila, ikke telles. Uten den telles de mot antallet.
   */
  hentPostIder?: (courseRevId: string) => Promise<string[] | undefined>
  /**
   * Henter statusene til et delt løp fra serveren og fletter dem inn på
   * enheten; sier om noe ble endret. Kortene viser først det enheten har, og
   * så de nye tallene.
   */
  oppdaterStatuser?: (e: StoredEvent) => Promise<boolean>
  /** Hvem du er. Vises så det er lett å se hvilket navn arbeidet stemples med. */
  person: Person | null
  onEditName: () => void
  onOpen: (id: string) => void
  /**
   * Sletter arrangementet: fra enheten, og med `fraServeren` også fra
   * serveren (i papirkurven), for eieren. Et kort som bare ligger på
   * serveren, slettes bare der.
   */
  onDelete: (id: string, fraServeren: boolean) => Promise<void>
  /**
   * Id-ene til arrangementene brukeren eier på serveren, og derfor kan slette
   * der (`SlettArrangementDialog`). Tom med det felles passordet.
   */
  eierPåServeren?: ReadonlySet<string>
  onImport: (fields: {
    title: string
    eventDate: string
    event: EventData
    courseName: string
    courseBuffer: ArrayBuffer
    mapName: string
    mapBuffer: ArrayBuffer
    /** Georefereringen, når kartet er et bilde framfor en OCAD-fil. */
    raster?: Rasterplassering
    /** Om oppsettveiviseren skal åpnes rett etter opprettelse. */
    åpneVeiviser?: boolean
    /** Bare kartet, uten løp og dato. Se `StoredEvent.kartprosjekt`. */
    kartprosjekt?: boolean
    /** Modulene som ble valgt, se `lib/moduler.ts`. */
    moduler?: Modul[]
    /** Kartopplysningene, når kartet kom fra kartarkivet. */
    kartinfo?: Kartinfo | null
    /** Id-en til kartet i kartarkivet, når kartet kom derfra. */
    arkivkart?: string
  }) => Promise<void>
  /** Utsnittet bakgrunnskartet ble brukt i sist, til georeferering av et bilde. */
  sisteVisning?: Kartvisning | null
  egenPosisjon?: { lat: number; lon: number } | null
  /**
   * Noe her har bruk for `egenPosisjon`. Nettleseren spør først da, se
   * lib/gpsbehov.ts; posisjonen kommer når brukeren har svart.
   */
  onTrengerPosisjon?: () => void
  /** Henter et delt arrangement med kart og løyper, og åpner det. */
  onBliMed: (nøkkel: string, meld: MeldFramdrift) => Promise<void>
  /**
   * Arrangementer brukeren har tilgang til på serveren, men som ikke ligger på
   * denne enheten. Hentes med `onBliMed` og nøkkelen.
   */
  påServeren?: MittArrangement[]
  /**
   * Om enheten er logget inn som en bruker serveren kjenner. Da merkes
   * arrangementene som bare ligger her.
   */
  innlogget?: boolean
  /**
   * Åpner innloggingen: passnøkler, passord og logg ut. Gis bare når serveren
   * kjenner brukeren; med det felles passordet er det ingenting å åpne.
   */
  onInnlogging?: () => void
  /** Åpner klubbprofilen. Bare med det felles passordet; ellers står den under «Innlogging». */
  onKlubbprofil?: () => void
  /** Personvernerklæringen på serveren, når serveren svarer. */
  personvernUrl?: string
  /** Sida med lisensen (AGPL) og kildekoden, `/kildekode` på serveren. */
  kildekodeUrl?: string
  /**
   * Et delt arrangement som er opprettet uten filer (i arrangørsystemet). Da er
   * skjemaet for et nytt arrangement opplastingen av filene til det.
   */
  venter?: VentendeArrangement | null
  onGlemVenter?: () => void
  /** Filer sluppet på vinduet. Se `useVinduslipp`. */
  slipp?: Slipp | null
  /** Åpner hjelpen, eventuelt rett på en veiledning (id i lib/hjelp.ts). */
  onHjelp?: (veiledning?: string) => void
  /**
   * Kartene i kartarkivet på tjenesten den innloggede ser, se
   * `lib/kartarkiv.ts`. Tom uten arkiv, og da vises ikke valget.
   */
  kartarkiv?: Arkivkart[]
  onHentFraKartarkiv?: (id: string) => Promise<ArrayBuffer>
  /** Åpner kartarkivet. Bare for en administrator. */
  onKartarkiv?: () => void
  /**
   * Et kart administratoren valgte i kartarkivet for å starte noe nytt med
   * det. `n` skiller to valg av samme kart, som `Slipp.id`.
   */
  brukArkivkart?: { id: string; n: number } | null
  /** Treningsbiblioteket for klubben (lib/bibliotek.ts). Tomt: ingen bolk. */
  bibliotek?: Bibliotektrening[]
  /** Serveren, til lenkene i biblioteket. */
  serverUrl?: string
}

const MÅNEDER = [
  'jan',
  'feb',
  'mar',
  'apr',
  'mai',
  'jun',
  'jul',
  'aug',
  'sep',
  'okt',
  'nov',
  'des',
]

/** Dagens dato som `ÅÅÅÅ-MM-DD` i lokal tid, til skille mellom kommende og tidligere løp. */
/** Et kort i lista på startsida: et arrangement på enheten eller på serveren. */
type Startkort = Startoppføring & { id: string } & (
    | { kilde: 'enhet'; e: StoredEvent }
    | { kilde: 'server'; fjernt: MittArrangement }
  )

/** Valget over lista huskes på enheten. */
const STARTFILTER_NØKKEL = 'startside.filter'

function lesStartfilter(): Startfilter {
  try {
    const v = localStorage.getItem(STARTFILTER_NØKKEL)
    return STARTFILTER.some((f) => f.id === v) ? (v as Startfilter) : 'alle'
  } catch {
    return 'alle'
  }
}

function dagensIso(): string {
  const d = new Date()
  const år = d.getFullYear()
  const mnd = String(d.getMonth() + 1).padStart(2, '0')
  const dag = String(d.getDate()).padStart(2, '0')
  return `${år}-${mnd}-${dag}`
}

/** Deler opp en `ÅÅÅÅ-MM-DD`-streng til dag, kort måned og eventuelt år for datobrikken. */
function datoBrikke(iso: string): { dag: string; mnd: string; år?: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const år = Number(m[1])
  const mndIdx = Number(m[2]) - 1
  const dag = Number(m[3])
  if (mndIdx < 0 || mndIdx > 11 || dag < 1 || dag > 31) return null
  const inneværendeÅr = new Date().getFullYear()
  return {
    dag: String(dag),
    mnd: MÅNEDER[mndIdx],
    år: år !== inneværendeÅr ? String(år) : undefined,
  }
}

/** Statuslinja på et løpskort: utsettingen, eller det som står ute. Se lib/lopsstatus.ts. */
function Statuslinja({ linje }: { linje: Statuslinje }) {
  return (
    <span className={`lopskort-status tone-${linje.tone}`}>
      <span className="lopskort-status-tekst">
        {linje.tone === 'ok' ? (
          <CircleCheck aria-hidden="true" />
        ) : linje.tone === 'fare' || linje.tone === 'advarsel' ? (
          <TriangleAlert aria-hidden="true" />
        ) : null}
        <span>{linje.tekst}</span>
        {linje.problem && <span className="lopskort-status-problem">{linje.problem}</span>}
      </span>
      {linje.andel !== undefined && (
        <span
          className="lopskort-status-linje"
          role="progressbar"
          aria-label="Satt ut"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(linje.andel * 100)}
        >
          <span style={{ width: `${linje.andel * 100}%` }} />
        </span>
      )}
    </span>
  )
}

/** Diskrete høydekurver i bakgrunnen på velkomstfeltet. Rent dekorativt. */
function Hoydekurver() {
  return (
    <svg
      className="start-kurver"
      viewBox="0 0 800 320"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path
        d="M-40 260 C 90 190, 200 290, 340 210 C 470 135, 600 185, 840 90"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M-40 215 C 100 140, 210 245, 355 165 C 485 95, 615 140, 840 45"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M-40 165 C 120 95, 225 195, 370 120 C 500 50, 640 95, 840 5"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M-40 305 C 105 245, 215 330, 360 260 C 495 195, 630 240, 840 155"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <ellipse
        cx="630"
        cy="105"
        rx="74"
        ry="34"
        transform="rotate(-14 630 105)"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <ellipse
        cx="634"
        cy="103"
        rx="38"
        ry="16"
        transform="rotate(-14 634 103)"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  )
}

/**
 * Klasseplanen fra arrangørsystemet, og utkastet til løypefil bygd av den.
 *
 * Står over filfeltene fordi det er her løypeleggeren begynner: klassene og
 * løypene er bestemt, og fila hen skal laste opp finnes ikke ennå. Lastes
 * utkastet ned og åpnes i Purple Pen, heter løypene det samme der som i
 * innbydelsen og i Eventor.
 */
function Utkast({ venter, plan }: { venter: VentendeArrangement; plan: Klasseplan }) {
  const navn = `${venter.eventDate} ${fileNameSafe(venter.title)} utkast`
  const register = venter.postregister
  return (
    <section className="utkast" aria-labelledby="utkast-tittel">
      <h3 id="utkast-tittel">Legger du løypene i Purple Pen?</h3>
      <p>
        Klassene og løypene er bestemt i arrangørsystemet. Lager du løypene her i
        appen, er de lagt inn av seg selv. Legger du dem i et annet program, har
        utkastet løypene med riktige navn og klasser, uten poster. Bruk de samme
        navnene i løypefila du laster opp.
      </p>
      <ul className="utkast-løyper">
        {plan.courses.map((løype) => (
          <li key={løype.name}>
            <strong>{løype.name}</strong>
            {løype.level ? ` (${løype.level})` : ''}
            {løype.classes.length > 0 ? `: ${løype.classes.join(', ')}` : ''}
          </li>
        ))}
      </ul>
      <div className="utkast-knapper">
        <button
          type="button"
          onClick={() =>
            lastNedFil(
              new Blob([byggUtkastPpen(venter.title, plan, register)], {
                type: 'application/xml',
              }),
              `${navn}.ppen`,
            )
          }
        >
          Last ned til Purple Pen
        </button>
        <button
          type="button"
          onClick={() =>
            // BOM foran: uten den leser Notisblokk æ, ø og å som noe annet.
            lastNedFil(
              new Blob([`\uFEFF${byggUtkastTekst(venter.title, plan, register)}`], {
                type: 'text/plain',
              }),
              `${navn}.txt`,
            )
          }
        >
          Last ned liste (tekstfil)
        </button>
      </div>
      <p className="utkast-merknad">
        Purple Pen spør etter kartfila når du åpner utkastet. Bruker du OCAD,
        lager du løypene selv, med lista ved siden av.
      </p>
      {/* Regnearket er for de få: de fleste vet ikke hva en CSV-fil er. */}
      <details className="utkast-andre">
        <summary>Andre formater</summary>
        <button
          type="button"
          className="liten"
          onClick={() =>
            lastNedFil(
              new Blob([`\uFEFF${byggUtkastCsv(plan)}`], { type: 'text/csv' }),
              `${navn}.csv`,
            )
          }
        >
          Lista som regneark (CSV)
        </button>
      </details>
    </section>
  )
}

/** De seks stegene i et løp, i samme rekkefølge som arbeidsområdene i appen. */
const STEG_OVERSIKT = [
  {
    ikon: MapIcon,
    tittel: 'Kart',
    tekst:
      'Last opp OCAD- eller OpenOrienteering Mapper-kartet. Kalibrer det mot terrenget, og rett småfeil du kan sende til karttegneren.',
  },
  {
    ikon: Route,
    tittel: 'Løyper',
    tekst:
      'Sett ut poster og bygg løypene, med postbeskrivelser, klasser, forbudte områder og kvalitetskontroll. Har du lagt dem i Purple Pen eller OCAD, tar du med løypefila.',
  },
  {
    ikon: Printer,
    tittel: 'Utskrift',
    tekst:
      'Lag ferdige kart til trykkeriet: arkets plassering, rammer og logo, målestokk, kartpåtrykk og PDF.',
  },
  {
    ikon: Share2,
    tittel: 'Del med klubben',
    tekst:
      'Alle får det samme kartet og de samme løypene, og ser hverandres framdrift.',
  },
  {
    ikon: MapPinned,
    tittel: 'Poster',
    tekst:
      'Sett ut og kontroller postene i skogen med GPS, trinn for trinn, og legg igjen kommentarer i kartet.',
  },
  {
    ikon: Download,
    tittel: 'Eksport',
    tekst:
      'GPX, IOF XML til tidtakingen, råfilene, og kartet til Garmin-klokka.',
  },
] as const

/**
 * Kodene klubben har postenheter til, før løypeleggeren har tegnet noe.
 *
 * Det er nå de trengs. Kodene skrives inn i løypeprogrammet, og den som
 * begynner med dem klubben faktisk har — og som ingen har meldt avvik på —
 * slipper å bytte dem etterpå. Å bruke programmets egne koder i et første
 * utkast er likevel helt i orden; appen sier fra om det med en liten merknad.
 */
function Postkoder({ register }: { register: Postregister }) {
  const ledige = sjekkMotRegister(register, []).ledige
  const medAvvik = register.units.filter((u) => u.avvik)
  return (
    <section className="utkast" aria-labelledby="postkoder-tittel">
      <h3 id="postkoder-tittel">Postkoder</h3>
      <p>
        Løpet bruker <strong>{BRIKKESYSTEMNAVN[register.system]}</strong>.{' '}
        {ledige.length > 0 ? (
          <>
            Klubben har ledige postenheter med kodene{' '}
            <strong className="koder">{kodeområder(ledige)}</strong>.
          </>
        ) : (
          'Klubben har ingen ledige postenheter i registeret.'
        )}
      </p>
      {medAvvik.length > 0 && (
        <p className="utkast-merknad">
          Ikke bruk {kodeområder(medAvvik.map((u) => u.code))}:{' '}
          {medAvvik.length === 1
            ? 'enheten har et åpent avvik'
            : 'enhetene har åpne avvik'}{' '}
          i utstyrsregisteret.
        </p>
      )}
      <p className="utkast-merknad">
        Du kan godt bruke løypeprogrammets egne koder i de første utkastene.
        Appen sier fra om koder klubben ikke har enheter til.
      </p>
    </section>
  )
}

const BARE_I_APPEN =
  'Løypefila bruker et OCAD-kart, så et bilde (.png, .jpg) passer ikke til ' +
  'postene i den. Velg OCAD-kartet løypefila hører til.'

const BILDE_I_FILA =
  'Løypefila bruker et bilde som bakgrunnskart, så postene står i bildets ' +
  'koordinater. Velg bildet (.png, .jpg) løypefila hører til, ikke en OCAD-fil.'

interface ValgtLøypefil {
  name: string
  event: EventData
  buffer: ArrayBuffer
}

const INGEN_EIDE: ReadonlySet<string> = new Set()

type ÅpenDialog = 'moduler' | 'nytt' | 'blimed' | null

export function ImportView({
  existing,
  hentStatuser,
  hentPostIder,
  oppdaterStatuser,
  person,
  onEditName,
  onOpen,
  onDelete,
  onImport,
  onBliMed,
  påServeren = [],
  eierPåServeren = INGEN_EIDE,
  innlogget = false,
  onInnlogging,
  onKlubbprofil,
  personvernUrl,
  kildekodeUrl,
  sisteVisning = null,
  egenPosisjon = null,
  onTrengerPosisjon,
  venter = null,
  onGlemVenter,
  slipp = null,
  onHjelp,
  kartarkiv = [],
  onHentFraKartarkiv,
  onKartarkiv,
  brukArkivkart = null,
  bibliotek = [],
  serverUrl,
}: ImportViewProps) {
  /**
   * Hvor et arrangement som venter på kart, er opprettet: i arrangørsystemet når
   * serveren er koblet dit, ellers av en annen tjeneste på serveren.
   */
  const opprettetI = useArrangørsystem() ? 'i arrangørsystemet' : 'på serveren'
  const [åpenDialog, setÅpenDialog] = useState<ÅpenDialog>(() =>
    venter ? 'nytt' : null,
  )
  /** Arrangementet `SlettArrangementDialog` spør om. */
  const [slettes, setSlettes] = useState<{ id: string; tittel: string; påEnheten: boolean } | null>(
    null,
  )
  const [course, setCourse] = useState<ValgtLøypefil | null>(null)
  const [map, setMap] = useState<{
    name: string
    buffer: ArrayBuffer
    /**
     * Bildets størrelse, når kartet er et bilde (PNG eller JPEG) framfor en
     * OCAD-fil. Et bilde må georefereres før det kan brukes, se
     * lib/rasterkart.ts.
     */
    bilde?: { bredde: number; høyde: number }
    /** Kilden, når kartet er et utsnitt hentet fra et bakgrunnskart. */
    fra?: string
  } | null>(null)
  /** Kartet fra kartarkivet som er valgt, eller hentes nå. */
  const [arkivkart, setArkivkart] = useState<{ id: string; henter: boolean } | null>(null)
  /** Om velgeren med tabellen og oversiktskartet over kartarkivet er åpen. */
  const [visArkivvelger, setVisArkivvelger] = useState(false)
  /** Om dialogen for å hente et utsnitt av Kartverket, flyfoto eller OSM er åpen. */
  const [velgerUtsnitt, setVelgerUtsnitt] = useState(false)
  /** Målestokken til et bildekart. Bildet vet den ikke selv. */
  const [målestokk, setMålestokk] = useState('')
  /**
   * World-fila og .prj-fila som ble sluppet eller valgt med kartbildet. De
   * brukes bare når navnet stemmer med bildet (`filstamme`), og da plasseres
   * kartet uten at punkter pekes ut. Se `plasserMedWorldfil`.
   */
  const [georeffiler, setGeoreffiler] = useState<{
    world?: { navn: string; tall: Worldtall }
    prj?: { navn: string; epsg: number | null }
  }>({})
  /** Koordinatsystemet brukeren valgte, når .prj-fila mangler eller er ukjent. */
  const [valgtEpsg, setValgtEpsg] = useState<number | null>(null)
  const [georefererer, setGeorefererer] = useState(false)
  const [veiviserEtterGeoref, setVeiviserEtterGeoref] = useState(true)
  /**
   * Hvilket av løypefilas bakgrunnskart brukeren laster opp.
   *
   * `null` betyr at hen ikke har tatt stilling, og da gjelder det første i
   * fila — det er som regel hovedkartet, og det er uansett den gjetningen
   * appen gjorde før dette valget fantes.
   */
  const [valgtKartfil, setValgtKartfil] = useState<string | null>(null)
  /**
   * Om feltet for en løypefil fra Purple Pen eller OCAD er åpent.
   *
   * Det vanlige er å legge løypene i appen, og da trengs bare kartet: uten
   * løypefil bygges en tom Purple Pen-fil her — av klasseplanen når den
   * finnes — så arrangementet har en fil fra første stund, som alle andre. Se
   * components/Loypelegger. Løypefila er derfor et valg man åpner, ikke et
   * felt man må forbi.
   */
  const [visLøypefil, setVisLøypefil] = useState(false)
  /**
   * Om skjemaet lager et kart uten løp: for den som bare vil rette kartet,
   * georeferere det eller sammenligne to versjoner. Da spørres det verken om
   * dato eller løypefil, og det åpnes rett i Kart.
   */
  const [bareKart, setBareKart] = useState(false)
  /**
   * Om løpet er for postutsettingen, med løypene lagt i et annet program. Da
   * står feltet for løypefila åpent, og teksten sier hvorfor.
   */
  const [forUtsetting, setForUtsetting] = useState(false)
  const nyttLøp = () => {
    setBareKart(false)
    setForUtsetting(false)
    setÅpenDialog('nytt')
  }
  const tilUtsetting = () => {
    setBareKart(false)
    setForUtsetting(true)
    setVisLøypefil(true)
    setÅpenDialog('nytt')
  }
  const nyttKart = () => {
    setBareKart(true)
    setForUtsetting(false)
    setCourse(null)
    setValgtKartfil(null)
    setÅpenDialog('nytt')
  }
  /**
   * Modulene brukeren har valgt med + (se `lib/moduler.ts`). Alle utenom
   * Spesialkart står valgt, og brukeren tar bort det hen ikke trenger. Et løp
   * som lages uten å gå gjennom valget (en fil sluppet på vinduet), får dem som
   * står.
   */
  const [moduler, setModuler] = useState<Modul[]>(() => [...STANDARDMODULER])
  /** Videre fra modulvalget til skjemaet, som møter brukeren etter valget. */
  const fortsettMedModuler = () => {
    if (moduler.length === 0) return
    if (erBareKart(moduler)) nyttKart()
    else if (!moduler.includes('løyper')) tilUtsetting()
    else nyttLøp()
  }
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sjekkTekst, setSjekkTekst] = useState('Se etter ny versjon')

  const [nøkkelInn, setNøkkelInn] = useState('')
  const [henter, setHenter] = useState<DelingsFramdrift | null>(null)
  const [delingsfeil, setDelingsfeil] = useState<string | null>(null)
  /** Arrangementet fra serveren som hentes nå, og hvor langt det er kommet. */
  const [hentesFra, setHentesFra] = useState<{ id: string; framdrift: DelingsFramdrift } | null>(
    null,
  )
  const [fjernfeil, setFjernfeil] = useState<string | null>(null)

  const nøkkelRef = useRef<HTMLInputElement>(null)

  const hentFraServeren = async (fjernt: MittArrangement) => {
    setFjernfeil(null)
    setHentesFra({ id: fjernt.id, framdrift: { steg: 'Henter …', andel: null } })
    try {
      await onBliMed(fjernt.shareCode, (framdrift) => setHentesFra({ id: fjernt.id, framdrift }))
    } catch (err) {
      setFjernfeil(err instanceof Error ? err.message : String(err))
    } finally {
      setHentesFra(null)
    }
  }

  // Navn og dato kommer fra arrangementet som venter, så de ikke skrives på nytt.
  const [forrigeVenter, setForrigeVenter] = useState<VentendeArrangement | null>(null)
  if (venter !== forrigeVenter) {
    setForrigeVenter(venter)
    if (venter) {
      setTitle(venter.title)
      setEventDate(venter.eventDate)
      setBareKart(false)
      setÅpenDialog('nytt')
    }
  }

  // Fokus på delingsnøkkel-feltet når «Bli med»-dialogen åpnes.
  useEffect(() => {
    if (åpenDialog === 'blimed') {
      nøkkelRef.current?.focus()
    }
  }, [åpenDialog])

  // Escape lukker åpen dialog, så lenge ingen opplasting/nedlasting pågår.
  useEffect(() => {
    if (!åpenDialog || georefererer || visArkivvelger || velgerUtsnitt) return
    const påTast = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !henter) {
        setÅpenDialog(null)
      }
    }
    window.addEventListener('keydown', påTast)
    return () => window.removeEventListener('keydown', påTast)
  }, [åpenDialog, busy, henter, georefererer, visArkivvelger, velgerUtsnitt])

  /**
   * Blir med på et arrangement noen andre har delt.
   *
   * Feltet tar imot både nøkkelen og hele lenka, fordi det er begge deler folk
   * har når de kommer hit: den som fikk en lenke i en meldingstråd limer inn
   * lenka, mens den som fikk nøkkelen lest opp over telefon taster den.
   */
  const blimed = async () => {
    const nøkkel = nøkkelFraInnliming(nøkkelInn)
    if (!nøkkel) {
      setDelingsfeil(
        'Det ser ikke ut som en delingsnøkkel. Lim inn nøkkelen eller hele lenka.',
      )
      return
    }
    setDelingsfeil(null)
    setHenter({ steg: 'Slår opp nøkkelen …', andel: null })
    try {
      await onBliMed(nøkkel, setHenter)
    } catch (err) {
      setDelingsfeil(err instanceof Error ? err.message : String(err))
    } finally {
      setHenter(null)
    }
  }

  /**
   * Ber nettleseren hente ny versjon nå.
   *
   * Alternativet — å tømme nettleserdata på telefonen — ville også slettet
   * arrangementene og statusen, som ligger lagret på enheten.
   */
  const sjekkOppdatering = async () => {
    setSjekkTekst('Ser etter …')
    let svar: Awaited<ReturnType<typeof seEtterOppdatering>>
    try {
      svar = await seEtterOppdatering(() => setSjekkTekst('Henter ny versjon …'))
    } catch {
      // Oppslaget avvises uten dekning, og knappen ble da stående på «Ser
      // etter …» til sida ble lastet på nytt.
      setSjekkTekst('Fikk ikke sjekket — ingen dekning?')
      setTimeout(() => setSjekkTekst('Se etter ny versjon'), 5000)
      return
    }
    if (svar === 'uten') {
      // Uten service worker holder en vanlig omlasting.
      location.reload()
      return
    }
    // Finnes det noe nytt, har det tatt over, og sida lastes på nytt nå.
    if (svar === 'ny') return
    setSjekkTekst('Ingen ny versjon')
    setTimeout(() => setSjekkTekst('Se etter ny versjon'), 3500)
  }

  const kartfiler = kartfileneI(course?.event)
  /** Kartet appen venter seg: det brukeren valgte, ellers det første i fila. */
  const expectedMap = valgtKartfil ?? kartfiler[0] ?? ''

  const pickCourseFile = async (file: File) => {
    setError(null)
    try {
      const { event, buffer } = await readCourseFile(file)
      // Postene står i koordinatene til kartet fila ble laget med, så et
      // bildekart passer bare til en fil laget mot et bilde, og omvendt.
      if (map?.bilde && !event.bildekartDpi) {
        setError(BARE_I_APPEN)
        return
      }
      if (map && !map.bilde && event.bildekartDpi) {
        setError(BILDE_I_FILA)
        return
      }
      setCourse({ name: file.name, event, buffer })
      setVisLøypefil(true)
      // Ny løypefil, nye bakgrunnskart: valget fra den forrige gjelder ikke.
      setValgtKartfil(null)
      // Løypefila foreslår navnet, men bestemmer det ikke: OCAD kaller det
      // gjerne «Mellomdistanse 4. juli», og navnet skal inn i filnavn som
      // andre skal kjenne igjen. Har brukeren alt skrevet noe, står det.
      setTitle((nå) => nå || event.title)
      // Datoen finnes ikke i noen av formatene, så den må fylles ut for hånd.
    } catch (err) {
      setCourse(null)
      setValgtKartfil(null)
      setError(err instanceof Error ? err.message : 'Klarte ikke å lese løypefila.')
    }
  }

  /** World-fila eller .prj-fila til et kartbilde. */
  const lesGeoreffil = async (file: File) => {
    let tekst: string
    try {
      tekst = await file.text()
    } catch {
      setError(`Klarte ikke å lese «${file.name}».`)
      return
    }
    if (erPrjnavn(file.name)) {
      setGeoreffiler((g) => ({ ...g, prj: { navn: file.name, epsg: epsgFraPrj(tekst) } }))
      return
    }
    const tall = lesWorldfil(tekst)
    if (!tall) {
      setError(`«${file.name}» er ikke en world-fil: den skal ha seks tall, ett på hver linje.`)
      return
    }
    setGeoreffiler((g) => ({ ...g, world: { navn: file.name, tall } }))
    setValgtEpsg(null)
  }

  const readMapFile = async (file: File) => {
    setError(null)
    if (erWorldfilnavn(file.name) || erPrjnavn(file.name)) {
      await lesGeoreffil(file)
      return
    }
    let buffer: ArrayBuffer
    try {
      buffer = await file.arrayBuffer()
    } catch {
      // Typisk en fil i en skytjeneste som ikke er lastet ned til enheten.
      setMap(null)
      setError(`Klarte ikke å lese «${file.name}».`)
      return
    }
    // Et bilde av kartet duger også, når løypene lages her eller løypefila
    // selv er laget mot et bilde (Purple Pen). Postene i en løypefil står i
    // kartfilas egne koordinater, og en OCAD-fils koordinater har ikke et bilde.
    const format = rasterformat(buffer)
    if (format) {
      if (course && !course.event.bildekartDpi) {
        setMap(null)
        setError(BARE_I_APPEN)
        return
      }
      try {
        const bilde = await bildestørrelse(buffer, format)
        setMap({ name: file.name, buffer, bilde })
      } catch (err) {
        setMap(null)
        setError(err instanceof Error ? err.message : `Klarte ikke å lese «${file.name}».`)
      }
      return
    }
    // Filvelgeren slipper gjennom alt, så vi sjekker innholdet: OCAD (0x0CAD)
    // eller OpenOrienteering Mapper (.omap/.xmap XML).
    const omap = omapFormat(buffer)
    if (omap === 'gammel') {
      setMap(null)
      setError(GAMMEL_OMAP_FEIL)
      return
    }
    const erOcad = buffer.byteLength >= 2 && new DataView(buffer).getUint16(0, true) === 0x0cad
    if (!erOcad && omap !== 'xml') {
      setMap(null)
      setError(
        `«${file.name}» er hverken en OCAD-fil (.ocd), OpenOrienteering Mapper-fil (.omap/.xmap) eller et bilde (.png, .jpg).`,
      )
      return
    }
    if (course?.event.bildekartDpi) {
      setMap(null)
      setError(BILDE_I_FILA)
      return
    }
    // Kjenner appen igjen fila som ett av løypefilas bakgrunnskart, er valget
    // allerede tatt — da skal ikke brukeren måtte peke på det etterpå også.
    const truffet = kartfiler.find((navn) => sameFile(navn, file.name))
    if (truffet) setValgtKartfil(truffet)
    setMap({ name: file.name, buffer })
  }

  /** Henter et kart fra kartarkivet og tar det inn som om det var valgt fra disken. */
  const velgFraKartarkiv = async (id: string) => {
    const kart = kartarkiv.find((k) => k.id === id)
    if (!kart || !onHentFraKartarkiv) return
    setError(null)
    setArkivkart({ id, henter: true })
    try {
      const buffer = await onHentFraKartarkiv(id)
      await readMapFile(new File([buffer], kart.filnavn))
      setArkivkart({ id, henter: false })
    } catch (err) {
      setArkivkart(null)
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  /** Tar bort kartet som er valgt (fra disken, kartarkivet eller et utsnitt). */
  const fjernKartet = () => {
    setMap(null)
    setArkivkart(null)
    setGeoreffiler({})
    setValgtEpsg(null)
    setError(null)
  }

  /**
   * Starter noe nytt med et kart fra kartarkivet: kartet hentes mens
   * brukeren velger modulene, og står valgt i skjemaet etterpå.
   */
  const nyttMedArkivkart = (id: string) => {
    setVisArkivvelger(false)
    setÅpenDialog('moduler')
    void velgFraKartarkiv(id)
  }
  const sisteArkivvalg = useRef<number | null>(null)
  useEffect(() => {
    if (!brukArkivkart || sisteArkivvalg.current === brukArkivkart.n) return
    // Et kart som nettopp ble lagt i arkivet, er ikke i lista før den er hentet på nytt.
    if (!kartarkiv.some((k) => k.id === brukArkivkart.id)) return
    sisteArkivvalg.current = brukArkivkart.n
    nyttMedArkivkart(brukArkivkart.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brukArkivkart, kartarkiv])

  /** Kartet i arkivet det valgte bakgrunnskartet kom fra, så lenge det står valgt. */
  const fraArkiv =
    arkivkart && !arkivkart.henter
      ? (kartarkiv.find((k) => k.id === arkivkart.id && k.filnavn === map?.name) ?? null)
      : null

  /**
   * Filer sluppet på vinduet: løypefila og kartet sorteres ut etter hva de er,
   * så brukeren slipper å treffe riktig felt, og «Nytt løp» åpner seg selv.
   */
  const taImot = async (filer: File[]) => {
    setÅpenDialog('nytt')
    for (const fil of filer) {
      if (filtype(fil) === 'spor') {
        setError('GPX- og FIT-spor lastes opp inne i et arrangement, under Spor.')
      } else if (await erLøypefil(fil)) {
        await pickCourseFile(fil)
      } else {
        await readMapFile(fil)
      }
    }
  }
  const sisteSlipp = useRef<number | null>(null)
  useEffect(() => {
    if (!slipp || sisteSlipp.current === slipp.id) return
    sisteSlipp.current = slipp.id
    void taImot(slipp.filer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slipp])
  const løypeslipp = useFilslipp((f) => void pickCourseFile(f[0]))
  // Kartbildet kommer gjerne med world-fila og .prj ved siden av seg.
  const kartslipp = useFilslipp((f) => {
    for (const fil of f) void readMapFile(fil)
  })

  /**
   * Oppløsningen løypefila har lagt bildekartet inn med. Da er målestokken
   * også fila sin, og brukeren skal bare peke ut hvor kartet ligger.
   */
  const fastDpi = course?.event.bildekartDpi
  const målestokkTall = fastDpi ? course.event.mapScale : Number(målestokk)
  const gyldigMålestokk =
    Number.isFinite(målestokkTall) && målestokkTall >= 100 && målestokkTall <= 100000

  // World-fila og .prj-fila hører til bildet når navnene stemmer.
  const hørerTil = (navn: string | undefined) =>
    Boolean(map?.bilde && navn && filstamme(navn) === filstamme(map.name))
  const world = hørerTil(georeffiler.world?.navn) ? georeffiler.world! : null
  const prj = world && hørerTil(georeffiler.prj?.navn) ? georeffiler.prj! : null
  /**
   * Koordinatsystemet appen gjetter på uten .prj: den UTM-sona som legger
   * kartet nærmest der brukeren er, eller sist så på kartet. Uten noe å gå
   * etter er det sone 32, der de fleste norske o-kart ligger.
   */
  const epsgForslag = useMemo(() => {
    if (!world || !map?.bilde) return UTM_VALG[0].epsg
    const ved =
      egenPosisjon ?? (sisteVisning && sisteVisning.zoom >= 8 ? sisteVisning : null)
    if (!ved) return UTM_VALG[0].epsg
    let best: { epsg: number; m: number } | null = null
    for (const { epsg } of UTM_VALG) {
      try {
        const pl = plasserMedWorldfil(world.tall, map.bilde, 10000, epsg)
        const midt = pikselTilWgs84(pl, map.bilde.bredde / 2, map.bilde.høyde / 2)
        if (!midt) continue
        const m = haversineM(midt.lat, midt.lon, ved.lat, ved.lon)
        if (!best || m < best.m) best = { epsg, m }
      } catch {
        // Fila passer ikke med denne sona; da er det en av de andre.
      }
    }
    return best?.epsg ?? UTM_VALG[0].epsg
  }, [world, map, egenPosisjon, sisteVisning])
  const epsg = prj?.epsg ?? valgtEpsg ?? epsgForslag
  // Posisjonen brukes bare når appen ikke har et utsnitt å gå ut fra: til hvor
  // bakgrunnskartet åpner, og til å gjette UTM-sona for en world-fil uten .prj.
  const trengerPosisjon =
    ((velgerUtsnitt || georefererer) && !sisteVisning) ||
    Boolean(world && !prj && valgtEpsg === null && !(sisteVisning && sisteVisning.zoom >= 8))
  useEffect(() => {
    if (trengerPosisjon) onTrengerPosisjon?.()
  }, [trengerPosisjon, onTrengerPosisjon])
  const fraWorldfil = useMemo(() => {
    if (!world || !map?.bilde || !gyldigMålestokk) return null
    try {
      const pl = plasserMedWorldfil(world.tall, map.bilde, målestokkTall, epsg, fastDpi)
      return { pl, midt: pikselTilWgs84(pl, map.bilde.bredde / 2, map.bilde.høyde / 2) }
    } catch (err) {
      return { feil: err instanceof Error ? err.message : String(err) }
    }
  }, [world, map, gyldigMålestokk, målestokkTall, epsg, fastDpi])

  const klart = Boolean(
    map &&
      title.trim() &&
      (eventDate || bareKart) &&
      (!map.bilde || gyldigMålestokk) &&
      (!world || (fraWorldfil && 'pl' in fraWorldfil)),
  )

  const submit = async (raster?: Rasterplassering, åpneVeiviser = true) => {
    if (!map || !klart) return
    // Et bilde må georefereres før arrangementet kan opprettes.
    if (map.bilde && !raster && fraWorldfil && 'pl' in fraWorldfil) {
      raster = fraWorldfil.pl
    }
    // Et bilde fra MapAnt, Kartverket, OpenStreetMap eller flyfoto merkes med
    // tjenesten, så det kan skilles fra et innskannet o-kart.
    if (raster && map.fra) raster = { ...raster, kilde: map.fra }
    if (bareKart) åpneVeiviser = false
    if (map.bilde && !raster) {
      setVeiviserEtterGeoref(åpneVeiviser)
      setGeorefererer(true)
      return
    }
    setBusy(true)
    setError(null)
    try {
      let løypefil = bareKart ? null : course
      if (!løypefil) {
        const tekst = byggUtkastPpen(
          title.trim(),
          (!bareKart && venter?.plan) || { courses: [] },
          bareKart ? undefined : venter?.postregister,
          map.name,
          raster
            ? { målestokk: raster.ramme.scale, dpi: rasterDpi(raster) }
            : undefined,
        )
        løypefil = {
          name: `${fileNameSafe(title.trim())}.ppen`,
          event: parsePpen(tekst),
          buffer: new TextEncoder().encode(tekst).buffer as ArrayBuffer,
        }
      }
      await onImport({
        title: title.trim(),
        eventDate: bareKart ? '' : eventDate,
        event: løypefil.event,
        courseName: løypefil.name,
        courseBuffer: løypefil.buffer,
        mapName: map.name,
        mapBuffer: map.buffer,
        raster,
        åpneVeiviser,
        ...(bareKart ? { kartprosjekt: true } : {}),
        ...(fraArkiv?.kartinfo ? { kartinfo: fraArkiv.kartinfo } : {}),
        ...(fraArkiv ? { arkivkart: fraArkiv.id } : {}),
        // Bare når skjemaet ble åpnet fra modulvalget og stemmer med det.
        ...(moduler.length > 0 && !venter && erBareKart(moduler) === bareKart
          ? { moduler }
          : {}),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import mislyktes.')
      setBusy(false)
    }
  }

  // Advarselen skal komme når kartet ikke er noen av dem løypefila nevner —
  // ikke når det er et annet enn det appen tilfeldigvis foreslo først.
  const mapMismatch =
    map && kartfiler.length > 0 && !kartfiler.some((navn) => sameFile(navn, map.name))
      ? `Løypefila viser til ${listeOpp(kartfiler)}. Sjekk at du valgte riktig kart.`
      : null

  /**
   * Arrangementene på enheten og dem på serveren i én liste, delt etter slag
   * og tid (lib/startliste.ts), ikke etter hvor de ligger.
   */
  const startliste = useMemo<Startkort[]>(
    () => [
      ...existing.map(
        (e): Startkort => ({
          kilde: 'enhet',
          id: e.id,
          title: e.title,
          eventDate: e.eventDate,
          updatedAt: e.updatedAt,
          slag: slagFor(e),
          ...(e.serie ? { serie: e.serie } : {}),
          e,
        }),
      ),
      ...påServeren.map(
        (fjernt): Startkort => ({
          kilde: 'server',
          id: `server:${fjernt.id}`,
          title: fjernt.title,
          eventDate: fjernt.eventDate,
          updatedAt: fjernt.updatedAt,
          slag: fjernt.trening ? 'trening' : 'løp',
          ...(fjernt.serie ? { serie: fjernt.serie } : {}),
          fjernt,
        }),
      ),
    ],
    [existing, påServeren],
  )
  const [startfilter, setStartfilter] = useState<Startfilter>(lesStartfilter)
  const [startsøk, setStartsøk] = useState('')
  const antallSlag = useMemo(() => tellSlag(startliste), [startliste])
  /** Slagene det finnes noe av; valget står bare når det er mer enn ett. */
  const slagIBruk = STARTFILTER.filter((f) => f.id !== 'alle' && antallSlag[f.id] > 0)
  // Et valg uten noe i (alt av slaget er slettet) gir hele lista igjen.
  const filter: Startfilter =
    startfilter !== 'alle' && antallSlag[startfilter] === 0 ? 'alle' : startfilter
  const velgStartfilter = (f: Startfilter) => {
    setStartfilter(f)
    try {
      localStorage.setItem(STARTFILTER_NØKKEL, f)
    } catch {
      // Privat modus: valget gjelder bare til sida lastes på nytt.
    }
  }
  const visStartverktøy = startliste.length >= VERKTØY_FRA
  const søker = visStartverktøy && startsøk.trim() !== ''
  const grupper = useMemo(() => {
    const iDag = dagensIso()
    return grupperStartliste(
      samleSerier(silStartliste(startliste, filter, visStartverktøy ? startsøk : ''), iDag),
      iDag,
    )
  }, [startliste, filter, startsøk, visStartverktøy])
  /** Seriene som er åpnet på startsida, på navnet med små bokstaver. */
  const [åpneSerier, setÅpneSerier] = useState<ReadonlySet<string>>(() => new Set())
  const vekslSerie = (navn: string) =>
    setÅpneSerier((før) => {
      const neste = new Set(før)
      const n = navn.toLocaleLowerCase('nb')
      if (neste.has(n)) neste.delete(n)
      else neste.add(n)
      return neste
    })
  const antallTidligere = grupper.tidligere.reduce((n, å) => n + å.liste.length, 0)
  const antallVist =
    grupper.uka.length + grupper.kommende.length + antallTidligere + grupper.kart.length

  /** Statuslinja per løp på enheten, lest av statusene der. Se lib/lopsstatus.ts. */
  const [statusPerLøp, setStatusPerLøp] = useState<ReadonlyMap<string, Løpsstatus>>(
    () => new Map(),
  )
  useEffect(() => {
    if (!hentStatuser) return
    let avbrutt = false
    const løp = existing.filter(
      (e) => !e.kartprosjekt && moduleneTil(e).has('poster') && e.controlCount > 0,
    )
    const tell = async (e: StoredEvent): Promise<Løpsstatus | null> => {
      try {
        const [statuser, ider] = await Promise.all([
          hentStatuser(e.id),
          hentPostIder?.(e.courseRevId).catch(() => undefined),
        ])
        return løpsstatus(statuser, ider ?? e.controlCount, aktiveSteg(e.steg))
      } catch {
        return null
      }
    }
    const sett = (id: string, s: Løpsstatus | null) =>
      setStatusPerLøp((før) => {
        const neste = new Map(før)
        if (s) neste.set(id, s)
        else neste.delete(id)
        return neste
      })
    for (const e of løp) {
      void (async () => {
        // Først det enheten har, så det serveren har som er nyere.
        const lokalt = await tell(e)
        if (avbrutt) return
        sett(e.id, lokalt)
        if (!oppdaterStatuser || !e.shareCode) return
        const endret = await oppdaterStatuser(e).catch(() => false)
        if (!endret || avbrutt) return
        const nytt = await tell(e)
        if (!avbrutt) sett(e.id, nytt)
      })()
    }
    return () => {
      avbrutt = true
    }
  }, [existing, hentStatuser, hentPostIder, oppdaterStatuser])

  const harLøp = existing.length > 0 || påServeren.length > 0
  const førstegang = !harLøp && !venter

  const lukkDialog = () => {
    if (busy || henter) return
    setÅpenDialog(null)
  }

  const rendrKort = (k: Startkort | Seriekort<Startkort>, erTidligere: boolean) =>
    erSeriekort(k)
      ? rendrSeriekort(k, erTidligere)
      : k.kilde === 'enhet'
        ? rendrLøpskort(k.e, erTidligere)
        : rendrServerkort(k.fjernt, erTidligere)

  /**
   * Flere arrangementer i samme serie (lib/serie.ts) som ett kort. Et trykk
   * legger arrangementene ut under det, over hele bredden.
   */
  const rendrSeriekort = (s: Seriekort<Startkort>, erTidligere: boolean) => {
    const iDag = dagensIso()
    const åpen = søker || åpneSerier.has(s.title.toLocaleLowerCase('nb'))
    const kommer = s.medlemmer.filter((m) => m.eventDate && m.eventDate >= iDag).length
    return (
      <Fragment key={`serie:${s.title}`}>
        <div className={`lopskort seriekort ${erTidligere ? 'tidligere' : ''} ${åpen ? 'apen' : ''}`}>
          <button
            type="button"
            className="lopskort-apne"
            aria-expanded={åpen}
            onClick={() => vekslSerie(s.title)}
          >
            <span className="lopskort-dato" aria-hidden="true">
              <Folder />
            </span>
            <span className="lopskort-info">
              <strong className="lopskort-tittel">{s.title}</strong>
              <span className="lopskort-meta">
                <span>{s.medlemmer.length} arrangementer</span>
                {s.fra && (
                  <>
                    <span>·</span>
                    <span>{s.fra === s.til ? s.fra : `${s.fra} – ${s.til}`}</span>
                  </>
                )}
                {kommer > 0 && kommer < s.medlemmer.length && (
                  <>
                    <span>·</span>
                    <span>{kommer} igjen</span>
                  </>
                )}
              </span>
            </span>
            <ChevronRight className="lopskort-pil seriepil" aria-hidden="true" />
          </button>
        </div>
        {åpen && (
          <div className="seriemedlemmer" role="group" aria-label={s.title}>
            <div className="lopsgrid">
              {s.medlemmer.map((m) =>
                rendrKort(m, erTidligere || (m.eventDate !== '' && m.eventDate < iDag)),
              )}
            </div>
          </div>
        )}
      </Fragment>
    )
  }

  /** Et arrangement brukeren har tilgang til på serveren, som ikke ligger på enheten. */
  const rendrServerkort = (fjernt: MittArrangement, erTidligere: boolean) => {
    const brikke = datoBrikke(fjernt.eventDate)
    const linje = fjernt.status ? statuslinje(fjernt.status, fjernt.eventDate, dagensIso()) : null
    const henterDette = hentesFra?.id === fjernt.id
    const andel = henterDette ? hentesFra.framdrift.andel : null
    return (
      <div
        key={`server:${fjernt.id}`}
        className={`lopskort serverkort ${erTidligere ? 'tidligere' : ''}`}
      >
        <button
          type="button"
          className="lopskort-apne"
          disabled={hentesFra !== null}
          title="Hentes fra serveren når du åpner det"
          onClick={() => void hentFraServeren(fjernt)}
        >
          <span className="lopskort-dato" aria-hidden="true">
            {brikke ? (
              <>
                <strong>{brikke.dag}</strong>
                <span>{brikke.mnd}</span>
                {brikke.år && <small>{brikke.år}</small>}
              </>
            ) : (
              <span>—</span>
            )}
          </span>
          <span className="lopskort-info">
            <strong className="lopskort-tittel">{fjernt.title}</strong>
            <span className="lopskort-meta">
              {henterDette ? (
                <span>
                  {hentesFra.framdrift.steg}
                  {andel !== null ? ` ${Math.round(andel * 100)} %` : ''}
                </span>
              ) : (
                <>
                  <span>{fjernt.eventDate}</span>
                  {fjernt.trening && (
                    <>
                      <span>·</span>
                      <span>trening</span>
                    </>
                  )}
                  <span>·</span>
                  <span>{NIVÅNAVN[fjernt.nivå].toLowerCase()}</span>
                  {!fjernt.delt && (
                    <>
                      <span>·</span>
                      <span>ikke delt</span>
                    </>
                  )}
                  <span className="lopskort-merke fjernt" title="Ikke hentet til denne enheten">
                    <CloudDownload aria-hidden="true" />
                    <span>På serveren</span>
                  </span>
                </>
              )}
            </span>
            {linje && !henterDette && <Statuslinja linje={linje} />}
          </span>
          <CloudDownload className="lopskort-pil" aria-hidden="true" />
        </button>
        {eierPåServeren.has(fjernt.id) && (
          <button
            type="button"
            className="lopskort-slett"
            aria-label={`Slett ${fjernt.title}`}
            title={`Slett ${fjernt.title} fra serveren`}
            disabled={hentesFra !== null}
            onClick={() => setSlettes({ id: fjernt.id, tittel: fjernt.title, påEnheten: false })}
          >
            <Trash2 aria-hidden="true" />
          </button>
        )}
      </div>
    )
  }

  const rendrLøpskort = (e: StoredEvent, erTidligere: boolean) => {
    const brikke = datoBrikke(e.eventDate)
    const status = statusPerLøp.get(e.id)
    const linje = status ? statuslinje(status, e.eventDate, dagensIso()) : null
    return (
      <div key={e.id} className={`lopskort ${erTidligere ? 'tidligere' : ''}`}>
        <button
          type="button"
          className="lopskort-apne"
          onClick={() => onOpen(e.id)}
        >
          <span className="lopskort-dato" aria-hidden="true">
            {e.kartprosjekt ? (
              <MapIcon />
            ) : brikke ? (
              <>
                <strong>{brikke.dag}</strong>
                <span>{brikke.mnd}</span>
                {brikke.år && <small>{brikke.år}</small>}
              </>
            ) : (
              <span>—</span>
            )}
          </span>
          <span className="lopskort-info">
            <strong className="lopskort-tittel">{e.title}</strong>
            <span className="lopskort-meta">
              {e.kartprosjekt ? (
                <span>Kart uten løp</span>
              ) : (
                <>
                  <span>{e.eventDate}</span>
                  <span>·</span>
                  <span>{e.controlCount} poster</span>
                  {slagFor(e) === 'trening' && (
                    <>
                      <span>·</span>
                      <span>trening</span>
                    </>
                  )}
                </>
              )}
              {e.shareCode ? (
                <span className="lopskort-merke synket" title="Lagret på serveren">
                  <Cloud aria-hidden="true" />
                  <span>På serveren</span>
                </span>
              ) : innlogget ? (
                <span className="lopskort-merke lokalt" title="Bare lagret på denne enheten">
                  <Smartphone aria-hidden="true" />
                  <span>Bare her</span>
                </span>
              ) : null}
            </span>
            {linje && <Statuslinja linje={linje} />}
          </span>
          <ChevronRight className="lopskort-pil" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="lopskort-slett"
          aria-label={`Slett ${e.title}`}
          title={`Slett ${e.title}`}
          onClick={() => setSlettes({ id: e.id, tittel: e.title, påEnheten: true })}
        >
          <Trash2 aria-hidden="true" />
        </button>
      </div>
    )
  }

  /** Kartarkivet står framme for den som ser kart i det, og for administratoren. */
  const visKartarkiv =
    Boolean(onHentFraKartarkiv) && (kartarkiv.length > 0 || Boolean(onKartarkiv))
  /** Administratoren styrer arkivet (og kan starte et løp derfra); andre velger i det. */
  const åpneKartarkiv = onKartarkiv ?? (() => setVisArkivvelger(true))
  const [andreKlubber] = useAndreKlubber()
  /**
   * Klubbens egne kart, med mindre andre klubbers er slått på i kartarkivet;
   * har klubben ingen egne, alle.
   */
  const vistArkiv = useMemo(() => {
    const egne = medAndreKlubber(kartarkiv, andreKlubber)
    return egne.length > 0 ? egne : kartarkiv
  }, [kartarkiv, andreKlubber])
  const nyesteArkivkart = useMemo(
    () => [...vistArkiv].sort((a, b) => b.lagtTil - a.lagtTil).slice(0, ANTALL_ARKIVKORT),
    [vistArkiv],
  )

  const profilKnapp = person && (
    <button
      type="button"
      className="start-profil"
      onClick={onEditName}
      aria-label="Navnet ditt"
      title="Navnet ditt"
    >
      <UserRound aria-hidden="true" />
      <span>
        <strong>{displayName(person)}</strong>
        {person.rolle && <small>{rollenavn(person.rolle)}</small>}
      </span>
    </button>
  )

  return (
    <div className="startside">
      {slettes && (
        <SlettArrangementDialog
          tittel={slettes.tittel}
          påEnheten={slettes.påEnheten}
          kanSletteFraServeren={eierPåServeren.has(slettes.id)}
          onAvbryt={() => setSlettes(null)}
          onSlett={async (fraServeren) => {
            await onDelete(slettes.id, fraServeren)
            setSlettes(null)
          }}
        />
      )}
      <div className="startside-innhold">
        <Installforslag />

        {/* Toppfelt for tilbakevendende brukere: profil + de to hovedhandlingene. */}
        {!førstegang && (
          <header className="start-topp">
            <div className="start-topp-venstre">
              {profilKnapp}
            </div>
            <div className={`start-handlinger${visKartarkiv ? ' tre' : ''}`}>
              <button
                type="button"
                className="primar"
                onClick={() => setÅpenDialog('moduler')}
                title="Nytt løp, eller bare kartet"
              >
                <Plus aria-hidden="true" />
                <span>Nytt</span>
              </button>
              <button
                type="button"
                onClick={() => setÅpenDialog('blimed')}
              >
                <Share2 aria-hidden="true" />
                <span>Bli med</span>
              </button>
              {visKartarkiv && (
                <button type="button" onClick={åpneKartarkiv} data-omvisning="kartarkivknapp">
                  <Library aria-hidden="true" />
                  <span>Kartarkiv</span>
                </button>
              )}
            </div>
          </header>
        )}

        {/* Banner dersom arrangementet er opprettet i et annet system (arrangørsystemet) og brukeren lukket dialogen midlertidig. */}
        {venter && åpenDialog !== 'nytt' && (
          <section className="start-venter" aria-live="polite">
            <div>
              <strong>«{venter.title}» venter på kart</strong>
              <p>
                Arrangementet er opprettet {opprettetI}. Last opp bakgrunnskartet
                for å dele det med klubben.
              </p>
            </div>
            <div className="start-venter-knapper">
              <button
                type="button"
                className="primar"
                onClick={nyttLøp}
              >
                Last opp kart
              </button>
              {onGlemVenter && (
                <button type="button" onClick={onGlemVenter}>
                  Avbryt
                </button>
              )}
            </div>
          </section>
        )}

        {/* Førstegangsvisning: hva vil du bruke appen til, og kort gang i et løp. */}
        {førstegang && (
          <>
            <section className="start-hero" aria-labelledby="velkomst-tittel">
              <Hoydekurver />
              <div className="start-hero-innhold">
                {profilKnapp && <div className="start-hero-profil">{profilKnapp}</div>}
                <h2 id="velkomst-tittel">
                  Legg, skriv ut og sett ut orienteringsløyper
                </h2>
                <p className="start-hero-ingress">
                  Verktøyet for løypeleggeren og klubben rundt et orienteringsløp —
                  fra bakgrunnskartet kommer inn, til den siste posten er hentet
                  inn igjen.
                </p>

                <h3 className="modul-sporsmal">Hva trenger du?</h3>
                <p className="modul-ingress">
                  Det de fleste løp trenger, er valgt. Trykk på det du ikke
                  trenger, så tas det bort — og + legger til. Modulene kan endres
                  senere, under Oppsett i løpet.
                </p>
                <Modulvalg valgt={moduler} onEndre={setModuler} />
                <div className="modul-fortsett">
                  <button
                    type="button"
                    className="primar"
                    disabled={moduler.length === 0}
                    onClick={fortsettMedModuler}
                  >
                    {erBareKart(moduler) && moduler.length > 0 ? 'Fortsett med kartet' : 'Fortsett'}
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>

                <div className="start-valg start-valg-bli-med">
                  <button
                    type="button"
                    onClick={() => setÅpenDialog('blimed')}
                  >
                    <Share2 aria-hidden="true" />
                    <span>
                      <strong>Bli med i et løp</strong>
                      <small>
                        Du har fått en lenke eller en nøkkel fra løypeleggeren.
                      </small>
                    </span>
                  </button>
                </div>

                <p className="start-hero-tips">
                  Tips: Du kan også dra en kartfil (<code>.ocd</code>,{' '}
                  <code>.omap</code>) rett inn i vinduet.
                </p>
              </div>
            </section>

            <section className="start-seksjon" aria-labelledby="gang-tittel">
              <h3 id="gang-tittel" className="start-seksjon-tittel">
                Slik går et løp i appen
              </h3>
              <ol className="start-steg">
                {STEG_OVERSIKT.map((steg, i) => {
                  const Ikon = steg.ikon
                  return (
                    <li key={steg.tittel} className="start-steg-kort">
                      <div className="start-steg-topp">
                        <span className="start-steg-nr">{i + 1}</span>
                        <Ikon aria-hidden="true" />
                        <strong>{steg.tittel}</strong>
                      </div>
                      <p>{steg.tekst}</p>
                    </li>
                  )
                })}
              </ol>

              <div className="start-veiledning-rad">
                <p>
                  Alt lagres på enheten, så appen virker også uten dekning i
                  skogen. Trykk{' '}
                  <CircleHelp
                    className="innfelt-ikon"
                    aria-label="spørsmålstegnet"
                  />{' '}
                  øverst til høyre for hjelp om skjermbildet du står i.
                </p>
                {onHjelp && (
                  <div className="velkomst-knapper">
                    <button
                      type="button"
                      onClick={() => onHjelp('nytt-arrangement')}
                    >
                      Slik kommer du i gang
                    </button>
                    <button type="button" onClick={() => onHjelp()}>
                      <BookOpen aria-hidden="true" /> Alle veiledninger
                    </button>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* Arrangementene: på enheten og på serveren, delt etter slag og tid. */}
        {startliste.length > 0 && (
          <section className="start-seksjon start-arrangementer" aria-labelledby="lagrede-tittel">
            <div className="start-seksjon-hode">
              <h2 id="lagrede-tittel" className="start-seksjon-tittel">
                Dine arrangementer
              </h2>
            </div>
            {visStartverktøy && (
              <div className="start-verktoy" data-omvisning="startfilter">
                {slagIBruk.length > 1 && (
                  <div className="start-filter" role="group" aria-label="Vis">
                    {STARTFILTER.filter((f) => f.id === 'alle' || antallSlag[f.id] > 0).map(
                      (f) => (
                        <button
                          key={f.id}
                          type="button"
                          aria-pressed={filter === f.id}
                          className={filter === f.id ? 'valgt' : undefined}
                          onClick={() => velgStartfilter(f.id)}
                        >
                          {f.navn}
                          <small>{f.id === 'alle' ? startliste.length : antallSlag[f.id]}</small>
                        </button>
                      ),
                    )}
                  </div>
                )}
                <label className="start-sok">
                  <Search aria-hidden="true" />
                  <input
                    type="search"
                    value={startsøk}
                    placeholder="Søk på navn eller år"
                    aria-label="Søk i arrangementene"
                    onChange={(ev) => setStartsøk(ev.target.value)}
                  />
                </label>
              </div>
            )}

            {antallVist === 0 && (
              <p className="start-seksjon-hjelp">
                {søker ? `Ingen arrangementer passer «${startsøk.trim()}».` : 'Ingen å vise.'}
              </p>
            )}

            {grupper.uka.length > 0 && (
              <>
                <h3 className="start-gruppe-tittel">Denne uka</h3>
                <div className="lopsgrid">{grupper.uka.map((k) => rendrKort(k, false))}</div>
              </>
            )}
            {grupper.kommende.length > 0 && (
              <>
                <h3 className="start-gruppe-tittel">Kommende</h3>
                <div className="lopsgrid">{grupper.kommende.map((k) => rendrKort(k, false))}</div>
              </>
            )}
            {antallTidligere > 0 &&
              (antallTidligere >= ÅR_FRA && grupper.tidligere.length > 1 ? (
                <>
                  <h3 className="start-gruppe-tittel">Tidligere</h3>
                  {grupper.tidligere.map((å, i) => (
                    <details
                      key={`${å.år}:${søker}`}
                      className="start-ar"
                      open={søker || i === 0}
                    >
                      <summary>
                        {å.år}
                        <small>{å.liste.length}</small>
                      </summary>
                      <div className="lopsgrid">{å.liste.map((k) => rendrKort(k, true))}</div>
                    </details>
                  ))}
                </>
              ) : (
                <>
                  <h3 className="start-gruppe-tittel">Tidligere</h3>
                  <div className="lopsgrid">
                    {grupper.tidligere.flatMap((å) => å.liste).map((k) => rendrKort(k, true))}
                  </div>
                </>
              ))}
            {/* Kart uten løp: rettes, georefereres og sammenlignes i Kart. */}
            {grupper.kart.length > 0 && (
              <>
                <h3 className="start-gruppe-tittel">Kart uten løp</h3>
                <div className="lopsgrid">{grupper.kart.map((k) => rendrKort(k, false))}</div>
              </>
            )}
            {fjernfeil && <p className="feil">{fjernfeil}</p>}
          </section>
        )}

        {/* Treningene klubben har lagt ut, til å skrive ut og løpe med klokka. */}
        {serverUrl && bibliotek.length > 0 && (
          <Treningsbibliotek treninger={bibliotek} serverUrl={serverUrl} />
        )}

        {/* Kartarkivet på tjenesten: de nyeste kartene, klare til et nytt løp. */}
        {visKartarkiv && (
          <section className="start-seksjon" aria-labelledby="arkiv-tittel">
            <div className="start-seksjon-hode">
              <h2 id="arkiv-tittel" className="start-seksjon-tittel">
                Kartarkivet
              </h2>
              <div className="start-seksjon-knapper">
                {vistArkiv.length > nyesteArkivkart.length && (
                  <button
                    type="button"
                    className="lenkeknapp"
                    onClick={() => setVisArkivvelger(true)}
                  >
                    Alle {vistArkiv.length} kart …
                  </button>
                )}
                {onKartarkiv && (
                  <button type="button" className="lenkeknapp" onClick={onKartarkiv}>
                    Legg til og endre …
                  </button>
                )}
              </div>
            </div>
            <p className="start-seksjon-hjelp">
              {kartarkiv.length > 0
                ? 'Bakgrunnskart som ligger klare på tjenesten. Trykk på et kart for å starte et nytt løp med det.'
                : 'Kartarkivet er tomt. Legg ut bakgrunnskartene klubben bruker, så kan de velges når et nytt løp lages.'}
            </p>
            {kartarkiv.length > 0 ? (
              <div className="lopsgrid">
                {nyesteArkivkart.map((k) => {
                  const henterDette = arkivkart?.id === k.id && arkivkart.henter
                  return (
                    <div key={k.id} className="lopskort arkivkort">
                      <button
                        type="button"
                        className="lopskort-apne"
                        disabled={arkivkart?.henter}
                        title={`Nytt løp med «${k.navn}»`}
                        onClick={() => nyttMedArkivkart(k.id)}
                      >
                        <span
                          className="lopskort-dato arkivkort-ikon"
                          style={{ color: slagfarge(kartslag(k)) }}
                          aria-hidden="true"
                        >
                          <MapIcon />
                        </span>
                        <span className="lopskort-info">
                          <strong className="lopskort-tittel">{k.navn}</strong>
                          {annenKlubb(k) && (
                            <span className="lopskort-meta kartarkiv-eier">{annenKlubb(k)}</span>
                          )}
                          <span className="lopskort-meta">
                            <span>{henterDette ? 'Henter kartet …' : arkivkortMeta(k)}</span>
                          </span>
                        </span>
                        <Plus className="lopskort-pil" aria-hidden="true" />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              onKartarkiv && (
                <div>
                  <button type="button" onClick={onKartarkiv}>
                    <Library aria-hidden="true" /> Åpne kartarkivet
                  </button>
                </div>
              )
            )}
          </section>
        )}

        {/* Kompakt hjelpelinje for tilbakevendende brukere */}
        {!førstegang && onHjelp && (
          <section className="start-hjelpelinje">
            <span>Lurer du på hvordan noe virker?</span>
            <div className="start-hjelpelinje-knapper">
              <button
                type="button"
                className="lenkeknapp"
                onClick={() => onHjelp('nytt-arrangement')}
              >
                Slik kommer du i gang
              </button>
              <button
                type="button"
                className="lenkeknapp"
                onClick={() => onHjelp()}
              >
                Alle veiledninger
              </button>
            </div>
          </section>
        )}

        {/* Diskret bunnlinje med byggnummer og oppdateringssjekk */}
        <footer className="byggrad start-bunn">
          {onInnlogging && (
            <button type="button" onClick={onInnlogging}>
              Innlogging
            </button>
          )}
          {onKlubbprofil && (
            <button type="button" onClick={onKlubbprofil}>
              Klubbprofil
            </button>
          )}
          {personvernUrl && (
            <a href={personvernUrl} target="_blank" rel="noreferrer">
              Personvern
            </a>
          )}
          {/* AGPL-3.0-or-later: alle som bruker tjenesten, skal få tilbud om
              kildekoden (server/src/kildekode.ts). */}
          {kildekodeUrl && (
            <a href={kildekodeUrl} target="_blank" rel="noreferrer">
              Kildekode og lisens
            </a>
          )}
          <span>Bygg {__BUILD_ID__}</span>
          <button type="button" onClick={sjekkOppdatering}>
            {sjekkTekst}
          </button>
        </footer>
      </div>

      {/* Dialog: modulene til det nye */}
      {åpenDialog === 'moduler' && (
        <Dialog
          labelledBy="modul-tittel"
          className="start-dialog modul-dialog"
          onClose={lukkDialog}
        >
          <ArkHank onClose={lukkDialog} />
              <div className="start-dialog-topp">
                <h2 id="modul-tittel">Hva trenger du?</h2>
                <button
                  type="button"
                  className="ikonknapp"
                  aria-label="Lukk"
                  onClick={lukkDialog}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <p className="hjelp" style={{ marginTop: 0 }}>
                Det de fleste løp trenger, er valgt. Trykk på det du ikke
                trenger, så tas det bort — og + legger til. Modulene kan endres
                senere, under Oppsett i løpet.
              </p>
              {arkivkart && (
                <p className="modul-arkivkart" role="status">
                  <MapIcon aria-hidden="true" />
                  <span>
                    {arkivkart.henter ? 'Henter' : 'Med kartet'} «
                    {kartarkiv.find((k) => k.id === arkivkart.id)?.navn ?? 'kartet'}» fra
                    kartarkivet{arkivkart.henter ? ' …' : ''}
                  </span>
                </p>
              )}
              <Modulvalg valgt={moduler} onEndre={setModuler} />
              <div className="modul-fortsett">
                <button
                  type="button"
                  className="primar"
                  disabled={moduler.length === 0}
                  onClick={fortsettMedModuler}
                >
                  {erBareKart(moduler) && moduler.length > 0 ? 'Fortsett med kartet' : 'Fortsett'}
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
        </Dialog>
      )}

      {/* Dialog: Nytt løp */}
      {åpenDialog === 'nytt' && (
        <Dialog
          id="nytt-lop"
          labelledBy="nytt-lop-tittel"
          className="start-dialog"
          onClose={busy ? undefined : lukkDialog}
          lukkPåEscape={false}
        >
          <ArkHank onClose={busy ? () => {} : lukkDialog} />
              <div className="start-dialog-topp">
                <h2 id="nytt-lop-tittel">
                  {venter
                    ? `Last opp kartet til «${venter.title}»`
                    : bareKart
                      ? 'Bare kartet'
                      : 'Nytt løp'}
                </h2>
                <button
                  type="button"
                  className="ikonknapp"
                  aria-label="Lukk"
                  disabled={busy}
                  onClick={lukkDialog}
                >
                  <X aria-hidden="true" />
                </button>
              </div>

              {bareKart && !venter ? (
                <p className="hjelp" style={{ marginTop: 0 }}>
                  For å rette kartet, georeferere det eller sammenligne det med en
                  annen versjon — uten løp, løyper eller dato. Det åpnes i Kart, kan
                  skrives ut uten løyper, og blir et løp om du gir det en dato senere
                  (under Oppsett).{' '}
                  <button
                    type="button"
                    className="lenkeknapp"
                    onClick={() => setÅpenDialog('moduler')}
                  >
                    Velg andre moduler
                  </button>
                </p>
              ) : venter ? (
                <p className="varsel">
                  Arrangementet er opprettet {opprettetI}, men har ikke noe kart
                  ennå. Velg det her, så deles det med klubben med en gang.{' '}
                  <button
                    type="button"
                    className="liten"
                    onClick={() => {
                      setÅpenDialog(null)
                      onGlemVenter?.()
                    }}
                  >
                    Avbryt
                  </button>
                </p>
              ) : forUtsetting ? (
                <p className="hjelp" style={{ marginTop: 0 }}>
                  Ta med bakgrunnskartet og løypefila fra Purple Pen eller OCAD,
                  så står postene klare under Poster. Del løpet med klubben, så
                  følger alle med på hvilke poster som er sjekket, satt ut og
                  kontrollert — på mobilen eller Garmin-klokka.
                </p>
              ) : (
                <p className="hjelp" style={{ marginTop: 0 }}>
                  Alt du trenger for å begynne, er bakgrunnskartet. Løypene
                  legger du etterpå, under Løyper.
                </p>
              )}
              {venter?.postregister && <Postkoder register={venter.postregister} />}

              <h3 className="trinn">1. Bakgrunnskartet</h3>
              <label
                className={`filfelt ${map ? 'valgt' : ''} ${kartslipp.over ? 'over' : ''}`}
                {...kartslipp.props}
              >
                {/*
                  Uten accept-filter med vilje: iOS kjenner ikke .ppen og .ocd som
                  filtyper, og gråer dem ut i filvelgeren hvis vi filtrerer. Vi tar
                  imot alt og sjekker selv hva det er.
                */}
                <input
                  type="file"
                  multiple
                  onChange={(e) => {
                    for (const f of Array.from(e.target.files ?? [])) void readMapFile(f)
                    // Så den samme fila kan velges igjen etter at den er tatt bort.
                    e.target.value = ''
                  }}
                />
                {map ? (
                  <>
                    <button
                      type="button"
                      className="ikonknapp filfelt-fjern"
                      aria-label="Ta bort kartet"
                      title="Ta bort kartet"
                      disabled={busy || arkivkart?.henter}
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        fjernKartet()
                      }}
                    >
                      <X aria-hidden="true" />
                    </button>
                    <strong>{map.name}</strong>
                    <br />
                    {(map.buffer.byteLength / 1e6).toFixed(1)} MB
                    {map.bilde &&
                      ` · bilde, ${map.bilde.bredde} × ${map.bilde.høyde} piksler`}
                    {map.fra ? (
                      <>
                        <br />
                        utsnitt fra {map.fra}, plassert i terrenget
                      </>
                    ) : world && (
                      <>
                        <br />
                        med {[world.navn, prj?.navn].filter(Boolean).join(' og ')}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    Trykk eller slipp kartet her
                    <br />
                    <small>
                      {expectedMap
                        ? `Løypefila bruker «${expectedMap}»`
                        : 'Helst OCAD (.ocd) eller OpenOrienteering Mapper (.omap/.xmap). Et bilde (.png, .jpg) går også.'}
                    </small>
                  </>
                )}
              </label>
              {kartarkiv.length > 0 && onHentFraKartarkiv && !fastDpi && (
                <div className="felt" data-omvisning="kartarkiv">
                  <button
                    type="button"
                    disabled={arkivkart?.henter}
                    onClick={() => setVisArkivvelger(true)}
                  >
                    {arkivkart?.henter
                      ? 'Henter kartet …'
                      : fraArkiv
                        ? 'Velg et annet kart fra kartarkivet …'
                        : `Velg fra kartarkivet (${kartarkiv.length} kart) …`}
                  </button>
                  {fraArkiv && (
                    <p className="hjelp">Fra kartarkivet: «{fraArkiv.navn}»</p>
                  )}
                </div>
              )}
              {!course && (
                <p className="hjelp">
                  Har du ikke noe orienteringskart?{' '}
                  <button
                    type="button"
                    className="lenkeknapp"
                    data-omvisning="bakgrunnsutsnitt"
                    onClick={() => setVelgerUtsnitt(true)}
                  >
                    Bruk MapAnt, Kartverket, flyfoto eller OpenStreetMap
                  </button>
                </p>
              )}

              {/* Et bilde vet hverken hvor det ligger eller hvor stor en millimeter
                  er. Målestokken spørres det om her; plassen i terrenget pekes ut i
                  neste steg. */}
              {map?.bilde && fastDpi && !world && (
                <p className="hjelp">
                  Kartet er et bilde, så appen vet ikke hvor det ligger. I neste
                  steg peker du ut minst tre steder i kartet og i et flyfoto.
                  Målestokken ({målestokkTekst(målestokkTall)}) og oppløsningen (
                  {Math.round(fastDpi)} dpi) tas fra løypefila.
                </p>
              )}
              {map?.bilde && !fastDpi && (
                <div className="felt">
                  <label htmlFor="kartmalestokk">Kartets målestokk, 1 :</label>
                  <input
                    id="kartmalestokk"
                    type="number"
                    inputMode="numeric"
                    list="vanlige-malestokker"
                    placeholder="10000"
                    value={målestokk}
                    onChange={(e) => setMålestokk(e.target.value)}
                  />
                  <datalist id="vanlige-malestokker">
                    {VANLIGE_MALESTOKKER.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                  {!world && (
                    <p className="hjelp">
                      Kartet er et bilde, så appen vet ikke hvor det ligger. I neste
                      steg peker du ut minst tre steder i kartet og i et flyfoto —
                      eller slipp world-fila (.pgw/.jgw) og .prj-fila sammen med
                      bildet, så slipper du det. Med en OCAD-fil blir utskriften
                      skarpere.
                    </p>
                  )}
                </div>
              )}
              {world && (
                <div className="felt">
                  {prj?.epsg ? (
                    <p className="hjelp">
                      «{world.navn}» og «{prj.navn}» sier hvor kartet ligger
                      ({utmNavn(prj.epsg)}), så du slipper å peke det ut.
                    </p>
                  ) : (
                    <>
                      <label htmlFor="kartkoordinatsystem">Koordinatsystemet i world-fila</label>
                      <select
                        id="kartkoordinatsystem"
                        value={epsg}
                        onChange={(e) => setValgtEpsg(Number(e.target.value))}
                      >
                        {UTM_VALG.map((v) => (
                          <option key={v.epsg} value={v.epsg}>
                            {v.navn}
                          </option>
                        ))}
                      </select>
                      <p className="hjelp">
                        «{world.navn}» sier hvor kartet ligger, så du slipper å peke
                        det ut.{' '}
                        {prj
                          ? `Men koordinatsystemet i «${prj.navn}» kan ikke appen regne i.`
                          : 'Men uten .prj-fila står det ikke hvilket koordinatsystem den er i.'}{' '}
                        Velg det kartet er tegnet i. Havner midten av kartet langt unna
                        der det skal, er det feil sone.
                      </p>
                    </>
                  )}
                  {fastDpi && (
                    <p className="hjelp">
                      Målestokken ({målestokkTekst(målestokkTall)}) og oppløsningen (
                      {Math.round(fastDpi)} dpi) tas fra løypefila.
                    </p>
                  )}
                  {fraWorldfil && 'feil' in fraWorldfil && (
                    <p className="feil">{fraWorldfil.feil}</p>
                  )}
                  {fraWorldfil && 'midt' in fraWorldfil && fraWorldfil.midt && (
                    <p className="hjelp">
                      Midt i kartet: {gradtekst(fraWorldfil.midt.lat, 'N', 'S')},{' '}
                      {gradtekst(fraWorldfil.midt.lon, 'Ø', 'V')}. Plasseringen kan
                      justeres senere med kalibrering under Kart.
                    </p>
                  )}
                </div>
              )}
              {georeffiler.world && map && !world && (
                <p className="hjelp">
                  {map.bilde
                    ? `«${georeffiler.world.navn}» har et annet navn enn bildet, så den brukes ikke. Gi dem samme navn, eller slipp world-fila som hører til «${map.name}».`
                    : `«${georeffiler.world.navn}» brukes bare med et kartbilde (.png, .jpg).`}
                </p>
              )}
              {georeffiler.world && !map && (
                <p className="hjelp">
                  «{georeffiler.world.navn}» er lest. Velg kartbildet den hører til.
                </p>
              )}

              {/* Navn og dato er det filnavnene bygges av når en versjon lastes ned
                  igjen, så de kreves her framfor å gjettes senere. */}
              <h3 className="trinn">{bareKart ? '2. Navn' : '2. Navn og dato'}</h3>
              <div className="felt">
                <label htmlFor="lopsnavn">{bareKart ? 'Navn på kartet' : 'Navn på løpet'}</label>
                <input
                  id="lopsnavn"
                  type="text"
                  autoComplete="off"
                  placeholder={bareKart ? 'Kolsås 2026' : 'Sommercup 4'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              {!bareKart && (
              <>
              <div className="felt">
                <label htmlFor="lopsdato">Dato for løpet</label>
                <input
                  id="lopsdato"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>

              {/* Løypefila er for den som alt har lagt løypene i et annet program.
                  De fleste legger dem her, og skal ikke måtte forbi feltet. */}
              <details
                className="løypefilvalg"
                open={visLøypefil}
                onToggle={(e) => setVisLøypefil(e.currentTarget.open)}
              >
                <summary>
                  {forUtsetting
                    ? 'Løypefila fra Purple Pen eller OCAD'
                    : 'Har du alt lagt løypene i Purple Pen eller OCAD?'}
                </summary>
                <p className="hjelp">
                  Da kan du ta med løypefila, så står postene og løypene klare når
                  arrangementet åpnes. Uten løypefil lager du løypene i appen.
                </p>
                <label
                  className={`filfelt ${course ? 'valgt' : ''} ${løypeslipp.over ? 'over' : ''}`}
                  {...løypeslipp.props}
                >
                  <input
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void pickCourseFile(f)
                    }}
                  />
                  {course ? (
                    <>
                      <strong>{course.event.title}</strong>
                      <br />
                      {course.event.controls.length} poster ·{' '}
                      {course.event.courses.length} løyper
                    </>
                  ) : (
                    <>Trykk eller slipp løypefila her (.ppen eller .ocd)</>
                  )}
                </label>
                {course && (
                  <button
                    type="button"
                    className="liten"
                    onClick={() => {
                      setCourse(null)
                      setValgtKartfil(null)
                    }}
                  >
                    Lag løypene i appen i stedet
                  </button>
                )}

                {/* Løypefila kan vise til flere bakgrunnskart — OCAD tillater det, og
                    løypeleggere bruker det til sprintkartet ved siden av skogskartet
                    eller til et påtrykksark. Fila sier ikke hvilket løypene «egentlig»
                    hører til, så det må brukeren få si. */}
                {kartfiler.length > 1 && (
                  <div className="felt">
                    <span className="feltetikett" id="kartfilvalg">
                      Løypefila viser til {kartfiler.length} bakgrunnskart.
                      Hvilket laster du opp?
                    </span>
                    <div
                      className="kartfilvalg"
                      role="group"
                      aria-labelledby="kartfilvalg"
                    >
                      {kartfiler.map((navn) => (
                        <button
                          key={navn}
                          type="button"
                          aria-pressed={navn === expectedMap}
                          onClick={() => setValgtKartfil(navn)}
                        >
                          {navn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {venter?.plan && venter.plan.courses.length > 0 && (
                  <Utkast venter={venter} plan={venter.plan} />
                )}
              </details>
              </>
              )}

              {klart && !bareKart && (
                <p className="hjelp">
                  Filene lastes ned som{' '}
                  <code>
                    {eventDate} {fileNameSafe(title)} løyper v01
                    {course ? extensionOf(course.name) : '.ppen'}
                  </code>
                  .
                </p>
              )}

              {/* Fila holdt opp mot klasseplanen, før den lastes opp og deles. */}
              {course && venter?.plan && (
                <Planvarsel plan={venter.plan} løyper={course.event.courses} />
              )}

              {mapMismatch && <p className="feil">{mapMismatch}</p>}
              {error && <p className="feil">{error}</p>}

              {bareKart ? (
                <div className="veiviser-import-knapper">
                  <button
                    type="button"
                    className="primar"
                    style={{ width: '100%' }}
                    disabled={!klart || busy}
                    onClick={() => void submit(undefined, false)}
                  >
                    {busy
                      ? 'Leser kartet …'
                      : map?.bilde && !world
                        ? 'Georeferer og åpne kartet'
                        : 'Åpne kartet'}
                  </button>
                </div>
              ) : (
              <>
              <div className="veiviser-import-knapper">
                <button
                  type="button"
                  className="primar"
                  style={{ width: '100%' }}
                  disabled={!klart || busy}
                  onClick={() => void submit(undefined, true)}
                >
                  {busy
                    ? 'Leser kartet …'
                    : map?.bilde && !world
                      ? 'Georeferer og fortsett oppsett'
                      : venter
                        ? 'Last opp og sett opp kartet'
                        : 'Start oppsettveiviser'}
                </button>
                <button
                  type="button"
                  style={{ width: '100%' }}
                  disabled={!klart || busy}
                  onClick={() => void submit(undefined, false)}
                >
                  {venter ? 'Last opp og del med klubben' : 'Åpne arrangementet'}
                </button>
              </div>
              <p className="hjelp">
                Veiviseren hjelper deg steg for steg med georeferering,
                kartutsnitt, kartopplysninger, løyper og synkronisering.
              </p>
              </>
              )}
        </Dialog>
      )}

      {/* Dialog: Bli med på et delt arrangement */}
      {åpenDialog === 'blimed' && (
        <Dialog
          id="bli-med"
          labelledBy="bli-med-tittel"
          className="start-dialog"
          onClose={henter ? undefined : lukkDialog}
          lukkPåEscape={false}
        >
          <ArkHank onClose={henter ? () => {} : lukkDialog} />
              <div className="start-dialog-topp">
                <h2 id="bli-med-tittel">Bli med på et delt arrangement</h2>
                <button
                  type="button"
                  className="ikonknapp"
                  aria-label="Lukk"
                  disabled={Boolean(henter)}
                  onClick={lukkDialog}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <p className="hjelp" style={{ marginTop: 0 }}>
                Har du fått en delingsnøkkel eller en lenke, henter appen kartet
                og løypene selv. Du trenger ingen filer.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!henter && nøkkelInn.trim().length >= 8) void blimed()
                }}
              >
                <div className="felt">
                  <label htmlFor="delingsnokkel">
                    Delingsnøkkel eller lenke
                  </label>
                  <input
                    ref={nøkkelRef}
                    id="delingsnokkel"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    placeholder="K7QM2-ZBXR9-TFNP3-AWC4D"
                    value={nøkkelInn}
                    onChange={(e) => setNøkkelInn(e.target.value)}
                  />
                </div>

                {henter && (
                  <p className="hjelp">
                    {henter.steg}
                    {henter.andel !== null &&
                      ` ${Math.round(henter.andel * 100)} %`}
                  </p>
                )}
                {delingsfeil && <p className="feil">{delingsfeil}</p>}

                <button
                  type="submit"
                  className="primar"
                  style={{ width: '100%' }}
                  disabled={Boolean(henter) || nøkkelInn.trim().length < 8}
                >
                  {henter ? 'Henter …' : 'Bli med'}
                </button>
              </form>
        </Dialog>
      )}

      {/* I en portal som «Nytt»-dialogen den åpnes fra, og montert etter den,
          så den legger seg over. */}
      {visArkivvelger && (
        <Portal>
          <Suspense fallback={null}>
            <KartarkivVelger
              kart={kartarkiv}
              valgt={fraArkiv?.id ?? null}
              onBruk={(id) => {
                // Fra skjemaet byttes bakgrunnskartet; fra startsida begynner noe nytt.
                if (åpenDialog === 'nytt') {
                  setVisArkivvelger(false)
                  void velgFraKartarkiv(id)
                } else {
                  nyttMedArkivkart(id)
                }
              }}
              onClose={() => setVisArkivvelger(false)}
            />
          </Suspense>
        </Portal>
      )}

      {/* I en portal som «Nytt»-dialogen den åpnes fra, og montert etter den,
          så den legger seg over. */}
      {velgerUtsnitt && (
        <Portal>
        <Suspense fallback={null}>
          <BakgrunnsutsnittDialog
            navn={fileNameSafe(title.trim()) || 'Kart'}
            sisteVisning={sisteVisning}
            egenPosisjon={egenPosisjon}
            onFerdig={(b) => {
              setVelgerUtsnitt(false)
              setError(null)
              const stamme = b.navn.replace(/\.[^.]*$/, '')
              setMap({
                name: b.navn,
                buffer: b.buffer,
                bilde: { bredde: b.bredde, høyde: b.høyde },
                fra: b.kilde,
              })
              setGeoreffiler({
                world: { navn: `${stamme}.pgw`, tall: b.world },
                prj: { navn: `${stamme}.prj`, epsg: b.epsg },
              })
              setValgtEpsg(null)
              setMålestokk((m) => m || '10000')
            }}
            onClose={() => setVelgerUtsnitt(false)}
          />
        </Suspense>
        </Portal>
      )}

      {georefererer && map?.bilde && (
        <Portal>
          <Suspense fallback={null}>
            <GeorefDialog
              navn={map.name}
              buffer={map.buffer}
              størrelse={map.bilde}
              målestokk={målestokkTall}
              dpi={fastDpi}
              sisteVisning={sisteVisning}
              egenPosisjon={egenPosisjon}
              onFerdig={(plassering) => {
                setGeorefererer(false)
                void submit(plassering, veiviserEtterGeoref)
              }}
              onClose={() => setGeorefererer(false)}
            />
          </Suspense>
        </Portal>
      )}
    </div>
  )
}

/**
 * Koordinatsystemene en world-fil uten .prj kan være i. Norske o-kart er
 * tegnet i EUREF89 (ETRS89) UTM, som regel sone 32 eller 33.
 */
const UTM_VALG = [
  { epsg: 25832, navn: 'EUREF89 UTM sone 32 (vest for 12° Ø, det meste av Sør-Norge)' },
  { epsg: 25833, navn: 'EUREF89 UTM sone 33 (12–18° Ø, og landsdekkende kart)' },
  { epsg: 25835, navn: 'EUREF89 UTM sone 35 (øst for 24° Ø, Øst-Finnmark)' },
] as const

/** Bredde- eller lengdegrad til å lese, som «59,912° N». */
/** Hvor mange av de nyeste kartene i kartarkivet startsida viser. */
const ANTALL_ARKIVKORT = 6

/** Linja under navnet på et kart fra kartarkivet: år, ekvidistanse og karteier, ellers fila. */
function arkivkortMeta(k: Arkivkart): string {
  const i = k.kartinfo
  const år = i?.revidert?.trim() || i?.utgitt?.trim()
  const ekv = ekvidistanseTekst(i?.ekvidistanse)
  // Eieren av andre klubbers kart står for seg under navnet (`annenKlubb`).
  const eier = k.annenEier ? null : i?.karteier?.trim()
  const deler = [normnavn(k), år, ekv, eier].filter(Boolean)
  return deler.length > 0 ? deler.join(' · ') : k.filnavn
}

function gradtekst(v: number, pos: string, neg: string): string {
  return `${Math.abs(v).toFixed(3).replace('.', ',')}° ${v < 0 ? neg : pos}`
}

/**
 * Bakgrunnskartene løypefila viser til.
 *
 * Faller tilbake på `mapFile` alene, for arrangementer som ble lest inn før
 * appen tok vare på hele lista.
 */
function kartfileneI(event: EventData | undefined): string[] {
  if (!event) return []
  if (event.mapFiles?.length) return event.mapFiles
  return event.mapFile ? [event.mapFile] : []
}

/** «a», «b» og «c» — filnavn i en setning. */
function listeOpp(navn: string[]): string {
  const sitert = navn.map((n) => `«${n}»`)
  if (sitert.length < 2) return sitert.join('')
  return `${sitert.slice(0, -1).join(', ')} og ${sitert[sitert.length - 1]}`
}

/** Sammenlikner filnavn uten å bry seg om mappe og store/små bokstaver. */
function sameFile(a: string, b: string): boolean {
  const base = (s: string) => s.split(/[\\/]/).pop()?.toLowerCase() ?? s
  return base(a) === base(b)
}
