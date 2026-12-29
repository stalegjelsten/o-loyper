import {
ArrowLeftRight,
Blocks,
BookOpen,
CalendarDays,
ChevronDown,
ChevronLeft,
ChevronsLeft,
ChevronUp,
CircleHelp,
ClipboardCheck,
CloudAlert,
CloudCheck,
CloudUpload,
Crop,
Crosshair,
Download,
Ellipsis,
Eye,
FileDiff,
FileStack,
Footprints,
GitCompare,
GitMerge,
History,
Info,
Layers,
LayoutTemplate,
Link2,
List as ListIcon,
ListChecks,
ListOrdered,
Locate,
LocateOff,
LocateFixed,
Map as MapIcon,
MapPinned,
MessageSquarePlus,
MessageSquareText,
MoveUpRight,
Nfc,
PanelRightClose,
PanelRightOpen,
PencilRuler,
Printer,
RefreshCw,
Route,
Ruler,
Settings2,
Share2,
SlidersHorizontal,
TableProperties,
Timer,
UserRound,
UsersRound,
WandSparkles,
Watch,
Waypoints,
X,
type LucideIcon,
  Zap,
} from 'lucide-react'
import { delvisning } from './lib/loypedeler'
import { klypearbeid, klypevisning, parIRekken } from './lib/klypeo'
import { lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState,type ReactNode } from 'react'
import { AnnotationList } from './components/AnnotationList'
import { AnnotationSheet,nyttSvar } from './components/AnnotationSheet'
import { clipFor,helKartstørrelseM,kartdiagonalM,Kartfeillinje,kartMelding,lasterVisning,lesKart,lesKartbuffer,lesKartfil,MINSTE_KROPP_MM,sammeBoks,sjekkKart,vertsnavn,type Kartfeil } from './components/AppHjelpere'
import { Avspilling } from './components/Avspilling'
import { ControlList } from './components/ControlList'
import { ControlSheet } from './components/ControlSheet'
import { ForlatDialog } from './components/ForlatDialog'
import { HjelpDialog,Omvisning } from './components/Hjelp'
import { IkonPostbeskrivelse } from './components/ikoner'
import { ImportView } from './components/ImportView'
import type { Eksportside,Liveloxeksportvalg,Løypebildeeksportvalg } from './components/Eksportpanel'
import type { InnstillingerFane } from './components/InnstillingerDialog'
import type { JusterPost } from './components/JusteringDialog'
import type { KartpaatrykkKilde } from './components/Kartpaatrykkvalg'
import type { Rapportlager } from './components/KartrapportDialog'
import type { Sammenligningskilde } from './components/Kartsammenligning'
import { DeltKart,DeltMapView } from './components/DeltKart'
import type { Kartspor } from './components/MapView'
import { MapView,type DragHandle,type Kartfokus } from './components/MapView'
import { NameDialog } from './components/NameDialog'
import { OcadVarselDialog } from './components/OcadVarselDialog'
import type { VeiviserSteg } from './components/OppsettVeiviser'
import { TilstedeKnapp,useTilstede,type Tilstandsleser } from './components/Tilstede'
import { Verktoyliste,somFliser,type Verktoy } from './components/VerktoyMeny'
import { Kartpille,Kartvenstre,Kortfliser,Kortvisninger,Områdekort,Fanelinje } from './components/Omradekort'
import { aktivtKrav,KRAV_VED_DELING } from './lib/annen'
import { appnavn } from './lib/appnavn'
import { settArrangørsystem } from './lib/arrangorsystem'
import {
type Avspillingsvalg,
type Klasseutvalg,
} from './lib/avspilling'
import { framhevetGafling, gafletVisning, utenforDraget } from './lib/gafletvisning'
import {
bakgrunnskart,
lesVisning,
STANDARD_BAKGRUNNSKART,
type BakgrunnskartId,
type Kartvisning,
} from './lib/bakgrunnskart'
import { bareValgte,feltendringer,medFeltendringer } from './lib/commit'
import { erFlyttet,kortKode } from './lib/control'
import { beskrivPost } from './lib/merking'
import { isOcad } from './lib/courseFile'
import type { StoredEvent } from './lib/db'
import * as db from './lib/db'
import { nøkkelFraLenke } from './lib/deling'
import {
delArrangement,
hentAvspilling,
hentDeltArrangement,
hentFilTilRevisjon,
taImotNavn,
TomtDeltArrangement,
type DelingsFramdrift,
type MeldFramdrift,
type VentendeArrangement,
} from './lib/deltarrangement'
import { lastNedFil } from './lib/eksport'
import { sammeFargejustering,type Fargejustering,type Fargeoppsett } from './lib/fargejustering'
import { filtype,useVinduslipp,type Slipp } from './lib/filslipp'
import { kmzFilnavn } from './lib/garminkart'
import {
gjeldendeGeoref,
haversineM,
justeringsavvik,
mmToWgs84,
synthToMm,
utenJustering,
wgs84ToMm
} from './lib/geo'
import { georeferertBilde,lastNedFiler } from './lib/georefbilde'
import { MODUSFORKLARING,MODUSNAVN } from './lib/gjestelenke'
import { erFersk } from './lib/gpsalder'
import { trengerGps } from './lib/gpsbehov'
import type { Hjelpeområde,Veiledning } from './lib/hjelp'
import type { Kartarkivliste } from './lib/kartarkiv'
import type { Bibliotektrening } from './lib/bibliotek'
import { kilderForFletting } from './lib/kartfletting'
import type { Kartinfo } from './lib/kartinfo'
import { sammeKartkropp } from './lib/kartkropp'
import { filnorm,forLøype,målestokkTekst,normForMålestokk,type Paatrykk,type PaatrykkLøype } from './lib/kartnorm'
import { antallEndringer,type Kartendringer,type Kartutkast } from './lib/kartobjekt'
import { flyttKartutkast,flyttetTekst,lagreFlyttet,type FlyttetKartutkast } from './lib/kartutkastlager'
import { nyFlyttearbeider,type Flyttearbeider } from './lib/utkastflyttingArbeider'
import { Kartutkastkobling } from './lib/kartutkastkobling'
import { useKartutkastSynk } from './lib/useKartutkastSynk'
import { tegnerfarge } from './lib/tegnerfarger'
import type { AndresPost } from './components/kartlagHender'
import { medKartetSomUtsnitt } from './lib/kartprosjekt'
import { kartId,originaler,type Kartrapport } from './lib/kartrapport'
import { byggLøpsløype } from './lib/klokkelop'
import { harFlereStarter } from './lib/flereStarter'
import { alleVarianter, harGafling, variantLøype } from './lib/gafling'
import { gaflingerILista, gaflingskoder, jevneGaflinger, standardGaflinger } from './lib/klokkelopgafling'
import { medLøpere, medNyeLøypeIder, type Listeløper } from './lib/loperliste'
import { skrevneVarianter } from './lib/variantvalg'
import {
finnKlokkemerke,
merkeFraLenke,
merkeKategori,
ventendeKlokkemerker,
type Merkelenke,
} from './lib/klokkemerke'
import { settKlubbensFarger } from './lib/klubbensFarger'
import { settKlubbensLogoer } from './lib/klubbensLogoer'
import { settKlubbprofil,useKlubbprofil } from './lib/klubbprofil'
import type { Klubbutskrift } from './lib/klubbprofilformat'
import { visesUtenLøype } from './lib/kutting'
import type { Loaded } from './lib/lastet'
import {
boks,
justerKropp,
KROPPHÅNDTAK,
kropphåndtakPunkt,
type Boks,
type Kropphåndtak,
datoTekst,
} from './lib/layoutverktoy'
import { strekkPåKartet } from './lib/strekkpaakartet'
import { delISegmenter,erFilspor,erMittSpor,FILSPOR,sporvalg } from './lib/loggspor'
import { erLøpsspor,flett,flettPuls,LØPSSPOR,type Løpssporinfo } from './lib/lopsspor'
import { løpstypeFor,trinnFor,trinnVedPostmarkering,type Løpstype } from './lib/lopstype'
import { harKodePåPosten,postmarkeringsnavn,registerFor,type Postmarkering } from './lib/postmarkering'
import { serienavn, vaskSerie } from './lib/serie'
import {
erEndret,
medArrangementsnavn,
medLengder,
nyLøypeFraPlan,
oppsummer,
startUtkast,
type Løypeutkast,
} from './lib/loypelegging'
import { iLøypeorden } from './lib/loypeorden'
import { formaterMeter,harMålestokk,måling } from './lib/maling'
import { useMinTilgang } from './lib/minTilgang'
import { moduleneTil,ordnet,sammeModuler,type Modul } from './lib/moduler'
import { medNyVersjon } from './lib/nyversjon'
import { kartIMinnet,useMørkekart } from './lib/morkekartHenter'
import { georefFromMap } from './lib/ocadGeoref'
import * as konvertering from './lib/ocadKonvertering'
import { loadOcadMap,type OcadMapResult } from './lib/ocadMap'
import { brukRaskTegner,settRaskTegner } from './lib/karttegner'
import { GAMMEL_OMAP_FEIL,omapFormat } from './lib/omapLes'
import { loadOmapMap } from './lib/omapMap'
import {
medAvkryssing,
medAvkryssinger,
nesteN,
type Oppgave,
} from './lib/oppgaver'
import { filkart,husketeOriginaler } from './lib/originalfiler'
import { OVERLEGG_MAKS_SIDE } from './lib/overlegg'
import {
alderTekst,
andres,
dagensDato,
GAMMEL_MS,
nyEnhetId,
type Loggspor,
} from './lib/posisjon'
import { kildeformat } from './lib/postid'
import type { Postpunkt } from './lib/postnaerhet'
import { registersjekk } from './lib/postoversikt'
import { radiusKartMm } from './lib/postsymbol'
import { usedControls } from './lib/ppen'
import { engangsIdFraSti, engangsløypeUtløpt } from './lib/engangsloype'
import { hentEgetKart, lagEngangsarrangement, sendEngangsløypene } from './lib/engangsarrangement'
import { sporMedTid } from './lib/engangsspor'
import { stemplingsmerker } from './lib/stemplingsmerker'
import { postforslag } from './lib/postforslag'
import type { Kartstempling } from './components/kartlagSpor'
import { rasterformat } from './lib/rasterkart'
import {
extensionOf,
kobleOm,
revisionFileName,
type CourseRevision,
type MapRevision,
type Revision,
} from './lib/revisions'
import { rollenavn,type Rolle } from './lib/rolle'
import {
erLåst,
låsteVersjoner,
settKartfilhenter,
settKartfilrett,
useKartfilrett,
} from './lib/kartfilrett'
import {
fjernSpor,
hentFraKartarkiv,
hentKartarkiv,
hentRevisjonsfil,
hentKartrapporter,
hentKlubbfarger,
hentKlubblogoer,
hentKlubbprofil,
hentLøpsspor,
hentLøpssporpunkter,
hentLøpsvisning,
hentMineArrangementer,
  slettFraServeren,
hentBibliotek,
hentSpor,
hentStandardServer,
hentStatuser,
hentTjenesteoppsett,
hentEngangsbestilling,
ServerFeil,
IKKE_INNLOGGET,
hentØkt,
lagreKartrapport,
lastOppLøpsspor,
løpssporfilAdresse,
sammeOpprinnelse,
slettKartrapport,
slettLøpsspor,
vedleggsadresse,
type ServerConfig,
} from './lib/server'
import {
filerÅLasteNed,
lastNedVedLagring,
merkKartNedlastet,
settLastNedVedLagring,
sistNedlastetKart,
} from './lib/sikkerhetskopi'
import {
lesSisteVisning,
områdeVedÅpning,
utsnittFor,
type Kartutsnitt,
type SisteVisning,
} from './lib/sistevisning'
import { fordelOmråder } from './lib/mobilnavigasjon'
import { useHelskjerm,useKartUnderLinjene } from './lib/helskjerm'
import { useBredSkjerm,useMediaQuery,useVåkenSkjerm } from './lib/skjerm'
import { lesSporfil, type Pulspunkt, type Sporpunkt } from './lib/sporfil'
import { kanTerreng } from './lib/terreng'
import { aktiveSteg,erUtsatt,nesteSteg,tellStatuser } from './lib/status'
import { STRENG_STANDARD } from './lib/streng'
import { pendingCount,serverAdapter,type SyncState } from './lib/sync'
import { masseendring,statusendring,type Masseendring,type Postendring } from './lib/masseendring'
import { gjøremålPå,gjøremålstagger,harTagg,kjenteTagger,taggerPå } from './lib/tagger'
import { useTilbakevakt } from './lib/tilbakevakt'
import { erMin,medTildeling,kjenteNavn as samleNavn } from './lib/tildeling'
import { NIVÅNAVN,type Bruker,type MittArrangement } from './lib/tilgang'
import { iVeienTekst } from './lib/tilstede'
import { settTreningskart as settTreningskartFor,useTreningskart } from './lib/treningskart'
import { sammeDelte } from './lib/trykk/delteUtgaver'
import { klubbpaatrykk,medKlubbutskrift,medNormen,NORMPAATRYKK,valgtUtskrift } from './lib/trykk/klubbutskrift'
import type { Kartsymbol } from './lib/trykk/symboljustering'
import { delteUtgaver,INGEN_UTGAVER,type Utskriftsutgaver } from './lib/trykk/utgaver'
import { eksportark,eksportarkoppsett,lagreEksportutsnitt,lesEksportutsnitt,medUtgaveark,STANDARD_UTSNITT,type Eksportutsnitt } from './lib/trykk/eksportutsnitt'
import { lagreUtskriftsvalg,lesUtskriftsvalg } from './lib/trykk/utskriftsminne'
import type { Profilpaatrykk } from './lib/trykk/utskriftsprofil'
import { alleArk,type Utskriftsvalg } from './lib/trykk/utskriftsvalg'
import { useAvspilling } from './lib/useAvspilling'
import { useGps } from './lib/useGps'
import { useArkivkartSynk } from './lib/useArkivkartSynk'
import { useLøypebildeSynk } from './lib/useLoypebildeSynk'
import { useKlokkeSynk } from './lib/useKlokkeSynk'
import { usePosisjonsdeling } from './lib/usePosisjonsdeling'
import {
displayName,
isComplete,
personFraInnlogging,
sammePerson,
type Person,
} from './lib/user'
import { useSync } from './lib/useSync'
import { nyttVedlegg,nyVedleggId } from './lib/vedlegg'
import { bildeFilnavn,tilProjeksjon } from './lib/worldfil'
import type { Veivalgskart } from './components/veivalgHook'
import { kartmerke } from './lib/veivalg'
import { relieffEpsg, type Relieffstyrke } from './lib/trykk/relieff'

// Tunge sekundærvisninger og dialoger lastes først når de åpnes, så
// førstegangslasting og minnebruk ved oppstart holdes nede på mobil.
import { lazyNamed } from './components/lazyNamed'
import type { Kartbilde,Løypekilde } from './components/Loypesammenligning'
import {
erÅpen,
forPost,
geometriPunkter,
erNotat,
gjelderKartet,
live,
medByttetStatus,
medEndring,
medFlyttetPunkt,
openCount,
type Annotation,
type AnnotationGeometry,
type AnnotationType,
type GeometriDel,
type Point,
} from './lib/annotations'
import { lesJson,lesStreng,skrivJson,skrivStreng } from './lib/lagring'
import type {
CalibrationPoint,
Control,
ControlState,
ControlStatus,
DescriptionEntry,
EventData,
Georef,
Leg,
Rasterplassering,
} from './lib/types'

const hentLoypelegger = () => import('./components/Loypelegger')
const Loypelegger = lazyNamed(hentLoypelegger, 'Loypelegger')
const Kartredigerer = lazy(() => medNyVersjon(() => import('./components/Kartredigerer')))
const Utskriftsmodus = lazyNamed(() => import('./components/Utskriftsmodus'), 'Utskriftsmodus')
const PostoversiktDialog = lazyNamed(() => import('./components/PostoversiktDialog'), 'PostoversiktDialog')
const RapportDialog = lazyNamed(() => import('./components/RapportDialog'), 'RapportDialog')
const BeskrivelsesPdfDialog = lazyNamed(() => import('./components/LoypeleggerDialoger'), 'BeskrivelsesPdfDialog')
const Eksportpanel = lazyNamed(() => import('./components/Eksportpanel'), 'Eksportpanel')
const InnstillingerDialog = lazyNamed(() => import('./components/InnstillingerDialog'), 'InnstillingerDialog')
const BakgrunnskartDialog = lazyNamed(() => import('./components/BakgrunnskartDialog'), 'BakgrunnskartDialog')
const JusteringDialog = lazyNamed(() => import('./components/JusteringDialog'), 'JusteringDialog')
const OverleggDialog = lazyNamed(() => import('./components/OverleggDialog'), 'OverleggDialog')
const RevisionDialog = lazyNamed(() => import('./components/RevisionDialog'), 'RevisionDialog')
const InnloggingDialog = lazyNamed(() => import('./components/InnloggingDialog'), 'InnloggingDialog')
const KlubbprofilDialog = lazyNamed(() => import('./components/KlubbprofilDialog'), 'KlubbprofilDialog')
const KartarkivDialog = lazyNamed(() => import('./components/KartarkivDialog'), 'KartarkivDialog')
const TilgangDialog = lazyNamed(() => import('./components/TilgangDialog'), 'TilgangDialog')
const KlokkelopDialog = lazyNamed(
  () => import('./components/KlokkelopDialog'),
  'KlokkelopDialog',
)
const GjestelenkeDialog = lazyNamed(
  () => import('./components/GjestelenkeDialog'),
  'GjestelenkeDialog',
)
const ShareDialog = lazyNamed(() => import('./components/ShareDialog'), 'ShareDialog')
const LagringDialog = lazyNamed(() => import('./components/LagringDialog'), 'LagringDialog')
const ArrangementDialog = lazyNamed(() => import('./components/ArrangementDialog'), 'ArrangementDialog')
const PostmarkeringDialog = lazyNamed(() => import('./components/PostmarkeringDialog'), 'PostmarkeringDialog')
const ModulerDialog = lazyNamed(() => import('./components/ModulerDialog'), 'ModulerDialog')
const KlokkeDialog = lazyNamed(() => import('./components/KlokkeDialog'), 'KlokkeDialog')
const KartinfoDialog = lazyNamed(() => import('./components/KartinfoDialog'), 'KartinfoDialog')
const OppsettVeiviser = lazyNamed(() => import('./components/OppsettVeiviser'), 'OppsettVeiviser')
const KartendringerDialog = lazyNamed(() => import('./components/KartendringerDialog'), 'KartendringerDialog')
const KartrapportDialog = lazyNamed(() => import('./components/KartrapportDialog'), 'KartrapportDialog')
const KartflettingDialog = lazyNamed(() => import('./components/KartflettingDialog'), 'KartflettingDialog')
const Kartsammenligning = lazyNamed(() => import('./components/Kartsammenligning'), 'Kartsammenligning')
const Loypesammenligning = lazyNamed(() => import('./components/Loypesammenligning'), 'Loypesammenligning')
const SporDialog = lazyNamed(() => import('./components/SporDialog'), 'SporDialog')

/** Terreng som beholdes rundt løypene når kartet klippes. */

/**
 * Zoomen kartutsnittet i postoversikten stiller seg på.
 *
 * Nært nok til at man ser hvilken kolle posten står på, vidt nok til at det er
 * terreng rundt å kjenne seg igjen i — det er spørsmålet utsnittet finnes for.
 * Ett trinn er en dobling: på 17 fylte utsnittet et par hundre meter, som er
 * for tett til å se posten i forhold til dem rundt.
 */
const FORHÅNDSVISNING_ZOOM = 16

/**
 * Tomme kart til utsnittet, laget én gang.
 *
 * Løpenumre og strekk hører til én løype, og utsnittet viser alle postene.
 * Konstantene ligger utenfor komponenten så kartet ikke bygger om lagene sine
 * hver gang appen tegnes på nytt.
 */
/**
 * Meta-nøkkelen for der brukeren var sist, se lib/sistevisning.ts, eller
 * `null` når brukeren gikk ut til lista selv. Navnet er fra før gjenåpningen
 * fantes, da det bare var id-en som ble lagret.
 */
const SIST_ÅPNET = 'lastEvent'

const TOMME_NUMRE: Map<string, number> = new Map()
const TOMME_STREKK: Map<string, Leg> = new Map()

type View = 'kart' | 'liste'

/** Lista viser enten postene eller det som er skrevet i kartet. */
type Listefane = 'poster' | 'kommentarer' | 'verktøy'
/**
 * Arbeidsområdene i appen, se «Retning for brukergrensesnittet» i CLAUDE.md.
 * Funksjonene er sortert etter hva man holder på med, ikke etter hvilken
 * dialog de en gang havnet i.
 */
type Område = 'oppsett' | 'kart' | 'løyper' | 'layout' | 'felt' | 'spor' | 'eksport'

/** Løpskoden fra adressen `/lop/<kode>/kart`, når avspillingen er åpnet der. */
function løpKartFraSti(sti: string): string | null {
  const treff = /^\/lop\/(\d{6})\/kart\/?$/.exec(sti)
  return treff ? treff[1] : null
}

/**
 * Håndtaket som dras akkurat nå, med punktet det står på.
 *
 * `post` flytter den valgte posten; de tre andre er punktene i en kommentars
 * geometri, se lib/annotations.ts. Bare ett håndtak kan dras om gangen, så
 * navnet alene er nok til å vite hva som flyttes.
 */
type HåndtakId = 'post' | GeometriDel

/** Felter som skal endres på arrangementet, eller en funksjon av det lagrede. */
type ArrangementEndring =
  | Partial<StoredEvent>
  | ((lagret: StoredEvent) => Partial<StoredEvent>)

/** Lageret for markeringer fra klokka du alt har sett, se `ventendeKlokkemerker`. */
const SETTE_MERKER = 'klokkemerker-sett'

/** Om et tastetrykk hører til et felt det skrives i, der Backspace sletter tekst. */
function erSkrivbart(mål: EventTarget | null): boolean {
  if (!(mål instanceof HTMLElement)) return false
  if (mål.isContentEditable || mål.tagName === 'TEXTAREA') return true
  if (mål.tagName !== 'INPUT') return false
  const type = (mål as HTMLInputElement).type
  return !['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image'].includes(type)
}

/** Id-ene til postene i en løypeversjon på enheten, til statuslinja på startsida. */
async function hentPostIder(courseRevId: string): Promise<string[] | undefined> {
  return (await db.getCourseRevision(courseRevId))?.event.controls.map((c) => c.id)
}

/** Trykket som gjelder i Utskrift, til bildene ut av appen. */
function trykketIUtskrift(stored: StoredEvent, raster: boolean) {
  return {
    ...(stored.utskriftsutgaver?.trykk ? { trykk: stored.utskriftsutgaver.trykk } : {}),
    ...(stored.kartfarger ? { fargejustering: stored.kartfarger } : {}),
    raster,
  }
}

/** Hvor mange varianter de gaflede løypene har, og hvor mange som er valgt i Utskrift. Null uten gaflinger. */
function gaflingsantall(event: EventData, id: string): { alle: number; valgte: number } | null {
  const gaflede = event.courses.filter(harGafling)
  if (gaflede.length === 0) return null
  let alle = 0
  let valgte = 0
  for (const c of gaflede) {
    const varianter = alleVarianter(event, c)
    const koder = new Set(skrevneVarianter(id, c.id))
    alle += varianter.length
    valgte += varianter.filter((v) => koder.has(v.kode)).length || varianter.length
  }
  return { alle, valgte }
}

export default function App() {
  const [events, setEvents] = useState<StoredEvent[]>([])
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  /** Påtrykket som gjelder, for det som regnes ut før det er definert lenger ned. */
  const paatrykkRef = useRef<Paatrykk | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /**
   * Kartfila til arrangementet kunne ikke leses. Det vises som én melding med
   * en knapp for å velge en annen kartfil, i stedet for at kartvisningen
   * prøver og feiler om og om igjen.
   */
  const [kartfeil, setKartfeil] = useState<Kartfeil | null>(null)

  const [view, setView] = useState<View>('kart')
  const [listefane, setListefane] = useState<Listefane>('poster')
  const [courseId, setCourseId] = useState<string>('alle')
  /**
   * Løypa kartet viser i avspillingen, i Spor og for publikum. Den følger
   * klassen, strekket og løperen der (`løypaIAvspillingen`), så løypa som er
   * valgt i Poster og Eksport, står som den var.
   */
  const [sporløype, setSporløype] = useState<string>('alle')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [moveMode, setMoveMode] = useState(false)

  const [statuses, setStatuses] = useState<Map<string, ControlStatus>>(new Map())
  const [georef, setGeoref] = useState<Georef | null>(null)
  const [pending, setPending] = useState(0)

  // GPS-en, og om posisjonen fortsatt er til å stole på, se lib/useGps.ts. Den
  // startes først når noe trenger posisjonen, se `trengerGps` under.
  const { gps, gpsError, gpsFersk, gpsMottatt, gpsStartet, startGps } = useGps()
  const [followGps, setFollowGps] = useState(false)
  /** Tilfeldig id for denne enheten, så serveren kan holde posisjonene fra hverandre. */
  const [enhetId, setEnhetId] = useState<string | undefined>()
  /** Klokka posisjonene ble vurdert mot, så «2 min siden» følger med. */
  const [nå, setNå] = useState(() => Date.now())

  const [calPoints, setCalPoints] = useState<CalibrationPoint[]>([])
  /**
   * Trykket i kartet som venter på et kalibreringspunkt, og hva posisjonen skal
   * hentes fra: GPS-en der brukeren står, eller et bakgrunnskart pekt ut
   * etterpå. Se lib/bakgrunnskart.ts for hvorfor den andre veien finnes.
   */
  const [picking, setPicking] = useState<'gps' | 'kart' | null>(null)
  /**
   * Om kartet kalibreres, fra første punkt til kalibreringen er lagret eller
   * panelet lukket. Hele kartet vises så lenge, se effekten for det.
   */
  const [kalibrererHele, setKalibrererHele] = useState(false)
  /** Punktet i kartet som venter på en posisjon fra bakgrunnskartet, i mm. */
  const [ventendePunkt, setVentendePunkt] = useState<{
    x: number
    y: number
  } | null>(null)
  const [bakgrunnsvalg, setBakgrunnsvalg] = useState<BakgrunnskartId>(
    STANDARD_BAKGRUNNSKART,
  )
  const [sisteBakgrunnsvisning, setSisteBakgrunnsvisning] =
    useState<Kartvisning | null>(null)
  /**
   * Om postene står oppå et flyfoto og kan dras på plass.
   *
   * Egen dialog framfor en modus i hovedkartet: orienteringskartet lever i sitt
   * eget visningsrom og kan ikke legges oppå et flyfoto, se lib/geo.ts.
   */
  const [justerer, setJusterer] = useState(false)
  /**
   * Kartet oppå flyfotoet, se OverleggDialog: georefereringen det vises med,
   * og om den er punktene som ikke er lagret ennå.
   */
  const [overlegg, setOverlegg] = useState<{ georef: Georef; utkast: boolean } | null>(null)

  const [person, setPerson] = useState<Person | null>(null)
  const [redigererNavn, setRedigererNavn] = useState(false)
  /** Falsk til navnet er lest, så navnedialogen ikke blinker forbi. */
  const [klar, setKlar] = useState(false)
  /**
   * Koden fra `/lop/<kode>/kart` når løpsavspillingen åpnes på sin egen
   * adresse: adressen beholdes, så nettleser-oppfrisk laster selve avspillingen
   * i stedet for hovedsida til instansen.
   */
  const [lopKartKode] = useState<string | null>(() => løpKartFraSti(location.pathname))
  /**
   * Id-en fra `/engangsloype/<id>`: et kartarkiv utenfor appen har bestilt
   * en engangsløype, se lib/engangsloype.ts.
   */
  const [engangsId] = useState<string | null>(() => engangsIdFraSti(location.pathname))
  /** Resultatsida til løpet (`/lop/<kode>`), til lenka «Resultater» i avspillingen. */
  const [resultatside] = useState(() => (lopKartKode ? `/lop/${lopKartKode}` : '/lop'))
  /**
   * Strekket som ble trykket på i resultatlista (`?loype=&strekk=` i
   * adressen): avspillingen åpner da rett i det.
   */
  /**
   * «Som publikum» i Spor: avspillingen vises slik den som ikke er logget
   * inn, ser den fra «Se sporene» (`forhåndsvisPublikum`).
   */
  const [somPublikum, setSomPublikum] = useState(false)
  /**
   * I forhåndsvisningen står resultatsida inne i laget (`?publikum`, slik
   * publikum ser den), ikke i en ny fane: i den installerte appen ville det
   * kastet en ut av appen.
   */
  const [publikumsfane, setPublikumsfane] = useState<'kart' | 'resultater'>('kart')
  /** Høyden på bunnpanelet, som kartet bruker til å sentrere valgt post. */
  const [panelHøyde, setPanelHøyde] = useState(0)

  // --- Kommentarer i kartet ---
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  /** Oppgavene laget gir hverandre på hvert trinn, se lib/oppgaver.ts. */
  const [oppgaver, setOppgaver] = useState<Oppgave[]>([])
  const [valgtKommentar, setValgtKommentar] = useState<string | null>(null)
  const [tegnemodus, setTegnemodus] = useState<AnnotationGeometry['kind'] | null>(
    null,
  )
  const [pilStart, setPilStart] = useState<Point | null>(null)

  // --- Målestokk og avstandsmåling ---
  /** Om målestokken vises i kartet. Huskes på enheten, som bakgrunnskartet. */
  const [visMålestokk, setVisMålestokk] = useState(true)
  /**
   * Om løste kommentarer tegnes i kartet i Poster. Av til vanlig: det som er
   * ordnet, skal ikke stå i veien for det som gjenstår. Huskes på enheten.
   */
  const [visLøsteIKartet, setVisLøsteIKartet] = useState(false)
  /**
   * Punktene i avstandsmålingen, i kartets millimeter, eller `null` når
   * måleverktøyet ikke er i bruk. Bare på denne skjermen: en måling er et
   * spørsmål man stiller der og da, og lagres ikke.
   */
  const [målepunkter, setMålepunkter] = useState<Point[] | null>(null)
  /** Nyskrevet kommentar som ennå ikke har fått tekst, og derfor ikke er lagret. */
  const [utkast, setUtkast] = useState<Annotation | null>(null)
  /** Når på, kan punktene i den åpne kommentaren dras i kartet. */
  const [flytterKommentar, setFlytterKommentar] = useState(false)
  /**
   * Håndtaket som er under fingeren nå.
   *
   * Ligger her framfor i kartet fordi alt som tegnes skal følge draget mens
   * det pågår: pilskaftet, strekkene til og fra en post, postnummeret. Lagres
   * først når håndtaket slippes — et halvferdig drag er ikke en beslutning.
   */
  const [drag, setDrag] = useState<{
    id: HåndtakId
    x: number
    y: number
  } | null>(null)

  // «Flytt ring» gjelder posten den ble slått på for. Velges en annen — i
  // kartet, i lista eller ved løypebytte — skal ikke den stå klar til å flyttes.
  useEffect(() => {
    setMoveMode(false)
    setDrag(null)
  }, [selectedId])

  const [deling, setDeling] = useState(false)
  /** Versjonsdialogen, og hvilken del av den som vises. */
  const [versjoner, setVersjoner] = useState<'alle' | 'løype' | 'kart' | null>(null)
  const [område, setOmråde] = useState<Område>('felt')
  /** Kortet over «Mer» på en telefon: områdene uten egen fane, oppsettet og appen. */
  const [arrangementsmeny, setArrangementsmeny] = useState(false)
  /** «Hjelp og veiledninger» er åpen, med området den står i, eller en veiledning. */
  const [hjelp, setHjelp] = useState<{ område?: Hjelpeområde; start?: string } | null>(null)
  /** Veiledningen som vises som omvisning i appen. */
  const [omvisning, setOmvisning] = useState<Veiledning | null>(null)
  /** «‹» i toppbaren er trykket, og appen spør før den går ut til lista. */
  const [forlater, setForlater] = useState(false)
  const [navnOgDato, setNavnOgDato] = useState(false)
  /** Om «Moduler» i Oppsett er åpen, se `lib/moduler.ts`. */
  const [modulDialog, setModulDialog] = useState(false)
  const [postmarkeringDialog, setPostmarkeringDialog] = useState(false)
  const [klokkeDialog, setKlokkeDialog] = useState(false)
  const [kartopplysninger, setKartopplysninger] = useState(false)
  const [kartendringer, setKartendringer] = useState(false)
  /**
   * «Rapporter til karttegneren» (`KartrapportDialog`, lib/kartrapport.ts),
   * med rapporten som skal stå åpen.
   */
  const [kartrapporter, setKartrapporter] = useState<{ åpne?: string } | null>(null)
  /**
   * To kart ved siden av hverandre (`Kartsammenligning`): kartversjonene som
   * står i hver rute, og en kartfil som er valgt i Kartfil og kartversjoner,
   * men ikke tatt i bruk (id `ny:<filnavn>:<størrelse>`).
   */
  const [sammenligning, setSammenligning] = useState<{
    venstre: string
    høyre: string
    ny?: { fileName: string; buffer: ArrayBuffer }
  } | null>(null)
  /**
   * To versjoner av løypene i samme kart (`Loypesammenligning`): løypeversjonene
   * og utkastet i løypeleggeren, når det er endret, og hvilke som står valgt.
   */
  const [løypesammenligning, setLøypesammenligning] = useState<{
    kilder: Løypekilde[]
    fra: string
    til: string
  } | null>(null)
  /**
   * Valget av endringer fra tidligere kartversjoner som skal inn på kartet
   * som gjelder, med utkastet som alt ligger på det. Se lib/kartfletting.ts.
   */
  const [kartfletting, setKartfletting] = useState<{ utkast: Kartutkast | null } | null>(null)
  /**
   * Kartet beskjæres: hjørnene og kantene på utsnittet kan dras i hovedkartet.
   * Utsnittet hører til arrangementet og lagres for hvert slipp.
   */
  const [beskjærer, setBeskjærer] = useState(false)
  /** Eksportens eget utsnitt dras i kartet, se `utsnittsramme`. */
  const [setterUtsnitt, setSetterUtsnitt] = useState(false)
  /** Hvilket område beskjæringen ble startet fra, når det ikke var Kart. */
  const [beskjærRetur, setBeskjærRetur] = useState<Område | null>(null)
  const [kroppDrag, setKroppDrag] = useState<{
    h: Kropphåndtak
    x: number
    y: number
  } | null>(null)
  /** Løypeleggeren skal åpne kartoppsettet med en gang, se `startMed` der. */
  const [åpneOppsett, setÅpneOppsett] = useState(0)
  /** Løypeleggeren skal åpne rapportene sine, som leser utkastet. */
  const [åpneRapport, setÅpneRapport] = useState(0)
  /**
   * Løypeleggeren (delt mellom Løyper og Layout), når den er åpen: kartet og
   * utkastet arbeidet starter fra. Se components/Loypelegger.
   *
   * Er arbeidsområdet (`kartkropp`) satt, brukes det klippede kartet; ellers
   * leses hele kartet, så en ny post kan settes hvor som helst på det.
   */
  const [løypelegger, setLøypelegger] = useState<{
    mapData: OcadMapResult
    start: Løypeutkast
    /** Løypeversjonen utkastet ble laget på. Kommer det en ny fra laget, står den. */
    rev: string
    kroppLest: StoredEvent['kartkropp']
  } | null>(null)
  /** Løypa som sist var valgt i løypeleggeren, så den velges igjen når den åpnes på nytt. */
  const løypeIRedigerer = useRef<string | undefined>(undefined)
  /**
   * Kartet løypeleggeren hadde før en versjon ble lagret. Den åpnes da på
   * nytt fra den nye versjonen, og slipper å lese det samme kartet en gang til.
   */
  const løypekartIgjen = useRef<{
    mapRevId: string
    kropp: StoredEvent['kartkropp']
    mapData: OcadMapResult
  } | null>(null)
  /**
   * Om det ligger et løypeutkast på enheten som ikke er lagret som versjon.
   *
   * «‹» i løypeleggeren tar vare på utkastet, men lager ingen versjon — og
   * arrangementet viser fortsatt løypefila slik den var. Uten et ord om det
   * ser løypene ut til å ha forsvunnet, og et nytt arrangement sier «Ingen
   * poster ennå» om løyper som er lagt.
   */
  const [utkastVenter, setUtkastVenter] = useState(false)
  /**
   * Løypeutkast som ligger på en annen løypeversjon enn den i bruk: en annen i
   * laget lagde en ny mens brukeren holdt på. De tas ikke inn av seg selv, for
   * et løypeutkast er hele løypefila og ville skrevet over det den andre gjorde.
   */
  const [andreLøypeutkast, setAndreLøypeutkast] = useState<
    { rev: CourseRevision; utkast: Løypeutkast }[]
  >([])
  /** Utkastene over som brukeren har lukket beskjeden om, på versjonen i bruk. */
  const [lukketLøypeutkast, setLukketLøypeutkast] = useState<string | null>(null)
  /** Hva som skjedde med kartutkastet da kartversjonen ble byttet, se lib/kartutkastlager.ts. */
  const [utkastmelding, setUtkastmelding] = useState<{ tekst: string; konflikter: number } | null>(null)
  /**
   * Alt som stilles inn per arrangement, se components/InnstillingerDialog.
   *
   * Fanen ligger i tilstanden framfor bare et av/på-flagg, fordi den som åpner
   * panelet som regel vet hva hen skal: en trykker på trinnene fra postlista,
   * en annen kommer tilbake fra å ha målt inn et kalibreringspunkt. `null` er
   * lukket.
   */
  const [innstillinger, setInnstillinger] = useState<InnstillingerFane | 'paatrykk' | null>(
    null,
  )
  /** Åpen når alle postene skal ses under ett. */
  const [oversikt, setOversikt] = useState(false)
  /** Åpen når loggsporene til laget skal slås av og på. Se `SporDialog`. */
  const [sporDialog, setSporDialog] = useState(false)
  /** Enhetene hvis loggspor ligger over kartet. */
  const [visteSpor, setVisteSpor] = useState<Set<string>>(() => new Set())
  /** Sporene brukeren nettopp slo på eller lastet opp: avspillingen skal vise dem, uansett klasse. */
  const [nyeSpor, setNyeSpor] = useState<readonly string[]>([])
  /** Loggsporene slik serveren sist ga dem. Se lib/posisjon.ts. */
  const [spor, setSpor] = useState<Loggspor[]>([])
  const [sporLaster, setSporLaster] = useState(false)
  const [sporFeil, setSporFeil] = useState<string | null>(null)
  /** GPX- og FIT-spor lastet opp på denne enheten, for arrangementet som er åpent. */
  const [filspor, setFilspor] = useState<db.Filspor[]>([])
  /** Løpssporene på serveren, uten punktene. Se lib/lopsspor.ts. */
  const [løpsspor, setLøpsspor] = useState<Løpssporinfo[]>([])
  /** Punktene i løpssporene som er hentet, i full oppløsning. */
  const [løpssporpunkter, setLøpssporpunkter] = useState<ReadonlyMap<string, Sporpunkt[]>>(
    () => new Map(),
  )
  /** Pulsen i løpssporene, for dem fila hadde den og brukeren skal ha den. */
  const [løpssporpuls, setLøpssporpuls] = useState<ReadonlyMap<string, Pulspunkt[]>>(() => new Map())
  /** Avspillingen av sporene som er slått på, når den står. */
  const [avspillingsvalg, setAvspillingsvalg] = useState<Avspillingsvalg | null>(null)
  /**
   * Åpen når en løype skal skrives ut som PDF. Den samme dialogen som i
   * løypeleggeren, men den skal ikke kreve at man går dit: den som bare skal
   * ha et kart med seg ut, har ingenting der å gjøre. Se `Utskriftsmodus`.
   */
  const [skriverUt, setSkriverUt] = useState(false)
  /** Løse postbeskrivelser som PDF, og rapportene — for versjonen som er i bruk. */
  const [beskrivelser, setBeskrivelser] = useState(false)
  const [rapporter, setRapporter] = useState(false)
  /**
   * Utskriftsvalgene per løype, også et ark som er flyttet. Delt mellom
   * kontrollrunden og løypeleggeren, så et ark plassert det ene stedet står
   * likt det andre — og kan lagres i løypefila fra løypeleggeren.
   */
  const [utskriftsvalg, setUtskriftsvalg] = useState<{ id: string; valg: Record<string, Utskriftsvalg> } | null>(
    null,
  )

  /**
   * På en bred skjerm vises kartet og postlista side om side. Appen brukes ikke
   * bare med hanske i skogen — løypene planlegges gjerne på en større skjerm
   * først, og der er det sløsing å skjule den ene bak den andre.
   */
  const bredSkjerm = useBredSkjerm()
  const bredSkjermRef = useRef(bredSkjerm)
  bredSkjermRef.current = bredSkjerm
  const appRef = useRef<HTMLDivElement>(null)
  /** Redigereren som er framme på en telefon, har noe å lagre: fanen får en prikk. */
  const [ulagretHer, setUlagretHer] = useState(false)
  /** Beskjeden om posisjonen som er lukket på en telefon. En ny tekst vises likevel. */
  const [lukketGpsMelding, setLukketGpsMelding] = useState<string | null>(null)
  // Kartet går helt ut til kanten av telefonen, se lib/helskjerm.ts.
  useHelskjerm(!bredSkjerm && loaded !== null)
  useKartUnderLinjene(appRef, !bredSkjerm && loaded !== null)
  /** Om valgene for treningskart står framme i Utskrift, se `lib/treningskart.ts`. */
  const [treningskartPå, settTreningskart] = useTreningskart(loaded?.stored.id ?? null)
  /** Modulene i arrangementet, se `lib/moduler.ts`. Uten valg gjelder alle. */
  const moduler = moduleneTil(loaded?.stored ?? {})
  const valgteModuler = loaded?.stored.moduler
  /**
   * Spesialkart som modul: valgt står treningskartene framme uten bryter;
   * valgt bort er bolken borte (bortsett fra det som alt er i bruk). Uten
   * modulvalg er det bryteren som før.
   */
  const spesialkartValgt = valgteModuler?.includes('spesialkart') ?? null
  const treningskart = spesialkartValgt === true ? true : treningskartPå
  const onTreningskart = spesialkartValgt === true ? undefined : settTreningskart
  const skjulTreningskart = spesialkartValgt === false
  /** Om sidespalta er lagt sammen på bred skjerm, så kartet får hele bredden. */
  const [sidespalteSammen, setSidespalteSammen] = useState(
    () => lesStreng('controlcheck.sidespalte.sammen') === '1',
  )
  const leggSidespalteSammen = (sammen: boolean) => {
    setSidespalteSammen(sammen)
    skrivStreng('controlcheck.sidespalte.sammen', sammen ? '1' : null)
  }

  // Under utsetting skal ikke telefonen slukke mellom postene. Det gjelder
  // bare Poster, og bare enheter man holder i hånda: en PC som står i Poster,
  // skal få gå i dvale.
  const berøring = useMediaQuery('(pointer: coarse)')
  const arrangementÅpent = loaded !== null
  useVåkenSkjerm(arrangementÅpent && område === 'felt' && berøring)

  // Først når et arrangement er åpnet, ligger det noe her som er verdt å
  // verne. Da spør ikke en nettleser som spør brukeren, før det gir mening.
  useEffect(() => {
    if (arrangementÅpent) void db.beOmVarigLagring()
  }, [arrangementÅpent])
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null)
  const [sync, setSync] = useState<SyncState>({ phase: 'av', pending: 0 })
  /**
   * Nedlasting av et delt arrangement som pågår.
   *
   * Ligger her framfor i dialogen fordi en delelenke kan starte den uten at
   * noen dialog er åpen: appen åpnes rett på lenka, og det eneste som skjer på
   * skjermen det neste minuttet, er dette.
   */
  const [henter, setHenter] = useState<DelingsFramdrift | null>(null)
  /**
   * Et delt arrangement uten løypefil og kart, som venter på at noen laster dem
   * opp — typisk opprettet i arrangørsystemet. Se `TomtDeltArrangement`.
   */
  const [venter, setVenter] = useState<VentendeArrangement | null>(null)
  /**
   * En versjon som lastes ned eller opp mens arrangementet er åpent.
   *
   * Vises som en linje under toppbaren framfor som et fullskjermsvindu: dette
   * skjer i bakgrunnen mens noen holder på med noe annet, og skal ikke stanse
   * arbeidet i minuttet et nytt kart bruker på å komme ned.
   */
  const [versjonsframdrift, setVersjonsframdrift] =
    useState<DelingsFramdrift | null>(null)
  /**
   * Beskjed om at laget har gått over til en ny versjon.
   *
   * Byttet skjer av seg selv, men det skal ikke skje i det stille: kartet under
   * fingeren viser plutselig noe annet, og da må det stå hvorfor.
   */
  const [versjonsvarsel, setVersjonsvarsel] = useState<string | null>(null)
  /** Beskjeden om andre som kan komme i veien, lukket til den endrer seg. */
  const [lukketIVeien, setLukketIVeien] = useState<string | null>(null)
  /**
   * Advarselen om at utkastet har noe en OCAD-løypefil ikke kan ta imot. Vises
   * første gang per arrangement (`ocadvarsel:<id>` på enheten), se
   * `lagreLøypeutkast`. Bærer utkastet, så «Gjør om nå» lagrer akkurat det.
   */
  const [ocadVarsel, setOcadVarsel] = useState<Løypeutkast | null>(null)
  /** Arrangementene som alt har fått advarselen, så basen ikke spørres hvert grep. */
  const ocadVarslet = useRef(new Set<string>())

  /**
   * Serveren appen snakker med.
   *
   * Uten en lagret adresse brukes den appen selv kom fra. Det er ikke en
   * gjetning: serveren i `server/` serverer appen, så i det vanlige oppsettet
   * er de samme sted — og da virker en delelenke uten at noen har vært innom
   * oppsettet først.
   */
  const server = useMemo(
    () => serverConfig ?? sammeOpprinnelse(),
    [serverConfig],
  )

  /**
   * Henter statusene til et delt løp fra serveren og fletter dem inn, når
   * startsida vises: synken går bare mens løpet er åpent, og statuslinja på
   * kortet skal ikke stå på det enheten så sist. Flettingen er den samme som
   * synkens (det nyeste vinner, felt for felt), så det enheten ikke har sendt,
   * blir stående. Sier om noe ble endret.
   */
  const oppdaterStatuser = useCallback(
    async (e: StoredEvent): Promise<boolean> => {
      if (!e.shareCode) return false
      const fjerne = await hentStatuser(server, e.shareCode)
      return fjerne.length > 0 && (await db.mergeRemoteStatuses(e.id, fjerne)) > 0
    },
    [server],
  )

  // Om serveren er koblet til arrangørsystemet, se lib/arrangorsystem.ts. Svaret
  // huskes, så uten dekning gjelder det serveren sa sist. At den svarer, gir
  // også lenka til personvernerklæringen på startsida.
  const [serverSvarte, setServerSvarte] = useState(false)
  /** Om en annen tjeneste hos verten kan hente arkivkartet, se lib/arkivkart.ts. */
  const [eksternTjeneste, setEksternTjeneste] = useState(false)
  const [kanStyreKlubbprofil, setKanStyreKlubbprofil] = useState(false)
  const [visKlubbprofil, setVisKlubbprofil] = useState(false)
  useEffect(() => {
    let aktiv = true
    const hent = () =>
      void hentTjenesteoppsett(server).then((svar) => {
        if (!aktiv || !svar) return
        settArrangørsystem(svar.arrangørsystem)
        setEksternTjeneste(svar.eksternTjeneste)
        setServerSvarte(true)
        // Klubbprofilen til arkmalene og logobanken, husket på enheten.
        void hentKlubbprofil(server).then((p) => {
          if (!aktiv || !p) return
          settKlubbprofil(p.profil)
          setKanStyreKlubbprofil(p.kanStyre)
        })
        // Klubbens fargeoppsett til utskriften, husket på enheten.
        void hentKlubbfarger(server).then((f) => {
          if (aktiv && f) settKlubbensFarger(f)
        })
        // Klubbens logoer og sponsorer til logobanken, husket på enheten.
        void hentKlubblogoer(server).then((l) => {
          if (aktiv && l) settKlubbensLogoer(l)
        })
      })
    hent()
    window.addEventListener('online', hent)
    return () => {
      aktiv = false
      window.removeEventListener('online', hent)
    }
  }, [server])

  /**
   * Brukeren serveren kjenner denne enheten som, når innloggingen gir brukere
   * (Eventor). `null` med det felles passordet, uten dekning, eller før
   * svaret er kommet. Avgjør om appen tilbyr å lagre arrangementer på
   * serveren, så de følger brukeren til andre enheter.
   */
  const [innlogget, setInnlogget] = useState<Bruker | null>(null)
  /**
   * Om svaret om økta er kommet (eller ikke kom). Først da vet appen om
   * navnet kommer fra innloggingen, eller om den må spørre etter det.
   */
  const [øktSjekket, setØktSjekket] = useState(false)
  // Klubbens fargeoppsett på nytt når brukeren er kjent: om hen kan lagre
  // dem, følger brukeren.
  useEffect(() => {
    if (!innlogget) return
    let aktiv = true
    void hentKlubbfarger(server).then((f) => {
      if (aktiv && f) settKlubbensFarger(f)
    })
    void hentKlubblogoer(server).then((l) => {
      if (aktiv && l) settKlubbensLogoer(l)
    })
    return () => {
      aktiv = false
    }
  }, [innlogget, server])
  /** Arrangementene brukeren har tilgang til på serveren, se startsida. */
  const [påServeren, setPåServeren] = useState<MittArrangement[]>([])
  /** Kartarkivet på tjenesten, se `lib/kartarkiv.ts`. Hentes med startsida. */
  const [kartarkiv, setKartarkiv] = useState<Kartarkivliste | null>(null)
  /** Treningsbiblioteket for klubben, hentet med startsida (lib/bibliotek.ts). */
  const [bibliotek, setBibliotek] = useState<Bibliotektrening[]>([])
  /** Om administratoren har kartarkivet åpent fra startsida. */
  const [visKartarkiv, setVisKartarkiv] = useState(false)
  /** Kartet administratoren valgte i kartarkivet for å starte noe nytt med det. */
  const [brukArkivkart, setBrukArkivkart] = useState<{ id: string; n: number } | null>(null)
  /** Økes når kartarkivet kan ha endret seg, så lista hentes på nytt. */
  const [kartarkivRunde, setKartarkivRunde] = useState(0)
  /** Et nytt arrangement det skal spørres om å lagre på serveren. */
  const [spørLagring, setSpørLagring] = useState<string | null>(null)
  /**
   * Arrangementet som nettopp ble laget uten oppsettveiviseren, og som skal
   * spørres om hva som står ute på postene (lib/postmarkering.ts).
   */
  const [spørPostmarkering, setSpørPostmarkering] = useState<string | null>(null)
  /** Oppsettveiviseren: aktivt steg og om den kom rett fra opprettelse av nytt løp. */
  const [veiviser, setVeiviser] = useState<{ steg: VeiviserSteg; nyttLøp: boolean } | null>(null)
  /** Steget veiviseren skal vende tilbake til etter et verktøy i kartet (overlegg, beskjæring, kalibrering). */
  const [veiviserRetur, setVeiviserRetur] = useState<{ steg: VeiviserSteg; nyttLøp: boolean } | null>(null)
  /** Om brukeren har sjekket kartet oppå flyfoto i denne økta. */
  const [sjekketOverlegg, setSjekketOverlegg] = useState(false)

  /**
   * Om navnet er kjent: skrevet inn, eller gitt av innloggingen (der et navn
   * i ett ord også holder).
   */
  const harFornavn = Boolean(person?.firstName.trim())
  const harNavn = isComplete(person) || (innlogget !== null && harFornavn)

  /** Navnet slik det settes på det du gjør: «Ståle G.». */
  const signatur = useMemo(
    () => (person ? displayName(person) : undefined),
    [person],
  )

  // --- Oppstart: hent lagrede arrangementer og navnet ditt ---
  useEffect(() => {
    let avbrutt = false
    let onlineLytter: (() => void) | null = null
    void (async () => {
      const [
        lagredeArrangementer,
        lagretPerson,
        lagretEnhet,
        lagretServer,
        lagretBakgrunn,
        lagretBakgrunnVisning,
      ] = await Promise.all([
        db.listEvents(),
        db.getPerson(),
        db.getMeta<string>('enhet'),
        db.getMeta<ServerConfig>('server'),
        db.getMeta<string>('bakgrunnskart'),
        db.getMeta('bakgrunnskartVisning'),
      ])
      // Uten `await` i `Promise.all` over: et valg som mangler, er «på».
      void db.getMeta<boolean>('visMålestokk').then((v) => {
        if (v === false) setVisMålestokk(false)
      })
      void db.getMeta<boolean>('visLøsteIKartet').then((v) => {
        if (v === true) setVisLøsteIKartet(true)
      })
      // Kopier av løp som ble lagret av «Se sporene» før avspillingen ble
      // holdt i minnet: de er bare visning, og hentes igjen ved neste besøk.
      // Og engangsløyper som er gått ut på serveren: de kan ikke sendes lenger.
      const åSlette = lagredeArrangementer.filter((e) => e.avspilling || engangsløypeUtløpt(e.engangsløype))
      for (const e of åSlette) await db.deleteEvent(e.id)
      setEvents(
        åSlette.length > 0
          ? lagredeArrangementer.filter((e) => !åSlette.includes(e))
          : lagredeArrangementer,
      )
      setPerson(lagretPerson)
      let enhet = lagretEnhet
      if (!enhet) {
        enhet = nyEnhetId()
        await db.setMeta('enhet', enhet)
      }
      setEnhetId(enhet)
      const serverCfg = lagretServer ?? null
      setServerConfig(serverCfg)
      // Bakgrunnskartet til kalibrering: valget og utsnittet det ble brukt i
      // sist, se lib/bakgrunnskart.ts.
      setBakgrunnsvalg(bakgrunnskart(lagretBakgrunn).id)
      setSisteBakgrunnsvisning(lesVisning(lagretBakgrunnVisning))
      setKlar(true)

      // Har ingen skrevet inn en adresse, kan serveren ha oppgitt sin egen
      // (`SERVER_URL` i `docker-compose.yml`). Uten `await`: dette er et
      // nettverkskall, og appen skal starte uten dekning like godt som med.
      if (!serverCfg && !avbrutt) {
        const hent = () =>
          void hentStandardServer().then((fra) => {
            if (!fra || avbrutt) return
            setServerConfig((har) => har ?? fra)
            window.removeEventListener('online', hent)
            onlineLytter = null
          })
        hent()
        // Startet appen uten dekning, kom det ikke noe svar. Da prøves det
        // igjen når nettet er tilbake, framfor først ved neste oppstart.
        onlineLytter = hent
        window.addEventListener('online', hent)
      }

      // Rydder bort løypefiler og kart fra arrangementer som er over et år.
      // Historikken blir stående, og lista over arrangementer er uendret — så
      // dette trenger ingen tilstand og skal ikke holde oppstarten igjen.
      try {
        const ryddet = await db.pruneOldEventFiles()
        if (ryddet.files > 0) {
          const filer = ryddet.files === 1 ? '1 fil' : `${ryddet.files} filer`
          const hvor =
            ryddet.events === 1
              ? '1 arrangement som er over et år gammelt'
              : `${ryddet.events} arrangementer som er over et år gamle`
          console.info(`[opprydding] slettet ${filer} i ${hvor}`)
        }
      } catch (feil) {
        // En opprydding som ikke gikk, prøves igjen ved neste oppstart. Den skal
        // ikke gi brukeren en feilmelding om noe hen ikke har bedt om.
        console.warn('[opprydding] gikk ikke', feil)
      }
      void db.ryddFerdigkartene().catch((feil: unknown) => console.warn('[ferdigkart] ryddet ikke:', feil))
    })()
    return () => {
      avbrutt = true
      if (onlineLytter) window.removeEventListener('online', onlineLytter)
    }
  }, [])

  /**
   * Arrangementet som er åpent akkurat nå, og et løpenummer for åpningene.
   *
   * Refs framfor tilstand fordi de leses av arbeid som alt er i gang: en
   * synkronisering kan vare et minutt når et kart skal ned, og en åpning leser
   * et kart på flere megabyte. Begge må kunne spørre «gjelder dette fortsatt?»
   * når de er ferdige — ellers skriver de statusene til ett arrangement inn i
   * et annet som er åpnet i mellomtiden, eller drar brukeren tilbake til et
   * arrangement hen nettopp gikk ut av.
   */
  const åpentId = useRef<string | null>(null)
  const åpning = useRef(0)
  /**
   * Kartutkastet på kartversjonen som er i bruk, med angringen og synken med
   * laget. Lever så lenge arrangementet er åpent, også når kartredigereren ikke
   * er det. Se lib/kartutkastkobling.ts.
   */
  const [kartkobling, setKartkobling] = useState<Kartutkastkobling | null>(null)
  const kartkoblingRef = useRef<Kartutkastkobling | null>(null)
  const byttKartkobling = useCallback((ny: Kartutkastkobling | null) => {
    kartkoblingRef.current?.stopp()
    kartkoblingRef.current = ny
    setKartkobling(ny)
  }, [])

  /**
   * Hvor kartet står, i millimeter. En ref framfor tilstand: kartet flytter
   * seg hele tiden, og ingenting skal tegnes på nytt av det. Kartet leser den
   * når det bygges — også når det kommer tilbake fra lista på en telefon,
   * så det står der det sto, ikke over hele kartet igjen.
   */
  const utsnitt = useRef<Kartutsnitt | null>(null)
  /** Kartversjonen som er åpen, for å vite hvilket kart utsnittet gjelder. */
  const lastetKartRev = useRef<string | null>(null)
  const visningNå = useRef({ view, listefane, courseId, område })
  visningNå.current = { view, listefane, courseId, område }

  /**
   * Lagrer der brukeren er nå, så en ny oppstart kommer tilbake hit, se
   * lib/sistevisning.ts. Skrives for hver endring: iOS sier ikke fra før det
   * kaster appen ut av minnet.
   */
  const lesVisningNå = useCallback((): SisteVisning | null => {
    const id = åpentId.current
    const mapRevId = lastetKartRev.current
    // Avspillingen fra «Se sporene» ligger bare i minnet, se `åpneAvspilling`.
    if (!id || !mapRevId || loadedRef.current?.stored.avspilling) return null
    return {
      eventId: id,
      view: visningNå.current.view,
      listefane: visningNå.current.listefane === 'kommentarer' ? 'kommentarer' : 'poster',
      courseId: visningNå.current.courseId,
      ...(visningNå.current.område === 'felt' ? {} : { område: visningNå.current.område }),
      ...(løypeIRedigerer.current ? { redigererløype: løypeIRedigerer.current } : {}),
      utsnitt: utsnitt.current ? { ...utsnitt.current, mapRevId } : null,
    }
  }, [])
  const lagreSisteVisning = useCallback(() => {
    const sist = lesVisningNå()
    if (sist) void db.setMeta(SIST_ÅPNET, sist)
  }, [lesVisningNå])

  const nyttUtsnitt = useCallback(
    (u: Kartutsnitt) => {
      utsnitt.current = u
      lagreSisteVisning()
    },
    [lagreSisteVisning],
  )

  const åpenKartRev = loaded?.stored.mapRevId ?? null
  const åpentArrangement = loaded?.stored.id ?? null
  useEffect(() => {
    lastetKartRev.current = åpenKartRev
    if (åpentArrangement) lagreSisteVisning()
  }, [åpentArrangement, åpenKartRev, view, listefane, courseId, område, lagreSisteVisning])

  /** Tilbake til lista over arrangementer. */
  /**
   * Kartredigereren, med utkastet som lå på enheten. Fanen «Kart» er
   * redigereren: den åpnes når man går dit. På en bred skjerm står den i
   * live når man går til et annet område, så angre-historikken overlever en
   * tur innom postene. En telefon slipper den — der skal ikke flere utgaver
   * av kartet ligge i minnet samtidig — og utkastet er lagret for hvert grep.
   */
  const [kartredigerer, setKartredigerer] = useState(false)
  useEffect(() => {
    if (område !== 'kart' && !bredSkjerm && kartredigerer) setKartredigerer(false)
  }, [område, bredSkjerm, kartredigerer])
  /** Området som holder på å åpne redigereren sin. */
  const [åpnerModus, setÅpnerModus] = useState<Område | null>(null)
  /** Lista med områdets rader, åpnet fra verktøyraden i en redigerer. */
  const [områdemeny, setOmrådemeny] = useState(false)
  const [tilganger, setTilganger] = useState(false)
  const [gjestelenker, setGjestelenker] = useState(false)
  const [klokkeløp, setKlokkeløp] = useState(false)
  const [innlogging, setInnlogging] = useState(false)
  /** Den åpne fanen med panelet sitt, på en bred skjerm. */
  const fanemenyRef = useRef<HTMLSpanElement>(null)
  // Panelet under fanen lukkes av et trykk utenfor og av Esc.
  useEffect(() => {
    if (!områdemeny) return
    const ned = (e: PointerEvent) => {
      const fane = fanemenyRef.current
      if (fane && !fane.contains(e.target as Node)) setOmrådemeny(false)
    }
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fanemenyRef.current) setOmrådemeny(false)
    }
    document.addEventListener('pointerdown', ned, true)
    document.addEventListener('keydown', tast, true)
    return () => {
      document.removeEventListener('pointerdown', ned, true)
      document.removeEventListener('keydown', tast, true)
    }
  }, [områdemeny])

  // Nettleserens tilbake og tilbake-sveipet spør som «‹», se lib/tilbakevakt.
  // Ikke i avspillingen fra «Se sporene»: der går tilbake til resultatsida.
  const slippVakt = useTilbakevakt(
    loaded !== null && !loaded.stored.avspilling,
    () => setForlater(true),
  )

  const lukkArrangement = useCallback(() => {
    // Åpnes det igjen fra lista, står brukeren der hen gikk ut, se `åpneFraLista`.
    const visning = lesVisningNå()
    if (visning) void db.lagreVisning(visning)
    åpning.current++
    åpentId.current = null
    setLoaded(null)
    setLøypelegger(null)
    løypeIRedigerer.current = undefined
    løypekartIgjen.current = null
    setKartredigerer(false)
    byttKartkobling(null)
    setSelectedId(null)
    setOmråde('felt')
    // En innlesing som ble avbrutt av at brukeren gikk ut, rydder ikke etter
    // seg selv (den gjelder ikke lenger) — uten dette sto «Leser kartet …»
    // igjen i stedet for lista.
    setLoading(null)
    // Det som hørte til arrangementet, skal ikke følge med inn i det neste:
    // et halvferdig kalibreringspunkt ville tatt første trykk i et annet kart.
    setMoveMode(false)
    setPicking(null)
    setVentendePunkt(null)
    setVersjonsvarsel(null)
    setError(null)
    setKartfeil(null)
    // Gikk brukeren selv ut til lista, skal ikke neste oppstart dra hen inn igjen.
    void db.setMeta(SIST_ÅPNET, null)
    setForlater(false)
    // Vakta i historikken har gjort jobben sin. Den tas bort, så nettleserens
    // tilbake fra lista går dit brukeren var før appen, ikke til en tom vakt.
    slippVakt()
  }, [slippVakt, lesVisningNå])

  // Backspace og Delete sletter det som er valgt i redigererne. Utenfor et
  // skrivefelt skal tastene aldri nå nettleseren, som i noen nettlesere går
  // tilbake til forrige side på Backspace — og dermed ut av appen.
  useEffect(() => {
    const sperr = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' || erSkrivbart(e.target)) return
      e.preventDefault()
    }
    window.addEventListener('keydown', sperr)
    return () => window.removeEventListener('keydown', sperr)
  }, [])

  // --- Åpne et arrangement: les gjeldende revisjoner og all lagret status ---
  /** `merkGrep` under, som koblingen kaller for hvert grep. */
  const merkGrepRef = useRef<(i: 'kart' | 'løyper') => void>(() => {})
  const openEvent = useCallback(async (id: string, gjenopprett?: SisteVisning) => {
    const tur = ++åpning.current
    /** Er dette fortsatt den siste åpningen noen ba om? */
    const gjelder = () => tur === åpning.current
    setError(null)
    setKartfeil(null)
    setLoading('Leser kartet …')
    try {
      const stored = await db.getEvent(id)
      if (!stored) throw new Error('Fant ikke arrangementet.')

      let courseRev = await db.getCourseRevision(stored.courseRevId)
      if (!courseRev) throw new Error('Fant ikke løypefila for arrangementet.')
      let mapData: OcadMapResult
      try {
        mapData = await lesKart(
          stored.mapRevId,
          clipFor(courseRev.event, stored.kartkropp),
        )
      } catch (err) {
        if (!gjelder()) return
        setKartfeil({
          eventId: id,
          navn: stored.title,
          melding: err instanceof Error ? err.message : String(err),
        })
        // Ellers ville appen prøvd det samme kartet igjen ved neste oppstart.
        if (lesSisteVisning(await db.getMeta<unknown>(SIST_ÅPNET))?.eventId === id) {
          await db.setMeta(SIST_ÅPNET, null)
        }
        return
      }
      // Et kart uten løp har ingen poster å legge arket rundt; da er hele
      // kartet utsnittet, så det kan skrives ut.
      if (stored.kartprosjekt) {
        const [v, sør, ø, n] = mapData.bounds
        const [x0, y0] = synthToMm(v, sør, mapData.crs)
        const [x1, y1] = synthToMm(ø, n, mapData.crs)
        const event = medKartetSomUtsnitt(courseRev.event, {
          minX: Math.min(x0, x1),
          minY: Math.min(y0, y1),
          maxX: Math.max(x0, x1),
          maxY: Math.max(y0, y1),
        })
        if (event !== courseRev.event) courseRev = { ...courseRev, event }
      }
      console.info(
        `[kart] ${mapData.keptCount} av ${mapData.objectCount} kartobjekter, ` +
          `utstrekning ${mapData.bounds.map((v) => v.toFixed(4)).join(', ')}`,
      )

      // Alt leses i parallell før noe settes: raskere oppstart fra IndexedDB
      // og ingen halv tilstand dersom en annen åpning kom imellom.
      const lesResten = () =>
        Promise.all([
          db.getStatuses(id),
          db.getGeoref(id).then((g) => g ?? null),
          pendingCount(id),
          db.listAnnotations(id),
          db.listOppgaver(id),
          db.listRevisions(id),
          db.listDownloadable(id),
          db.lesAlleUtkast<Kartutkast>('kartutkast', id),
        ])
      let resten: Awaited<ReturnType<typeof lesResten>>
      // Ulagrede kartendringer på en eldre kartversjon følger med over på den
      // som er i bruk. Kartredigereren kan stå åpen på den gamle imens: er det
      // gjort et grep i den siden utkastet ble lest, flyttes det en gang til.
      let flyttet: FlyttetKartutkast | null = null
      let arbeider: Flyttearbeider | null = null
      try {
        for (let forsøk = 1; ; forsøk++) {
          const kobling = kartkoblingRef.current
          kobling?.lagreNå()
          const sett = kobling?.utkast
          flyttet = await flyttKartutkast(id, stored.mapRevId, () => (arbeider ??= nyFlyttearbeider()))
          resten = await lesResten()
          if (!gjelder()) return
          if (!flyttet || sett === kartkoblingRef.current?.utkast) break
          if (forsøk === 5) {
            // Det tegnes for fort. Utkastet står på den gamle versjonen, og
            // flyttes neste gang arrangementet leses inn.
            flyttet = { ...flyttet, feil: 'De ble endret mens kartet ble byttet.' }
            break
          }
        }
      } finally {
        ;(arbeider as Flyttearbeider | null)?.lukk()
      }
      const [
        rows,
        savedGeoref,
        venterPåSending,
        kommentarer,
        sjekkpunkter,
        revisions,
        nedlastbare,
        kartutkastene,
      ] = resten

      setStatuses(new Map(rows.map((r) => [r.controlId, r])))

      // Er bakgrunnskartet georeferert, kan vi regne om GPS-posisjoner med én
      // gang. En manuell kalibrering går likevel foran: har brukeren bevisst
      // målt inn kartet, skal ikke appen overstyre det.
      const fromMap = georefFromMap(mapData.crs)
      setGeoref(
        gjeldendeGeoref(savedGeoref, fromMap, courseRev.event.mapScale),
      )
      // Punktlista er de målte punktene, ikke postene som eventuelt er dratt
      // på plass oppå dem: en justering er en korreksjon av kalibreringen, og
      // hører til i sitt eget avsnitt.
      const målt = savedGeoref ? utenJustering(savedGeoref) : null
      setCalPoints(målt?.kind === 'kalibrering' ? målt.points : [])
      setPending(venterPåSending)
      // Synktilstanden hører til arrangementet. Uten dette arvet et arrangement
      // feilmeldingen og køtallet fra det som var åpent sist.
      setSync((s) =>
        åpentId.current === id
          ? { ...s, pending: venterPåSending }
          : { phase: stored.shareCode ? 'klar' : 'av', pending: venterPåSending },
      )
      // Utsetting handler om alle postene, ikke om én løype. Løypene finnes
      // i velgeren for den som vil inspisere hvordan de henger sammen.
      //
      // Unntaket er når arrangementet åpnes igjen, fra lista eller etter at
      // appen er kastet ut av minnet: da skal alt være slik brukeren forlot det.
      const igjenI = områdeVedÅpning(gjenopprett, bredSkjermRef.current)
      if (gjenopprett) {
        setView(gjenopprett.view)
        setListefane(gjenopprett.listefane)
        if (igjenI !== 'felt') setOmråde(igjenI)
        løypeIRedigerer.current = gjenopprett.redigererløype
        setCourseId(
          courseRev.event.courses.some((c) => c.id === gjenopprett.courseId)
            ? gjenopprett.courseId
            : 'alle',
        )
      } else {
        setCourseId('alle')
      }
      // Det samme arrangementet leses inn på nytt når en ny versjon tas i bruk,
      // også mens oppsettveiviseren står framme (løypene den lager, og «Bytt
      // kartfil»). Den lukkes bare når et annet arrangement åpnes.
      if (åpentId.current !== id) {
        setVeiviser(null)
        setVeiviserRetur(null)
      }
      // Kontrollen mot flyfoto gjelder kartet som sto der.
      if (åpentId.current !== id || lastetKartRev.current !== stored.mapRevId) setSjekketOverlegg(false)
      utsnitt.current = gjenopprett ? utsnittFor(gjenopprett, stored.mapRevId) : null
      // Arkene som er dratt på plass i utskriften, også før siden ble lastet på nytt.
      if (åpentId.current !== id) {
        const husket = lesUtskriftsvalg(id)
        setUtskriftsvalg(husket ? { id, valg: husket } : null)
      }
      setSelectedId(null)
      setAnnotations(kommentarer)
      setOppgaver(sjekkpunkter)
      setValgtKommentar(null)
      setTegnemodus(null)
      setPilStart(null)
      setMålepunkter(null)
      setUtkast(null)
      // Et nytt arrangement er et nytt kart, og det åpnes i sin egen utstrekning
      // — ikke sentrert på en GPS-prikk som kan ligge i en annen skog.
      setFollowGps(false)
      if (flyttet) {
        setUtkastmelding({ tekst: flyttetTekst(flyttet), konflikter: flyttet.konflikter })
      } else if (åpentId.current !== id) setUtkastmelding(null)
      // Et nytt kart får sin egen kobling, med utkastet slik det er flyttet dit.
      // Kartredigereren tar den opp om den står åpen.
      const kobling = kartkoblingRef.current
      const flyttetHit = flyttet !== null && !flyttet.feil
      if (flyttetHit || kobling?.eventId !== id || kobling.rev !== stored.mapRevId) {
        const der =
          flyttet && !flyttet.feil
            ? flyttet
            : kartutkastene.find((u) => u.rev === stored.mapRevId)
        const rev = stored.mapRevId
        byttKartkobling(
          new Kartutkastkobling({
            eventId: id,
            rev,
            utkast: der?.utkast,
            synk: der?.synk,
            lagre: (utkast, synk) => void db.skrivUtkast('kartutkast', id, rev, utkast, { synk }),
            onGrep: () => merkGrepRef.current('kart'),
          }),
        )
      }
      if (flyttet) void lagreFlyttet(id, flyttet)
      åpentId.current = id
      // Et kart uten løp har bare Kart (og Eksport), og åpnes der.
      if (stored.kartprosjekt && igjenI !== 'layout' && igjenI !== 'eksport') setOmråde('kart')
      setLoaded({
        stored,
        courseRev,
        mapData,
        kartLestMed: stored.kartkropp ?? null,
        revisions,
        nedlastbare,
      })
    } catch (err) {
      if (gjelder()) setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (gjelder()) setLoading(null)
    }
  }, [])

  /**
   * Åpner avspillingen fra «Se sporene» for den som ikke har løpet selv: løpet,
   * løypene og kartet hentes med gjestenøkkelen til minnet (`hentAvspilling`)
   * og lagres aldri på enheten. Synken står av (`synkKode`), og «sist åpnet»
   * skrives ikke, så appen aldri åpner seg selv i den.
   */
  const åpneAvspilling = useCallback(async (nøkkel: string, meld: MeldFramdrift) => {
    const tur = ++åpning.current
    const løp = await hentAvspilling(server, nøkkel, meld)
    meld({ steg: 'Leser kartet …', andel: null })
    // Mørket i kartet (`useMørkekart`) leses i arbeideren av en egen kopi.
    kartIMinnet(løp.mapRev.id, løp.kartfil)
    const mapData = await lesKartbuffer(
      løp.kartfil.slice(0),
      async () => løp.mapRev,
      clipFor(løp.courseRev.event, løp.stored.kartkropp),
    )
    if (tur !== åpning.current) return
    setStatuses(new Map())
    setGeoref(gjeldendeGeoref(null, georefFromMap(mapData.crs), løp.courseRev.event.mapScale))
    setCalPoints([])
    setPending(0)
    setSync({ phase: 'av', pending: 0 })
    setCourseId('alle')
    utsnitt.current = null
    setSelectedId(null)
    setAnnotations([])
    setOppgaver([])
    setFollowGps(false)
    åpentId.current = løp.stored.id
    setLoaded({
      stored: løp.stored,
      courseRev: løp.courseRev,
      mapData,
      kartLestMed: løp.stored.kartkropp ?? null,
      revisions: [løp.courseRev, løp.mapRev],
      nedlastbare: new Set(),
    })
  }, [server])

  /** Åpner et arrangement fra lista, der brukeren sto da hen gikk ut av det (`lukkArrangement`). */
  const åpneFraLista = useCallback(
    async (id: string) => {
      const visning = await db.hentVisning(id).catch(() => null)
      await openEvent(id, visning ?? undefined)
    },
    [openEvent],
  )

  // --- Gjenåpne arrangementet som var åpent da appen sist ble lukket ---
  //
  // iOS kaster appen ut av minnet når telefonen har vært låst en stund, og da
  // starter den fra lista igjen. Den som står i skogen med kartet oppe, skal
  // komme rett tilbake til det. Bare én gang per oppstart, og ikke når en
  // delelenke i adressen skal åpne et annet arrangement.
  const gjenåpnet = useRef(false)
  useEffect(() => {
    if (!klar || gjenåpnet.current) return
    gjenåpnet.current = true
    if (lopKartKode || engangsId || nøkkelFraLenke(location.hash) || merkeFraLenke(location.hash)) return
    void (async () => {
      const sist = lesSisteVisning(await db.getMeta<unknown>(SIST_ÅPNET))
      if (!sist || åpentId.current || åpning.current > 0) return
      const stored = await db.getEvent(sist.eventId)
      if (!stored || stored.avspilling) {
        await db.setMeta(SIST_ÅPNET, null)
        return
      }
      // Brukeren kan ha rukket å åpne noe annet mens vi leste.
      if (åpning.current === 0) await openEvent(sist.eventId, sist)
    })()
  }, [klar, openEvent])

  // --- Markeringer fra klokka som venter på mer tekst ---
  //
  // En lenke fra klokka åpner i Safari på iPhone, ikke i appen på hjemskjermen.
  // Appen minner derfor selv om markeringene dine når den åpnes, se
  // `ventendeKlokkemerker`. De du har åpnet eller lukket linja for, huskes på
  // enheten, så linja ikke kommer igjen.
  const [setteMerker, setSetteMerker] = useState<ReadonlySet<string>>(() => {
    const lagret = lesJson<unknown>(SETTE_MERKER)
    return new Set(Array.isArray(lagret) ? lagret.filter((x) => typeof x === 'string') : [])
  })
  const merkSett = useCallback((id: string) => {
    setSetteMerker((før) => {
      // De siste holder: en markering spørres det bare om i tolv timer.
      const etter = new Set([...før, id].slice(-50))
      skrivJson(SETTE_MERKER, [...etter])
      return etter
    })
  }, [])
  const ventendeMerker = useMemo(
    () => ventendeKlokkemerker(annotations, signatur, setteMerker),
    [annotations, signatur, setteMerker],
  )

  // --- Åpne en markering fra klokka ---
  //
  // Klokka kan ikke ta imot fritekst. «Skriv på telefon» i menyen der åpner
  // `#/merke/<arrangement>/<t>` i nettleseren på telefonen, og kommentaren kan
  // utdypes med tastaturet her. Markeringen blir til en kommentar på serveren,
  // så den kan komme med en synk litt etter at lenka er åpnet; da venter vi.
  const [ventendeMerke, setVentendeMerke] = useState<Merkelenke | null>(null)
  useEffect(() => {
    if (!klar) return
    const les = () => {
      const merke = merkeFraLenke(location.hash)
      if (!merke) return
      history.replaceState(history.state, '', location.pathname + location.search)
      void (async () => {
        if (loadedRef.current?.stored.id !== merke.eventId) {
          if (!(await db.getEvent(merke.eventId))) {
            setError(
              'Arrangementet markeringen hører til, finnes ikke i denne nettleseren. Åpne løypeleggingen der du bruker den til vanlig, og finn markeringen blant kommentarene.',
            )
            return
          }
          await openEvent(merke.eventId)
        }
        setVentendeMerke(merke)
      })()
    }
    les()
    window.addEventListener('hashchange', les)
    return () => window.removeEventListener('hashchange', les)
  }, [klar, openEvent])

  useEffect(() => {
    if (!ventendeMerke || loaded?.stored.id !== ventendeMerke.eventId) return
    const kommentar = finnKlokkemerke(annotations, ventendeMerke.t)
    if (!kommentar) return
    setVentendeMerke(null)
    setSelectedId(null)
    setMoveMode(false)
    setView('kart')
    setFollowGps(false)
    setValgtKommentar(kommentar.id)
    merkSett(kommentar.id)
  }, [ventendeMerke, loaded, annotations, merkSett])

  const importEvent = useCallback(
    async (fields: {
      title: string
      eventDate: string
      event: EventData
      courseName: string
      courseBuffer: ArrayBuffer
      mapName: string
      mapBuffer: ArrayBuffer
      raster?: Rasterplassering
      åpneVeiviser?: boolean
      kartprosjekt?: boolean
      moduler?: Modul[]
      kartinfo?: Kartinfo | null
      arkivkart?: string
    }) => {
      let stored = await db.createEvent({
        title: fields.title,
        eventDate: fields.eventDate,
        event: fields.event,
        courseFileName: fields.courseName,
        courseBuffer: fields.courseBuffer,
        mapFileName: fields.mapName,
        mapBuffer: fields.mapBuffer,
        raster: fields.raster,
        by: signatur,
        kartprosjekt: fields.kartprosjekt,
        moduler: fields.moduler,
        arkivkart: fields.arkivkart,
        // Et arrangement som venter på filene, beholder serverens id og nøkkel,
        // så resten av laget og arrangørsystemet ser det samme arrangementet.
        ...(venter ? { id: venter.id, shareCode: venter.nøkkel } : {}),
      })
      // Kartopplysningene fulgte med kartet fra kartarkivet. De sendes med
      // første synk, som om de var skrevet her.
      if (fields.kartinfo) {
        stored = { ...stored, kartinfo: fields.kartinfo, kartinfoUsendt: true }
        await db.saveEvent(stored)
      }
      // Postregisteret fulgte med fra arrangørsystemet. Det skal stå der fra første
      // stund, så kodene i fila holdes opp mot det med en gang.
      if (venter?.postregister || venter?.plan) {
        stored = {
          ...stored,
          ...(venter.postregister ? { postregister: venter.postregister } : {}),
          ...(venter.plan ? { plan: venter.plan } : {}),
        }
        await db.saveEvent(stored)
      }

      if (venter) {
        // Filene går rett opp til laget. Delingen finner arrangementet med
        // samme id på serveren, og laster bare opp versjonene og flytter peket.
        const løype = await db.getRevision(stored.courseRevId)
        const kart = await db.getRevision(stored.mapRevId)
        if (løype?.kind !== 'løype' || kart?.kind !== 'kart') {
          throw new Error('Fant ikke versjonene som nettopp ble lagret.')
        }
        // Lagres før opplastingen, ikke etter: arrangementet er delt i det
        // øyeblikket det har nøkkelen, uansett hvordan det går med filene.
        stored = {
          ...stored,
          kontrollAvAnnen: stored.kontrollAvAnnen ?? KRAV_VED_DELING,
          // Trinnene er lagets fra nå, og sendes med første synk.
          trinnoppsettUsendt: true,
          updatedAt: new Date().toISOString(),
        }
        await db.saveEvent(stored)

        setHenter({ steg: 'Deler med klubben …', andel: null })
        try {
          await delArrangement(
            server,
            { stored, courseRevision: løype, mapRevision: kart },
            setHenter,
          )
        } catch (feil) {
          // Arrangementet ligger alt på enheten med serverens id og nøkkel, så
          // en opplasting som ryker er ikke en grunn til å stanse: synken tar
          // den igjen så snart det er dekning, se `synkRevisjoner`. Å kaste her
          // ville sendt brukeren tilbake til skjemaet, og et nytt forsøk laget
          // versjon 2 av de samme filene oppå den første.
          console.warn('[deling] opplastingen røk, synken tar den igjen', feil)
        } finally {
          setHenter(null)
        }
        setVenter(null)
      }

      // Spesialkart valgt: treningskartene står framme fra første stund.
      if (fields.moduler?.includes('spesialkart')) settTreningskartFor(stored.id, true)
      setEvents(await db.listEvents())
      await openEvent(stored.id)
      if (fields.kartprosjekt) {
        // Et kart uten løp deles ikke (serveren vil ha en dato), og har ingen
        // løyper å sette opp: det åpnes rett i Kart, se `openEvent`.
      } else if (fields.åpneVeiviser) {
        // Kartet og navnet er nettopp valgt, så «Kart» er alt gjort. Steget
        // «Løpet» avgjør trinnene og utskriften, og skal alltid spørres om.
        setVeiviser({ steg: 'lopstype', nyttLøp: true })
      } else {
        // Uten veiviseren: hva som står ute på postene, skal det spørres om
        // uansett, siden det avgjør hva resten av appen spør om.
        setSpørPostmarkering(stored.id)
        // Et nytt arrangement hos en innlogget bruker: spør om det skal ligge på
        // serveren også. Et som venter fra arrangørsystemet, er der alt.
        if (!venter && innlogget) setSpørLagring(stored.id)
      }
    },
    [openEvent, signatur, venter, server, innlogget],
  )

  // --- Engangsløypa: send til kartarkivet, eller avbryt ---
  //
  // Se lib/engangsloype.ts. Begge sletter arrangementet på enheten og går
  // tilbake til kartarkivet; serveren rydder bort bestillingen selv.
  /** Det som skjer mens løypene tegnes og sendes, til linja øverst; `null` når ingenting sendes. */
  const [senderEngangs, setSenderEngangs] = useState<string | null>(null)
  const [avbryterEngangs, setAvbryterEngangs] = useState(false)
  const avsluttEngangs = useCallback(async (id: string, tilbake: string) => {
    await db.deleteEvent(id)
    await db.setMeta(SIST_ÅPNET, null)
    location.assign(tilbake)
  }, [])
  const sendEngangs = useCallback(async () => {
    const bestilling = loaded?.stored.engangsløype
    if (!loaded || !bestilling) return
    if (!georef) {
      setError('Kartet er ikke georeferert, så løypene kan ikke sendes til kartarkivet.')
      return
    }
    const paatrykk = paatrykkRef.current
    const kartRevId = loaded.stored.mapRevId
    if (!paatrykk || !kartRevId) {
      setError('Kartet er ikke lest inn ennå. Prøv igjen om litt.')
      return
    }
    setSenderEngangs('Gjør klar …')
    setError(null)
    let motor: import('./lib/trykk/utskriftMotor').Utskriftsmotor | null = null
    try {
      // Løypene slik de står i løypeleggeren: utkastet når det finnes, ellers versjonen.
      const sist = sisteLøypeutkast.current
      const utkast =
        sist?.eventId === loaded.stored.id
          ? sist
          : {
              rev: loaded.courseRev.id,
              utkast: await db.lesUtkast<Løypeutkast>('løypeutkast', loaded.stored.id, loaded.courseRev.id),
            }
      const event =
        utkast.rev === loaded.courseRev.id && utkast.utkast ? utkast.utkast.event : loaded.courseRev.event
      const kartRaster = loaded.revisions.find(
        (r): r is MapRevision => r.kind === 'kart' && r.id === kartRevId,
      )?.raster
      const { workerMotor } = await import('./lib/trykk/utskriftMotor')
      motor = workerMotor(async () => {
        const kart = await db.getMap(kartRevId)
        if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
        return kart.buffer
      }, kartRaster, loaded.stored.kartkropp)
      const husket = lesUtskriftsvalg(loaded.stored.id)
      await sendEngangsløypene({
        server,
        id: bestilling.id,
        event,
        georef,
        paatrykk,
        valg: {
          ...(husket ? { husket } : {}),
          ...(loaded.stored.utskriftsutgaver?.trykk ? { trykk: loaded.stored.utskriftsutgaver.trykk } : {}),
          ...(loaded.stored.kartfarger ? { fargejustering: loaded.stored.kartfarger } : {}),
          raster: Boolean(kartRaster),
          kartinfo: loaded.stored.kartinfo,
          løpsdato: loaded.stored.eventDate,
        },
        motor,
        framdrift: setSenderEngangs,
        ...(bestilling.stemplinger ? { klokkeavvik: bestilling.klokkeavvik ?? bestilling.stemplinger.klokkeavvik } : {}),
      })
      motor.avslutt()
      motor = null
      await avsluttEngangs(loaded.stored.id, bestilling.tilbake)
    } catch (err) {
      // Arrangementet står, så løypene kan sendes på nytt.
      motor?.avslutt()
      setError(err instanceof Error ? err.message : String(err))
      setSenderEngangs(null)
    }
  }, [loaded, georef, server, avsluttEngangs])

  const deleteEvent = useCallback(async (id: string) => {
    await db.deleteEvent(id)
    if (lesSisteVisning(await db.getMeta<unknown>(SIST_ÅPNET))?.eventId === id) {
      await db.setMeta(SIST_ÅPNET, null)
    }
    setEvents(await db.listEvents())
  }, [])

  /** Arrangementene brukeren eier på serveren, og kan slette der. */
  const eierPåServeren = useMemo(
    () => new Set(påServeren.filter((a) => a.nivå === 'eier').map((a) => a.id)),
    [påServeren],
  )

  /**
   * Sletter fra startsida: fra serveren først (i papirkurven, for eieren),
   * så fra enheten. Svarer ikke serveren, står arrangementet urørt begge steder.
   */
  const slettArrangement = useCallback(
    async (id: string, fraServeren: boolean) => {
      if (fraServeren) {
        const kode =
          påServeren.find((a) => a.id === id)?.shareCode ?? (await db.getEvent(id))?.shareCode
        if (!kode) throw new Error('Arrangementet ligger ikke på serveren.')
        await slettFraServeren(server, kode)
        setPåServeren((liste) => liste.filter((a) => a.id !== id))
      }
      if (await db.getEvent(id)) await deleteEvent(id)
    },
    [påServeren, server, deleteEvent],
  )

  /**
   * Endrer felter på arrangementet, én endring om gangen og alltid oppå det
   * som faktisk står lagret.
   *
   * Arrangementet slik appen har det i minnet er ikke godt nok å bygge på. To
   * valg gjort i samme trykk — et trinn slått av, og kravet som hang på det —
   * leste begge den samme gamle utgaven, og det siste skrev det første tilbake:
   * haken spratt på igjen. Og synkroniseringen flytter peket til en ny versjon
   * rett i basen, se `taIBruk`; en innstilling lagret i det øyeblikket ville
   * satt peket tilbake. Derfor leses arrangementet fra basen for hver endring,
   * og endringene går i kø så den neste ser den forrige.
   */
  const endringskø = useRef<Promise<unknown>>(Promise.resolve())
  const endreArrangement = useCallback(
    (id: string, endring: ArrangementEndring): Promise<void> => {
      const jobb = endringskø.current.then(async () => {
        const lagret = await db.getEvent(id)
        if (!lagret) return
        const oppdatert: StoredEvent = {
          ...lagret,
          ...(typeof endring === 'function' ? endring(lagret) : endring),
          updatedAt: new Date().toISOString(),
        }
        if (oppdatert.kartprosjekt === undefined) delete oppdatert.kartprosjekt
        if (oppdatert.lagring === undefined) delete oppdatert.lagring
        await db.saveEvent(oppdatert)
        setLoaded((f) => (f?.stored.id === id ? { ...f, stored: oppdatert } : f))
        setEvents(await db.listEvents())
      })
      // Køen skal overleve en endring som ikke gikk; den som ba om endringen
      // får feilen selv.
      endringskø.current = jobb.catch(() => {})
      return jobb
    },
    [],
  )

  // --- Versjoner av løypefil og kart ---
  //
  // Etter et bytte leses arrangementet inn på nytt i sin helhet. Kartet klippes
  // til løypeområdet ved lasting, så en ny løypeversjon kan i prinsippet strekke
  // seg utenfor det som er klippet — å laste alt på nytt er tregere, men det er
  // det eneste som garantert stemmer.
  const byttRevisjon = useCallback(
    async (revisjonId: string) => {
      if (!loaded) return
      const rev = await db.getRevision(revisjonId)
      if (!rev) throw new Error('Fant ikke versjonen.')

      // Kartfila kan mangle på to måter. Er arrangementet delt, ligger den
      // gjerne på serveren likevel: versjoner som er kommet inn fra andre tar
      // bare med seg metadataene, og fila hentes når den skal brukes. Ellers er
      // den ryddet bort fordi arrangementet er over et år gammelt, og da må
      // byttet stanses — uten kartet har appen ingenting å vise postene på, og
      // arrangementet ville pekt på en fil som ikke finnes.
      if (rev.kind === 'kart' && !(await db.hasRevisionFile(rev))) {
        const kode = loaded.stored.shareCode
        if (!kode) {
          throw new Error(
            'Kartfila for denne versjonen ligger ikke på enheten. Last opp kartet på nytt.',
          )
        }
        try {
          await hentFilTilRevisjon(server, kode, rev, setVersjonsframdrift)
        } finally {
          setVersjonsframdrift(null)
        }
      }

      // Postene står der de sto i skogen, men en ny løypefil kan kalle dem noe
      // annet — alltid når løypeleggeren bytter mellom Purple Pen og OCAD. Da
      // flyttes feltarbeidet over på de nye id-ene før løypa tas i bruk, slik at
      // avkryssinger, tildelinger og kommentarer følger posten og ikke navnet.
      //
      // Versjoner laget av feltrettelser her i appen har gjort dette alt, og
      // mer presist: de vet hvilke poster som fikk ny kode framfor å måtte lese
      // det ut av avstander. Det som står igjen til denne, er da ingenting.
      if (rev.kind === 'løype' && rev.id !== loaded.courseRev.id) {
        const { flyttet } = kobleOm(loaded.courseRev.event, rev.event)
        await db.flyttFeltdata(loaded.stored.id, flyttet)
      }

      // Gjennom samme kø som innstillingene, og oppå det som står lagret: peket
      // til den andre arten kan være flyttet av synkroniseringen siden
      // arrangementet ble lest inn, og skal ikke settes tilbake av dette.
      await endreArrangement(loaded.stored.id, (lagret) => ({
        courseRevId: rev.kind === 'løype' ? rev.id : lagret.courseRevId,
        mapRevId: rev.kind === 'kart' ? rev.id : lagret.mapRevId,
        controlCount:
          rev.kind === 'løype' ? rev.event.controls.length : lagret.controlCount,
      }))
      // Byttet er gjort her, og varselet om at laget har byttet har gjort sitt.
      setVersjonsvarsel(null)
      await openEvent(loaded.stored.id)
    },
    [loaded, openEvent, server, endreArrangement],
  )

  /**
   * .ppen-teksten slik Purple Pen kan bruke den: layouten lagt ut løype for
   * løype (lib/ppenLayout.ts) og SVG-bildene som PNG (lib/ppenBilder.ts).
   */
  const ppenForPurplePen = useCallback(
    async (tekst: string): Promise<string> => {
      let ut = tekst
      const paatrykk = paatrykkRef.current
      if (paatrykk) {
        try {
          const { ppenMedLayoutPerLøype } = await import('./lib/ppenLayout')
          ut = ppenMedLayoutPerLøype(tekst, {
            paatrykk,
            kartinfo: loaded?.stored.kartinfo,
            løpsdato: loaded?.stored.eventDate,
          })
        } catch (e) {
          console.warn('Layouten ble ikke lagt ut løype for løype', e)
        }
      }
      const { ppenMedOppgittLengde } = await import('./lib/ppenLengde')
      const { ppenTilPurplePen } = await import('./lib/ppenBilder')
      return ppenTilPurplePen(ppenMedOppgittLengde(ut))
    },
    [loaded?.stored.kartinfo, loaded?.stored.eventDate],
  )

  /**
   * En versjon som fil til nedlasting, under navnet eksporten gir den.
   */
  const filTilNedlasting = useCallback(
    async (r: Revision): Promise<{ blob: Blob; navn: string } | null> => {
      if (!loaded) return null
      // Et kart fra kartarkivet lastes ikke ned uten retten til det, heller
      // ikke av sikkerhetskopien. Se lib/kartfilrett.ts.
      if (erLåst(r)) return null
      const fil = await db.getRevisionFile(r)
      if (!fil) return null
      const navn = revisionFileName(
        r,
        loaded.stored,
        extensionOf(fil.name) || (r.kind === 'kart' ? '.ocd' : ''),
      )
      if (r.kind !== 'løype') return { blob: new Blob([fil.buffer]), navn }
      // Løypefila peker på kartet under navnet det lastes ned med, så Purple
      // Pen og OCAD finner det i samme mappe. Se lib/kartreferanse.ts.
      let buffer = fil.buffer
      const kart = loaded.revisions.find((k) => k.id === loaded.stored.mapRevId && k.kind === 'kart')
      if (kart) {
        const { medKartfil } = await import('./lib/kartreferanse')
        const kartnavn = revisionFileName(kart, loaded.stored, extensionOf(kart.fileName) || '.ocd')
        try {
          buffer = medKartfil(buffer, kartnavn, kart.fileName)
        } catch (e) {
          console.warn('Kartet ble ikke satt inn i løypefila', e)
        }
      }
      // Purple Pen leser ikke SVG-bilder: de blir PNG, se lib/ppenBilder.ts.
      // Layouten legges ut slik den står i hver løype, se lib/ppenLayout.ts.
      if (!isOcad(buffer)) {
        const tekst = await ppenForPurplePen(new TextDecoder().decode(buffer))
        return { blob: new Blob([tekst], { type: 'application/xml' }), navn }
      }
      return { blob: new Blob([buffer]), navn }
    },
    [loaded, ppenForPurplePen],
  )

  /**
   * Laster ned versjonene til nedlastingsmappa, under samme navn som i
   * eksporten. Brukes av sikkerhetskopien, se lib/sikkerhetskopi.ts.
   */
  const lastNedVersjoner = useCallback(
    async (revisjoner: Revision[]) => {
      if (!loaded) return
      for (const r of revisjoner) {
        const fil = await filTilNedlasting(r)
        if (!fil) continue
        lastNedFil(fil.blob, fil.navn)
        if (r.kind === 'kart') merkKartNedlastet(loaded.stored.id, r.id)
      }
    },
    [loaded, filTilNedlasting],
  )

  /**
   * En versjon appen nettopp har laget, lastes ned når brukeren har bedt om
   * det i Eksport. Kartet følger med løypa første gang. En nedlasting som
   * feiler, skal ikke felle lagringen: versjonen er lagret uansett.
   */
  const sikkerhetskopier = useCallback(
    async (ny: Revision) => {
      if (!loaded || !lastNedVedLagring()) return
      const kartId = ny.kind === 'kart' ? ny.id : loaded.stored.mapRevId
      const ider = filerÅLasteNed(ny, kartId, sistNedlastetKart(loaded.stored.id))
      const revisjoner = ider
        .map((id) => (id === ny.id ? ny : loaded.revisions.find((r) => r.id === id)))
        .filter((r): r is Revision => r !== undefined)
      try {
        await lastNedVersjoner(revisjoner)
      } catch (e) {
        console.warn('Sikkerhetskopien ble ikke lastet ned', e)
      }
    },
    [loaded, lastNedVersjoner],
  )

  /** Slår sikkerhetskopien av eller på. På laster ned filene som er i bruk nå. */
  const settSikkerhetskopi = useCallback(
    async (på: boolean) => {
      settLastNedVedLagring(på)
      if (!på || !loaded) return
      const kart = loaded.revisions.find((r) => r.id === loaded.stored.mapRevId)
      await lastNedVersjoner(kart ? [loaded.courseRev, kart] : [loaded.courseRev])
    },
    [loaded, lastNedVersjoner],
  )

  const leggTilLøypeversjon = useCallback(
    async (
      fileName: string,
      nyttEvent: EventData,
      buffer: ArrayBuffer,
      note?: string,
    ) => {
      if (!loaded) return
      const rev = await db.addCourseRevision(loaded.stored.id, {
        fileName,
        event: nyttEvent,
        buffer,
        by: signatur,
        note,
      })
      await byttRevisjon(rev.id)
    },
    [loaded, signatur, byttRevisjon],
  )

  const leggTilKartversjon = useCallback(
    async (
      fileName: string,
      buffer: ArrayBuffer,
      note?: string,
      raster?: Rasterplassering,
    ) => {
      if (!loaded) return
      const rev = await db.addMapRevision(loaded.stored.id, {
        fileName,
        buffer,
        raster,
        by: signatur,
        note,
      })
      await byttRevisjon(rev.id)
      // Et nytt kart fra karttegneren mangler gjerne det som er rettet i appen
      // på de gamle versjonene. Finnes det slike endringer, foreslås de med én gang.
      if (!raster) {
        const kart = [...loaded.revisions, rev].filter((r): r is MapRevision => r.kind === 'kart')
        if (kilderForFletting(kart, rev.id).length > 0) {
          // Det som lå ulagret på den forrige versjonen, er alt flyttet hit.
          setKartfletting({ utkast: kartkoblingRef.current?.utkast ?? null })
        }
      }
    },
    [loaded, signatur, byttRevisjon],
  )

  /**
   * Bytter ut en kartfil som ikke kunne leses, med en annen fil brukeren
   * velger. Den nye fila prøveleses før den lagres, så et arrangement ikke får
   * enda en versjon som ikke virker. Den blir en ny kartversjon, så den gamle
   * står igjen i versjonslista.
   */
  const erstattKartfil = useCallback(
    async (eventId: string, fil: File) => {
      const buffer = await fil.arrayBuffer()
      if (rasterformat(buffer)) {
        throw new Error(
          'Et bildekart må pekes ut i kartet før det kan brukes. Velg en OCAD- (.ocd) eller OpenOrienteering Mapper-fil (.omap/.xmap) her, og last opp bildet som en ny kartversjon etterpå.',
        )
      }
      const omap = omapFormat(buffer)
      if (omap === 'gammel') throw new Error(GAMMEL_OMAP_FEIL)
      const prøve = sjekkKart(
        omap === 'xml'
          ? await loadOmapMap(buffer.slice(0))
          : await loadOcadMap(buffer.slice(0)),
      )
      if (prøve.keptCount === 0) throw new Error('Kartfila er tom.')
      const rev = await db.addMapRevision(eventId, {
        fileName: fil.name,
        buffer,
        by: signatur,
        note: 'Erstattet en kartfil som ikke kunne åpnes.',
      })
      await endreArrangement(eventId, { mapRevId: rev.id })
      await openEvent(eventId)
    },
    [signatur, endreArrangement, openEvent],
  )

  // Et bildekart eller et OpenOrienteering Mapper-kart redigeres ikke ennå; da viser området oversikten.
  // Uten modulen Kartendringer er Kart bare oversikten (kalibrering, kartopplysninger …).
  const kanRedigereKart = Boolean(
    loaded && !loaded.mapData.bilder && loaded.mapData.format !== 'omap' && moduler.has('kart'),
  )
  useEffect(() => {
    if (område !== 'kart' || kartredigerer || !kanRedigereKart) return
    setKartredigerer(true)
    // Bare når man kommer til området.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [område])

  /** Åpner valget av endringer å overføre, med utkastet til kartversjonen som er i bruk. */
  const åpneKartfletting = useCallback(() => {
    setKartfletting({ utkast: kartkoblingRef.current?.utkast ?? null })
  }, [])

  /** De valgte endringene blir utkastet i kartredigereren, som åpnes på dem. */
  const flettInnKartendringer = useCallback(
    (utkast: Kartutkast, fra: Kartutkast | null) => {
      // Ett steg å angre, lagt på utkastet slik det er nå.
      kartkoblingRef.current?.gjør(utkast, undefined, fra ?? undefined)
      setKartfletting(null)
      setOmråde('kart')
      setKartredigerer(true)
    },
    [],
  )

  const hentGjeldendeKart = useCallback(async () => {
    if (!loaded) return undefined
    return (await db.getMap(loaded.stored.mapRevId))?.buffer
  }, [loaded])

  /**
   * Det siste grepet i et utkast, og et livstegn snart etter det, så de andre i
   * laget ser at det redigeres. Se lib/tilstede.ts og `useTilstede` under.
   */
  const sisteGrep = useRef<{ i: 'kart' | 'løyper'; tid: number } | null>(null)
  const tilstedePuls = useRef<() => void>(() => {})
  const merkGrep = useCallback((i: 'kart' | 'løyper') => {
    sisteGrep.current = { i, tid: Date.now() }
    tilstedePuls.current()
  }, [])

  merkGrepRef.current = merkGrep

  /**
   * Det redigerte kartet blir en ny kartversjon. Endringene følger versjonen,
   * med objektene slik de var før, så de kan dokumenteres for karttegneren.
   */
  const lagVersjonAvKart = useCallback(
    async (buffer: ArrayBuffer, endringer: Kartendringer, skrevet: Kartutkast) => {
      if (!loaded) return
      const gjeldende = loaded.revisions.find((r) => r.id === loaded.stored.mapRevId)
      // Et kart fra kartarkivet hos en som bare kan bruke det, ligger bare i
      // minnet (lib/kartfilrett.ts). En ny versjon av det må kunne hentes fra
      // løpet på serveren igjen, ellers er den borte neste gang appen åpnes.
      if (gjeldende && erLåst(gjeldende) && !loaded.stored.shareCode) {
        throw new Error(
          'Kartet er fra kartarkivet, og lagres ikke på enheten. Lagre løpet på serveren («Del med klubben» under Oppsett) før du lager en ny kartversjon av det.',
        )
      }
      const antall =
        endringer.nye.length + endringer.endret.length + endringer.slettet.length
      const rev = await db.addMapRevision(loaded.stored.id, {
        fileName: gjeldende?.fileName ?? 'kart.ocd',
        buffer,
        by: signatur,
        note: `Redigert i appen: ${antall} ${antall === 1 ? 'endring' : 'endringer'}`,
        endringer,
        // Samme kart, og samme farger: fargeoppsettene anbefalt for det gjelder fortsatt.
        ...(gjeldende?.kind === 'kart' && gjeldende.arkivkart ? { arkivkart: gjeldende.arkivkart } : {}),
      })
      // Alt i utkastet står nå i fila. Er det endret imens, flyttes det over på den
      // nye versjonen som ellers, og det som alt er med, faller bort.
      const kobling = kartkoblingRef.current
      kobling?.lagreNå()
      if (kobling?.utkast === skrevet) {
        await db.skrivUtkast('kartutkast', loaded.stored.id, loaded.stored.mapRevId, null)
      }
      await sikkerhetskopier(rev)
      await byttRevisjon(rev.id)
    },
    [loaded, signatur, byttRevisjon, sikkerhetskopier],
  )

  /**
   * Skriver de plukkede feltrettelsene inn i løypefila som en ny versjon.
   *
   * En versjon er alltid en fil. Enten kommer den utenfra — løypeleggeren laster
   * opp en ny .ppen eller .ocd — eller den lages her, ved at rettelsene skrives
   * inn i den fila versjonen som gjelder ble lastet opp som. Alternativet, en
   * versjon som bare finnes som tolket løype inni appen, ville delt arrangementet
   * i to: løypa appen viser, og fila kartene trykkes fra. Derfor er dette den
   * eneste veien til en versjon uten opplasting, og den krever at originalfila
   * ligger på enheten.
   *
   * `valgte` er postene løypeleggeren har plukket. De som ikke er med, blir
   * stående som rettelser på statusen — de er ikke forkastet, bare ikke tatt inn
   * i denne versjonen.
   *
   * Rettelsene som blir med, blir også stående på statusen framfor å bli slettet:
   * en annen i laget kan fortsatt ha den gamle løypa, og statusen er det eneste
   * som når fram med én gang. De peker nå på samme sted som løypa selv, og regnes
   * derfor ikke lenger som en endring, se `erFlyttet` i control.ts.
   *
   * Det som kommer tilbake, er merknadene fra skrivingen: de rettelsene fila ikke
   * kunne uttrykke, og som løypeleggeren må gjøre for hånd. Tom liste betyr at
   * alt kom med.
   */
  const lagVersjonAvEndringer = useCallback(
    async (
      valgte: ReadonlySet<string>,
      note: string | undefined,
      løsKommentarer: boolean,
    ): Promise<string[]> => {
      if (!loaded) return []

      const original = await db.getCourseFile(loaded.courseRev.id)
      if (!original) {
        throw new Error(
          'Løypefila til versjonen som er i bruk ligger ikke på enheten, så ' +
            'rettelsene kan ikke skrives inn i den. Last opp løypefila på nytt ' +
            'nedenfor — da blir den en versjon, og rettelsene kan skrives inn i ' +
            'den etterpå.',
        )
      }

      // Utvalget gjøres på statusene, så både fila og den tolkede løypa ser
      // nøyaktig de samme rettelsene, se `bareValgte` i lib/commit.ts.
      const utvalg = bareValgte(statuses, valgte)
      const { postendringer, skrivTilbake } = await import('./lib/tilbakeskriving')
      const { buffer, merknader, event } = await skrivTilbake(
        original.buffer,
        postendringer(loaded.courseRev.event, utvalg),
      )

      const rev = await db.addCourseRevision(loaded.stored.id, {
        // Filnavnet arves fra versjonen rettelsene ble skrevet inn i: det er
        // samme fil, med noen koordinater og koder rettet.
        fileName: loaded.courseRev.fileName,
        // Løypa leses ut av fila som nettopp ble skrevet, framfor å bygges av
        // det rettelsene var ment å gjøre. Da kan versjonen ikke si noe annet
        // enn fila løypene trykkes fra, heller ikke der skrivingen måtte gi opp
        // en kolonne eller en kode — se `Tilbakeskrevet` i lib/tilbakeskriving.ts.
        event,
        buffer,
        by: signatur,
        note,
        source: 'app',
      })

      // En post som fikk ny kode, heter noe nytt i OCAD — der er koden alt
      // posten har å hete seg. Feltarbeidet må derfor flyttes over på det nye
      // navnet, ellers ville akkurat den posten mistet avkryssingene sine av at
      // koden ble rettet. Postene pares mot løypa slik vi ventet at fila skulle
      // bli: de som faktisk ble skrevet står da på nøyaktig samme sted i begge,
      // og de rettelsene fila ikke kunne ta beholder den gamle koden og pares
      // på den. Se `kobleOm` i lib/revisions.ts.
      //
      // Går etter at versjonen er lagret, slik at en feil underveis etterlater
      // en ubrukt versjon framfor feltarbeid på et navn ingen løype har.
      const { flyttet } = kobleOm(
        medFeltendringer(loaded.courseRev.event, utvalg),
        event,
      )
      await db.flyttFeltdata(loaded.stored.id, flyttet)
      if (løsKommentarer) {
        const nå = new Date().toISOString()
        // Bare kommentarene. Et notat er ingen oppgave, og har ingenting å bli
        // løst av — se lib/annotations.ts.
        for (const a of annotations.filter(erÅpen)) {
          await db.putAnnotation(medEndring(a, { status: 'løst' }, nå))
        }
        setAnnotations(await db.listAnnotations(loaded.stored.id))
      }

      await sikkerhetskopier(rev)
      await byttRevisjon(rev.id)
      return merknader
    },
    [loaded, statuses, signatur, annotations, byttRevisjon, sikkerhetskopier],
  )

  /**
   * Åpner løypeleggeren.
   *
   * Utkastet skrives til slutt inn i løypefila, så fila må ligge på enheten.
   * En OCAD-fil åpnes også: det OCAD kan ta imot, patches inn i den, og det
   * den ikke kan, gjør løypa om til Purple Pen-format når den lagres — se
   * lib/ocadKonvertering.ts og `ocadVarsel`.
   */
  const åpneLøypelegger = useCallback(async () => {
    if (!loaded) return
    // Koden hentes mens kartet leses, ikke etterpå. En feil her kommer igjen,
    // og tas av `lazyNamed`, når løypeleggeren skal vises.
    hentLoypelegger().catch(() => {})
    try {
      const original = await db.getCourseFile(loaded.courseRev.id)
      if (!original) {
        throw new Error(
          'Løypefila til versjonen som er i bruk ligger ikke på enheten. Last ' +
            'den opp på nytt under Versjoner, så kan løypene legges her.',
        )
      }
      const basis = loaded.courseRev.event
      const kropp = loaded.stored.kartkropp ?? null
      let mapData = loaded.mapData
      // Et bildekart klippes aldri, så det som alt er lest er hele kartet.
      // Er arbeidsområdet satt, gjenbrukes det allerede klippede hovedkartet
      // dersom det er lest med samme utsnitt; ellers leses det som trengs.
      const igjen = løypekartIgjen.current
      løypekartIgjen.current = null
      if (
        igjen &&
        igjen.mapRevId === loaded.stored.mapRevId &&
        sammeKartkropp(igjen.kropp ?? null, kropp)
      ) {
        mapData = igjen.mapData
      } else if (!mapData.bilder) {
        const lest = loaded.kartLestMed ?? null
        const skalLese = kropp
          ? lest === 'hele' || !sammeKartkropp(lest, kropp)
          : Boolean(clipFor(basis, null)) && lest !== 'hele'
        if (skalLese) {
          setVersjonsframdrift({
            steg: kropp ? 'Leser kartet …' : 'Leser hele kartet …',
            andel: null,
          })
          try {
            mapData = await lesKart(
              loaded.stored.mapRevId,
              kropp ? { ...kropp, marginM: 0 } : undefined,
            )
          } finally {
            setVersjonsframdrift(null)
          }
        }
      }

      // Et påbegynt utkast tas opp igjen, så lenge det bygger på versjonen som
      // gjelder. Er løypa byttet ut i mellomtiden, er det utkast til noe annet,
      // og ligger på den versjonen (se `andreLøypeutkast`).
      const lagret = await db.lesUtkast<Løypeutkast>('løypeutkast', loaded.stored.id, loaded.courseRev.id)
      // Lengdene måles på nytt: utkastet kan være lagret før målingen ble endret.
      let start = lagret ? { ...lagret, event: medLengder(lagret.event) } : startUtkast(basis)
      // En fil uten poster er et utkast fra klasseplanen eller en helt ny fil,
      // og målestokken i den er en gjetning. Kartet vet den riktige.
      const kartmålestokk = mapData.crs.scale
      if (
        basis.controls.length === 0 &&
        kartmålestokk &&
        start.event.mapScale !== kartmålestokk
      ) {
        start = {
          ...start,
          event: {
            ...start.event,
            mapScale: kartmålestokk,
            printScale: kartmålestokk,
            // Normen i en tom fil er like mye en gjetning som målestokken.
            kartnorm: normForMålestokk(kartmålestokk),
          },
        }
      }
      setSelectedId(null)
      // På en telefon deler fanene kartet (components/DeltKart.tsx), og da må de
      // vise den samme innlesingen. Det holder også én av dem i minnet, og ikke
      // både hele kartet og biten rundt postene.
      if (!bredSkjerm && mapData !== loaded.mapData) {
        deltHele.current = kropp ? null : loaded.stored.mapRevId
        setLoaded((f) =>
          f?.stored.id === loaded.stored.id && f.stored.mapRevId === loaded.stored.mapRevId
            ? { ...f, mapData, kartLestMed: kropp ?? 'hele' }
            : f,
        )
      }
      setLøypelegger({ mapData, start, rev: loaded.courseRev.id, kroppLest: kropp })
    } catch (err) {
      // Feilfeltet vises bare før et arrangement er åpnet. Linja under
      // toppbaren står der nå, og knappen i den fører til Versjoner — som er
      // stedet de fleste av disse feilene rettes.
      setVersjonsvarsel(err instanceof Error ? err.message : String(err))
    }
  }, [loaded, bredSkjerm])

  /**
   * Hovedkartet leses inn på nytt når utsnittet er endret i løypeleggeren.
   *
   * Det venter til man går ut av løypeleggeren: der vises hele kartet uansett,
   * og en mobil skal ikke måtte holde tre utgaver av kartet i minnet på én gang.
   * Et bildekart klippes ikke, og dekkes bare til i visningen.
   */
  const leserUtsnitt = useRef(false)
  /** Kartversjonen som er lest i sin helhet til løypeleggeren på en telefon, og deles med Poster. */
  const deltHele = useRef<string | null>(null)
  // Utsnittet til eksporten skal kunne dras utover postene. Med et
  // arbeidsområde er det kartet, og da er det alt lest.
  const utsnittIHele = setterUtsnitt && område === 'eksport' && !loaded?.stored.kartkropp
  useEffect(() => {
    const iRedigerer = (område === 'løyper' || område === 'layout') && Boolean(løypelegger)
    if (!loaded || iRedigerer || kalibrererHele || beskjærer || utsnittIHele || leserUtsnitt.current) return
    if (loaded.mapData.bilder) return
    const kropp = loaded.stored.kartkropp ?? null
    const lest = loaded.kartLestMed ?? null
    if (lest !== 'hele' && sammeKartkropp(lest, kropp)) return
    if (!bredSkjerm && !kropp && deltHele.current === loaded.stored.mapRevId) return
    const id = loaded.stored.id
    leserUtsnitt.current = true
    setVersjonsframdrift({ steg: 'Leser kartet …', andel: null })
    lesKart(loaded.stored.mapRevId, clipFor(loaded.courseRev.event, kropp))
      .then((mapData) =>
        setLoaded((f) =>
          f?.stored.id === id ? { ...f, mapData, kartLestMed: kropp } : f,
        ),
      )
      .catch((err) => {
        // Kartet som alt er lest, står; utsnittet dekker resten til i
        // visningen. Ellers ville et nytt forsøk startet ved hver endring.
        setLoaded((f) => (f?.stored.id === id ? { ...f, kartLestMed: kropp } : f))
        setVersjonsvarsel(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        leserUtsnitt.current = false
        setVersjonsframdrift(null)
      })
  }, [loaded, løypelegger, område, kalibrererHele, beskjærer, utsnittIHele, bredSkjerm])

  // Når arbeidsområdet (`kartkropp`) endres mens løypeleggeren står i live i
  // bakgrunnen, oppdateres kartdataene dens til det nye utsnittet (eller hele
  // kartet om beskjæringen ble fjernet).
  const leserLøypeUtsnitt = useRef(false)
  useEffect(() => {
    if (!loaded || !løypelegger || beskjærer || leserLøypeUtsnitt.current) return
    if (løypelegger.mapData.bilder) return
    const kropp = loaded.stored.kartkropp ?? null
    if (sammeKartkropp(løypelegger.kroppLest, kropp)) return
    if (kropp && loaded.kartLestMed !== 'hele' && sammeKartkropp(loaded.kartLestMed, kropp)) {
      setLøypelegger((l) => (l ? { ...l, mapData: loaded.mapData, kroppLest: kropp } : null))
      return
    }
    const id = loaded.stored.id
    leserLøypeUtsnitt.current = true
    lesKart(loaded.stored.mapRevId, kropp ? { ...kropp, marginM: 0 } : undefined)
      .then((mapData) => {
        if (åpentId.current !== id) return
        setLøypelegger((l) => (l ? { ...l, mapData, kroppLest: kropp } : null))
      })
      .catch(() => {
        setLøypelegger((l) => (l ? { ...l, kroppLest: kropp } : null))
      })
      .finally(() => {
        leserLøypeUtsnitt.current = false
      })
  }, [loaded, løypelegger, beskjærer])

  /**
   * Hele kartet mens det kalibreres.
   *
   * Hovedkartet er klippet til postene, og da ligger alle kalibreringspunktene
   * man kan velge, tett. Punkter tett i tett bestemmer dreiningen dårlig: to
   * meters feil over hundre meter er en grad, og en grad er 17 meter per
   * kilometer i andre enden av kartet. Kalibreringen trenger punkter i hver
   * sin ende av kartet, så da leses hele kartet — og utsnittet over leser det
   * klippede inn igjen når kalibreringen er ferdig.
   */
  useEffect(() => {
    // Beskjæringen trenger også hele kartet: utsnittet skal kunne dras utover.
    if (!loaded || !(kalibrererHele || beskjærer || utsnittIHele) || leserUtsnitt.current) return
    if (loaded.mapData.bilder || loaded.kartLestMed === 'hele') return
    // Uten noe å klippe til er det hele kartet som alt er lest.
    if (!clipFor(loaded.courseRev.event, loaded.stored.kartkropp)) return
    const id = loaded.stored.id
    leserUtsnitt.current = true
    setVersjonsframdrift({ steg: 'Leser hele kartet …', andel: null })
    lesKart(loaded.stored.mapRevId, undefined)
      .then((mapData) =>
        setLoaded((f) =>
          f?.stored.id === id ? { ...f, mapData, kartLestMed: 'hele' } : f,
        ),
      )
      .catch((err) => {
        // Det klippede kartet står, og kalibreringen kan gjøres i det.
        setLoaded((f) => (f?.stored.id === id ? { ...f, kartLestMed: 'hele' } : f))
        setVersjonsvarsel(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        leserUtsnitt.current = false
        setVersjonsframdrift(null)
      })
  }, [loaded, kalibrererHele, beskjærer, utsnittIHele])

  /*
   * Fanen «Løyper» er løypeleggeren: den åpnes når man går dit. Kan den ikke
   * åpnes (løypefila mangler), viser området oversikten
   * med løypeversjonene og rapportene. På en bred skjerm står løypeleggeren i
   * live når man går til et annet område, så angre-historikken overlever; en
   * telefon slipper den, og utkastet er lagret for hvert grep. Etter at en
   * versjon er lagret i den, åpnes den på nytt med den nye versjonen som
   * utgangspunkt. Et åpent utkast byttes ikke ut om en annen versjon kommer
   * inn fra laget imens.
   */
  const åpneLøypeleggerRef = useRef(åpneLøypelegger)
  åpneLøypeleggerRef.current = åpneLøypelegger
  const gjenåpneLøypelegger = useRef(false)
  const løyperevisjon = loaded?.courseRev.id
  const åpneLøyper = useCallback((mål: 'løyper' | 'layout' = 'løyper') => {
    setÅpnerModus(mål)
    void åpneLøypeleggerRef.current().finally(() => setÅpnerModus(null))
  }, [])
  useEffect(() => {
    if (område === 'løyper' || område === 'layout') return
    gjenåpneLøypelegger.current = false
    if (!bredSkjerm && løypelegger) {
      setLøypelegger(null)
      setÅpneOppsett(0)
    }
  }, [område, bredSkjerm, løypelegger])
  useEffect(() => {
    if (!gjenåpneLøypelegger.current || (område !== 'løyper' && område !== 'layout')) return
    gjenåpneLøypelegger.current = false
    åpneLøyper(område)
    // Bare når versjonen byttes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [løyperevisjon])

  /** Til området Løyper, med løypeleggeren åpen. */
  const gåTilLøypeleggeren = useCallback(() => {
    // Byttet av område åpner den; står man der alt, må det gjøres her.
    if (område !== 'løyper') setOmråde('løyper')
    else if (!løypelegger) åpneLøyper('løyper')
  }, [område, løypelegger, åpneLøyper])

  const løypeleggerRev = useRef<string | null>(null)
  løypeleggerRev.current = løypelegger?.rev ?? null
  /** Det siste utkastet fra løypeleggeren, før det er skrevet til basen. Til «Send til kartarkivet». */
  const sisteLøypeutkast = useRef<{ eventId: string; rev: string; utkast: Løypeutkast | null } | null>(null)
  const lagreLøypeutkast = useCallback(
    (utkast: Løypeutkast | null) => {
      if (!loaded) return
      // Kom det en ny versjon mens løypeleggeren sto åpen, hører utkastet
      // fortsatt til den det ble laget på.
      const basis = løypeleggerRev.current ?? loaded.courseRev.id
      sisteLøypeutkast.current = { eventId: loaded.stored.id, rev: basis, utkast }
      merkGrep('løyper')
      void db.skrivUtkast('løypeutkast', loaded.stored.id, basis, utkast)
      // Første grep en OCAD-fil ikke kan ta imot, gir en advarsel — én gang
      // per arrangement. Se lib/ocadKonvertering.ts.
      const id = loaded.stored.id
      const rev = loaded.courseRev
      if (
        !utkast ||
        ocadVarslet.current.has(id) ||
        kildeformat(rev.event, rev.fileName) !== 'ocad' ||
        konvertering.kanLagresIOcad(rev.event, utkast.event)
      ) {
        return
      }
      ocadVarslet.current.add(id)
      void db.getMeta<boolean>(`ocadvarsel:${id}`).then((sett) => {
        if (sett) return
        void db.setMeta(`ocadvarsel:${id}`, true)
        setOcadVarsel(utkast)
      })
    },
    [loaded, merkGrep],
  )

  // Leses på nytt når man går ut av løypeleggeren, og når en annen versjon tas
  // i bruk: et utkast til en eldre versjon er utkast til noe annet.
  const utkastArrangement = loaded?.stored.id
  const utkastBasis = loaded?.courseRev
  useEffect(() => {
    const iRedigerer = (område === 'løyper' || område === 'layout') && Boolean(løypelegger)
    if (!utkastArrangement || !utkastBasis || iRedigerer) return
    let aktiv = true
    void db
      .lesUtkast<Løypeutkast>('løypeutkast', utkastArrangement, utkastBasis.id)
      .then((utkast) => {
        if (aktiv) setUtkastVenter(utkast !== null && erEndret(utkastBasis.event, utkast.event))
      })
    return () => {
      aktiv = false
    }
  }, [utkastArrangement, utkastBasis, løypelegger, område])

  /** Leser løypeutkastene som ligger på andre versjoner enn den i bruk. */
  const lesAndreLøypeutkast = useCallback(async () => {
    if (!utkastArrangement || !utkastBasis) return []
    const ut: { rev: CourseRevision; utkast: Løypeutkast }[] = []
    for (const u of await db.lesAlleUtkast<Løypeutkast>('løypeutkast', utkastArrangement)) {
      if (u.rev === utkastBasis.id) continue
      const rev = await db.getCourseRevision(u.rev)
      if (rev && erEndret(rev.event, u.utkast.event)) ut.push({ rev, utkast: u.utkast })
    }
    return ut
  }, [utkastArrangement, utkastBasis])
  useEffect(() => {
    let aktiv = true
    void lesAndreLøypeutkast().then((andre) => {
      if (aktiv) setAndreLøypeutkast((før) => (før.length === 0 && andre.length === 0 ? før : andre))
    })
    return () => {
      aktiv = false
    }
  }, [lesAndreLøypeutkast, løypelegger])

  // En ny løypeversjon fra laget mens løypeleggeren står åpen: er ingenting
  // endret i den, åpnes den på nytt med den nye versjonen. Ellers ville den
  // vist løypene slik de var, som om det var brukeren som hadde satt dem tilbake.
  const leggerRev = løypelegger?.rev
  useEffect(() => {
    if (!utkastArrangement || !utkastBasis || !leggerRev || leggerRev === utkastBasis.id) return
    let aktiv = true
    void Promise.all([
      db.getCourseRevision(leggerRev),
      db.lesUtkast<Løypeutkast>('løypeutkast', utkastArrangement, leggerRev),
    ]).then(([rev, utkast]) => {
      if (!aktiv || (rev && utkast && erEndret(rev.event, utkast.event))) return
      setLøypelegger(null)
      if (område === 'løyper' || område === 'layout') åpneLøyper(område)
    })
    return () => {
      aktiv = false
    }
    // Bare når versjonen byttes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leggerRev, utkastBasis?.id, utkastArrangement])

  /**
   * Tar opp igjen et utkast som ligger på en annen løypeversjon, ved å ta i
   * bruk versjonen det ble laget på. Det er bare et bytte på denne enheten:
   * laget har fortsatt den nye til utkastet blir lagret.
   */
  const taOppLøypeutkast = useCallback(
    async (rev: CourseRevision) => {
      setLøypelegger(null)
      gjenåpneLøypelegger.current = område === 'løyper' || område === 'layout'
      await byttRevisjon(rev.id)
      if (!gjenåpneLøypelegger.current) setOmråde('løyper')
    },
    [område, byttRevisjon],
  )
  const forkastLøypeutkast = useCallback(
    async (rev: CourseRevision) => {
      if (!utkastArrangement) return
      if (!window.confirm(`Forkaste det ulagrede løypeutkastet ditt fra v${rev.n}? Det kan ikke angres.`)) return
      await db.skrivUtkast('løypeutkast', utkastArrangement, rev.id, null)
      setAndreLøypeutkast(await lesAndreLøypeutkast())
    },
    [utkastArrangement, lesAndreLøypeutkast],
  )

  const slettRevisjon = useCallback(
    async (revisjonId: string) => {
      const eventId = loaded?.stored.id
      if (!eventId) return
      await db.deleteRevision(revisjonId)
      const [revisions, nedlastbare] = await Promise.all([
        db.listRevisions(eventId),
        db.listDownloadable(eventId),
      ])
      setLoaded((f) =>
        f?.stored.id === eventId ? { ...f, revisions, nedlastbare } : f,
      )
    },
    [loaded?.stored.id],
  )

  /**
   * Laster ned en versjon slik den ble lastet opp.
   *
   * Filnavnet bygges av løpsdato, løpsnavn, hva slags fil og versjonsnummer, så
   * filene sorterer seg selv kronologisk og to utgaver av samme løype ikke
   * overskriver hverandre i nedlastingsmappa.
   */
  const lastNed = useCallback(
    async (revisjonId: string) => {
      if (!loaded) return
      const revisjon = loaded.revisions.find((r) => r.id === revisjonId)
      if (!revisjon) return

      if (erLåst(revisjon)) {
        throw new Error('Kartet er fra kartarkivet, og du har bare tilgang til å bruke det, ikke til å laste ned kartfila.')
      }
      const fil = await filTilNedlasting(revisjon)
      if (!fil) throw new Error('Denne versjonen har ingen fil å laste ned.')
      lastNedFil(fil.blob, fil.navn)
    },
    [loaded, filTilNedlasting],
  )

  /**
   * Løypene som en ny OCAD-løypefil (OCAD 2018 eller 9), uansett hvor de ble lagt. Se
   * lib/ocadNyLoypefil.ts.
   */
  const lastNedSomOcad = useCallback(async (versjon: 9 | 2018) => {
    if (!loaded) return
    const kart = loaded.revisions.find((k) => k.id === loaded.stored.mapRevId && k.kind === 'kart')
    const kartnavn = kart
      ? revisionFileName(kart, loaded.stored, extensionOf(kart.fileName) || '.ocd')
      : undefined
    const [{ lagOcadLøypefil }, { default: malUrl }] = await Promise.all([
      import('./lib/ocadNyLoypefil'),
      versjon === 9
        ? import('./assets/ocad9-loypemal.ocd?url')
        : import('./assets/ocad2018-loypemal.ocd?url'),
    ])
    const svar = await fetch(malUrl)
    if (!svar.ok) throw new Error('Fant ikke malen for OCAD-løypefila.')
    // Kartfila gir georefereringen, så løypefila og kartet ligger likt i OCAD.
    const kartfil = kart ? await db.getRevisionFile(kart) : undefined
    const ut = await lagOcadLøypefil(
      await svar.arrayBuffer(),
      medArrangementsnavn(loaded.courseRev.event, loaded.stored.title),
      kartnavn,
      kartfil?.buffer,
    )
    lastNedFil(new Blob([ut.buffer]), revisionFileName(loaded.courseRev, loaded.stored, '.ocd'))
    return ut.merknader
  }, [loaded])

  /** OCAD-løypefila som Purple Pen-fil, med kartet i bruk som bakgrunn. */
  const løyperSomPurplePen = useCallback(async () => {
    if (!loaded) throw new Error('Arrangementet er ikke åpnet.')
    const kart = loaded.revisions.find((k) => k.id === loaded.stored.mapRevId && k.kind === 'kart')
    const kartnavn = kart
      ? revisionFileName(kart, loaded.stored, extensionOf(kart.fileName) || '.ocd')
      : undefined
    const ppen = konvertering.tilPurplePen(medArrangementsnavn(loaded.courseRev.event, loaded.stored.title), kartnavn)
    return { blob: new Blob([await ppenForPurplePen(ppen.text)], { type: 'application/xml' }), merknader: ppen.merknader }
  }, [loaded, ppenForPurplePen])
  const lastNedSomPurplePen = useCallback(async () => {
    if (!loaded) return
    const ppen = await løyperSomPurplePen()
    lastNedFil(ppen.blob, revisionFileName(loaded.courseRev, loaded.stored, '.ppen'))
    return ppen.merknader
  }, [loaded, løyperSomPurplePen])

  /**
   * Løypefila og kartfila som er i bruk nå, i den rekkefølgen de skal stå i
   * eksporten: løypa først, fordi det er den som skiftes ut oftest.
   *
   * Kartrevisjonen slås opp framfor å ligge ferdig i `loaded`, siden den bare
   * trengs de to stedene hele fila skal ut av appen — her og ved deling.
   */
  // Kartversjonene fra kartarkivet brukeren bare kan bruke: ingen «Last ned».
  const kartfilrett = useKartfilrett()
  const låsteKart = useMemo(
    () => låsteVersjoner(loaded?.revisions ?? [], kartfilrett),
    [loaded?.revisions, kartfilrett],
  )

  const gjeldendeFiler = useMemo<Revision[]>(() => {
    if (!loaded) return []
    const kart = loaded.revisions.find(
      (r) => r.id === loaded.stored.mapRevId && r.kind === 'kart',
    )
    return kart ? [loaded.courseRev, kart] : [loaded.courseRev]
  }, [loaded])


  // --- Nivået i arrangementet ---
  //
  // Avgjør hva som tilbys, se `lib/minTilgang.ts`. Det som føres i felt —
  // status, kommentarer, oppgaver, vedlegg, posisjon og spor — krever `felt`
  // på serveren (`KREVER` i `server/src/api.ts`). Den som bare har innsyn,
  // skal derfor ikke kunne føre det på enheten heller: det ville blitt
  // liggende der, usendt, og sett ut som arbeid laget hadde fått.
  //
  // To lag med vilje: grensesnittet tilbyr det ikke (`bareLes` i panelene),
  // og funksjonene under skriver ikke om noe likevel skulle slippe gjennom —
  // en hurtigtast, eller en knapp som kommer til senere.
  const { tilgang, kan, hentPåNytt: hentTilgangPåNytt } = useMinTilgang(
    server,
    loaded?.stored.id,
    loaded?.stored.shareCode,
    innlogget?.id,
  )
  const kanFøre = kan('felt')
  /**
   * Inne med en lenke til enkelte løyper, se `lib/gjestelenke.ts`. Serveren
   * siler alt den sender, så det som ligger på enheten, er alt bare løypene i
   * lenka. Det appen gjør, er å la være å tilby det en gjest ikke får sendt:
   * oppgaver, posisjon og spor, klokka, delingen og tilgangene.
   */
  const gjest = tilgang?.gjest ?? null
  /**
   * Gjesten fra «Se sporene»: appen er bare avspillingen av sporene i løpet,
   * uten faner, meny eller postpanel. Nøkkelen i fanen avgjør før tilgangen er
   * hentet, så hele appen ikke blinker forbi.
   */
  const avspillingsside =
    Boolean(loaded) &&
    (Boolean(lopKartKode) || loaded?.stored.avspilling === true || gjest?.løp === true)
  /**
   * «Som publikum» i Spor: den samme visningen som `avspillingsside`, lagt
   * over appen (så redigererne og angre-historikken står), med sporene
   * publikum ser: bare de i klokkeløpet (`publikumsløp`).
   */
  const forhåndsvisPublikum = somPublikum && område === 'spor' && !avspillingsside
  /** Avspillingen slik løperne og publikum ser den: på ekte, eller forhåndsvist. */
  const publikumsvisning = avspillingsside || forhåndsvisPublikum
  /** Oppgaver og posisjon er lagets, ikke en gjests. */
  const kanFøreForLaget = kanFøre && !gjest

  // --- Oppgaver laget gir hverandre ---

  const lagreOppgave = useCallback(
    async (oppgave: Oppgave) => {
      if (!kanFøreForLaget) return
      await db.putOppgave(oppgave)
      setOppgaver(await db.listOppgaver(oppgave.eventId))
    },
    [kanFøreForLaget],
  )

  const nyOppgave = useCallback(
    (
      trinn: ControlState,
      tekst: string,
      /** Avgrensningen, se `Oppgave.post` og `Oppgave.tagg`. */
      avgrenset: { post?: string; tagg?: string } = {},
    ) => {
      if (!loaded) return
      void lagreOppgave({
        id: crypto.randomUUID(),
        eventId: loaded.stored.id,
        trinn,
        tekst,
        ...(avgrenset.post ? { post: avgrenset.post } : {}),
        ...(avgrenset.tagg ? { tagg: avgrenset.tagg } : {}),
        n: nesteN(oppgaver, trinn),
        by: signatur,
        at: new Date().toISOString(),
      })
    },
    [loaded, oppgaver, signatur, lagreOppgave],
  )

  /**
   * Skriver om en oppgave.
   *
   * `by` blir stående på den som skrev den. Det er ikke en forglemmelse: lista
   * er noe løypeleggeren ber laget om, og et navn som byttet hver gang noen
   * rettet en skrivefeil ville gjort den kilden umulig å se.
   */
  const endreOppgave = useCallback(
    (oppgave: Oppgave, tekst: string) => {
      void lagreOppgave({ ...oppgave, tekst, at: new Date().toISOString() })
    },
    [lagreOppgave],
  )

  const fjernOppgave = useCallback(
    async (id: string) => {
      if (!loaded || !kanFøreForLaget) return
      await db.deleteOppgave(id)
      setOppgaver(await db.listOppgaver(loaded.stored.id))
    },
    [loaded, kanFøreForLaget],
  )

  // --- Kommentarer i kartet ---

  const lagreKommentar = useCallback(
    async (annotation: Annotation) => {
      if (!kanFøre) return
      await db.putAnnotation(annotation)
      setAnnotations(await db.listAnnotations(annotation.eventId))
    },
    [kanFøre],
  )

  /**
   * Lager et utkast der brukeren trykket. Det lagres først når det har fått
   * tekst — en tom lapp i kartet er bare en gul flekk ingen tør fjerne.
   */
  const startKommentar = useCallback(
    (geometry: AnnotationGeometry) => {
      if (!loaded || !kanFøre) return
      setUtkast({
        id: crypto.randomUUID(),
        eventId: loaded.stored.id,
        geometry,
        text: '',
        // Det man tegner i kartet er noe man vil ha svar på. Et notat hører til
        // en post, og skrives i postpanelet, se `nyLapp`.
        type: 'kommentar',
        // Er en post valgt når kommentaren settes, handler den nesten alltid
        // om den posten. Koblingen vises i panelet.
        controlId: selectedId ?? undefined,
        revisionId: loaded.courseRev.id,
        kartRevisionId: loaded.stored.mapRevId,
        by: signatur,
        at: new Date().toISOString(),
        status: 'åpen',
        replies: [],
      })
      setValgtKommentar(null)
      setTegnemodus(null)
      setPilStart(null)
    },
    [loaded, selectedId, signatur, kanFøre],
  )

  /** Et trykk i kartet mens en kommentar tegnes. */
  const tegnetrykk = useCallback(
    (x: number, y: number) => {
      if (tegnemodus === 'lapp') {
        startKommentar({ kind: 'lapp', at: { x, y } })
        return
      }
      // Pila settes med to trykk framfor å dras: et dratt fingertrykk flytter
      // kartet, og da ville pila blitt en kamp mot panoreringen.
      if (!pilStart) {
        setPilStart({ x, y })
        return
      }
      startKommentar({ kind: 'pil', from: pilStart, to: { x, y } })
    },
    [tegnemodus, pilStart, startKommentar],
  )

  const endreKommentar = useCallback(
    async (id: string, endring: (a: Annotation) => Annotation, velg = true) => {
      const gjeldende =
        utkast?.id === id ? utkast : annotations.find((a) => a.id === id)
      if (!gjeldende) return
      // Stemples på nytt: det er tidspunktet synkroniseringen går etter, og en
      // endring som ikke flytter det, kommer aldri fram til laget. Se
      // `medEndring` i lib/annotations.ts.
      const neste = medEndring(
        gjeldende,
        endring(gjeldende),
        new Date().toISOString(),
      )
      setUtkast(null)
      await lagreKommentar(neste)
      if (velg) setValgtKommentar(neste.id)
    },
    [annotations, utkast, lagreKommentar],
  )

  const slettKommentar = useCallback(
    async (id: string) => {
      // Et utkast finnes bare i minnet, og skal ikke innom basen for å dø.
      if (utkast?.id === id) setUtkast(null)
      else {
        if (!kanFøre) return
        await db.deleteAnnotation(id)
        if (loaded) setAnnotations(await db.listAnnotations(loaded.stored.id))
      }
      setValgtKommentar(null)
    },
    [loaded, utkast, kanFøre],
  )

  // --- Deling med laget ---
  //
  // Det finnes alltid en server å peke på — den appen kom fra, om ikke annet —
  // så adapteren er alltid ekte. At den ikke brukes uten en delingsnøkkel, er
  // det `kjørSynk` sørger for.
  //
  // Den som bare har innsyn, sender ingenting, se `kanFøre` lenger opp.
  const adapter = useMemo(() => {
    const full = serverAdapter(server)
    // En kontrollør med gjestelenke sender status og kommentarer, men ikke
    // oppgaver eller kalibrering: serveren tar ikke imot dem fra en gjest.
    if (kanFøre && gjest) {
      return { ...full, pushOppgaver: undefined, pushGeoref: undefined }
    }
    if (kanFøre) return full
    // Den som bare har innsyn, henter og sender ingenting: serveren ville
    // avvist det, og en synk som feiler på sendingen, kommer aldri til
    // hentingen. Det som likevel er ført på enheten, blir stående i utboksen.
    return {
      ...full,
      push: undefined,
      pushAnnotations: undefined,
      pushOppgaver: undefined,
      pushVedlegg: undefined,
      pushGeoref: undefined,
    }
  }, [server, kanFøre, gjest])

  /** Et kart uten løp, se `StoredEvent.kartprosjekt`. */
  const kartprosjekt = Boolean(loaded?.stored.kartprosjekt)
  /** En engangsløype til kartarkivet, se `StoredEvent.engangsløype`. Den deles aldri. */
  const engangs = Boolean(loaded?.stored.engangsløype)
  const harPoster = moduler.has('poster')
  const harLøyper = moduler.has('løyper')
  // Den som mister retten mens et område står åpent — eller åpner et
  // arrangement med lavere nivå enn det forrige — skal ikke bli stående i det.
  const harTilgangssvar = !loaded?.stored.shareCode || tilgang !== null
  useEffect(() => {
    if (harTilgangssvar && !kan('løyper') && løypelegger) {
      setLøypelegger(null)
    }
    if (
      harTilgangssvar &&
      ((område === 'kart' && !kan('kart')) || (område === 'løyper' && !kan('løyper')))
    ) {
      setOmråde('felt')
    } else if (kartprosjekt && (område === 'løyper' || område === 'felt')) {
      setOmråde('kart')
    } else if (
      (område === 'felt' && !harPoster) ||
      (område === 'løyper' && !harLøyper)
    ) {
      // Uten modulen for området: til det første området løpet har.
      setOmråde(harPoster ? 'felt' : harLøyper && kan('løyper') ? 'løyper' : kan('kart') ? 'kart' : 'layout')
    }
  }, [område, kan, harTilgangssvar, løypelegger, kartprosjekt, harPoster, harLøyper])

  useEffect(() => {
    if ((område === 'løyper' || område === 'layout') && kan('løyper') && !løypelegger) {
      åpneLøyper(område)
    }
    // Bare når man kommer til området eller tilgangen bekreftes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [område, tilgang])

  const pendingRef = useRef(pending)
  pendingRef.current = pending
  const synkId = loaded?.stored.id ?? null
  // Avspillingen fra «Se sporene» ligger bare i minnet og synkes ikke.
  const synkKode = loaded?.stored.avspilling ? null : (loaded?.stored.shareCode ?? null)
  const synkCourseRev = loaded?.stored.courseRevId ?? null

  /** Rapportene til karttegneren på serveren, se lib/kartrapport.ts. Bare når løpet er delt. */
  const personnavnRef = useRef<string | undefined>(undefined)
  personnavnRef.current = person ? displayName(person) : undefined
  const rapportlager = useMemo<Rapportlager | undefined>(
    () =>
      synkKode
        ? {
            hent: () => hentKartrapporter(server, synkKode),
            lagre: (rapport, forrige) =>
              lagreKartrapport(server, synkKode, rapport, forrige, personnavnRef.current),
            slett: (id) => slettKartrapport(server, synkKode, id),
          }
        : undefined,
    [server, synkKode],
  )
  const synkMapRev = loaded?.stored.mapRevId ?? null

  /**
   * Størrelsen på hele kartet, til oppsettveiviseren. `loaded.mapData` er
   * klippet til arbeidsområdet eller postene det meste av tiden, og da er
   * utstrekningen den har, ikke kartets.
   */
  const helKartstørrelse = useRef<{ mapRevId: string; størrelse: { bredde: number; høyde: number } } | null>(null)
  useEffect(() => {
    const størrelse = loaded && helKartstørrelseM(loaded)
    if (størrelse) helKartstørrelse.current = { mapRevId: loaded.stored.mapRevId, størrelse }
  }, [loaded])

  // Arrangementet som er åpent, for synken: kommer det en georeferering fra en
  // annen enhet, regnes den om med kartet og målestokken herfra. Som ref, så
  // synken ikke lages på nytt ved hver endring i `loaded`.
  const loadedRef = useRef(loaded)
  loadedRef.current = loaded

  // Synken med serveren, se lib/useSync.ts.
  const kjørSynk = useSync({
    server,
    adapter,
    eventId: synkId,
    kode: synkKode,
    courseRev: synkCourseRev,
    mapRev: synkMapRev,
    åpentId,
    loadedRef,
    pendingRef,
    openEvent,
    setSync,
    setStatuses,
    setAnnotations,
    setOppgaver,
    setGeoref,
    setCalPoints,
    setVersjonsframdrift,
    setVersjonsvarsel,
    setEvents,
    setLoaded,
  })

  const lagreArrangement = useCallback(
    async (title: string, eventDate: string, serie?: string | null) => {
      if (!loaded) return
      // Uten serie (fra versjonsdialogen) står den som den er.
      const nySerie = serie === undefined ? vaskSerie(loaded.stored.serie) : vaskSerie(serie)
      // Serien deles med laget som modulene: den siste som sender, vinner.
      const serieEndret = nySerie !== vaskSerie(loaded.stored.serie)
      const medSerie = (e: Partial<StoredEvent>): Partial<StoredEvent> =>
        serieEndret ? { ...e, serie: nySerie ?? undefined, serieUsendt: true } : e
      // Et kart uten løp som får en dato, blir et vanlig løp: med løyper,
      // utskrift, utsetting og deling.
      const blirLøp = Boolean(loaded.stored.kartprosjekt && eventDate)
      // Navnet og datoen også, hver for seg, se `synkNavn`.
      const nyTittel = title !== loaded.stored.title
      const nyDato = eventDate !== loaded.stored.eventDate
      const medNavn = {
        title,
        eventDate,
        ...(nyTittel ? { tittelUsendt: true } : {}),
        ...(nyDato ? { datoUsendt: true } : {}),
      }
      await endreArrangement(loaded.stored.id, (lagret) => {
        // Et løp har løyper og poster; modulene kartet hadde, kommer i tillegg.
        const medLøp = lagret.moduler
          ? ordnet([...lagret.moduler, 'løyper', 'poster'])
          : undefined
        if (blirLøp) {
          return medSerie({
            kartprosjekt: undefined,
            lagring: undefined,
            ...(medLøp ? { moduler: medLøp } : {}),
            ...medNavn,
          })
        }
        return medSerie(medNavn)
      })
      if ((serieEndret || nyTittel || nyDato) && loaded.stored.shareCode) void kjørSynk()
      // Leses inn på nytt, så utsnittet over hele kartet (som bare et kart
      // uten løp får, i minnet) ikke følger med inn i løpet.
      if (blirLøp) await openEvent(loaded.stored.id)
    },
    [loaded, endreArrangement, openEvent, kjørSynk],
  )

  // Hvem som ellers er inne i arrangementet, og om de har noe ulagret eller
  // usendt. Se lib/tilstede.ts. Ikke for en gjest: de andre skal ikke se
  // gjestene, og gjesten ikke laget.
  const valgtPost = useRef<string | null>(null)
  const valgtILøyper = useRef<string | null>(null)
  const iLøyperRef = useRef(false)
  const lesTilstand = useCallback<Tilstandsleser>(async () => {
    const åpnet = loadedRef.current
    if (!åpnet) return { ulagretKart: 0, ulagretLøyper: false, usendt: 0 }
    const id = åpnet.stored.id
    const [kart, løyper] = await Promise.all([
      kartkoblingRef.current,
      db.lesUtkast<Løypeutkast>('løypeutkast', id, åpnet.courseRev.id),
    ])
    // Et felles utkast har de andre alt; da er det bare det som ikke er sendt, de mangler.
    const ulagretKart = !kart
      ? 0
      : kart.bilde.deling === 'av' || kart.bilde.deling === 'eldre'
        ? antallEndringer(kart.utkast) + (kart.utkast.konflikter?.length ?? 0)
        : kart.bilde.usendt
    const ulagretLøyper = Boolean(løyper && erEndret(åpnet.courseRev.event, løyper.event))
    const grep = sisteGrep.current
    return {
      ulagretKart,
      ulagretLøyper,
      usendt: pendingRef.current,
      ...(grep ? { endret: { i: grep.i, forMs: Date.now() - grep.tid } } : {}),
      ...(valgtPost.current && åpnet.courseRev.event.controls.some((c) => c.id === valgtPost.current)
        ? { post: { id: valgtPost.current, rev: åpnet.courseRev.id } }
        : {}),
    }
  }, [])
  const { andre: andreInne, puls, postValgt } = useTilstede(
    server,
    gjest ? null : synkKode,
    enhetId,
    person ? displayName(person) : (innlogget?.navn ?? 'Uten navn'),
    område,
    lesTilstand,
  )
  tilstedePuls.current = puls
  // Posten brukeren holder på med, i Poster eller Løyper, og postene de andre har.
  const husValgtILøyper = useCallback(
    (id: string | null) => {
      valgtILøyper.current = id
      if (valgtPost.current === id || !iLøyperRef.current) return
      valgtPost.current = id
      postValgt()
    },
    [postValgt],
  )
  useEffect(() => {
    iLøyperRef.current = område === 'løyper'
    const neste = område === 'felt' ? selectedId : område === 'løyper' ? valgtILøyper.current : null
    if (valgtPost.current === neste) return
    valgtPost.current = neste
    postValgt()
  }, [område, selectedId, postValgt])
  const løypeversjonIBruk = loaded?.courseRev.id
  const andresPoster = useMemo<AndresPost[]>(
    () =>
      andreInne.flatMap((t) =>
        t.inne && t.post && t.post.rev === løypeversjonIBruk
          ? [{ enhet: t.enhet, navn: t.navn, farge: tegnerfarge(t.navn), post: t.post.id }]
          : [],
      ),
    [andreInne, løypeversjonIBruk],
  )
  // Kartutkastet er felles for dem som kan rette i kartet.
  useKartutkastSynk({
    kobling: kartkobling,
    server,
    kode: !gjest && kan('kart') && kanRedigereKart ? synkKode : null,
    enhet: enhetId,
    navn: person ? displayName(person) : (innlogget?.navn ?? 'Uten navn'),
    framme: område === 'kart' && kartredigerer,
    sammen: andreInne.some((t) => t.inne && t.område === 'kart'),
    onUtdatert: kjørSynk,
  })
  // Et nytt arrangement begynner uten grep.
  useEffect(() => {
    sisteGrep.current = null
  }, [synkId])

  // Hvem serveren kjenner enheten som. Uten `await` i oppstarten: appen skal
  // starte like godt uten dekning.
  useEffect(() => {
    if (!klar) return
    let avbrutt = false
    // Et svar som drøyer, skal ikke holde en ny bruker ute: da spørres det
    // etter navnet som uten dekning.
    const drøy = window.setTimeout(() => setØktSjekket(true), 5_000)
    void hentØkt(server).then((økt) => {
      if (avbrutt) return
      if (økt) setInnlogget(økt.bruker)
      // Retten til kartfilene fra kartarkivet, og lagringen etter den, se
      // lib/kartfilrett.ts. Uten økt (utlogget) står det enheten husket.
      if (økt?.innlogget) {
        settKartfilrett(økt.kartfiler)
        void db.ryddKartfilerEtterRett(økt.kartfiler).catch((feil: unknown) =>
          console.warn('[kart] fikk ikke ryddet kartfilene etter retten:', feil),
        )
      }
      setØktSjekket(true)
    })
    return () => {
      avbrutt = true
      clearTimeout(drøy)
    }
  }, [klar, server])

  // Et kart fra kartarkivet som ikke lagres på enheten (lib/kartfilrett.ts),
  // hentes fra løpet når det er delt, ellers fra kartarkivet så lenge det er
  // urørt. Et kart som er endret i et løp som ikke er delt, finnes ikke noe
  // annet sted.
  useEffect(() => {
    settKartfilhenter(async (rev, kode) => {
      if (kode) return hentRevisjonsfil(server, kode, rev.id)
      if (rev.kind === 'kart' && rev.arkivkart && !rev.endringer) {
        return hentFraKartarkiv(server, rev.arkivkart)
      }
      return undefined
    })
    return () => settKartfilhenter(null)
  }, [server])

  // Kjenner serveren brukeren (Eventor eller en lokal bruker), er det navnet
  // derfra som står på det hen gjør — appen spør ikke selv. Rollen er enhetens.
  useEffect(() => {
    if (!innlogget?.navn) return
    const neste = personFraInnlogging(innlogget.navn, person)
    if (!neste || sammePerson(neste, person)) return
    setPerson(neste)
    void db.savePerson(neste).catch(() => {})
  }, [innlogget?.navn, person])

  // Arrangementene på serveren, hver gang startsida vises: det er der en ny
  // enhet finner dem.
  useEffect(() => {
    if (!klar || arrangementÅpent || !innlogget) return
    let avbrutt = false
    hentMineArrangementer(server)
      .then(async (svar) => {
        if (!avbrutt) setPåServeren(svar.arrangementer)
        // Et løp som ligger på enheten, står med enhetens navn i lista. Er det
        // byttet fra en annen enhet, skal det nye stå der uten at løpet åpnes.
        if ((await taImotNavn(svar.arrangementer)) && !avbrutt) {
          setEvents(await db.listEvents())
        }
      })
      .catch(() => {
        // Uten dekning er lista på enheten det som finnes. Ingen feilmelding:
        // det er ingenting brukeren kan gjøre med det.
      })
    return () => {
      avbrutt = true
    }
  }, [klar, arrangementÅpent, innlogget, server])

  // Treningsbiblioteket, med startsida: for alle som er logget inn, også med
  // det felles passordet.
  useEffect(() => {
    if (!klar || arrangementÅpent || !serverSvarte) return
    let avbrutt = false
    hentBibliotek(server)
      .then((liste) => {
        if (!avbrutt) setBibliotek(liste)
      })
      .catch(() => {
        // En gjest, en eldre server eller ingen dekning: da er det ikke der.
      })
    return () => {
      avbrutt = true
    }
  }, [klar, arrangementÅpent, serverSvarte, server])

  // Kartarkivet, med startsida som arrangementene. Bare der serveren kjenner
  // brukeren: arkivet er for administratorene og dem de slipper til.
  useEffect(() => {
    if (!klar || arrangementÅpent || !innlogget) return
    let avbrutt = false
    hentKartarkiv(server)
      .then((svar) => {
        if (!avbrutt) setKartarkiv(svar)
      })
      .catch(() => {
        // En eldre server uten kartarkiv, eller uten dekning: da er det ikke der.
      })
    return () => {
      avbrutt = true
    }
  }, [klar, arrangementÅpent, innlogget, server, kartarkivRunde])

  // Er et arrangement åpnet uten at arkivet er hentet (en lenke rett inn),
  // hentes det én gang: originalen i «Sammenlign kart» er ofte derfra.
  useEffect(() => {
    if (!arrangementÅpent || !innlogget || kartarkiv) return
    let avbrutt = false
    hentKartarkiv(server)
      .then((svar) => {
        if (!avbrutt) setKartarkiv(svar)
      })
      .catch(() => {})
    return () => {
      avbrutt = true
    }
  }, [arrangementÅpent, innlogget, kartarkiv, server])

  /** Kartfilene fra arkivet som er hentet, så de ikke hentes på nytt for hver rute og rapport. */
  const arkivfiler = useRef(new Map<string, Promise<ArrayBuffer>>())
  const hentArkivfil = useCallback(
    (id: string) => {
      let p = arkivfiler.current.get(id)
      if (!p) {
        p = hentFraKartarkiv(server, id)
        arkivfiler.current.set(id, p)
        p.catch(() => arkivfiler.current.delete(id))
      }
      return p
    },
    [server],
  )

  /**
   * Deler arrangementet: laster opp kart og løyper, og gir tilbake nøkkelen.
   *
   * Nøkkelen lagres på arrangementet med en gang den finnes, også når resten
   * av opplastingen skulle ryke etterpå. Da kan delingen tas opp igjen med
   * samme nøkkel framfor å begynne forfra med en de andre må få på nytt.
   */
  const delDette = useCallback(
    async (meld: MeldFramdrift, privat = false): Promise<string> => {
      if (!loaded) throw new Error('Ingen arrangement er åpent.')
      // En engangsløype til kartarkivet deles aldri, se lib/engangsloype.ts.
      if (loaded.stored.engangsløype) throw new Error('En løype til kartarkivet deles ikke.')
      const kartrev = loaded.revisions.find(
        (r) => r.id === loaded.stored.mapRevId && r.kind === 'kart',
      )
      if (!kartrev || kartrev.kind !== 'kart') {
        throw new Error('Fant ikke kartversjonen som er i bruk.')
      }

      const eventId = loaded.stored.id
      const lagreNøkkel = (nøkkel: string) =>
        endreArrangement(eventId, (lagret) => ({
          shareCode: nøkkel,
          // Nå finnes det et lag, og da er kontrollen noe en annen kan ta.
          // Kravet settes her, én gang, framfor å leses ut av `shareCode` hver
          // gang: en sikring som slår seg på av seg selv midt i et løp, er en
          // app som oppfører seg annerledes enn den gjorde for ti minutter
          // siden. Har noen alt tatt stilling til det, står deres valg.
          kontrollAvAnnen: lagret.kontrollAvAnnen ?? KRAV_VED_DELING,
          // Trinnene er lagets fra nå, og sendes med første synk.
          trinnoppsettUsendt: true,
        }))

      let nøkkelLagret = false
      const nøkkel = await delArrangement(
        server,
        {
          stored: loaded.stored,
          courseRevision: loaded.courseRev,
          mapRevision: kartrev,
          privat,
          onNøkkel: async (n) => {
            nøkkelLagret = true
            await lagreNøkkel(n)
          },
        },
        meld,
      )

      if (!nøkkelLagret) await lagreNøkkel(nøkkel)
      return nøkkel
    },
    [loaded, server, endreArrangement],
  )

  /**
   * Blir med på et delt arrangement: henter kart og løyper, og åpner det.
   *
   * Er arrangementet alt på enheten, lastes ingenting ned på nytt — da kobles
   * det bare til nøkkelen. Det er tilfellet både for den som delte det selv, og
   * for hvem som helst som åpner lenka en gang til.
   */
  const bliMed = useCallback(
    async (nøkkel: string, meld: MeldFramdrift) => {
      let hentet
      try {
        hentet = await hentDeltArrangement(server, nøkkel, meld)
      } catch (err) {
        // Uten filer er det ingenting å åpne ennå: be om dem i stedet.
        if (err instanceof TomtDeltArrangement) {
          setVenter(err.arrangement)
          return
        }
        throw err
      }
      setVenter(null)
      setEvents(await db.listEvents())
      await openEvent(hentet.id)
    },
    [server, openEvent],
  )

  /**
   * Åpnet på `/lop/<kode>/kart` («Se sporene» på resultatsida).
   *
   * Løpet hentes til minnet (`åpneAvspilling`) og vises som avspillingen
   * alene; adressen blir stående, så en ny innlasting henter den igjen.
   * Ingenting lagres som et arrangement på enheten.
   */
  const åpnetLøpKart = useRef(false)
  useEffect(() => {
    if (!klar || !lopKartKode || åpnetLøpKart.current) return
    åpnetLøpKart.current = true
    void (async () => {
      setError(null)
      setHenter({ steg: 'Åpner sporene …', andel: null })
      try {
        // Alltid publikumsavspillingen, også for den som har løpet selv:
        // herfra vil man se løpet som løperne ser det, ikke åpne det.
        const visning = await hentLøpsvisning(server, lopKartKode)
        await åpneAvspilling(visning.nøkkel, setHenter)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setHenter(null)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klar, lopKartKode])

  /**
   * En engangsløype bestilt av et kartarkiv utenfor appen
   * (`/engangsloype/<id>`, lib/engangsloype.ts): kartet hentes fra
   * kartarkivet (låst), og blir et arrangement på enheten som åpnes i Løyper.
   * Er det laget alt (en ny innlasting), åpnes det.
   */
  const åpnetEngangs = useRef(false)
  useEffect(() => {
    // Bestillingen er bare for den som er logget inn: vent til økta er sjekket.
    if (!klar || !engangsId || åpnetEngangs.current || (!innlogget && !øktSjekket)) return
    åpnetEngangs.current = true
    void (async () => {
      setError(null)
      setHenter({ steg: 'Henter kartet fra kartarkivet …', andel: null })
      try {
        let id = (await db.listEvents()).find((e) => e.engangsløype?.id === engangsId)?.id
        if (!id) {
          let bestilling
          try {
            bestilling = await hentEngangsbestilling(server, engangsId)
          } catch (err) {
            if (err instanceof ServerFeil && err.kode === 'ukjent-engangsloype') {
              throw new Error(
                'Fant ikke løypa kartarkivet ba om. Den kan være for gammel (den gjelder et døgn), eller bestilt for en annen enn den som er logget inn her.',
              )
            }
            throw err
          }
          if (bestilling.egetKart) {
            // Eget kart fra kartarkivet utenfor: fila derfra, eller MapAnt rundt sporet.
            const { kartfil, bilde } = await hentEgetKart(server, bestilling, (steg) =>
              setHenter({ steg, andel: null }),
            )
            id = (await lagEngangsarrangement(bestilling, kartfil, signatur, bilde)).id
          } else {
            const kartfil = await hentFraKartarkiv(server, bestilling.kart)
            id = (await lagEngangsarrangement(bestilling, kartfil, signatur)).id
          }
          setEvents(await db.listEvents())
        }
        // Adressen har gjort jobben: arrangementet ligger på enheten, og
        // gjenåpnes som et annet ved en ny innlasting.
        history.replaceState(history.state, '', '/')
        await openEvent(id)
      } catch (err) {
        // Uten innlogging ber appen om den; da prøves det igjen etterpå.
        if (err instanceof ServerFeil && err.kode === IKKE_INNLOGGET) åpnetEngangs.current = false
        else setError(err instanceof Error ? err.message : String(err))
      } finally {
        setHenter(null)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klar, engangsId, innlogget, øktSjekket])

  /**
   * En delelenke åpnet appen.
   *
   * Nøkkelen fjernes fra adressen så snart den er lest. Det er to grunner til
   * det: en oppfriskning skal ikke sette i gang nedlastingen på nytt, og
   * nøkkelen skal ikke bli stående synlig i adressefeltet på en telefon som
   * ligger framme. Selve hemmeligheten er allerede tatt vare på — enten som
   * arrangementets delingsnøkkel, eller i feilmeldingen om den ikke gikk.
   */
  useEffect(() => {
    // Vent til navnet er på plass, ikke bare lest. Nettopp den som får en
    // delelenke er den som ikke har brukt appen før, og appen krever navnet
    // først av alt — uten dette ville nedlastingen startet usynlig bak
    // navnedialogen, og lenka sett ut som at den ikke gjorde noe. Hash-en blir
    // stående til da, så effekten tar den igjen når navnet er skrevet inn.
    if (!klar || (!harNavn && !lopKartKode)) return
    const nøkkel = nøkkelFraLenke(location.hash)
    if (!nøkkel) return

    history.replaceState(history.state, '', location.pathname + location.search)
    void (async () => {
      setError(null)
      setHenter({ steg: 'Slår opp nøkkelen …', andel: null })
      try {
        await bliMed(nøkkel, setHenter)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setHenter(null)
      }
    })()
    // Nøkkelen er tatt ut av adressen over, så en ny kjøring finner ingenting og
    // gir seg med en gang. Derfor står ikke `bliMed` her: den skifter identitet
    // med hvert arrangement som åpnes, og skal ikke sette i gang en nedlasting
    // til av det den nettopp åpnet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klar, harNavn])

  // --- Avledet: hvilke poster som vises, og i hvilken rekkefølge ---
  /**
   * Arrangementet slik det vises, med løypene i riktig rekkefølge.
   *
   * Sorteringen gjøres også her, ikke bare når fila leses: et arrangement som
   * ble lastet opp før regelen fantes, ligger i basen med den gamle
   * rekkefølgen, og ingen skal måtte laste opp løypefila på nytt for å få
   * nedtrekket i orden. Se lib/loypeorden.ts.
   */
  const courseRev = loaded?.courseRev
  const event = useMemo(
    () => (courseRev ? iLøypeorden(courseRev.event) : undefined),
    [courseRev],
  )
  const løypeIKartet = område === 'spor' || avspillingsside ? sporløype : courseId
  const course = useMemo(
    () => event?.courses.find((c) => c.id === løypeIKartet) ?? null,
    [event, løypeIKartet],
  )

  /** Alle gaflingene når løypa er gaflet (`course.controlIds` er bare den første), ellers `null`. */
  const gaflet = useMemo(() => (event && course ? gafletVisning(event, course) : null), [event, course])

  /** Postene i løypa, i rekkefølge. En post løypa er innom flere ganger, står flere ganger i en løype uten gafling. */
  const controls = useMemo<Control[]>(() => {
    if (!event) return []
    if (!course) return usedControls(event)
    if (gaflet) return gaflet.poster
    const byId = new Map(event.controls.map((c) => [c.id, c]))
    return course.controlIds
      .map((id) => byId.get(id))
      .filter((c): c is Control => Boolean(c))
  }, [event, course, gaflet])

  /** Start- og stopp-postene når løypa er en intervalløype: trekant i ringen (lib/loypedeler.ts). */
  const dragstarter = useMemo(
    () =>
      gaflet
        ? gaflet.dragstarter
        : event && course?.kartbytter?.some((k) => k.drag)
          ? delvisning(event, course, null).dragstarter
          : undefined,
    [event, course, gaflet],
  )

  /**
   * Alle postene i arrangementet, uansett løypevalg.
   *
   * Postoversikten lister dem alle — det er hele poenget med den — og
   * kartutsnittet ved siden av tabellen må derfor kunne finne fram til en post
   * som ikke er med i løypa nedtrekket står på.
   */
  const alleControls = useMemo<Control[]>(
    () => (event ? usedControls(event) : []),
    [event],
  )

  /**
   * Rettelser gjort i felt som ennå ikke står i løypa.
   *
   * Regnes over alle postene i arrangementet, ikke bare dem som vises: en
   * versjon skal ikke bli halv fordi noen hadde valgt én løype i nedtrekket.
   */
  const feltEndringer = useMemo(
    () => (event ? feltendringer(event, statuses) : []),
    [event, statuses],
  )

  /**
   * Løypene slik utskriften skal vise dem: postene står der feltarbeidet har
   * satt dem, også før rettelsene er tatt med i en versjon — det er dem man
   * skal finne igjen i skogen. Postbeskrivelsene og rapportene leser det samme. Regnes bare ut
   * mens en av dem er åpen.
   */
  const utskriftsEvent = useMemo(
    () =>
      (skriverUt || beskrivelser || rapporter) && event
        ? medFeltendringer(event, statuses)
        : undefined,
    [skriverUt, beskrivelser, rapporter, event, statuses],
  )

  /**
   * Løpenumrene i løypa: flere når løypa er innom posten flere ganger, eller
   * gaflingene har ulikt. Start og mål teller ikke med.
   */
  const sequence = useMemo<ReadonlyMap<string, readonly number[]>>(() => {
    if (gaflet) return gaflet.sekvens
    const map = new Map<string, number[]>()
    if (!course) return map
    let n = 0
    for (const c of controls) {
      if (c.kind === 'normal') map.set(c.id, [...(map.get(c.id) ?? []), ++n])
    }
    return map
  }, [course, controls, gaflet])

  /** Ekstrapostene i en klype-O-løype og strekkene til dem (lib/klypeo.ts). */
  const klyper = useMemo(
    () =>
      klypevisning(course, event?.controls ?? [], gaflet?.strekkPar ?? parIRekken(controls.map((c) => c.id)), true),
    [course, event, controls, gaflet],
  )
  /**
   * Postene i lista, én gang hver, også når løypa er innom en post flere
   * ganger. Ekstrapostene settes ut og hentes inn som de andre.
   */
  const listeposter = useMemo(
    () => [...new Map([...controls, ...(klyper?.poster ?? [])].map((c) => [c.id, c])).values()],
    [controls, klyper],
  )

  /**
   * Strekkene med knekk eller merking, for løypa som vises. OCAD lagrer dem per
   * løype, så oppslaget må gjøres på nytt når løypevalget endres. Buer rundt
   * poster som ikke er i løypa, er ikke med.
   */
  const legs = useMemo(
    () =>
      event && course
        ? strekkPåKartet(event, course.id, new Set(listeposter.map((c) => c.id)), [
            ...(gaflet?.strekkPar ?? parIRekken(controls.map((c) => c.id))),
            ...(klyper?.par ?? []),
          ])
        : TOMME_STREKK,
    [event, course, listeposter, gaflet, controls, klyper],
  )

  /** Annet løypepåtrykk, for løypa som vises — eller alt, når ingen er valgt. */
  const symboler = useMemo(
    () =>
      (event?.symboler ?? []).filter(
        (s) => (course ? !s.løyper || s.løyper.includes(course.id) : visesUtenLøype(s)),
      ),
    [event, course],
  )

  const positionOf = useCallback(
    (control: Control) => {
      // Draget går foran det lagrede: ringen, strekkene og postnummeret skal
      // følge håndtaket mens det holdes, ikke først når det slippes.
      if (drag?.id === 'post' && control.id === selectedId) {
        return { x: drag.x, y: drag.y }
      }
      return statuses.get(control.id)?.adjusted ?? control
    },
    [statuses, drag, selectedId],
  )

  /**
   * Postene slik de skal kunne dras på plass i flyfotoet.
   *
   * Plasseringen er den som gjelder nå, med flyttinger fra felt tatt med: er
   * ringen rettet på stedet, er det den rettede plasseringen som skal treffe
   * veikrysset i bildet.
   */
  const justerposter: JusterPost[] = useMemo(
    () =>
      listeposter.map((c) => {
        const { x, y } = positionOf(c)
        return { id: c.id, kode: kortKode(c, statuses.get(c.id)), x, y }
      }),
    [listeposter, positionOf, statuses],
  )

  const selected = useMemo(
    () => listeposter.find((c) => c.id === selectedId) ?? null,
    [listeposter, selectedId],
  )

  /**
   * Hvordan løypepåtrykket måles opp.
   *
   * Utskriftsmålestokken kommer fra løypefila når den oppgir den — Purple Pen
   * og OCAD gjør det nesten alltid — men løypeleggeren kan ha ombestemt seg
   * siden, så en overstyring lagret på arrangementet går foran.
   */
  const paatrykk = useMemo<Paatrykk>(() => {
    const kartmålestokk = loaded?.mapData.crs.scale || event?.mapScale || 10000
    const lagret = loaded?.stored.paatrykk
    const norm = lagret?.norm ?? filnorm(event?.kartnorm, kartmålestokk)
    return {
      kartmålestokk,
      utskriftsmålestokk:
        lagret?.utskriftsmålestokk ?? event?.printScale ?? kartmålestokk,
      modus: lagret?.modus ?? event?.symbolstørrelse ?? 'forstørret',
      // Uten norm her gjetter kartnorm.ts ut fra kartets målestokk.
      ...(norm ? { norm } : {}),
      ...((lagret?.størrelser ?? event?.symbolforhold)
        ? { størrelser: lagret?.størrelser ?? event?.symbolforhold }
        : {}),
      ...(lagret?.strekluft !== undefined ? { strekluft: lagret.strekluft } : {}),
      ...(lagret?.nummeromriss !== undefined ? { nummeromriss: lagret.nummeromriss } : {}),
      ...(loaded?.stored.paatrykkPerLøype ? { perLøype: loaded.stored.paatrykkPerLøype } : {}),
    }
  }, [loaded?.mapData.crs.scale, loaded?.stored.paatrykk, loaded?.stored.paatrykkPerLøype, event])
  paatrykkRef.current = paatrykk
  /** Påtrykket for løypa som vises, med det den har for seg selv. */
  const løypePaatrykk = useMemo(() => forLøype(paatrykk, course?.id), [paatrykk, course?.id])

  /**
   * Trinnene dette arrangementet bruker.
   *
   * Ikke lagret betyr hele stigen, se `aktiveSteg`. Valget ligger på
   * arrangementet framfor på enheten: det er arrangementet som avgjør hvilket
   * arbeid som finnes, og et sprintløp uten merking og et langdistanseløp med
   * kan godt ligge i samme telefon.
   */
  const steg = useMemo(
    () => aktiveSteg(loaded?.stored.steg),
    [loaded?.stored.steg],
  )

  /**
   * Postene i løypa som bruker en postenhet med åpent avvik.
   *
   * Regnes ut her framfor bare i postoversikten, fordi advarselen skal stå over
   * kartet. Registeret kommer fra arrangørsystemet, se lib/postregister.ts.
   */
  const postmarkering = loaded?.stored.postmarkering ?? null
  // Bare når registeret er for det løpet stempler med, se `registerFor`.
  const postregister = registerFor(loaded?.stored.postregister, postmarkering)
  const registeravvik = useMemo(
    () =>
      postregister && event
        ? registersjekk(postregister, event.controls, statuses).avvik
        : [],
    [postregister, event, statuses],
  )

  /** Streng modus for dette arrangementet, se lib/streng.ts. */
  const egenStreng = loaded?.stored.strengModus ?? STRENG_STANDARD
  /** Løypeleggeren krever koden av alle, se lib/trinnoppsett.ts. */
  const strengForAlle = loaded?.stored.strengForAlle === true
  // Uten enheter på postene er det ingen kode å taste, se lib/postmarkering.ts.
  const strengModus = harKodePåPosten(postmarkering) && (egenStreng || strengForAlle)

  /**
   * Kontrolltrinnene som skal gjøres av en annen enn den som gjorde arbeidet,
   * se lib/annen.ts.
   *
   * Uoppgitt betyr at det ikke er stilt noe krav — standarden fram til
   * arrangementet deles med laget.
   */
  const kontrollAvAnnen = useMemo(
    () => aktivtKrav(loaded?.stored.kontrollAvAnnen),
    [loaded?.stored.kontrollAvAnnen],
  )

  /**
   * Hvor mange ganger kravet om en annen kontrollør er trykket forbi her.
   *
   * Etter andre gang tilbyr påminnelsen å slå kravet av: da er det ikke en
   * glipp, det er et lite løp der én person gjør alt, og da skal appen gi seg
   * framfor å spørre om det samme på hver eneste post. Tallet lever så lenge
   * arrangementet er åpent — det er et hint om hva som skjer akkurat nå, ikke
   * noe å ta vare på.
   */
  const [kravForbi, setKravForbi] = useState(0)
  useEffect(() => setKravForbi(0), [loaded?.stored.id])

  /**
   * Navnene appen har sett i dette arrangementet, til tildelingen.
   *
   * Det finnes ingen brukerliste — adgangen går gjennom delingsnøkkelen, og
   * navnet ligger på enheten. Men alle som har gjort noe har satt signaturen
   * sin på det, se `kjenteNavn` i lib/tildeling.ts.
   */
  /**
   * Postene som venter på deg, til markeringen i kartet.
   *
   * Regnes ut her framfor i kartet, som et sett: kartet bygger om en ring bare
   * når den ser annerledes ut, og en funksjon som ble ny ved hver tegning ville
   * tvunget alle ringene til å bygges om hver gang.
   */
  const minePoster = useMemo(
    () =>
      new Set(
        controls
          .filter((c) => erMin(statuses.get(c.id), signatur, steg))
          .map((c) => c.id),
      ),
    [listeposter, statuses, signatur, steg],
  )

  const navneforslag = useMemo(
    () =>
      samleNavn({
        statuses: statuses.values(),
        annotations,
        signatur,
      }),
    [statuses, annotations, signatur],
  )

  /**
   * Lagrer en innstilling på arrangementet.
   *
   * Alle valgene i innstillingspanelet går gjennom her: de er felter på samme
   * arrangement, og skal lagres på samme måte. Panelet har ingen lagreknapp, så
   * dette kalles for hvert trykk — det er én liten skriving til IndexedDB, og
   * til gjengjeld står valget der når telefonen låser seg i lomma.
   */
  const lagreInnstilling = useCallback(
    (endring: ArrangementEndring) => {
      const id = åpentId.current
      if (!id) return Promise.resolve()
      return endreArrangement(id, endring)
    },
    [endreArrangement],
  )

  /**
   * Trinnene, kravet om en annen og streng modus for alle: det laget deler,
   * se lib/trinnoppsett.ts. Merkes som usendt, så synken sender det.
   */
  const kanEndreTrinn = kan('løyper')
  const lagreTrinnoppsett = useCallback(
    (endring: Pick<Partial<StoredEvent>, 'steg' | 'kontrollAvAnnen' | 'strengForAlle'>) => {
      if (!kanEndreTrinn) return
      void lagreInnstilling({ ...endring, trinnoppsettUsendt: true }).then(() => {
        if (loaded?.stored.shareCode) void kjørSynk()
      })
    },
    [kanEndreTrinn, lagreInnstilling, loaded?.stored.shareCode, kjørSynk],
  )

  const lagrePaatrykk = useCallback(
    (neste: StoredEvent['paatrykk']) => void lagreInnstilling({ paatrykk: neste }),
    [lagreInnstilling],
  )

  /** Fargene i kartet til utskrift, og oppsettene å velge mellom (se Kartfarger). */
  const lagreKartfarger = useCallback(
    (kartfarger: Fargejustering | undefined, kartfargeoppsett: Fargeoppsett[]) =>
      void lagreInnstilling((lagret) => ({
        kartfarger,
        kartfargeoppsett,
        // Bare fargene deles med laget; et nytt navn på et oppsett sendes ikke.
        ...(sammeFargejustering(lagret.kartfarger, kartfarger) ? {} : { kartfargerUsendt: true }),
      })),
    [lagreInnstilling],
  )

  /**
   * Utgavene og utskriftsinnstillingene. De gamle oppsettene er da gjort om,
   * og tas bort. Det som deles med laget, merkes som usendt når det er endret.
   */
  const lagreUtskriftsutgaver = useCallback(
    (utskriftsutgaver: Utskriftsutgaver) =>
      void lagreInnstilling((lagret) => ({
        utskriftsutgaver,
        utskriftsprofiler: undefined,
        ...(sammeDelte(delteUtgaver(lagret.utskriftsutgaver), delteUtgaver(utskriftsutgaver))
          ? {}
          : { utskriftsutgaverUsendt: true }),
      })),
    [lagreInnstilling],
  )

  /** Løperne og gaflingene deres i én løype, se lib/loperliste.ts. Deles med laget. */
  const lagreLøpere = useCallback(
    (løypeId: string, løpere: Listeløper[]) =>
      void lagreInnstilling((lagret) => ({
        løperlister: medLøpere(lagret.løperlister, løypeId, løpere),
        løperlisterUsendt: true,
      })),
    [lagreInnstilling],
  )

  /**
   * Kartpåtrykket fra utskriftsinnstillinger som tas i bruk for alle løypene. Standardmålestokken
   * hører ikke til oppsettet, og blir stående.
   */
  const lagrePaatrykkoppsett = useCallback(
    (p: Profilpaatrykk) =>
      void lagreInnstilling((lagret) => ({
        paatrykk: {
          ...(lagret.paatrykk?.utskriftsmålestokk
            ? { utskriftsmålestokk: lagret.paatrykk.utskriftsmålestokk }
            : {}),
          ...p.felles,
        },
        paatrykkPerLøype: p.perLøype && Object.keys(p.perLøype).length > 0 ? p.perLøype : undefined,
      })),
    [lagreInnstilling],
  )

  const lagreKartkropp = useCallback(
    async (kropp: StoredEvent['kartkropp']) => {
      await lagreInnstilling({ kartkropp: kropp ?? null, kartkroppUsendt: true })
      if (loaded?.stored.shareCode) void kjørSynk()
    },
    [lagreInnstilling, loaded?.stored.shareCode, kjørSynk],
  )

  /** Lagrer det én løype har for seg selv i påtrykket, eller slipper det. */
  const lagrePaatrykkLøype = useCallback(
    (løypeId: string, neste: PaatrykkLøype | undefined) =>
      void lagreInnstilling((lagret) => {
        const alle = { ...lagret.paatrykkPerLøype }
        if (neste) alle[løypeId] = neste
        else delete alle[løypeId]
        return { paatrykkPerLøype: Object.keys(alle).length > 0 ? alle : undefined }
      }),
    [lagreInnstilling],
  )

  /** Løypa Kartpåtrykk åpnes på, når den åpnes fra en bestemt løype. */
  const [paatrykkStartløype, settPaatrykkStartløype] = useState<string | null>(null)

  /**
   * Kommentaren som er åpen i panelet, med et pågående drag lagt oppå.
   *
   * Geometrien vises som den blir hvis fingeren slippes nå — både i panelet,
   * der lengden på pila står, og i kartet.
   */
  const åpenKommentar = useMemo(() => {
    const lagret =
      utkast ?? annotations.find((a) => a.id === valgtKommentar) ?? null
    if (!lagret || !drag || drag.id === 'post') return lagret
    return {
      ...lagret,
      geometry: medFlyttetPunkt(lagret.geometry, drag.id, {
        x: drag.x,
        y: drag.y,
      }),
    }
  }, [utkast, annotations, valgtKommentar, drag])

  /*
   * På bred skjerm står kommentaren over lista i sidespalta. Er lista postene,
   * hører de ikke til det man ser på, så lista bytter til kommentarene med
   * den åpne merket, og tilbake når kommentaren lukkes. En ny lapp som skrives,
   * flytter ikke lista: man er midt i postarbeidet.
   */
  const fanenFørKommentar = useRef<Listefane | null>(null)
  const åpenKommentarId = åpenKommentar?.id ?? null
  const åpenErUtkast = åpenKommentar !== null && åpenKommentar.id === utkast?.id
  useEffect(() => {
    if (!bredSkjerm) return
    if (åpenKommentarId) {
      if (!åpenErUtkast && fanenFørKommentar.current === null && listefane === 'poster') {
        fanenFørKommentar.current = 'poster'
        setListefane('kommentarer')
      }
    } else if (fanenFørKommentar.current !== null) {
      const før = fanenFørKommentar.current
      fanenFørKommentar.current = null
      setListefane((nå) => (nå === 'kommentarer' ? før : nå))
    }
    // Bare når en annen kommentar åpnes eller den lukkes, ikke når fanen byttes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [åpenKommentarId, bredSkjerm])

  /** Lappene som er merket «Gjelder kartet», til kartredigereren. */
  const kartkommentarer = useMemo(() => live(annotations).filter(gjelderKartet), [annotations])

  /**
   * Utkastet tegnes sammen med de lagrede, så man ser hvor lappen havner. De
   * løste står bare i kartet når man ber om det («Vis løste i kartet» under
   * Kommentarer) — bortsett fra den som står åpen, så man ser hva man leser.
   */
  const synligeKommentarer = useMemo(() => {
    const alle = utkast ? [...annotations, utkast] : annotations
    const liste = visLøsteIKartet
      ? alle
      : alle.filter(
          (a) => erNotat(a) || a.status !== 'løst' || a.id === åpenKommentar?.id,
        )
    if (!åpenKommentar) return liste
    return liste.map((a) => (a.id === åpenKommentar.id ? åpenKommentar : a))
  }, [annotations, utkast, åpenKommentar, visLøsteIKartet])

  // --- Statusendringer ---
  const updateStatus = useCallback(
    async (controlId: string, patch: Partial<ControlStatus>) => {
      if (!loaded) return
      // Innsyn: postene kan ses, ikke føres. Serveren ville avvist det uansett.
      if (!kanFøre) return
      const current = statuses.get(controlId) ?? {
        controlId,
        state: 'planlagt' as ControlState,
      }
      const next: ControlStatus = {
        ...current,
        ...patch,
        controlId,
        at: new Date().toISOString(),
        by: signatur,
      }
      setStatuses((prev) => new Map(prev).set(controlId, next))
      await db.putStatus(loaded.stored.id, next)
      const venter = await pendingCount(loaded.stored.id)
      setPending(venter)
      setSync((s) => ({ ...s, pending: venter }))
    },
    [loaded, statuses, signatur, kanFøre],
  )

  /**
   * Skriver løypeutkastet inn i løypefila som en ny versjon.
   *
   * Samme vei som feltrettelsene går, se `lagVersjonAvEndringer`: fila endres,
   * leses tilbake, og det som står i den er versjonen.
   *
   * En post løypeleggeren har flyttet eller gitt ny kode her, kan ha en eldre
   * rettelse fra felt liggende på statusen. Den ville gått foran løypa og satt
   * posten tilbake der den sto, så den tas bort: det siste som er bestemt om
   * posten, er det som ble gjort her.
   *
   * En OCAD-fil får det den kan ta imot patchet inn (flyttede poster, nye koder
   * og beskrivelser). Har utkastet mer enn det, eller ber løypeleggeren om det
   * (`tilPurplePen`), gjøres løypa om til Purple Pen-format, og den nye
   * versjonen er en .ppen. OCAD-fila står igjen som versjonen før.
   */
  const lagVersjonAvLøyper = useCallback(
    async (mål: EventData, note: string, tilPurplePen = false) => {
      if (!loaded) return
      const utkastRev = løypeleggerRev.current ?? loaded.courseRev.id
      if (utkastRev !== loaded.courseRev.id) {
        const fra = loaded.revisions.find((r) => r.id === utkastRev)
        const ny = loaded.courseRev
        if (
          !window.confirm(
            `Løypeversjon v${ny.n}${ny.by ? ` av ${ny.by}` : ''} kom mens du holdt på. Utkastet ditt bygger på ${fra ? `v${fra.n}` : 'en eldre versjon'}, og det som er endret i v${ny.n}, blir ikke med. Lagre likevel?`,
          )
        ) {
          throw new Error(`Ikke lagret. «Sammenlign» viser hva som skiller utkastet ditt fra v${ny.n}.`)
        }
      }
      const original = await db.getCourseFile(loaded.courseRev.id)
      if (!original) throw new Error('Løypefila ligger ikke på enheten.')

      // Målestokken, normen og størrelsene settes i «Kartpåtrykk» og ligger på
      // arrangementet. De skrives inn i løypefila her, så fila sier det samme
      // som appen viser når den åpnes i Purple Pen. Etterpå er det fila som
      // gjelder, og overstyringen kan slippes — bare lufta ved ringen står
      // igjen, den har ingen plass i fila.
      const lagret = loaded.stored.paatrykk
      const medPåtrykk: EventData = {
        // Navnet på arrangementet blir tittelen i fila, se `medArrangementsnavn`.
        ...medArrangementsnavn(mål, loaded.stored.title),
        ...(lagret?.utskriftsmålestokk ? { printScale: lagret.utskriftsmålestokk } : {}),
        ...(lagret?.modus ? { symbolstørrelse: lagret.modus } : {}),
        ...(lagret?.norm ? { kartnorm: lagret.norm } : {}),
        ...(lagret?.størrelser ? { symbolforhold: lagret.størrelser } : {}),
      }
      const { skrivLøyper, skrivTilbake } = await import('./lib/tilbakeskriving')
      let skrevet: { buffer: ArrayBuffer; merknader: string[]; event: EventData }
      let fileName = loaded.courseRev.fileName
      /** Postene som får ny id i den nye fila: gammel → ny. */
      let flyttet = new Map<string, string>()
      /** Løypene som får ny id, som løperlistene følger. */
      let flyttedeLøyper = new Map<string, string>()
      if (!isOcad(original.buffer)) {
        skrevet = skrivLøyper(original.buffer, medPåtrykk)
      } else if (
        !tilPurplePen &&
        konvertering.skrivesAvLøypeskriveren(loaded.courseRev.event, mål)
      ) {
        // Løypene skrives inn i OCAD-fila, se lib/ocadLoypeSkriv.ts.
        const { skrivLøyperOcad } = await import('./lib/ocadLoypeSkriv')
        const ut = await skrivLøyperOcad(original.buffer, mål)
        skrevet = ut
        flyttet = new Map([...ut.nyId].filter(([a, b]) => a !== b))
      } else if (!tilPurplePen && konvertering.kanLagresIOcad(loaded.courseRev.event, mål)) {
        skrevet = await skrivTilbake(
          original.buffer,
          konvertering.ocadPostendringer(loaded.courseRev.event, mål),
        )
        // I OCAD er koden postens navn: en post med ny kode heter noe nytt.
        // Den står der utkastet satte den, så den finnes igjen på stedet.
        flyttet = kobleOm(mål, skrevet.event).flyttet
      } else {
        // Kartfila arrangementet bruker, så Purple Pen finner den ved siden av.
        const kartfil = loaded.revisions.find((r) => r.id === loaded.stored.mapRevId)?.fileName
        const ppen = konvertering.tilPurplePen(medPåtrykk, kartfil)
        skrevet = {
          buffer: new TextEncoder().encode(ppen.text).buffer as ArrayBuffer,
          merknader: ppen.merknader,
          event: ppen.event,
        }
        fileName = konvertering.ppenFilnavn(loaded.courseRev.fileName)
        flyttet = new Map([...ppen.nyId].filter(([a, b]) => a !== b))
        flyttedeLøyper = ppen.nyLøypeId
      }
      const { buffer, merknader, event } = skrevet
      const rev = await db.addCourseRevision(loaded.stored.id, {
        fileName,
        event,
        buffer,
        by: signatur,
        note: note || undefined,
        source: 'app',
      })

      const før = new Map(loaded.courseRev.event.controls.map((c) => [c.id, c]))
      const gammelId = new Map([...flyttet].map(([a, b]) => [b, a]))
      for (const ny of event.controls) {
        // Statusene ligger fortsatt på de gamle id-ene; de flyttes etterpå.
        const id = gammelId.get(ny.id) ?? ny.id
        const gammel = før.get(id)
        const status = statuses.get(id)
        if (!gammel || !status) continue
        const patch: Partial<ControlStatus> = {}
        if (status.adjusted && (gammel.x !== ny.x || gammel.y !== ny.y)) {
          patch.adjusted = undefined
        }
        if (status.code !== undefined && gammel.code !== ny.code) {
          patch.code = undefined
        }
        if (
          status.descriptions &&
          JSON.stringify(gammel.descriptions) !== JSON.stringify(ny.descriptions)
        ) {
          patch.descriptions = undefined
        }
        if (Object.keys(patch).length > 0) await updateStatus(id, patch)
      }
      // Feltarbeidet følger posten over på den nye id-en. Byttet av versjon
      // under prøver det samme på avstand, men da er det alt gjort.
      await db.flyttFeltdata(loaded.stored.id, flyttet)
      if (loaded.stored.løperlister && [...flyttedeLøyper].some(([a, b]) => a !== b)) {
        await lagreInnstilling((e) =>
          e.løperlister
            ? { løperlister: medNyeLøypeIder(e.løperlister, flyttedeLøyper), løperlisterUsendt: true }
            : {},
        )
      }

      if (lagret) {
        // Bare det fila faktisk tok imot, slippes. Det den ikke kunne bære,
        // blir stående på arrangementet, så innstillingen ikke går tapt.
        const rest: NonNullable<StoredEvent['paatrykk']> = {
          ...(lagret.utskriftsmålestokk && event.printScale !== lagret.utskriftsmålestokk
            ? { utskriftsmålestokk: lagret.utskriftsmålestokk }
            : {}),
          ...(lagret.modus && event.symbolstørrelse !== lagret.modus
            ? { modus: lagret.modus }
            : {}),
          ...(lagret.norm && event.kartnorm !== lagret.norm ? { norm: lagret.norm } : {}),
          ...(lagret.størrelser &&
          JSON.stringify(event.symbolforhold) !== JSON.stringify(lagret.størrelser)
            ? { størrelser: lagret.størrelser }
            : {}),
          ...(lagret.strekluft !== undefined ? { strekluft: lagret.strekluft } : {}),
          ...(lagret.nummeromriss !== undefined ? { nummeromriss: lagret.nummeromriss } : {}),
        }
        await lagreInnstilling({
          paatrykk: Object.keys(rest).length > 0 ? rest : undefined,
        })
      }
      await db.skrivUtkast('løypeutkast', loaded.stored.id, utkastRev, null)
      if (løypelegger) {
        løypekartIgjen.current = {
          mapRevId: loaded.stored.mapRevId,
          kropp: løypelegger.kroppLest,
          mapData: løypelegger.mapData,
        }
      }
      setLøypelegger(null)
      gjenåpneLøypelegger.current = true
      await sikkerhetskopier(rev)
      await byttRevisjon(rev.id)
      if (merknader.length > 0) {
        setVersjonsvarsel(
          `Versjon ${rev.n} er lagret, men ikke alt kom med i fila: ${merknader.join(' ')}`,
        )
      }
    },
    [loaded, løypelegger, statuses, signatur, byttRevisjon, updateStatus, lagreInnstilling, sikkerhetskopier],
  )

  /**
   * Gjør OCAD-løypefila som er i bruk om til Purple Pen-format, fra Versjoner.
   *
   * Et ulagret utkast i Løyper bygger på OCAD-versjonen, med OCAD-fila sine
   * post-id-er, og ville ikke passet på den nye. Da lagres det i stedet fra
   * løypeleggeren, der valget om å gjøre om står i lagredialogen.
   */
  const gjørOmTilPurplePen = useCallback(async () => {
    if (!loaded) return
    const utkast = await db.lesUtkast<Løypeutkast>('løypeutkast', loaded.stored.id, loaded.courseRev.id)
    if (utkast && erEndret(loaded.courseRev.event, utkast.event)) {
      throw new Error(
        'Det ligger et ulagret utkast i Løyper. Lagre det der, og kryss av for ' +
          'Purple Pen-format i lagredialogen, så kommer det med.',
      )
    }
    await lagVersjonAvLøyper(loaded.courseRev.event, 'Gjort om fra OCAD til Purple Pen', true)
  }, [loaded, lagVersjonAvLøyper])

  /**
   * Setter statusen på én post.
   *
   * `stedfest` sier om GPS-posisjonen skal festes ved utsetting. Den hører til
   * trykket man gjør stående ved posten — det er dokumentasjonen på hvor
   * enheten faktisk sto da den ble bekreftet. Krysses en hel runde av i
   * postoversikten kvelden etter, er posisjonen kjøkkenbordet, og da er den
   * verre enn ingenting: en stedfesting man ikke kan stole på er en man må
   * sjekke hver gang.
   */
  const settStatusPå = useCallback(
    (
      controlId: string,
      state: ControlState,
      { kode, stedfest }: { kode?: string; stedfest?: boolean } = {},
    ) => {
      // En posisjon som ikke er fersk, festes ikke: telefonen kan ha ligget
      // låst i lomma siden forrige post. Sjekkes mot klokka nå, ikke mot
      // `gpsFersk`, som kan henge etter rett etter at appen er hentet fram.
      const gpsStamp =
        stedfest && state === 'utsatt' && gps && erFersk(gpsMottatt.current, Date.now())
          ? {
              lat: gps.coords.latitude,
              lon: gps.coords.longitude,
              accuracy: gps.coords.accuracy,
            }
          : undefined
      void updateStatus(controlId, {
        ...statusendring(statuses.get(controlId), state, {
          steg,
          oppgaver,
          signatur,
          nå: new Date().toISOString(),
        }),
        ...(kode ? { code: kode } : {}),
        ...(gpsStamp ? { gps: gpsStamp } : {}),
      })
    },
    [gps, updateStatus, statuses, steg, signatur, oppgaver],
  )

  /** Statusknappene i postpanelet: den ene posten man står ved. */
  const setState = useCallback(
    (state: ControlState, kode?: string) => {
      if (!selected) return
      settStatusPå(selected.id, state, { kode, stedfest: true })
    },
    [selected, settStatusPå],
  )

  /**
   * Endringer på flere poster, fra postoversikten. Se lib/masseendring.ts.
   *
   * Det er runden slik den faktisk gikk: fire poster ble hentet inn på samme
   * tur, og å måtte åpne hver av dem i kartet for å si det er fire omveier.
   * Uten stedfesting — se `settStatusPå`.
   */
  const endrePoster = useCallback(
    (endringer: Postendring[]) => {
      for (const { controlId, patch } of endringer) void updateStatus(controlId, patch)
    },
    [updateStatus],
  )

  /** Endringer på taggene på den valgte posten, se lib/tagger.ts. */
  const endreTagg = useCallback(
    (endring: Masseendring) => {
      if (!selected) return
      endrePoster(
        masseendring([selected.id], endring, {
          statuses,
          steg,
          oppgaver,
          signatur,
          nå: new Date().toISOString(),
        }),
      )
    },
    [selected, endrePoster, statuses, steg, oppgaver, signatur],
  )

  /** Taggene som står framme som valg: forslagene og de som er i bruk. */
  const taggforslag = useMemo(
    () => kjenteTagger(statuses.values(), oppgaver.map((o) => o.tagg)),
    [statuses, oppgaver],
  )

  /**
   * Lappene i kartutsnittet i postoversikten: bare det noen venter på svar på.
   * Notatene står i tabellen, og i utsnittet ville de dekket postene man skal
   * trykke på.
   */
  const åpneLapper = useMemo(() => annotations.filter(erÅpen), [annotations])

  /** Taggene som er noe som må ordnes før løpet, se lib/tagger.ts. */
  const gjøremålsnavn = useMemo(() => gjøremålstagger(statuses.values()), [statuses])

  /** Postene med taggen «Meldepost», som kvalitetskontrollen holder opp mot gaflingene. */
  const meldeposter = useMemo(() => {
    const ut = new Set<string>()
    for (const s of statuses.values()) if (harTagg(taggerPå(s), 'Meldepost')) ut.add(s.controlId)
    return ut
  }, [statuses])

  /** Huker en oppgave av på den valgte posten, eller av igjen. */
  const avkryss = useCallback(
    (oppgaveId: string, på: boolean) => {
      if (!selected) return
      void updateStatus(selected.id, {
        avkrysset: medAvkryssing(
          statuses.get(selected.id),
          oppgaveId,
          på,
          signatur,
          new Date().toISOString(),
        ),
      })
    },
    [selected, statuses, signatur, updateStatus],
  )

  /** «Alt sjekket»: huker av flere sjekkpunkter på den valgte posten i ett trykk. */
  const avkryssAlle = useCallback(
    (oppgaveIder: string[]) => {
      if (!selected) return
      void updateStatus(selected.id, {
        avkrysset: medAvkryssinger(
          statuses.get(selected.id),
          oppgaveIder,
          signatur,
          new Date().toISOString(),
        ),
      })
    },
    [selected, statuses, signatur, updateStatus],
  )

  /**
   * Gir et trinn på en post til noen, eller frigir det.
   *
   * Går gjennom `updateStatus` som alt annet på statusen, så tildelingen når
   * fram til laget med samme kø og samme fletting. Den er aldri påkrevd: en
   * post uten tildeling er en post hvem som helst kan ta.
   */
  const tildel = useCallback(
    (controlId: string, trinn: ControlState, navn: string | undefined) => {
      void updateStatus(controlId, {
        tildelt: medTildeling(statuses.get(controlId), trinn, navn),
      })
    },
    [statuses, updateStatus],
  )

  /**
   * Skriver en kommentar eller et notat på en post.
   *
   * Lappen settes litt utenfor ringen framfor midt i den. Rett på posten ville
   * den ligget oppå symbolet, og da måtte man treffe mellom to ting som dekker
   * hverandre for å velge den ene — og selve postringen er det siste man vil
   * gjøre vanskelig å trykke på.
   */
  const nyLappPå = useCallback(
    (control: Control, type: AnnotationType, text: string) => {
      if (!loaded) return
      const p = positionOf(control)
      const av = radiusKartMm(control.kind, løypePaatrykk) * 1.4
      void lagreKommentar({
        id: crypto.randomUUID(),
        eventId: loaded.stored.id,
        geometry: { kind: 'lapp', at: { x: p.x + av, y: p.y + av } },
        text,
        type,
        controlId: control.id,
        revisionId: loaded.courseRev.id,
        kartRevisionId: loaded.stored.mapRevId,
        by: signatur,
        at: new Date().toISOString(),
        status: 'åpen',
        replies: [],
      })
    },
    [loaded, positionOf, løypePaatrykk, signatur, lagreKommentar],
  )

  /** En kommentar eller et notat på den valgte posten, fra postpanelet. */
  const nyLapp = useCallback(
    (type: AnnotationType, text: string) => {
      if (selected) nyLappPå(selected, type, text)
    },
    [selected, nyLappPå],
  )

  // --- Håndtak: punkter som flyttes med fingeren ---
  //
  // Ett håndtak per punkt som kan flyttes akkurat nå. Er kartet i ferd med å
  // kalibreres eller en kommentar tegnes, skal hvert trykk bety et sted i
  // kartet, og da vises ingen håndtak i det hele tatt.
  // Med mus tas håndtaket i selve punktet; se .handtak i styles.css.
  const harMus = useMediaQuery('(hover: hover) and (pointer: fine)')
  const håndtak = useMemo<DragHandle[]>(() => {
    if (picking || tegnemodus || målepunkter) return []
    if (selected && moveMode) {
      return [{ id: 'post', point: positionOf(selected), etikett: 'post', ringFor: selected.id }]
    }
    if (åpenKommentar && flytterKommentar) {
      return geometriPunkter(åpenKommentar.geometry).map(({ del, punkt }) => ({
        id: del,
        point: punkt,
        etikett: del === 'from' ? 'fra' : del === 'to' ? 'til' : 'her',
      }))
    }
    return []
  }, [
    picking,
    tegnemodus,
    målepunkter,
    selected,
    moveMode,
    positionOf,
    åpenKommentar,
    flytterKommentar,
  ])

  const dragHåndtak = useCallback((id: string, x: number, y: number) => {
    setDrag({ id: id as HåndtakId, x, y })
  }, [])

  const slippHåndtak = useCallback(
    (id: string, x: number, y: number) => {
      // Draget slippes først når lagringen er unnagjort. Slapp vi det med én
      // gang, ville punktet stått et øyeblikk på den gamle plassen mens
      // skrivingen pågikk — et hopp fram og tilbake for det som nettopp ble
      // flyttet med omhu.
      const ferdig = () => setDrag(null)

      if (id === 'post') {
        if (selected) {
          void updateStatus(selected.id, { adjusted: { x, y } }).finally(ferdig)
        } else ferdig()
        return
      }

      const del = id as GeometriDel
      // Et utkast er ikke lagret ennå, og skal ikke bli det av å flyttes: en
      // kommentar uten tekst er bare en flekk i kartet, se startKommentar.
      if (utkast) {
        setUtkast({
          ...utkast,
          geometry: medFlyttetPunkt(utkast.geometry, del, { x, y }),
        })
        ferdig()
        return
      }
      if (valgtKommentar) {
        void endreKommentar(valgtKommentar, (a) => ({
          ...a,
          geometry: medFlyttetPunkt(a.geometry, del, { x, y }),
        })).finally(ferdig)
      } else ferdig()
    },
    [selected, updateStatus, utkast, valgtKommentar, endreKommentar],
  )

  // Flyttingen gjelder den kommentaren som var åpen da den ble slått på.
  // Byttes den ut, skal håndtakene ikke bli stående igjen på den neste.
  useEffect(() => {
    setFlytterKommentar(false)
    setDrag(null)
  }, [valgtKommentar, utkast?.id])

  // --- Egen posisjon i kartkoordinater ---
  const ownPosition = useMemo(() => {
    if (!gps || !georef) return null
    const [x, y] = wgs84ToMm(georef, gps.coords.latitude, gps.coords.longitude)
    return { x, y, accuracyM: gps.coords.accuracy, gammel: !gpsFersk }
  }, [gps, georef, gpsFersk])

  // --- Posisjonene til laget ---
  //
  // Hentes så lenge arrangementet er delt, uansett om du deler din egen: den
  // som sitter ved bilen og koordinerer, skal se de andre uten å måtte vise seg
  // fram selv. Å vise seg fram er det som krever et ja, se lib/posisjon.ts.
  const delingskode = loaded?.stored.shareCode
  // Lagets posisjoner og delingen av enhetens egen, se lib/usePosisjonsdeling.ts.
  const { lagPosisjoner, delerPosisjon, glemSendt } = usePosisjonsdeling({
    server,
    delingskode,
    kanDele: kanFøreForLaget,
    lagretDato: loaded?.stored.delerPosisjon,
    gps,
    enhetId,
    signatur,
    rolle: person?.rolle,
    vedKlokke: () => setNå(Date.now()),
  })

  // Nettleseren spør om posisjonen når GPS-en startes. Derfor venter den til
  // brukeren kommer til noe som bruker den, se lib/gpsbehov.ts.
  const gpsTrengs = trengerGps({
    avspillingsside,
    iPoster: loaded !== null && område === 'felt' && harPoster && !kartprosjekt,
    settesOpp:
      veiviser !== null ||
      (loaded !== null &&
        ((spørPostmarkering === loaded.stored.id && kan('løyper')) ||
          (spørLagring === loaded.stored.id && !loaded.stored.shareCode))),
    kalibrerer: loaded !== null && innstillinger === 'kart',
    delerPosisjon,
  })
  useEffect(() => {
    if (gpsTrengs) startGps()
  }, [gpsTrengs, startGps])

  const slåPosisjonsdeling = useCallback(
    async (på: boolean) => {
      if (!loaded) return
      // Datoen, ikke et ja: delingen gjelder ut dagen, se `delerIDag`. Å fjerne
      // posisjonen fra serveren gjør effekten over når delingen går av.
      await endreArrangement(loaded.stored.id, {
        delerPosisjon: på ? dagensDato() : undefined,
      })
      glemSendt()
    },
    [loaded, endreArrangement, glemSendt],
  )

  // --- Garmin-klokke ---
  //
  // Posisjonene og kartbildene klokka henter, og koblingen av en klokke: se
  // lib/useKlokkeSynk.ts.
  const kartRevId = loaded?.stored.mapRevId
  const kartRaster = loaded?.revisions.find(
    (r): r is MapRevision => r.kind === 'kart' && r.id === kartRevId,
  )?.raster

  /**
   * Åpner sammenligningen av løypeversjoner. `revId` står til venstre og
   * versjonen i bruk til høyre; uten den er det forrige versjon, eller
   * versjonen i bruk mot utkastet når det er endret. Et utkast på en annen
   * versjon (`utkastkilde`) står også til høyre.
   */
  const utkastkilde = (revId: string) => `utkast:${revId}`
  const åpneLøypesammenligning = async (revId?: string) => {
    if (!loaded) return
    const iBruk = loaded.courseRev
    const versjoner = loaded.revisions
      .filter((r): r is CourseRevision => r.kind === 'løype')
      .sort((a, b) => b.n - a.n)
    const kilder: Løypekilde[] = versjoner.map((r) => ({
      id: r.id,
      navn: `Versjon ${r.n}`,
      merknad:
        r.id === iBruk.id
          ? 'I bruk'
          : new Date(r.at).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' }),
      event: r.event,
    }))
    const utkast = await db
      .lesUtkast<Løypeutkast>('løypeutkast', loaded.stored.id, iBruk.id)
      .catch(() => null)
    const harUtkast = utkast !== null && erEndret(iBruk.event, utkast.event)
    if (harUtkast) {
      kilder.unshift({
        id: 'utkast',
        navn: 'Utkastet',
        merknad: 'ikke lagret',
        event: utkast.event,
      })
    }
    // Utkastene på andre versjoner: det brukeren holdt på med da en ny kom.
    for (const u of await lesAndreLøypeutkast().catch(() => [])) {
      kilder.unshift({
        id: utkastkilde(u.rev.id),
        navn: `Utkastet ditt fra v${u.rev.n}`,
        merknad: 'ikke lagret',
        event: u.utkast.event,
      })
    }
    const forrige = versjoner.find((r) => r.n < iBruk.n) ?? versjoner.find((r) => r.id !== iBruk.id)
    const [fra, til] = revId?.startsWith('utkast:')
      ? // Hva som ville blitt annerledes om utkastet ble lagret.
        [iBruk.id, revId]
      : revId
      ? [revId, iBruk.id]
      : harUtkast
        ? [iBruk.id, 'utkast']
        : [forrige?.id ?? iBruk.id, iBruk.id]
    setLøypesammenligning({ kilder, fra, til })
  }

  /** Bakgrunnskartet som ett bilde, til løypesammenligningen. */
  const tegnKartbilde = kartRevId
    ? async (): Promise<Kartbilde> => {
        const { workerMotor } = await import('./lib/trykk/utskriftMotor')
        const motor = workerMotor(async () => {
          const kart = await db.getMap(kartRevId)
          if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
          return kart.buffer
        }, kartRaster, loaded?.stored.kartkropp)
        try {
          return await motor.overlegg(4096)
        } finally {
          motor.avslutt()
        }
      }
    : undefined
  const kobleKlokke = useKlokkeSynk({
    server,
    delingskode,
    eventId: loaded?.stored.id,
    koblet: Boolean(loaded?.stored.klokke || loaded?.stored.klokkeløpskart),
    georef,
    alleControls,
    statuses,
    steg,
    kartRevId,
    kartRaster,
    sistSynk: sync.lastSync,
    signatur,
    kanKoble: kanFøreForLaget,
    endreArrangement,
  })
  // Bildet av kartet et kartarkiv kan bruke som bakgrunn, se lib/arkivkart.ts.
  // Uten en tjeneste som kan hente det, tegnes det ikke.
  useArkivkartSynk({
    server,
    delingskode,
    kanSkrive: kanFøreForLaget && eksternTjeneste,
    georef,
    alleControls,
    statuses,
    kartRevId,
    kartRaster,
    sistSynk: sync.lastSync,
  })
  // Hver løype tegnet slik utskriften gjør det, til det samme kartarkivet og
  // treningsbiblioteket, se lib/loypebilder.ts.
  const huskedeUtskriftsvalg = useCallback(
    () => (loaded ? lesUtskriftsvalg(loaded.stored.id) : undefined),
    [loaded],
  )
  useLøypebildeSynk({
    server,
    delingskode,
    kanSkrive: kanFøreForLaget,
    georef,
    event: loaded?.courseRev.event,
    paatrykk,
    husket: huskedeUtskriftsvalg,
    kartinfo: loaded?.stored.kartinfo,
    løpsdato: loaded?.stored.eventDate,
    kartRevId,
    kartRaster,
    kartkropp: loaded?.stored.kartkropp,
    sistSynk: sync.lastSync,
  })
  // Hvor mørkt kartet er, så postnumrene holder seg unna det mørkeste — det
  // samme PDF-en regner med. Bildekart har ingen trykkfarger å regne fra.
  const mørkekart = useMørkekart(kartRaster || loaded?.mapData.bilder ? undefined : kartRevId)

  // Klubbens utskriftsinnstillinger, som oppsettveiviseren tilbyr ved siden
  // av normen (lib/trykk/klubbutskrift.ts).
  const klubbprofil = useKlubbprofil()
  const klubbutskrift = useMemo<Klubbutskrift[]>(() => klubbprofil?.utskrift ?? [], [klubbprofil])
  const velgUtskrift = useCallback(
    async (valg: string | 'norm') => {
      if (!loaded) return
      const lilla = loaded.courseRev.event.blandLilla === false ? 'over' : 'under'
      const fra = loaded.stored.utskriftsutgaver ?? INGEN_UTGAVER
      if (valg === 'norm') {
        lagreUtskriftsutgaver(medNormen(fra, lilla))
        lagrePaatrykkoppsett(NORMPAATRYKK)
        return
      }
      const k = klubbutskrift.find((u) => u.navn === valg)
      if (!k) throw new Error(`Fant ikke «${valg}» i klubbprofilen.`)
      // Norges forslag til ISOM 2030 regnes av symbolene i kartet.
      let symboler: Kartsymbol[] = []
      if (k.isom2030Norge && kartRevId && !kartRaster && !loaded.mapData.bilder) {
        const { workerMotor } = await import('./lib/trykk/utskriftMotor')
        const motor = workerMotor(async () => {
          const kart = await db.getMap(kartRevId)
          if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
          return kart.buffer
        }, kartRaster)
        try {
          symboler = (await motor.kartsymboler?.()) ?? []
        } finally {
          motor.avslutt()
        }
      }
      lagreUtskriftsutgaver(medKlubbutskrift(fra, k, symboler, lilla))
      lagrePaatrykkoppsett(klubbpaatrykk(k))
    },
    [loaded, klubbutskrift, kartRevId, kartRaster, lagreUtskriftsutgaver, lagrePaatrykkoppsett],
  )

  /**
   * Løpstypen fra oppsettveiviseren (lib/lopstype.ts): trinnene og streng
   * modus, som laget deler, og utskriften.
   */
  const velgLøpstype = useCallback(
    async (type: Løpstype, utskrift: string | 'norm') => {
      await velgUtskrift(utskrift)
      await lagreInnstilling((lagret) => ({
        ...trinnFor(type, lagret.postmarkering),
        trinnoppsettUsendt: true,
      }))
      if (loaded?.stored.shareCode) void kjørSynk()
    },
    [velgUtskrift, lagreInnstilling, loaded?.stored.shareCode, kjørSynk],
  )

  /**
   * Hva som står ute på postene, fra oppsettveiviseren eller Oppsett (se
   * lib/postmarkering.ts). Trinnene følger med så lenge ingen har valgt dem
   * selv, se `trinnVedPostmarkering`.
   */
  const velgPostmarkering = useCallback(
    async (ny: Postmarkering) => {
      await lagreInnstilling((lagret) => {
        const trinn = trinnVedPostmarkering(lagret, lagret.postmarkering, ny)
        return {
          postmarkering: ny,
          postmarkeringUsendt: true,
          ...(trinn ? { ...trinn, trinnoppsettUsendt: true } : {}),
        }
      })
      if (loaded?.stored.shareCode) void kjørSynk()
    },
    [lagreInnstilling, loaded?.stored.shareCode, kjørSynk],
  )


  /**
   * Hele kartet som Garmin Custom Map (KMZ), til klokkas egne kartskjermer.
   * Tegnes i utskriftsarbeideren og lastes ned; kopieres til klokka med kabel.
   */
  const lastNedGarminkart = useCallback(async () => {
    if (!loaded || !georef || !kartRevId) {
      throw new Error('Kartet må være georeferert eller kalibrert.')
    }
    const { workerMotor } = await import('./lib/trykk/utskriftMotor')
    const motor = workerMotor(async () => {
      const kart = await db.getMap(kartRevId)
      if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
      return kart.buffer
    }, kartRaster)
    try {
      const tittel = loaded.stored.title
      const r = await motor.garminkart(georef, tittel)
      lastNedFil(new Blob([r.kmz as Uint8Array<ArrayBuffer>], { type: 'application/vnd.google-earth.kmz' }), kmzFilnavn(tittel))
      return { fliser: r.fliser, mpp: r.mpp }
    } finally {
      motor.avslutt()
    }
  }, [loaded, georef, kartRevId, kartRaster])

  /**
   * Hele kartet som PNG eller JPEG, med world-fil og .prj — i en ZIP eller
   * som egne filer — se lib/worldfil.ts. Tegnes i utskriftsarbeideren, som Garmin-kartet.
   */
  const georefBilde = georef ? tilProjeksjon(georef) : null
  const lastNedKartbilde = useCallback(
    async ({
      format,
      dpi,
      somZip,
      relieff,
    }: {
      format: 'png' | 'jpeg'
      dpi: number
      somZip: boolean
      relieff: Relieffstyrke | null
    }) => {
      if (!loaded || !georef || !kartRevId) {
        throw new Error('Kartet må være georeferert eller kalibrert.')
      }
      const proj = tilProjeksjon(georef)
      if (!proj) throw new Error('Kalibreringen har ingen UTM-sone. Kalibrer kartet på nytt.')
      const { workerMotor } = await import('./lib/trykk/utskriftMotor')
      const motor = workerMotor(async () => {
        const kart = await db.getMap(kartRevId)
        if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
        return kart.buffer
      }, kartRaster, loaded.stored.kartkropp)
      try {
        if (!motor.kartbilde) throw new Error('Nettleseren kan ikke tegne kartet.')
        const { RELIEFFSTYRKE } = await import('./lib/trykk/relieff')
        const b = await motor.kartbilde(
          format,
          dpi,
          relieff ? { styrke: RELIEFFSTYRKE[relieff], epsg: proj.epsg, affin: proj.affin } : undefined,
        )
        const navn = bildeFilnavn(loaded.stored.title)
        await lastNedFiler(
          georeferertBilde(navn, format, b.data, proj, { minX: b.område.minX, maxY: b.område.maxY, skala: b.skala }, b),
          somZip,
          `${navn} ${format.toUpperCase()}.zip`,
        )
        return {
          bredde: b.bredde,
          høyde: b.høyde,
          dpi: Math.round(b.skala * 25.4),
          epsg: proj.epsg,
          advarsler: b.advarsler ?? [],
        }
      } finally {
        motor.avslutt()
      }
    },
    [loaded, georef, kartRevId, kartRaster],
  )

  /** Utsnittet bildene i Eksport får (lib/trykk/eksportutsnitt.ts), og om det dras i kartet nå. */
  const [eksportutsnitt, setEksportutsnitt] = useState<Eksportutsnitt>(STANDARD_UTSNITT)
  /** Boksen med luft rundt, så håndtakene i kanten synes — mest øverst, der meldingen ligger over kartet. */
  const boksfokus = (b: Boks): Kartfokus => {
    const luft = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.08
    return {
      punkter: [
        { x: b.minX - luft, y: b.minY - luft },
        { x: b.maxX + luft, y: b.maxY + 2 * luft },
        { x: b.minX - luft, y: b.maxY + 2 * luft },
        { x: b.maxX + luft, y: b.minY - luft },
      ],
    }
  }
  /** Ramma kartet zoomes til når utsnittet skal settes; ikke mens den dras. */
  const [utsnittsfokus, setUtsnittsfokus] = useState<Kartfokus | null>(null)
  const [utsnittDrag, setUtsnittDrag] = useState<{ h: Kropphåndtak; x: number; y: number } | null>(null)
  const arrangementId = loaded?.stored.id
  useEffect(() => {
    setEksportutsnitt(arrangementId ? lesEksportutsnitt(arrangementId) : STANDARD_UTSNITT)
    setSetterUtsnitt(false)
    setUtsnittDrag(null)
  }, [arrangementId])
  /**
   * Eksporten som er åpnet på sin egen side i panelet. Ligger her, for panelet
   * er borte på en telefon mens utsnittet dras i kartet. Et nytt besøk i
   * Eksport begynner i lista.
   */
  const [eksportside, setEksportside] = useState<Eksportside | null>(null)
  useEffect(() => {
    if (område !== 'eksport') setEksportside(null)
  }, [område, arrangementId])
  // Utsnittet dras bare mens Eksport er framme.
  const drarUtsnitt = setterUtsnitt && område === 'eksport'
  const endreEksportutsnitt = useCallback(
    (neste: Eksportutsnitt) => {
      setEksportutsnitt(neste)
      if (arrangementId) lagreEksportutsnitt(arrangementId, neste)
    },
    [arrangementId],
  )
  const utsnittsramme = useMemo(() => {
    const eget = eksportutsnitt.eget
    if (!drarUtsnitt || !eget) return null
    const vist = utsnittDrag ? justerKropp(eget, utsnittDrag.h, utsnittDrag, MINSTE_KROPP_MM) : eget
    return {
      vist,
      håndtak: KROPPHÅNDTAK.map(
        (h): DragHandle => ({ id: `eu|${h}`, point: kropphåndtakPunkt(vist, h), stil: 'kropp', kant: h }),
      ),
    }
  }, [drarUtsnitt, eksportutsnitt.eget, utsnittDrag])
  /** Utsnittet et ark i Utskrift har, som et eget utsnitt kan begynne med. */
  const utsnittFraArk = (ark: string): Boks | null => {
    if (!loaded || !event) return null
    const husket = medUtgaveark(lesUtskriftsvalg(loaded.stored.id), loaded.stored.utskriftsutgaver)
    return eksportarkoppsett(event, paatrykk, husket, ark)?.oppsett.utsnitt ?? alleArk(event, paatrykk)
  }
  const dragEksportutsnitt = (på: boolean) => {
    let eget = eksportutsnitt.eget
    if (på && !eget) {
      eget = utsnittFraArk(eksportutsnitt.valgt === 'eget' ? '' : eksportutsnitt.valgt.ark)
      if (!eget) return
      endreEksportutsnitt({ ...eksportutsnitt, eget })
    }
    setUtsnittsfokus(på && eget ? boksfokus(eget) : null)
    setUtsnittDrag(null)
    setSetterUtsnitt(på)
  }
  const velgEksportutsnitt = (valgt: Eksportutsnitt['valgt']) => {
    if (valgt !== 'eget') {
      endreEksportutsnitt({ ...eksportutsnitt, valgt })
      return
    }
    const eget = eksportutsnitt.eget ?? utsnittFraArk(eksportutsnitt.valgt === 'eget' ? '' : eksportutsnitt.valgt.ark)
    if (!eget) return
    endreEksportutsnitt({ valgt, eget })
    setUtsnittsfokus(boksfokus(eget))
    setSetterUtsnitt(true)
  }
  /** Et utsnitt av kartet i terrenget: «2,1 × 1,4 km». */
  const utsnittstørrelse = (b: Boks): string | null => {
    const skala = event?.mapScale
    if (!skala) return null
    const km = (mm: number) => ((mm * skala) / 1e6).toFixed(1).replace('.', ',')
    return `${km(b.maxX - b.minX)} × ${km(b.maxY - b.minY)} km`
  }

  /**
   * Løypene til Livelox: løypetrykket uten kart per løype, løypene som IOF XML
   * med GPS-posisjon (eller Purple Pen-fil) og kartet uten løyper som
   * georeferert PNG, i én ZIP, se lib/trykk/livelox.ts. Postene står der
   * feltarbeidet har satt dem, slik utskriften viser dem — bortsett fra i
   * Purple Pen-fila, som er løypefila.
   */
  const lastNedLivelox = useCallback(async (valg: Liveloxeksportvalg) => {
    if (!loaded || !event || !kartRevId) throw new Error('Fant ikke kartfila for arrangementet.')
    const [{ workerMotor }, { liveloxFiler }, { RELIEFFSTYRKE }] = await Promise.all([
      import('./lib/trykk/utskriftMotor'),
      import('./lib/trykk/livelox'),
      import('./lib/trykk/relieff'),
    ])
    let ppen: Uint8Array | undefined
    if (valg.løypefil === 'ppen') {
      const fil = loaded.courseRev.fileName.toLowerCase().endsWith('.ppen')
        ? await filTilNedlasting(loaded.courseRev)
        : await løyperSomPurplePen()
      if (!fil) throw new Error('Løypefila ligger ikke på denne enheten.')
      ppen = new Uint8Array(await fil.blob.arrayBuffer())
    }
    const motor = workerMotor(async () => {
      const kart = await db.getMap(kartRevId)
      if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
      return kart.buffer
    }, kartRaster, loaded.stored.kartkropp)
    try {
      const husket = lesUtskriftsvalg(loaded.stored.id)
      const r = await liveloxFiler(motor, medFeltendringer(event, statuses), paatrykk, {
        tittel: loaded.stored.title,
        dato: loaded.stored.eventDate,
        ...(georef ? { tilWgs84: (x: number, y: number) => mmToWgs84(georef, x, y) } : {}),
        projeksjon: georef ? tilProjeksjon(georef) : null,
        ...(valg.relieff ? { relieff: { styrke: RELIEFFSTYRKE[valg.relieff] } } : {}),
        husket: medUtgaveark(husket, loaded.stored.utskriftsutgaver),
        ...(eksportutsnitt.valgt === 'eget' ? { eget: eksportutsnitt.eget } : { ark: eksportutsnitt.valgt.ark }),
        utenNordlinjer: valg.utenNordlinjer,
        utenLayout: valg.utenLayout,
        anbefaltOppløsning: valg.anbefaltOppløsning,
        løypetrykk: valg.løypetrykk,
        dekning: valg.dekning,
        nummerkant: valg.nummerkant,
        løypefil: valg.løypefil,
        ...(ppen ? { ppen } : {}),
        ...trykketIUtskrift(loaded.stored, Boolean(kartRaster)),
        kartinfo: loaded.stored.kartinfo,
        løpsdato: loaded.stored.eventDate,
      })
      const navn = `${loaded.stored.title} Livelox`.replace(/[\\/:*?"<>|]+/g, '-').trim()
      await lastNedFiler(r.filer, true, `${navn}.zip`)
      const flyttet = ppen && feltendringer(event, statuses).length > 0
      return {
        løyper: r.løyper,
        målestokk: r.målestokk,
        advarsler: [
          ...r.advarsler,
          ...(flyttet ? ['Purple Pen-fila har postene slik de står i løypefila, uten rettelsene fra felt.'] : []),
        ],
      }
    } finally {
      motor.avslutt()
    }
  }, [loaded, event, kartRevId, kartRaster, statuses, paatrykk, georef, eksportutsnitt, filTilNedlasting, løyperSomPurplePen])

  /**
   * Løypene som georefererte bilder med kartet under, ett per løype, i én
   * ZIP — til et kartarkiv, se lib/trykk/loypebildeEksport.ts. Postene står
   * der feltarbeidet har satt dem, som i Livelox-filene.
   */
  const lastNedLøypebilder = useCallback(
    async (valg: Løypebildeeksportvalg) => {
      if (!loaded || !event || !kartRevId) throw new Error('Fant ikke kartfila for arrangementet.')
      const [{ workerMotor }, { løypebildeFiler }, { RELIEFFSTYRKE }] = await Promise.all([
        import('./lib/trykk/utskriftMotor'),
        import('./lib/trykk/loypebildeEksport'),
        import('./lib/trykk/relieff'),
      ])
      const motor = workerMotor(async () => {
        const kart = await db.getMap(kartRevId)
        if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
        return kart.buffer
      }, kartRaster, loaded.stored.kartkropp)
      try {
        const husket = lesUtskriftsvalg(loaded.stored.id)
        const r = await løypebildeFiler(motor, medFeltendringer(event, statuses), paatrykk, {
          tittel: loaded.stored.title,
          format: valg.format,
          dpi: valg.dpi,
          projeksjon: georef ? tilProjeksjon(georef) : null,
          ...(valg.relieff ? { relieff: { styrke: RELIEFFSTYRKE[valg.relieff] } } : {}),
          ...(husket ? { husket } : {}),
          utenNordlinjer: valg.utenNordlinjer,
          utenBeskrivelse: valg.utenBeskrivelse,
          medUtenLøype: valg.medUtenLøype,
          ...(valg.gaflinger
            ? {
                gafling: {
                  slag: valg.gaflinger.slag,
                  medSamlet: valg.gaflinger.medSamlet,
                  ...(valg.gaflinger.bareValgte
                    ? {
                        varianter: Object.fromEntries(
                          event.courses.filter(harGafling).map((c) => [c.id, skrevneVarianter(loaded.stored.id, c.id)]),
                        ),
                      }
                    : {}),
                },
              }
            : {}),
          ...(valg.egetUtsnitt ? { eget: eksportutsnitt.eget } : {}),
          ...trykketIUtskrift(loaded.stored, Boolean(kartRaster)),
          kartinfo: loaded.stored.kartinfo,
          løpsdato: loaded.stored.eventDate,
        })
        const navn = `${bildeFilnavn(loaded.stored.title)} løyper ${valg.format.toUpperCase()}`
        await lastNedFiler(r.filer, true, `${navn}.zip`)
        return { bilder: r.bilder, advarsler: r.advarsler }
      } finally {
        motor.avslutt()
      }
    },
    [loaded, event, kartRevId, kartRaster, statuses, paatrykk, georef, eksportutsnitt.eget],
  )

  /**
   * Hele kartet med gjennomsiktig papir, til OverleggDialog. Bildet er det
   * samme uansett georeferering, så det tegnes én gang per kartfil: den som
   * prøver en kalibrering, åpner gjerne dialogen flere ganger på rad.
   */
  const overleggBilde = useRef<{
    kartRevId: string
    bilde: Promise<{ png: Uint8Array; område: { minX: number; minY: number; maxX: number; maxY: number } }>
  } | null>(null)
  const lagOverleggBilde = useCallback(() => {
    if (!kartRevId) return Promise.reject(new Error('Fant ikke kartfila for arrangementet.'))
    const lagret = overleggBilde.current
    if (lagret?.kartRevId === kartRevId) return lagret.bilde
    const bilde = import('./lib/trykk/utskriftMotor').then(({ workerMotor }) => {
      const motor = workerMotor(async () => {
        const kart = await db.getMap(kartRevId)
        if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
        return kart.buffer
      }, kartRaster)
      return motor.overlegg(OVERLEGG_MAKS_SIDE).finally(() => motor.avslutt())
    })
    overleggBilde.current = { kartRevId, bilde }
    // Et bilde som ikke ble tegnet, skal prøves på nytt neste gang.
    bilde.catch(() => {
      if (overleggBilde.current?.bilde === bilde) overleggBilde.current = null
    })
    return bilde
  }, [kartRevId, kartRaster])

  // --- Loggsporene ---
  //
  // Hentes bare mens noen ser på dem: dialogen er åpen, eller minst ett spor
  // ligger i kartet. Et spor kan være tusenvis av punkter, og det skal ikke gå
  // over mobilnettet hvert halve minutt til ingen nytte.
  const henterSpor =
    Boolean(delingskode) && (sporDialog || visteSpor.size > 0 || område === 'spor' || avspillingsside)
  useEffect(() => {
    setSpor([])
    setLøpsspor([])
    setLøpssporpunkter(new Map())
    setLøpssporpuls(new Map())
    // De opplastede filene hører til arrangementet, ikke delingen, og blir stående.
    setVisteSpor((v) => new Set([...v].filter(erFilspor)))
    setSporFeil(null)
  }, [delingskode])

  // De opplastede sporene hentes fra enheten når et arrangement åpnes.
  const filsporArrangement = loaded?.stored.id
  useEffect(() => {
    setFilspor([])
    setVisteSpor(new Set())
    if (!filsporArrangement) return
    let avbrutt = false
    void db.hentFilspor(filsporArrangement).then((liste) => {
      if (!avbrutt) setFilspor(liste)
    })
    return () => {
      avbrutt = true
    }
  }, [filsporArrangement])

  /**
   * Lagets spor, løpssporene og dine filer i én liste, så dialogen og kartet
   * ser dem likt. Et løpsspor som ikke er hentet, står med det serveren sa om
   * det, og uten punkter.
   */
  const alleSpor = useMemo(
    () => [
      ...spor,
      ...løpsspor.map((l) => ({
        enhet: LØPSSPOR + l.id,
        navn: l.navn,
        punkter: løpssporpunkter.get(l.id) ?? [],
        ...(løpssporpuls.has(l.id) ? { puls: løpssporpuls.get(l.id) } : {}),
        info: { antall: l.antall, start: l.start, sist: l.slutt },
      })),
      ...filspor.map((f) => ({
        enhet: FILSPOR + f.id,
        navn: f.navn,
        punkter: f.punkter,
        ...(f.puls ? { puls: f.puls } : {}),
      })),
    ],
    [spor, løpsspor, løpssporpunkter, løpssporpuls, filspor],
  )

  /**
   * Løpssporene ligger på serveren når arrangementet er delt. En gjest får
   * dem bare med lenka fra «Se sporene» på resultatsida, og da bare sporene i
   * det løpet. Se `KREVER` og `GJEST` i server/src/api.ts.
   */
  const løpssporPåServeren = Boolean(delingskode) && (!gjest || gjest.løp === true)
  const kanLasteOppLøpsspor = løpssporPåServeren && kanFøre

  /** Henter punktene i løpssporene som trengs, og oppdaterer spor som har fått nye punkter. */
  const henterPunkter = useRef(new Set<string>())
  const løpssporpunkterRef = useRef(løpssporpunkter)
  løpssporpunkterRef.current = løpssporpunkter
  const løpssporRef = useRef(løpsspor)
  løpssporRef.current = løpsspor
  const [sporOppdaterer, setSporOppdaterer] = useState(false)

  const hentEttLøpsspor = useCallback(
    async (kode: string, id: string, info?: Løpssporinfo) => {
      if (henterPunkter.current.has(id)) return
      const eksisterende = løpssporpunkterRef.current.get(id)
      // Har vi allerede alle punktene som serveren melder, trenger vi ikke hente på nytt.
      if (eksisterende && (!info || (eksisterende.length >= info.antall && (eksisterende.at(-1)?.[2] ?? 0) >= info.slutt))) {
        return
      }
      henterPunkter.current.add(id)
      try {
        const sisteT = eksisterende?.at(-1)?.[2]
        if (eksisterende && sisteT !== undefined && info && info.antall > eksisterende.length) {
          const { punkter: nye, puls: nyPuls } = await hentLøpssporpunkter(server, kode, id, sisteT)
          if (nye.length > 0) {
            setLøpssporpunkter((m) => {
              const gjeldende = m.get(id) ?? []
              return new Map(m).set(id, flett(gjeldende, nye))
            })
          }
          if (nyPuls) setLøpssporpuls((m) => new Map(m).set(id, flettPuls(m.get(id) ?? [], nyPuls)))
        } else {
          const { punkter, puls } = await hentLøpssporpunkter(server, kode, id)
          setLøpssporpunkter((m) => new Map(m).set(id, punkter))
          if (puls) setLøpssporpuls((m) => new Map(m).set(id, puls))
        }
      } catch (feil) {
        setSporFeil(`Fikk ikke hentet sporet${feil instanceof Error ? `: ${feil.message}` : '.'}`)
      } finally {
        henterPunkter.current.delete(id)
      }
    },
    [server],
  )

  const hentLøpssporpunktene = useCallback(
    (enheter: Iterable<string>, liste: readonly Løpssporinfo[] = løpssporRef.current) => {
      if (!delingskode) return
      const påId = new Map(liste.map((l) => [l.id, l]))
      for (const enhet of enheter) {
        if (!erLøpsspor(enhet)) continue
        const id = enhet.slice(LØPSSPOR.length)
        void hentEttLøpsspor(delingskode, id, påId.get(id))
      }
    },
    [delingskode, hentEttLøpsspor],
  )
  useEffect(() => {
    hentLøpssporpunktene(visteSpor, løpsspor)
  }, [visteSpor, løpsspor, hentLøpssporpunktene])

  /**
   * Henter oppdatert sporliste, nye løpere, nye passeringer og nye sporpunkter
   * fra serveren — uten å laste kartet på nytt eller miste utsnitt/innstillinger.
   */
  const oppdaterLøpsspor = useCallback(async () => {
    if (!delingskode) return
    setSporOppdaterer(true)
    try {
      const jobber: Promise<unknown>[] = []
      if (løpssporPåServeren) {
        jobber.push(
          hentLøpsspor(server, delingskode).then(async (alle) => {
            const liste = alle
            setLøpsspor(liste)
            setSporFeil(null)
            if (avspillingsside || område === 'spor') {
              setVisteSpor((v) => {
                const neste = new Set(v)
                for (const s of liste) neste.add(LØPSSPOR + s.id)
                return neste.size === v.size ? v : neste
              })
              await Promise.all(liste.map((s) => hentEttLøpsspor(delingskode, s.id, s)))
            } else {
              const påId = new Map(liste.map((l) => [l.id, l]))
              await Promise.all(
                [...visteSpor]
                  .filter(erLøpsspor)
                  .map((e) => {
                    const id = e.slice(LØPSSPOR.length)
                    return hentEttLøpsspor(delingskode, id, påId.get(id))
                  }),
              )
            }
          }),
        )
      }
      if (!avspillingsside && henterSpor) {
        jobber.push(
          hentSpor(server, delingskode).then((liste) => {
            setSpor(liste)
            setNå(Date.now())
          }),
        )
      }
      await Promise.all(jobber)
    } catch (feil) {
      setSporFeil(`Fikk ikke oppdatert sporene${feil instanceof Error ? `: ${feil.message}` : '.'}`)
    } finally {
      setSporOppdaterer(false)
    }
  }, [delingskode, løpssporPåServeren, server, avspillingsside, område, visteSpor, henterSpor, hentEttLøpsspor])

  // Lista over løpssporene hentes når sporene ses på, som loggsporene.
  useEffect(() => {
    if (!henterSpor || !delingskode || !løpssporPåServeren) return
    let avbrutt = false
    hentLøpsspor(server, delingskode)
      .then((liste) => {
        if (!avbrutt) setLøpsspor(liste)
      })
      .catch(() => {
        // En server uten løpsspor ennå, eller uten dekning: lista blir tom, og
        // loggsporene sier selv fra om dekningen.
      })
    return () => {
      avbrutt = true
    }
  }, [henterSpor, delingskode, løpssporPåServeren, server])

  /**
   * Leser filene og lagrer dem som går. En fil som ikke kan leses, stopper ikke
   * de andre: feilene samles og kommer til slutt, med filnavnet foran.
   */
  const lastOppSpor = useCallback(
    async (filer: File[]) => {
      if (!filsporArrangement) return
      // Er arrangementet delt, går fila til serveren som den er, og alle
      // punktene blir med. Se lib/lopsspor.ts.
      if (kanLasteOppLøpsspor && delingskode) {
        const nye: Løpssporinfo[] = []
        const feil: string[] = []
        for (const fil of filer) {
          try {
            nye.push(await lastOppLøpsspor(server, delingskode, fil))
          } catch (err) {
            feil.push(`${fil.name}: ${err instanceof Error ? err.message : 'fikk ikke lastet opp fila.'}`)
          }
        }
        if (nye.length > 0) {
          setLøpsspor((l) => [...l, ...nye])
          setVisteSpor((v) => new Set([...v, ...nye.map((n) => LØPSSPOR + n.id)]))
          setNyeSpor(nye.map((n) => LØPSSPOR + n.id))
        }
        if (feil.length > 0) throw new Error(feil.join(' '))
        return
      }
      const nye: db.Filspor[] = []
      const feil: string[] = []
      for (const fil of filer) {
        try {
          nye.push({
            id: crypto.randomUUID(),
            navn: fil.name.replace(/\.(gpx|fit)$/i, ''),
            ...(await lesSporfil(fil)),
            lastetOpp: new Date().toISOString(),
          })
        } catch (err) {
          feil.push(`${fil.name}: ${err instanceof Error ? err.message : 'fikk ikke lest fila.'}`)
        }
      }
      if (nye.length > 0) {
        const liste = [...(await db.hentFilspor(filsporArrangement)), ...nye]
        await db.lagreFilspor(filsporArrangement, liste)
        setFilspor(liste)
        // Et spor du nettopp lastet opp, vil du se.
        setVisteSpor((v) => new Set([...v, ...nye.map((f) => FILSPOR + f.id)]))
        setNyeSpor(nye.map((f) => FILSPOR + f.id))
      }
      if (feil.length > 0) throw new Error(feil.join(' '))
    },
    [filsporArrangement, kanLasteOppLøpsspor, delingskode, server],
  )

  /**
   * Filer sluppet på vinduet. Spor går rett til sporlista; løypefiler og kart
   * går til versjonsdialogen, eller til oppstartsbildet når ingen
   * arrangement er åpent. Se `lib/filslipp.ts`.
   */
  const [slipp, setSlipp] = useState<Slipp | null>(null)
  const dras = useVinduslipp((s) => {
    // Sammenligningen tar imot kartfiler selv; resten hører ikke til der.
    // Kartarkivet (også det bak «Innlogging») har sitt eget slippfelt, og et
    // slipp ved siden av skal ikke åpne «Nytt løp» bak dialogen.
    if (sammenligning || visKartarkiv || visKlubbprofil || innlogging) return
    if (!loaded) {
      setSlipp(s)
      return
    }
    const spor = s.filer.filter((f) => filtype(f) === 'spor')
    const andre = s.filer.filter((f) => filtype(f) !== 'spor')
    if (spor.length > 0) {
      // Et spor fra et løp vises ikke i Poster eller Kart, så det går til Spor.
      if (område === 'felt' || område === 'kart') setOmråde('spor')
      setSporDialog(true)
      lastOppSpor(spor).catch((err) =>
        setError(err instanceof Error ? err.message : 'Fikk ikke lest sporfila.'),
      )
    }
    if (andre.length > 0 && (kan('løyper') || kan('kart'))) {
      setVersjoner((v) => v ?? 'alle')
      setSlipp({ id: s.id, filer: andre })
    }
  })
  // Versjonsdialogen lastes inn når den trengs, så slippet må bli stående til
  // den er lukket (eller arrangementet er åpnet, for oppstartsbildet). Ellers
  // ville det spilt av igjen neste gang et av dem monteres.
  useEffect(() => {
    if (loaded && !versjoner) setSlipp(null)
  }, [loaded, versjoner])
  const slippflate = dras && !sammenligning && !visKartarkiv && !innlogging ? (
    <div className="slippflate" aria-hidden="true">
      <span>Slipp filene her: løypefil, kart eller GPX/FIT-spor</span>
    </div>
  ) : null

  const slettFilspor = useCallback(
    async (enhet: string) => {
      if (!filsporArrangement) return
      const id = enhet.slice(FILSPOR.length)
      const liste = (await db.hentFilspor(filsporArrangement)).filter((f) => f.id !== id)
      await db.lagreFilspor(filsporArrangement, liste)
      setFilspor(liste)
    },
    [filsporArrangement],
  )

  /** Postene som vises, med posisjon, til postsjekken i Loggspor. */
  const sjekkposter = useMemo((): Postpunkt[] | null => {
    if (!georef || !sporDialog) return null
    return listeposter.map((c) => {
      const p = positionOf(c)
      const { lat, lon } = mmToWgs84(georef, p.x, p.y)
      const navn =
        c.kind === 'start' ? 'S' : c.kind === 'finish' ? 'M' : kortKode(c, statuses.get(c.id))
      return { id: c.id, navn, lat, lon }
    })
  }, [georef, sporDialog, listeposter, positionOf, statuses])
  useEffect(() => {
    if (!henterSpor || !delingskode) return
    let avbrutt = false
    const hent = () => {
      if (document.visibilityState !== 'visible') return
      setSporLaster(true)
      hentSpor(server, delingskode)
        .then((liste) => {
          if (avbrutt) return
          setSpor(liste)
          setSporFeil(null)
          setNå(Date.now())
        })
        .catch((feil) => {
          if (avbrutt) return
          setSporFeil(
            `Fikk ikke hentet sporene${feil instanceof Error ? `: ${feil.message}` : '.'}`,
          )
        })
        .finally(() => {
          if (!avbrutt) setSporLaster(false)
        })
    }
    hent()
    const timer = window.setInterval(hent, 30_000)
    document.addEventListener('visibilitychange', hent)
    return () => {
      avbrutt = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hent)
    }
  }, [henterSpor, delingskode, server])

  const sporliste = useMemo(() => sporvalg(alleSpor), [alleSpor])

  /**
   * Poster og Kart viser bare lagets loggspor: fra telefonen eller klokka i
   * utsettingen og kontrollen. Spor fra løpet (klokkeløp, GPX og FIT) hører
   * til Spor, og blir ikke liggende i kartet når man kommer derfra. Løyper
   * viser begge: løypeleggeren vil se hvor løperne faktisk gikk.
   */
  const bareLagetsSpor = område === 'felt' || område === 'kart'
  const visesIKartet = useCallback(
    (enhet: string) => visteSpor.has(enhet) && !(bareLagetsSpor && (erLøpsspor(enhet) || erFilspor(enhet))),
    [visteSpor, bareLagetsSpor],
  )

  /** Sporene som er slått på, i kartkoordinater. */
  const sporIKartet = useMemo((): Kartspor[] => {
    if (!georef || visteSpor.size === 0) return []
    const farger = new Map(sporliste.map((v) => [v.enhet, v.farge]))
    return alleSpor
      .filter((s) => visesIKartet(s.enhet) && farger.has(s.enhet))
      .map((s) => ({
        id: s.enhet,
        farge: farger.get(s.enhet)!,
        segmenter: delISegmenter(s.punkter, (lat, lon) => {
          const [x, y] = wgs84ToMm(georef, lat, lon)
          return { x, y }
        }),
      }))
  }, [georef, alleSpor, sporliste, visteSpor, visesIKartet])

  // --- Engangsløype på eget kart: sporet og stemplingene fra kartarkivet ---
  //
  // Se lib/engangsloype.ts og lib/stemplingsmerker.ts. Sporet står alltid
  // under løypa i Løyper, farget etter farten og med minuttene
  // (lib/engangsspor.ts); stemplingene står som merker der løperen var, og
  // klokkeavviket flytter dem alle like mye. Avviket lagres på arrangementet
  // og sendes med løypene.
  const engangsbestilling = loaded?.stored.engangsløype
  const engangsavvik = engangsbestilling?.stemplinger
    ? (engangsbestilling.klokkeavvik ?? engangsbestilling.stemplinger.klokkeavvik)
    : null
  const engangsspor = useMemo((): Kartspor | null => {
    const punkter = engangsbestilling?.spor
    if (!georef || !punkter || punkter.length < 2) return null
    const tilMm = (lat: number, lon: number) => wgs84ToMm(georef, lat, lon)
    const når = (art: 's' | 'm') => {
      const p = engangsbestilling.stemplinger?.poster.find((q) => q.art === art)
      return p && engangsavvik !== null ? p.t + engangsavvik * 1000 : undefined
    }
    const { biter, minutter } = sporMedTid(punkter, tilMm, { fra: når('s'), til: når('m') })
    return {
      id: 'engangsspor',
      farge: '#e5132b',
      ...(biter ? { biter } : {}),
      minutter,
      segmenter: delISegmenter(punkter, (lat, lon) => {
        const [x, y] = wgs84ToMm(georef, lat, lon)
        return { x, y }
      }),
    }
  }, [georef, engangsbestilling, engangsavvik])
  const engangsmerker = useMemo((): Kartstempling[] | undefined => {
    const { spor: punkter, stemplinger } = engangsbestilling ?? {}
    if (!georef || !punkter || !stemplinger || engangsavvik === null) return undefined
    return stemplingsmerker(punkter, stemplinger, engangsavvik).map((m) => {
      const [x, y] = wgs84ToMm(georef, m.lat, m.lon)
      return { x, y, navn: m.navn, tid: m.tid }
    })
  }, [georef, engangsbestilling, engangsavvik])
  const engangsforslag = useMemo(() => {
    const { spor: punkter, stemplinger } = engangsbestilling ?? {}
    if (!georef || !punkter || !stemplinger || engangsavvik === null) return undefined
    const p = postforslag(punkter, stemplinger, engangsavvik)
    return {
      forslag: p.forslag.map(({ lat, lon, merker, ...f }) => {
        const [x, y] = wgs84ToMm(georef, lat, lon)
        const mm = merker?.map((m) => {
          const [mx, my] = wgs84ToMm(georef, m.lat, m.lon)
          return { x: mx, y: my }
        })
        return { ...f, x, y, ...(mm ? { merker: mm } : {}) }
      }),
      rekkefølge: p.rekkefølge,
      utenfor: p.utenfor,
    }
  }, [georef, engangsbestilling, engangsavvik])
  const endreEngangsavvik = useCallback(
    (sek: number) => {
      const id = loaded?.stored.id
      if (!id) return
      void endreArrangement(id, (e) =>
        e.engangsløype ? { engangsløype: { ...e.engangsløype, klokkeavvik: sek } } : {},
      )
    },
    [loaded?.stored.id, endreArrangement],
  )
  // Auto (`Engangsbestilling.auto`): løypeleggeren har lagt postene på
  // merkene av seg selv, og løypa sendes til kartarkivet så snart kartet og
  // påtrykket er klare. Flagget fjernes først, så en ny innlasting eller en
  // feil lar personen gjøre resten selv.
  const [autoSend, setAutoSend] = useState(false)
  const autoEngangs = loaded?.stored.engangsløype?.auto === true
  const autoLagt = useCallback(() => {
    const id = loaded?.stored.id
    if (!id) return
    void endreArrangement(id, (e) =>
      e.engangsløype ? { engangsløype: { ...e.engangsløype, auto: false } } : {},
    )
    setAutoSend(true)
  }, [loaded?.stored.id, endreArrangement])
  useEffect(() => {
    if (!autoSend || !georef || !paatrykk || senderEngangs !== null) return
    setAutoSend(false)
    void sendEngangs()
  }, [autoSend, georef, paatrykk, senderEngangs, sendEngangs])
  const sporILøyper = useMemo(
    () => (engangsspor ? [...sporIKartet, engangsspor] : sporIKartet),
    [sporIKartet, engangsspor],
  )

  // --- Avspillingen av sporene ---
  //
  // Se lib/useAvspilling.ts.
  /** Avspillingen kan vises i 3D: kartet ligger der Kartverket har høydemodellen. */
  const kan3D = useMemo(() => (loaded ? kanTerreng(loaded.mapData, georef) : false), [loaded?.mapData, georef]) // eslint-disable-line react-hooks/exhaustive-deps
  const {
    navngiLøper,
    justertStart,
    kameravalg,
    velgKamera,
    terreng,
    setSporskala,
    tilpassKartet,
    postplass,
    sporkartlag,
    utvalgsstørrelse,
    avspillingslag,
    publikumsresultater,
    avspillingsspor,
    alleAvspillingsspor,
    vekslPublikum,
    sporILøypa,
    klasseliste,
    vegvalgene,
    valgtStrekk,
    valgtDrag,
    avspillingsklokke,
    avspillingsfokus,
    visUtvalg,
    velgKlasseutvalg,
    velgAvspillingsløype,
    valgtKlasse,
    spillAv,
    publikumsløp,
    løpssporHentet,
    lukkAvspilling,
    flereLøp,
    avspillingsklasse,
    avspillingsgrunnlag,
  } = useAvspilling({
    avspillingsvalg,
    setAvspillingsvalg,
    arrangementId: loaded?.stored.id,
    event,
    georef,
    kan3D,
    statuses,
    server,
    delingskode,
    kanFøre,
    bareAvspilling: Boolean(loaded?.stored.avspilling),
    innlogget,
    avspillingsside,
    forhåndsvisPublikum,
    publikumsvisning,
    somPublikum,
    setSomPublikum,
    setPublikumsfane,
    område,
    setOmråde,
    setView,
    setSporløype,
    spor,
    filspor,
    løpsspor,
    setLøpsspor,
    alleSpor,
    sporliste,
    visteSpor,
    setVisteSpor,
    nyeSpor,
    setNyeSpor,
    oppdaterLøpsspor,
    setSporFeil,
    setSporDialog,
  })

  /** Det TV-visningen av avspillingen viser i stripa under kartet. */
  const tvvisning = {
    tittel: loaded?.stored.title ?? '',
    undertittel: valgtKlasse?.navn ?? course?.name,
    // Følges en løper, lager kameraet utsnittet selv.
    onTilpass: () => {
      if (!avspillingsvalg?.følg) tilpassKartet()
    },
    onSkala: setSporskala,
  }

  /**
   * Den gaflede løypa i kartet. I avspillingen står gaflingen til løperen som
   * følges, eller til strekket som er valgt, fram.
   */
  const framhevet =
    course && (område === 'spor' || avspillingsside)
      ? framhevetGafling(course, avspillingsvalg, alleAvspillingsspor)
      : null
  const gafletIKartet = useMemo(
    () => (event && course && framhevet ? gafletVisning(event, course, framhevet) : gaflet),
    [event, course, framhevet, gaflet],
  )
  /** Det som står svakt i kartet: de andre gaflingene, og i avspillingen av ett drag også de andre dragene. */
  const svakt = useMemo(
    () =>
      event && course && valgtDrag?.løype === course.id
        ? utenforDraget(event, course, valgtDrag.nr, framhevet)
        : gafletIKartet?.svakt,
    [event, course, valgtDrag, framhevet, gafletIKartet],
  )

  /** De andre i laget, i kartkoordinater, klare til å tegnes. */
  const lagIKartet = useMemo(() => {
    if (!georef) return []
    return andres(lagPosisjoner, enhetId, nå).map((p) => {
      const [x, y] = wgs84ToMm(georef, p.lat, p.lon)
      const rolle = rollenavn(p.rolle)
      return {
        id: p.enhet,
        x,
        y,
        navn: p.navn,
        undertekst: [rolle?.toLowerCase(), alderTekst(p.tid, nå)]
          .filter(Boolean)
          .join(' · '),
        gammel: nå - Date.parse(p.tid) >= GAMMEL_MS,
      }
    })
  }, [georef, lagPosisjoner, enhetId, nå])

  const distanceTo = useCallback(
    (control: Control): number | null => {
      if (!gps || !georef) return null
      const p = positionOf(control)
      const target = mmToWgs84(georef, p.x, p.y)
      return haversineM(
        gps.coords.latitude,
        gps.coords.longitude,
        target.lat,
        target.lon,
      )
    },
    [gps, georef, positionOf],
  )

  /**
   * Laster ned postene som GPX, til en GPS-klokke eller håndholdt GPS.
   *
   * Eksporten følger løypevalget i toppbaren: den som skal ut med én løype vil
   * ikke ha alle arrangementets poster på klokka, og den som setter ut hele
   * arrangementet vil ha dem alle. Se lib/gpx.ts for hva fila inneholder.
   */
  const eksporterGpx = useCallback(() => {
    if (!loaded || !georef) return
    void import('./lib/gpx').then(({ byggGpx, gpxFilnavn, gpxPunkter }) => {
      const gpx = byggGpx(gpxPunkter(listeposter, statuses, georef), {
        navn: course ? `${loaded.stored.title} – ${course.name}` : loaded.stored.title,
        tid: new Date().toISOString(),
      })
      lastNedFil(
        new Blob([gpx], { type: 'application/gpx+xml' }),
        gpxFilnavn(loaded.stored, course?.name),
      )
    })
  }, [loaded, georef, listeposter, statuses, course])

  // --- Kalibrering ---

  /**
   * Om det er målt inn punkter som ikke er lagret som kalibrering. Punktene
   * tas i bruk først på knapp, og et panel som lukkes uten det, skal ikke se
   * ut som en kalibrering som er gjort.
   */
  const kalibreringUlagret = useMemo(() => {
    if (calPoints.length === 0) return false
    const lagret = georef ? utenJustering(georef) : null
    const lagrede = lagret?.kind === 'kalibrering' ? lagret.points : []
    return !(
      lagrede.length === calPoints.length &&
      lagrede.every(
        (p, i) =>
          p.x === calPoints[i]!.x &&
          p.y === calPoints[i]!.y &&
          p.lat === calPoints[i]!.lat &&
          p.lon === calPoints[i]!.lon,
      )
    )
  }, [calPoints, georef])

  // Kalibreringen er over når ingen punkter pekes ut og panelet er lukket —
  // lagret, nullstilt eller lagt fra seg. Da går hovedkartet tilbake til
  // utsnittet sitt.
  useEffect(() => {
    if (kalibrererHele && !picking && !ventendePunkt && !overlegg && innstillinger === null) {
      setKalibrererHele(false)
    }
  }, [kalibrererHele, picking, ventendePunkt, overlegg, innstillinger])

  const handlePickPoint = useCallback(
    (x: number, y: number) => {
      if (!picking) return
      // Punktet skal måles inn mot et bakgrunnskart: posisjonen kommer først
      // når brukeren har funnet det samme stedet der, se BakgrunnskartDialog.
      if (picking === 'kart') {
        setVentendePunkt({ x, y })
        setPicking(null)
        return
      }
      if (!gps || !erFersk(gpsMottatt.current, Date.now())) {
        setError(
          gps
            ? 'GPS-posisjonen er for gammel. Vent til telefonen har funnet den igjen.'
            : 'Ingen GPS-posisjon ennå. Vent til posisjonen er funnet.',
        )
        return
      }
      setCalPoints((prev) => [
        ...prev,
        {
          x,
          y,
          lat: gps.coords.latitude,
          lon: gps.coords.longitude,
          kilde: 'gps',
        },
      ])
      setPicking(null)
      // Tilbake til kartfanen, så resultatet kan vurderes og lagres med én gang.
      setInnstillinger('kart')
    },
    [picking, gps],
  )

  /**
   * Posisjonen bakgrunnskartet skal åpnes på.
   *
   * Har appen alt en georeferering — kartets egen eller en halvferdig
   * kalibrering — vet den omtrent hvor punktet ligger, og da er det bortkastet
   * å be brukeren lete seg fram fra hele Norge. Er den ikke god nok, flyttes
   * kartet uansett med fingeren.
   */
  const gjetningForPunkt = useMemo(() => {
    if (!ventendePunkt || !georef) return null
    return mmToWgs84(georef, ventendePunkt.x, ventendePunkt.y)
  }, [ventendePunkt, georef])

  /** Der midten av kartet ligger i terrenget, når appen vet det. */
  const kartmidte = useMemo(() => {
    if (!loaded || !georef) return null
    const [vest, sør, øst, nord] = loaded.mapData.bounds
    const [x, y] = synthToMm((vest + øst) / 2, (sør + nord) / 2, loaded.mapData.crs)
    return mmToWgs84(georef, x, y)
  }, [loaded, georef])

  /** Tar imot punktet brukeren pekte ut i bakgrunnskartet. */
  const brukKartpunkt = useCallback(
    (posisjon: { lat: number; lon: number }, visning: Kartvisning) => {
      if (!ventendePunkt) return
      setCalPoints((prev) => [
        ...prev,
        { ...ventendePunkt, lat: posisjon.lat, lon: posisjon.lon, kilde: 'kart' },
      ])
      setVentendePunkt(null)
      setSisteBakgrunnsvisning(visning)
      // Neste punkt ligger som regel i samme skog, og skal slippe å lete seg
      // fram dit på nytt.
      void db.setMeta('bakgrunnskartVisning', visning)
      setInnstillinger('kart')
    },
    [ventendePunkt],
  )

  const saveGeoref = useCallback(
    async (next: Georef) => {
      if (!loaded) return
      await db.saveGeoref(loaded.stored.id, next)
      setGeoref(next)
      // Kalibreringen er ferdig, og da er kartet det man vil se — ikke panelet
      // som står i veien for det.
      setInnstillinger(null)
      if (veiviserRetur) {
        setVeiviser(veiviserRetur)
        setVeiviserRetur(null)
      }
      // Ut til de andre enhetene med én gang, ikke ved neste runde.
      void kjørSynk()
    },
    [loaded, kjørSynk, veiviserRetur],
  )

  const lagreNavn = useCallback(async (neste: Person) => {
    await db.savePerson(neste)
    setPerson(neste)
    setRedigererNavn(false)
  }, [])

  const kartkropp = loaded?.stored.kartkropp ?? null
  const beskjæring = useMemo(() => {
    if (!beskjærer || !loaded || !event) return null
    const [v, sør, ø, n] = loaded.mapData.bounds
    const [x0, y0] = synthToMm(v, sør, loaded.mapData.crs)
    const [x1, y1] = synthToMm(ø, n, loaded.mapData.crs)
    const kartboks = boks([
      { x: x0, y: y0 },
      { x: x1, y: y1 },
    ])
    const ark = alleArk(event, paatrykk)
    const innenfor = ark && {
      minX: Math.max(ark.minX, kartboks.minX),
      minY: Math.max(ark.minY, kartboks.minY),
      maxX: Math.min(ark.maxX, kartboks.maxX),
      maxY: Math.min(ark.maxY, kartboks.maxY),
    }
    const harForslag =
      Boolean(innenfor) && innenfor!.minX < innenfor!.maxX && innenfor!.minY < innenfor!.maxY
    const forslag: Boks = harForslag ? innenfor! : kartboks
    const grunnlag: Boks = kartkropp ?? forslag
    const vist = kroppDrag
      ? justerKropp(grunnlag, kroppDrag.h, kroppDrag, MINSTE_KROPP_MM)
      : grunnlag
    return {
      grunnlag,
      vist,
      forslag: harForslag ? forslag : null,
      forslagIBruk: Boolean(kartkropp) && harForslag && sammeBoks(kartkropp!, forslag),
      håndtak: KROPPHÅNDTAK.map(
        (h): DragHandle => ({
          id: `kr|${h}`,
          point: kropphåndtakPunkt(vist, h),
          stil: 'kropp',
          kant: h,
        }),
      ),
    }
  }, [beskjærer, loaded, event, paatrykk, kartkropp, kroppDrag])

  const alleKartversjoner = useMemo(
    () => (loaded ? loaded.revisions.filter((r): r is MapRevision => r.kind === 'kart') : []),
    [loaded],
  )
  /**
   * Originalene «Sammenlign kart» kan holde kartet opp mot, utenom
   * kartversjonene: filene fra disken som er åpnet før (lib/originalfiler.ts)
   * og kartene i kartarkivet, først de arrangementet bygger på.
   */
  const sammenligningsoriginaler = (): Sammenligningskilde[] => {
    const filer = husketeOriginaler().map(({ kart, buffer }) => ({
      id: `husket:${kartId(kart)}`,
      navn: kart.navn,
      merknad: 'Fra disken',
      hent: () => lesKartfil(buffer),
      fil: async () => buffer,
      rapportkart: kart,
    }))
    const brukt = new Set(alleKartversjoner.flatMap((r) => (r.arkivkart ? [r.arkivkart] : [])))
    const vektor = /\.(ocd|omap|xmap)$/i
    const arkiv = (kartarkiv?.kart ?? [])
      .filter((a) => vektor.test(a.filnavn))
      .sort((a, b) => Number(brukt.has(b.id)) - Number(brukt.has(a.id)))
      .map((a) => ({ id: a.id, navn: a.navn }))
    // Et kart arrangementet bygger på, som ikke står i lista (lista er ikke hentet).
    for (const id of brukt) {
      if (!arkiv.some((a) => a.id === id)) arkiv.unshift({ id, navn: 'Originalen i kartarkivet' })
    }
    return [
      ...filer,
      ...arkiv.map((a) => ({
        id: `arkiv:${a.id}`,
        navn: a.navn,
        merknad: brukt.has(a.id) ? 'Kartarkivet, kartet bygger på det' : 'Kartarkivet',
        hent: async () => lesKartfil(await hentArkivfil(a.id)),
        fil: () => hentArkivfil(a.id),
        rapportkart: { arkivId: a.id, navn: a.navn },
      })),
    ]
  }

  /** «Sammenlign kart» fra en lagret rapport: kartet i bruk mot originalen i rapporten. */
  const sammenlignForRapport = (rapport: Kartrapport) => {
    if (!loaded) return
    const kilder = sammenligningsoriginaler()
    const ider = new Set(kilder.map((k) => k.id))
    const original = originaler(rapport)
      .map((k) => (k.arkivId ? `arkiv:${k.arkivId}` : `husket:${kartId(k)}`))
      .find((id) => ider.has(id))
    const versjon = rapport.poster
      .flatMap((p) => [p.etterKart.revId, p.førKart.revId])
      .find((id) => id && id !== loaded.stored.mapRevId && loaded.nedlastbare.has(id))
    setKartrapporter(null)
    setSammenligning({
      venstre: loaded.stored.mapRevId,
      høyre: original ?? versjon ?? loaded.stored.mapRevId,
    })
  }

  const redigerteKart = useMemo(
    () => alleKartversjoner.filter((r) => Boolean(r.endringer)),
    [alleKartversjoner],
  )
  const gjeldendeKartversjon = useMemo(
    () =>
      loaded ? alleKartversjoner.find((r) => r.id === loaded.stored.mapRevId) : undefined,
    [alleKartversjoner, loaded],
  )
  /** Klubbens fargeoppsett i utskriften, se `lib/klubbfarger.ts`. */
  const klubbfargekobling = useMemo(
    () => ({
      config: server,
      arkivkart: gjeldendeKartversjon?.kind === 'kart' ? (gjeldendeKartversjon.arkivkart ?? null) : null,
    }),
    [server, gjeldendeKartversjon],
  )
  /** Klubbens logoer og sponsorene fra arrangørsystemet i logobanken, se `lib/klubblogoer.ts`. */
  const logokobling = useMemo(
    () => ({ config: server, kode: synkKode }),
    [server, synkKode],
  )
  const fletteKilder = useMemo(
    () =>
      loaded && gjeldendeKartversjon && !gjeldendeKartversjon.raster && !loaded.mapData.bilder
        ? kilderForFletting(alleKartversjoner, gjeldendeKartversjon.id)
        : [],
    [alleKartversjoner, gjeldendeKartversjon, loaded],
  )
  const nesteKartversjon = useMemo(
    () => Math.max(0, ...alleKartversjoner.map((r) => r.n)) + 1,
    [alleKartversjoner],
  )
  const nesteLøypeversjon = useMemo(
    () =>
      loaded
        ? Math.max(
            0,
            ...loaded.revisions.filter((r) => r.kind === 'løype').map((r) => r.n),
          ) + 1
        : 1,
    [loaded],
  )

  const hentKart = useCallback(async () => {
    if (!loaded) throw new Error('Fant ikke kartfila for arrangementet.')
    const kart = await db.getMap(loaded.stored.mapRevId)
    if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
    return kart.buffer
  }, [loaded])
  /**
   * Kartet slik veivalgene i løypeleggeren regnes av det, se `kartmerke`.
   */
  const veivalgskart = useMemo<Veivalgskart>(
    () => ({
      merke: gjeldendeKartversjon?.kind === 'kart' ? kartmerke(gjeldendeKartversjon) : '',
      hvorforIkke: loaded?.mapData.bilder
        ? 'Kartet er et bilde, og da kan ikke appen finne hva som er lovlig å passere.'
        : gjeldendeKartversjon?.kind === 'kart'
          ? null
          : 'Kartfila er ikke på denne enheten.',
      projeksjon: georef ? tilProjeksjon(georef) : null,
    }),
    [gjeldendeKartversjon, loaded?.mapData.bilder, georef],
  )
  const huskUtskrift = useCallback(
    (valg: Record<string, Utskriftsvalg>) => {
      if (!loaded) return
      setUtskriftsvalg({ id: loaded.stored.id, valg })
      lagreUtskriftsvalg(loaded.stored.id, valg)
    },
    [loaded],
  )
  const åpneSporDialog = useCallback(() => setSporDialog(true), [])
  const byttKartkommentarStatus = useCallback(
    (id: string) => void endreKommentar(id, medByttetStatus, false),
    [endreKommentar],
  )
  const åpnePaatrykkInnstilling = useCallback((løypeId?: string | null) => {
    settPaatrykkStartløype(løypeId ?? null)
    setInnstillinger('paatrykk')
  }, [])
  const husLøypeIRedigerer = useCallback(
    (id: string) => {
      løypeIRedigerer.current = id
      lagreSisteVisning()
    },
    [lagreSisteVisning],
  )
  const forkastLøypelegger = useCallback(() => {
    setLøypelegger(null)
    setÅpneOppsett(0)
    åpneLøyper(område === 'layout' ? 'layout' : 'løyper')
  }, [åpneLøyper, område])
  const åpneFramdriftInnstilling = useCallback(() => setInnstillinger('framdrift'), [])
  const åpneOversikt = useCallback(() => setOversikt(true), [])
  /** Rollen velges i postlista, der filteret den gir, står. */
  const velgRolle = useCallback(async (rolle: Rolle | undefined) => {
    const nå = person ?? { firstName: '', lastName: '' }
    const { rolle: _gammel, ...uten } = nå
    const neste: Person = rolle ? { ...uten, rolle } : uten
    setPerson(neste)
    await db.savePerson(neste)
  }, [person])
  const velgPostILista = useCallback((id: string) => {
    setSelectedId(id)
    setView('kart')
    setFollowGps(false)
  }, [])
  const velgPostIKartet = useCallback((id: string | null) => {
    setSelectedId(id)
    setDrag(null)
    if (id) setOmråde('felt')
    if (!id) setMoveMode(false)
    if (id) setFollowGps(false)
  }, [])
  const flyttHåndtak = useCallback(
    (id: string, x: number, y: number) => {
      if (id.startsWith('kr|')) {
        setKroppDrag({ h: id.slice(3) as Kropphåndtak, x, y })
      } else if (id.startsWith('eu|')) {
        setUtsnittDrag({ h: id.slice(3) as Kropphåndtak, x, y })
      } else dragHåndtak(id, x, y)
    },
    [dragHåndtak],
  )
  const slippHåndtakEllerKropp = useCallback(
    (id: string, x: number, y: number) => {
      if (id.startsWith('kr|') && beskjæring) {
        const ny = justerKropp(
          beskjæring.grunnlag,
          id.slice(3) as Kropphåndtak,
          { x, y },
          MINSTE_KROPP_MM,
        )
        void lagreKartkropp(ny).finally(() => setKroppDrag(null))
      } else if (id.startsWith('eu|')) {
        const eget = eksportutsnitt.eget
        if (eget) {
          endreEksportutsnitt({
            ...eksportutsnitt,
            eget: justerKropp(eget, id.slice(3) as Kropphåndtak, { x, y }, MINSTE_KROPP_MM),
          })
        }
        setUtsnittDrag(null)
      } else slippHåndtak(id, x, y)
    },
    [beskjæring, lagreKartkropp, slippHåndtak, eksportutsnitt, endreEksportutsnitt],
  )
  const avbrytFollowGps = useCallback(() => setFollowGps(false), [])
  const avbrytHåndtak = useCallback(() => setDrag(null), [])
  const leggTilMålepunkt = useCallback(
    (x: number, y: number) => setMålepunkter((p) => [...(p ?? []), { x, y }]),
    [],
  )
  const velgKommentarIKartet = useCallback((id: string | null) => {
    setValgtKommentar(id)
    if (id) setOmråde('felt')
    if (id) setSelectedId(null)
    if (id) setFollowGps(false)
  }, [])

  // --- Visning ---

  /**
   * «?»: hjelpen for skjermbildet brukeren står i. Den står alltid framme i
   * toppbaren, så ingen må lete etter den. Det den viser, står i
   * `SKJERMHJELP` i lib/hjelp.ts.
   */
  const hjelpeknapp = (skjerm: Hjelpeområde) => (
    <button
      className="hjelpeknapp"
      data-omvisning="hjelp"
      onClick={() => setHjelp({ område: skjerm })}
      aria-label="Hjelp for dette skjermbildet"
      title="Hjelp: hva kan jeg gjøre her?"
    >
      <CircleHelp aria-hidden="true" />
    </button>
  )


  // Navnet først av alt. Uten det ville kommentarer og avkryssinger vært
  // anonyme, og da mister de meste av verdien sin i et lag. Kjenner serveren
  // brukeren, kommer navnet derfra; derfor ventes det på økta før det spørres.
  if (klar && !harNavn && !lopKartKode) {
    return (
      <div className="app">
        {slippflate}
        <div className="toppbar">
          <h1>{appnavn()}</h1>
        </div>
        <div className="innhold">
          {øktSjekket && !innlogget && <NameDialog person={person} onSave={lagreNavn} />}
        </div>
      </div>
    )
  }

  if (!loaded) {
    return (
      <div className="app">
        {slippflate}
        <div className="toppbar">
          <h1>{appnavn()}</h1>
          {hjelpeknapp('start')}
        </div>
        <div className="innhold">
          {loading || henter ? (
            <div className="midtstilt">
              <div className="laster">
                <div className="snurr" />
                <span>
                  {henter
                    ? `${henter.steg}${
                        henter.andel !== null
                          ? ` ${Math.round(henter.andel * 100)} %`
                          : ''
                      }`
                    : loading}
                </span>
              </div>
            </div>
          ) : (
            <>
              {kartfeil && (
                <Kartfeillinje
                  kartfeil={kartfeil}
                  onErstatt={(fil) => erstattKartfil(kartfeil.eventId, fil)}
                  onLukk={() => setKartfeil(null)}
                />
              )}
              <ImportView
                slipp={slipp}
                existing={events}
                hentStatuser={db.getStatuses}
                hentPostIder={hentPostIder}
                oppdaterStatuser={oppdaterStatuser}
                person={person}
                onEditName={() =>
                  innlogget ? setInnlogging(true) : setRedigererNavn(true)
                }
                onOpen={(id) => void åpneFraLista(id)}
                onDelete={slettArrangement}
                eierPåServeren={eierPåServeren}
                onImport={importEvent}
                onBliMed={bliMed}
                påServeren={påServeren.filter(
                  (fjernt) => !events.some((e) => e.id === fjernt.id),
                )}
                innlogget={innlogget !== null}
                // Bare der serveren kjenner brukeren: passnøkler, passord,
                // brukerne (for en administrator) og logg ut.
                onInnlogging={innlogget ? () => setInnlogging(true) : undefined}
                onKlubbprofil={!innlogget && kanStyreKlubbprofil ? () => setVisKlubbprofil(true) : undefined}
                personvernUrl={serverSvarte ? `${server.url}/personvern` : undefined}
                kildekodeUrl={serverSvarte ? `${server.url}/kildekode` : undefined}
                sisteVisning={sisteBakgrunnsvisning}
                egenPosisjon={
                  gps ? { lat: gps.coords.latitude, lon: gps.coords.longitude } : null
                }
                onTrengerPosisjon={startGps}
                venter={venter}
                onGlemVenter={() => setVenter(null)}
                onHjelp={(start) => setHjelp({ start })}
                kartarkiv={kartarkiv?.kart ?? []}
                onHentFraKartarkiv={(id) => hentFraKartarkiv(server, id)}
                onKartarkiv={kartarkiv?.kanStyre ? () => setVisKartarkiv(true) : undefined}
                brukArkivkart={brukArkivkart}
                bibliotek={bibliotek}
                serverUrl={server.url}
              />
              {error && (
                <p className="feil" style={{ textAlign: 'center' }}>
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {innlogging && innlogget && (
          <Suspense fallback={null}>
            <InnloggingDialog
              config={server}
              navn={innlogget.navn}
              onClose={() => {
                setInnlogging(false)
                setKartarkivRunde((n) => n + 1)
              }}
            />
          </Suspense>
        )}

        {visKlubbprofil && (
          <Suspense fallback={null}>
            <KlubbprofilDialog config={server} onClose={() => setVisKlubbprofil(false)} />
          </Suspense>
        )}

        {visKartarkiv && (
          <Suspense fallback={null}>
            <KartarkivDialog
              config={server}
              onClose={() => {
                setVisKartarkiv(false)
                setKartarkivRunde((n) => n + 1)
              }}
              onBruk={(id) => {
                setVisKartarkiv(false)
                setKartarkivRunde((n) => n + 1)
                setBrukArkivkart((forrige) => ({ id, n: (forrige?.n ?? 0) + 1 }))
              }}
            />
          </Suspense>
        )}

        {redigererNavn && (
          <NameDialog
            person={person}
            onSave={lagreNavn}
            onClose={() => setRedigererNavn(false)}
          />
        )}
        {hjelp && (
          <HjelpDialog
            område={hjelp.område ?? 'start'}
            start={hjelp.start}
            onLukk={() => setHjelp(null)}
          />
        )}
      </div>
    )
  }

  // Samme telling som i lista: også start og mål må settes ut. Framdriften
  // leses fra lib/status.ts, så den ikke skrives ned på nytt her.
  const gjenstår = listeposter.filter(
    (c) => !erUtsatt(statuses.get(c.id)?.state ?? 'planlagt'),
  ).length

  const kanMåle = harMålestokk(loaded.mapData.crs)
  const måler = målepunkter !== null && !picking && !tegnemodus
  const målt = målepunkter ? måling(målepunkter, loaded.mapData.crs) : null
  /** Slår måleverktøyet av og på. Påslått tar det over trykkene i kartet. */
  const vekslMåling = () => {
    setMålepunkter((p) => (p ? null : []))
    setTegnemodus(null)
    setPilStart(null)
    setMoveMode(false)
    setFlytterKommentar(false)
  }
  const vekslMålestokk = () => {
    const ny = !visMålestokk
    setVisMålestokk(ny)
    void db.setMeta('visMålestokk', ny)
  }
  const vekslLøsteIKartet = (ny: boolean) => {
    setVisLøsteIKartet(ny)
    void db.setMeta('visLøsteIKartet', ny)
  }

  const startBeskjæring = (retur: Område | null = null) => {
    setBeskjærRetur(retur)
    setBeskjærer(true)
    setSelectedId(null)
    setValgtKommentar(null)
    setMoveMode(false)
    setTegnemodus(null)
    setPilStart(null)
    setMålepunkter(null)
    setFollowGps(false)
  }
  const sluttBeskjæring = (gåTilbake = false) => {
    setBeskjærer(false)
    setKroppDrag(null)
    if (veiviserRetur) {
      setVeiviser(veiviserRetur)
      setVeiviserRetur(null)
      setBeskjærRetur(null)
      return
    }
    if (gåTilbake && beskjærRetur) {
      setOmråde(beskjærRetur)
    }
    setBeskjærRetur(null)
  }

  /*
   * Verktøyene, sortert etter området de hører til.
   *
   * Hver rad bærer tilstanden sin — versjonsnummeret, om synkingen henger
   * etter, hvilken målestokk påtrykket står i — så den er å lese uten å åpne
   * noe. Et gult merke på en rad arves av området den står i.
   *
   * Det som gjelder løpet selv, og ikke kartet, løypene eller postene, står i
   * Oppsett (`oppsettverktoy`), og det som gjelder deg og appen, i `appverktoy`.
   */
  const versjonsmerke = `v${loaded.courseRev.n}${feltEndringer.length > 0 ? '*' : ''}`
  const kartversjon = loaded.revisions.find(
    (r) => r.kind === 'kart' && r.id === loaded.stored.mapRevId,
  )?.n
  const delt = Boolean(loaded.stored.shareCode)
  const delingMerke =
    sync.phase === 'feil'
      ? 'feil'
      : sync.phase === 'synker'
        ? 'synker'
        : sync.pending > 0
          ? `${sync.pending} venter`
          : tilgang?.privat
            ? 'privat'
            : 'delt'
  /** Tilstanden som ikon, til knappen i toppbaren når arrangementet er delt. */
  const delingsikon =
    sync.phase === 'feil' ? (
      <CloudAlert aria-hidden="true" />
    ) : sync.phase === 'synker' ? (
      <RefreshCw aria-hidden="true" />
    ) : sync.pending > 0 ? (
      <>
        <CloudUpload aria-hidden="true" />
        <span aria-hidden="true">{sync.pending}</span>
      </>
    ) : (
      <CloudCheck aria-hidden="true" />
    )
  // Bare når det finnes noen å sende til. Køen fylles også i et arrangement
  // som ikke er delt, og der venter ingenting på noen.
  const delingVarsel = delt && (sync.pending > 0 || sync.phase === 'feil')

  const trinnverktoy: Verktoy = {
    id: 'trinn',
    ikon: ListChecks,
    navn: 'Trinn og sjekklister',
    kort: 'Trinn og sjekk\u00adlister',
    merkelapp: strengModus ? 'streng modus' : undefined,
    hjelp: 'Hvilke trinn en post går gjennom, og hva som skal sjekkes på hvert',
    ariaLabel: 'Trinn og sjekklister',
    onClick: () => setInnstillinger('framdrift'),
  }
  const feltverktoy: Verktoy[] = [
    {
      id: 'oversikt',
      ikon: TableProperties,
      navn: 'Postoversikt',
      hjelp: 'Alle postene i en tabell — sett status eller gi oppgaver til mange',
      ariaLabel: 'Postoversikt',
      onClick: () => setOversikt(true),
    },
    trinnverktoy,
    ...(gjest
      ? []
      : ([
    {
      id: 'spor',
      ikon: Footprints,
      navn: 'Loggspor',
      merkelapp: (() => {
        const n = [...visteSpor].filter(visesIKartet).length
        return n > 0 ? `${n} vises` : undefined
      })(),
      hjelp: 'Vis hvor de i klubben har gått i dag',
      ariaLabel: 'Loggspor for klubben',
      onClick: () => setSporDialog(true),
    },
    {
      // Klokka har sitt hjem under Eksport. Raden står her også
      // fordi det er i skogen klokka brukes, og her man leter etter den.
      id: 'klokke',
      ikon: Watch,
      navn: 'Garmin-klokke',
      merkelapp: delt ? undefined : 'del først',
      hjelp: 'Koble klokka, så den viser vei til postene og krysser dem av',
      ariaLabel: 'Garmin-klokke',
      onClick: () => setKlokkeDialog(true),
    },
        ] satisfies Verktoy[])),
  ]

  /** Lappene i kartet som er merket «Gjelder kartet». */
  const kartlapper = kartkommentarer.length

  /** Kartmenyen, i tre bolker: kartet selv, det som er endret i det, og visningen her. */
  const kartverktoy: Verktoy[] = [
    ...(!kanRedigereKart
      ? []
      : [
          {
            id: 'rediger-kart',
            ikon: PencilRuler,
            navn: 'Rediger kartet',
            hjelp: 'Tegn, flytt og slett kartobjekter, og lagre som ny kartversjon',
            ariaLabel: 'Rediger kartet',
            // Står redigereren alt i live bak beskjæringen, er det den som
            // skal fram igjen, med historikken sin.
            onClick: () => {
              sluttBeskjæring()
              if (!kartredigerer) setKartredigerer(true)
            },
          },
        ]),
    {
      id: 'bakgrunnskart',
      bolk: 'Kartet',
      ikon: Layers,
      navn: 'Kartfil og kartversjoner',
      kort: 'Kartfil og versjoner',
      merkelapp: kartversjon ? `v${kartversjon}` : undefined,
      hjelp: 'Bytt kartfil, eller gå tilbake til en tidligere',
      ariaLabel: 'Kartfil og kartversjoner',
      onClick: () => setVersjoner('kart'),
    },
    {
      id: 'kalibrering',
      bolk: 'Kartet',
      ikon: Crosshair,
      navn: 'Kalibrering',
      merkelapp: kalibreringUlagret
        ? 'ikke lagret'
        : !georef
          ? 'mangler'
          : georef.kind === 'kalibrering'
            ? 'kalibrert'
            : 'georeferert',
      hjelp: 'Hvor kartet ligger i terrenget, så GPS og poster havner riktig',
      varsel: kalibreringUlagret || !georef,
      ariaLabel: 'Kalibrering av kartet',
      onClick: () => setInnstillinger('kart'),
    },
    {
      id: 'kartinfo',
      bolk: 'Kartet',
      ikon: Info,
      navn: 'Kartopplysninger',
      kort: 'Kart\u00adopplysninger',
      merkelapp: loaded.stored.kartinfo?.navn ?? (loaded.stored.kartinfo ? undefined : 'mangler'),
      hjelp: 'Kartnavn, utgitt og revidert år, ekvidistanse og karteier — trykkes på arket',
      ariaLabel: 'Kartopplysninger',
      onClick: () => setKartopplysninger(true),
    },
    {
      id: 'beskjær',
      bolk: 'Kartet',
      ikon: Crop,
      navn: 'Arbeidsområde (beskjær kartet)',
      kort: 'Beskjær kartet',
      merkelapp: kartkropp ? 'beskåret' : 'hele kartet',
      hjelp: 'Velg området av kartet arrangementet bruker. Resten skjules og tegnes ikke',
      ariaLabel: 'Arbeidsområde og beskjæring av kartet',
      onClick: () => startBeskjæring(null),
    },
    ...(!moduler.has('kart')
      ? []
      : [
    {
      id: 'sammenlign-kart',
      bolk: 'Endringer i kartet',
      ikon: GitCompare,
      navn: 'Sammenlign kart',
      hjelp: 'To kartversjoner, eller en ny kartfil, ved siden av hverandre — zoom og panorer i begge samtidig',
      ariaLabel: 'Sammenlign kartversjoner',
      onClick: () => {
        const andre = loaded.revisions
          .filter((r): r is MapRevision => r.kind === 'kart')
          .filter((r) => r.id !== loaded.stored.mapRevId && loaded.nedlastbare.has(r.id))
          .sort((a, b) => b.n - a.n)
        setSammenligning({
          venstre: loaded.stored.mapRevId,
          høyre: andre[0]?.id ?? loaded.stored.mapRevId,
        })
      },
    } satisfies Verktoy,
        ]),
    ...(fletteKilder.length > 0 && moduler.has('kart')
      ? [
          {
            id: 'kartfletting',
            bolk: 'Endringer i kartet',
            ikon: GitMerge,
            navn: 'Overfør endringer',
            merkelapp: `fra ${fletteKilder.map((k) => `v${k.n}`).join(', ')}`,
            hjelp: 'Legg det som er rettet i appen på tidligere kartversjoner, inn på kartet som er i bruk',
            varsel: true,
            ariaLabel: 'Overfør kartendringer fra tidligere versjoner',
            onClick: åpneKartfletting,
          },
        ]
      : []),
    ...((redigerteKart.length > 0 || kartlapper > 0) && moduler.has('kart')
      ? [
          {
            id: 'kartendringer',
            bolk: 'Endringer i kartet',
            ikon: FileDiff,
            navn: 'Endringer til karttegneren',
            kort: 'Til kart\u00adtegneren',
            merkelapp: [
              redigerteKart.length > 0
                ? `${redigerteKart.length} ${redigerteKart.length === 1 ? 'versjon' : 'versjoner'}`
                : null,
              kartlapper > 0 ? `${kartlapper} ${kartlapper === 1 ? 'lapp' : 'lapper'}` : null,
            ]
              .filter(Boolean)
              .join(', '),
            hjelp: 'PDF, GPX eller GeoJSON av det som er endret i kartet, og kommentarene som gjelder kartet',
            ariaLabel: 'Kartendringer til karttegneren',
            onClick: () => setKartendringer(true),
          },
        ]
      : []),
    ...(rapportlager && moduler.has('kart')
      ? [
          {
            id: 'kartrapporter',
            bolk: 'Endringer i kartet',
            ikon: FileStack,
            navn: 'Rapporter til karttegneren',
            kort: 'Rapporter',
            hjelp: 'Rapportene klubben har lagret på serveren: rett kommentarene, legg til forskjeller og lag filene på nytt',
            ariaLabel: 'Rapporter til karttegneren',
            onClick: () => setKartrapporter({}),
          } satisfies Verktoy,
        ]
      : []),
    // Et kart som er et bilde, tegnes ikke av noen av tegnerne.
    ...(loaded.mapData.format === 'raster' || loaded.mapData.bilder
      ? []
      : [
          {
            id: 'rask-tegning',
            bolk: 'På denne enheten',
            ikon: Zap,
            navn: 'Rask karttegning',
            merkelapp: brukRaskTegner() ? 'på' : 'av',
            hjelp:
              'Slå den av hvis kartet ser feil ut. Gjelder bare denne enheten, og appen lastes på nytt',
            ariaLabel: brukRaskTegner() ? 'Slå av rask karttegning' : 'Slå på rask karttegning',
            onClick: () => {
              settRaskTegner(!brukRaskTegner())
              location.reload()
            },
          } satisfies Verktoy,
        ]),
  ]

  const løypeverktoy: Verktoy[] = [
    {
      id: 'løypelegging',
      ikon: Waypoints,
      navn: 'Legg løyper',
      merkelapp: utkastVenter ? 'utkast' : undefined,
      hjelp: utkastVenter
        ? 'Løypene du har lagt, er ikke lagret som versjon ennå'
        : 'Åpne løypeleggeren: legg poster og løyper på kartet',
      varsel: utkastVenter,
      ariaLabel: 'Legg løyper',
      onClick: () => åpneLøyper('løyper'),
    },
    {
      id: 'versjoner',
      ikon: History,
      navn: 'Løypeversjoner',
      // Versjonsnummeret viser hvilken utgave av løypa telefonen faktisk har.
      // Gult varsler at det er gjort rettelser i felt som ennå ikke står i
      // noen versjon — ellers ville løypa sagt noe annet enn skogen.
      merkelapp: versjonsmerke,
      hjelp:
        feltEndringer.length > 0
          ? `${feltEndringer.length} rettelser i felt er ikke tatt med i en versjon`
          : 'Last opp ny løypefil, eller gå tilbake til en tidligere',
      varsel: feltEndringer.length > 0,
      ariaLabel:
        feltEndringer.length > 0
          ? `Løypeversjoner — ${feltEndringer.length} endringer i felt som ikke er tatt med i en versjon`
          : 'Løypeversjoner',
      onClick: () => setVersjoner('løype'),
    },
    {
      id: 'rapporter',
      ikon: ClipboardCheck,
      navn: 'Kvalitetskontroll og rapporter',
      hjelp: 'Feil og advarsler i løypene, løypeoversikt, belastning og postmatrise',
      ariaLabel: 'Kvalitetskontroll og rapporter',
      // I løypeleggeren leser rapportene utkastet, ikke versjonen som er i
      // bruk — ellers sa kvalitetskontrollen «ingen avvik» om løyper som
      // ennå ikke var lagret.
      onClick: () => (iLøypelegger ? setÅpneRapport((n) => n + 1) : setRapporter(true)),
    },
  ]

  const layoutverktoy: Verktoy[] = [
    ...(kan('løyper')
      ? [
          {
            id: 'layoutredigering',
            ikon: LayoutTemplate,
            navn: 'Legg opp arket',
            merkelapp: utkastVenter ? 'utkast' : undefined,
            hjelp: 'Rammer, hvite felt, logo, tekst, postbeskrivelse og plassering av arket',
            ariaLabel: 'Legg opp arket i Utskrift',
            onClick: () => åpneLøyper('layout'),
          },
        ]
      : []),
    {
      id: 'paatrykk',
      ikon: SlidersHorizontal,
      navn: 'Kartpåtrykk',
      // Målestokken avgjør hvor stort området rundt posten er, og er den ene
      // innstillingen man vil kunne lese uten å åpne noe.
      merkelapp: målestokkTekst(paatrykk.utskriftsmålestokk),
      hjelp: 'Utskriftsmålestokk, kartnorm og størrelsen på symbolene',
      ariaLabel: `Kartpåtrykk — utskrift i ${målestokkTekst(paatrykk.utskriftsmålestokk)}`,
      onClick: () => åpnePaatrykkInnstilling(),
    },
    {
      id: 'kartinfo-layout',
      ikon: Info,
      navn: 'Kartopplysninger',
      kort: 'Kart\u00adopplysninger',
      merkelapp: loaded.stored.kartinfo?.navn ?? (loaded.stored.kartinfo ? undefined : 'mangler'),
      hjelp: 'Kartnavn, utgitt og revidert år, ekvidistanse og karteier — trykkes på arket',
      ariaLabel: 'Kartopplysninger',
      onClick: () => setKartopplysninger(true),
    },
    {
      id: 'utskrift',
      ikon: Printer,
      navn: 'Forhåndsvis og skriv ut',
      hjelp: 'Løypa på kartet som PDF, med kartvinduer og samleark — for versjonen som er i bruk',
      ariaLabel: 'Forhåndsvis og skriv ut løype som PDF',
      onClick: () => setSkriverUt(true),
    },
    {
      id: 'beskrivelser',
      ikon: IkonPostbeskrivelse,
      navn: 'Løse postbeskrivelser',
      hjelp: 'Postbeskrivelsene for seg, som PDF til å klippe opp',
      ariaLabel: 'Løse postbeskrivelser som PDF',
      onClick: () => setBeskrivelser(true),
    },
  ]

  // Eksportene selv står i sidepanelet (`Eksportpanel`); her er det som
  // åpner noe for seg, som klokka.
  const eksportverktoy: Verktoy[] = [
    // Klokka kobles gjennom delingen, og et kart uten løp deles ikke.
    ...(gjest || loaded.stored.kartprosjekt || engangs
      ? []
      : ([
          {
            id: 'klokke',
            ikon: Watch,
            navn: 'Garmin-klokke',
            merkelapp: georef ? undefined : 'ikke kalibrert',
            hjelp: 'Koble klokka til arrangementet, og last ned o-kartet til klokkas kartskjermer',
            ariaLabel: 'Garmin-klokke',
            onClick: () => setKlokkeDialog(true),
          },
        ] satisfies Verktoy[])),
  ]

  // Den serveren kjenner enheten som: fra arrangementet når det er delt, ellers
  // fra økta, så «Innlogging» finnes også der ingenting er delt ennå.
  const innloggetSom = tilgang?.bruker ?? innlogget

  /** Det må deles først: raden står, sier det, og åpner delingen. */
  const delFørst = { merkelapp: 'del først', onClick: () => setDeling(true) }
  /** Et kart uten løp og en engangsløype deles ikke, og en gjest har en lenke til enkelte løyper. */
  const kanDeles = !gjest && !loaded.stored.kartprosjekt && !engangs
  const omLøpet = loaded.stored.kartprosjekt ? 'Om kartet' : 'Om løpet'
  /**
   * Oppsett: det som gjelder løpet selv, og ikke kartet, løypene eller postene.
   * Først hva løpet er og bruker, så hvem som slipper inn og hvordan. En gjest
   * har ingenting å sette opp, og får ikke området.
   */
  const oppsettverktoy: Verktoy[] = gjest ? [] : [
    ...(loaded.stored.kartprosjekt
      ? [
          {
            id: 'navn',
            bolk: omLøpet,
            ikon: CalendarDays,
            navn: 'Navn, eller gjør om til løp',
            merkelapp: 'Uten løp',
            hjelp: 'Gi kartet en dato, så blir det et løp med løyper, utskrift og deling',
            ariaLabel: 'Navn på kartet, eller gjør det om til et løp',
            onClick: () => setNavnOgDato(true),
          },
        ]
      : kan('løyper')
        ? [
            {
              id: 'navn',
              bolk: omLøpet,
              ikon: CalendarDays,
              navn: 'Navn og dato',
              merkelapp: datoTekst(loaded.stored.eventDate) || loaded.stored.eventDate,
              hjelp: 'Det løpet heter, dagen det går, og serien det hører til',
              ariaLabel: 'Navn og dato på løpet',
              onClick: () => setNavnOgDato(true),
            },
          ]
        : []),
    // Hva arrangementet bruker av appen. Det deles med laget, og endres av
    // den som har retten til løypene (som kartfargene).
    ...(!kan('løyper')
      ? []
      : [
          {
            id: 'moduler',
            bolk: omLøpet,
            ikon: Blocks,
            navn: 'Moduler',
            merkelapp: valgteModuler
              ? `${valgteModuler.length} av 4`
              : undefined,
            hjelp: 'Kartendringer, postutsetting, løypelegging og spesialkart — det løpet bruker',
            ariaLabel: 'Moduler i arrangementet',
            onClick: () => setModulDialog(true),
          } satisfies Verktoy,
        ]),
    // Hva som står ute på postene, som oppsettveiviseren spør om i et nytt løp.
    // Et kart uten løp og en engangsløype har ingen poster ute.
    ...(loaded.stored.kartprosjekt || engangs || !kan('løyper')
      ? []
      : [
          {
            id: 'postmarkering',
            bolk: omLøpet,
            ikon: Nfc,
            navn: 'Postmarkering',
            kort: 'Post\u00admarkering',
            merkelapp: postmarkering ? postmarkeringsnavn(postmarkering) : undefined,
            hjelp: 'Emit (EKT), emiTag, merkebånd eller ingenting i terrenget',
            ariaLabel: 'Postmarkering i løpet',
            onClick: () => setPostmarkeringDialog(true),
          } satisfies Verktoy,
        ]),
    // Trinnene brukes i Poster, og lenkes dit fra postlista, men settes én gang
    // for hele laget, som resten her.
    ...(loaded.stored.kartprosjekt || !moduler.has('poster')
      ? []
      : [{ ...trinnverktoy, bolk: omLøpet }]),
    // Veiviseren setter opp et løp (løyper og synk); et kart uten løp har ikke
    // det, og en engangsløype til kartarkivet deles ikke.
    ...(loaded.stored.kartprosjekt || engangs || !kan('kart')
      ? []
      : [
          {
            id: 'oppsettveiviser',
            bolk: omLøpet,
            ikon: WandSparkles,
            navn: 'Oppsettveiviser',
            kort: 'Oppsett\u00adveiviser',
            hjelp: 'Stegvis gjennomgang av kart, georeferering, kartutsnitt, kartinfo, løyper og synk',
            ariaLabel: 'Oppsettveiviser for arrangementet',
            onClick: () => setVeiviser({ steg: 'kart', nyttLøp: false }),
          } satisfies Verktoy,
        ]),
    ...(kanDeles
      ? ([
          {
            id: 'deling',
            bolk: 'Deling og tilgang',
            ikon: Share2,
            navn: 'Del med klubben',
            merkelapp: delt ? delingMerke : undefined,
            hjelp: delt
              ? sync.pending > 0
                ? `${sync.pending} endringer venter på å bli sendt`
                : tilgang?.privat
                  ? 'Lagret på serveren, ikke delt — bare du kommer inn'
                  : 'Delt — endringer synkes med klubben'
              : 'Gi de andre en nøkkel inn i arrangementet',
            varsel: delingVarsel,
            ariaLabel: 'Del med klubben',
            onClick: () => setDeling(true),
          },
        ] satisfies Verktoy[])
      : []),
    // Bare der serveren kjenner brukerne, og bare for den som styrer tilgangene.
    ...(kanDeles && kan('styre') && (delt ? tilgang?.styrt : innloggetSom)
      ? [
          {
            id: 'tilganger',
            bolk: 'Deling og tilgang',
            ikon: UsersRound,
            navn: 'Tilganger',
            hjelp: 'Hvem som er med, hva de får gjøre, og hva delelenka gir',
            ariaLabel: 'Tilganger til arrangementet',
            onClick: () => setTilganger(true),
            ...(delt ? {} : delFørst),
          } satisfies Verktoy,
        ]
      : []),
    // Lenker til enkelte løyper, til en løypekontrollør, og løp med klokka, som
    // gir løypene til alle som har koden (se lib/klokkelop.ts). For den som
    // styrer tilgangene — med det felles passordet er det alle.
    ...(kanDeles && kan('styre')
      ? ([
          {
            id: 'gjestelenker',
            bolk: 'Deling og tilgang',
            ikon: Link2,
            navn: 'Lenker til enkelte løyper',
            kort: 'Lenker til løyper',
            hjelp: 'Send en løypekontrollør bare løypene hen skal se',
            ariaLabel: 'Lenker til enkelte løyper',
            onClick: () => setGjestelenker(true),
            ...(delt ? {} : delFørst),
          },
          {
            id: 'klokkelop',
            bolk: 'Deling og tilgang',
            ikon: Timer,
            navn: 'Løp med klokka',
            hjelp: 'En kode løperne taster på klokka, som stempler postene selv',
            ariaLabel: 'Løp med klokka',
            onClick: () => setKlokkeløp(true),
            ...(delt ? {} : delFørst),
          },
        ] satisfies Verktoy[])
      : []),
  ]
  const oppsettVarsel = oppsettverktoy.some((v) => v.varsel)

  /**
   * Det man gjør med sporene fra løpet: i ruta med løperne, i kortet når det
   * ikke er noe å spille av, og over fanen på en telefon.
   */
  const løpsporene = alleSpor.filter((v) => erLøpsspor(v.enhet) || erFilspor(v.enhet))
  const harSpor = løpsporene.length > 0
  const vistAvLøpet = løpsporene.filter((v) => visteSpor.has(v.enhet)).length
  /** Ingenting å spille av. Et strekk eller et drag uten tider teller ikke: der blar man videre. */
  const ingenAvspilling =
    område === 'spor' &&
    !forhåndsvisPublikum &&
    (!avspillingsvalg ||
      (avspillingsspor.length === 0 && !((valgtStrekk || valgtDrag) && alleAvspillingsspor.length > 0)))
  const klokkeløprad = oppsettverktoy.find((v) => v.id === 'klokkelop')
  const sporverktoy: Verktoy[] = [
    {
      id: 'velg-spor',
      ikon: Footprints,
      navn: 'Velg og last opp spor',
      merkelapp: harSpor ? `${vistAvLøpet} av ${løpsporene.length}` : undefined,
      hjelp: 'GPX- og FIT-filer fra løperne, og sporene fra klokka',
      ariaLabel: 'Velg og last opp spor',
      onClick: åpneSporDialog,
    },
    ...(klokkeløprad && kan('styre') ? [{ ...klokkeløprad, bolk: undefined }] : []),
    ...(delingskode
      ? [
          {
            id: 'publikum',
            ikon: Eye,
            navn: 'Som publikum',
            hjelp: 'Avspillingen slik den ser ut fra resultatsida',
            ariaLabel: 'Som publikum',
            onClick: () => vekslPublikum(true),
          },
        ]
      : []),
  ]
  /** Ett spørsmål om gangen: postene først, så om løpet skal lagres på serveren. */
  const spørOmPostene = spørPostmarkering === loaded.stored.id && kan('løyper')

  /** Hjelpen for skjermbildet: Oppsett og Spor har den under et annet navn. */
  const hjelpeskjerm: Hjelpeområde =
    område === 'spor' ? 'avspilling' : område === 'oppsett' ? 'arrangement' : område

  /** Navnet ditt der serveren ikke kjenner deg (felles passord, gjest), ellers innloggingen. */
  const personverktoy: Verktoy = innloggetSom
    ? {
        id: 'innlogging',
        ikon: UserRound,
        navn: 'Innlogging',
        merkelapp: innloggetSom.navn,
        hjelp:
          tilgang?.styrt && delt
            ? `Passnøkler, passord og logg ut. Tilgangen din her: ${NIVÅNAVN[tilgang.nivå].toLowerCase()}`
            : 'Passnøkler, passord og logg ut',
        ariaLabel: `Innlogging — ${innloggetSom.navn}`,
        onClick: () => setInnlogging(true),
      }
    : {
        id: 'person',
        ikon: UserRound,
        navn: 'Navnet ditt',
        merkelapp: signatur,
        hjelp: gjest
          ? `Navnet som står på det du gjør. Du er inne med en lenke til enkelte løyper (${MODUSNAVN[gjest.modus].toLowerCase()}). ${MODUSFORKLARING[gjest.modus]}`
          : 'Navnet som står på det du krysser av og skriver',
        ariaLabel: `Navnet ditt — ${signatur}`,
        onClick: () => setRedigererNavn(true),
      }
  /** Det som gjelder deg og appen. I toppbaren på bred skjerm, og nederst bak «Mer» på en telefon. */
  const appverktoy: Verktoy[] = [
    personverktoy,
    {
      id: 'hjelp',
      ikon: BookOpen,
      navn: 'Hjelp og veiledninger',
      kort: 'Hjelp',
      hjelp: 'Slik virker hvert område — les, eller la appen vise deg rundt',
      ariaLabel: 'Hjelp og veiledninger',
      onClick: () => setHjelp({ område: hjelpeskjerm }),
    },
    {
      id: 'bytt',
      ikon: ArrowLeftRight,
      navn: 'Bytt arrangement',
      hjelp: 'Tilbake til lista over arrangementer',
      ariaLabel: 'Tilbake til arrangementer',
      onClick: lukkArrangement,
    },
  ].map((v) => ({ ...v, bolk: 'Deg og appen' }))

  const alleOmråder: {
    id: Område
    navn: string
    /** Navnet i bunnlinja på en telefon, der det er trangt. */
    kort: string
    ikon: LucideIcon
    verktoy: Verktoy[]
    /** Det som hører til området, men ennå ligger et annet sted. */
    merknad?: string
  }[] = [
    {
      id: 'oppsett',
      navn: 'Oppsett',
      kort: 'Oppsett',
      ikon: Settings2,
      verktoy: oppsettverktoy,
    },
    {
      id: 'kart',
      navn: 'Kart',
      kort: 'Kart',
      ikon: MapIcon,
      verktoy: kartverktoy,
    },
    {
      id: 'løyper',
      navn: 'Løyper',
      kort: 'Løyper',
      ikon: Route,
      verktoy: løypeverktoy,
    },
    {
      id: 'layout',
      navn: 'Utskrift',
      kort: 'Utskrift',
      ikon: Printer,
      verktoy: layoutverktoy,
    },
    { id: 'felt', navn: 'Poster', kort: 'Poster', ikon: MapPinned, verktoy: feltverktoy },
    { id: 'spor', navn: 'Spor', kort: 'Spor', ikon: Footprints, verktoy: [] },
    {
      id: 'eksport',
      navn: 'Eksport',
      kort: 'Eksport',
      ikon: Download,
      verktoy: eksportverktoy,
    },
  ]
  // Kart og Løyper er for dem som får endre kartet og løypene. Utskrift og
  // Eksport står for alle: å skrive ut sitt eget kart endrer ingenting for
  // de andre.
  // Et kart uten løp har bare kartet, utskriften av det og det som tar det
  // ut av appen.
  const områdeTillatt = (id: Område) =>
    (loaded.stored.kartprosjekt && (id === 'løyper' || id === 'felt' || id === 'spor')) ||
    (id === 'løyper' && !moduler.has('løyper')) ||
    (id === 'felt' && !moduler.has('poster') && !gjest?.løp)
      ? false
      : id === 'kart'
        ? kan('kart')
        : id === 'løyper'
          ? kan('løyper')
          : id === 'oppsett'
            ? oppsettverktoy.length > 0
            : true
  const OMRÅDER = alleOmråder.filter((o) => områdeTillatt(o.id))
  // På en telefon står høyst fire områder fast nederst; resten ligger øverst
  // bak «Mer», se lib/mobilnavigasjon.ts. Radene i Oppsett står rett i det
  // kortet, så det er ikke noe eget område der.
  const fordelt = fordelOmråder<Område>(OMRÅDER.map((o) => o.id).filter((id) => id !== 'oppsett'))
  const aktivtOmråde = alleOmråder.find((o) => o.id === område)!

  const gåTilOmråde = (id: Område) => {
    setOmråde(id)
    // Løypeleggeren åpnes av en effekt etter byttet. På en telefon sto oversikten
    // over området framme så lenge; nå står kartet.
    if (!bredSkjerm && (id === 'løyper' || id === 'layout') && !løypelegger && kan('løyper')) {
      setÅpnerModus(id)
    }
    // Oppsett og Eksport står i sidepanelet: er det lagt sammen, ville fanen
    // ikke vist noe.
    if (id === 'oppsett' || id === 'eksport') leggSidespalteSammen(false)
    setOmrådemeny(false)
    sluttBeskjæring(false)
  }
  const områdeinnhold = (o: (typeof OMRÅDER)[number]) => {
    const varsel = o.verktoy.some((v) => v.varsel)
    return {
      merke: varsel ? `${o.navn} — noe trenger et blikk` : o.navn,
      innhold: (
        <span>
          <o.ikon className="områdeikon" aria-hidden="true" />
          {/* Bredden er den navnet har i fet skrift, valgt eller ikke, se `.fanenavn`. */}
          <span className="fanenavn" data-navn={o.navn}>
            {o.navn}
          </span>
          {varsel && <span className="varselprikk" aria-hidden="true" />}
        </span>
      ),
    }
  }
  // Beskjæringen og kalibreringen gjøres i hovedkartet, så det kommer fram
  // over kartredigereren og løypeleggeren så lenge de varer. Beskjæringen
  // startes også fra løypeleggeren, med knappen i linja for engangsløypa.
  const iLøypelegger =
    (område === 'løyper' || område === 'layout') && Boolean(løypelegger) && !beskjærer
  const iKartredigerer =
    område === 'kart' && kartredigerer && kartkobling !== null && !beskjærer && !picking && !kalibrererHele

  /*
   * Radene som hører til området, uten den som åpner redigereren: i
   * redigereren ligger de bak en knapp først i verktøyraden. Der redigereren
   * ikke kan åpnes, viser området hele lista.
   */
  const menyverktoy = aktivtOmråde.verktoy.filter(
    (v) =>
      v.id !== 'løypelegging' &&
      v.id !== 'layoutredigering' &&
      v.id !== 'rediger-kart' &&
      // Utskrift har alt i redigereren: forhåndsvisningen står framme,
      // «Beskrivelser» i verktøyraden, og kartpåtrykk og kartopplysninger i
      // sidepanelet. Løypeleggeren har «Rapporter» og «Versjoner» i sin egen
      // verktøyrad (eller ⋯-menyen). Da er det bare Kart som har en meny.
      område !== 'layout' &&
      (område !== 'løyper' || (v.id !== 'rapporter' && v.id !== 'versjoner')),
  )
  const menynavn =
    område === 'kart' ? 'Kartmeny' : område === 'layout' ? 'Utskriftsmeny' : 'Løypemeny'
  /*
   * På en bred skjerm er den valgte fanen også menyen til området: et trykk
   * til på den lar fanen vokse nedover til et panel med radene som hører til
   * (versjoner, kartpåtrykk, arbeidsområde …). Slik står menyen der fanen
   * står, og leses som en del av den. På en telefon står fanene nederst, og
   * radene ligger bak «⋯» i redigererens linje.
   */
  const fanemeny = bredSkjerm && (iLøypelegger || iKartredigerer) && menyverktoy.length > 0
  const områdefane = (o: (typeof OMRÅDER)[number]) => {
    const { merke, innhold } = områdeinnhold(o)
    const valgt = område === o.id
    const medMeny = valgt && fanemeny
    const åpen = medMeny && områdemeny
    const knapp = (
      <button
        key={o.id}
        role="tab"
        data-omvisning={`område-${o.id}`}
        aria-current={valgt}
        aria-selected={valgt}
        aria-label={medMeny ? `${merke} — ${menynavn.toLowerCase()}` : merke}
        aria-haspopup={medMeny ? 'menu' : undefined}
        aria-expanded={medMeny ? åpen : undefined}
        title={
          medMeny
            ? `${menynavn}: ${menyverktoy.map((v) => v.navn.toLowerCase()).join(', ')}`
            : undefined
        }
        onClick={() => (medMeny ? setOmrådemeny((v) => !v) : gåTilOmråde(o.id))}
      >
        {innhold}
        {medMeny && <ChevronDown className="fanepil" aria-hidden="true" />}
      </button>
    )
    return (
      <span
        key={o.id}
        // Kart har en meny når den er valgt, og fanen har plass til pila hele tiden.
        className={`fane${o.id === 'kart' ? ' med-pil' : ''}${åpen ? ' åpen' : ''}`}
        ref={åpen ? fanemenyRef : undefined}
      >
        {knapp}
        {åpen && (
          <div className="fanemeny" role="menu" aria-label={menynavn}>
            <Verktoyliste verktoy={menyverktoy} onValgt={() => setOmrådemeny(false)} />
          </div>
        )}
      </span>
    )
  }
  /**
   * Kortet over fanen på en telefon: det redigererne tegner, åpent når fanen
   * man står i, trykkes på en gang til.
   */
  const områdekort = (framme: boolean) =>
    bredSkjerm || !framme ? undefined : {
          åpent: områdemeny,
          onLukk: () => setOmrådemeny(false),
          onÅpne: () => setOmrådemeny(true),
          onUlagret: setUlagretHer,
        }
  /** Om området har et kort over fanen sin: redigererne, og Poster. */
  const harKort = (id: Område) =>
    id === 'felt' || (id === 'kart' && kanRedigereKart) || ((id === 'løyper' || id === 'layout') && kan('løyper'))
  const åpneMer = () => {
    setOmrådemeny(false)
    setArrangementsmeny(true)
  }
  /** Fingeren gled langs fanene og ble sluppet på denne. */
  const velgFane = (id: string) => {
    if (id === 'mer') return åpneMer()
    setArrangementsmeny(false)
    if (id !== område) gåTilOmråde(id as Område)
  }
  /** Fanen ble dratt opp eller holdt: til området, og kortet med en gang. */
  const åpneFane = (id: string) => {
    if (id === 'mer') return åpneMer()
    velgFane(id)
    if (harKort(id as Område)) setOmrådemeny(true)
  }
  /** En fane på en telefon. Fanen man står i, har en pil og åpner kortet sitt. */
  function smalFane(o: (typeof OMRÅDER)[number]) {
    const { merke } = områdeinnhold(o)
    const valgt = område === o.id
    const medKort = valgt && harKort(o.id)
    const åpent = medKort && områdemeny
    const varsel = o.verktoy.some((v) => v.varsel) || (valgt && ulagretHer)
    return (
      <button
        key={o.id}
        role="tab"
        data-omvisning={`område-${o.id}`}
        data-fane={o.id}
        className={åpent ? 'åpen' : undefined}
        aria-current={valgt}
        aria-selected={valgt}
        aria-haspopup={medKort ? 'dialog' : undefined}
        aria-expanded={medKort ? åpent : undefined}
        aria-label={medKort ? `${merke} — valg for området` : merke}
        onClick={() => {
          setArrangementsmeny(false)
          if (medKort) setOmrådemeny((v) => !v)
          else gåTilOmråde(o.id)
        }}
      >
        {medKort && <ChevronUp className="fanepil" aria-hidden="true" />}
        <span>
          <o.ikon className="områdeikon" aria-hidden="true" />
          {o.kort}
          {varsel && <span className="varselprikk" aria-hidden="true" />}
        </span>
      </button>
    )
  }
  /**
   * «Mer» på en telefon: områdene det ikke er plass til, oppsettet av løpet
   * (navn og dato, deling …), og det som gjelder deg og appen. Er man i et av
   * områdene bak den, viser den det området, så linja alltid sier hvor man er.
   */
  function merfane() {
    const her = område === 'oppsett' || fordelt.bakMer.includes(område) ? aktivtOmråde : null
    const varsel =
      oppsettVarsel || OMRÅDER.some((o) => fordelt.bakMer.includes(o.id) && o.verktoy.some((v) => v.varsel))
    const Ikon = her?.ikon ?? Ellipsis
    return (
      <button
        role="tab"
        data-omvisning="mer"
        data-fane="mer"
        className={arrangementsmeny ? 'åpen' : undefined}
        aria-current={her !== null}
        aria-selected={her !== null}
        aria-haspopup="dialog"
        aria-expanded={arrangementsmeny}
        aria-label={`${her ? `${her.navn} — mer` : 'Mer'}${varsel ? ' — noe trenger et blikk' : ''}`}
        onClick={() => (arrangementsmeny ? setArrangementsmeny(false) : åpneMer())}
      >
        <ChevronUp className="fanepil" aria-hidden="true" />
        <span>
          <Ikon className="områdeikon" aria-hidden="true" />
          {her ? her.kort : 'Mer'}
          {varsel && <span className="varselprikk" aria-hidden="true" />}
        </span>
      </button>
    )
  }
  /*
   * Områdene: i toppbaren på en bred skjerm, som bunnlinje på en telefon.
   *
   * Kart, Løyper, Layout og Poster er fire måter å arbeide i kartet på, og står
   * sammen som en veksler. Eksport er veien ut av appen (GPX, IOF XML, CSV,
   * råfiler og Garmin-klokke), og står for seg på en bred skjerm. Oppsett er
   * løpet selv, og står ved siden av navnet på det, til venstre.
   */
  const egenKnapp = (id: 'oppsett' | 'eksport') => {
    const o = OMRÅDER.find((x) => x.id === id)
    if (!o) return null
    // Det som venter i Oppsett, er delingen, og den har sin egen knapp ved siden av.
    const { merke, innhold } = områdeinnhold(id === 'oppsett' ? { ...o, verktoy: [] } : o)
    return (
      <button
        className="utskriftsknapp"
        data-omvisning={`område-${id}`}
        aria-pressed={område === id}
        aria-label={merke}
        title={id === 'oppsett' ? 'Navn og dato, moduler, trinn, deling og tilganger' : undefined}
        onClick={() => gåTilOmråde(id)}
      >
        {innhold}
      </button>
    )
  }
  const områdevelger = bredSkjerm ? (
    <>
      <div
        className="veksler områder"
        role="tablist"
        aria-label="Arbeidsmåte"
        data-omvisning="områder"
      >
        {OMRÅDER.filter((o) => o.id !== 'eksport' && o.id !== 'oppsett').map(områdefane)}
      </div>
      {egenKnapp('eksport')}
    </>
  ) : (
    <Fanelinje
      faner={[
        ...OMRÅDER.filter((o) => fordelt.faste.includes(o.id)).map((o) => ({
          id: o.id,
          navn: o.navn,
          harKort: harKort(o.id),
        })),
        { id: 'mer', navn: 'Mer', harKort: true },
      ]}
      onVelg={velgFane}
      onÅpne={åpneFane}
    >
      {OMRÅDER.filter((o) => fordelt.faste.includes(o.id)).map(smalFane)}
      {merfane()}
    </Fanelinje>
  )


  // Eksportene står rett i panelet, med kartet framme, framfor bak en knapp
  // som åpnet en lang dialog.
  const eksportpanel = område === 'eksport' && event && (
    <Suspense fallback={<p className="hjelp">Laster …</p>}>
      <Eksportpanel
        // Oversikten tar med alle postene selv om GPX-en følger løypevalget,
        // se `gpxAntall`: kodelista er til for å se hvilke koder som brukes,
        // og en kode som går igjen i to løyper er nettopp den man ikke ville
        // oppdaget ved å se på én løype om gangen.
        event={event}
        statuses={statuses}
        annotations={annotations}
        postmarkering={postmarkering}
        naming={loaded.stored}
        løperlister={loaded.stored.løperlister}
        løypenavn={course?.name}
        onEksportGpx={georef ? eksporterGpx : undefined}
        tilWgs84={georef ? (x, y) => mmToWgs84(georef, x, y) : undefined}
        onLivelox={kartRevId ? lastNedLivelox : undefined}
        utsnitt={{
          valg: eksportutsnitt,
          ark: eksportark(event, loaded.stored.utskriftsutgaver),
          onVelg: velgEksportutsnitt,
          onEndre: dragEksportutsnitt,
          endrer: drarUtsnitt,
          størrelse: eksportutsnitt.eget ? utsnittstørrelse(eksportutsnitt.eget) : null,
        }}
        kanRelieff={relieffEpsg(georefBilde?.epsg) !== null}
        onKartbilde={georefBilde && kartRevId ? lastNedKartbilde : undefined}
        onLøypebilder={kartRevId ? lastNedLøypebilder : undefined}
        gaflinger={gaflingsantall(event, loaded.stored.id)}
        georeferert={Boolean(georefBilde)}
        gpxAntall={listeposter.length}
        gjeldendeFiler={gjeldendeFiler}
        nedlastbare={loaded.nedlastbare}
        låste={låsteKart}
        onLastNedFil={lastNed}
        onLastNedBegge={
          gjeldendeFiler.length > 1 && !gjeldendeFiler.some((r) => låsteKart.has(r.id))
            ? () => lastNedVersjoner(gjeldendeFiler)
            : undefined
        }
        onSomPurplePen={
          loaded.courseRev.fileName.toLowerCase().endsWith('.ocd') ? lastNedSomPurplePen : undefined
        }
        onSomOcad={
          loaded.courseRev.fileName.toLowerCase().endsWith('.ocd') ? undefined : lastNedSomOcad
        }
        lastNedVedLagring={lastNedVedLagring()}
        onLastNedVedLagring={settSikkerhetskopi}
        kartverktøy={eksportverktoy}
        bareKart={loaded.stored.kartprosjekt}
        side={eksportside}
        onSide={(side) => {
          setEksportside(side)
          // Utsnittet hører til siden det ble åpnet fra.
          if (!side) dragEksportutsnitt(false)
        }}
      />
    </Suspense>
  )

  /** Løypa som vises i Poster og Eksport. I toppbaren, eller i kortet på en telefon. */
  const løypevelger = (
    <select
      value={courseId}
      onChange={(e) => {
        setCourseId(e.target.value)
        setSelectedId(null)
        // Valgt i kortet på en telefon: kartet skal fram igjen.
        setOmrådemeny(false)
        setArrangementsmeny(false)
      }}
      aria-label="Løype"
    >
      <option value="alle">Alle poster</option>
      {event!.courses.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name} ({(c.lengthM / 1000).toFixed(1)} km)
        </option>
      ))}
    </select>
  )

  /**
   * Klassen avspillingen viser, og hvem som er med: den samme velgeren i Spor
   * og for publikum. Løypa i kartet følger den.
   */
  const klassevelger = (
    <>
      {klasseliste.length > 1 && (
        <select
          value={avspillingsklasse}
          onChange={(e) => velgAvspillingsløype(e.target.value)}
          aria-label="Klasse"
          title="Klassen du følger: løypa i kartet, og løperne som løp den"
          data-omvisning="avspilling-klasse"
        >
          <option value="alle">Alle klasser</option>
          {klasseliste.map((k) => (
            <option key={k.nøkkel} value={k.nøkkel}>
              {k.navn}
            </option>
          ))}
        </select>
      )}
      {klasseliste.length > 1 && valgtKlasse && (
        <select
          value={visUtvalg}
          onChange={(e) => velgKlasseutvalg(e.target.value as Klasseutvalg)}
          aria-label="Vis"
          title="Hvilke løpere som spilles av: klassen, også klassene med samme løype eller felles poster, eller alle sporene"
          data-omvisning="avspilling-utvalg"
        >
          <option value="klasse">Bare klassen</option>
          {utvalgsstørrelse.lik > 1 && (
            <option value="lik">Samme løype ({utvalgsstørrelse.lik} klasser)</option>
          )}
          {utvalgsstørrelse.felles > utvalgsstørrelse.lik && (
            <option value="felles">Felles poster ({utvalgsstørrelse.felles} klasser)</option>
          )}
          <option value="alle">Alle spor</option>
        </select>
      )}
    </>
  )

  const områdepanel = (
    <div className="områdepanel">
      {/* En eksport på sin egen side har navnet sitt der, og gjelder ikke løypa som er valgt. */}
      {!(eksportpanel && eksportside) && <h2>{aktivtOmråde.navn}</h2>}
      {!bredSkjerm && område === 'eksport' && !eksportside && løypevelger}
      {eksportpanel || <Verktoyliste verktoy={aktivtOmråde.verktoy} />}
      {aktivtOmråde.merknad && <p className="hjelp">{aktivtOmråde.merknad}</p>}
    </div>
  )

  // Panelene og lista settes opp her framfor inni oppsettet under: de skal
  // ligge nederst over kartet på en telefon og i sidespalta på en bred skjerm,
  // og det samme innholdet skal ikke skrives to ganger for å få det til.
  const postpanel = selected ? (
    <ControlSheet
      onHeight={setPanelHøyde}
      event={event}
      kartindeks={loaded.mapData.indeks}
      control={selected}
      klyper={klypearbeid(event, selected.id)}
      status={statuses.get(selected.id)}
      numre={sequence.get(selected.id)}
      steg={steg}
      oppgaver={oppgaver}
      annotations={forPost(annotations, selected.id)}
      moved={erFlyttet(selected, statuses.get(selected.id))}
      moveMode={moveMode}
      strengModus={strengModus}
      postmarkering={postmarkering}
      annenKrav={{
        krav: kontrollAvAnnen,
        signatur,
        forbi: kravForbi,
        onForbi: () => setKravForbi((n) => n + 1),
        // Kravet er lagets, og slås bare av av den som kan endre trinnene.
        kanSlåAv: kanEndreTrinn,
        onSlåAv: (trinn) =>
          lagreTrinnoppsett({
            kontrollAvAnnen: kontrollAvAnnen.filter((t) => t !== trinn),
          }),
      }}
      kjenteNavn={navneforslag}
      onTildel={(trinn, navn) => tildel(selected.id, trinn, navn)}
      onToggleMove={() => {
        setMoveMode((v) => !v)
        setDrag(null)
      }}
      onResetPosition={() =>
        void updateStatus(selected.id, { adjusted: undefined })
      }
      onSetState={setState}
      onAvkryss={avkryss}
      onAvkryssAlle={avkryssAlle}
      kjenteTagger={taggforslag}
      onTagg={(navn, på, ordnes) => endreTagg({ slag: 'tagg', navn, på, ordnes })}
      gjøremål={gjøremålPå(statuses.get(selected.id), gjøremålsnavn)}
      onOrdnet={(navn, på) => endreTagg({ slag: 'ordnet', navn, på })}
      onNyttSjekkpunkt={
        kanFøreForLaget
          ? (trinn, tekst) => nyOppgave(trinn, tekst, { post: selected.id })
          : undefined
      }
      onFjernSjekkpunkt={kanFøreForLaget ? (id) => void fjernOppgave(id) : undefined}
      avstand={georef ? distanceTo(selected) : null}
      finnNeste={(trinn) => {
        // Den nærmeste posten som venter på det samme trinnet. Har du fått
        // poster til dette trinnet, er det blant dem det letes.
        const venter = listeposter.filter(
          (c) =>
            c.id !== selected.id &&
            nesteSteg(statuses.get(c.id)?.state ?? 'planlagt', steg) === trinn,
        )
        const mine = signatur
          ? venter.filter((c) => statuses.get(c.id)?.tildelt?.[trinn] === signatur)
          : []
        const utvalg = mine.length > 0 ? mine : venter
        // Uten GPS måles det i kartet fra posten man står ved.
        const her = positionOf(selected)
        let best: { c: Control; d: number } | null = null
        for (const c of utvalg) {
          const p = positionOf(c)
          const d = distanceTo(c) ?? Math.hypot(p.x - her.x, p.y - her.y)
          if (!best || d < best.d) best = { c, d }
        }
        return best
          ? {
              id: best.c.id,
              kode: kortKode(best.c, statuses.get(best.c.id)),
              avstand: georef ? distanceTo(best.c) : null,
            }
          : null
      }}
      onGåTil={velgPostILista}
      åpenMer={bredSkjerm}
      onEditDescriptions={(d: DescriptionEntry[]) =>
        void updateStatus(selected.id, { descriptions: d })
      }
      onResetDescriptions={() =>
        void updateStatus(selected.id, { descriptions: undefined })
      }
      onEditCode={(kode) => void updateStatus(selected.id, { code: kode })}
      onUtstyr={(endring) => void updateStatus(selected.id, endring)}
      onNyLapp={nyLapp}
      bareLes={!kanFøre}
      onOpenLapp={(id) => {
        // Kommentarpanelet bor på samme plass som postpanelet, så posten må
        // vike. Kommentaren peker på posten sin, så veien tilbake er kort.
        setSelectedId(null)
        setMoveMode(false)
        setValgtKommentar(id)
      }}
      onByttPost={
        listeposter.length > 1
          ? (steg) => {
              const i = listeposter.findIndex((c) => c.id === selected.id)
              if (i < 0) return
              const neste = listeposter[(i + steg + listeposter.length) % listeposter.length]
              if (neste) setSelectedId(neste.id)
            }
          : undefined
      }
      onClose={() => {
        setSelectedId(null)
        setMoveMode(false)
      }}
    />
  ) : null

  // Kommentarpanelet erstatter postpanelet: begge bor på samme plass, og to
  // paneler oppå hverandre ville dekket kartet helt.
  const kommentarpost = åpenKommentar?.controlId
    ? event?.controls.find((c) => c.id === åpenKommentar.controlId)
    : undefined
  const kommentarpanel =
    !selected && åpenKommentar ? (
      <AnnotationSheet
        onHeight={setPanelHøyde}
        annotation={åpenKommentar}
        erUtkast={åpenKommentar.id === utkast?.id}
        bareLes={!kanFøre}
        mapScale={event!.mapScale}
        controlLabel={kommentarpost ? kortKode(kommentarpost, statuses.get(kommentarpost.id)) : undefined}
        controlName={
          kommentarpost
            ? beskrivPost(
                event!,
                kommentarpost,
                statuses.get(kommentarpost.id)?.descriptions ?? kommentarpost.descriptions,
              )
            : undefined
        }
        onGåTilPost={
          kommentarpost
            ? () => {
                if (utkast) setUtkast(null)
                setValgtKommentar(null)
                velgPostILista(kommentarpost.id)
              }
            : undefined
        }
        onSave={(text, tilKarttegner) =>
          void endreKommentar(åpenKommentar.id, (a) => ({
            ...a,
            text,
            kategori: tilKarttegner ? 'kart' : undefined,
          }))
        }
        onTilKarttegner={(på) =>
          void endreKommentar(åpenKommentar.id, (a) => ({
            ...a,
            kategori: på ? 'kart' : undefined,
          }))
        }
        onReply={(text, løs) =>
          // Ett grep for begge: to endringer etter hverandre ville lest den
          // samme kommentaren, og den siste ville tatt bort den første.
          void endreKommentar(åpenKommentar.id, (a) => {
            const medSvar = { ...a, replies: [...a.replies, nyttSvar(text, signatur)] }
            return løs ? medByttetStatus(medSvar) : medSvar
          })
        }
        onToggleStatus={() => void endreKommentar(åpenKommentar.id, medByttetStatus)}
        onDelete={() => void slettKommentar(åpenKommentar.id)}
        vedleggsadresse={(id) =>
          loaded?.stored.shareCode
            ? vedleggsadresse(server, loaded.stored.shareCode, id)
            : null
        }
        onLeggVed={(fil, sekunder) => {
          const eventId = loaded?.stored.id
          if (!eventId) return
          const id = nyVedleggId()
          void (async () => {
            // Fila først, så kommentaren aldri viser til noe som ikke finnes
            // på telefonen. Synken sender den før kommentaren.
            await db.lagreVedleggsfil({ id, eventId, blob: fil, sendt: false })
            await endreKommentar(åpenKommentar.id, (a) => ({
              ...a,
              vedlegg: [...(a.vedlegg ?? []), nyttVedlegg(id, fil, signatur, sekunder)],
            }))
            if (loaded?.stored.shareCode) void kjørSynk()
          })()
        }}
        onSlettVedlegg={(id) =>
          void endreKommentar(åpenKommentar.id, (a) => ({
            ...a,
            vedlegg: (a.vedlegg ?? []).map((v) =>
              v.id === id ? { ...v, deletedAt: new Date().toISOString() } : v,
            ),
          }))
        }
        flytter={flytterKommentar}
        onToggleFlytt={() => {
          setFlytterKommentar((v) => !v)
          setDrag(null)
        }}
        onClose={() => {
          // Et utkast uten tekst har ingenting å komme tilbake til.
          if (utkast) setUtkast(null)
          setValgtKommentar(null)
        }}
      />
    ) : null

  const åpneKommentarer = openCount(annotations)

  // Lista har to faner: postene som skal ut, og det som er skrevet i kartet.
  // Kommentarene bor på stedet de gjelder, men uten en oversikt måtte man lete
  // over hele kartet etter en gul flekk for å se om noe står ubesvart.
  const liste = (
    <div className="listeflate">
      <div className="faner topp" role="tablist" aria-label="Liste">
        <button
          role="tab"
          aria-current={listefane === 'poster'}
          aria-selected={listefane === 'poster'}
          onClick={() => setListefane('poster')}
        >
          <span>
            Poster
            {gjenstår > 0 && <span className="merke">{gjenstår}</span>}
          </span>
        </button>
        <button
          role="tab"
          aria-current={listefane === 'kommentarer'}
          aria-selected={listefane === 'kommentarer'}
          onClick={() => setListefane('kommentarer')}
        >
          <span>
            Kommentarer
            {åpneKommentarer > 0 && (
              <span className="merke">{åpneKommentarer}</span>
            )}
          </span>
        </button>
        {/* På en telefon står verktøyene i kortet over fanen Poster. */}
        {bredSkjerm && (
        <button
          role="tab"
          aria-current={listefane === 'verktøy'}
          aria-selected={listefane === 'verktøy'}
          onClick={() => setListefane('verktøy')}
        >
          <span>Verktøy</span>
        </button>
        )}
      </div>

      {listefane === 'verktøy' && bredSkjerm ? (
        <div className="områdepanel i-liste">
          <Verktoyliste verktoy={feltverktoy} />
        </div>
      ) : listefane !== 'kommentarer' ? (
        <ControlList
          controls={listeposter}
          event={event}
          statuses={statuses}
          sequence={sequence}
          steg={steg}
          annotations={annotations}
          onTilpassSteg={åpneFramdriftInnstilling}
          onOversikt={åpneOversikt}
          distanceTo={georef ? distanceTo : undefined}
          signatur={signatur}
          rolle={person?.rolle}
          onVelgRolle={(rolle) => void velgRolle(rolle)}
          onSelect={velgPostILista}
        />
      ) : (
        <AnnotationList
          annotations={annotations}
          valgt={åpenKommentar?.id}
          visLøsteIKartet={visLøsteIKartet}
          onVisLøsteIKartet={vekslLøsteIKartet}
          controlLabel={(id) => event!.controls.find((c) => c.id === id)?.code}
          mapScale={event!.mapScale}
          onSelect={(id) => {
            setValgtKommentar(id)
            setSelectedId(null)
            setView('kart')
            setFollowGps(false)
          }}
        />
      )}
    </div>
  )

  const raster = gjeldendeKartversjon?.raster

  // Huskes også i nettleseren, så et ark som er dratt på plass står der etter
  // at siden er lastet på nytt.
  const husketUtskrift =
    utskriftsvalg?.id === loaded.stored.id ? utskriftsvalg.valg : undefined

  /*
   * Toppbaren er felles for alle områdene: veien ut, arrangementet, delingen
   * og områdene står på samme sted uansett hva man holder på med. Det som
   * hører til ett område (`midt`: løypevelgeren, knappene i Spor, sidepanelet)
   * står sist i den venstre delen. Fanene, Eksport og «?» er festet til høyre,
   * og ingenting som kommer og går, skal stå til høyre for dem eller gjøre dem
   * bredere: da må man lete etter fanen på nytt for hvert bytte.
   */
  /** Andre som kan komme i veien for det som gjøres i området. Se lib/tilstede.ts. */
  const iVeien = iVeienTekst(andreInne, område)

  /** «‹»: alltid øverst til venstre, og alltid ut til arrangementslista. */
  const tilbakeknapp = (
    <button
      className="tilbakeknapp"
      onClick={() => setForlater(true)}
      aria-label="Tilbake til arrangementer"
      title="Tilbake til arrangementslista"
      data-omvisning="tilbake"
    >
      <ChevronLeft aria-hidden="true" />
    </button>
  )
  /** Den som bare har innsyn, skal se det uten å prøve seg fram: trykkene på
      postene gjør ingenting, og da må det stå hvorfor. */
  const innsynsmerke = delt && tilgang?.styrt && !kanFøre && (
    <span
      className="innsynsmerke"
      role="status"
      title="Du har innsyn: du ser kartet, løypene og postene, men kan ikke endre noe. Eieren av arrangementet kan gi deg mer."
    >
      Innsyn
    </span>
  )
  /** Bare på bred skjerm. På en telefon er linja nederst den eneste, og det som
      står her, ligger i kortene over fanene, se components/Omradekort.tsx. */
  const toppbar = (midt: ReactNode) => !bredSkjerm ? null : (
    <div className="toppbar hovedbar">
        <div className="hovedbar-venstre">
          {tilbakeknapp}
          {/* Navnet på løpet, og ved siden av det Oppsett: navn og dato, moduler,
              trinn, deling og tilganger. Et trykk på navnet går samme sted. */}
          {OMRÅDER.some((o) => o.id === 'oppsett') ? (
            <button
              className="tittelknapp"
              onClick={() => gåTilOmråde('oppsett')}
              aria-label={`${loaded.stored.title} — oppsettet av løpet`}
              title={`${loaded.stored.title} — til oppsettet av løpet`}
            >
              <span className="tittel">{loaded.stored.title}</span>
            </button>
          ) : (
            <h1 className="tittelnavn">{loaded.stored.title}</h1>
          )}
          {egenKnapp('oppsett')}
          <TilstedeKnapp andre={andreInne} />
          {innsynsmerke}
          {/* Delingen står for seg i toppbaren, ikke bare i Oppsett:
              det er den ene tingen ved arrangementet man leter etter uten å vite
              hvor den bor, og tilstanden — delt, venter, feil — skal være å lese
              uten å åpne noe. */}
          {!kartprosjekt && !engangs && (
            <button
              className={`delknapp${delingVarsel ? ' har-venting' : ''}`}
              data-omvisning="deling"
              onClick={() => setDeling(true)}
              aria-label={delt ? `Del med klubben — ${delingMerke}` : 'Del med klubben'}
              title={delt ? `Del med klubben — ${delingMerke}` : 'Del med klubben og del posisjon'}
            >
              {/* Før arrangementet er delt, står ordet: det er det man leter etter.
                  Etterpå holder et tegn — tilstanden er det eneste som er nytt. */}
              {delt ? (
                delingsikon
              ) : (
                <>
                  <Share2 aria-hidden="true" />
                  <span className="del-tekst">Del</span>
                </>
              )}
            </button>
          )}
          {midt}
        </div>

        {områdevelger}
        {/* Ytterst til høyre: deg og appen, ikke løpet. */}
        <button
          className="personknapp kan-kortes"
          data-omvisning="person"
          onClick={personverktoy.onClick}
          aria-label={personverktoy.ariaLabel}
          title={personverktoy.hjelp}
        >
          <UserRound aria-hidden="true" />
          <span>{signatur}</span>
        </button>
        {hjelpeknapp(hjelpeskjerm)}
    </div>
  )

  const bannere = (
    <>
      {/* En engangsløype til et kartarkiv utenfor appen: hele poenget er å
          sende den, så knappen står framme så lenge arrangementet er åpent. */}
      {loaded.stored.engangsløype && (
        <div className="engangslinje" role="region" aria-label="Løype til kartarkivet" data-omvisning="engangslinje">
          <span role={senderEngangs || autoEngangs || autoSend ? 'status' : undefined}>
            {avbryterEngangs
              ? 'Forkaste løypene og gå tilbake til kartarkivet?'
              : (senderEngangs ??
                (autoEngangs || autoSend ? 'Legger postene på merkene og sender løypa til kartarkivet …' : null) ??
                (kartkropp
                  ? 'Legg løypene, og send dem til kartarkivet når du er ferdig. Kartarkivet får det beskårne kartet.'
                  : 'Legg løypene, og send dem til kartarkivet når du er ferdig.'))}
          </span>
          {avbryterEngangs ? (
            <>
              <button
                className="fare"
                onClick={() => void avsluttEngangs(loaded.stored.id, loaded.stored.engangsløype!.tilbake)}
              >
                Forkast
              </button>
              <button onClick={() => setAvbryterEngangs(false)}>Fortsett</button>
            </>
          ) : (
            <>
              <button onClick={() => setAvbryterEngangs(true)} disabled={senderEngangs !== null}>
                Avbryt
              </button>
              {/* Bildet til kartarkivet følger arbeidsområdet, se `engangsområde`. */}
              <button
                onClick={() => startBeskjæring(område)}
                disabled={senderEngangs !== null || beskjærer}
                title={
                  kartkropp
                    ? 'Kartet er beskåret: det som står igjen, er det kartarkivet får'
                    : 'Beskjær kartet til det kartarkivet skal få'
                }
              >
                {kartkropp ? 'Endre beskjæring' : 'Beskjær kartet'}
              </button>
              <button className="primar" onClick={() => void sendEngangs()} disabled={senderEngangs !== null}>
                {senderEngangs !== null ? 'Sender …' : 'Send til kartarkivet'}
              </button>
            </>
          )}
        </div>
      )}
      {/* Versjonene som kommer og går mellom laget. Linja står under toppbaren
          framfor over kartet, slik at den også er der på en telefon som viser
          postlista — det er den samme beskjeden uansett hva man ser på. */}
      {versjonsframdrift && (
        <p className="versjonslinje" role="status">
          {versjonsframdrift.steg}
          {versjonsframdrift.andel !== null &&
            ` ${Math.round(versjonsframdrift.andel * 100)} %`}
        </p>
      )}
      {/* En enhet med åpent avvik i løypa. Står over kartet, ikke bare i
          postoversikten: det er den ene beskjeden om kodene som ikke skal
          måtte letes opp. Koder utenfor registeret er en liten merknad i
          oversikten og vises ikke her. Se lib/postregister.ts. */}
      {registeravvik.length > 0 && (
        <p className="registerlinje" role="alert">
          <span>
            {registeravvik.length === 1
              ? `Post ${registeravvik[0]!.kode} bruker en postenhet med avvik: ${registeravvik[0]!.tekst}`
              : `${registeravvik.length} poster bruker postenheter med avvik: ${registeravvik.map((a) => a.kode).join(', ')}`}
          </span>
          <button onClick={() => setOversikt(true)}>Se postoversikten</button>
        </p>
      )}
      {/* Feil vises her mens arrangementet er åpent. Lista over arrangementer
          har sin egen linje, men den ser ingen før de går ut — og da er det
          for sent å skjønne hva som ikke gikk. */}
      {kartfeil && (
        <Kartfeillinje
          kartfeil={kartfeil}
          onErstatt={(fil) => erstattKartfil(kartfeil.eventId, fil)}
          onLukk={() => setKartfeil(null)}
        />
      )}
      {error && (
        <p className="versjonslinje feil" role="alert">
          <span>{error}</span>
          <button
            className="lukk"
            onClick={() => setError(null)}
            aria-label="Lukk feilmeldingen"
          >
            <X aria-hidden="true" />
          </button>
        </p>
      )}
      {ventendeMerker.length > 0 && valgtKommentar !== ventendeMerker[0].id && (
        <p className="versjonslinje ny" role="status">
          <span>
            {merkeKategori(ventendeMerker[0])} markert på klokka kl.{' '}
            {new Date(ventendeMerker[0].at).toLocaleTimeString('nb-NO', {
              hour: '2-digit',
              minute: '2-digit',
            })}
            {ventendeMerker.length > 1 ? ` (og ${ventendeMerker.length - 1} til)` : ''}
          </span>
          <button
            onClick={() => {
              const id = ventendeMerker[0].id
              merkSett(id)
              setSelectedId(null)
              setMoveMode(false)
              setView('kart')
              setFollowGps(false)
              setValgtKommentar(id)
            }}
          >
            Skriv mer
          </button>
          <button
            className="lukk"
            onClick={() => merkSett(ventendeMerker[0].id)}
            aria-label="Lukk beskjeden"
          >
            <X aria-hidden="true" />
          </button>
        </p>
      )}
      {iVeien && iVeien !== lukketIVeien && (
        <p className="versjonslinje tilstedelinje" role="status">
          <span>{iVeien}</span>
          <button
            className="lukk"
            onClick={() => setLukketIVeien(iVeien)}
            aria-label="Lukk beskjeden"
          >
            <X aria-hidden="true" />
          </button>
        </p>
      )}
      {utkastmelding && (
        <p
          className={`versjonslinje ${utkastmelding.konflikter > 0 ? 'feil' : 'ny'}`}
          role="status"
          data-omvisning="utkastmelding"
        >
          <span>{utkastmelding.tekst}</span>
          {utkastmelding.konflikter > 0 && område !== 'kart' && kanRedigereKart && (
            <button
              onClick={() => {
                setOmråde('kart')
                setUtkastmelding(null)
              }}
            >
              Velg i Kart
            </button>
          )}
          <button className="lukk" onClick={() => setUtkastmelding(null)} aria-label="Lukk beskjeden">
            <X aria-hidden="true" />
          </button>
        </p>
      )}
      {kan('løyper') &&
        andreLøypeutkast.slice(0, 1).map(({ rev }) => {
          const nøkkel = `${rev.id}>${loaded.courseRev.id}`
          if (lukketLøypeutkast === nøkkel) return null
          // Står løypeleggeren åpen med det, er det bare å si fra: det kan
          // sammenlignes, og lagringen spør.
          const åpent = løypelegger?.rev === rev.id
          return (
            <p className="versjonslinje løypeutkastlinje" role="status" key={nøkkel}>
              <span>
                {åpent
                  ? `Løypeutkastet ditt bygger på v${rev.n}, og v${loaded.courseRev.n}${loaded.courseRev.by ? ` av ${loaded.courseRev.by}` : ''} er kommet. Endringene i v${loaded.courseRev.n} er ikke med i det.`
                  : `Du har et ulagret løypeutkast fra v${rev.n}. Versjonen i bruk er v${loaded.courseRev.n}.`}
              </span>
              <button onClick={() => void åpneLøypesammenligning(utkastkilde(rev.id))}>Sammenlign</button>
              {!åpent && (
                <>
                  <button onClick={() => void taOppLøypeutkast(rev)}>Ta opp igjen</button>
                  <button onClick={() => void forkastLøypeutkast(rev)}>Forkast</button>
                </>
              )}
              <button className="lukk" onClick={() => setLukketLøypeutkast(nøkkel)} aria-label="Lukk beskjeden">
                <X aria-hidden="true" />
              </button>
            </p>
          )
        })}
      {!versjonsframdrift && versjonsvarsel && (
        <p className="versjonslinje ny" role="status">
          <span>{versjonsvarsel}</span>
          <button
            onClick={() => {
              setVersjoner('alle')
              setVersjonsvarsel(null)
            }}
          >
            Se endringene
          </button>
          <button
            className="lukk"
            onClick={() => setVersjonsvarsel(null)}
            aria-label="Lukk beskjeden"
          >
            <X aria-hidden="true" />
          </button>
        </p>
      )}

    </>
  )

  // En dialog over redigereren eier tastaturet.
  const dialogOver = Boolean(
    // Sammenligningen ligger over hele appen og har egne taster.
    sammenligning ||
    versjoner ||
      deling ||
      (arrangementsmeny && !bredSkjerm) ||
      områdemeny ||
      navnOgDato ||
      kartopplysninger ||
      kartendringer ||
      redigererNavn ||
      innstillinger ||
      rapporter ||
      sporDialog ||
      skriverUt ||
      beskrivelser ||
      klokkeDialog,
  )
  const redigererhode = (
    <>
      {toppbar(null)}
      {bannere}
    </>
  )

  /*
   * Avspillingen for den som kom fra «Se sporene» på resultatsida: kartet med
   * løypa og sporene, og linja som styrer avspillingen. Ingen faner, meny,
   * postpanel eller vei tilbake til arrangementslista — det er ikke et løp
   * gjesten arbeider i, bare ett hen ser på. Se `avspillingsside`.
   *
   * «Som publikum» i Spor (`forhåndsvisPublikum`) viser den samme, lagt over
   * appen, med et merke øverst og krysset tilbake til Spor.
   */
  const publikumsflate = (() => {
    if (!publikumsvisning) return null
    // Ut av avspillingen og inn i appen: løpet lå bare i minnet, så appen
    // lastes på nytt fra arrangementslista.
    const tilAppen = forhåndsvisPublikum ? () => vekslPublikum(false) : () => location.assign('/')
    const melding = avspillingslag
      ? null
      : forhåndsvisPublikum
        ? !publikumsløp
          ? 'Publikum ser bare sporene i et klokkeløp, og ingen av sporene her hører til et ennå.'
          : avspillingsgrunnlag.length === 0
            ? 'Henter sporene …'
            : sporILøypa.length === 0
              ? 'Ingen spor i denne klassen ennå. Velg en annen klasse øverst, eller «Alle spor».'
              : null
        : sporFeil ??
          (!løpssporHentet || (løpsspor.length > 0 && alleAvspillingsspor.length === 0)
            ? 'Henter sporene …'
            : løpsspor.length === 0
              ? 'Ingen spor i løpet ennå.'
              : sporILøypa.length === 0
                ? 'Ingen spor i denne klassen ennå. Velg en annen klasse øverst, eller «Alle spor».'
                : null)
    return (
      <div className="app avspillingsside">
        {forhåndsvisPublikum && (
          <div className="publikumsmerke" role="status">
            <Eye aria-hidden="true" />
            <span>
              Slik ser publikum avspillingen{flereLøp ? ' av det siste klokkeløpet' : ''}. Det gjelder når løpet er
              offentlig og «Se sporene» er åpnet på resultatsida.
            </span>
            <button type="button" onClick={() => vekslPublikum(false)}>
              Tilbake til Spor
            </button>
          </div>
        )}
        {/* Toppbaren og kartet; i forhåndsvisningen kan resultatsida ligge
            over dem, så kartet står i live under. */}
        <div className="publikumskart">
        {forhåndsvisPublikum && publikumsfane === 'resultater' && publikumsresultater && (
          <iframe
            className="publikumsresultater"
            src={`/lop/${encodeURIComponent(publikumsresultater)}?publikum`}
            title="Resultatsida slik publikum ser den"
          />
        )}
        <div className="toppbar">
          <h1 className="tittel">{loaded.stored.title}</h1>
          {/* De to sidene i løpet, som på resultatsida (server/src/lopsside.ts). */}
          <nav className="sidevelger" aria-label="Sidene i løpet">
            {forhåndsvisPublikum ? (
              <button
                type="button"
                onClick={() => setPublikumsfane('resultater')}
                disabled={!publikumsresultater}
                title={
                  publikumsresultater
                    ? 'Resultatlista og strekktidene, slik publikum ser dem'
                    : 'Resultatsida finnes bare for et klokkeløp du styrer'
                }
                aria-label="Resultater"
              >
                <ListOrdered aria-hidden="true" />
                <span>Resultater</span>
              </button>
            ) : (
              <a href={resultatside} title="Resultatlista og strekktidene" aria-label="Resultater">
                <ListOrdered aria-hidden="true" />
                <span>Resultater</span>
              </a>
            )}
            <span aria-current="page" aria-label="Kart og spor">
              <MapIcon aria-hidden="true" />
              <span>Kart og spor</span>
            </span>
          </nav>
          {klassevelger}
          {hjelpeknapp('avspilling')}
          <button
            type="button"
            className="hjelpeknapp"
            onClick={tilAppen}
            title={
              forhåndsvisPublikum
                ? 'Tilbake til Spor, slik du ser det'
                : 'Lukk avspillingen og gå til arrangementene dine i appen'
            }
            aria-label={forhåndsvisPublikum ? 'Tilbake til Spor' : 'Til appen'}
            data-omvisning="avspilling-tilappen"
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="innhold">
          <div className="kartflate">
            <MapView
              mapData={loaded.mapData}
              mørkekart={mørkekart}
              kropp={loaded.stored.kartkropp}
              controls={gafletIKartet?.poster ?? controls}
              positionOf={positionOf}
              sequence={gafletIKartet?.sekvens ?? sequence}
              strekkPar={gafletIKartet?.strekkPar}
              svakt={svakt}
              dragstarter={gafletIKartet?.dragstarter ?? dragstarter}
              showLegs={Boolean(course)}
              legs={legs}
              nummerplass={course?.nummerplass}
              løypeklipp={course?.ringklipp}
              klyper={klyper}
              symboler={symboler}
              avspilling={avspillingslag}
              terreng={terreng}
              fokus={avspillingsfokus}
              dreibart={avspillingslag !== null}
              visMålestokk={visMålestokk}
              onVekslMålestokk={vekslMålestokk}
              paatrykk={løypePaatrykk}
              startUtsnitt={utsnitt.current}
              onUtsnitt={nyttUtsnitt}
            />
            {avspillingsvalg && (
              <Avspilling
                klokke={avspillingsklokke}
                spor={avspillingsspor}
                alleSpor={sporILøypa}
                vegvalg={vegvalgene}
                valg={avspillingsvalg}
                onValg={setAvspillingsvalg}
                justertStart={justertStart}
                tv={tvvisning}
                kamera={kameravalg}
                onKamera={velgKamera}
                kan3D={kan3D}
                postplass={postplass}
                kartlag={sporkartlag}
                onOppdater={delingskode ? () => void oppdaterLøpsspor() : undefined}
                oppdaterer={sporOppdaterer}
                kanLive={Boolean(delingskode)}
              />
            )}
            {melding && (
              <div className="kart-melding" role="status">
                <span>{melding}</span>
              </div>
            )}
          </div>
        </div>
        </div>
        {hjelp && !forhåndsvisPublikum && (
          <HjelpDialog område="avspilling" bareSkjermbildet onLukk={() => setHjelp(null)} />
        )}
      </div>
    )
  })()
  /** Valgene i Kartpåtrykk: i venstre rute i Utskrift, og i dialogen der ruta ikke finnes. */
  const kartpåtrykkKilde: KartpaatrykkKilde | null = event
    ? {
        paatrykk,
        paatrykkFraFil: event.printScale,
        symbolstørrelseFraFil: event.symbolstørrelse,
        kartnormFraFil: filnorm(event.kartnorm, paatrykk.kartmålestokk),
        størrelserFraFil: event.symbolforhold,
        løypefilnavn: loaded.courseRev.fileName,
        onEndrePaatrykk: (neste) =>
          lagrePaatrykk(Object.keys(neste).length > 0 ? (neste as StoredEvent['paatrykk']) : undefined),
        onNullstillPaatrykk: () => lagrePaatrykk(undefined),
        løyper: event.courses.map((c) => ({
          id: c.id,
          navn: c.name,
          ...(c.utskrift?.målestokk ? { målestokk: c.utskrift.målestokk } : {}),
        })),
        onEndrePaatrykkLøype: lagrePaatrykkLøype,
      }
    : null
  if (avspillingsside) return publikumsflate

  /** Hvorfor posisjonen din ikke vises, eller at den er gammel. */
  const gpsMelding = kartMelding(georef, gps, gpsError, gpsFersk, gpsStartet)
  /** Posisjonsknappen starter GPS-en der ingenting annet har gjort det. */
  const kanStarteGps = !gpsStartet && georef !== null
  /** Kartet følger deg først når posisjonen er kommet. */
  const følgerMeg = followGps && ownPosition !== null
  /** Kartet her i App står framme på en telefon (ikke lista, og ikke en redigerer over). */
  const mobilkart =
    !bredSkjerm &&
    !iKartredigerer &&
    !iLøypelegger &&
    ((åpnerModus === område && område !== 'kart') ||
      område === 'spor' ||
      (område === 'felt' ? view === 'kart' || beskjærer : Boolean(picking) || beskjærer || drarUtsnitt))

  return (
    <DeltKart på={!bredSkjerm} hold={iKartredigerer ? null : loaded.stored.mapRevId}>
    <div className={`app${bredSkjerm ? '' : ' mobil'}${mobilkart ? ' mobilkart' : ''}`} ref={appRef}>
      {slippflate}
      {forhåndsvisPublikum && <div className="publikumslag">{publikumsflate}</div>}
      {/* Redigererne står i DOM-en også når de ikke er framme, skjult med
          størrelsen i behold: da overlever angre-historikken et områdebytte,
          og kartet i dem måler seg ikke mot en flate uten bredde. */}
      {kartredigerer && kartkobling && (
        <div className={iKartredigerer ? 'modus' : 'modus skjult'}>
        <Suspense fallback={lasterVisning(iKartredigerer ? redigererhode : null)}>
          <Kartredigerer
            hode={iKartredigerer ? redigererhode : null}
            fot={iKartredigerer && !bredSkjerm ? områdevelger : undefined}
            kort={områdekort(iKartredigerer)}
            menyrader={iKartredigerer && !bredSkjerm ? menyverktoy : undefined}
            opptatt={!iKartredigerer || dialogOver}
            kartRevId={loaded.stored.mapRevId}
            hentKart={hentKart}
            kobling={kartkobling}
            versjon={gjeldendeKartversjon?.n}
            onLagre={lagVersjonAvKart}
            nesteVersjon={nesteKartversjon}
            paatrykk={paatrykk}
            visMålestokk={visMålestokk}
            onVekslMålestokk={vekslMålestokk}
            kropp={loaded.stored.kartkropp ?? null}
            georef={georef}
            spor={sporIKartet}
            onVelgSpor={åpneSporDialog}
            kartkommentarer={kartkommentarer}
            onByttStatus={byttKartkommentarStatus}
          />
        </Suspense>
        </div>
      )}
      {løypelegger && (
        <div className={iLøypelegger ? 'modus' : 'modus skjult'}>
        <Suspense fallback={lasterVisning(iLøypelegger ? redigererhode : null)}>
          <Loypelegger
            modus={område === 'layout' ? 'layout' : 'løyper'}
            onGåTilLayout={() => gåTilOmråde('layout')}
            mørkekart={mørkekart}
            hode={iLøypelegger ? redigererhode : null}
            fot={iLøypelegger && !bredSkjerm ? områdevelger : undefined}
            kort={områdekort(iLøypelegger)}
            åpneOppsett={åpneOppsett}
            åpneRapport={åpneRapport}
            meldeposter={meldeposter}
            opptatt={!iLøypelegger || dialogOver}
            overstyrt={loaded.stored.paatrykk}
            onPaatrykk={åpnePaatrykkInnstilling}
            kartpåtrykk={kartpåtrykkKilde ?? undefined}
            onKartopplysninger={() => setKartopplysninger(true)}
            versjoner={{
              merke: versjonsmerke,
              varsel: feltEndringer.length > 0,
              onÅpne: () => setVersjoner('løype'),
            }}
            visMålestokk={visMålestokk}
            onVekslMålestokk={vekslMålestokk}
            arrangementId={loaded.stored.id}
            utskriftsvalg={husketUtskrift}
            onUtskriftsvalg={huskUtskrift}
            fargejustering={loaded.stored.kartfarger}
            fargeoppsett={loaded.stored.kartfargeoppsett}
            klubbfarger={klubbfargekobling}
            logokobling={logokobling}
            onFargejustering={lagreKartfarger}
            utskriftsprofiler={loaded.stored.utskriftsprofiler}
            utskriftsutgaver={loaded.stored.utskriftsutgaver}
            onUtskriftsutgaver={lagreUtskriftsutgaver}
            løperlister={loaded.stored.løperlister}
            onLøpere={lagreLøpere}
            treningskart={treningskart}
            onTreningskart={onTreningskart}
            skjulTreningskart={skjulTreningskart}
            onPaatrykkoppsett={lagrePaatrykkoppsett}
            tittel={loaded.stored.title}
            mapData={løypelegger.mapData}
            basis={loaded.courseRev.event}
            start={løypelegger.start}
            paatrykk={paatrykk}
            kartinfo={loaded.stored.kartinfo}
            løpsdato={loaded.stored.eventDate}
            register={postregister}
            plan={loaded.stored.plan}
            nesteVersjon={nesteLøypeversjon}
            feltrettelser={feltEndringer.length}
            onUtkast={lagreLøypeutkast}
            onLagre={lagVersjonAvLøyper}
            ocad={kildeformat(loaded.courseRev.event, loaded.courseRev.fileName) === 'ocad'}
            hentKart={hentKart}
            raster={raster}
            georef={georef}
            veivalgskart={veivalgskart}
            kropp={loaded.stored.kartkropp ?? null}
            onForkastet={forkastLøypelegger}
            startløype={
              løypeIRedigerer.current ??
              // En engangsløype legges i løypa den ble laget med, se lagEngangsarrangement.
              (loaded.stored.engangsløype ? loaded.courseRev.event.courses[0]?.id : undefined)
            }
            onLøype={husLøypeIRedigerer}
            onValgtPost={husValgtILøyper}
            andresPoster={andresPoster}
            spor={georef ? sporILøyper : undefined}
            onVelgSpor={georef ? åpneSporDialog : undefined}
            stemplingsmerker={engangsmerker}
            postforslag={engangsforslag}
            onAutoLagt={autoEngangs ? autoLagt : undefined}
            klokkeavvik={
              engangsavvik !== null && engangsbestilling?.stemplinger
                ? {
                    verdi: engangsavvik,
                    forslag: engangsbestilling.stemplinger.klokkeavvik,
                    onEndre: endreEngangsavvik,
                  }
                : undefined
            }
          />
        </Suspense>
        </div>
      )}
      {iKartredigerer || iLøypelegger ? null : åpnerModus === område ? (
        <>
          {redigererhode}
          {bredSkjerm || område === 'kart' ? (
            lasterVisning()
          ) : (
            // Kartet blir stående mens løypene åpnes: det er det samme kartet.
            <div className="innhold">
              <div className="kartflate">
                <DeltMapView
                  mapData={loaded.mapData}
                  mørkekart={mørkekart}
                  kropp={loaded.stored.kartkropp}
                  visMålestokk={visMålestokk}
                  onVekslMålestokk={vekslMålestokk}
                  paatrykk={løypePaatrykk}
                  startUtsnitt={utsnitt.current}
                />
                <div className="kart-melding åpner" role="status">
                  Åpner …
                </div>
              </div>
            </div>
          )}
          {!bredSkjerm && områdevelger}
        </>
      ) : (
        <>
      {toppbar(
        <>
        {/* Løypevalget gjelder postene som vises, eksporten og utskrift uten redigerer. I Spor velges klassen. */}
        {(område === 'felt' || område === 'eksport' || (område === 'layout' && !løypelegger)) && løypevelger}
        {/* Det man gjør med sporene, står i ruta med løperne (`sporverktoy`), så toppbaren holder seg på én linje. */}
        {område === 'spor' && harSpor && klassevelger}
        {bredSkjerm && område !== 'spor' && (
          <button
            onClick={() => leggSidespalteSammen(!sidespalteSammen)}
            aria-pressed={!sidespalteSammen}
            aria-label={sidespalteSammen ? 'Vis sidepanelet' : 'Skjul sidepanelet'}
            title={sidespalteSammen ? 'Vis sidepanelet' : 'Skjul sidepanelet'}
          >
            {sidespalteSammen ? (
              <PanelRightOpen aria-hidden="true" />
            ) : (
              <PanelRightClose aria-hidden="true" />
            )}
          </button>
        )}
        </>,
      )}

      {bannere}
      <div className={`innhold${bredSkjerm && område !== 'spor' ? ' delt' : ''}${bredSkjerm && område !== 'spor' && sidespalteSammen ? ' sidespalte-sammen' : ''}`}>
        {/* Kartet er alltid i DOM-en på en bred skjerm; på en telefon vises
            enten kartet eller lista, siden ingen av dem har plass til deling. */}
        {/* Utenfor feltarbeidet og spor viser en telefon områdets verktøy. Kartet
            kommer fram igjen når noe skal pekes ut i det, som et
            kalibreringspunkt. */}
        {(bredSkjerm ||
          område === 'spor' ||
          (område === 'felt' ? view === 'kart' || beskjærer : Boolean(picking) || beskjærer || drarUtsnitt)) && (
          <div className="kartflate">
            <DeltMapView
              mapData={loaded.mapData}
              mørkekart={mørkekart}
              // Mens kartet kalibreres, skal hele kartet kunne velges fra.
              kropp={
                beskjæring ? beskjæring.vist : utsnittsramme ? utsnittsramme.vist : kalibrererHele ? null : loaded.stored.kartkropp
              }
              // Det utenfor utsnittet skal synes, dempet, mens det beskjæres.
              kroppDempet={beskjærer || utsnittsramme !== null}
              visHele={kalibrererHele || beskjærer}
              controls={gafletIKartet?.poster ?? controls}
              minePoster={minePoster}
              positionOf={positionOf}
              statuses={statuses}
              sequence={gafletIKartet?.sekvens ?? sequence}
              strekkPar={gafletIKartet?.strekkPar}
              svakt={svakt}
              dragstarter={gafletIKartet?.dragstarter ?? dragstarter}
              showLegs={Boolean(course)}
              legs={legs}
              // Numrene løypeleggeren har flyttet for hånd, skal stå på samme
              // sted her som i løypeleggingen og på utskriften.
              nummerplass={course?.nummerplass}
              løypeklipp={course?.ringklipp}
              klyper={klyper}
              symboler={symboler}
              selectedId={selectedId}
              andresPoster={område === 'felt' ? andresPoster : undefined}
              onSelect={velgPostIKartet}
              moveMode={moveMode}
              handles={beskjæring ? beskjæring.håndtak : utsnittsramme ? utsnittsramme.håndtak : håndtak}
              onHandleMove={flyttHåndtak}
              onHandleDrop={slippHåndtakEllerKropp}
              onHandleAvbryt={avbrytHåndtak}
              ownPosition={ownPosition}
              lagPosisjoner={lagIKartet}
              spor={sporIKartet}
              avspilling={forhåndsvisPublikum ? null : avspillingslag}
              terreng={forhåndsvisPublikum ? null : terreng}
              fokus={drarUtsnitt ? utsnittsfokus : avspillingsfokus}
              dreibart={avspillingslag !== null}
              followGps={followGps}
              onFollowGpsAvbrutt={avbrytFollowGps}
              onPickPoint={
                picking
                  ? handlePickPoint
                  : tegnemodus
                    ? tegnetrykk
                    : målepunkter
                      ? leggTilMålepunkt
                      : undefined
              }
              visMålestokk={visMålestokk}
              onVekslMålestokk={vekslMålestokk}
              målepunkter={måler ? målepunkter : null}
              annotations={synligeKommentarer}
              selectedAnnotationId={valgtKommentar}
              onSelectAnnotation={velgKommentarIKartet}
              arrowStart={pilStart}
              paatrykk={løypePaatrykk}
              panelHøyde={selected || åpenKommentar ? panelHøyde : 0}
              startUtsnitt={utsnitt.current}
              onUtsnitt={nyttUtsnitt}
            />

            {/* Et strekk ingen har tider på, er tomt, men linja står, så man
                kan bla videre (eller tilbake til hele løpet). */}
            {avspillingsvalg && område === 'spor' && !forhåndsvisPublikum && !ingenAvspilling && (
              <Avspilling
                klokke={avspillingsklokke}
                spor={avspillingsspor}
                alleSpor={sporILøypa}
                vegvalg={vegvalgene}
                valg={avspillingsvalg}
                onValg={setAvspillingsvalg}
                justertStart={justertStart}
                tv={tvvisning}
                kamera={kameravalg}
                onKamera={velgKamera}
                kan3D={kan3D}
                postplass={postplass}
                kartlag={sporkartlag}
                onOppdater={delingskode ? () => void oppdaterLøpsspor() : undefined}
                oppdaterer={sporOppdaterer}
                kanLive={Boolean(delingskode)}
                onLukk={lukkAvspilling}
                navngi={navngiLøper}
                // På en telefon står de i kortet over fanen.
                handlinger={bredSkjerm ? <Verktoyliste verktoy={sporverktoy} /> : undefined}
              />
            )}
            {ingenAvspilling &&
              (sporOppdaterer || sporLaster ? (
                <div className="kart-melding" role="status">
                  Henter spor …
                </div>
              ) : (
                <section className="sporkort" aria-label="Spor">
                  <h2>Spor</h2>
                  <p className="hjelp" role="status">
                    {!harSpor
                      ? 'Ingen spor fra løpet ennå. Last dem opp, eller la løperne bruke klokka, så spilles de av her.'
                      : navngiLøper?.skjulte.length
                        ? 'Alle løperne som er valgt, er skjult for alle.'
                        : vistAvLøpet > 0
                          ? 'Avspillingen er avsluttet.'
                          : 'Velg hvilke spor som skal spilles av.'}
                  </p>
                  {/* Er alle sporene skjult for alle, tas de fram igjen her. */}
                  {navngiLøper && navngiLøper.skjulte.length > 0 ? (
                    <button
                      className="primar"
                      onClick={() => {
                        for (const s of navngiLøper.skjulte) {
                          void navngiLøper.skjul(s.id, false).catch((feil) =>
                            setSporFeil(`Fikk ikke vist sporet${feil instanceof Error ? `: ${feil.message}` : '.'}`),
                          )
                        }
                      }}
                    >
                      {navngiLøper.skjulte.length === 1
                        ? `Vis ${navngiLøper.skjulte[0].navn} igjen`
                        : `Vis de ${navngiLøper.skjulte.length} skjulte løperne`}
                    </button>
                  ) : (
                    vistAvLøpet > 0 &&
                    georef && (
                      <button className="primar" onClick={spillAv}>
                        Spill av {vistAvLøpet === 1 ? 'sporet' : `de ${vistAvLøpet} sporene`}
                      </button>
                    )
                  )}
                  <Verktoyliste verktoy={sporverktoy} />
                </section>
              ))}

            {/* Et arrangement startet uten løypefil har ingenting å vise ennå.
                Da er veien videre å legge løypene, og den skal ikke måtte
                letes opp bak «⋯». Er de lagt, men ikke lagret som versjon, er
                veien videre å lagre dem — se `utkastVenter`. */}
            {beskjæring ? (
              <div className="kart-melding måleverktøy" role="status">
                <span>
                  {kartkropp
                    ? 'Dra i hjørnene og kantene til det som skal vises. Resten av kartet skjules.'
                    : beskjæring.forslag
                      ? 'Forslaget er arkene løypene skrives ut på. Dra i hjørnene og kantene for å justere det.'
                      : 'Dra i hjørnene og kantene til det som skal vises.'}
                </span>
                {beskjæring.forslag && !beskjæring.forslagIBruk && (
                  <button onClick={() => void lagreKartkropp(beskjæring.forslag)}>
                    {kartkropp ? 'Tilpass til arkene' : 'Bruk forslaget'}
                  </button>
                )}
                {kartkropp && (
                  <button onClick={() => void lagreKartkropp(null)}>
                    Vis hele kartet
                  </button>
                )}
                <button onClick={() => sluttBeskjæring(true)}>Ferdig</button>
              </div>
            ) : utsnittsramme ? (
              <div className="kart-melding måleverktøy" role="status">
                <span>
                  Dra i hjørnene og kantene til utsnittet bildene skal ha.
                  {utsnittstørrelse(utsnittsramme.vist) ? ` ${utsnittstørrelse(utsnittsramme.vist)}` : ''}
                </span>
                <button
                  onClick={() => {
                    const rundt = event && alleArk(event, paatrykk)
                    if (!rundt) return
                    endreEksportutsnitt({ ...eksportutsnitt, eget: rundt })
                    setUtsnittsfokus(boksfokus(rundt))
                  }}
                >
                  Rundt alle arkene
                </button>
                <button onClick={() => setSetterUtsnitt(false)}>Ferdig</button>
              </div>
            ) : måler ? (
              <div className="kart-melding måleverktøy" role="status">
                <span>
                  {!kanMåle
                    ? 'Kartet har ingen målestokk, så avstanden kan ikke måles'
                    : målepunkter.length === 0
                      ? 'Trykk i kartet der målingen starter'
                      : målepunkter.length === 1
                        ? 'Trykk der neste etappe slutter'
                        : <>Totalt <strong>{formaterMeter(målt!.sum)}</strong></>}
                </span>
                {målepunkter.length > 0 && (
                  <>
                    <button onClick={() => setMålepunkter((p) => (p ?? []).slice(0, -1))}>
                      Angre
                    </button>
                    <button onClick={() => setMålepunkter([])}>Tøm</button>
                  </>
                )}
                <button onClick={() => setMålepunkter(null)}>Ferdig</button>
              </div>
            ) : kalibreringUlagret && !picking && !tegnemodus ? (
              <div className="kart-melding">
                Kalibreringen er ikke lagret, så kartfilas egen georeferering
                gjelder fortsatt.{' '}
                <button
                  className="lenkeknapp"
                  onClick={() => {
                    setKalibrererHele(true)
                    setInnstillinger('kart')
                  }}
                >
                  Fullfør kalibreringen
                </button>
              </div>
            ) : utkastVenter && !picking && !tegnemodus ? (
              <div className="kart-melding">
                Løypene du har lagt, er ikke lagret som versjon ennå.{' '}
                <button className="lenkeknapp" onClick={gåTilLøypeleggeren}>
                  Åpne utkastet og lagre
                </button>
              </div>
            ) : (
              event!.controls.length === 0 &&
              !picking &&
              !tegnemodus && (
                <div className="kart-melding">
                  Ingen poster ennå.
                  {kan('løyper') && harLøyper && (
                    <>
                      {' '}
                      <button className="lenkeknapp" onClick={gåTilLøypeleggeren}>
                        Legg løyper
                      </button>
                    </>
                  )}
                </div>
              )
            )}
            {picking && (
              <div className="kart-melding">
                {picking === 'kart'
                  ? `Punkt ${calPoints.length + 1}: trykk på et sted du kjenner igjen i flyfotoet — veikryss, husnov, myrkant. Spre punktene i hver sin ende av kartet.`
                  : 'Trykk i kartet der du står nå'}
              </div>
            )}
            {tegnemodus && (
              <div className="kart-melding">
                {/* På en telefon er det én knapp for det man legger i kartet;
                    pila velges her, etter at den er trykket. */}
                {!bredSkjerm && !pilStart && (
                  <span className="veksler tegneslag" role="radiogroup" aria-label="Legg i kartet">
                    {(
                      [
                        ['lapp', 'Kommentar'],
                        ['pil', 'Pil'],
                      ] as const
                    ).map(([slag, navn]) => (
                      <button
                        key={slag}
                        role="radio"
                        aria-checked={tegnemodus === slag}
                        aria-selected={tegnemodus === slag}
                        onClick={() => setTegnemodus(slag)}
                      >
                        {navn}
                      </button>
                    ))}
                  </span>
                )}
                <span>
                  {tegnemodus === 'lapp'
                    ? 'Trykk der kommentaren skal stå'
                    : pilStart
                      ? 'Trykk der pila skal peke'
                      : 'Trykk der pila skal starte'}
                </span>
                <button
                  className="avbryt-tegning"
                  onClick={() => {
                    setTegnemodus(null)
                    setPilStart(null)
                  }}
                  aria-label="Avbryt"
                >
                  <X aria-hidden="true" />
                </button>
              </div>
            )}
            {!picking && !tegnemodus && !måler && !beskjærer && håndtak.length > 0 && (
              <div className="kart-melding">
                {harMus
                  ? håndtak.some((h) => h.ringFor)
                    ? 'Dra i posten for å flytte den — trådkorset viser midten. Shift for finjustering, Esc avbryter'
                    : håndtak.length > 1
                    ? 'Dra i punktene for å flytte dem'
                    : 'Dra i punktet for å flytte det'
                  : håndtak.length > 1
                    ? 'Dra i knottene — punktene ligger over fingeren'
                    : 'Dra i knotten — punktet ligger over fingeren'}
              </div>
            )}
            {område !== 'spor' && !picking &&
              !tegnemodus &&
              !måler &&
              !beskjærer &&
              // Meldingen om utsnittet, med «Ferdig», står på samme sted.
              !drarUtsnitt &&
              håndtak.length === 0 &&
              !kalibreringUlagret &&
              event!.controls.length > 0 &&
              gpsMelding &&
              (bredSkjerm || gpsMelding !== lukketGpsMelding) && (
              <div className="kart-melding">
                <span>{gpsMelding}</span>
                {/* På en telefon dekker den kartet. Lukket kommer den fram igjen
                    med posisjonsknappen, eller når den sier noe nytt. */}
                {!bredSkjerm && (
                  <button
                    className="avbryt-tegning"
                    onClick={() => setLukketGpsMelding(gpsMelding)}
                    aria-label="Lukk beskjeden"
                  >
                    <X aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {område !== 'spor' && (
            <div className="kart-knapper">
              {!bredSkjerm && område === 'felt' && (
                <button
                  className="skinne-liste"
                  onClick={() => setView('liste')}
                  aria-label={gjenstår > 0 ? `Lista med postene, ${gjenstår} gjenstår` : 'Lista med postene'}
                >
                  <ListIcon aria-hidden="true" />
                  {gjenstår > 0 && <span className="merke">{gjenstår}</span>}
                </button>
              )}
              {kanFøre && (
              <>
              <button
                onClick={() => {
                  setTegnemodus((m) => (m === 'lapp' ? null : 'lapp'))
                  setPilStart(null)
                  setMålepunkter(null)
                }}
                aria-pressed={tegnemodus === 'lapp'}
                aria-label="Sett en kommentar"
                title="Sett en kommentar"
              >
                <MessageSquarePlus aria-hidden="true" />
              </button>
              {bredSkjerm && (
              <button
                onClick={() => {
                  setTegnemodus((m) => (m === 'pil' ? null : 'pil'))
                  setPilStart(null)
                  setMålepunkter(null)
                }}
                aria-pressed={tegnemodus === 'pil'}
                aria-label="Tegn en pil med kommentar"
                title="Tegn en pil med kommentar"
              >
                <MoveUpRight aria-hidden="true" />
              </button>
              )}
              </>
              )}
              {/* Avstandsmåling: som pila, en modus der hvert trykk er et sted.
                  På en telefon ligger den i kortet over fanen. */}
              {(bredSkjerm || målepunkter !== null) && (
              <button
                onClick={vekslMåling}
                aria-pressed={målepunkter !== null}
                aria-label={
                  målepunkter ? 'Avslutt avstandsmålingen' : 'Mål avstand i kartet'
                }
                title={målepunkter ? 'Avslutt målingen' : 'Mål avstand'}
              >
                <Ruler aria-hidden="true" />
              </button>
              )}
              {/* Kalibreringen lå her før. Den hører hjemme i innstillingene:
                  den gjøres én gang per kart, og et georeferert kart trenger
                  den aldri — mens knappene rundt brukes hele tiden. */}
              {/* Veien tilbake til GPS-prikken etter at man har dratt kartet
                  et annet sted. Teksten sier hva trykket gjør nå, ikke hva
                  knappen heter: står følgingen på, er neste trykk et «slutt å
                  følge», og det skal man kunne lese uten å se fargen. */}
              <button
                onClick={() => {
                  if (kanStarteGps) {
                    startGps()
                    setFollowGps(true)
                  }
                  // Uten posisjon viser knappen hvorfor.
                  if (!ownPosition) setLukketGpsMelding(null)
                  else setFollowGps((v) => !v)
                }}
                aria-pressed={følgerMeg}
                aria-label={
                  følgerMeg
                    ? 'Slutt å følge min posisjon'
                    : 'Sentrer kartet på min posisjon og følg den'
                }
                title={
                  følgerMeg ? 'Følger min posisjon' : 'Sentrer på min posisjon'
                }
                disabled={!ownPosition && !kanStarteGps && bredSkjerm}
                className={ownPosition || kanStarteGps ? undefined : 'uten-gps'}
              >
                {følgerMeg ? (
                  <LocateFixed aria-hidden="true" />
                ) : ownPosition || kanStarteGps ? (
                  <Locate aria-hidden="true" />
                ) : (
                  <LocateOff aria-hidden="true" />
                )}
              </button>
            </div>
            )}

            {!bredSkjerm && område === 'felt' && (
              <Kartvenstre løype={course?.name} onLøype={() => setOmrådemeny(true)} />
            )}

            {/* På en telefon legger panelet seg nederst over kartet. På en bred
                skjerm bor det i sidespalta, der det ikke dekker terrenget. */}
            {!bredSkjerm && område === 'felt' && postpanel}
            {!bredSkjerm && område === 'felt' && kommentarpanel}
          </div>
        )}

        {område === 'spor' ? null : bredSkjerm ? (
          sidespalteSammen ? (
            <aside className="sidespalte sammen" aria-label={aktivtOmråde.navn}>
              <button
                className="sidespalte-fold"
                onClick={() => leggSidespalteSammen(false)}
                aria-label="Vis sidepanelet"
                title="Vis sidepanelet"
              >
                <ChevronsLeft aria-hidden="true" />
                <span>{aktivtOmråde.navn}</span>
              </button>
            </aside>
          ) : (
            <aside className="sidespalte" aria-label={aktivtOmråde.navn}>
              {område === 'felt' ? (
                <>
                  {postpanel ?? kommentarpanel}
                  <div className="sidespalte-liste">{liste}</div>
                </>
              ) : (
                områdepanel
              )}
            </aside>
          )
        ) : område === 'felt' ? (
          view === 'liste' && (
            <>
              {liste}
              <Kartpille onKart={() => setView('kart')} />
            </>
          )
        ) : (
          !picking && !beskjærer && !drarUtsnitt && områdepanel
        )}
      </div>

      {!bredSkjerm && områdevelger}
        </>
      )}

      {/* Kortene over fanene på en telefon. Kart, Løyper og Utskrift tegner
          sine egne i redigereren, som vet hva som er valgt og hva som kan angres. */}
      {!bredSkjerm && områdemeny && område === 'felt' && !beskjærer && (
        <Områdekort tittel="Poster" ved={innsynsmerke} onLukk={() => setOmrådemeny(false)}>
          <Kortvisninger
            onLukk={() => setOmrådemeny(false)}
            visninger={[
              { navn: 'Kart', ikon: MapIcon, valgt: view === 'kart', onVelg: () => setView('kart') },
              {
                navn: 'Poster',
                ikon: ListIcon,
                valgt: view === 'liste' && listefane !== 'kommentarer',
                merke: gjenstår,
                onVelg: () => {
                  setListefane('poster')
                  setView('liste')
                },
              },
              {
                navn: 'Kommentarer',
                ikon: MessageSquareText,
                valgt: view === 'liste' && listefane === 'kommentarer',
                merke: åpneKommentarer,
                onVelg: () => {
                  setListefane('kommentarer')
                  setView('liste')
                },
              },
            ]}
          />
          {løypevelger}
          <Kortfliser
            fliser={[
              ...somFliser(feltverktoy),
              {
                id: 'mål',
                navn: 'Mål avstand',
                ikon: Ruler,
                hjelp: 'Trykk i kartet for å måle avstanden mellom punktene',
                onClick: () => {
                  setView('kart')
                  vekslMåling()
                },
              },
            ]}
            onLukk={() => setOmrådemeny(false)}
          />
        </Områdekort>
      )}

      {forlater && (
        <ForlatDialog
          tilbakeHit={områdeVedÅpning({ område }, bredSkjerm) === område}
          onBekreft={lukkArrangement}
          onAvbryt={() => setForlater(false)}
        />
      )}
      {ocadVarsel && loaded && (
        <OcadVarselDialog
          onFortsett={() => setOcadVarsel(null)}
          onGjørOm={async () => {
            await lagVersjonAvLøyper(
              ocadVarsel.event,
              `${oppsummer(loaded.courseRev.event, ocadVarsel.event)}, gjort om fra OCAD til Purple Pen`,
              true,
            )
            setOcadVarsel(null)
          }}
        />
      )}

      {arrangementsmeny && !bredSkjerm && (
        <Områdekort
          tittel={loaded.stored.title}
          ved={
            <>
              {innsynsmerke}
              <TilstedeKnapp andre={andreInne} />
            </>
          }
          onLukk={() => setArrangementsmeny(false)}
        >
          {/* Sporene har ingen egen fane, så valgene deres står øverst her. */}
          {område === 'spor' && (
            <>
              {harSpor && klassevelger}
              <Kortfliser
                fliser={somFliser(sporverktoy)}
                onLukk={() => setArrangementsmeny(false)}
              />
            </>
          )}
          <Kortfliser
            fliser={[
              ...OMRÅDER.filter((o) => fordelt.bakMer.includes(o.id)).map((o) => ({
                bolk: 'Gå til',
                id: `område-${o.id}`,
                navn: o.navn,
                ikon: o.ikon,
                valgt: område === o.id,
                omvisning: `område-${o.id}`,
                onClick: () => gåTilOmråde(o.id),
              })),
              ...somFliser([...oppsettverktoy, ...appverktoy]),
            ]}
            onLukk={() => setArrangementsmeny(false)}
          />
        </Områdekort>
      )}

      {hjelp && (
        <HjelpDialog
          område={hjelp.område}
          start={hjelp.start}
          onVis={(v) => {
            setHjelp(null)
            if (OMRÅDER.some((o) => o.id === v.område)) gåTilOmråde(v.område as Område)
            setOmvisning(v)
          }}
          onLukk={() => setHjelp(null)}
        />
      )}
      {omvisning && <Omvisning veiledning={omvisning} onFerdig={() => setOmvisning(null)} />}

      <Suspense fallback={null}>
      {klokkeDialog && (
        <KlokkeDialog
          onKobleKlokke={kobleKlokke}
          serveradresse={server.url}
          kobleHinder={
            !loaded.stored.shareCode
              ? 'Klokka henter postene gjennom serveren arrangementet deles på, så det må deles med klubben før klokka kan kobles.'
              : georef
                ? undefined
                : 'Kartet må være georeferert eller kalibrert før klokka kan vise vei til postene. Det gjøres under Kart.'
          }
          onÅpneDeling={
            loaded.stored.shareCode
              ? undefined
              : () => {
                  setKlokkeDialog(false)
                  setDeling(true)
                }
          }
          onLastNed={lastNedGarminkart}
          kartHinder={
            georef
              ? undefined
              : 'Kartet må være georeferert eller kalibrert før det kan legges på klokka. Det gjøres under Kart.'
          }
          onClose={() => setKlokkeDialog(false)}
        />
      )}

      {kartopplysninger && (
        <KartinfoDialog
          kartinfo={loaded.stored.kartinfo}
          onSave={async (kartinfo) => {
            await endreArrangement(loaded.stored.id, { kartinfo, kartinfoUsendt: true })
            // Ut til de andre i laget med én gang, ikke ved neste runde.
            if (loaded.stored.shareCode) void kjørSynk()
          }}
          onClose={() => setKartopplysninger(false)}
        />
      )}

      {veiviser && event && (
        <OppsettVeiviser
          startSteg={veiviser.steg}
          nyttLøp={veiviser.nyttLøp}
          title={loaded.stored.title}
          eventDate={loaded.stored.eventDate}
          mapFileName={
            loaded.revisions.find((r) => r.id === loaded.stored.mapRevId)?.fileName ?? ''
          }
          courseFileName={loaded.courseRev.fileName}
          mapScale={loaded.mapData.crs.scale || event.mapScale}
          mapFormat={
            loaded.mapData.bilder
              ? 'raster'
              : loaded.mapData.format === 'omap'
                ? 'omap'
                : 'ocad'
          }
          bildeFra={loaded.mapData.bilder ? raster?.kilde : undefined}
          kartStørrelseM={
            helKartstørrelseM(loaded) ??
            (helKartstørrelse.current?.mapRevId === loaded.stored.mapRevId
              ? helKartstørrelse.current.størrelse
              : null)
          }
          kartkropp={kartkropp}
          kroppStørrelseM={
            kartkropp
              ? {
                  bredde:
                    (kartkropp.maxX - kartkropp.minX) *
                    ((loaded.mapData.crs.scale || event.mapScale) / 1000),
                  høyde:
                    (kartkropp.maxY - kartkropp.minY) *
                    ((loaded.mapData.crs.scale || event.mapScale) / 1000),
                }
              : null
          }
          georef={georef}
          fromMap={georefFromMap(loaded.mapData.crs)}
          sjekketOverlegg={sjekketOverlegg}
          kartinfo={loaded.stored.kartinfo}
          courses={event.courses}
          controlCount={event.controls.length}
          erOcadLøypefil={kildeformat(loaded.courseRev.event, loaded.courseRev.fileName) === 'ocad'}
          kanEndreKart={kan('kart')}
          kanEndreLøyper={kan('løyper')}
          innlogget={innlogget !== null}
          deltPåServer={Boolean(loaded.stored.shareCode)}
          vert={server.url ? vertsnavn(server.url) : null}
          lagring={loaded.stored.lagring}
          treningskart={treningskart}
          onTreningskart={spesialkartValgt === null ? settTreningskart : undefined}
          moduler={moduler}
          klubbutskrift={klubbutskrift}
          utskriftValgt={valgtUtskrift(loaded.stored.utskriftsutgaver, klubbutskrift)}
          løpstype={løpstypeFor(loaded.stored)}
          onVelgLøpstype={kan('løyper') ? velgLøpstype : undefined}
          postmarkering={postmarkering}
          registersystem={loaded.stored.postregister?.system}
          onVelgPostmarkering={kan('løyper') ? velgPostmarkering : undefined}
          onStegEndret={(steg) =>
            setVeiviser((v) => (v ? { ...v, steg } : null))
          }
          onEndreArrangement={() => {
            setVeiviserRetur(veiviser)
            setVeiviser(null)
            setNavnOgDato(true)
          }}
          onByttKart={() => {
            setVeiviserRetur(veiviser)
            setVeiviser(null)
            setVersjoner('kart')
          }}
          onVisOverlegg={() => {
            if (!georef) return
            setVeiviserRetur(veiviser)
            setVeiviser(null)
            setOverlegg({ georef, utkast: false })
          }}
          onStartKalibrering={() => {
            setVeiviserRetur(veiviser)
            setVeiviser(null)
            setInnstillinger('kart')
          }}
          onStartBeskjæring={() => {
            setVeiviserRetur(veiviser)
            setVeiviser(null)
            startBeskjæring(null)
          }}
          onFjernBeskjæring={async () => {
            await lagreKartkropp(null)
          }}
          onLagreKartinfo={async (kartinfo) => {
            await endreArrangement(loaded.stored.id, { kartinfo, kartinfoUsendt: true })
            if (loaded.stored.shareCode) void kjørSynk()
          }}
          onLeggTilLøyper={async (løyper) => {
            let u = startUtkast(loaded.courseRev.event)
            for (const l of løyper) {
              u = nyLøypeFraPlan(u, l.name, l.classes).utkast
            }
            await lagVersjonAvLøyper(
              u.event,
              `Lagt til ${løyper.length} ${løyper.length === 1 ? 'løype' : 'løyper'} i oppsettveiviseren`,
            )
          }}
          onLagrePåServer={async (meld) => {
            await delDette(meld, true)
            void kjørSynk()
          }}
          onBarePåEnheten={() => {
            void endreArrangement(loaded.stored.id, { lagring: 'enhet' })
          }}
          onÅpneDeling={() => {
            setVeiviser(null)
            setDeling(true)
          }}
          onFerdig={(mål) => {
            setVeiviser(null)
            setVeiviserRetur(null)
            if (mål === 'løyper') setOmråde('løyper')
            else if (mål === 'felt') setOmråde('felt')
          }}
          onClose={() => {
            setVeiviser(null)
            setVeiviserRetur(null)
          }}
        />
      )}

      {kartfletting && gjeldendeKartversjon && fletteKilder.length > 0 && (
        <KartflettingDialog
          kilder={fletteKilder}
          gjeldende={gjeldendeKartversjon}
          hentKart={hentGjeldendeKart}
          utkast={kartfletting.utkast}
          onFlett={(u) => flettInnKartendringer(u, kartfletting.utkast)}
          onClose={() => setKartfletting(null)}
        />
      )}

      {kartendringer && (
        <KartendringerDialog
          versjoner={redigerteKart}
          kartversjoner={loaded.revisions.filter((r): r is MapRevision => r.kind === 'kart')}
          annotations={annotations}
          gjeldendeRevId={loaded.stored.mapRevId}
          hentKart={async (revId) => (await db.getMap(revId))?.buffer}
          georef={georef}
          event={loaded.stored}
          onClose={() => setKartendringer(false)}
        />
      )}

      {kartrapporter && rapportlager && (
        <KartrapportDialog
          lager={rapportlager}
          redigerteKart={redigerteKart}
          kartversjoner={alleKartversjoner}
          gjeldendeRevId={loaded.stored.mapRevId}
          hentKart={async (revId) => {
            const rad = await db.getMap(revId)
            if (rad) return rad.buffer
            const rev = await db.getRevision(revId)
            if (!rev || !synkKode) return undefined
            await hentFilTilRevisjon(server, synkKode, rev)
            return (await db.getMap(revId))?.buffer
          }}
          hentArkivkart={hentArkivfil}
          georef={georef}
          event={loaded.stored}
          åpneId={kartrapporter.åpne}
          onSammenlign={sammenlignForRapport}
          onClose={() => setKartrapporter(null)}
        />
      )}

      {løypesammenligning && (
        <Loypesammenligning
          kilder={løypesammenligning.kilder}
          fra={løypesammenligning.fra}
          til={løypesammenligning.til}
          tegnKart={tegnKartbilde}
          onClose={() => setLøypesammenligning(null)}
        />
      )}

      {sammenligning && (
        <Kartsammenligning
          kilder={[
            ...(sammenligning.ny
              ? [
                  {
                    id: `ny:${sammenligning.ny.fileName}:${sammenligning.ny.buffer.byteLength}`,
                    navn: sammenligning.ny.fileName,
                    merknad: 'Ikke tatt i bruk',
                    hent: () => lesKartfil(sammenligning.ny!.buffer),
                    fil: async () => sammenligning.ny!.buffer,
                    rapportkart: filkart(sammenligning.ny.fileName, sammenligning.ny.buffer.byteLength),
                  },
                ]
              : []),
            ...loaded.revisions
              .filter((r): r is MapRevision => r.kind === 'kart')
              .filter((r) => loaded.nedlastbare.has(r.id))
              .sort((a, b) => b.n - a.n)
              .map((r) => ({
                id: r.id,
                navn: `v${r.n} · ${r.fileName}`,
                merknad: r.id === loaded.stored.mapRevId ? 'I bruk' : undefined,
                // Kartet i bruk er alt lest, med arbeidsområdet det har.
                hent:
                  r.id === loaded.stored.mapRevId
                    ? async () => loaded.mapData
                    : () => lesKart(r.id, undefined, false),
                fil: async () => {
                  const rad = await db.getMap(r.id)
                  if (!rad) throw new Error(`Kartfila for v${r.n} ligger ikke på denne enheten.`)
                  return rad.buffer
                },
                rapportkart: { revId: r.id, navn: `v${r.n} · ${r.fileName}` },
              })),
            ...sammenligningsoriginaler(),
          ]}
          rapportlager={rapportlager}
          onÅpneRapport={(id) => {
            setSammenligning(null)
            setKartrapporter({ åpne: id })
          }}
          venstre={sammenligning.venstre}
          høyre={sammenligning.høyre}
          lesFil={async (fil) => lesKartfil(await fil.arrayBuffer())}
          georef={georef}
          gjeldendeId={loaded.stored.mapRevId}
          tittel={loaded.stored.title}
          onClose={() => setSammenligning(null)}
        />
      )}

      {modulDialog && (
        <ModulerDialog
          moduler={ordnet(moduler)}
          kartprosjekt={kartprosjekt}
          onSave={async (nye) => {
            await endreArrangement(loaded.stored.id, (lagret) => ({
              moduler: nye,
              ...(sammeModuler(lagret.moduler, nye) ? {} : { modulerUsendt: true }),
            }))
            if (loaded.stored.shareCode) void kjørSynk()
            if (nye.includes('spesialkart') && !valgteModuler?.includes('spesialkart')) {
              settTreningskart(true)
            }
            setModulDialog(false)
          }}
          onGjørOmTilLøp={() => {
            setModulDialog(false)
            setNavnOgDato(true)
          }}
          onClose={() => setModulDialog(false)}
        />
      )}

      {(postmarkeringDialog || spørOmPostene) && (
        <PostmarkeringDialog
          nytt={spørOmPostene}
          postmarkering={postmarkering}
          registersystem={loaded.stored.postregister?.system}
          medPoster={moduler.has('poster')}
          onSave={async (ny) => {
            await velgPostmarkering(ny)
            setPostmarkeringDialog(false)
            setSpørPostmarkering(null)
          }}
          onClose={() => {
            setPostmarkeringDialog(false)
            setSpørPostmarkering(null)
          }}
        />
      )}

      {navnOgDato && (
        <ArrangementDialog
          title={loaded.stored.title}
          eventDate={loaded.stored.eventDate}
          kartprosjekt={loaded.stored.kartprosjekt}
          serie={loaded.stored.serie ?? ''}
          serier={serienavn(events)}
          onSave={lagreArrangement}
          onClose={() => {
            setNavnOgDato(false)
            if (veiviserRetur) {
              setVeiviser(veiviserRetur)
              setVeiviserRetur(null)
            }
          }}
        />
      )}

      {versjoner && (
        <RevisionDialog
          slipp={slipp}
          revisions={loaded.revisions}
          current={loaded.courseRev}
          currentMapRevId={loaded.stored.mapRevId}
          naming={loaded.stored}
          plan={loaded.stored.plan}
          downloadable={loaded.nedlastbare}
          låste={låsteKart}
          statuses={statuses}
          edits={feltEndringer}
          openAnnotations={annotations.filter(erÅpen)}
          onCommit={lagVersjonAvEndringer}
          onForkast={(controlId) =>
            void updateStatus(controlId, {
              adjusted: undefined,
              code: undefined,
              descriptions: undefined,
            })
          }
          onAddCourse={leggTilLøypeversjon}
          onAddMap={leggTilKartversjon}
          bildekart={{
            georef,
            ramme: loaded.mapData.crs,
            omtrent: kartmidte,
            sisteVisning: sisteBakgrunnsvisning,
          }}
          onActivate={byttRevisjon}
          onDelete={slettRevisjon}
          onDownload={lastNed}
          onSaveNaming={lagreArrangement}
          onTilPurplePen={
            kildeformat(loaded.courseRev.event, loaded.courseRev.fileName) === 'ocad'
              ? gjørOmTilPurplePen
              : undefined
          }
          omfang={versjoner === 'alle' ? undefined : versjoner}
          onSammenlign={(revId) =>
            setSammenligning({ venstre: loaded.stored.mapRevId, høyre: revId })
          }
          onSammenlignLøyper={(revId) => void åpneLøypesammenligning(revId)}
          onSammenlignNy={(fileName, buffer) =>
            setSammenligning({
              venstre: loaded.stored.mapRevId,
              // Navnet og størrelsen i id-en, så rapporten som huskes for
              // paret (Kartsammenligning), hører til akkurat denne fila.
              høyre: `ny:${fileName}:${buffer.byteLength}`,
              ny: { fileName, buffer },
            })
          }
          onClose={() => {
            setVersjoner(null)
            if (veiviserRetur) {
              setVeiviser(veiviserRetur)
              setVeiviserRetur(null)
            }
          }}
        />
      )}

      {oversikt && (
        <PostoversiktDialog
          // Alle postene i arrangementet, ikke bare den valgte løypa: lista er
          // til for å se kodene som brukes, og en kode som går igjen i to
          // løyper er nettopp den man ikke ville oppdaget ellers.
          event={event!}
          statuses={statuses}
          annotations={annotations}
          naming={loaded.stored}
          register={postregister}
          postmarkering={postmarkering}
          kontrollAvAnnen={kontrollAvAnnen}
          oppgaver={oppgaver}
          steg={steg}
          signatur={signatur}
          kjenteNavn={navneforslag}
          onEndre={kanFøre ? endrePoster : undefined}
          onNotat={
            kanFøre
              ? (ids, tekst) => {
                  const med = new Set(ids)
                  for (const c of event!.controls) if (med.has(c.id)) nyLappPå(c, 'notat', tekst)
                }
              : undefined
          }
          kjenteTagger={taggforslag}
          husk={loaded.stored.id}
          onSelect={(id) => {
            setOversikt(false)
            setSelectedId(id)
            setValgtKommentar(null)
            setView('kart')
          }}
          // Kartutsnittet ved siden av tabellen, men bare der det er plass til
          // det: på en telefon er skjermen lista, og et kart til i minnet er
          // ikke gratis på en enhet som skal vare en hel dag i skogen.
          forhåndsvisning={
            bredSkjerm
              ? ({ markert, controls: kartposter, valgte, onVelg }) => (
                  <MapView
                    mapData={loaded.mapData}
                    mørkekart={mørkekart}
                    visMålestokk={visMålestokk}
                    onVekslMålestokk={vekslMålestokk}
                    kropp={loaded.stored.kartkropp}
                    controls={kartposter}
                    minePoster={minePoster}
                    valgtePoster={valgte}
                    positionOf={positionOf}
                    statuses={statuses}
                    // Løpenumre og strekk hører til én løype. Utsnittet viser
                    // alle postene, og da ville nummereringen vært en annen
                    // løypes.
                    sequence={TOMME_NUMRE}
                    showLegs={false}
                    legs={TOMME_STREKK}
                    selectedId={markert}
                    // Et trykk på en post huker den av. Et trykk ved siden av
                    // gjør ingenting: kartet er fullt av terreng man bommer på
                    // når man sikter med en finger, og et utvalg på åtte poster
                    // skal ikke kunne viskes ut av en bom.
                    onSelect={(id) => id && onVelg(id)}
                    moveMode={false}
                    ownPosition={ownPosition}
                    annotations={åpneLapper}
                    selectedAnnotationId={null}
                    paatrykk={paatrykk}
                    fokusZoom={FORHÅNDSVISNING_ZOOM}
                  />
                )
              : undefined
          }
          onClose={() => setOversikt(false)}
        />
      )}

      {sporDialog && (
        <SporDialog
          spor={sporliste}
          viste={visteSpor}
          delt={Boolean(delingskode)}
          feil={
            sporFeil ??
            (georef ? null : 'Kartet er ikke kalibrert, så sporene kan ikke tegnes i det.')
          }
          laster={sporLaster}
          egenEnhet={enhetId}
          erMitt={(enhet) => {
            if (erFilspor(enhet)) return true
            if (erLøpsspor(enhet)) return kanLasteOppLøpsspor
            const s = spor.find((x) => x.enhet === enhet)
            return Boolean(s) && erMittSpor(s!, enhetId, signatur)
          }}
          deler={delerPosisjon}
          onLastOpp={lastOppSpor}
          punkterFor={(enhet) => alleSpor.find((s) => s.enhet === enhet)?.punkter ?? []}
          poster={sjekkposter}
          postutvalg={course ? `løype ${course.name}` : 'alle postene'}
          onSlett={async (enhet) => {
            if (erFilspor(enhet)) await slettFilspor(enhet)
            else if (erLøpsspor(enhet)) {
              if (!delingskode) return
              const id = enhet.slice(LØPSSPOR.length)
              await slettLøpsspor(server, delingskode, id)
              setLøpsspor((l) => l.filter((x) => x.id !== id))
            } else {
              if (!delingskode) return
              await fjernSpor(server, delingskode, enhet)
              setSpor((l) => l.filter((s) => s.enhet !== enhet))
            }
            setVisteSpor((v) => {
              const ny = new Set(v)
              ny.delete(enhet)
              return ny
            })
          }}
          nå={nå}
          onEndre={(viste) => {
            if (område === 'spor') setNyeSpor([...viste].filter((e) => !visteSpor.has(e)))
            setVisteSpor(viste)
          }}
          skjultForAlle={new Set(navngiLøper?.skjulte.map((s) => s.id))}
          onVisForAlle={
            navngiLøper &&
            ((enhet) =>
              void navngiLøper.skjul(enhet, false).catch((feil) =>
                setSporFeil(`Fikk ikke vist sporet${feil instanceof Error ? `: ${feil.message}` : '.'}`),
              ))
          }
          onClose={() => setSporDialog(false)}
          onTilSpor={bareLagetsSpor && områdeTillatt('spor') ? () => setOmråde('spor') : undefined}
          bareLagets={bareLagetsSpor}
          tilServeren={kanLasteOppLøpsspor}
          nedlasting={(enhet) =>
            erLøpsspor(enhet) && delingskode
              ? løpssporfilAdresse(server, delingskode, enhet.slice(LØPSSPOR.length))
              : null
          }
          onSpillAv={
            georef && (moduler.has('poster') || gjest?.løp) && !loaded.stored.kartprosjekt ? spillAv : undefined
          }
          onTrengerPunkter={(enhet) => hentLøpssporpunktene([enhet])}
          bareLøpet={område === 'spor'}
        />
      )}


      {beskrivelser && utskriftsEvent && (
        <BeskrivelsesPdfDialog
          tittel={loaded.stored.title}
          event={utskriftsEvent}
          aktivLøypeId={course?.id ?? null}
          onLukk={() => setBeskrivelser(false)}
        />
      )}

      {rapporter && utskriftsEvent && (
        <RapportDialog
          tittel={loaded.stored.title}
          event={utskriftsEvent}
          meldeposter={meldeposter}
          // Et funn peker på en post eller en løype. Posten vises i kartet
          // under feltarbeidet, der postpanelet er.
          onHoppTil={({ postId, løypeId }) => {
            setRapporter(false)
            if (løypeId) setCourseId(løypeId)
            if (postId) {
              setSelectedId(postId)
              setValgtKommentar(null)
              setFollowGps(false)
            }
            if (løypeId || postId) {
              setOmråde('felt')
              setView('kart')
            }
          }}
          onLukk={() => setRapporter(false)}
        />
      )}

      {skriverUt && utskriftsEvent && (
        <Utskriftsmodus
          tittel={loaded.stored.title}
          event={utskriftsEvent}
          løypeId={course?.id ?? null}
          paatrykk={paatrykk}
          kartinfo={loaded.stored.kartinfo}
          løpsdato={loaded.stored.eventDate}
          hentKart={hentKart}
          raster={raster}
          kropp={loaded.stored.kartkropp}
          arrangementId={loaded.stored.id}
          husket={husketUtskrift}
          onHusk={huskUtskrift}
          fargejustering={loaded.stored.kartfarger}
          fargeoppsett={loaded.stored.kartfargeoppsett}
            klubbfarger={klubbfargekobling}
          onFargejustering={lagreKartfarger}
          onLukk={() => setSkriverUt(false)}
        />
      )}

      {innstillinger && (
        <InnstillingerDialog
          eventTitle={loaded.stored.title}
          startfane={innstillinger === 'paatrykk' ? 'kart' : innstillinger}
          omfang={
            innstillinger === 'paatrykk'
              ? 'utskrift'
              : innstillinger === 'kart'
                ? 'kart'
                : 'felt'
          }
          steg={steg}
          antall={tellStatuser(
            listeposter.map((c) => statuses.get(c.id)?.state ?? 'planlagt'),
          )}
          onEndreSteg={(neste) => lagreTrinnoppsett({ steg: neste })}
          {...kartpåtrykkKilde!}
          startløype={innstillinger === 'paatrykk' ? paatrykkStartløype : null}
          calPoints={calPoints}
          mapScale={event!.mapScale}
          georefFraKart={georefFromMap(loaded.mapData.crs)}
          brukerEgenKalibrering={georef?.kind === 'kalibrering'}
          justering={georef?.justering}
          justeringsavvik={georef ? justeringsavvik(georef) : null}
          kanJustere={Boolean(georef) && justerposter.length > 0}
          gpsAccuracy={gps && gpsFersk ? gps.coords.accuracy : null}
          gpsFeil={gpsError}
          kartDiagonalM={kartdiagonalM(loaded.mapData)}
          visKalibrering={kalibrererHele && innstillinger === 'kart'}
          kalibreringUlagret={kalibreringUlagret}
          harGeoref={Boolean(georef)}
          onVisOverlegg={(utkast) => {
            const g = utkast ?? georef
            if (!g) return
            setOverlegg({ georef: g, utkast: utkast !== null })
            setInnstillinger(null)
          }}
          onStartPick={() => {
            setPicking('gps')
            setKalibrererHele(true)
            setInnstillinger(null)
          }}
          onStartKartpick={() => {
            setPicking('kart')
            setKalibrererHele(true)
            setInnstillinger(null)
          }}
          onStartJustering={() => {
            setJusterer(true)
            setInnstillinger(null)
          }}
          onFjernJustering={() => {
            if (georef) void saveGeoref(utenJustering(georef))
          }}
          onFjernCalPoint={(i) =>
            setCalPoints((prev) => prev.filter((_, idx) => idx !== i))
          }
          onLagreGeoref={(g) => void saveGeoref(g)}
          onNullstillGeoref={() => {
            setCalPoints([])
            if (loaded) void db.deleteGeoref(loaded.stored.id).then(kjørSynk)
            // Faller tilbake til kartets egen georeferering hvis den finnes.
            setGeoref(georefFromMap(loaded.mapData.crs))
          }}
          postmarkering={postmarkering}
          strengModus={egenStreng}
          onEndreStrengModus={(på) => void lagreInnstilling({ strengModus: på })}
          strengForAlle={strengForAlle}
          onEndreStrengForAlle={(på) => lagreTrinnoppsett({ strengForAlle: på })}
          kanEndreTrinn={kanEndreTrinn}
          onGjelderOppgave={(oppgave, { gjelder, tagg }) => {
            const { gjelder: _før, tagg: _tagg, ...uten } = oppgave
            void lagreOppgave({
              ...uten,
              ...(gjelder ? { gjelder } : {}),
              ...(tagg ? { tagg } : {}),
              at: new Date().toISOString(),
            })
          }}
          kjenteTagger={taggforslag}
          oppgaver={oppgaver}
          onNyOppgave={nyOppgave}
          onEndreOppgave={endreOppgave}
          onFjernOppgave={(id) => void fjernOppgave(id)}
          bareLes={!kanFøreForLaget}
          kontrollAvAnnen={kontrollAvAnnen}
          onEndreKontrollAvAnnen={(krav) => lagreTrinnoppsett({ kontrollAvAnnen: krav })}
          onClose={() => {
            setInnstillinger(null)
            if (veiviserRetur) {
              setVeiviser(veiviserRetur)
              setVeiviserRetur(null)
            }
          }}
        />
      )}

      {ventendePunkt && (
        <BakgrunnskartDialog
          punktnummer={calPoints.length + 1}
          punkt={ventendePunkt}
          mapData={loaded.mapData}
          gjetning={gjetningForPunkt}
          eksisterende={calPoints}
          valgtKart={bakgrunnsvalg}
          sisteVisning={sisteBakgrunnsvisning}
          egenPosisjon={
            gps ? { lat: gps.coords.latitude, lon: gps.coords.longitude } : null
          }
          onEndreKart={(id) => {
            setBakgrunnsvalg(id)
            void db.setMeta('bakgrunnskart', id)
          }}
          onBruk={brukKartpunkt}
          onClose={() => {
            setVentendePunkt(null)
            setInnstillinger('kart')
          }}
        />
      )}

      {overlegg && (
        <OverleggDialog
          georef={overlegg.georef}
          utkast={overlegg.utkast}
          lagBilde={lagOverleggBilde}
          valgtKart={bakgrunnsvalg}
          onEndreKart={(id) => {
            setBakgrunnsvalg(id)
            void db.setMeta('bakgrunnskart', id)
          }}
          onClose={() => {
            setOverlegg(null)
            if (veiviserRetur) {
              setSjekketOverlegg(true)
              setVeiviser(veiviserRetur)
              setVeiviserRetur(null)
            } else {
              setInnstillinger('kart')
            }
          }}
        />
      )}

      {justerer && georef && (
        <JusteringDialog
          mapData={loaded.mapData}
          poster={justerposter}
          georef={georef}
          mapScale={event!.mapScale}
          valgtKart={bakgrunnsvalg}
          onEndreKart={(id) => {
            setBakgrunnsvalg(id)
            void db.setMeta('bakgrunnskart', id)
          }}
          onLagre={(g) => {
            void saveGeoref(g)
            setJusterer(false)
          }}
          onClose={() => {
            setJusterer(false)
            setInnstillinger('kart')
          }}
        />
      )}

      {innlogging && innloggetSom && (
        <Suspense fallback={null}>
          <InnloggingDialog
            config={server}
            navn={innloggetSom.navn}
            onClose={() => setInnlogging(false)}
          />
        </Suspense>
      )}

      {/* Navnet kan rettes fra knappen med navnet ditt, når det ikke kommer fra
          innloggingen. Rollen velges i postlista. */}
      {redigererNavn && (
        <NameDialog
          person={person}
          onSave={lagreNavn}
          onClose={() => setRedigererNavn(false)}
        />
      )}


      {gjestelenker && loaded.stored.shareCode && (
        <GjestelenkeDialog
          config={server}
          kode={loaded.stored.shareCode}
          løyper={event?.courses ?? []}
          onClose={() => {
            setGjestelenker(false)
            hentTilgangPåNytt()
          }}
        />
      )}

      {klokkeløp && loaded.stored.shareCode && (
        <KlokkelopDialog
          config={server}
          kode={loaded.stored.shareCode}
          tittel={loaded.stored.title}
          // Klokka stempler én start og ett mål, så løypene i en tsjekkisk
          // stafett kan ikke løpes med den.
          løyper={(event?.courses ?? []).filter((l) => !harFlereStarter(l, event!.controls))}
          gaflinger={(løype) => {
            if (!event || !harGafling(løype)) return null
            return {
              alle: gaflingskoder(event, løype),
              standard: standardGaflinger(
                event,
                løype,
                skrevneVarianter(loaded.stored.id, løype.id),
                gaflingerILista(loaded.stored.løperlister?.[løype.id]),
              ),
              jevne: (antall) => jevneGaflinger(event, løype, antall),
            }
          }}
          lagLøype={(løype, variant) => {
            if (!georef || !event) return null
            try {
              return byggLøpsløype(variantLøype(event, løype, variant), event.controls, statuses, (x, y) => mmToWgs84(georef, x, y))
            } catch {
              return null
            }
          }}
          løperlister={loaded.stored.løperlister}
          onTrengerKart={() => {
            if (loaded.stored.klokkeløpskart || !kanFøreForLaget) return
            void endreArrangement(loaded.stored.id, { klokkeløpskart: true })
          }}
          onClose={() => setKlokkeløp(false)}
        />
      )}

      {tilganger && loaded.stored.shareCode && (
        <TilgangDialog
          config={server}
          kode={loaded.stored.shareCode}
          megId={tilgang?.bruker?.id}
          onClose={() => {
            setTilganger(false)
            // Eieren kan ha endret sitt eget nivå.
            hentTilgangPåNytt()
          }}
        />
      )}

      {spørLagring && !spørOmPostene && loaded.stored.id === spørLagring && !loaded.stored.shareCode && (
        <LagringDialog
          eventTitle={loaded.stored.title}
          vert={vertsnavn(server.url)}
          onLagre={async (meld) => {
            await delDette(meld, true)
            setSpørLagring(null)
            void kjørSynk()
          }}
          onBareHer={() => {
            setSpørLagring(null)
            void endreArrangement(loaded.stored.id, { lagring: 'enhet' })
          }}
        />
      )}

      {deling && (
        <ShareDialog
          eventTitle={loaded.stored.title}
          shareCode={loaded.stored.shareCode}
          config={serverConfig}
          standard={server}
          sync={sync}
          onSaveConfig={async (cfg) => {
            await db.setMeta('server', cfg)
            setServerConfig(cfg)
          }}
          onDel={(meld) => delDette(meld)}
          // Med brukere kan arrangementet lagres på serveren uten å deles, og
          // tilgang gis til folk i klubben. Med det felles passordet er alle
          // som har nøkkelen, eiere, og da er det bare deling.
          brukerstyrt={tilgang?.styrt ?? innlogget !== null}
          onLagre={(meld) => delDette(meld, true)}
          onTilganger={
            tilgang?.styrt && kan('styre')
              ? () => {
                  setDeling(false)
                  setTilganger(true)
                }
              : undefined
          }
          onBliMed={async (nøkkel, meld) => {
            await bliMed(nøkkel, meld)
            setDeling(false)
          }}
          onKobleFra={() =>
            endreArrangement(loaded.stored.id, { shareCode: undefined })
          }
          onSyncNow={() => void kjørSynk()}
          onClose={() => {
            setDeling(false)
            // Løpet kan være delt nå, og da er det ikke privat lenger.
            hentTilgangPåNytt()
          }}
          delerPosisjon={delerPosisjon}
          // Innsyn deler ikke posisjon; da vises ikke bryteren heller.
          onDelPosisjon={kanFøreForLaget ? (på) => void slåPosisjonsdeling(på) : undefined}
          andreSomDeler={andres(lagPosisjoner, enhetId, Date.now()).length}
          gjest={gjest}
        />
      )}
      </Suspense>

      {picking && (
        <div className="kart-knapper" style={{ bottom: 'auto', top: '4rem' }}>
          <button onClick={() => setPicking(null)} aria-label="Avbryt">
            <X aria-hidden="true" />
          </button>
        </div>
      )}

      {pending > 0 && null /* Reservert for delt status, se lib/sync.ts */}
    </div>
    </DeltKart>
  )
}

