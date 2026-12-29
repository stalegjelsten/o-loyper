import {
ChevronsLeft,
ClipboardCheck,
Ellipsis,
Eye,
Focus,
Footprints,
GraduationCap,
History,
Keyboard,
LayoutTemplate,
List as ListIcon,
Map as MapIcon,
Maximize2,
PanelRightClose,
PanelRightOpen,
Redo2,
Route,
Sparkles,
Undo2,
UsersRound,
ZoomIn,
ZoomOut,
type LucideIcon
} from 'lucide-react'
import type { LngLat, Map as MapLibreMap } from 'maplibre-gl'
import { memo,Suspense,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode } from 'react'
import { beskrivelsesark } from '../lib/beskrivelsesark'
import { buerForNyeGjennomganger } from '../lib/buerundt'
import { strekkPåKartet } from '../lib/strekkpaakartet'
import { KIND_LABEL } from '../lib/control'
import { useSkjermmål,zoomForEnTilEn } from '../lib/ektestorrelse'
import {
erPoengløype,
poengsum,
postEtikettPåKart
} from '../lib/etikett'
import type { Fargejustering,Fargeoppsett } from '../lib/fargejustering'
import {
alleVarianter,
alleVarianterVisning,
endepunkter,
greinfarger,
harGafling,
innsettingssted,
medILøypa,
punktEtterPost,
punktFinnes,
standardpunkt,
variantLøype,
type Innsettingspunkt
} from '../lib/gafling'
import { oversiktsstrekk } from '../lib/gaflingsoversikt'
import { mmToSynth,synthToMm,type MapCrs } from '../lib/geo'
import { merkebreddeMm } from '../lib/godkjenningsmerke'
import {
enhetsring,
formIRuta,
KARTFORMER,
mykRing,
størrelsesknotter,
størsteRing,
type Kartformvalg
} from '../lib/kartform'
import { foreslaBeskrivelse } from '../lib/kartgjenkjenning'
import { håndtakFor, kurvefelt, kurveIKartet, kurvelinje, medKurve, midtPåStykket, utenKurvepunkt } from '../lib/kurvemaske'
import { finnDetaljen } from '../lib/postdetalj'
import type { Kartinfo } from '../lib/kartinfo'
import { bakgrunnFra,type Mørkekart } from '../lib/kartmorke'
import type { Kartnorm,Paatrykk,PaatrykkModus,Symbolstørrelser } from '../lib/kartnorm'
import { filnorm,forLøype,kartMm,mmPåUtskrift,målestokkTekst,normForMålestokk,normmål } from '../lib/kartnorm'
import { tilKartobjekter,type Arkramme } from '../lib/kartoppsett'
import { langsLinja, symbolgeometri } from '../lib/kartsymboler'
import { SPERREBELTER_MM, STANDARD_SPERREBELTE_MM, sperrebelte } from '../lib/sperring'
import {
baneutsnitt,
foreslåRingklipp,
foreslåStrekklipp,
forslagVed,
sideforskjøvet,
strekkforslagVed,
} from '../lib/klippforslag'
import type { Klubbfargekobling } from '../lib/klubbfarger'
import {
bredderMedNyttPunkt,
bredderUtenPunkt,
kantpunkter,
korridorbredde,
meterTilKartMm,
STANDARD_BELTE_M,
STANDARD_KORRIDORBREDDE_M
} from '../lib/korridor'
import { STANDARD_LINJETEKSTHØYDE } from '../lib/linjetekst'
import { løypevalgFor } from '../lib/loypetype'
import { klypestrekk, klypevisning, klyperI, parIRekken } from '../lib/klypeo'
import {
KUTTFARGE,
kuttinfo,
kuttoversikt,
postVed as postIKutt,
utenDoble
} from '../lib/kutting'
import { lesStreng,skrivStreng } from '../lib/lagring'
import { layoutPåArket } from '../lib/layoutPaArket'
import {
boks,
delBredder,
delPunkter,
eksempelløper,
ellipsePunkter,
erstattTekstmakroer,
fjernPunkt,
forlengBredder,
forlengPunkter,
hvittUtenfor,
layoutboks,
løyperForNyttObjekt,
målLinje,
naboer,
nærmesteKant,
nærmestePunkt,
nøkkelhull,
objekterIRamme,
objekterIVisningen,
rektangel,
settInnPunkt,
snappBoks,
type Boks,
type Hjelpelinje,
LØPERTEKST,
} from '../lib/layoutverktoy'
import type { Listeløper, Løperlister } from '../lib/loperliste'
import { banelengde,legNøkkel,legOppslag,projiser,utsnitt } from '../lib/legs'
import { erHeltMerket,strekkmål,veioppslag } from '../lib/strekkmal'
import { grovere } from '../lib/veivalg'
import { lappeplasser,MAKS_VALG,sammeVei,utenAvviste,veivalgCss,veivalgfarge,viaplass,type VistStrekk } from '../lib/veivalgsliste'
import { lengdeForNyLøype,LOVLIGFARGE,medPlassTilKnott,useVisLovlig,useVisVeivalg } from '../lib/veivalgsvisning'
import { Korridorstrekning } from './Korridorstrekning'
import { Valgknapper } from './Valgknapper'
import { strekkende } from './LengdeOgStigning'
import { erInnfelt, foreslåttMålestokk, plassPåArket } from '../lib/innfelt'
import { useVeivalg,type Veivalgskart } from './veivalgHook'
import type { Veivalgslapp } from './kartlagVeivalg'
import { useVeivalgene } from './veivalgene'
import { Lovliglinje,strekknavn,valgtekst,Veivalgslinje,Veivalgsliste } from './Veivalgspanel'
import { type Logo } from '../lib/logobank'
import { dragILøypa } from '../lib/drag'
import {
delvisning,
løypedeler,
løypeStrekkGeometri
} from '../lib/loypedeler'
import {
bruk,
brukOppsett,
bueRundtPost,
dupliserLøype,
dupliserObjekter,
endreLøype,
endreObjekt,
endreSymbol,
erEndret,
fjernBueRundtPost,
fjernKnekk,
flyttArket,
flyttLøype,
flyttObjekter,
flyttPost,
innsettingsplass,
ledigLøypenavn,
leggTilKnekk,
leggTilObjekt,
leggTilPost,
kanHaKlyper,
settKlypepost,
leggTilRingklipp,
leggTilStrekklipp,
leggTilSymbol,
limInnObjekter,
låsKvadrat,
låsRetning,
medArrangementsnavn,
nyLøype,
nærmesteStrekk,
objekterFor,
objektVed,
postVed,
punktLangs,
retningILøypa,
rettUtStrekk,
settBeskrivelse,
settInnILøype,
taUtAvLøypa,
settInnVedInnsettingspunkt,
settKartutdelingPåStrekk,
settMerking,
settNummerplass,
settRetning,
settUtskrift,
slettLøype,
slettObjekt,
slettObjekter,
slettPost,
slettSymbol,
slettUbruktePoster,
strekkbane,
symbolerFor,
symbolVed,
ubruktePoster,
vekslRingklipp,
vekslStrekklipp,
type Løypeutkast,
type Områdeart,
settAvvist,
settValg,
settLovligeVeier,
fjernLovligVei
} from '../lib/loypelegging'
import { nivåFra } from '../lib/loypeniva'
import {
arealMm,
avstandSynth,
formaterAreal,
formaterMeter,
harMålestokk,
omkretsMm,
} from '../lib/maling'
import type { OcadMapResult } from '../lib/ocadMap'
import { erPenselstrøk,penselpunkter,STANDARD_PENSEL_M,viskUt } from '../lib/pensel'
import { klasserILøype } from '../lib/planavvik'
import { nummerLuft,nummerSkrift,plasserNumre } from '../lib/postnummer'
import {
medStandardfilter,
type Postregister,
type Registerfilter
} from '../lib/postregister'
import { kryssluftKartMm,radiusKartMm,ringVisningsskala,strekkuttKartMm } from '../lib/postsymbol'
import { ringklippSomTegnes } from '../lib/ringklipp'
import { luftRundt,useKartUnderLinjene } from '../lib/helskjerm'
import { useBredSkjerm,useMediaQuery } from '../lib/skjerm'
import { IkonPostbeskrivelse } from './ikoner'
import { type Kortflis,type Kortkobling,Kartpille,Kartvenstre,Kortfliser,Kortlagring,Kortvisninger,Områdekort,useUlagretPrikk } from './Omradekort'
import { type Verktøyvalg,Verktøyark,Verktøyskinne } from './Verktoyark'
import { harKorridor } from '../lib/treningskart'
import { OMRÅDEVALG, STANDARD_OMRÅDEVALG, områdevalgFor } from '../lib/filteromrade'
import type { Filtergruppe } from '../lib/trykk/kartfilter'
import { formarkIKartet,sirkelradius,type Kartform } from '../lib/trykk/dreining'
import { omrissFraSvg,omrissIKartet,plasserOmriss } from '../lib/trykk/formmaske'
import type { Utskriftsutgaver } from '../lib/trykk/utgaver'
import type { Profilpaatrykk,Utskriftsprofiler } from '../lib/trykk/utskriftsprofil'
import {
arkMedMidt,
gjeldendeArk,
gjeldendeArkplass,
gjeldendeArkramme,
midtPåLøypa,
type Utskriftsvalg,
} from '../lib/trykk/utskriftsvalg'
import type {
Control,
ControlKind,
DescriptionEntry,
EventData,
Georef,
Kartobjekt,
Kurvepunkt,
Kartsymbol,
Leg,
Merking,
Punkt,
Veialternativ,
Rasterplassering,
Ringklipp,
Utskrift
} from '../lib/types'
import type { Klasseplan } from '../lib/utkast'
import { Portal } from './Ark'
import { useAltKeyRef,useShiftKeyRef } from './editorHooks'
import { Hurtigtaster } from './Hurtigtaster'
import { Kartpaatrykkvalg,type KartpaatrykkKilde } from './Kartpaatrykkvalg'
import { lazyNamed } from './lazyNamed'
import type { Logokobling } from './LogobankDialog'
import {
bekreftSlettPost,bue,strekkSomPåArket,erLayout,erPunktsymbolVerktøy,FORSLAGSFARGE,forslagsnøkkel,
gruppemidt,INGEN_VALGT,isKartobjekt,iSkrivefelt,LAYOUT,LAYOUT_HURTIGTASTER,
LAYOUT_VERKTØY_ID,LAYOUT_VERKTØYLINJE_BRED,LAYOUT_VERKTØYLINJE_SMAL,LØYPE_HURTIGTASTER,
LØYPE_VERKTØY_ID,LØYPE_VERKTØYLINJE_BRED,LØYPE_VERKTØYLINJE_SMAL,
medDrag,
mellomknotter,MERKEVALG,midtpunkt,MOD,objektmidt,objektnavn,OMRÅDENAVN,punktform,KURVEHJELP,PUNKTHJELP,PUNKTSYMBOL_ART,rullTilValgt,SNAPPER,STANDARD_KORRIDOR_MM,strekFra,strekknøkkelFor,strøkbane,SYMBOLNAVN,TRENINGSVERKTØY,VERKTØY,verktøyinfo,vinkelTil,
type Hvittvalg,type Kartformstate,type Klippforslag,type Layoutverktøy,
type Strekkforslag,type Strekstil,type Strøk,type Verktøy,type Verktøygruppe,
type Verktøyinfo
} from './loypeleggerHjelpere'
import {
Flervalgpanel,
Layoutpanel,Objektpanel,Strekvalg
} from './LoypeleggerLayoutPaneler'
import { AllePoster,antallPoster,Lagredialog,Løypeskjema,Postnummerpanel,Postpanel,Symbolpanel,Variantvalg } from './LoypeleggerPostPaneler'
import { DeltMapView } from './DeltKart'
import type { AndresPost } from './kartlagHender'
import { kroppBounds,type DragHandle,type Kartspor,type Kropp } from './MapView'
import type { Kartstempling } from './kartlagSpor'
import { Klokkeavvikpanel } from './Klokkeavvik'
import { type Kartforslag, leggPosterFraForslag } from '../lib/postforslag'
import type { Arbeidsvisning } from './Utskriftsmodus'

const Utskriftsmodus = lazyNamed(() => import('./Utskriftsmodus'), 'Utskriftsmodus')
const KartoppsettDialog = lazyNamed(() => import('./KartoppsettDialog'), 'KartoppsettDialog')
const RapportDialog = lazyNamed(() => import('./RapportDialog'), 'RapportDialog')
const EkteStorrelseDialog = lazyNamed(() => import('./EkteStorrelseDialog'), 'EkteStorrelseDialog')
const BeskrivelsesPdfDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'BeskrivelsesPdfDialog')
const OmnummererDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'OmnummererDialog')
const StafettDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'StafettDialog')
const LøperlisteDialog = lazyNamed(() => import('./LoperlisteDialog'), 'LøperlisteDialog')
const IntervallDialog = lazyNamed(() => import('./IntervallDialog'), 'IntervallDialog')
const TsjekkiskDialog = lazyNamed(() => import('./TsjekkiskDialog'), 'TsjekkiskDialog')
const KlasserDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'KlasserDialog')
const NivaguideDialog = lazyNamed(() => import('./Nivaguide'), 'NivaguideDialog')
const Utseendedialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'Utseendedialog')
const LogobankDialog = lazyNamed(() => import('./LogobankDialog'), 'LogobankDialog')
export { Flervalgpanel } from './LoypeleggerLayoutPaneler'


/**
 * Løypeleggeren: postene settes i kartet, og løypene bygges av dem.
 *
 * Arbeidsmåten er lånt fra Purple Pen, fordi det er den løypeleggerne i klubben
 * kan fra før. «Alle poster» er stedet postene settes og flyttes. Hver løype er
 * en rekkefølge gjennom dem, og bygges ved å peke: et trykk i terrenget setter
 * en ny post og tar den med i løypa, et trykk på en post som finnes tar med
 * den. Start og mål har hvert sitt verktøy, som i Purple Pen.
 *
 * Det som lages her, er et utkast. Det lagres på enheten for hvert grep, så et
 * avbrudd ikke koster arbeidet, men laget ser ingenting til det før det lagres
 * som en versjon — da skrives det inn i Purple Pen-fila, se `skrivLøyperPpen`
 * i lib/ppen.ts.
 *
 * Egen skjerm framfor en modus i hovedkartet: der betyr et trykk på en post
 * «denne skal jeg sette ut», og fargene sier hvor langt arbeidet i skogen er
 * kommet. Her finnes ikke noe av det, og de to skal ikke kunne forveksles.
 */
export type LoypeleggerModus = 'løyper' | 'layout'

export interface LoypeleggerProps {
  /** Hvilken arbeidsmåte redigereren viser: løypelegging eller arklayout. */
  modus?: LoypeleggerModus
  /** Bytter over til Layout-modusen (brukes fra lenker i Løyper). */
  onGåTilLayout?: () => void
  tittel: string
  /** Hele kartet, uklippet: en ny post kan stå hvor som helst på det. */
  mapData: OcadMapResult
  /** Hvor mørkt kartet er, så numrene holder seg unna det mørkeste, se `lib/kartmorke.ts`. */
  mørkekart?: Mørkekart | null
  /** Løypa slik den står i versjonen som er i bruk. */
  basis: EventData
  /** Utkastet arbeidet starter fra: et påbegynt, eller basis som den er. */
  start: Løypeutkast
  paatrykk: Paatrykk
  /** Opplysningene om bakgrunnskartet, til plassholdere som `$(MapInfo)`. */
  kartinfo?: Kartinfo | null
  /** Løpsdatoen (`ÅÅÅÅ-MM-DD`), til plassholderen `$(EventDate)`. */
  løpsdato?: string | null
  register?: Postregister | null
  plan?: Klasseplan | null
  /** Nummeret versjonen får når utkastet lagres. */
  nesteVersjon: number
  /** Rettelser fra felt som ikke står i løypa ennå, se lib/commit.ts. */
  feltrettelser: number
  /** Kalles for hvert grep, så utkastet kan tas vare på. `null` forkaster det. */
  onUtkast: (utkast: Løypeutkast | null) => void
  /**
   * Skriver utkastet inn i løypefila som en ny versjon. `tilPurplePen` gjør en
   * OCAD-løypefil om til Purple Pen-format, se lib/ocadKonvertering.ts.
   */
  onLagre: (event: EventData, note: string, tilPurplePen?: boolean) => Promise<void>
  /** Om løypefila som gjelder, er fra OCAD. */
  ocad?: boolean
  /** Henter kartfila slik den ble lastet opp, til PDF-en. */
  hentKart: () => Promise<ArrayBuffer>
  /** Utskriftsvalgene per løype, delt med utskriften i kontrollrunden. */
  utskriftsvalg?: Record<string, Utskriftsvalg>
  onUtskriftsvalg?: (valg: Record<string, Utskriftsvalg>) => void
  /** Kartets farger i utskriften, som i `Utskriftsmodus` (`StoredEvent.kartfarger`). */
  fargejustering?: Fargejustering
  fargeoppsett?: Fargeoppsett[]
  onFargejustering?: (justering: Fargejustering | undefined, oppsett: Fargeoppsett[]) => void
  /** Klubbens fargeoppsett, se `lib/klubbfarger.ts`. */
  klubbfarger?: Klubbfargekobling
  /** Klubbens logoer og sponsorene fra arrangørsystemet i logobanken. */
  logokobling?: Logokobling
  /** De gamle utskriftsoppsettene (`StoredEvent.utskriftsprofiler`), som gjøres om til utgaver. */
  utskriftsprofiler?: Utskriftsprofiler
  /** Utgavene og utskriftsinnstillingene (`StoredEvent.utskriftsutgaver`). */
  utskriftsutgaver?: Utskriftsutgaver
  onUtskriftsutgaver?: (utgaver: Utskriftsutgaver) => void
  /** Løperne i hver gaflet løype og gaflingen de har (`StoredEvent.løperlister`). */
  løperlister?: Løperlister
  onLøpere?: (løypeId: string, løpere: Listeløper[]) => void
  /**
   * Om treningskart er slått på for arrangementet (`lib/treningskart.ts`).
   * Uten `onTreningskart` står korridor og valgene i utskriften alltid framme.
   */
  treningskart?: boolean
  onTreningskart?: (på: boolean) => void
  /** Arrangementet, så Utskrift husker på enheten hvilke varianter som var krysset av. */
  arrangementId?: string | null
  /**
   * Spesialkart er valgt bort som modul (`lib/moduler.ts`): korridor,
   * skrapepensel og bolken «Treningskart» står ikke framme, bortsett fra det
   * som alt er i bruk.
   */
  skjulTreningskart?: boolean
  /** Setter kartpåtrykket (uten standardmålestokken) når utskriftsinnstillinger tas i bruk. */
  onPaatrykkoppsett?: (påtrykk: Profilpaatrykk) => void
  /** Om målestokken vises i kartet, se `MapViewProps.visMålestokk`. */
  visMålestokk?: boolean
  onVekslMålestokk?: () => void
  /** Hvor kartbildet ligger i kartrommet, når kartet er et bilde. */
  raster?: Rasterplassering
  /** Georefereringen, til world-fila når utskriften lagres som bilde. */
  georef?: Georef | null
  /** Kartet slik veivalgene og stigningen regnes av det (`useVeivalg`). */
  veivalgskart?: Veivalgskart
  /**
   * Utsnittet kartet er beskåret til, eller `null` for hele kartet. Det hører
   * til arrangementet, ikke til utkastet: det gjelder i hovedkartet også, og
   * står der selv om utkastet forkastes.
   */
  kropp: Kropp | null
  /**
   * Utkastet er forkastet. Løypeleggeren åpnes da på nytt fra versjonen som
   * gjelder.
   */
  onForkastet: () => void
  /** Løypa som er valgt når den åpnes (ellers «Alle poster»), f.eks. etter en lagret versjon. */
  startløype?: string
  /** Meldes hver gang en annen løype velges, så den kan velges igjen ved neste åpning. */
  onLøype?: (id: string) => void
  /** Posten som er valgt i Løyper, så de andre i laget ser hvor brukeren holder på. */
  onValgtPost?: (id: string | null) => void
  /** Postene de andre holder på med. */
  andresPoster?: AndresPost[]
  /**
   * Den felles toppbaren i appen, over løypeleggerens egen verktøyrad. Veien
   * ut av arrangementet og til de andre områdene står der, så løypeleggeren
   * er et område som de andre og ikke en skjerm for seg.
   */
  hode?: ReactNode
  /** Områdene som bunnlinje på en telefon. */
  fot?: ReactNode
  /**
   * Kortet over fanen på en telefon (components/Omradekort.tsx). Der har
   * redigereren ingen verktøyrad: det som sto i den, står i kortet.
   */
  kort?: Kortkobling
  /**
   * Åpner kartoppsettet hver gang tallet øker (0 er «ikke bedt om»).
   * Oppsettet hører til utskriften og nås derfra, men det legges på utkastet,
   * og det er her utkastet er.
   */
  åpneOppsett?: number
  /**
   * Åpner rapportene hver gang tallet øker etter at løypeleggeren er montert.
   * Raden «Kvalitetskontroll og rapporter» i Løypemenyen bor i appen rundt,
   * men rapportene skal lese utkastet, og det er her utkastet er.
   */
  åpneRapport?: number
  /** Postene med taggen «Meldepost», til kvalitetskontrollen. */
  meldeposter?: ReadonlySet<string>
  /**
   * En dialog fra appen rundt ligger over løypeleggeren — versjonene, delingen
   * eller navn og dato — eller løypeleggeren står skjult bak et annet
   * område. Da skal ikke hurtigtastene her gjøre noe med kartet.
   */
  opptatt?: boolean
  /**
   * Det arrangementet har satt i «Kartpåtrykk», når det avviker fra løypefila.
   * Det går foran utkastets egne verdier, som i resten av appen — ellers ville
   * løypeleggeren og hovedkartet tegnet påtrykket i hver sin størrelse.
   */
  overstyrt?: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
  }
  /** Åpner dialogen «Kartpåtrykk», på løypa som er åpen: der venstre rute i Utskrift ikke finnes. */
  onPaatrykk?: (løypeId?: string | null) => void
  /**
   * Valgene i Kartpåtrykk. Med dem står påtrykket i «Trykk og symboler» i
   * venstre rute i Utskrift, ved siden av trykket og symbolene, når
   * forhåndsvisningen er åpen.
   */
  kartpåtrykk?: KartpaatrykkKilde
  /** Åpner «Kartopplysninger», som har hjemmet sitt i Kart og trykkes på arket. */
  onKartopplysninger?: () => void
  /**
   * Løypeversjonene, som «Versjoner» i verktøyraden i Løyper: merket er
   * versjonen som gjelder («v7»), og varselet sier at rettelser i felt ikke
   * er tatt med i en versjon.
   */
  versjoner?: { merke: string; varsel: boolean; onÅpne: () => void }
  /**
   * Sporene som er slått på, i kartets millimeter: loggsporene fra
   * utsettingen og sporene fra løpet. Vises bare i Løyper, under løypa.
   */
  spor?: Kartspor[]
  /** Åpner valget av spor («Spor» i verktøyraden i Løyper). */
  onVelgSpor?: () => void
  /**
   * En engangsløype på eget kart med stemplinger (lib/stemplingsmerker.ts):
   * hvor løperen var ved hver stempling, og klokkeavviket som flytter dem.
   */
  stemplingsmerker?: readonly Kartstempling[]
  klokkeavvik?: { verdi: number; forslag: number; onEndre: (sek: number) => void }
  /** Forslag til postene ut fra sporet og stemplingene (lib/postforslag.ts), i kartets millimeter. */
  postforslag?: { forslag: readonly Kartforslag[]; rekkefølge: readonly number[]; utenfor: number }
  /**
   * Kartarkivet ba om at løypa legges av seg selv (`Engangsbestilling.auto`):
   * postene legges på merkene med en gang forslagene er klare, én gang, og
   * dette får kvitteringen, så appen kan sende løypa.
   */
  onAutoLagt?: (kvittering: string) => void
}


const SLAG = {
  post: 'normal',
  start: 'start',
  mål: 'finish',
  kartutdeling: 'map-issue',
  kartbytte: 'map-exchange',
  kryssing: 'crossing-point',
  klype: 'normal',
} as const

/** Om posten står i løypa selv, på hovedveien eller i en grein (ikke som ekstrapost). */
const INGEN_NUMRE: Map<string, number[]> = new Map()
const INGEN_STREKK: Map<string, Leg> = new Map()
/** Om forhåndsvisningen ved siden av kartet i Layout er lagt sammen (bred skjerm). */
const SAMMENNØKKEL = 'loypelegging.layout.forhandsvisning.sammen'
/** Hvor mye av bredden kartet får ved siden av forhåndsvisningen. */
const ANDELNØKKEL = 'loypelegging.layout.kartandel'
const MINSTE_ANDEL = 0.2
const STØRSTE_ANDEL = 0.8
/** Forhåndsvisningen får det meste til vanlig: det er arket man kommer til Utskrift for. */
const VANLIG_ANDEL = 0.4

/** Bredde på sidespalta i piksler på bred skjerm. Huskes på enheten. */
const PANELBREDDE_NØKKEL = 'loypelegging.panelbredde'
const MIN_PANELBREDDE = 240
const MAKS_PANELBREDDE = 620
/** Om sidespalta er lagt sammen på bred skjerm. Huskes på enheten. */
const SIDESPALTE_SAMMEN_NØKKEL = 'loypelegging.sidespalte.sammen'

/** Hindrer at klikk på verktøy- og statusknapper stjeler tastaturfokus fra kartet. */
const utenFokus = (e: React.MouseEvent) => e.preventDefault()

interface Kontekstmeny {
  x: number
  y: number
  kartPunkt: Punkt
  postId: string | null
  objektId: string | null
  symbolId: string | null
}

/** Pågående forlengelse av en eksisterende korridor, linje eller grense. */
interface Fortsetter {
  slag: 'objekt' | 'symbol'
  id: string
  ende: 'start' | 'slutt'
}

const INGEN_OBJEKTER: Kartobjekt[] = []
/** Hvor mange kartmillimeter én skjermpiksel er nå. */
function pikselMm(kart: MapLibreMap, crs: MapCrs): number {
  const [a, b] = [0, 10].map((x) => kart.project(mmToSynth(x, 0, crs)))
  return 10 / Math.max(1e-6, Math.hypot(b!.x - a!.x, b!.y - a!.y))
}

const UTEN_VEIVALGSKART: Veivalgskart = {
  merke: '',
  hvorforIkke: 'Kartet er ikke klart til å finne lovlige veier.',
  projeksjon: null,
}

export const Loypelegger = memo(function Loypelegger({
  modus = 'løyper',
  onGåTilLayout,
  utskriftsvalg,
  onUtskriftsvalg,
  arrangementId = null,
  fargejustering,
  fargeoppsett,
  onFargejustering,
  klubbfarger,
  logokobling,
  utskriftsprofiler,
  utskriftsutgaver,
  onUtskriftsutgaver,
  løperlister,
  onLøpere,
  treningskart = false,
  onTreningskart,
  skjulTreningskart = false,
  onPaatrykkoppsett,
  visMålestokk = true,
  onVekslMålestokk,
  tittel,
  mapData,
  mørkekart,
  basis,
  start,
  paatrykk,
  kartinfo,
  løpsdato,
  register,
  plan,
  nesteVersjon,
  feltrettelser,
  ocad = false,
  onUtkast,
  onLagre,
  hentKart,
  raster,
  georef,
  veivalgskart = UTEN_VEIVALGSKART,
  kropp,
  onForkastet,
  startløype,
  onLøype,
  onValgtPost,
  andresPoster,
  hode,
  fot,
  kort,
  åpneOppsett = 0,
  åpneRapport = 0,
  meldeposter,
  opptatt = false,
  overstyrt,
  onPaatrykk,
  kartpåtrykk,
  onKartopplysninger,
  versjoner,
  spor,
  onVelgSpor,
  stemplingsmerker,
  klokkeavvik,
  postforslag,
  onAutoLagt,
}: LoypeleggerProps) {
  const bredSkjerm = useBredSkjerm()
  /** Romslig nok til å vise de sjeldne knappene rett i verktøyraden uten at den bryter til to linjer. */
  const romsligIUtskrift = useMediaQuery('(min-width: 1440px)')
  const romsligILøyper = useMediaQuery('(min-width: 1200px)')
  /** Mus: posten dras i ringen og nummeret i tallet, se `DragHandle.ringFor`. */
  const harMus = useMediaQuery('(hover: hover) and (pointer: fine)')
  const erLayoutModus = modus === 'layout'
  // Utskrift har også valgene for venstre rute i raden, og trenger mer bredde.
  const romsligVerktøyrad = erLayoutModus ? romsligIUtskrift : romsligILøyper
  const alleTillatte = erLayoutModus ? LAYOUT_VERKTØY_ID : LØYPE_VERKTØY_ID
  const heleVerktøylinja = erLayoutModus
    ? bredSkjerm
      ? LAYOUT_VERKTØYLINJE_BRED
      : LAYOUT_VERKTØYLINJE_SMAL
    : bredSkjerm
      ? LØYPE_VERKTØYLINJE_BRED
      : LØYPE_VERKTØYLINJE_SMAL
  /**
   * Alle utgavene av utkastet, og hvilken som gjelder — det er angreknappen.
   * Et grep som gjøres etter et angret, kaster det som lå foran.
   */
  const [historie, setHistorie] = useState<{ steg: Løypeutkast[]; i: number }>({
    steg: [start],
    i: 0,
  })
  const utkastRå = historie.steg[historie.i]!
  // Navnet på arrangementet er tittelen, også i et utkast fra før navnet ble
  // byttet: postbeskrivelsen og $(EventTitle) viser det, og det skrives inn
  // i løypefila når en versjon lagres.
  const utkast = useMemo(() => {
    const event = medArrangementsnavn(utkastRå.event, tittel)
    return event === utkastRå.event ? utkastRå : { ...utkastRå, event }
  }, [utkastRå, tittel])
  const event = utkast.event
  /**
   * Korridor hører til treningskart, og står ikke i paletten (og har ingen
   * hurtigtast) før de er slått på eller det alt er tegnet en korridor.
   */
  const utenKorridor =
    (skjulTreningskart || (Boolean(onTreningskart) && !treningskart)) && !harKorridor(event)

  const [løypeId, setLøypeId] = useState(() =>
    startløype && start.event.courses.some((l) => l.id === startløype) ? startløype : 'alle',
  )
  /** Klype-O står i paletten bare når løypa er satt opp med det (lib/loypetype.ts). */
  const utenKlyper = useMemo(() => {
    const åpen = event.courses.find((l) => l.id === løypeId)
    return !(åpen ? [åpen] : event.courses).some((l) => løypevalgFor(l).klyper)
  }, [event.courses, løypeId])
  const tillatteVerktøy = useMemo(
    () =>
      new Set(
        [...alleTillatte].filter(
          (v) => !(utenKorridor && TRENINGSVERKTØY.has(v)) && !(utenKlyper && v === 'klype'),
        ),
      ),
    [utenKorridor, utenKlyper, alleTillatte],
  )
  const aktivVerktøylinje = useMemo(
    () =>
      heleVerktøylinja.flatMap((v): typeof heleVerktøylinja => {
        if (typeof v === 'string') return v === 'skille' || tillatteVerktøy.has(v as Verktøy) ? [v] : []
        return [{ ...v, verktøy: v.verktøy.filter((id) => tillatteVerktøy.has(id)) }]
      }),
    [heleVerktøylinja, tillatteVerktøy],
  )
  const onLøypeRef = useRef(onLøype)
  onLøypeRef.current = onLøype
  useEffect(() => onLøypeRef.current?.(løypeId), [løypeId])
  /** Valgt variant av en gaflet løype (f.eks. «AB»), eller `null` for alle varianter. */
  const [aktivVariant, setAktivVariant] = useState<string | null>(null)
  /** Valgt del av en flerdelt løype (0 = Del 1), eller `null` for hele løypa. */
  const [aktivDel, setAktivDel] = useState<number | null>(null)
  /** Kartutdeling: før start (`map-issue`) eller midt på et strekk (`map-issue-middle`). */
  const [kartutdelingForm, setKartutdelingForm] = useState<'før-start' | 'på-strekk'>('før-start')
  /** Strekket verktøyet «Veivalg» arbeider på, og om det er veivalgene eller den lovlige veien som endres. */
  const [veistrekk, setVeistrekk] = useState<{ fraId: string; tilId: string } | null>(null)
  const [veislagRå, setVeislag] = useState<'valg' | 'lovlig'>('valg')
  /** Veivalget på strekket som er valgt. */
  const [veiplass, setVeiplass] = useState<number | null>(null)
  /** «Veivalg» er framme i panelet for løypa, så veiene vises i kartet uansett verktøy. */
  const [veivalgspanel, setVeivalgspanel] = useState(false)
  const valggrunnlag = useRef<{ nøkkel: string; valg: Veialternativ[] } | null>(null)
  /** Appen finner veien gjennom et punkt som er satt. */
  const [finnerVei, setFinnerVei] = useState(false)
  const [veimelding, setVeimelding] = useState<string | null>(null)
  useEffect(() => {
    if (!veimelding) return
    const t = window.setTimeout(() => setVeimelding(null), 5000)
    return () => window.clearTimeout(t)
  }, [veimelding])
  const veidragRef = useRef<(u: Løypeutkast, id: string, p: Punkt) => Løypeutkast>((u) => u)
  const [visVeivalg, setVisVeivalg] = useVisVeivalg()
  const [visLovlig, setVisLovlig] = useVisLovlig()
  /** Strekket som skal stå valgt når verktøyet «Veivalg» åpnes fra lista over strekkene. */
  const ventendeVeistrekk = useRef<{ fraId: string; tilId: string } | null>(null)
  /** Stykket i den lovlige veien det dras i. */
  const veigrep = useRef<number | null>(null)
  /** Veivalget det dras i, og plassen det nye punktet får blant punktene det går innom. */
  const valggrep = useRef<{ plass: number; via: number } | null>(null)
  const [valgtId, setValgtId] = useState<string | null>(null)
  useEffect(() => onValgtPost?.(modus === 'løyper' ? valgtId : null), [onValgtPost, modus, valgtId])
  /**
   * Innsettingspunktet brukeren har pekt ut i en gaflet løype (en plass i
   * treet, eller en rad i det), og posten som var valgt da. Det gjelder så
   * lenge den samme posten er valgt; ellers følger punktet den valgte posten.
   */
  const [utpekt, setUtpekt] = useState<{ punkt: Innsettingspunkt; valgt: string | null } | null>(null)
  /** Teksten det neste tekstobjektet får, når en ferdig tekstblokk (variantkoden) skal settes ut. */
  const [nesteTekst, setNesteTekst] = useState<string | null>(null)
  const [verktøy, setVerktøy] = useState<Verktøy>(() => {
    if (modus !== 'løyper') return 'velg'
    // En tom løype som er valgt når den åpnes, begynner med starten, som en ny løype.
    // Med forslag fra sporet legges postene på merkene, og så flyttes de: «Velg og flytt».
    if (postforslag && postforslag.forslag.length > 0) return 'velg'
    const l = start.event.courses.find((c) => c.id === løypeId)
    if (l && l.controlIds.length === 0) return 'start'
    return start.event.controls.length === 0 ? 'post' : 'velg'
  })
  /** Fanen på telefon. `'utskrift'` er forhåndsvisningen i området Utskrift. */
  const [visning, setVisning] = useState<'kart' | 'liste' | 'utskrift'>('kart')
  /** Banen strekkene tegnes med, til draget som regnes før den er klar i tegningen, se `vistBane`. */
  const vistBaneRef = useRef<(ev: EventData, fraId: string, tilId: string) => Punkt[]>(strekkbane)
  const [drag, setDrag] = useState<{
    id: string
    x: number
    y: number
    shift: boolean
    /** Hjelpelinjene som viser hva layouten som dras, er rettet inn etter. */
    linjer?: Hjelpelinje[]
  } | null>(null)
  /** Om Shift holdes nede — knottene får ikke tastene med seg selv. */
  const shift = useShiftKeyRef()
  /**
   * Snapper punktet et layoutobjekt dras til, så kantene og midten legger
   * seg på de andres og arkets. Settes lenger ned, der arket er kjent.
   */
  const snappRef = useRef<(id: string, p: Punkt) => { p: Punkt; linjer?: Hjelpelinje[] }>((_, p) => ({ p }))
  const [lagrer, setLagrer] = useState(false)
  const [skriverUt, setSkriverUtDialog] = useState(false)
  /**
   * Forhåndsvisningen står alltid ved siden av kartet i Layout, på bred
   * skjerm: tegn og juster til venstre, se arket slik det skrives ut i
   * midten, og valgene for layouten og utskriften sammen i sidespalta. Den
   * kan legges sammen til en smal stripe, og tegnes da ikke. På telefon er
   * den en egen fane.
   */
  const [forhåndSammen, setForhåndSammen] = useState(() => lesStreng(SAMMENNØKKEL) === '1')
  const visForhånd = bredSkjerm && erLayoutModus && event.controls.length > 0
  const åpenForhånd = visForhånd && !forhåndSammen
  const leggForhåndSammen = (sammen: boolean) => {
    setForhåndSammen(sammen)
    skrivStreng(SAMMENNØKKEL, sammen ? '1' : null)
  }
  /** «Skriv ut» (⌘P): forhåndsvisningen fram, i Layout eller som fane på telefon. */
  const setSkriverUt = (på: boolean) => {
    if (på && erLayoutModus && !bredSkjerm) setVisning('utskrift')
    else if (på && erLayoutModus) leggForhåndSammen(false)
    else setSkriverUtDialog(på)
  }
  // Forhåndsvisningen hører til Layout; i Løyper er det kartet som gjelder.
  useEffect(() => {
    if (!erLayoutModus && visning === 'utskrift') setVisning('kart')
  }, [erLayoutModus, visning])
  /** Hvor mye av bredden (utenom sidespalta) kartet får når forhåndsvisningen står ved siden av. */
  const [kartandel, setKartandel] = useState(() => {
    const v = Number(lesStreng(ANDELNØKKEL))
    return Number.isFinite(v) && v >= MINSTE_ANDEL && v <= STØRSTE_ANDEL ? v : VANLIG_ANDEL
  })
  const [utskriftspanel, setUtskriftspanel] = useState<HTMLDivElement | null>(null)
  /** Øverst i sidespalta: løype, ark, målestokk og plassering, før det som står på arket. */
  const [utskriftstopp, setUtskriftstopp] = useState<HTMLDivElement | null>(null)
  const [pdfknappMål, setPdfknappMål] = useState<HTMLDivElement | null>(null)
  /**
   * Hva venstre rute viser i Utskrift mens forhåndsvisningen står åpen:
   * kartet med layouten, eller trykket, treningskart eller kartets farger med
   * god plass (valgene tegnes der av Utskriftsmodus). Kartet står i live under.
   */
  const [arbeidsvisning, setArbeidsvisning] = useState<Arbeidsvisning>('layout')
  const [arbeidslinjeMål, setArbeidslinjeMål] = useState<HTMLDivElement | null>(null)
  const [arbeidsMål, setArbeidsMål] = useState<HTMLDivElement | null>(null)
  /** Tilbake til kartet: også venstre rute i Utskrift, når den viser trykket. */
  const tilKartet = () => {
    setVisning('kart')
    setArbeidsvisning('layout')
  }
  // Et verktøy eller et objekt som velges (fra lista i spalta eller med en
  // hurtigtast), hører til kartet: da viser venstre rute layouten igjen.
  useEffect(() => {
    setArbeidsvisning('layout')
  }, [verktøy])
  const innholdRef = useRef<HTMLDivElement>(null)
  const sidespalteRef = useRef<HTMLElement>(null)
  const begynnDeling = (e: React.PointerEvent<HTMLDivElement>) => {
    const innhold = innholdRef.current
    if (!innhold || e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture?.(e.pointerId)
    const boks = innhold.getBoundingClientRect()
    const bredde = boks.width - (sidespalteRef.current?.offsetWidth ?? 0)
    if (bredde <= 0) return
    let andel = kartandel
    const flytt = (ev: PointerEvent) => {
      andel = Math.min(STØRSTE_ANDEL, Math.max(MINSTE_ANDEL, (ev.clientX - boks.left) / bredde))
      setKartandel(andel)
    }
    const slipp = () => {
      el.removeEventListener('pointermove', flytt)
      el.removeEventListener('pointerup', slipp)
      el.removeEventListener('pointercancel', slipp)
      skrivStreng(ANDELNØKKEL, String(Math.round(andel * 1000) / 1000))
    }
    el.addEventListener('pointermove', flytt)
    el.addEventListener('pointerup', slipp)
    el.addEventListener('pointercancel', slipp)
  }
  const skyvDeling = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const steg = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0
    if (!steg) return
    e.preventDefault()
    e.stopPropagation()
    const andel = Math.min(STØRSTE_ANDEL, Math.max(MINSTE_ANDEL, kartandel + steg))
    setKartandel(andel)
    skrivStreng(ANDELNØKKEL, String(Math.round(andel * 1000) / 1000))
  }
  /** Om sidespalta er lagt sammen på bred skjerm, så kartet (og forhåndsvisningen) får hele bredden. */
  const [sidespalteSammen, setSidespalteSammen] = useState(
    () => lesStreng(SIDESPALTE_SAMMEN_NØKKEL) === '1',
  )
  const leggSidespalteSammen = (sammen: boolean) => {
    setSidespalteSammen(sammen)
    skrivStreng(SIDESPALTE_SAMMEN_NØKKEL, sammen ? '1' : null)
  }
  /** Bredden på sidespalta på bred skjerm — kan dras og huskes på enheten. */
  const [panelBredde, setPanelBredde] = useState<number | null>(() => {
    const v = Number(lesStreng(PANELBREDDE_NØKKEL))
    return Number.isFinite(v) && v >= MIN_PANELBREDDE && v <= MAKS_PANELBREDDE ? v : null
  })
  const begynnPaneldrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startBredde = panelBredde ?? sidespalteRef.current?.offsetWidth ?? 384
    let ny = startBredde
    const flytt = (ev: PointerEvent) => {
      ny = Math.round(
        Math.max(MIN_PANELBREDDE, Math.min(MAKS_PANELBREDDE, startBredde + (startX - ev.clientX))),
      )
      setPanelBredde(ny)
    }
    const slutt = () => {
      window.removeEventListener('pointermove', flytt)
      window.removeEventListener('pointerup', slutt)
      window.removeEventListener('pointercancel', slutt)
      skrivStreng(PANELBREDDE_NØKKEL, String(ny))
    }
    window.addEventListener('pointermove', flytt)
    window.addEventListener('pointerup', slutt)
    window.addEventListener('pointercancel', slutt)
  }
  const skyvPanel = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const steg = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0
    if (!steg) return
    e.preventDefault()
    e.stopPropagation()
    const nå = panelBredde ?? sidespalteRef.current?.offsetWidth ?? 384
    const ny = Math.round(Math.max(MIN_PANELBREDDE, Math.min(MAKS_PANELBREDDE, nå + steg)))
    setPanelBredde(ny)
    skrivStreng(PANELBREDDE_NØKKEL, String(ny))
  }
  /** Høyreklikk-meny i kartet. */
  const [kontekstmeny, setKontekstmeny] = useState<Kontekstmeny | null>(null)
  /** Internt utklipp for kopier/lim inn (⌘C / ⌘V) av layoutobjekter og påtrykk. */
  const utklipp = useRef<{ objekter: Kartobjekt[]; symboler: Kartsymbol[] } | null>(null)
  /** Siste pekerposisjon i kartet, så ⌘V kan lime inn der pekeren står. */
  const sistPeker = useRef<Punkt | null>(null)
  /** Om dialogen for kartoppsett er åpen. */
  const [oppsettÅpen, setOppsettÅpen] = useState(åpneOppsett > 0)
  useEffect(() => {
    if (åpneOppsett > 0) setOppsettÅpen(true)
  }, [åpneOppsett])
  /** Om dialogen for utseende (norm, størrelser, målestokk) er åpen. */
  const [utseendeÅpen, setUtseendeÅpen] = useState(false)
  /**
   * Kartpåtrykk: i venstre rute når forhåndsvisningen står ved siden av
   * kartet, ellers i dialogen.
   */
  const [tilPåtrykket, setTilPåtrykket] = useState(0)
  const åpnePåtrykk =
    åpenForhånd && kartpåtrykk
      ? () => {
          setUtseendeÅpen(false)
          setArbeidsvisning('trykk')
          setTilPåtrykket((n) => n + 1)
        }
      : onPaatrykk
        ? () => onPaatrykk(løype?.id ?? null)
        : undefined
  // Påtrykket står i «Trykk og symboler»: ruta rulles til det når det ble bedt om.
  useEffect(() => {
    if (tilPåtrykket === 0 || !arbeidsMål) return
    arbeidsMål.querySelector('[data-omvisning="kartpaatrykk"]')?.scrollIntoView({ block: 'start' })
  }, [tilPåtrykket, arbeidsMål])
  /** Om dialogen for omnummerering av postkoder er åpen. */
  const [omnummererÅpen, setOmnummererÅpen] = useState(false)
  /** Valgt pakke/posttype fra utstyrsregisteret for forslag til nye postkoder. */
  const [valgtRegisterfilter, setRegisterFilter] = useState<Registerfilter>({})
  /**
   * Er enheter satt av til løpet i arrangørsystemet, er det dem nye koder hentes
   * fra, til løypeleggeren krysser av «Kun satt av til løpet» selv.
   */
  const registerFilter = useMemo(
    () => medStandardfilter(valgtRegisterfilter, register),
    [valgtRegisterfilter, register],
  )
  /** Om dialogen for utskrift av løse postbeskrivelser er åpen. */
  const [beskrivelserÅpen, setBeskrivelserÅpen] = useState(false)
  /** Om dialogen for stafettoppsett og gaflingsvarianter er åpen. */
  const [stafettÅpen, setStafettÅpen] = useState(false)
  /** Løypa løperlista er åpen for. */
  const [løperlisteFor, setLøperlisteFor] = useState<string | null>(null)
  const [tsjekkiskÅpen, setTsjekkiskÅpen] = useState(false)
  const [intervallerÅpen, setIntervallerÅpen] = useState(false)
  const [klasserÅpen, setKlasserÅpen] = useState(false)
  /** Om «Løypenivåer», guiden til nivåene N1–A, er åpen. */
  const [nivåerÅpen, setNivåerÅpen] = useState(false)
  /** Om dialogen for rapporter og løypeanalyse er åpen. */
  const [rapportÅpen, setRapportÅpen] = useState(false)
  // Bare en økning etter monteringen åpner: telleren står igjen i appen, og
  // ellers ville rapportene dukket opp hver gang løypeleggeren monteres på nytt.
  const sistRapport = useRef(åpneRapport)
  useEffect(() => {
    if (åpneRapport > sistRapport.current) setRapportÅpen(true)
    sistRapport.current = åpneRapport
  }, [åpneRapport])
  const [valgtObjektId, settEttObjekt] = useState<string | null>(null)
  /**
   * Objektene som er valgt sammen, når det er minst to. Da er `valgtObjektId`
   * tom; med ett valgt objekt brukes den som før.
   */
  const [flervalg, setFlervalg] = useState<string[]>([])
  useEffect(() => {
    if (valgtObjektId) setArbeidsvisning('layout')
  }, [valgtObjektId])
  /** «Velg flere»: hvert trykk på et objekt legger det til eller tar det ut av valget. */
  const [velgFlere, setVelgFlere] = useState(false)
  /** Neste trykk i kartet setter midten av arket løypa skrives ut på. */
  const [velgerKartsenter, setVelgerKartsenter] = useState(false)
  useEffect(() => setVelgerKartsenter(false), [verktøy, løypeId])
  /** Velger ett objekt (eller ingen), og slipper et flervalg. */
  const setValgtObjektId = useCallback((id: string | null) => {
    settEttObjekt(id)
    setFlervalg([])
    if (!id) setVelgFlere(false)
  }, [])
  /** Velger objektene: ett blir et vanlig valg, flere et flervalg. */
  const settValgteObjekter = (ider: string[]) => {
    if (ider.length >= 2) {
      settEttObjekt(null)
      setFlervalg(ider)
    } else setValgtObjektId(ider[0] ?? null)
  }
  /** Legger objektet til valget, eller tar det ut om det alt er med. */
  const veksleObjekt = (id: string) => {
    const før = flervalg.length > 0 ? flervalg : valgtObjektId ? [valgtObjektId] : []
    settValgteObjekter(før.includes(id) ? før.filter((x) => x !== id) : [...før, id])
    setValgtId(null)
  }
  /** Punktene i flata, linja, ramma eller målelinja som tegnes akkurat nå. */
  // «Masker kartet» legger håndtakene på punktene; de andre verktøyene bruker bare stedet.
  const [tegner, setTegner] = useState<Kurvepunkt[]>([])
  /** «Masker kartet»: om et trykk gir et mykt punkt eller et hjørne. */
  const [maskepunkt, setMaskepunkt] = useState<'myk' | 'hjørne'>('myk')
  /** Punktet som settes i masken mens musa er nede, med håndtaket som dras ut. */
  const [maskedrag, setMaskedrag] = useState<Kurvepunkt | null>(null)
  const maskedragRef = useRef<{ punkt: Kurvepunkt; slag: 'nytt' | 'lukk' | 'dobbelt' } | null>(null)
  /** Ankerpunktet som er valgt i masken som formes, og masken det hører til. */
  const [kurvevalg, setKurvevalg] = useState<{ id: string; i: number } | null>(null)
  /** Samleknappen som står åpen, og verktøyet som sist ble brukt fra hver av dem. */
  const [åpenGruppe, setÅpenGruppe] = useState<string | null>(null)
  const [sistIGruppe, setSistIGruppe] = useState<Record<string, Verktøy>>({})
  /** På en telefon: arket med alle verktøyene er framme. */
  const [verktøyarkÅpent, setVerktøyarkÅpent] = useState(false)
  const appRef = useRef<HTMLDivElement>(null)
  useKartUnderLinjene(appRef, !bredSkjerm)
  // Et trykk utenfor menyen lukker den.
  useEffect(() => {
    if (!åpenGruppe) return
    const lukk = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.verktøygruppe')) setÅpenGruppe(null)
    }
    document.addEventListener('pointerdown', lukk)
    return () => document.removeEventListener('pointerdown', lukk)
  }, [åpenGruppe])
  const [bilde, setBilde] = useState<Omit<Logo, 'id'> | null>(null)
  /** Logobanken er framme: det bildeverktøyet åpner, se LogobankDialog. */
  const [logobankÅpen, setLogobankÅpen] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const [linjestil, setLinjestil] = useState<Strekstil>({
    farge: 'purple',
    bredde: 0.35,
    slag: 'single',
  })
  const [rammestil, setRammestil] = useState<Strekstil>({
    farge: 'black',
    bredde: 0.35,
    slag: 'single',
    hjørne: 0,
  })
  const [ellipsestil, setEllipsestil] = useState<Strekstil>({
    farge: 'purple',
    bredde: 0.35,
    slag: 'single',
  })
  const [hvitt, setHvitt] = useState<Hvittvalg>({ form: 'rektangel', utenfor: false })
  const [kartform, setKartform] = useState<Kartformstate>({ form: 'hjerte', myk: true })
  const [kartformFeil, setKartformFeil] = useState<string | null>(null)
  const kartformFil = useRef<HTMLInputElement>(null)
  /** Hva et nytt område blir: forbudt, farlig eller stengt. */
  const [områdeart, setOmrådeart] = useState<Områdeart>('forbudt-område')
  /** Bredden på det skraverte beltet en ny sperring får, i millimeter på arket. */
  const [sperrebelteMm, setSperrebelteMm] = useState<number>(STANDARD_SPERREBELTE_MM)
  /** Hva verktøyet for merket løype setter på strekket som trykkes. */
  const [merkevalg, setMerkevalg] = useState<Merking>('hele')
  /**
   * Om saksa klipper ringen for løypa som er åpen, eller for alle løyper.
   * I Alle poster gjelder klippet alltid alle løyper.
   */
  const [ringklippGjelder, setRingklippGjelder] = useState<'løypa' | 'alle'>('løypa')
  /** Forbudt rute: enkelt kryss eller kryss langs en opptegnet linje. */
  const [forbudtForm, setForbudtForm] = useState<'punkt' | 'linje'>('punkt')
  /** Kartinnholdet et nytt område med eget kartinnhold får (symbolgruppene som skjules). */
  const [filterområdevalg, setFilterområdevalg] = useState<Filtergruppe[]>(STANDARD_OMRÅDEVALG)
  /** Ferdig måling (avstand eller overflate) som blir stående i kartet etter dobbeltklikk. */
  const [ferdigMåling, setFerdigMåling] = useState<{
    modus: 'linje' | 'flate'
    punkter: Punkt[]
  } | null>(null)
  /** Aktiv forlengelse av en eksisterende korridor, linje eller grense. */
  const [fortsetter, setFortsetter] = useState<Fortsetter | null>(null)
  /** Der pekeren står mens noe tegnes, så det neste punktet kan vises før det settes. */
  const [peker, setPeker] = useState<Punkt | null>(null)
  /** Saksa som dras over en ring eller et strekk, før klippet settes. */
  const [strøk, setStrøk] = useState<Strøk | null>(null)
  /**
   * Klippene kartet foreslår for ringene (per post) og strekkene, til de tas
   * i bruk eller forkastes. Tomt betyr at det er sett etter uten å finne noe.
   */
  const [klippforslag, setKlippforslagRå] = useState<Klippforslag | null>(null)
  /**
   * Forslagene brukeren har trykket på og vil ha med (`forslagsnøkkel`).
   * Ingen er valgt til å begynne med: kartet foreslår mer enn noen vil klippe.
   */
  const [klippValgt, setKlippValgt] = useState<ReadonlySet<string>>(INGEN_VALGT)
  const setKlippforslag = useCallback((f: Klippforslag | null) => {
    setKlippforslagRå(f)
    setKlippValgt(INGEN_VALGT)
  }, [])
  /** Om forslagene også skal ta stier, bekker og gjerder som krysser ringen. */
  const [klippLinjer, setKlippLinjer] = useState(false)
  /** Skrapepenselen: bredden i meter i terrenget, og om den skraper fram eller visker ut. */
  const [penselM, setPenselM] = useState(STANDARD_PENSEL_M)
  const [penselVisker, setPenselVisker] = useState(false)
  /** Der penselen har gått i draget som pågår, og om det visker (Alt holdt nede da det startet). */
  const [penselbane, setPenselbane] = useState<{ punkter: Punkt[]; visker: boolean } | null>(null)
  const penselbaneRef = useRef(penselbane)
  penselbaneRef.current = penselbane
  const alt = useAltKeyRef()
  const pekerRamme = useRef<number | null>(null)
  const [kartet, setKartet] = useState<MapLibreMap | null>(null)

  useEffect(() => {
    if (!kontekstmeny) return
    const lukk = () => setKontekstmeny(null)
    window.addEventListener('pointerdown', lukk)
    window.addEventListener('blur', lukk)
    kartet?.on('movestart', lukk)
    return () => {
      window.removeEventListener('pointerdown', lukk)
      window.removeEventListener('blur', lukk)
      kartet?.off('movestart', lukk)
    }
  }, [kontekstmeny, kartet])

  useEffect(() => {
    setKontekstmeny(null)
  }, [modus, løypeId, verktøy])
  const løypeRå = event.courses.find((l) => l.id === løypeId) ?? null
  const erGafletRå = Boolean(løypeRå && harGafling(løypeRå))
  const varianterRå = useMemo(
    () => (løypeRå && harGafling(løypeRå) ? alleVarianter(event, løypeRå) : []),
    [event, løypeRå],
  )
  const gyldigVariant =
    erGafletRå && aktivVariant && varianterRå.some((v) => v.kode === aktivVariant)
      ? aktivVariant
      : null
  const effektivLøypeRå = useMemo(
    () => (løypeRå && gyldigVariant ? variantLøype(event, løypeRå, gyldigVariant) : løypeRå),
    [event, løypeRå, gyldigVariant],
  )
  const delerRå = useMemo(() => {
    const deler = effektivLøypeRå ? løypedeler(event, effektivLøypeRå) : []
    // Med alle variantene framme er det ikke ett drag å vise for seg.
    return deler[0]?.drag && erGafletRå && !gyldigVariant ? [] : deler
  }, [event, effektivLøypeRå, erGafletRå, gyldigVariant])
  const gyldigDel =
    effektivLøypeRå &&
    aktivDel !== null &&
    aktivDel >= 0 &&
    aktivDel < delerRå.length &&
    delerRå.length > 1
      ? aktivDel
      : null
  /** Målestokken løypene skrives ut i når de ikke har sin egen. */
  const standardSkala =
    overstyrt?.utskriftsmålestokk ?? event.printScale ?? paatrykk.utskriftsmålestokk
  /** Påtrykket i standardmålestokken: det arket finnes ut fra. */
  const grunnPaatrykk = useMemo<Paatrykk>(() => {
    const kartmålestokk = event.mapScale || paatrykk.kartmålestokk
    const norm = overstyrt?.norm ?? filnorm(event.kartnorm, kartmålestokk) ?? paatrykk.norm
    const størrelser = overstyrt?.størrelser ?? event.symbolforhold ?? paatrykk.størrelser
    return {
      ...paatrykk,
      kartmålestokk,
      utskriftsmålestokk: standardSkala,
      modus: overstyrt?.modus ?? event.symbolstørrelse ?? paatrykk.modus,
      ...(norm ? { norm } : {}),
      ...(størrelser ? { størrelser } : {}),
    }
  }, [paatrykk, overstyrt, event, standardSkala])
  /** Kartpåtrykket slik utskriftsinnstillinger husker det: det som gjelder, uten standardmålestokken. */
  const påtrykkoppsett = useMemo<Profilpaatrykk>(
    () => ({
      felles: {
        modus: grunnPaatrykk.modus,
        ...(grunnPaatrykk.norm ? { norm: grunnPaatrykk.norm } : {}),
        ...(grunnPaatrykk.størrelser ? { størrelser: grunnPaatrykk.størrelser } : {}),
        ...(grunnPaatrykk.strekluft !== undefined ? { strekluft: grunnPaatrykk.strekluft } : {}),
        ...(grunnPaatrykk.nummeromriss !== undefined ? { nummeromriss: grunnPaatrykk.nummeromriss } : {}),
      },
      ...(grunnPaatrykk.perLøype ? { perLøype: grunnPaatrykk.perLøype } : {}),
    }),
    [grunnPaatrykk],
  )
  /**
   * Arket løypa skrives ut på — det samme som tegnes stiplet — og hvor mange
   * kartmillimeter én millimeter på arket er. Kartoppsett plasseres på det,
   * og layouten følger det. Målestokken løypene ellers skrives ut i, er med
   * for layout som ikke er merket med sin egen.
   */
  const arkramme = useMemo<Arkramme | null>(() => {
    const nøkkel = løypeRå ? (gyldigDel !== null ? `${løypeRå.id}#${gyldigDel}` : løypeRå.id) : ''
    return gjeldendeArkramme(
      event,
      løypeRå?.id ?? null,
      grunnPaatrykk,
      utskriftsvalg?.[nøkkel],
      gyldigDel,
    )
  }, [event, løypeRå, grunnPaatrykk, utskriftsvalg, gyldigDel])
  /**
   * Arket layouten legges på: midten, målestokken og størrelsen. Det samme
   * arket som `arkramme`.
   */
  const arkplass = useMemo(() => {
    const nøkkel = løypeRå ? (gyldigDel !== null ? `${løypeRå.id}#${gyldigDel}` : løypeRå.id) : ''
    return gjeldendeArkplass(
      event,
      løypeRå?.id ?? null,
      grunnPaatrykk,
      utskriftsvalg?.[nøkkel],
      gyldigDel,
    )
  }, [event, løypeRå, grunnPaatrykk, utskriftsvalg, gyldigDel])
  /**
   * Påtrykket som gjelder akkurat nå i løypeleggeren: utkastets egne
   * utseendeinnstillinger, i målestokken arket skrives ut i. Arket kan ha
   * fått en annen målestokk i utskriften enn den løypefila sier, og da må
   * teksten, strekene og $(PrintScale) følge arket, ikke fila — ellers står
   * en tekst laget til 1:5 000 i 1:7 500-størrelse på arket.
   */
  const aktivtPaatrykk = useMemo<Paatrykk>(
    () =>
      forLøype(
        {
          ...grunnPaatrykk,
          utskriftsmålestokk: arkplass?.målestokk ?? løypeRå?.utskrift?.målestokk ?? standardSkala,
        },
        løypeRå?.id,
      ),
    [grunnPaatrykk, arkplass, løypeRå, standardSkala],
  )
  /** Det nye layoutobjekter merkes med: arket de legges ut på. */
  const arkmerke = useMemo<Pick<Kartobjekt, 'målestokk' | 'ark' | 'arkmidt'>>(
    () =>
      arkplass
        ? {
            målestokk: arkplass.målestokk,
            ...(arkplass.papir ? { ark: { ...arkplass.papir } } : {}),
            arkmidt: { ...arkplass.midt },
          }
        : {},
    [arkplass],
  )
  /**
   * Utkastet med layouten lagt på arket: det som er lagt ut på et annet ark
   * — i en annen målestokk eller størrelse — er flyttet dit det kommer på
   * papiret. Grep på layouten gjøres på dette, og det som endres, merkes med
   * arket.
   */
  const visUtkast = useMemo(() => {
    if (!arkplass) return utkast
    const lagt = layoutPåArket(utkast.event, løypeRå?.id ?? null, gyldigDel, arkplass, standardSkala)
    return lagt === utkast.event ? utkast : { ...utkast, event: lagt }
  }, [utkast, arkplass, løypeRå, gyldigDel, standardSkala])
  useEffect(() => {
    if (!kartet) return
    let raf = 0
    const les = () => setZoomNå(kartet.getZoom())
    const oppdater = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        les()
      })
    }
    les()
    kartet.on('zoom', oppdater)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      kartet.off('zoom', oppdater)
    }
  }, [kartet])
  const [hjelp, setHjelp] = useState(false)

  /**
   * 1:1 — kartet i samme størrelse som på arket løypa skrives ut på. Mange
   * legger løypene tettere enn de ville gjort med arket i hånda, fordi de
   * zoomer inn til detaljer som knapt synes på papiret. Zoomen låses mens
   * visningen står på; man skrur den av med knappen eller ved å zoome.
   */
  const skjermmål = useSkjermmål()
  const [enTilEn, setEnTilEn] = useState(false)
  const [kalibrerer, setKalibrerer] = useState(false)
  const kanEnTilEn = harMålestokk(mapData.crs)
  const enTilEnZoom = useCallback((): number | null => {
    if (!kartet) return null
    const { clientWidth: b, clientHeight: h } = kartet.getContainer()
    const a = kartet.unproject([b / 2 - 50, h / 2])
    const c = kartet.unproject([b / 2 + 50, h / 2])
    const meter = avstandSynth([a.lng, a.lat], [c.lng, c.lat], mapData.crs)
    const z = zoomForEnTilEn({
      zoom: kartet.getZoom(),
      meterPerPiksel: meter / 100,
      mmPerPiksel: skjermmål.mmPerPiksel,
      målestokk: aktivtPaatrykk.utskriftsmålestokk,
    })
    return z === null ? null : Math.min(kartet.getMaxZoom(), Math.max(kartet.getMinZoom(), z))
  }, [kartet, mapData.crs, skjermmål.mmPerPiksel, aktivtPaatrykk.utskriftsmålestokk])
  useEffect(() => {
    if (!kartet || !enTilEn) return
    const mål = enTilEnZoom()
    if (mål === null) {
      setEnTilEn(false)
      return
    }
    kartet.easeTo({ zoom: mål, duration: 250 })
    const låste = [kartet.scrollZoom, kartet.boxZoom, kartet.doubleClickZoom, kartet.touchZoomRotate]
    const var_ = låste.map((h) => h.isEnabled())
    låste.forEach((h) => h.disable())
    // Zoomer noe annet kartet (et hopp til hele kartet, en annen løype), står
    // det ikke lenger i 1:1, og da skal ikke knappen si det.
    const sjekk = () => {
      if (Math.abs(kartet.getZoom() - mål) > 0.02) setEnTilEn(false)
    }
    kartet.on('zoomend', sjekk)
    return () => {
      kartet.off('zoomend', sjekk)
      låste.forEach((h, i) => {
        if (var_[i]) h.enable()
      })
    }
  }, [kartet, enTilEn, enTilEnZoom])
  const veksleEnTilEn = () => {
    if (!enTilEn && skjermmål.kilde === 'css') setKalibrerer(true)
    setEnTilEn((v) => !v)
  }

  const velgVerktøy = (v: Verktøy) => {
    if (!tillatteVerktøy.has(v)) return
    if (v === 'veivalg') {
      if (ventendeVeistrekk.current === null) setVeislag('valg')
      setVeivalgspanel(true)
    }
    setVerktøy(v)
    setTegner([])
    setPeker(null)
    setFerdigMåling(null)
    setFortsetter(null)
    setÅpenGruppe(null)
    const gruppe = aktivVerktøylinje.find((g) => typeof g !== 'string' && g.verktøy.includes(v))
    if (gruppe && typeof gruppe !== 'string') setSistIGruppe((s) => ({ ...s, [gruppe.id]: v }))
    setFeil(null)
    if (v !== 'velg') {
      setValgtObjektId(null)
      // Verktøy som setter et punkt inn i løypa, setter det inn etter posten som
      // er valgt. Da må valget få stå.
      if (v !== 'post' && v !== 'kartbytte' && v !== 'kryssing' && v !== 'klype') setValgtId(null)
    }
  }

  // Verktøyet legges bort når løypa som åpnes, ikke har det.
  useEffect(() => {
    if (!tillatteVerktøy.has(verktøy)) setVerktøy('velg')
  }, [tillatteVerktøy, verktøy])

  // Verktøyet «Veivalg» åpner på strekket det ble bedt om, ellers på det siste,
  // eller det første i løypa.
  const førsteVeistrekk = useRef<() => readonly [string, string] | null>(() => null)
  const visFørsteStrekk = useRef<(par: readonly [string, string]) => void>(() => undefined)
  useEffect(() => {
    const ventet = ventendeVeistrekk.current
    ventendeVeistrekk.current = null
    setVeiplass(null)
    if (ventet) setVeistrekk(ventet)
    else if (verktøy === 'veivalg') {
      const første = førsteVeistrekk.current()
      setVeistrekk((s) => s ?? (første && { fraId: første[0], tilId: første[1] }))
      if (første) visFørsteStrekk.current(første)
    }
  }, [verktøy, løypeId])
  useEffect(() => () => setVeistrekk(null), [løypeId])

  // Forslagene til klipp hører til løypa og saksa de ble laget med.
  useEffect(() => setKlippforslag(null), [verktøy, løypeId, setKlippforslag])

  // Bytte mellom Løyper og Layout nullstiller pågående tegning, valg og
  // verktøy, men beholder kartutsnittet, valgt løype og angre-historikken.
  const forrigeModus = useRef(modus)
  useEffect(() => {
    if (forrigeModus.current === modus) return
    forrigeModus.current = modus
    setVerktøy('velg')
    setTegner([])
    setPeker(null)
    setFerdigMåling(null)
    setFortsetter(null)
    setÅpenGruppe(null)
    setVelgerKartsenter(false)
    setStrøk(null)
    setDrag(null)
    setArkdrag(null)
    setValgtId(null)
    setValgtObjektId(null)
    setFeil(null)
  }, [modus, setValgtObjektId])

  /** Utkastet som gjelder nå, også mellom et grep og neste opptegning. */
  const sisteUtkast = useRef<Løypeutkast | null>(null)
  sisteUtkast.current = historie.steg[historie.i]!
  const gjør = useCallback(
    (neste: Løypeutkast) => {
      const forrige = sisteUtkast.current
      if (!forrige || neste === forrige) return
      // Går et nytt strekk gjennom en annen post, legges det i en bue rundt
      // den. Buen er et eget steg, så et angre tar den bort og lar grepet stå.
      const medBue = buerForNyeGjennomganger(forrige, neste, {
        radius: (c) => strekkuttKartMm(c.kind, aktivtPaatrykk),
        kryssluft: kryssluftKartMm(aktivtPaatrykk),
      })
      const nye = medBue === neste ? [neste] : [neste, medBue]
      sisteUtkast.current = medBue
      setHistorie((h) => {
        // Hundre steg er mer enn noen angrer, og holder minnet i ro.
        const steg = [...h.steg.slice(Math.max(0, h.i - 100), h.i + 1), ...nye]
        return { steg, i: steg.length - 1 }
      })
      onUtkast(medBue)
    },
    [onUtkast, aktivtPaatrykk],
  )
  /** Som `gjør`, men i steget som alt står: det som regnes i bakgrunnen, er ikke et eget steg å angre. */
  const byttUt = useCallback(
    (endring: (u: Løypeutkast) => Løypeutkast) => {
      const forrige = sisteUtkast.current
      const neste = forrige && endring(forrige)
      if (!neste || neste === forrige) return
      sisteUtkast.current = neste
      setHistorie((h) => ({ steg: h.steg.map((u, i) => (i === h.i ? neste : u)), i: h.i }))
      onUtkast(neste)
    },
    [onUtkast],
  )
  const gjørMed = useCallback(
    (endring: (u: Løypeutkast) => Løypeutkast) => {
      if (sisteUtkast.current) gjør(endring(sisteUtkast.current))
    },
    [gjør],
  )
  const gå = (steg: -1 | 1) => {
    const i = historie.i + steg
    const mål = historie.steg[i]
    if (!mål) return
    setHistorie({ ...historie, i })
    onUtkast(mål)
    // Posten som var valgt, finnes kanskje ikke i den utgaven.
    if (valgtId && !mål.event.controls.some((c) => c.id === valgtId)) setValgtId(null)
    const finnes = new Set(
      [...(mål.event.objekter ?? []), ...(mål.event.symboler ?? [])].map((o) => o.id),
    )
    if (valgtObjektId && !finnes.has(valgtObjektId)) setValgtObjektId(null)
    if (flervalg.some((id) => !finnes.has(id))) {
      settValgteObjekter(flervalg.filter((id) => finnes.has(id)))
    }
    if (løypeId !== 'alle' && !mål.event.courses.some((l) => l.id === løypeId)) {
      setLøypeId('alle')
    }
  }

  const beskrivelsesKolonner = useCallback(
    (spalter: number) =>
      beskrivelsesark(event, løypeRå, spalter, { del: gyldigDel, variant: gyldigVariant }).kolonner,
    [event, løypeRå, gyldigDel, gyldigVariant],
  )
  const endret = useMemo(() => erEndret(basis, event), [basis, event])
  useUlagretPrikk(kort, endret)
  /** Korteste lovlige vei og stigningen, regnet av kartet i en egen arbeider. */
  const veimotor = useVeivalg({
    event,
    løype: løypeRå,
    kart: veivalgskart,
    hentKart,
    auto: endret,
    foreslå: verktøy === 'veivalg' && veislagRå === 'lovlig',
    byttUt,
    gjør: gjørMed,
  })
  /** Tilbake til versjonen som er i bruk, etter en bekreftelse. */
  const forkastUtkast = () => {
    if (!window.confirm('Forkaste alt du har endret i løypene siden siste versjon? Det kan ikke angres.')) return
    onUtkast(null)
    onForkastet()
  }
  /** Det kartet viser: utkastet, med draget som pågår lagt oppå. */
  const vist = useMemo(
    () =>
      drag?.id.startsWith('v|')
        ? veidragRef.current(visUtkast, drag.id, drag).event
        : drag
        ? medDrag(visUtkast, drag.id, drag, valgtId, valgtObjektId, drag.shift, beskrivelsesKolonner, flervalg, (ev, a, b) => vistBaneRef.current(ev, a, b))
            .event
        : visUtkast.event,
    [visUtkast, drag, valgtId, valgtObjektId, beskrivelsesKolonner, flervalg],
  )
  const løype = vist.courses.find((l) => l.id === løypeId) ?? null
  const perId = useMemo(
    () => new Map(vist.controls.map((c) => [c.id, c])),
    [vist],
  )
  const valgtObjekt = valgtObjektId
    ? ((vist.objekter ?? []).find((o) => o.id === valgtObjektId) ?? null)
    : null
  /** Påtrykket som er valgt. Det deler nummerrekke, og dermed valg, med layouten. */
  const valgtSymbol = valgtObjektId
    ? ((vist.symboler ?? []).find((s) => s.id === valgtObjektId) ?? null)
    : null
  /** Utskriftsmillimeter til kartets: Purple Pen måler layout på utskriften. */
  const tilKartMm = aktivtPaatrykk.utskriftsmålestokk / aktivtPaatrykk.kartmålestokk
  /** Ringens radius etter kartnormen — slik den står på papir. */
  const normradius = radiusKartMm('normal', aktivtPaatrykk)
  /**
   * Ringens radius slik den vises nå. Langt inne og langt ute i zoomen holdes
   * ringen innenfor en fast størrelse på skjermen, se `ringPiksler`; det som
   * skal ligge på selve ringen, må følge det.
   */
  const [zoomNå, setZoomNå] = useState<number | null>(null)
  /** Hvor mye et symbol av slaget forstørres på skjermen nå, se `ringVisningsskala`. */
  const visningsskala = useCallback(
    (kind: Control['kind']) => (zoomNå === null ? 1 : ringVisningsskala(kind, aktivtPaatrykk, zoomNå)),
    [zoomNå, aktivtPaatrykk],
  )
  const ringskala = visningsskala('normal')
  const ringradius = normradius * ringskala
  const valgt = valgtId ? (perId.get(valgtId) ?? null) : null
  /** Posten løypa fortsetter fra når en post i den er valgt, slik den heter i løypa. */
  const fortsetterFra = useMemo(() => {
    if (!løype || !valgt) return null
    const plass = løype.controlIds.lastIndexOf(valgt.id)
    if (plass < 0) return null
    if (valgt.kind === 'start') return 'starten'
    if (valgt.kind === 'finish') return null
    const nr = løype.controlIds
      .slice(0, plass + 1)
      .filter((id) => perId.get(id)?.kind === 'normal').length
    return `post ${nr}${valgt.code ? ` (${valgt.code})` : ''}`
  }, [løype, valgt, perId])
  const antallLøyper = useMemo(() => bruk(event), [event])

  // --- Det kartet tegner ---
  const erGaflet = Boolean(løype && harGafling(løype))
  const gafletAlle = Boolean(erGaflet && !gyldigVariant)
  /**
   * Der neste post går inn i en gaflet løype. Kartet (trykket og de stiplede
   * strekkene), meldingen og treet i postlista leser alle dette ene punktet,
   * så det som vises, er det som skjer: plassen som er pekt ut, ellers etter
   * posten som er valgt, ellers foran målet — felles for variantene.
   */
  const innsettingspunkt = useMemo<Innsettingspunkt | null>(() => {
    if (!løype || !erGaflet) return null
    if (utpekt && utpekt.valgt === valgtId && punktFinnes(løype, utpekt.punkt)) return utpekt.punkt
    const variant = gyldigVariant ? varianterRå.find((v) => v.kode === gyldigVariant) : null
    return (
      (valgtId ? punktEtterPost(vist, løype, valgtId, variant) : null) ?? standardpunkt(vist, løype)
    )
  }, [løype, erGaflet, utpekt, valgtId, gyldigVariant, varianterRå, vist])
  const innsettingsted = useMemo(
    () => (løype && innsettingspunkt ? innsettingssted(løype, innsettingspunkt) : null),
    [løype, innsettingspunkt],
  )
  /** Hvor neste post havner i den gaflede løypa, sagt med ord — i en grein eller felles. */
  const innsettingstekst = useMemo(() => {
    if (!innsettingsted || !innsettingspunkt) return null
    const navn = (id: string | undefined) => {
      const c = id ? perId.get(id) : undefined
      return c?.kind === 'start' ? 'starten' : c?.kind === 'finish' ? 'målet' : (c?.code ?? 'posten')
    }
    const g = innsettingsted.grein
    const hvor = g ? `i ${g.type === 'sløyfe' ? 'sløyfe' : 'grein'} ${g.bokstav}` : null
    if (innsettingspunkt.slag === 'etterGafling') {
      return `Neste post kommer etter gaflingen, foran ${navn(innsettingsted.til)}${hvor ? ` (${hvor})` : ' — felles for alle variantene'}`
    }
    return hvor
      ? `Neste post kommer ${hvor}, etter ${navn(innsettingsted.fra[0])}`
      : `Neste post kommer etter ${navn(innsettingsted.fra[0])}, felles for alle variantene`
  }, [innsettingsted, innsettingspunkt, perId])
  /**
   * Lista ruller til posten som velges (også i kartet) og til plassen som pekes
   * ut, men bare når de ellers ikke ville vært synlige. Ellers står den i ro.
   */
  const listeRef = useRef<HTMLDivElement>(null)
  const listevalg = valgtId
    ? `${valgtId}|${innsettingspunkt?.slag ?? ''}|${innsettingspunkt?.ledd ?? ''}`
    : utpekt?.valgt === null
      ? `|${utpekt.punkt.slag}|${utpekt.punkt.ledd}`
      : null
  // En annen løype begynner øverst, ikke så langt nede som den forrige sto.
  useLayoutEffect(() => {
    if (listeRef.current) listeRef.current.scrollTop = 0
  }, [løypeId])
  useLayoutEffect(() => {
    if (listevalg && !erLayoutModus && listeRef.current) rullTilValgt(listeRef.current)
  }, [listevalg, erLayoutModus, visning, løypeId])
  const effektivLøype = useMemo(
    () => (løype && gyldigVariant && erGaflet ? variantLøype(vist, løype, gyldigVariant) : løype),
    [vist, løype, gyldigVariant, erGaflet],
  )
  const alleVar = useMemo(
    () => (gafletAlle && løype ? alleVarianterVisning(vist, løype) : null),
    [gafletAlle, vist, løype],
  )
  const aktivDelVisning = useMemo(
    () => (effektivLøype && !gafletAlle ? delvisning(vist, effektivLøype, gyldigDel) : null),
    [vist, effektivLøype, gafletAlle, gyldigDel],
  )
  const iLøypa = useMemo<Control[]>(
    () =>
      alleVar
        ? alleVar.poster
        : aktivDelVisning
          ? aktivDelVisning.poster
          : vist.controls,
    [alleVar, aktivDelVisning, vist],
  )
  const sekvens = useMemo(
    () =>
      alleVar
        ? alleVar.sekvens
        : aktivDelVisning
          ? aktivDelVisning.sekvens
          : INGEN_NUMRE,
    [alleVar, aktivDelVisning],
  )
  /** Numrene i treet i postlista: som på kartet, men for hele løypa også når bare ett drag vises. */
  const trenumre = useMemo(
    () =>
      !erGaflet || gyldigDel === null || !effektivLøype
        ? sekvens
        : delvisning(vist, effektivLøype, null).sekvens,
    [erGaflet, gyldigDel, effektivLøype, sekvens, vist],
  )
  // I Utskrift står oversikten over alle gaflingene som på arket: postene i
  // en grein har ikke nummer (loypeTegner.ts).
  const greinposter = useMemo(
    () => (erLayoutModus && alleVar && løype ? greinfarger(løype).poster : null),
    [erLayoutModus, alleVar, løype],
  )
  const etiketter = useMemo(() => {
    if (!løype) return undefined
    const ut = new Map<string, string>()
    for (const c of iLøypa) {
      if (c.kind === 'normal') {
        ut.set(c.id, greinposter?.has(c.id) ? '' : postEtikettPåKart(c, løype, sekvens.get(c.id)))
      }
    }
    return ut
  }, [løype, iLøypa, sekvens, greinposter])
  const strekkPar = alleVar?.strekkPar
  /** Ekstrapostene i klype-O-løypa og strekkene til dem (lib/klypeo.ts). */
  const klyper = useMemo(
    () => klypevisning(løype, perId, strekkPar ?? parIRekken(iLøypa.map((c) => c.id))),
    [løype, perId, strekkPar, iLøypa],
  )
  /** Postene i løypa med ekstrapostene, for det som gjelder ringene i kartet. */
  const medEkstra = useMemo(() => (klyper ? [...iLøypa, ...klyper.poster] : iLøypa), [iLøypa, klyper])
  const kartbytteStartId = aktivDelVisning?.kartbytteStartId ?? null
  const ekstraMål = aktivDelVisning?.ekstraMål ?? null
  const lagredeStrekk = useMemo(
    () => (løype ? legOppslag(vist.legs ?? [], løype.id) : INGEN_STREKK),
    [vist, løype],
  )
  // I Utskrift står oversikten over alle gaflingene som på arket: strekk som
  // går gjennom andre poster eller oppå hverandre, er buet (gaflingsoversikt.ts).
  // I Løyper står de slik de er lagt, så de kan knekkes for hånd. Buene rundt
  // poster som ikke er på kartet, er borte som på arket (`strekkSomPåArket`).
  const utenSkjulteBuer = strekkSomPåArket(erLayoutModus, gyldigDel !== null, verktøy)
  const strekk = useMemo(() => {
    if (!løype) return lagredeStrekk
    const påArket = utenSkjulteBuer
      ? strekkPåKartet(
          vist,
          løype.id,
          new Set([...medEkstra, ...(ekstraMål ? [ekstraMål] : [])].map((c) => c.id)),
          [...(strekkPar ?? parIRekken(iLøypa.map((c) => c.id))), ...(klyper?.par ?? [])],
        )
      : lagredeStrekk
    if (!erLayoutModus || !alleVar) return påArket
    return oversiktsstrekk(alleVar.poster, alleVar.strekkPar, påArket, {
      fri: (c) => strekkuttKartMm(c.kind, aktivtPaatrykk) + kartMm(normmål(aktivtPaatrykk).strek, aktivtPaatrykk) / 2,
    })
  }, [erLayoutModus, utenSkjulteBuer, løype, vist, medEkstra, ekstraMål, strekkPar, iLøypa, klyper, alleVar, lagredeStrekk, aktivtPaatrykk])
  /**
   * Strekkene som vises: alle i en gaflet løype når alle variantene står
   * framme, ellers de i varianten som er valgt. `løype.controlIds` er bare den
   * første varianten, så alt som leter etter et strekk i kartet — saksa,
   * knekk, bue, merking og klippforslagene — går over disse.
   */
  const vistePar = useMemo<(readonly [string, string])[]>(() => {
    const ider = (effektivLøype ?? løype)?.controlIds ?? []
    const hoved = alleVar ? alleVar.strekkPar : parIRekken(ider)
    const alle = [...hoved, ...klypestrekk(klyperI(løype), hoved)].map((s) => [s.fromId, s.toId] as const)
    const sett = new Set<string>()
    return alle.filter(([fra, til]) => fra !== til && !sett.has(`${fra}|${til}`) && Boolean(sett.add(`${fra}|${til}`)))
  }, [alleVar, effektivLøype, løype])
  /**
   * Banen et strekk tegnes med: den lagrede, eller buen oversikten over
   * gaflingene har lagt det i. Klipp måles langs den som vises.
   */
  const vistBane = (ev: EventData, fraId: string, tilId: string): Punkt[] => {
    const lagret = strekkbane(ev, fraId, tilId)
    const nøkkel = legNøkkel(fraId, tilId)
    const tegnet = strekk.get(nøkkel)
    if (!tegnet || tegnet === lagredeStrekk.get(nøkkel) || lagret.length < 2) return lagret
    return [lagret[0]!, ...tegnet.bends, lagret[lagret.length - 1]!]
  }
  vistBaneRef.current = vistBane
  const finnStrekk = (p: Punkt) =>
    løype ? nærmesteStrekk(event, løype, p, { par: vistePar, bane: (fra, til) => vistBane(event, fra, til) }) : null
  // --- Veivalg (lib/veivalg.ts) ---
  const veier = useMemo(() => (løype ? veioppslag(vist, løype.id) : null), [vist, løype])
  /** Den lovlige veien kan bare tegnes for hånd når lengden måles langs den. */
  const veislag = løype?.lengdemåling === 'lovlig' ? veislagRå : 'valg'
  /** Veivalgene står i kartet, med lengdene, og appen foreslår dem. */
  const iVeivalg = !erLayoutModus && Boolean(løype) && !erPoengløype(løype) && (veivalgspanel || verktøy === 'veivalg')
  const valgtVei =
    verktøy === 'veivalg' && veistrekk && vistePar.some(([a, b]) => a === veistrekk.fraId && b === veistrekk.tilId)
      ? veistrekk
      : null
  /** Knekkpunktene i den lovlige veien, eller `null` når den ikke finnes ennå. */
  const lovligeKnekk = (fraId: string, tilId: string): Punkt[] | null => {
    // Et drag i veien står i utkastet som vises.
    const vei = (drag?.id.startsWith('v|') && veier?.lovlig(fraId, tilId)) || veimotor.lovlig(fraId, tilId)
    return vei && !vei.ingen ? vei.punkter : null
  }
  /** Setter den lovlige veien på strekket som er valgt. Den er da tegnet for hånd. */
  const medVei = (u: Løypeutkast, strekk: { fraId: string; tilId: string }, punkter: Punkt[] | null): Løypeutkast => {
    const { fraId, tilId } = strekk
    if (!løype) return u
    if (!punkter) return fjernLovligVei(u, løype.id, fraId, tilId)
    const s = veimotor.strekk.find((q) => q.fra.id === fraId && q.til.id === tilId)
    return s ? settLovligeVeier(u, løype.id, [{ fraId, tilId, vei: { punkter, egen: true }, grunnlag: s.grunnlag }]) : u
  }
  /**
   * Den lovlige veien før draget: et nytt punkt settes inn i den, ikke i den som
   * vises. Veien appen fant, runder hjørnene med mange små punkter; den som skal
   * dras i, har bare dem som betyr noe.
   */
  const veiFørDraget = useMemo(() => {
    const [fraId, tilId] = [valgtVei?.fraId, valgtVei?.tilId]
    if (!fraId || !tilId || veislag !== 'lovlig') return null
    const vei = veimotor.lovlig(fraId, tilId)
    const ender = [fraId, tilId].map((id) => event.controls.find((c) => c.id === id))
    if (!vei || vei.ingen || !ender[0] || !ender[1]) return null
    return vei.egen ? vei.punkter : grovere([ender[0], ...vei.punkter, ender[1]], 0.2).slice(1, -1)
  }, [event, veislag, veimotor, valgtVei?.fraId, valgtVei?.tilId])
  /** Kartmillimeter per skjermpiksel, mens en vei rettes: så langt fra hverandre må knottene stå. */
  const [veipiksel, setVeipiksel] = useState(0)
  const retterVei = iVeivalg
  useEffect(() => {
    if (!kartet || !retterVei) return
    const mål = () => setVeipiksel(pikselMm(kartet, mapData.crs))
    mål()
    kartet.on('zoomend', mål)
    return () => {
      kartet.off('zoomend', mål)
    }
  }, [kartet, retterVei, mapData])
  veidragRef.current = (u, id, p) => {
    const [, hva, nr] = id.split('|')
    if (!valgtVei || !veiFørDraget) return u
    const punkter = [...veiFørDraget]
    // «ny» er en knott mellom to punkter, og «grep» et drag i selve streken.
    if (hva === 'ny' || hva === 'grep') punkter.splice(Number(nr), 0, p)
    else punkter[Number(hva)] = p
    return medVei(u, valgtVei, punkter.map(({ x, y }) => ({ x, y })))
  }
  /** Strekkene løperne velger vei på selv, i den rekkefølgen de løpes. */
  const veistrekkene = useMemo(
    () =>
      iVeivalg || visVeivalg
        ? vistePar.filter(([a, b]) => {
            const til = perId.get(b)
            return til && perId.has(a) && !erHeltMerket(lagredeStrekk.get(legNøkkel(a, b)), til)
          })
        : [],
    [iVeivalg, visVeivalg, vistePar, perId, lagredeStrekk],
  )
  førsteVeistrekk.current = () => veistrekkene[0] ?? null
  /** Strekkene det ses på nå: det som er valgt, ellers dem ved posten som er valgt eller dras. */
  const veifokus = useMemo(() => {
    const dratt = drag?.id.startsWith('vp|') ? drag.id.slice(3) : drag?.id === 'post' ? valgtId : null
    const post = dratt ?? (verktøy !== 'veivalg' ? valgtId : null)
    const ut = new Set<string>()
    if (post) for (const [a, b] of veistrekkene) if (a === post || b === post) ut.add(legNøkkel(a, b))
    if (veistrekk && (ut.size === 0 || dratt)) ut.add(legNøkkel(veistrekk.fraId, veistrekk.tilId))
    return ut
  }, [drag?.id, valgtId, verktøy, veistrekkene, veistrekk])
  /** Veivalgene på strekket som er valgt, med det som dras i en av veiene. */
  const veidras = useMemo(() => {
    const [slag, plass, via] = (drag?.id ?? '').split('|')
    if ((slag !== 'va' && slag !== 'vg') || !drag || !valggrunnlag.current) return null
    const { nøkkel, valg } = valggrunnlag.current
    const p = { x: drag.x, y: drag.y }
    return {
      nøkkel,
      valg: valg.map((v, i): Veialternativ => {
        if (i !== Number(plass)) return v
        // Et forslag har et punkt appen valgte. Løypeleggerens eget går foran det.
        const punkter = slag === 'vg' && v.auto ? [] : [...v.via]
        punkter.splice(Number(via), slag === 'vg' ? 0 : 1, p)
        const { auto: _a, ...resten } = v
        return { ...resten, via: punkter, grunnlag: '' }
      }),
    }
  }, [drag])
  const veivalgene = useVeivalgene({
    event: vist,
    løype,
    par: veistrekkene,
    fokus: veifokus,
    kart: veivalgskart,
    hentArbeider: veimotor.hentArbeider,
    på: !erLayoutModus && Boolean(løype) && !erPoengløype(løype) && (iVeivalg || (visVeivalg && Boolean(event.veivalg?.length))),
    foreslår: iVeivalg,
    drar: drag !== null,
    dras: veidras,
    auto: endret,
    byttUt,
  })
  const valgtStrekk: VistStrekk | null =
    (valgtVei && veislag === 'valg' && veivalgene.strekk.find((s) => s.nøkkel === legNøkkel(valgtVei.fraId, valgtVei.tilId))) || null
  const plassIStrekket = valgtStrekk && veiplass !== null && veiplass < valgtStrekk.valg.length ? veiplass : null
  /** Veivalgene slik de lagres: med veiene som gjelder nå. */
  const tilLagring = (s: VistStrekk): Veialternativ[] =>
    s.valg.map(({ valg, bane, fersk, ulovlig }) =>
      // En ulovlig vei får ikke noe grunnlag, så kartet blir spurt igjen neste gang.
      valg.rett || !fersk ? valg : { ...valg, punkter: bane.slice(1, -1), grunnlag: ulovlig ? '' : s.grunnlag },
    )
  // Mens en vei dras, er det veivalgene fra før draget punktet flyttes i.
  if (!veidras) valggrunnlag.current = valgtStrekk && { nøkkel: valgtStrekk.nøkkel, valg: tilLagring(valgtStrekk) }
  /** Lagrer veivalgene på strekket. Forslagene blir da løypeleggerens. */
  const lagreValg = (s: Pick<VistStrekk, 'fra' | 'til'>, valg: Veialternativ[] | null) =>
    løype && gjørMed((u) => settValg(u, løype.id, s.fra.id, s.til.id, valg))
  /** Et nytt veivalg innom punktet på strekket som er valgt. */
  const nyttValg = async (p: Punkt) => {
    const s = valgtStrekk
    if (!s || !løype || finnerVei) return
    if (s.valg.length >= MAKS_VALG) {
      setVeimelding(`Et strekk kan ha ${MAKS_VALG} veivalg. Ta bort ett først.`)
      return
    }
    const via = [{ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }]
    let ny: Veialternativ = { via, punkter: via, grunnlag: '', rett: true }
    if (!veivalgskart.hvorforIkke) {
      setFinnerVei(true)
      try {
        const punkter = await veivalgene.finn(s.fra.id, s.til.id, via)
        if (punkter) ny = { via, punkter, grunnlag: s.grunnlag }
        else setVeimelding('Kartet viser ingen lovlig vei innom punktet, så veien er tegnet rett mellom punktene.')
      } catch (e) {
        setVeimelding(e instanceof Error ? e.message : String(e))
        return
      } finally {
        setFinnerVei(false)
      }
    }
    const bane = [s.fra, ...ny.punkter, s.til]
    const erLik = (annen: Punkt[]) => sammeVei(bane, annen, 2000 / event.mapScale)
    const lik = s.valg.findIndex((v) => erLik(v.bane))
    if (lik >= 0) {
      setVeiplass(lik)
      setVeimelding(`Den beste veien innom punktet er den samme som ${s.valg[lik]!.bokstav}.`)
      return
    }
    // Et forslag som var avvist, er det ikke lenger når løypeleggeren setter det selv.
    const avvist = s.avvist.filter((a) => !erLik([s.fra, ...a.punkter, s.til]))
    gjørMed((u) =>
      settAvvist(
        settValg(u, løype.id, s.fra.id, s.til.id, [...tilLagring(s), ny]),
        løype.id,
        s.fra.id,
        s.til.id,
        avvist,
      ),
    )
    setVeiplass(s.valg.length)
  }
  const endreValgt = (endring: (v: Veialternativ, i: number) => Veialternativ) =>
    valgtStrekk && lagreValg(valgtStrekk, tilLagring(valgtStrekk).map(endring))
  /**
   * Tar bort et veivalg. Et forslag blir husket som avvist, så appen ikke kommer
   * med det igjen, og de andre forslagene på strekket er fortsatt bare forslag.
   */
  const taBortValg = (s: VistStrekk, plass: number) => {
    const v = tilLagring(s)[plass]
    if (!løype || !v) return
    gjørMed((u) => {
      const ut = s.foreslått ? u : settValg(u, løype.id, s.fra.id, s.til.id, tilLagring(s).filter((_, i) => i !== plass))
      return v.auto
        ? settAvvist(ut, løype.id, s.fra.id, s.til.id, [...s.avvist, { via: v.via, punkter: v.punkter }])
        : ut
    })
    if (s === valgtStrekk) setVeiplass((i) => (i === null || i === plass ? null : i > plass ? i - 1 : i))
  }
  const hentTilbakeAvviste = () => {
    const s = valgtStrekk
    if (!s || !løype) return
    gjørMed((u) => {
      const ut = settAvvist(u, løype.id, s.fra.id, s.til.id, [])
      if (s.foreslått) return ut
      // Er veivalgene lagret, foreslår ikke appen noe av seg selv, så de legges til.
      const tilbake = s.avvist.map((a): Veialternativ => ({ ...a, grunnlag: '', auto: true }))
      return settValg(ut, løype.id, s.fra.id, s.til.id, [...tilLagring(s), ...tilbake].slice(0, MAKS_VALG))
    })
  }
  /** Nye forslag på strekket. De løypeleggeren har satt selv, blir stående. */
  const foreslåPåNytt = async () => {
    const s = valgtStrekk
    if (!s) return
    const egne = tilLagring(s).filter((v) => !v.auto)
    setVeiplass(null)
    if (egne.length === 0) return lagreValg(s, null)
    setFinnerVei(true)
    try {
      const funnet = await veivalgene.foreslå(s.fra.id, s.til.id)
      const nye = utenAvviste(funnet, s.avvist, [s.fra, s.til], event.mapScale / 1000).filter((v) =>
        egne.every((e) => !sammeVei([s.fra, ...v.punkter, s.til], [s.fra, ...e.punkter, s.til], 8000 / event.mapScale)),
      )
      lagreValg(s, [...egne, ...nye].slice(0, MAKS_VALG))
    } catch (e) {
      setVeimelding(e instanceof Error ? e.message : String(e))
    } finally {
      setFinnerVei(false)
    }
  }
  /** Veivalget under pekeren, på strekket som er valgt. */
  const valgVed = (p: Punkt, piksel: number): number | null => {
    if (!valgtStrekk) return null
    // Inne i ringen er det posten som får trykket og draget.
    if (iLøypa.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < ringradius)) return null
    let nærmest: { plass: number; avstand: number } | null = null
    valgtStrekk.valg.forEach((v, plass) => {
      // Der to veier ligger oppå hverandre, er det den som er valgt, som gjelder.
      const avstand = projiser(v.bane, p).avstand - (plass === plassIStrekket ? 3 * piksel : 0)
      if (avstand <= 9 * piksel && (!nærmest || avstand < nærmest.avstand)) nærmest = { plass, avstand }
    })
    return (nærmest as { plass: number } | null)?.plass ?? null
  }
  /** Et drag i en av veiene gir den et punkt der den slippes. */
  const valgstrøk = {
    start: (p: Punkt, piksel: number) => {
      const plass = valgVed(p, piksel)
      const v = plass !== null ? valgtStrekk!.valg[plass]! : null
      valggrep.current = v ? { plass: plass!, via: v.valg.auto ? 0 : viaplass(v.bane, v.valg.via, p) } : null
      return v !== null
    },
    flytt: (p: Punkt) => {
      const g = valggrep.current
      if (g) setDrag({ id: `vg|${g.plass}|${g.via}`, x: p.x, y: p.y, shift: false })
    },
    slutt: (_p: Punkt, dratt: boolean) => {
      const g = valggrep.current
      valggrep.current = null
      if (dratt && veidras && valgtStrekk) lagreValg(valgtStrekk, tilLagring(valgtStrekk))
      setDrag(null)
      if (g) setVeiplass(dratt || g.plass !== plassIStrekket ? g.plass : null)
    },
    avbryt: () => {
      valggrep.current = null
      setDrag(null)
    },
    over: (p: Punkt, piksel: number) => valgVed(p, piksel) !== null,
  }
  /** Velger et strekk. Den lovlige veien tegnes punkt for punkt fra posten, når `tegn` er satt. */
  const velgVeistrekk = (par: readonly [string, string] | null | undefined, tegn = false) => {
    setPeker(null)
    setVeiplass(null)
    setVeistrekk(par ? { fraId: par[0], tilId: par[1] } : null)
    const fra = par && perId.get(par[0])
    setTegner(fra && tegn && veislag === 'lovlig' ? [{ x: fra.x, y: fra.y }] : [])
  }
  const blaIVeistrekk = (steg: 1 | -1) => {
    if (veistrekkene.length === 0) return
    const i = valgtVei ? veistrekkene.findIndex(([a, b]) => a === valgtVei.fraId && b === valgtVei.tilId) : -1
    const neste = i < 0 ? (steg > 0 ? 0 : veistrekkene.length - 1) : (i + steg + veistrekkene.length) % veistrekkene.length
    velgVeistrekk(veistrekkene[neste])
    visVeistrekk(veistrekkene[neste]!)
  }
  /** Flytter kartet når strekket ikke er framme, og zoomer inn når det er for lite til å se veiene. */
  const visVeistrekk = ([a, b]: readonly [string, string]) => {
    const ender = [perId.get(a), perId.get(b)]
    if (!kartet || !ender[0] || !ender[1]) return
    const flate = kartet.getContainer().getBoundingClientRect()
    const veiene = veivalgene.strekk.find((s) => s.nøkkel === legNøkkel(a, b))?.valg.flatMap((v) => v.bane) ?? []
    const punkter = [...ender, ...veiene].map((c) => mmToSynth(c!.x, c!.y, mapData.crs) as [number, number])
    const luft = luftRundt(kartet.getContainer(), 48)
    // Linja for verktøyet ligger over kartet, og skal ikke dekke posten det løpes til.
    const linje = kartet.getContainer().closest('.kartflate')?.querySelector('.verktøyvalg')?.getBoundingClientRect()
    if (linje) luft.bottom = Math.max(luft.bottom, flate.bottom - linje.top + 30)
    const framme = punkter.every((q) => {
      const p = kartet.project(q)
      return p.x > luft.left && p.y > luft.top && p.x < flate.width - luft.right && p.y < flate.height - luft.bottom
    })
    const skjerm = punkter.map((q) => kartet.project(q))
    const størst = Math.max(
      Math.max(...skjerm.map((q) => q.x)) - Math.min(...skjerm.map((q) => q.x)),
      Math.max(...skjerm.map((q) => q.y)) - Math.min(...skjerm.map((q) => q.y)),
    )
    const forLite = størst < 0.35 * Math.min(flate.width, flate.height)
    if (framme && !forLite) return
    // Et kort strekk skal ikke fylle hele kartet: litt av det rundt må være med.
    const rundt = boks([...ender.map((c) => c!), ...veiene])
    const bx = Math.max(0, 20 - (rundt.maxX - rundt.minX) / 2)
    const by = Math.max(0, 15 - (rundt.maxY - rundt.minY) / 2)
    const hjørner = [
      mmToSynth(rundt.minX - bx, rundt.minY - by, mapData.crs),
      mmToSynth(rundt.maxX + bx, rundt.maxY + by, mapData.crs),
    ] as const
    kartet.fitBounds([hjørner[0][0], hjørner[0][1], hjørner[1][0], hjørner[1][1]], {
      padding: luft,
      maxZoom: forLite ? 19 : kartet.getZoom(),
      duration: 200,
      bearing: kartet.getBearing(),
    })
  }
  /** Det samme når kartet kan ha ligget skjult bak lista på en telefon, og først må få størrelsen sin. */
  const visValgtStrekk = (par: readonly [string, string]) => {
    if (bredSkjerm) visVeistrekk(par)
    else requestAnimationFrame(() => requestAnimationFrame(() => visVeistrekk(par)))
  }
  visFørsteStrekk.current = (par) => visVeistrekk(veistrekk ? [veistrekk.fraId, veistrekk.tilId] : par)
  /** Stykket av den valgte veien som ligger under pekeren, eller `null`. */
  const påVeien = (p: Punkt, piksel: number): number | null => {
    const [fra, til] = [valgtVei && perId.get(valgtVei.fraId), valgtVei && perId.get(valgtVei.tilId)]
    if (!fra || !til || !veiFørDraget || tegner.length > 0) return null
    const { avstand, ledd } = projiser([fra, ...veiFørDraget, til], p)
    return avstand <= Math.max(ringradius * 0.3, 9 * piksel) ? ledd - 1 : null
  }
  /** Et drag hvor som helst i den valgte veien gir den et nytt punkt der. */
  const veistrøk = {
    start: (p: Punkt, piksel: number) => {
      veigrep.current = påVeien(p, piksel)
      return veigrep.current !== null
    },
    flytt: (p: Punkt) => {
      if (veigrep.current !== null) setDrag({ id: `v|grep|${veigrep.current}`, x: p.x, y: p.y, shift: false })
    },
    slutt: (p: Punkt, dratt: boolean) => {
      const ledd = veigrep.current
      veigrep.current = null
      setDrag(null)
      if (ledd === null) return
      if (dratt) gjør(veidragRef.current(utkast, `v|grep|${ledd}`, p))
      else trykkVeivalg(p)
    },
    avbryt: () => {
      veigrep.current = null
      setDrag(null)
    },
    over: (p: Punkt, piksel: number) => påVeien(p, piksel) !== null,
  }
  /** Strekket med en av de grønne veiene under pekeren, når de vises. */
  const lengdeveiVed = (p: Punkt, piksel = 0): readonly [string, string] | null => {
    if (erLayoutModus || !visLovlig || !veier || løype?.lengdemåling !== 'lovlig') return null
    let nærmest: { par: readonly [string, string]; avstand: number } | null = null
    for (const par of vistePar) {
      const [fra, til] = [perId.get(par[0]), perId.get(par[1])]
      const vei = veier.lovlig(par[0], par[1])
      if (!fra || !til || !vei?.punkter.length) continue
      // Inne i ringen er det posten som får trykket.
      if ([fra, til].some((c) => Math.hypot(c.x - p.x, c.y - p.y) < ringradius)) continue
      const { avstand } = projiser([fra, ...vei.punkter, til], p)
      if (avstand <= Math.max(ringradius * 0.4, 7 * piksel) && (!nærmest || avstand < nærmest.avstand)) nærmest = { par, avstand }
    }
    return nærmest?.par ?? null
  }
  /** Med «Velg» velges en vei med et trykk, og først da kan den dras i, som postene. */
  const lengdeveipeker = {
    start: () => false,
    flytt: () => undefined,
    slutt: () => undefined,
    avbryt: () => undefined,
    over: (p: Punkt, piksel: number) => (lengdeveiVed(p, piksel) ? ('trykk' as const) : false),
  }
  /** Viser den korteste lovlige veien på et strekk, klar til å dras i, med hele veien i kartet. */
  const visLovligStrekk = (fraId: string, tilId: string, medZoom = true) => {
    if (!vistePar.some(([a, b]) => a === fraId && b === tilId)) {
      setAktivVariant(null)
      setAktivDel(null)
    }
    setVeislag('lovlig')
    if (verktøy === 'veivalg') {
      setTegner([])
      setPeker(null)
      setVeistrekk({ fraId, tilId })
    } else {
      ventendeVeistrekk.current = { fraId, tilId }
      velgVerktøy('veivalg')
    }
    setVisning('kart')
    const [fra, til] = [perId.get(fraId), perId.get(tilId)]
    if (!medZoom || !kartet || !fra || !til) return
    const b = boks([fra, ...(lovligeKnekk(fraId, tilId) ?? []), til])
    const marg = 5 * tilKartMm
    const zoom = () =>
      kartet.fitBounds(
        [mmToSynth(b.minX - marg, b.minY - marg, mapData.crs), mmToSynth(b.maxX + marg, b.maxY + marg, mapData.crs)],
        { padding: luftRundt(kartet.getContainer(), 48), maxZoom: 19, duration: 250, bearing: kartet.getBearing() },
      )
    // På telefon ligger lista over kartet, som først må fram og få størrelsen sin.
    if (bredSkjerm) zoom()
    else requestAnimationFrame(() => requestAnimationFrame(zoom))
  }
  /** Den lovlige veien er ferdig tegnet. */
  const settVei = (punkter: Punkt[]) => {
    if (!valgtVei) return
    gjør(medVei(utkast, valgtVei, punkter))
    setTegner([])
    setPeker(null)
  }

  const lovliglengder = ((): { navn: string | null; luftM: number; lovligM: number | null } => {
    const [fra, til] = [valgtVei && perId.get(valgtVei.fraId), valgtVei && perId.get(valgtVei.tilId)]
    if (!fra || !til) return { navn: null, luftM: 0, lovligM: null }
    const m = (punkter: Punkt[]) => (banelengde([fra, ...punkter, til]) * vist.mapScale) / 1000
    const knekk = lovligeKnekk(fra.id, til.id)
    return { navn: strekknavn({ fra, til }), luftM: m([]), lovligM: knekk && m(knekk) }
  })()

  /** Hva kuttet som er valgt, gjør med løypa: postene det hopper over og lengden. */
  const valgtKutt = useMemo(
    () =>
      valgtSymbol?.art === 'kutt' && løype
        ? kuttinfo(valgtSymbol, løype, perId, (c) => c, () => ringradius, aktivtPaatrykk.kartmålestokk, strekkmål(vist, løype))
        : null,
    [valgtSymbol, løype, perId, ringradius, aktivtPaatrykk.kartmålestokk, vist],
  )
  /** Lengdene med kuttingene i løypa, per farge og i kombinasjon, når en kutting er valgt. */
  const kuttlengder = useMemo(
    () =>
      valgtSymbol?.art === 'kutt' && løype
        ? kuttoversikt(vist, løype, aktivtPaatrykk.kartmålestokk, () => ringradius)
        : null,
    [valgtSymbol, løype, vist, ringradius, aktivtPaatrykk.kartmålestokk],
  )
  const symboler = useMemo(
    () => symbolerFor(vist, løype?.id ?? null, gyldigDel),
    [vist, løype, gyldigDel],
  )
  const positionOf = useCallback((c: Control) => c, [])
  const velgPost = useCallback((id: string | null) => {
    setValgtId(id)
    if (id) setValgtObjektId(null)
    setDrag(null)
  }, [])
  const flyttHåndtak = useCallback((id: string, x: number, y: number) => {
    const { p, linjer } = snappRef.current(id, { x, y })
    setDrag({ id, x: p.x, y: p.y, shift: shift.current, ...(linjer?.length ? { linjer } : {}) })
  }, [])
  const avbrytDrag = useCallback(() => setDrag(null), [])
  /**
   * Postbeskrivelsen og tekstmakroene regnes av utkastet uten draget som
   * pågår: de følger ikke hver bevegelse (det gjorde draget tregt), men står
   * riktig straks draget slippes. Posten og løypelinjene følger musa.
   */
  const beskrevet = visUtkast.event
  const beskrevetLøype = useMemo(
    () => beskrevet.courses.find((l) => l.id === løypeId) ?? null,
    [beskrevet, løypeId],
  )
  const beskrevetEffektiv = useMemo(
    () =>
      beskrevetLøype && gyldigVariant && harGafling(beskrevetLøype)
        ? variantLøype(beskrevet, beskrevetLøype, gyldigVariant)
        : beskrevetLøype,
    [beskrevet, beskrevetLøype, gyldigVariant],
  )
  /** Ett ark per antall spalter, så det ikke regnes ut på nytt for hver tegning. */
  const arkFor = useMemo(() => {
    const ark = new Map<number, ReturnType<typeof beskrivelsesark>>()
    return (kolonner = 1) => {
      let a = ark.get(kolonner)
      if (!a) {
        a = beskrivelsesark(beskrevet, beskrevetLøype, kolonner, { del: gyldigDel, variant: gyldigVariant })
        ark.set(kolonner, a)
      }
      return a
    }
  }, [beskrevet, beskrevetLøype, gyldigDel, gyldigVariant])
  const løperIKartet = useMemo(
    () => eksempelløper(løypeRå ? løperlister?.[løypeRå.id] : undefined, gyldigVariant),
    [løypeRå, løperlister, gyldigVariant],
  )
  const tekstmakro = useCallback(
    (tekst: string) =>
      erstattTekstmakroer(tekst, {
        event: beskrevet,
        løype: beskrevetEffektiv,
        utskriftsmålestokk: aktivtPaatrykk.utskriftsmålestokk,
        del: gyldigDel,
        antallDeler: aktivDelVisning?.antallDeler,
        variant: gyldigVariant,
        kartinfo,
        løpsdato,
        løper: løperIKartet,
      }),
    [beskrevet, beskrevetEffektiv, aktivtPaatrykk.utskriftsmålestokk, gyldigDel, aktivDelVisning?.antallDeler, gyldigVariant, kartinfo, løpsdato, løperIKartet],
  )
  /**
   * Der nummeret til en post i løypa står: flyttet for hånd, eller der det
   * finner plass selv — samme valg som kartet og PDF-en gjør.
   *
   * Mens noe dras, står numrene i forhold til postene som da draget begynte
   * (nummeret følger posten sin), og finner ny plass når det slippes: å legge
   * alle på nytt for hver bevegelse gjorde draget tregt. Et nummer som selv
   * dras, følger musa.
   */
  const numreFørDraget = useRef<{ løypeId: string; plasser: ReturnType<typeof plasserNumre> } | null>(null)
  const nummerplasser = useMemo(() => {
    if (!løype) return null
    const før = numreFørDraget.current
    if (drag && før?.løypeId === løype.id) {
      const [slag, , postId] = drag.id.split('|')
      const midt = slag === 'nr' && postId ? løype.nummerplass?.[postId] : undefined
      if (!postId || !midt) return før.plasser
      return new Map(før.plasser).set(postId, {
        vinkel: (Math.atan2(midt.y, midt.x) * 180) / Math.PI,
        avstand: Math.hypot(midt.x, midt.y),
        dekker: [],
        midt,
      })
    }
    const skrift = nummerSkrift(kartMm(normmål(aktivtPaatrykk).nummer, aktivtPaatrykk))
    const luft = nummerLuft(skrift) + kartMm(normmål(aktivtPaatrykk).strek, aktivtPaatrykk) / 2
    const løypeGeo = erPoengløype(løype)
      ? null
      : løypeStrekkGeometri(
          medEkstra,
          strekk,
          (kind) => strekkuttKartMm(kind, aktivtPaatrykk),
          positionOf,
          klyper ? [...(strekkPar ?? parIRekken(iLøypa.map((c) => c.id))), ...klyper.par] : strekkPar,
        )
    const allePoster =
      ekstraMål && !iLøypa.some((c) => c.id === ekstraMål.id)
        ? [...medEkstra, ekstraMål]
        : medEkstra
    const plasser = plasserNumre(
      allePoster.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        r: radiusKartMm(c.kind, aktivtPaatrykk),
        label:
          kartbytteStartId && c.id === kartbytteStartId
            ? ''
            : (klyper?.etiketter.get(c.id) ?? etiketter?.get(c.id) ?? sekvens.get(c.id)?.join('/') ?? ''),
        naboer: løypeGeo?.naboer.get(c.id) ?? [],
      })),
      skrift,
      luft,
      løype.nummerplass ?? {},
      løypeGeo?.strekk ?? [],
      bakgrunnFra(mørkekart),
    )
    numreFørDraget.current = { løypeId: løype.id, plasser }
    return plasser
  }, [drag, løype, sekvens, etiketter, iLøypa, medEkstra, klyper, ekstraMål, kartbytteStartId, strekk, strekkPar, positionOf, aktivtPaatrykk, mørkekart])
  const nummerpunkt = useCallback(
    (post: Control): Punkt | null => {
      const plass = nummerplasser?.get(post.id)
      return plass ? { x: post.x + plass.midt.x, y: post.y + plass.midt.y } : null
    },
    [nummerplasser],
  )
  /**
   * Nummeret til en post i løypa dras med musa rett i tallet, i både Løyper
   * og Utskrift — men bare når posten er valgt, som i Purple Pen: et trykk i
   * ringen først. Ellers ville tallet, som står tett ved ringen, fanget draget
   * hver gang man ville panorere kartet ved en post.
   */
  const nummerhåndtak = useCallback(
    (postId: string) =>
      løype &&
      verktøy === 'velg' &&
      flervalg.length === 0 &&
      postId === valgt?.id &&
      nummerplasser?.has(postId)
        ? `nr|${løype.id}|${postId}`
        : null,
    [løype, verktøy, flervalg.length, valgt?.id, nummerplasser],
  )

  /**
   * Hele kartet, i kartmillimeter. Utsnittet dras ut fra dette når kartet
   * ikke er beskåret ennå, og et hvitt felt utenfor et område går hit.
   */
  const kartboks = useMemo<Boks>(() => {
    const [v, sør, ø, n] = mapData.bounds
    const [x0, y0] = synthToMm(v, sør, mapData.crs)
    const [x1, y1] = synthToMm(ø, n, mapData.crs)
    return boks([
      { x: x0, y: y0 },
      { x: x1, y: y1 },
    ])
  }, [mapData])
  const håndtak = useMemo<DragHandle[]>(() => {
    if (verktøy === 'veivalg') {
      const fra = valgtVei && perId.get(valgtVei.fraId)
      const til = valgtVei && perId.get(valgtVei.tilId)
      if (!fra || !til || tegner.length > 0) return []
      if (veislag === 'valg') {
        // Postene i begge endene kan dras rett i ringen, og punktene i veivalget som er valgt.
        const via = plassIStrekket === null ? [] : valgtStrekk!.valg[plassIStrekket]!.valg.via
        return [
          ...[fra, til].map((c) => ({ id: `vp|${c.id}`, point: { x: c.x, y: c.y }, etikett: 'flytt', ringFor: c.id })),
          ...via.map((p, i) => ({ id: `va|${plassIStrekket}|${i}`, point: { x: p.x, y: p.y } })),
        ]
      }
      // Mens et nytt punkt dras ut, står de andre knottene som før draget.
      const nytt = drag?.id.startsWith('v|ny|') || drag?.id.startsWith('v|grep|') ? drag : null
      const dras = drag?.id.startsWith('v|') && !nytt
      const punkter = dras ? lovligeKnekk(fra.id, til.id) : veiFørDraget
      if (!punkter) return []
      const bane = [fra, ...punkter, til]
      // Bare knottene det er plass til. Streken kan dras i overalt, så med
      // finger, der knottene er store, står ikke de mellom punktene.
      const plass = medPlassTilKnott([fra, ...(veiFørDraget ?? punkter), til], (harMus ? 14 : 48) * veipiksel)
      return [
        ...plass.flatMap((i) => (punkter[i] ? [{ id: `v|${i}`, point: { x: punkter[i].x, y: punkter[i].y } }] : [])),
        ...(harMus ? bane.slice(1) : []).flatMap((q, i) => {
          const p = bane[i]!
          // Mellom to punkter tett i tett er det ikke plass til en knott til.
          if (Math.hypot(q.x - p.x, q.y - p.y) < Math.max(ringradius * 0.8, 30 * veipiksel)) return []
          const midt = nytt?.id === `v|ny|${i}` ? { x: nytt.x, y: nytt.y } : { x: (q.x + p.x) / 2, y: (q.y + p.y) / 2 }
          return [{ id: `v|ny|${i}`, point: midt, etikett: '+', stil: 'mellom' as const }]
        }),
      ]
    }
    if (verktøy === 'knekk' && løype) {
      const ut: DragHandle[] = []
      for (const [fra, til] of vistePar) {
        strekkbane(vist, fra, til)
          .slice(1, -1)
          .forEach((punkt, nr) =>
            ut.push({ id: `k|${fra}|${til}|${nr}`, point: punkt, etikett: 'knekk' }),
          )
      }
      return ut
    }
    if (verktøy === 'klipp') {
      // Ankrene i endene av hvert klipp, der streken som står igjen slutter.
      const ut: DragHandle[] = []
      const iLøypaId = new Set(medEkstra.map((c) => c.id))
      // Bare klippene saksa endrer nå: løypas egne eller dem for alle løyper.
      const klippLøype = løype && ringklippGjelder === 'løypa' ? løype : null
      for (const c of vist.controls) {
        if (c.kind !== 'normal' || !iLøypaId.has(c.id)) continue
        const klipp = klippLøype ? klippLøype.ringklipp?.[c.id] : c.ringklipp
        klipp?.forEach((k, nr) => {
          for (const ende of ['fra', 'til'] as const) {
            const v = (k[ende] * Math.PI) / 180
            ut.push({
              id: `rk|${c.id}|${nr}|${ende}|${klippLøype?.id ?? ''}`,
              point: { x: c.x + ringradius * Math.cos(v), y: c.y + ringradius * Math.sin(v) },
              etikett: 'klipp',
            })
          }
        })
      }
      if (!løype) return ut
      for (const [fra, til] of vistePar) {
        const leg = (vist.legs ?? []).find((l) => !l.courseId && l.fromId === fra && l.toId === til)
        if (!leg?.klipp?.length) continue
        const bane = vistBane(vist, fra, til)
        leg.klipp.forEach((k, nr) => {
          ut.push(
            { id: `sk|${fra}|${til}|${nr}|fra`, point: punktLangs(bane, k.fra), etikett: 'klipp' },
            { id: `sk|${fra}|${til}|${nr}|til`, point: punktLangs(bane, k.fra + k.lengde), etikett: 'klipp' },
          )
        })
      }
      return ut
    }
    if (verktøy === 'kartutdeling' && løype) {
      const ut: DragHandle[] = []
      const sett = new Set<string>()
      for (let i = 1; i < iLøypa.length; i++) {
        const fra = iLøypa[i - 1]!.id
        const til = iLøypa[i]!.id
        if (sett.has(`${fra}|${til}`)) continue
        sett.add(`${fra}|${til}`)
        const leg = (vist.legs ?? []).find((l) => !l.courseId && l.fromId === fra && l.toId === til)
        if (leg?.kartutdelingPunkt) {
          ut.push({ id: `ku|${fra}|${til}`, point: leg.kartutdelingPunkt, etikett: 'kartutdeling' })
        }
      }
      return ut
    }
    if (verktøy !== 'velg') return []
    if (flervalg.length > 0) {
      const m = gruppemidt(vist, flervalg)
      return m ? [{ id: 'fl|flytt', point: m, etikett: 'flytt' }] : []
    }
    if (valgt) {
      const nummer = løype ? nummerpunkt(valgt) : null
      // Med mus gripes nummeret i tallet og posten i ringen; knottene er for
      // berøring.
      const nummerknott: DragHandle | null = nummer
        ? {
            id: `nr|${løype!.id}|${valgt.id}`,
            point: nummer,
            etikett: 'nummer',
            bareBerøring: Boolean(nummerhåndtak(valgt.id)),
            // Tallet tegnes forstørret ut fra posten når kartet er zoomet ut,
            // og knotten skal stå der tallet står.
            anker: { punkt: { x: valgt.x, y: valgt.y }, kind: valgt.kind },
          }
        : null
      if (erLayoutModus) return nummerknott ? [nummerknott] : []
      const flytt: DragHandle = {
        id: 'post',
        point: { x: valgt.x, y: valgt.y },
        etikett: 'flytt',
        ringFor: valgt.id,
      }
      const ut: DragHandle[] = nummerknott ? [flytt, nummerknott] : [flytt]
      if (løype) {
        for (const l of vist.legs ?? []) {
          if (!l.courseId && l.kartutdelingPunkt && (l.fromId === valgt.id || l.toId === valgt.id)) {
            ut.push({ id: `ku|${l.fromId}|${l.toId}`, point: l.kartutdelingPunkt, etikett: 'kartutdeling' })
          }
        }
      }
      return ut
    }
    // Mens et nytt punkt dras ut fra en kant, står knottene der de stod før
    // draget: ellers ville knotten under fingeren hoppe til den nye kanten.
    const nyttPunkt = drag?.id.startsWith('o|ny|') ? drag : null
    const førDraget = <T extends Kartobjekt | Kartsymbol>(liste: T[] | undefined, vist: T | null) =>
      nyttPunkt ? ((liste ?? []).find((o) => o.id === valgtObjektId) ?? vist) : vist
    const underFingeren = (knotter: DragHandle[]) =>
      nyttPunkt
        ? knotter.map((k) => (k.id === nyttPunkt.id ? { ...k, point: { x: nyttPunkt.x, y: nyttPunkt.y } } : k))
        : knotter
    const symbol = førDraget(event.symboler, valgtSymbol)
    if (symbol) {
      const s = symbol
      const flytt: DragHandle = { id: 'o|flytt', point: midtpunkt(s.punkter), etikett: 'flytt' }
      if (s.punkter.length === 1) return [flytt]
      return underFingeren([
        ...s.punkter.map((punkt, i) => ({ id: `o|${i}`, point: punkt, etikett: 'punkt' })),
        ...mellomknotter(s),
        flytt,
      ])
    }
    const o = førDraget(event.objekter, valgtObjekt)
    if (!o) return []
    if (o.art === 'beskrivelse') {
      // Størrelsen dras i arkets nedre høyre hjørne, og bredden (1–3 kolonner)
      // dras midt på høyre kant — som i Purple Pen.
      const [hjørne, annet] = o.punkter as [Punkt, Punkt]
      const rute = Math.hypot(annet.x - hjørne.x, annet.y - hjørne.y)
      const arkObj = arkFor(o.kolonner ?? 1)
      const spalterX =
        drag?.id === 'o|spalter'
          ? Math.max(hjørne.x + rute * 2, drag.x)
          : hjørne.x + rute * arkObj.kolonner
      return [
        { id: 'o|0', point: hjørne, etikett: 'flytt' },
        {
          id: 'o|spalter',
          point: { x: spalterX, y: hjørne.y - (rute * arkObj.rader) / 2 },
          etikett: 'kolonner',
        },
        {
          id: 'o|rute',
          point: { x: hjørne.x + rute * arkObj.kolonner, y: hjørne.y - rute * arkObj.rader },
          etikett: 'størrelse',
        },
      ]
    }
    // En maske tegnet med kurver dras i ankerpunktene. Håndtakene står bare
    // ved punktet som er valgt, så knottene ikke dekker hele kartet.
    const kurve = o.kartform ? null : kurveIKartet(o)
    if (kurve) {
      const aktiv = kurvevalg?.id === o.id ? kurvevalg.i : -1
      const h = kurve[aktiv] && håndtakFor(kurve, aktiv)
      const nytt = drag?.id.startsWith('o|kn|') ? drag : null
      const førKurven = nytt
        ? (kurveIKartet((event.objekter ?? []).find((q) => q.id === o.id) ?? o) ?? kurve)
        : kurve
      const midt = kurve[aktiv]
      return [
        ...førKurven.map((punkt, i) => ({ id: `o|k|${i}`, point: { x: punkt.x, y: punkt.y }, etikett: 'punkt' })),
        ...førKurven.map((_, i) => ({
          id: `o|kn|${i}`,
          point: nytt?.id === `o|kn|${i}` ? { x: nytt.x, y: nytt.y } : midtPåStykket(førKurven, i),
          etikett: '+',
          stil: 'mellom' as const,
        })),
        ...(h && midt && !nytt && (h.x || h.y)
          ? (['ut', 'inn'] as const).map((side) => ({
              id: `o|kh|${aktiv}|${side}`,
              point: { x: midt.x + (side === 'ut' ? h.x : -h.x), y: midt.y + (side === 'ut' ? h.y : -h.y) },
              etikett: 'bøy',
              stil: 'mellom' as const,
            }))
          : []),
        { id: 'o|flytt', point: objektmidt(o), etikett: 'flytt' },
        ...(erInnfelt(o) ? [{ id: 'o|utsnitt', point: o.innfelt.midt, etikett: 'område' }] : []),
      ]
    }
    // En kartform dras i boksen rundt seg: hjørnene og kantene setter
    // størrelsen, så hvert punkt i omrisset slipper sin egen knott.
    const form = o.art === 'whiteout' && o.kartform ? nøkkelhull(o.punkter) : null
    if (form) {
      return [
        ...størrelsesknotter(boks(form.indre)).map((k) => ({
          id: `o|str|${k.grep}`,
          point: k.punkt,
          // Hjørnene endrer hele størrelsen; kantene bare bredden eller høyden.
          etikett: k.grep.length === 2 ? 'størrelse' : k.grep === 'n' || k.grep === 's' ? '↕' : '↔',
          ...(k.grep.length === 1 ? { stil: 'mellom' as const } : {}),
        })),
        { id: 'o|flytt', point: objektmidt(o), etikett: 'flytt' },
      ]
    }
    // Et penselstrøk har punkter hvert lille stykke; de dras ikke hver for
    // seg. Det flyttes samlet, og viskes med penselen.
    if (erPenselstrøk(o)) return [{ id: 'o|flytt', point: objektmidt(o), etikett: 'flytt' }]
    // Punkter som står to ganger (broen i et hvitt felt utenfor et område),
    // får én knott.
    const knotter = o.punkter.flatMap((punkt, i) =>
      o.punkter.findIndex((q) => q.x === punkt.x && q.y === punkt.y) === i
        ? [
            {
              id: `o|${i}`,
              point: punkt,
              etikett: o.punkter.length === 2 ? 'hjørne' : 'punkt',
            },
          ]
        : [],
    )
    // En korridor har i tillegg en knott på hver kant ved hvert punkt: dras
    // den ut eller inn, blir korridoren bredere eller smalere der.
    const breddeknotter: DragHandle[] =
      o.art === 'korridor'
        ? o.punkter.flatMap((_, i) => {
            const kant = kantpunkter(o, i, STANDARD_KORRIDOR_MM)
            if (!kant) return []
            return (['venstre', 'høyre'] as const).map((side) => ({
              id: `o|bredde|${i}|${side}`,
              point: kant[side],
              etikett: '↔',
              stil: 'mellom' as const,
            }))
          })
        : []
    return underFingeren([
      ...knotter,
      ...mellomknotter(o),
      ...breddeknotter,
      { id: 'o|flytt', point: objektmidt(o), etikett: 'flytt' },
      // Stedet i kartet det innfelte kartet viser.
      ...(erInnfelt(o) ? [{ id: 'o|utsnitt', point: o.innfelt.midt, etikett: 'område' }] : []),
    ])
  }, [valgt, valgtObjekt, valgtSymbol, valgtObjektId, flervalg, event, drag, kurvevalg, verktøy, løype, vist, arkFor, nummerpunkt, iLøypa, medEkstra, ringradius, erLayoutModus, ringklippGjelder, nummerhåndtak, valgtVei?.fraId, valgtVei?.tilId, veislag, veier, veimotor, valgtStrekk, plassIStrekket, tegner.length > 0, veiFørDraget, veipiksel, harMus])
  /** Rammer, ellipser og hvite rektangler settes med to trykk; resten punkt for punkt. */
  /** «Hvitt felt» og «Kartform» tegnes likt: en kartform er et hvitt felt utenfor formen. */
  const hvittverktøy = verktøy === 'whiteout' || verktøy === 'kartform'
  /** Ringen som settes ut med «Kartform», i enhetsruta — eller `null` når formen tegnes punkt for punkt. */
  const kartformring =
    kartform.form === 'egen'
      ? null
      : kartform.form === 'svg'
        ? (kartform.svg ?? null)
        : (KARTFORMER.find((f) => f.form === kartform.form)?.ring ?? null)
  const hvittNå: Hvittvalg =
    verktøy === 'kartform' ? { form: kartformring ? 'rektangel' : 'mangekant', utenfor: true } : hvitt
  const toHjørner =
    verktøy === 'ramme' ||
    verktøy === 'ellipse' ||
    verktøy === 'innfelt' ||
    (hvittverktøy && hvittNå.form === 'rektangel')
  // Bare objektlista: et drag av en post skal ikke tegne layouten på nytt.
  const visteObjekter = vist.objekter
  const vistLøypeId = løype?.id ?? null
  const objekter = useMemo(
    () => objekterIVisningen(visteObjekter, vistLøypeId, gyldigDel),
    [visteObjekter, vistLøypeId, gyldigDel],
  )
  const synligeObjekter = useMemo(() => objekter.map((o) => o.id), [objekter])

  /** Start, post, mål, kartutdeling (før start), kartbytte og kryssingspunkt settes med forhåndsvisning. */
  const plasserer =
    verktøy === 'post' ||
    verktøy === 'start' ||
    verktøy === 'mål' ||
    verktøy === 'kryssing' ||
    verktøy === 'kartbytte' ||
    verktøy === 'klype' ||
    (verktøy === 'kartutdeling' && kartutdelingForm === 'før-start')

  /**
   * Posten som er i ferd med å settes: der pekeren er, eller fanget av en post
   * som står der fra før — og postene før og etter den i løypa, som i Purple Pen.
   */
  const klypeutgang =
    verktøy === 'klype' && løype && valgtId && kanHaKlyper(event, løype, valgtId) ? valgtId : null
  const innsetting = useMemo(() => {
    if (!plasserer || !peker) return null
    if (verktøy === 'klype' && !klypeutgang) return null
    const slag = SLAG[verktøy as keyof typeof SLAG]
    const treff = postVed(
      event.controls.filter((c) => c.kind === slag),
      peker,
      radiusKartMm(slag, aktivtPaatrykk) * visningsskala(slag),
    )
    const p = treff ? { x: treff.x, y: treff.y } : peker
    let fra: Control | undefined
    let til: Control | undefined
    /** Etter en gafling kommer strekket fra den siste posten i hver grein. */
    let fraFlere: Control[] = []
    const mellom = slag === 'normal' || slag === 'crossing-point' || slag === 'map-exchange'
    if (klypeutgang) {
      // Ut fra posten, og videre dit løypa går fra den. En post i løypa kan
      // ikke være ekstrapost: et trykk på den bytter posten klypene henger på.
      if (!treff || !medILøypa(løype, treff.id)) {
        fra = perId.get(klypeutgang)
        const videre = vistePar
          .filter(([a, b]) => a === klypeutgang && medILøypa(løype, b))
          .map(([, b]) => perId.get(b))
          .filter((c): c is Control => Boolean(c))
        til = videre[0]
        fraFlere = videre.slice(1)
      }
    } else if (løype && erGaflet && mellom) {
      // I en gaflet løype er det innsettingspunktet som gjelder, ikke plassen
      // i den første varianten: ellers pekte strekkene mot målet.
      const poster = (innsettingsted?.fra ?? [])
        .map((id) => perId.get(id))
        .filter((c): c is Control => Boolean(c))
      fra = poster[0]
      fraFlere = poster.slice(1)
      til = innsettingsted?.til ? perId.get(innsettingsted.til) : undefined
    } else if (løype) {
      const poster = løype.controlIds
        .map((id) => perId.get(id))
        .filter((c): c is Control => Boolean(c))
      if (slag === 'map-issue') {
        til = poster.find((c) => c.kind !== 'map-issue')
      } else if (slag === 'start') {
        fra = poster[0]?.kind === 'map-issue' ? poster[0] : undefined
        til = poster.find((c) => c.kind !== 'start' && c.kind !== 'map-issue')
      } else if (slag === 'finish') {
        fra = [...poster].reverse().find((c) => c.kind !== 'finish')
      } else {
        const valgtPlass = valgtId ? løype.controlIds.lastIndexOf(valgtId) : -1
        const startOff =
          (poster[0]?.kind === 'map-issue' ? 1 : 0) +
          (poster[poster[0]?.kind === 'map-issue' ? 1 : 0]?.kind === 'start' ? 1 : 0)
        const maks = poster.length - (poster.at(-1)?.kind === 'finish' ? 1 : 0)
        const plass = Math.min(
          maks,
          Math.max(startOff, innsettingsplass(løype, valgtPlass >= 0 ? valgtPlass : undefined)),
        )
        fra = poster[plass - 1]
        til = poster[plass]
      }
    }
    // En post som allerede står rett før eller etter, blir ikke satt inn igjen.
    if (treff && (treff.id === fra?.id || treff.id === til?.id || fraFlere.some((c) => c.id === treff.id))) {
      fra = undefined
      til = undefined
      fraFlere = []
    }
    return { slag, p, treff, fra, til, fraFlere }
  }, [plasserer, peker, verktøy, event, aktivtPaatrykk, løype, perId, valgtId, erGaflet, innsettingsted, visningsskala, klypeutgang, vistePar])

  /** Det som følger pekeren: formen som tegnes, eller posten som settes. */
  const skisse = useMemo<Kartobjekt[]>(() => {
    const strek = (id: string, punkter: Punkt[], stiplet = false, farge = 'purple', bredde = 0.35): Kartobjekt => ({
      id,
      art: 'linje',
      punkter,
      farge,
      linje: stiplet
        ? { slag: 'dashed', bredde, strek: 1.5, mellomrom: 0.8 }
        : { slag: 'single', bredde },
    })
    if (verktøy === 'pensel') {
      // Ringen viser hvor stor penselen er, og strøket som dras, åpner det
      // hvite med en gang — sammen med det som alt er skrapt fram.
      const bredde = meterTilKartMm(penselM, aktivtPaatrykk.kartmålestokk)
      const visker = penselbane ? penselbane.visker : penselVisker || alt.current
      const farge = visker ? '0,1,1,0' : 'purple'
      const ut: Kartobjekt[] = []
      const bane = penselbane?.punkter ?? []
      if (bane.length > 0 && !penselbane!.visker) {
        ut.push({ id: 'pensel-strøk', art: 'korridor', pensel: true, kantet: true, punkter: bane, bredder: bane.map(() => bredde) })
      } else if (bane.length > 1) {
        ut.push(strek('pensel-visk', bane, true, farge, 0.25))
      }
      const midt = bane.at(-1) ?? peker
      if (midt) {
        const r = bredde / 2
        ut.push(
          strek(
            'pensel-ring',
            Array.from({ length: 41 }, (_, i) => {
              const v = (i / 40) * 2 * Math.PI
              return { x: midt.x + r * Math.cos(v), y: midt.y + r * Math.sin(v) }
            }),
            false,
            farge,
            0.2,
          ),
        )
      }
      return ut
    }
    if (innsetting) {
      const { slag, p, fra, til, fraFlere } = innsetting
      // Skissen er pekeren (den vanlige er skjult), så den holdes like stor på
      // skjermen som postene i kartet: på et stort kart, zoomet langt ut, ble
      // ringen og streken ellers knøttsmå og pekeren borte.
      const skala = visningsskala(slag)
      const r = radiusKartMm(slag, aktivtPaatrykk) * skala
      const vistRadius = (c: Control) => radiusKartMm(c.kind, aktivtPaatrykk) * visningsskala(c.kind)
      const ut: Kartobjekt[] = []
      const sirkel = (radius: number) =>
        Array.from({ length: 49 }, (_, i) => {
          const v = (i / 48) * 2 * Math.PI
          return { x: p.x + radius * Math.cos(v), y: p.y + radius * Math.sin(v) }
        })
      if (slag === 'start' || slag === 'map-exchange') {
        ut.push(
          strek('skisse-ring', [90, 210, 330, 90].map((g) => {
            const v = (g * Math.PI) / 180
            return { x: p.x + r * Math.cos(v), y: p.y + r * Math.sin(v) }
          }), false, 'purple', 0.35 * skala),
        )
      } else {
        ut.push(strek('skisse-ring', sirkel(r), false, 'purple', 0.35 * skala))
        if (slag === 'finish') ut.push(strek('skisse-ring2', sirkel(r * 0.7), false, 'purple', 0.35 * skala))
      }
      // Trådkorset midt i ringen: punktet posten havner i.
      const k = r * 0.45
      ut.push(
        strek('skisse-kors1', [{ x: p.x - k, y: p.y }, { x: p.x + k, y: p.y }], false, 'purple', 0.18 * skala),
        strek('skisse-kors2', [{ x: p.x, y: p.y - k }, { x: p.x, y: p.y + k }], false, 'purple', 0.18 * skala),
      )
      // Strekkene inn til og ut fra posten, kuttet ved ringene.
      const strekk = (a: Control, ra: number, b: Punkt, rb: number) => {
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        if (d <= ra + rb) return null
        const ux = (b.x - a.x) / d
        const uy = (b.y - a.y) / d
        return [
          { x: a.x + ux * ra, y: a.y + uy * ra },
          { x: b.x - ux * rb, y: b.y - uy * rb },
        ]
      }
      if (fra) {
        const linje = strekk(fra, vistRadius(fra), p, r)
        if (linje) ut.push(strek('skisse-fra', linje, true, 'purple', 0.35 * skala))
      }
      fraFlere.forEach((c, i) => {
        const linje = strekk(c, vistRadius(c), p, r)
        if (linje) ut.push(strek(`skisse-fra-${i}`, linje, true, 'purple', 0.35 * skala))
      })
      if (til) {
        const linje = strekk(til, vistRadius(til), p, r)
        if (linje) ut.push(strek('skisse-til', linje.reverse(), true, 'purple', 0.35 * skala))
      }
      return ut
    }
    if (verktøy === 'klipp' && (strøk || klippforslag)) {
      const ut: Kartobjekt[] = []
      // Forslagene står i rødt like utenfor ringen, som ligger over kartet
      // og ville skjult dem — og så synes det ringen dekker, til de er brukt.
      // Stiplet er et forslag; hel og fylt med buer er valgt.
      for (const [id, liste] of klippforslag?.ringer ?? []) {
        const post = event.controls.find((c) => c.id === id)
        if (!post) continue
        liste.forEach((k, i) => {
          // En klamme: to buer med ender, så den synes mot kartet i enhver zoom.
          const ytre = bue(post, ringradius * 1.32, k.fra, k.til - k.fra)
          const indre = bue(post, ringradius * 1.14, k.fra, k.til - k.fra).reverse()
          const valgt = klippValgt.has(forslagsnøkkel(id, i))
          ut.push(strek(`klippforslag-${id}-${i}`, [...ytre, ...indre, ytre[0]!], !valgt, FORSLAGSFARGE))
          if (valgt) {
            for (const [n, r] of [1.2, 1.26].entries()) {
              ut.push(strek(`klippforslag-${id}-${i}-${n}`, bue(post, ringradius * r, k.fra, k.til - k.fra), false, FORSLAGSFARGE))
            }
          }
        })
      }
      // Langs et strekk er forslaget en ramme rundt biten som klippes.
      const side = ringradius * 0.22
      ;(klippforslag?.strekk ?? []).forEach((f, j) => {
        const bane = vistBane(event, f.fraId, f.tilId)
        f.klipp.forEach((k, i) => {
          const midt = baneutsnitt(bane, k.fra, k.fra + k.lengde)
          if (midt.length < 2) return
          const venstre = sideforskjøvet(midt, side)
          const høyre = sideforskjøvet(midt, -side).reverse()
          const valgt = klippValgt.has(strekknøkkelFor(j, i))
          ut.push(strek(`strekkforslag-${j}-${i}`, [...venstre, ...høyre, venstre[0]!], !valgt, FORSLAGSFARGE))
          if (valgt) {
            for (const [n, d] of [side / 3, -side / 3].entries()) {
              ut.push(strek(`strekkforslag-${j}-${i}-${n}`, sideforskjøvet(midt, d), false, FORSLAGSFARGE))
            }
          }
        })
      })
      if (strøk) ut.push(strek('strøk', strøkbane(strøk, event, ringradius, vistBane), false, '0,1,1,0', 0.6))
      return ut
    }
    if (strøk) return [strek('strøk', strøkbane(strøk, event, ringradius, vistBane), false, '0,1,1,0', 0.6)]
    if (verktøy === 'maskering') {
      // Kurven slik den blir, med punktene som er satt og håndtaket som dras ut.
      const siste = tegner.at(-1)
      const under: Kurvepunkt | null =
        maskedrag ??
        (peker && siste && Math.hypot(peker.x - siste.x, peker.y - siste.y) > ringradius * 0.1
          ? {
              ...(shift.current ? låsRetning(siste, peker) : peker),
              ...(maskepunkt === 'myk' ? { myk: true } : {}),
            }
          : null)
      const punkter = under ? [...tegner, under] : tegner
      const r = ringradius * 0.12
      const merke = (p: Punkt, i: string) =>
        strek(`tegner-anker-${i}`, [...rektangel({ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r }), { x: p.x - r, y: p.y - r }])
      const ut: Kartobjekt[] = punkter.map((p, i) => merke(p, String(i)))
      if (punkter.length >= 2) {
        const lukket = punkter.length >= 3
        const linje = kurvelinje(punkter, lukket)
        ut.push(strek('tegner', lukket ? [...linje, linje[0]!] : linje, true))
      }
      if (maskedrag && (maskedrag.hx || maskedrag.hy)) {
        const { x, y, hx = 0, hy = 0 } = maskedrag
        ut.push(
          strek('tegner-arm', [{ x: x - hx, y: y - hy }, { x: x + hx, y: y + hy }], false, 'purple', 0.2),
          merke({ x: x + hx, y: y + hy }, 'ut'),
          merke({ x: x - hx, y: y - hy }, 'inn'),
        )
      }
      return ut
    }
    if (tegner.length === 0) return []
    if (verktøy === 'linjal' || verktøy === 'areal') return []
    // Det som tegnes, vises stiplet til det er ferdig — med pekeren som neste
    // punkt, så formen kan ses før den settes. Shift låser til 45°/90° eller 1:1.
    const aktivPeker =
      peker && shift.current && tegner.length > 0
        ? toHjørner
          ? låsKvadrat(tegner[0]!, peker)
          : låsRetning(tegner.at(-1)!, peker)
        : peker
    let punkter: Punkt[]
    if (toHjørner) {
      const [a] = tegner
      if (verktøy === 'ellipse' && aktivPeker) {
        const cx = (a!.x + aktivPeker.x) / 2
        const cy = (a!.y + aktivPeker.y) / 2
        punkter = ellipsePunkter(
          cx,
          cy,
          Math.abs(aktivPeker.x - a!.x) / 2,
          Math.abs(aktivPeker.y - a!.y) / 2,
        )
      } else if (verktøy === 'kartform' && kartformring && aktivPeker) {
        // Formen slik den blir, i ruta mellom de to hjørnene.
        const form = formIRuta(kartformring, boks([a!, aktivPeker]))
        punkter = [...form, form[0]!]
      } else {
        punkter = aktivPeker ? [...rektangel(a!, aktivPeker), a!] : tegner
      }
    } else {
      punkter = aktivPeker ? [...tegner, aktivPeker] : tegner
      if (verktøy === 'kartform' && kartform.myk && punkter.length >= 3) {
        const myk = mykRing(punkter)
        punkter = [...myk, myk[0]!]
      } else if ((hvittverktøy || verktøy === 'område' || verktøy === 'stengt-område' || verktøy === 'filterområde') && punkter.length >= 3) {
        punkter = [...punkter, tegner[0]!]
      }
    }
    if (verktøy === 'korridor') {
      // Korridoren slik den blir, mens den tegnes: det hvite rundt og midtlinja.
      const standardBredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
      const base =
        fortsetter?.slag === 'objekt'
          ? (event.objekter ?? []).find((o) => o.id === fortsetter.id && o.art === 'korridor')
          : undefined
      const bredde = base
        ? korridorbredde(base, fortsetter!.ende === 'start' ? 0 : base.punkter.length - 1, standardBredde)
        : standardBredde
      return [
        {
          id: 'tegner-korridor',
          art: 'korridor',
          punkter,
          bredder: punkter.map(() => bredde),
          ...(base?.kantet ? { kantet: true } : {}),
        },
      ]
    }
    if (
      verktøy === 'grense' ||
      verktøy === 'sperring' ||
      verktøy === 'kryssingsseksjon' ||
      verktøy === 'område' ||
      verktøy === 'stengt-område'
    ) {
      // Påtrykket slik det blir, ikke en tynn stiplet strek: den tykke grensa,
      // beltet bak en sperring og skraveringa i et område.
      const skala = (mm: number) => kartMm(mm, aktivtPaatrykk)
      const norm = normmål(aktivtPaatrykk)
      const symboler: Kartsymbol[] =
        verktøy === 'område' || verktøy === 'stengt-område'
          ? [{ art: verktøy === 'område' ? områdeart : 'stengt-område', punkter }]
          : verktøy === 'kryssingsseksjon'
            ? [{ art: 'kryssingsseksjon', punkter }]
            : [
                ...(verktøy === 'sperring'
                  ? [{ art: 'forbudt-område' as const, punkter: sperrebelte(punkter, skala(sperrebelteMm)) }]
                  : []),
                { art: 'forbudt-grense', punkter },
              ]
      const ut: Kartobjekt[] = []
      symboler.forEach((symbol, i) => {
        if (symbol.punkter.length < 2) return
        symbolgeometri(symbol, skala, norm).linjer.forEach((linje, j) => {
          if (linje.punkter.length >= 2) ut.push(strek(`tegner-${i}-${j}`, linje.punkter, false, 'purple', linje.bredde))
        })
      })
      // Omrisset av en flate som ikke er lukket ennå, så formen synes.
      if (verktøy === 'område' && områdeart !== 'stengt-område') ut.push(strek('tegner', punkter, true))
      return ut
    }
    const stil =
      verktøy === 'linje'
        ? linjestil
        : verktøy === 'ramme'
          ? rammestil
          : verktøy === 'ellipse'
            ? ellipsestil
            : null
    return [
      strek('tegner', punkter, true, stil?.farge ?? (verktøy === 'kutt' ? KUTTFARGE : verktøy === 'veivalg' ? LOVLIGFARGE : 'purple'), Math.max(0.35, stil?.bredde ?? 0.35)),
    ]
  }, [innsetting, aktivtPaatrykk, tegner, maskedrag, maskepunkt, verktøy, peker, toHjørner, linjestil, rammestil, ellipsestil, strøk, klippforslag, klippValgt, event, ringradius, fortsetter, penselM, penselVisker, penselbane, områdeart, sperrebelteMm, visningsskala])

  /**
   * Arket løypa skrives ut på i gjeldende målestokk, stiplet hele tiden: det
   * er kartet slik det blir på papiret. Med «Alle poster» vises arket for
   * alle postene. Er arket flyttet i utskriften, står det der.
   */
  const utskriftNøkkel = løype
    ? gyldigDel !== null
      ? `${løype.id}#${gyldigDel}`
      : løype.id
    : ''
  const arkboks = useMemo(
    () => gjeldendeArk(event, løype?.id ?? null, aktivtPaatrykk, utskriftsvalg?.[utskriftNøkkel], gyldigDel),
    [event, løype, aktivtPaatrykk, utskriftsvalg, utskriftNøkkel, gyldigDel],
  )
  /** Formen kartet har i utskriften (dreid, speilvendt, rundt), meldt fra forhåndsvisningen. */
  const [arkform, setArkform] = useState<Kartform | undefined>(undefined)
  /** Arket som dras i kartet: der draget startet, og der pekeren er nå. */
  const [arkdrag, setArkdrag] = useState<{ fra: Punkt; til: Punkt } | null>(null)
  const arkdragRef = useRef(arkdrag)
  arkdragRef.current = arkdrag
  /**
   * Rammen som trekkes med Shift eller «Velg flere» i Utskrift: det som ligger
   * helt inni den, tas med i valget når den slippes.
   */
  const [rammevalg, setRammevalg] = useState<{ fra: Punkt; til: Punkt } | null>(null)
  /** Hva draget i kartet gjør, satt med en gang draget begynner. */
  const strøkslag = useRef<'ark' | 'ramme' | null>(null)
  const rammestart = useRef<Punkt | null>(null)
  const gjeldende = useMemo<Kartobjekt[]>(() => {
    if (!arkboks) return []
    const dx = arkdrag ? arkdrag.til.x - arkdrag.fra.x : 0
    const dy = arkdrag ? arkdrag.til.y - arkdrag.fra.y : 0
    const b = { minX: arkboks.minX + dx, minY: arkboks.minY + dy, maxX: arkboks.maxX + dx, maxY: arkboks.maxY + dy }
    // Er kartet dreid på arket, ligger arket dreid i kartet; er det rundt, er
    // det sirkelen som kommer på papiret.
    const form = erLayoutModus ? arkform : undefined
    const hjørner = formarkIKartet(b, form)
    const linje = { slag: 'dashed' as const, bredde: 0.35, strek: 3, mellomrom: 1.5 }
    const ramme: Kartobjekt = {
      id: 'gjeldende-ark',
      art: 'linje',
      punkter: [...hjørner, hjørner[0]!],
      farge: '1,0.5,0,0',
      linje,
    }
    const radius = form?.rundt && arkramme ? sirkelradius(b, form, arkramme.tilKartMm) : 0
    if (radius <= 0) return [ramme]
    const midt = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
    const rundt = Array.from({ length: 73 }, (_, i) => ({
      x: midt.x + radius * Math.cos((i * 2 * Math.PI) / 72),
      y: midt.y + radius * Math.sin((i * 2 * Math.PI) / 72),
    }))
    return [ramme, { id: 'gjeldende-sirkel', art: 'linje', punkter: rundt, farge: '1,0.5,0,0', linje }]
  }, [arkboks, arkdrag, arkform, erLayoutModus, arkramme])
  /**
   * En stiplet ramme rundt hvert av flere valgte objekter som tegnes i
   * kartlaget. Tekst, bilder og postbeskrivelsen markeres selv i kartet.
   */
  const flervalgsrammer = useMemo<Kartobjekt[]>(() => {
    if (flervalg.length === 0) return []
    const valgte = new Set(flervalg)
    const ringer = [
      ...(vist.objekter ?? [])
        .filter((o) => valgte.has(o.id) && o.art !== 'tekst' && o.art !== 'bilde' && o.art !== 'beskrivelse')
        .map((o) => ({ id: o.id, punkter: o.punkter })),
      ...(vist.symboler ?? [])
        .filter((s) => s.id && valgte.has(s.id))
        .map((s) => ({ id: s.id!, punkter: s.punkter })),
    ]
    const luft = 1.5 * tilKartMm
    return ringer.map(({ id, punkter }) => {
      const b = boks(punkter)
      return {
        id: `flervalg-${id}`,
        art: 'linje' as const,
        punkter: [
          { x: b.minX - luft, y: b.minY - luft },
          { x: b.maxX + luft, y: b.minY - luft },
          { x: b.maxX + luft, y: b.maxY + luft },
          { x: b.minX - luft, y: b.maxY + luft },
          { x: b.minX - luft, y: b.minY - luft },
        ],
        farge: '1,0.5,0,0',
        linje: { slag: 'dashed' as const, bredde: 0.25, strek: 1.5, mellomrom: 0.8 },
      }
    })
  }, [flervalg, vist, tilKartMm])
  /** Hva som er valgt sammen, talt opp etter art, for panelet. */
  const flervalgArter = useMemo(() => {
    const valgte = new Set(flervalg)
    const navn = [
      ...(event.objekter ?? []).filter((o) => valgte.has(o.id)).map((o) => objektnavn(o)),
      ...(event.symboler ?? []).filter((s) => s.id && valgte.has(s.id)).map((s) => SYMBOLNAVN[s.art]),
    ]
    const tall = new Map<string, number>()
    for (const n of navn) tall.set(n, (tall.get(n) ?? 0) + 1)
    return [...tall].map(([n, k]) => (k > 1 ? `${k} × ${n.toLowerCase()}` : n.toLowerCase()))
  }, [flervalg, event])
  const rammestrek = useMemo<Kartobjekt[]>(() => {
    if (!rammevalg) return []
    const { fra: a, til: b } = rammevalg
    return [
      {
        id: 'rammevalg',
        art: 'linje',
        punkter: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a],
        farge: '1,0.5,0,0',
        linje: { slag: 'dashed', bredde: 0.25, strek: 1.5, mellomrom: 0.8 },
      },
    ]
  }, [rammevalg])
  /**
   * Det layout snapper til: arket og de andre objektene på det, slik de står
   * før draget. Hvite felt utenfor (nøkkelhull) teller med hullet, og det som
   * ligger på kartet (korridorer, linjer), teller ikke.
   */
  const snappmål = useMemo<{ id: string; boks: Boks }[]>(() => {
    if (!erLayoutModus) return []
    const lagtLøype = visUtkast.event.courses.find((l) => l.id === løypeId)?.id ?? null
    const ark = (k: number) => {
      const a = beskrivelsesark(visUtkast.event, løypeRå, k, { del: gyldigDel, variant: gyldigVariant })
      return { kolonner: a.kolonner, rader: a.rader }
    }
    const mål: { id: string; boks: Boks }[] = []
    if (arkboks) mål.push({ id: '', boks: arkboks })
    for (const o of objekterIVisningen(visUtkast.event.objekter ?? [], lagtLøype, gyldigDel)) {
      if (o.art === 'korridor' || o.art === 'linje') continue
      const b = layoutboks(o, o.art === 'beskrivelse' ? ark : undefined)
      if (b) mål.push({ id: o.id, boks: b })
    }
    return mål
  }, [erLayoutModus, visUtkast, løypeId, løypeRå, gyldigDel, gyldigVariant, arkboks])
  snappRef.current = (id, p) => {
    if (!erLayoutModus || shift.current || alt.current || !kartet || !valgtObjektId) return { p }
    const o = (visUtkast.event.objekter ?? []).find((k) => k.id === valgtObjektId)
    if (!o) return { p }
    // Hele objektet flyttes: med flytteknotten, eller i hjørnet for postbeskrivelsen.
    const anker =
      id === 'o|flytt' && SNAPPER.has(o.art)
        ? objektmidt(o)
        : id === 'o|0' && o.art === 'beskrivelse'
          ? o.punkter[0]
          : undefined
    const egen = anker && (snappmål.find((m) => m.id === o.id)?.boks ?? layoutboks(o))
    if (!anker || !egen) return { p }
    // Seks skjermpiksler, uansett zoom.
    const a = kartet.project(mmToSynth(p.x, p.y, mapData.crs) as [number, number])
    const b = kartet.project(mmToSynth(p.x + 1, p.y, mapData.crs) as [number, number])
    const pikslerPerMm = Math.hypot(b.x - a.x, b.y - a.y)
    if (!(pikslerPerMm > 0)) return { p }
    const dx0 = p.x - anker.x
    const dy0 = p.y - anker.y
    const flyttet = { minX: egen.minX + dx0, maxX: egen.maxX + dx0, minY: egen.minY + dy0, maxY: egen.maxY + dy0 }
    const andre = snappmål.filter((m) => m.id !== o.id).map((m) => m.boks)
    const { dx, dy, linjer } = snappBoks(flyttet, andre, 6 / pikslerPerMm)
    return { p: { x: p.x + dx, y: p.y + dy }, linjer }
  }
  /** Streken mellom håndtakene i ankerpunktet som er valgt i en maske. */
  const kurvearmer = useMemo<Kartobjekt[]>(() => {
    if (verktøy !== 'velg' || !valgtObjekt || valgtObjekt.kartform || kurvevalg?.id !== valgtObjekt.id) return []
    const kurve = kurveIKartet(valgtObjekt)
    const p = kurve?.[kurvevalg.i]
    if (!kurve || !p || drag?.id.startsWith('o|kn|')) return []
    const h = håndtakFor(kurve, kurvevalg.i)
    if (!h.x && !h.y) return []
    return [
      {
        id: 'kurvearm',
        art: 'linje',
        punkter: [{ x: p.x - h.x, y: p.y - h.y }, { x: p.x + h.x, y: p.y + h.y }],
        farge: '1,0.5,0,0',
        linje: { slag: 'single', bredde: 0.25 },
      },
    ]
  }, [verktøy, valgtObjekt, kurvevalg, drag])
  const snapplinjer = useMemo<Kartobjekt[]>(
    () =>
      (drag?.linjer ?? []).map((l, i) => ({
        id: `snapp-${i}`,
        art: 'linje' as const,
        punkter: [l.a, l.b],
        farge: '0,1,0,0',
        linje: { slag: 'single' as const, bredde: 0.15 },
      })),
    [drag?.linjer],
  )
  /**
   * Veivalgene i løypa som er åpen, hvert i sin farge: tydelige på strekkene det
   * ses på, og tynne på resten. Uten dem vises veiene lengden er målt langs, så man
   * kan se etter at de er riktige. De er bare i kartet i Løyper, aldri på arket.
   */
  const veivalgstreker = useMemo<Kartobjekt[]>(() => {
    const rettes = verktøy === 'veivalg' && veislag === 'lovlig'
    const målt = visLovlig && løype?.lengdemåling === 'lovlig' && (!iVeivalg || rettes)
    if (erLayoutModus || !løype || !veier || erPoengløype(løype)) return INGEN_OBJEKTER
    const skala = kartMm(1, aktivtPaatrykk) / tilKartMm
    const ut: Kartobjekt[] = []
    const strek = (id: string, punkter: Punkt[], farge: string, bredde: number, stiplet = false) =>
      ut.push({
        id,
        art: 'linje',
        punkter,
        farge,
        linje: stiplet
          ? { slag: 'dashed', bredde: bredde * skala, strek: 1.6 * skala, mellomrom: 0.7 * skala }
          : { slag: 'single', bredde: bredde * skala },
      })
    /** Veien mellom ringene, så de står fri. */
    const mellomRingene = (bane: Punkt[]) => {
      const l = banelengde(bane)
      return l > 2.5 * ringradius ? utsnitt(bane, ringradius, l - ringradius) : null
    }
    if (!rettes) {
      const iFokus = (s: VistStrekk) => iVeivalg && veifokus.has(s.nøkkel)
      // Det som ses på, ligger over resten, og veivalget som er valgt, øverst.
      const rekke = [...veivalgene.strekk].sort((p, q) => Number(iFokus(p)) - Number(iFokus(q)))
      for (const s of rekke) {
        const fokus = iFokus(s)
        const valgt = s === valgtStrekk ? plassIStrekket : null
        // Det korteste sist, så det ligger øverst der de går sammen.
        const plasser = s.valg.map((_, i) => i).reverse().sort((p, q) => Number(p === valgt) - Number(q === valgt))
        for (const i of plasser) {
          const punkter = mellomRingene(s.valg[i]!.bane)
          if (!punkter) continue
          const id = `veivalg-${s.nøkkel}-${i}`
          if (fokus) strek(`${id}-kant`, punkter, '0,0,0,0', i === valgt ? 1.5 : 1)
          strek(id, punkter, veivalgfarge(i), fokus ? (i === valgt ? 0.95 : 0.55) : 0.3)
        }
      }
    }
    for (const [fraId, tilId] of målt || rettes ? vistePar : []) {
      const fra = perId.get(fraId)
      const til = perId.get(tilId)
      if (!fra || !til) continue
      const valgt = valgtVei?.fraId === fraId && valgtVei.tilId === tilId
      const medEnder = (punkter: Punkt[]) => [{ x: fra.x, y: fra.y }, ...punkter, { x: til.x, y: til.y }]
      // Veien lengden er målt langs: den som er lagret, ikke en som er på vei.
      const lengdevei = målt && !valgt ? veier.lovlig(fraId, tilId) : undefined
      if (lengdevei && lengdevei.punkter.length > 0 && !erHeltMerket(lagredeStrekk.get(legNøkkel(fraId, tilId)), til)) {
        const punkter = mellomRingene(medEnder(lengdevei.punkter))
        if (punkter) {
          // En hvit kant under, så streken synes på alle fargene i kartet.
          strek(`lengdevei-kant-${fraId}-${tilId}`, punkter, '0,0,0,0', 0.95)
          strek(`lengdevei-vei-${fraId}-${tilId}`, punkter, LOVLIGFARGE, 0.5)
        }
      }
      const lovlig = rettes && valgt ? lovligeKnekk(fraId, tilId) : null
      if (lovlig) strek(`lovlig-${fraId}-${tilId}`, medEnder(lovlig), LOVLIGFARGE, 0.5, true)
    }
    // Den samme tomme lista, så et drag i en løype uten veivalg ikke tegner skissen på nytt.
    return ut.length > 0 ? ut : INGEN_OBJEKTER
  }, [verktøy, erLayoutModus, løype, veier, iVeivalg, veivalgene.strekk, veifokus, valgtStrekk, plassIStrekket, visLovlig, lagredeStrekk, ringradius, aktivtPaatrykk, tilKartMm, vistePar, perId, valgtVei?.fraId, valgtVei?.tilId, veislag, veimotor, drag])
  /** Bokstaven og lengden ved hvert veivalg på strekkene det ses på. */
  const veivalgslapper = useMemo<Veivalgslapp[] | undefined>(() => {
    if (!iVeivalg || (verktøy === 'veivalg' && veislag === 'lovlig')) return undefined
    const iFokus = veivalgene.strekk.filter((s) => veifokus.has(s.nøkkel))
    const alle = iFokus.flatMap((s) => s.valg.map((v, i) => ({ s, v, i })))
    const plasser = lappeplasser(alle.map(({ v }) => v.bane), 55 * veipiksel)
    return alle.map(({ s, v, i }, k) => ({
      id: `${s.nøkkel}|${i}`,
      ...plasser[k]!,
      bokstav: v.bokstav,
      // Med to strekk framme har begge en A, så lappen sier hvilket den hører til.
      tekst: `${valgtekst(v)}${v.ulovlig ? ' ulovlig?' : ''}${iFokus.length > 1 ? ` · ${strekknavn(s)}` : ''}`,
      farge: veivalgCss(i),
      valgt: s === valgtStrekk && i === plassIStrekket,
      venter: !v.fersk,
    }))
  }, [iVeivalg, verktøy, veislag, veivalgene.strekk, veifokus, veipiksel, valgtStrekk, plassIStrekket])
  /** Velger et strekk, og eventuelt et veivalg på det, med verktøyet «Veivalg» framme. */
  const velgVeivalg = (s: VistStrekk, plass: number | null) => {
    const par = { fraId: s.fra.id, tilId: s.til.id }
    setVeislag('valg')
    if (verktøy !== 'veivalg') {
      ventendeVeistrekk.current = par
      velgVerktøy('veivalg')
      setVeislag('valg')
    } else setVeistrekk(par)
    setTegner([])
    setVeiplass(plass)
  }
  const hjelpestreker = useMemo(
    () => [...gjeldende, ...veivalgstreker, ...skisse, ...flervalgsrammer, ...rammestrek, ...snapplinjer, ...kurvearmer],
    [gjeldende, veivalgstreker, skisse, flervalgsrammer, rammestrek, snapplinjer, kurvearmer],
  )

  /**
   * Hvor langt et hvitt felt utenfor et område går: hele kartet, med god
   * margin, så det også dekker papiret rundt kartet.
   */
  const ytterkant = (ring: Punkt[]): Boks => {
    const b = boks([...ring, { x: kartboks.minX, y: kartboks.minY }, { x: kartboks.maxX, y: kartboks.maxY }])
    const margin = 40 * tilKartMm
    return {
      minX: b.minX - margin,
      minY: b.minY - margin,
      maxX: b.maxX + margin,
      maxY: b.maxY + margin,
    }
  }

  // --- Trykk i kartet ---
  /** Legger et nytt layoutobjekt i utkastet, og velger det. */
  const nyttObjekt = (objekt: Omit<Kartobjekt, 'id' | 'løyper'>) => {
    const løyper = løyperForNyttObjekt(objekt.art, løype?.id ?? null)
    const ny = leggTilObjekt(visUtkast, {
      ...objekt,
      ...arkmerke,
      ...(løyper ? { løyper } : {}),
      ...(løype && gyldigDel !== null ? { deler: { [løype.id]: [gyldigDel] } } : {}),
    })
    gjør(ny.utkast)
    setVerktøy('velg')
    setTegner([])
    setPeker(null)
    setValgtId(null)
    setValgtObjektId(ny.id)
  }

  /**
   * En korridor langs punktene, med standardbredden i hvert punkt. Den
   * følger kartet, ikke arket, så den merkes ikke med arket den er lagt ut på.
   */
  const lagKorridor = (punkter: Punkt[], mer: Partial<Kartobjekt> = {}) => {
    const bredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
    const ny = leggTilObjekt(visUtkast, {
      art: 'korridor',
      punkter,
      bredder: punkter.map(() => bredde),
      nordlinjer: true,
      ...mer,
      ...(løype ? { løyper: [løype.id] } : {}),
      ...(løype && gyldigDel !== null ? { deler: { [løype.id]: [gyldigDel] } } : {}),
    })
    gjør(ny.utkast)
    setVerktøy('velg')
    setTegner([])
    setPeker(null)
    setValgtId(null)
    setValgtObjektId(ny.id)
  }
  /**
   * Skrapepenselen: et drag i kartet blir et penselstrøk — en korridor med
   * penselens bredde langs draget (`lib/pensel.ts`) — og et trykk en flekk.
   * Med «Visk ut» eller Alt holdt nede legges det hvite tilbake der draget
   * går. Verktøyet blir stående, så man kan skrape videre.
   */
  const penselstrøk = {
    start: (p: Punkt) => {
      setPenselbane({ punkter: [p], visker: penselVisker || alt.current })
      return true
    },
    flytt: (p: Punkt) => {
      const b = penselbaneRef.current
      if (!b) return
      const siste = b.punkter.at(-1)!
      const steg = meterTilKartMm(penselM, aktivtPaatrykk.kartmålestokk) / 8
      if (Math.hypot(p.x - siste.x, p.y - siste.y) < steg) return
      setPenselbane({ ...b, punkter: [...b.punkter, p] })
    },
    slutt: (p: Punkt, dratt: boolean) => {
      const b = penselbaneRef.current
      setPenselbane(null)
      if (!b) return
      const bane = dratt ? [...b.punkter, p] : [b.punkter[0]!]
      const bredde = meterTilKartMm(penselM, aktivtPaatrykk.kartmålestokk)
      if (b.visker) {
        const ider = new Set(
          objekterFor(event, løype?.id ?? null, gyldigDel)
            .filter(erPenselstrøk)
            .map((o) => o.id),
        )
        const ny = viskUt(visUtkast, ider, bane, bredde / 2, STANDARD_KORRIDOR_MM)
        if (ny !== visUtkast) gjør(ny)
        return
      }
      const punkter = penselpunkter(bane, bredde)
      gjør(
        leggTilObjekt(visUtkast, {
          art: 'korridor',
          pensel: true,
          kantet: true,
          punkter,
          bredder: punkter.map(() => bredde),
          nordlinjer: true,
          ...(løype ? { løyper: [løype.id] } : {}),
          ...(løype && gyldigDel !== null ? { deler: { [løype.id]: [gyldigDel] } } : {}),
        }).utkast,
      )
    },
    avbryt: () => setPenselbane(null),
  }
  /**
   * Et område med eget kartinnhold (`lib/filteromrade.ts`): kartet inni
   * tegnes med symbolgruppene i `filterområdevalg` tatt bort. Det følger
   * kartet, ikke arket, som en korridor.
   */
  const lagFilterområde = (ring: Punkt[]) => {
    const ny = leggTilObjekt(visUtkast, {
      art: 'filterområde',
      punkter: utenDoble(ring),
      filter: { skjul: filterområdevalg },
      ...(løype ? { løyper: [løype.id] } : {}),
      ...(løype && gyldigDel !== null ? { deler: { [løype.id]: [gyldigDel] } } : {}),
    })
    gjør(ny.utkast)
    setVerktøy('velg')
    setTegner([])
    setPeker(null)
    setValgtId(null)
    setValgtObjektId(ny.id)
  }
  /**
   * Innfelt kart (`lib/innfelt.ts`): området mellom de to hjørnene i større
   * målestokk, i ei ramme i hjørnet av arket der det dekker minst av løypa.
   */
  const lagInnfelt = (a: Punkt, b: Punkt) => {
    const område = boks([a, b])
    const { utskriftsmålestokk, kartmålestokk } = aktivtPaatrykk
    const størrelse = { bredde: område.maxX - område.minX, høyde: område.maxY - område.minY }
    // Et dobbelttrykk er ikke et område.
    if (Math.min(størrelse.bredde, størrelse.høyde) < 2 * tilKartMm) return
    const ark = arkboks ?? område
    const papir = { bredde: (ark.maxX - ark.minX) / tilKartMm, høyde: (ark.maxY - ark.minY) / tilKartMm }
    const målestokk = foreslåttMålestokk(størrelse, papir, utskriftsmålestokk, kartmålestokk)
    nyttObjekt({
      art: 'ramme',
      punkter: plassPåArket(område, målestokk, ark, utskriftsmålestokk, kartmålestokk, iLøypa.map((c) => ({ x: c.x, y: c.y }))),
      farge: 'purple',
      linje: { slag: 'single', bredde: 0.5, hjørne: 3 },
      innfelt: { midt: { x: (område.minX + område.maxX) / 2, y: (område.minY + område.maxY) / 2 }, målestokk },
    })
  }
  /** Midtlinja i en korridor gjennom postene, med knekkene i strekkene. */
  const korridorbane = (ider: readonly string[]): Punkt[] => {
    const punkter: Punkt[] = []
    ider.forEach((id, i) => {
      const neste = ider[i + 1]
      const post = perId.get(id)
      // Hvert strekk uten sitt siste punkt, som er det første i det neste.
      if (neste) punkter.push(...strekkbane(vist, id, neste).slice(0, -1))
      else if (post) punkter.push({ x: post.x, y: post.y })
    })
    return utenDoble(punkter)
  }
  /** Korridor langs løypa som er åpen. */
  const korridorLangsLøypa = () => {
    const punkter = korridorbane(iLøypa.map((c) => c.id))
    if (punkter.length >= 2) lagKorridor(punkter)
  }
  /**
   * Veiene en korridor kan gå videre fra en post i løypa: til hver av postene
   * etter den. Vises alle variantene i en gaflet løype, er det ingen
   * rekkefølge, og da er det bare strekkene ut fra posten.
   */
  const korridorveier = (plass: number): string[][] => {
    const fra = iLøypa[plass]
    if (!fra) return []
    if (alleVar) return vistePar.filter(([a]) => a === fra.id).map(([a, b]) => [a, b])
    const ut: string[][] = []
    const vei = [fra.id]
    for (const c of iLøypa.slice(plass + 1)) {
      // Drag som ikke er med i visningen, er hoppet over: der går ingen vei.
      if (!vistePar.some(([a, b]) => a === vei[vei.length - 1] && b === c.id)) break
      vei.push(c.id)
      ut.push([...vei])
    }
    return ut
  }
  /** Posten slik den heter på kartet, med koden bak når det er nummeret som står der. */
  const korridorpost = (c: Control) => {
    const nr = etiketter?.get(c.id)
    return c.kind !== 'normal' ? strekkende(c) : nr && nr !== c.code ? `${nr} (${c.code ?? '?'})` : (c.code ?? '?')
  }
  /**
   * Korridor på deler av en ellers vanlig løype, med postene underveis inni:
   * det er bare hvitt langs den, strekene mellom postene er borte, og kanten
   * går fra ring til ring.
   */
  const korridorMellom = (ider: string[]) => {
    const bane = korridorbane(ider)
    if (bane.length < 2) return
    lagKorridor(bane, {
      belte: meterTilKartMm(STANDARD_BELTE_M, aktivtPaatrykk.kartmålestokk),
      utenStrekk: true,
      // Kanten er like tykk på arket som strekene i løypa.
      linje: { slag: 'single', bredde: Math.round(mmPåUtskrift(normmål(aktivtPaatrykk).strek, aktivtPaatrykk) * 20) / 20 },
      farge: 'purple',
    })
  }

  /** En kartform: et hvitt felt som dekker alt utenfor formen, med størrelsen i boksen rundt. */
  const lagKartform = (form: Punkt[]) => {
    if (form.length < 3) return
    nyttObjekt({ art: 'whiteout', punkter: hvittUtenfor(form, ytterkant(form)), kartform: true })
  }
  const lagHvittFelt = (ring: Punkt[]) => {
    if (verktøy === 'kartform') {
      // To hjørner gir ruta formen fyller; ellers er ringen formen selv.
      lagKartform(kartformring ? formIRuta(kartformring, boks(ring)) : kartform.myk ? mykRing(ring) : ring)
      return
    }
    nyttObjekt({
      art: 'whiteout',
      punkter: hvitt.utenfor ? hvittUtenfor(ring, ytterkant(ring)) : ring,
      // Et felt man tegner selv, slipper nordlinjene gjennom; arkmalenes gjør det ikke.
      nordlinjer: true,
    })
  }
  /** Masken: et hvitt felt som dekker alt utenfor kurven gjennom punktene. */
  const lagMaske = (punkter: Kurvepunkt[]) => {
    if (punkter.length < 3) return
    nyttObjekt({ art: 'whiteout', ...kurvefelt(punkter, ytterkant) })
    setKurvevalg(null)
  }
  /**
   * «Masker kartet»: et trykk setter et punkt, og et drag drar ut håndtaket i
   * det, så kurven går i den retningen — som buene i kartredigereren. Et
   * trykk på det første punktet lukker masken.
   */
  const maskestrøk = {
    start: (råP: Punkt, piksel: number) => {
      const første = tegner[0]
      const siste = tegner.at(-1)
      const nær = (q: Punkt | undefined, piksler: number) =>
        Boolean(q && Math.hypot(q.x - råP.x, q.y - råP.y) < piksler * piksel)
      const p = shift.current && siste ? låsRetning(siste, råP) : råP
      const punkt: Kurvepunkt = { x: p.x, y: p.y, ...(maskepunkt === 'myk' ? { myk: true } : {}) }
      // Det andre trykket i et dobbeltklikk er ikke et nytt punkt.
      const slag = tegner.length >= 3 && nær(første, 12) ? 'lukk' : nær(siste, 5) ? 'dobbelt' : 'nytt'
      maskedragRef.current = { punkt, slag }
      setMaskedrag(slag === 'nytt' ? punkt : null)
      return true
    },
    flytt: (p: Punkt) => {
      const d = maskedragRef.current
      if (!d || d.slag !== 'nytt') return
      const q = shift.current ? låsRetning(d.punkt, p) : p
      d.punkt = { x: d.punkt.x, y: d.punkt.y, hx: q.x - d.punkt.x, hy: q.y - d.punkt.y }
      setMaskedrag(d.punkt)
    },
    slutt: () => {
      const d = maskedragRef.current
      maskestrøk.avbryt()
      if (d?.slag === 'lukk') lagMaske(tegner)
      else if (d?.slag === 'nytt') setTegner((t) => [...t, d.punkt])
    },
    avbryt: () => {
      maskedragRef.current = null
      setMaskedrag(null)
    },
  }
  /** Formen lagt rundt løypa som er åpen, så liten som mulig med litt luft til postene. */
  const kartformRundtLøypa = () => {
    if (!kartformring || iLøypa.length === 0) return
    const b = boks(kartformring)
    const led = Math.max(b.maxX - b.minX, b.maxY - b.minY)
    const mx = (b.minX + b.maxX) / 2
    const my = (b.minY + b.maxY) / 2
    const omriss = [kartformring.flatMap((q) => [(q.x - mx) / led, (q.y - my) / led])]
    const punkter = iLøypa.flatMap((post, i) => {
      const neste = iLøypa[i + 1]
      return neste ? strekkbane(vist, post.id, neste.id) : [{ x: post.x, y: post.y }]
    })
    const plass = plasserOmriss(omriss, punkter, ringradius * 2)
    const ring = plass ? omrissIKartet(omriss, plass)[0] : undefined
    if (ring) lagKartform(ring)
  }
  /** Leser omrisset i en SVG-fil, og velger det som formen som settes ut. */
  const lesKartformFil = async (fil: File | undefined) => {
    if (!fil) return
    try {
      const ring = enhetsring(størsteRing(omrissFraSvg(await fil.text())))
      if (ring.length < 3) throw new Error('Fant ingen lukket form i SVG-fila.')
      setKartform((k) => ({ ...k, form: 'svg', svg: ring }))
      setKartformFeil(null)
      setTegner([])
    } catch (err) {
      setKartformFeil(err instanceof Error ? err.message : 'Klarte ikke å lese SVG-fila.')
    }
  }

  /** Legger nytt påtrykk i utkastet, og velger det. */
  const nyttSymbol = (symbol: Pick<Kartsymbol, 'art' | 'punkter' | 'vinkel' | 'sperrebelte'>) => {
    const ny = leggTilSymbol(utkast, {
      ...symbol,
      ...(løype ? { løyper: [løype.id] } : {}),
      ...(løype && gyldigDel !== null ? { deler: { [løype.id]: [gyldigDel] } } : {}),
    })
    gjør(ny.utkast)
    setVerktøy('velg')
    setTegner([])
    setPeker(null)
    setValgtId(null)
    setValgtObjektId(ny.id)
  }
  const lagOmråde = (ring: Punkt[]) => nyttSymbol({ art: områdeart, punkter: ring })

  /** Starter forlengelse fra starten eller slutten av en eksisterende korridor, linje eller grense. */
  const startFortsett = (slag: 'objekt' | 'symbol', id: string, ende: 'start' | 'slutt') => {
    const mål =
      slag === 'objekt'
        ? (event.objekter ?? []).find((o) => o.id === id)
        : (event.symboler ?? []).find((s) => s.id === id)
    if (!mål || mål.punkter.length < 2) return
    const v: Verktøy | null =
      mål.art === 'korridor'
        ? 'korridor'
        : mål.art === 'linje' || mål.art === 'linjetekst'
          ? mål.art
          : mål.art === 'forbudt-grense'
            ? 'grense'
            : mål.art === 'kryssingsseksjon'
              ? 'kryssingsseksjon'
              : null
    if (!v || !tillatteVerktøy.has(v)) return
    const anker = ende === 'start' ? mål.punkter[0]! : mål.punkter[mål.punkter.length - 1]!
    setVerktøy(v)
    setFortsetter({ slag, id, ende })
    setTegner([anker])
    setPeker(null)
    setÅpenGruppe(null)
    setValgtId(null)
    setValgtObjektId(id)
    setFeil(null)
  }

  /** Deler en åpen polylinje (korridor, linje, grense, kryssingsseksjon) i to ved punkt `indeks`. */
  const delVedPunkt = (slag: 'objekt' | 'symbol', id: string, indeks: number) => {
    if (slag === 'objekt') {
      const o = (event.objekter ?? []).find((x) => x.id === id)
      if (!o) return
      const delt = delPunkter(o.punkter, indeks)
      if (!delt) return
      const [delA, delB] = delt
      const standardBredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
      const bredder =
        o.art === 'korridor'
          ? delBredder(
              o.punkter.map((_, j) => korridorbredde(o, j, standardBredde)),
              indeks,
            )
          : null
      const etterA = endreObjekt(visUtkast, o.id, {
        punkter: delA,
        ...(bredder ? { bredder: bredder[0] } : {}),
      })
      const { id: _gammelId, ...rest } = o
      const etterB = leggTilObjekt(etterA, {
        ...rest,
        punkter: delB,
        ...(bredder ? { bredder: bredder[1] } : {}),
      })
      gjør(etterB.utkast)
      setValgtObjektId(etterB.id)
    } else {
      const s = (event.symboler ?? []).find((x) => x.id === id)
      if (!s) return
      const delt = delPunkter(s.punkter, indeks)
      if (!delt) return
      const [delA, delB] = delt
      const etterA = endreSymbol(utkast, id, { punkter: delA })
      const { id: _gammelId, ...rest } = s
      const etterB = leggTilSymbol(etterA, { ...rest, punkter: delB })
      gjør(etterB.utkast)
      setValgtObjektId(etterB.id)
    }
  }

  /** Setter inn et nytt punkt på en kant i en polylinje eller flate. */
  const settInnPunktPå = (slag: 'objekt' | 'symbol', id: string, etter: number, punkt: Punkt) => {
    if (slag === 'objekt') {
      const o = (event.objekter ?? []).find((x) => x.id === id)
      if (!o) return
      const standardBredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
      gjør(
        endreObjekt(visUtkast, o.id, {
          punkter: settInnPunkt(o.punkter, etter, punkt),
          ...(o.art === 'korridor'
            ? { bredder: bredderMedNyttPunkt(o, etter, standardBredde) }
            : {}),
        }),
      )
    } else {
      const s = (event.symboler ?? []).find((x) => x.id === id)
      if (!s) return
      gjør(endreSymbol(utkast, id, { punkter: settInnPunkt(s.punkter, etter, punkt) }))
    }
  }

  /** Fjerner ett punkt fra en polylinje eller flate (holder korridorbredder i synk). */
  const fjernPunktFra = (slag: 'objekt' | 'symbol', id: string, indeks: number, lukket: boolean) => {
    if (slag === 'objekt') {
      const o = (event.objekter ?? []).find((x) => x.id === id)
      if (!o) return
      const punkter = fjernPunkt(o.punkter, indeks, lukket)
      if (!punkter) return
      const standardBredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
      gjør(
        endreObjekt(visUtkast, o.id, {
          punkter,
          ...(o.art === 'korridor' ? { bredder: bredderUtenPunkt(o, indeks, standardBredde) } : {}),
        }),
      )
    } else {
      const s = (event.symboler ?? []).find((x) => x.id === id)
      if (!s) return
      const punkter = fjernPunkt(s.punkter, indeks, lukket)
      if (!punkter) return
      gjør(endreSymbol(utkast, id, { punkter }))
    }
  }

  const fullførTegning = () => {
    if (fortsetter && tegner.length >= 2) {
      const nye = tegner.slice(1)
      if (fortsetter.slag === 'objekt') {
        const o = (event.objekter ?? []).find((x) => x.id === fortsetter.id)
        if (o) {
          const standardBredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
          const ankerIdx = fortsetter.ende === 'start' ? 0 : o.punkter.length - 1
          gjør(
            endreObjekt(visUtkast, o.id, {
              punkter: forlengPunkter(o.punkter, fortsetter.ende, nye),
              ...(o.art === 'korridor'
                ? {
                    bredder: forlengBredder(
                      o.punkter.map((_, j) => korridorbredde(o, j, standardBredde)),
                      fortsetter.ende,
                      nye.length,
                      korridorbredde(o, ankerIdx, standardBredde),
                    ),
                  }
                : {}),
            }),
          )
          setValgtObjektId(o.id)
        }
      } else {
        const s = (event.symboler ?? []).find((x) => x.id === fortsetter.id)
        if (s) {
          gjør(
            endreSymbol(utkast, fortsetter.id, {
              punkter: forlengPunkter(s.punkter, fortsetter.ende, nye),
            }),
          )
          setValgtObjektId(fortsetter.id)
        }
      }
      setFortsetter(null)
      setVerktøy('velg')
      setTegner([])
      setPeker(null)
      setValgtId(null)
      return
    }
    if (verktøy === 'veivalg') {
      // Et dobbeltklikk gir det samme punktet flere ganger.
      if (tegner.length >= 2) settVei(utenDoble(tegner).slice(1))
      return
    }
    if (verktøy === 'linjal' && tegner.length >= 2) {
      setFerdigMåling({ modus: 'linje', punkter: tegner })
      setTegner([])
      setPeker(null)
      return
    }
    if (verktøy === 'areal' && tegner.length >= 3) {
      setFerdigMåling({ modus: 'flate', punkter: tegner })
      setTegner([])
      setPeker(null)
      return
    }
    if (verktøy === 'maskering' && tegner.length >= 3) {
      lagMaske(tegner)
    } else if (hvittverktøy && !toHjørner && tegner.length >= 3) {
      lagHvittFelt(tegner)
    } else if (verktøy === 'område' && tegner.length >= 3) {
      lagOmråde(tegner)
    } else if (verktøy === 'stengt-område' && tegner.length >= 3) {
      nyttSymbol({ art: 'stengt-område', punkter: tegner })
    } else if (verktøy === 'filterområde' && tegner.length >= 3) {
      lagFilterområde(tegner)
    } else if (verktøy === 'grense' && tegner.length >= 2) {
      nyttSymbol({ art: 'forbudt-grense', punkter: tegner })
    } else if (verktøy === 'sperring' && utenDoble(tegner).length >= 2) {
      // Grensa med beltet bak; beltet lages og følger grensa (lib/sperring.ts).
      nyttSymbol({
        art: 'forbudt-grense',
        punkter: utenDoble(tegner),
        sperrebelte: kartMm(sperrebelteMm, aktivtPaatrykk),
      })
    } else if (verktøy === 'kryssingsseksjon' && tegner.length >= 2) {
      nyttSymbol({ art: 'kryssingsseksjon', punkter: tegner })
    } else if (verktøy === 'kutt' && tegner.length >= 2) {
      // Et dobbeltklikk i sluttposten gir det samme punktet flere ganger.
      const punkter = utenDoble(tegner)
      if (punkter.length >= 2) nyttSymbol({ art: 'kutt', punkter })
    } else if (verktøy === 'forbudt-rute' && forbudtForm === 'linje' && tegner.length >= 2) {
      // Plasserer enkeltkryss langs linja, så hvert kryss er et gyldig Purple Pen-objekt.
      const punkter = langsLinja(tegner, kartMm(4, aktivtPaatrykk))
      const plasser = punkter.length > 0 ? punkter : [tegner[0]!]
      let neste = utkast
      let sisteId: string | null = null
      for (const q of plasser) {
        const ny = leggTilSymbol(neste, {
          art: 'forbudt-rute',
          punkter: [q],
          ...(løype ? { løyper: [løype.id] } : {}),
        })
        neste = ny.utkast
        sisteId = ny.id
      }
      gjør(neste)
      setVerktøy('velg')
      setTegner([])
      setPeker(null)
      setValgtId(null)
      setValgtObjektId(sisteId)
    } else if (verktøy === 'korridor' && tegner.length >= 2) {
      lagKorridor(tegner)
    } else if (verktøy === 'linjetekst' && tegner.length >= 2) {
      nyttObjekt({
        art: 'linjetekst',
        punkter: tegner,
        tekst: 'Tekst langs linje',
        farge: 'purple',
        skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: STANDARD_LINJETEKSTHØYDE },
      })
    } else if (verktøy === 'linje' && tegner.length >= 2) {
      nyttObjekt({
        art: 'linje',
        punkter: tegner,
        farge: linjestil.farge,
        linje: strekFra(linjestil),
      })
    }
  }

  const trykkLayout = (v: Layoutverktøy, råP: Punkt) => {
    const p =
      shift.current && tegner.length > 0
        ? toHjørner
          ? låsKvadrat(tegner[0]!, råP)
          : låsRetning(tegner.at(-1)!, råP)
        : råP
    if ((v === 'whiteout' || v === 'kartform') && hvittNå.form === 'rektangel') {
      if (tegner.length === 0) setTegner([p])
      else lagHvittFelt(rektangel(tegner[0]!, p))
    } else if (v === 'whiteout' || v === 'kartform' || v === 'område' || v === 'stengt-område' || v === 'filterområde') {
      // Et trykk på det første punktet lukker flata, som i tegneprogrammer.
      const første = tegner[0]
      if (
        første &&
        tegner.length >= 3 &&
        Math.hypot(første.x - p.x, første.y - p.y) < ringradius * 0.5
      ) {
        if (v === 'område') lagOmråde(tegner)
        else if (v === 'filterområde') lagFilterområde(tegner)
        else if (v === 'stengt-område') nyttSymbol({ art: 'stengt-område', punkter: tegner })
        else lagHvittFelt(tegner)
      } else setTegner((t) => [...t, p])
    } else if (v === 'linje' || v === 'linjetekst' || v === 'korridor' || v === 'grense' || v === 'sperring' || v === 'kryssingsseksjon') {
      setTegner((t) => [...t, p])
    } else if (v === 'kutt') {
      // Kuttingen hører til en løype; i «Alle poster» er det ingen å legge den i.
      if (!løype) return
      // Trykkes det i en post, står punktet midt i den, så kuttet følger
      // ringen og vet hvilke poster det hopper over.
      const post = postIKutt(p, iLøypa, (c) => c, () => ringradius)
      setTegner((t) => [...t, post ? { x: post.x, y: post.y } : p])
    } else if (v === 'forbudt-rute') {
      if (forbudtForm === 'linje') {
        setTegner((t) => [...t, p])
      } else {
        nyttSymbol({ art: 'forbudt-rute', punkter: [p] })
      }
    } else if (erPunktsymbolVerktøy(v)) {
      const art = PUNKTSYMBOL_ART[v]
      nyttSymbol({
        art,
        punkter: [p],
        ...(art === 'kryssingspunkt' ? { vinkel: 0 } : {}),
      })
    } else if (v === 'ramme') {
      if (tegner.length === 0) setTegner([p])
      else {
        nyttObjekt({
          art: 'ramme',
          punkter: [tegner[0]!, p],
          farge: rammestil.farge,
          linje: { ...strekFra(rammestil), hjørne: rammestil.hjørne ?? 0 },
        })
      }
    } else if (v === 'innfelt') {
      if (tegner.length === 0) setTegner([p])
      else lagInnfelt(tegner[0]!, p)
    } else if (v === 'ellipse') {
      if (tegner.length === 0) setTegner([p])
      else {
        nyttObjekt({
          art: 'ellipse',
          punkter: [tegner[0]!, p],
          farge: ellipsestil.farge,
          linje: strekFra(ellipsestil),
        })
      }
    } else if (v === 'tekst') {
      const tilLøper = nesteTekst === LØPERTEKST
      nyttObjekt({
        art: 'tekst',
        punkter: [p, { x: p.x + (tilLøper ? 60 : nesteTekst ? 18 : 45) * tilKartMm, y: p.y - 7 * tilKartMm }],
        // Navn er ulikt lange, og skal ikke gå ut av boksen.
        ...(tilLøper ? { krymp: true } : {}),
        tekst: nesteTekst ?? 'Tekst',
        farge: 'purple',
        skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: nesteTekst ? 6 : 4 },
      })
      setNesteTekst(null)
    } else if (v === 'bilde') {
      if (!bilde) return
      // Et godkjenningsmerke legges ut i størrelsen det har i SVG-en.
      const merke = bilde.godkjenningsmerke
      const b = (merke ? merkebreddeMm(bilde.data) : 30) * tilKartMm
      nyttObjekt({
        art: 'bilde',
        punkter: [p, { x: p.x + b, y: p.y - b * bilde.forhold }],
        tekst: bilde.navn,
        bilde: { format: bilde.format, data: bilde.data },
        ...(merke ? { godkjenningsmerke: merke } : {}),
        ...(merke && bilde.farge ? { farge: bilde.farge } : {}),
      })
      setBilde(null)
    } else if (v === 'beskrivelse') {
      nyttObjekt({
        art: 'beskrivelse',
        punkter: [p, { x: p.x + 6 * tilKartMm, y: p.y }],
      })
    }
  }

  const trykkKnekk = (p: Punkt) => {
    if (!løype) return
    // Et trykk på en knekk tar den bort; et trykk ellers lager en ny.
    for (const [fra, til] of vistePar) {
      const nr = strekkbane(event, fra, til)
        .slice(1, -1)
        .findIndex((k) => Math.hypot(k.x - p.x, k.y - p.y) < ringradius * 0.6)
      if (nr >= 0) {
        gjør(fjernKnekk(utkast, fra, til, nr))
        return
      }
    }
    const treff = finnStrekk(p)
    if (treff) gjør(leggTilKnekk(utkast, treff.fraId, treff.tilId, p))
  }

  /**
   * Et trykk på en post legger strekkene som går gjennom ringen dens i en bue
   * rundt den. Går ingen gjennom, men noen har bue rundt posten fra før, tas
   * buene bort igjen. Et trykk på et knekt eller buet strekk gjør det rett.
   */
  const trykkBue = (p: Punkt) => {
    if (!løype) return
    const post = iLøypa
      .filter((c) => c.kind === 'normal' || c.kind === 'start' || c.kind === 'finish')
      .map((c) => ({ c, d: Math.hypot(c.x - p.x, c.y - p.y) }))
      .filter(({ d }) => d < ringradius * 1.4)
      .sort((a, b) => a.d - b.d)[0]?.c
    if (!post) {
      const treff = finnStrekk(p)
      if (treff && treff.avstand < ringradius) gjør(rettUtStrekk(utkast, treff.fraId, treff.tilId))
      return
    }
    // Like langt unna ringen som strekket ellers holder seg ved endene.
    const radius = strekkuttKartMm(post.kind, aktivtPaatrykk)
    const par = new Map<string, [string, string]>()
    for (const [fra, til] of vistePar) {
      if (fra === post.id || til === post.id || fra === til) continue
      const ender = [perId.get(fra), perId.get(til)]
      if (ender.some((e) => !e || Math.hypot(e.x - post.x, e.y - post.y) < 0.01)) continue
      par.set(`${fra}|${til}`, [fra, til])
    }
    let neste = utkast
    for (const [fra, til] of par.values()) neste = bueRundtPost(neste, fra, til, post, radius)
    if (neste === utkast) {
      for (const [fra, til] of par.values()) neste = fjernBueRundtPost(neste, fra, til, post, radius)
    }
    if (neste !== utkast) gjør(neste)
  }

  /** Merker strekket som trykkes, eller tar merkinga bort — etter valget i verktøyet. */
  const trykkMerk = (p: Punkt) => {
    if (!løype) return
    const treff = finnStrekk(p)
    if (!treff || treff.avstand > ringradius * 2) return
    gjør(settMerking(utkast, treff.fraId, treff.tilId, merkevalg, treff.punkt))
  }

  /** Løypa saksa klipper ringene i, eller `null` når klippet gjelder alle løyper. */
  const klippLøypeId = løype && ringklippGjelder === 'løypa' ? løype.id : null

  /** Ringen et trykk eller drag treffer: på selve ringen, ikke inni den. */
  const ringVed = (p: Punkt) =>
    medEkstra
      .filter((c) => c.kind === 'normal')
      .find((c) => Math.abs(Math.hypot(c.x - p.x, c.y - p.y) - ringradius) < ringradius * 0.45)

  /**
   * Saksa dras over ringen eller strekket som i Purple Pen, og klipper det den
   * er dratt over. Et drag som begynner andre steder, flytter kartet.
   */
  const strøkStart = (p: Punkt): boolean => {
    if (verktøy !== 'klipp') return false
    const ved = ringVed(p)
    if (ved) {
      const v = vinkelTil(ved, p)
      setStrøk({ slag: 'ring', postId: ved.id, fra: v, siste: v, sveip: 0 })
      return true
    }
    if (!løype) return false
    const treff = finnStrekk(p)
    if (!treff || treff.avstand >= ringradius) return false
    setStrøk({ slag: 'strekk', fraId: treff.fraId, tilId: treff.tilId, a: treff.langs, b: treff.langs })
    return true
  }
  const strøkFlytt = (p: Punkt) =>
    setStrøk((s) => {
      if (!s) return s
      if (s.slag === 'ring') {
        const post = perId.get(s.postId)
        if (!post) return s
        const v = vinkelTil(post, p)
        // Hvor langt draget gikk siden sist, den korteste veien rundt.
        const d = ((((v - s.siste) % 360) + 540) % 360) - 180
        return { ...s, siste: v, sveip: s.sveip + d }
      }
      const bane = vistBane(event, s.fraId, s.tilId)
      return bane.length < 2 ? s : { ...s, b: projiser(bane, p).langs }
    })
  const strøkSlutt = (p: Punkt, dratt: boolean) => {
    const s = strøk
    setStrøk(null)
    if (!dratt || !s) return trykkKlipp(p)
    if (s.slag === 'ring') gjør(leggTilRingklipp(utkast, s.postId, s.fra, s.sveip, klippLøypeId))
    else gjør(leggTilStrekklipp(utkast, s.fraId, s.tilId, s.a, s.b))
  }

  /** Tallet på forslag som står i kartet nå. */
  const antallKlippforslag = klippforslag
    ? [...klippforslag.ringer.values()].reduce((n, liste) => n + liste.length, 0) +
      klippforslag.strekk.reduce((n, f) => n + f.klipp.length, 0)
    : 0

  /**
   * Ser etter hva ringene i løypa dekker i kartet, og viser klippene det gir
   * som forslag. Ingenting klippes før «Bruk».
   */
  const foreslåKlipp = () => {
    const indeks = mapData.indeks
    if (!indeks) return
    const strek = kartMm(normmål(aktivtPaatrykk).strek, aktivtPaatrykk)
    const finnes = ringklippSomTegnes(medEkstra, løype, normradius)
    const funn = new Map<string, Ringklipp[]>()
    for (const c of medEkstra) {
      if (c.kind !== 'normal' || funn.has(c.id)) continue
      const liste = foreslåRingklipp(indeks, c, normradius, { strek, linjer: klippLinjer, finnes: finnes.get(c.id) })
      if (liste.length > 0) funn.set(c.id, liste)
    }
    // Strekkene hører til en løype: punktene under streken, og linjene langs den.
    const strekk: Strekkforslag[] = []
    for (const [fraId, tilId] of løype ? vistePar : []) {
      const fra = perId.get(fraId)
      const til = perId.get(tilId)
      if (!fra || !til) continue
      const klipp = foreslåStrekklipp(indeks, vistBane(event, fraId, tilId), {
        strek,
        fraKutt: strekkuttKartMm(fra.kind, aktivtPaatrykk),
        tilKutt: strekkuttKartMm(til.kind, aktivtPaatrykk),
        finnes: (event.legs ?? []).find((l) => !l.courseId && l.fromId === fraId && l.toId === tilId)?.klipp,
      })
      if (klipp.length > 0) strekk.push({ fraId, tilId, klipp })
    }
    setKlippforslag({ ringer: funn, strekk })
  }

  const velgAlleKlippforslag = () => {
    const alle = new Set<string>()
    for (const [id, liste] of klippforslag?.ringer ?? []) liste.forEach((_, i) => alle.add(forslagsnøkkel(id, i)))
    ;(klippforslag?.strekk ?? []).forEach((f, j) => f.klipp.forEach((_, i) => alle.add(strekknøkkelFor(j, i))))
    setKlippValgt(alle)
  }

  /** Klipper ringene etter forslagene som er valgt, som ett grep. */
  const brukKlippforslag = () => {
    let neste = utkast
    for (const [id, liste] of klippforslag?.ringer ?? []) {
      liste.forEach((k, i) => {
        if (!klippValgt.has(forslagsnøkkel(id, i))) return
        neste = leggTilRingklipp(neste, id, k.fra, k.til - k.fra, klippLøypeId)
      })
    }
    ;(klippforslag?.strekk ?? []).forEach((f, j) =>
      f.klipp.forEach((k, i) => {
        if (!klippValgt.has(strekknøkkelFor(j, i))) return
        neste = leggTilStrekklipp(neste, f.fraId, f.tilId, k.fra, k.fra + k.lengde)
      }),
    )
    setKlippforslag(null)
    gjør(neste)
  }

  const trykkKlipp = (p: Punkt) => {
    // Ringen først: et trykk på selve ringen klipper den der.
    const ved = ringVed(p)
    // Et trykk på et forslag velger det, og et til tar det ut igjen.
    const veksle = (nøkkel: string) =>
      setKlippValgt((før) => {
        const ny = new Set(før)
        if (!ny.delete(nøkkel)) ny.add(nøkkel)
        return ny
      })
    const forslag = ved ? klippforslag?.ringer.get(ved.id) : undefined
    if (ved && forslag) {
      const i = forslagVed(forslag, vinkelTil(ved, p))
      if (i >= 0) {
        veksle(forslagsnøkkel(ved.id, i))
        return
      }
    }
    // Så forslagene langs strekket, der trykket ikke traff en ring.
    if (!ved && løype && klippforslag && klippforslag.strekk.length > 0) {
      const treff = finnStrekk(p)
      if (treff && treff.avstand < ringradius * 0.45) {
        const j = klippforslag.strekk.findIndex((f) => f.fraId === treff.fraId && f.tilId === treff.tilId)
        const i = j < 0 ? -1 : strekkforslagVed(klippforslag.strekk[j]!.klipp, treff.langs)
        if (i >= 0) {
          veksle(strekknøkkelFor(j, i))
          return
        }
      }
    }
    if (ved) {
      gjør(vekslRingklipp(utkast, ved.id, vinkelTil(ved, p), undefined, klippLøypeId))
      return
    }
    if (!løype) return
    const treff = finnStrekk(p)
    if (treff && treff.avstand < ringradius) {
      gjør(
        vekslStrekklipp(utkast, treff.fraId, treff.tilId, treff.langs, normradius * 1.2),
      )
    }
  }

  /** Hele kartet, eller utsnittet det er beskåret til. */
  const synlig = useCallback(
    () => (kropp ? kroppBounds(kropp, mapData.crs) : mapData.bounds),
    [kropp, mapData],
  )

  /**
   * Et trykk i kartet når et strekk er valgt i «Veivalg»: på en vei velges den, på
   * en post velges strekket inn til den, og ellers får strekket et nytt veivalg
   * innom punktet. Med Shift får veivalget som er valgt, et punkt til.
   */
  const trykkValg = (p: Punkt) => {
    const s = valgtStrekk
    if (!s) return
    const post = iLøypa.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < ringradius)
    if (post) {
      const inn = veistrekkene.find(([, b]) => b === post.id)
      const ut = veistrekkene.find(([a]) => a === post.id)
      const her = (par: readonly [string, string] | undefined) => par && par[0] === s.fra.id && par[1] === s.til.id
      const neste = her(inn) ? ut : (inn ?? ut)
      if (neste) velgVeistrekk(neste)
      return
    }
    const v = plassIStrekket === null ? undefined : s.valg[plassIStrekket]
    if (shift.current && v) {
      const plass = viaplass(v.bane, v.valg.via, p)
      endreValgt((q, i) => {
        if (i !== plassIStrekket) return q
        const { auto: _a, ...resten } = q
        return { ...resten, via: [...q.via.slice(0, plass), { x: p.x, y: p.y }, ...q.via.slice(plass)], grunnlag: '' }
      })
      return
    }
    const truffet = valgVed(p, veipiksel)
    if (truffet !== null) {
      setVeiplass(truffet === plassIStrekket ? null : truffet)
      return
    }
    // Et trykk langt utenfor strekket er nok ment på et annet.
    const omvei = Math.hypot(p.x - s.fra.x, p.y - s.fra.y) + Math.hypot(p.x - s.til.x, p.y - s.til.y)
    const luft = Math.hypot(s.til.x - s.fra.x, s.til.y - s.fra.y)
    const annet = omvei > 2.5 * luft + 60_000 / event.mapScale ? nærmesteVeistrekk(p) : null
    if (annet) velgVeistrekk(annet)
    else void nyttValg(p)
  }

  /** Strekket nærmest punktet, av strekene og veiene som er tegnet. */
  const nærmesteVeistrekk = (p: Punkt): readonly [string, string] | null => {
    let nærmest: { par: readonly [string, string]; avstand: number } | null = null
    for (const par of veistrekkene) {
      const [a, b] = [perId.get(par[0]), perId.get(par[1])]
      if (!a || !b) continue
      const lovlig = løype?.lengdemåling === 'lovlig' ? lovligeKnekk(...par) : null
      const valg = veivalgene.strekk.find((s) => s.nøkkel === legNøkkel(...par))?.valg ?? []
      for (const bane of [vistBane(event, par[0], par[1]), ...(lovlig ? [[a, ...lovlig, b]] : []), ...valg.map((v) => v.bane)]) {
        const { avstand } = projiser(bane, p)
        if (avstand < ringradius * 1.5 && (!nærmest || avstand < nærmest.avstand)) nærmest = { par, avstand }
      }
    }
    return (nærmest as { par: readonly [string, string] } | null)?.par ?? null
  }

  /**
   * Verktøyet «Veivalg»: et trykk på et strekk velger det. Den lovlige veien
   * tegnes punkt for punkt fra posten, og et trykk i posten den går til, gjør den
   * ferdig. Et trykk på en vei som finnes, setter inn et punkt.
   */
  const trykkVeivalg = (p: Punkt) => {
    if (!løype) return
    if (veislag === 'valg' && valgtStrekk) return trykkValg(p)
    const til = valgtVei && perId.get(valgtVei.tilId)
    if (valgtVei && til && tegner.length > 0) {
      if (Math.hypot(til.x - p.x, til.y - p.y) < ringradius * 1.1) settVei(tegner.slice(1))
      else setTegner((t) => [...t, shift.current ? låsRetning(t.at(-1)!, p) : p])
      return
    }
    const fra = valgtVei && perId.get(valgtVei.fraId)
    if (valgtVei && fra && til && veiFørDraget) {
      const treff = projiser([fra, ...veiFørDraget, til], p)
      if (treff.avstand < ringradius * 0.6) {
        const punkter = [...veiFørDraget]
        punkter.splice(treff.ledd - 1, 0, p)
        gjør(medVei(utkast, valgtVei, punkter))
        return
      }
    }
    const par = nærmesteVeistrekk(p)
    if (par) velgVeistrekk(par)
  }

  const trykk = (x: number, y: number) => {
    if (verktøy === 'velg') return
    if (verktøy === 'veivalg') return trykkVeivalg({ x, y })
    if (verktøy === 'linjal' || verktøy === 'areal') {
      if (ferdigMåling) {
        setFerdigMåling(null)
        setTegner([{ x, y }])
      } else {
        setTegner((t) => [...t, { x, y }])
      }
      return
    }
    if (verktøy === 'knekk') return trykkKnekk({ x, y })
    if (verktøy === 'bue') return trykkBue({ x, y })
    if (verktøy === 'klipp') return trykkKlipp({ x, y })
    if (verktøy === 'merk') return trykkMerk({ x, y })
    if (verktøy === 'kartutdeling' && kartutdelingForm === 'på-strekk') {
      if (!løype) return
      const treff = finnStrekk({ x, y })
      if (!treff || treff.avstand >= ringradius * 1.5) return
      const eksisterende = (event.legs ?? []).find(
        (l) => !l.courseId && l.fromId === treff.fraId && l.toId === treff.tilId,
      )?.kartutdelingPunkt
      if (
        eksisterende &&
        Math.hypot(eksisterende.x - x, eksisterende.y - y) < ringradius * 0.6
      ) {
        gjør(settKartutdelingPåStrekk(utkast, treff.fraId, treff.tilId, null))
      } else {
        gjør(settKartutdelingPåStrekk(utkast, treff.fraId, treff.tilId, treff.punkt))
      }
      return
    }
    if (erLayout(verktøy)) return trykkLayout(verktøy, { x, y })
    const slag = SLAG[verktøy]
    const p = { x, y }
    // Et trykk på en post som finnes, betyr den posten — ikke en ny oppå den.
    const treff = postVed(
      event.controls.filter((c) => c.kind === slag),
      p,
      radiusKartMm(slag, aktivtPaatrykk),
    )
    // Et trykk på starten eller målet med «Sett post» velger den. Ellers ble det
    // en ny post oppå starttrekanten, og gaflingen fra starten var ikke å finne.
    if (!treff && slag === 'normal' && verktøy !== 'klype') {
      const endepunkt =
        postVed(event.controls.filter((c) => c.kind === 'start'), p, radiusKartMm('start', aktivtPaatrykk)) ??
        postVed(event.controls.filter((c) => c.kind === 'finish'), p, radiusKartMm('finish', aktivtPaatrykk))
      if (endepunkt) {
        setVerktøy('velg')
        setValgtId(endepunkt.id)
        return
      }
    }

    /** Setter en ny post og forhåndsutfyller beste beskrivelsesforslag for vanlige poster. */
    const nyPost = (kind: ControlKind, punkt: Punkt) => {
      const ny = leggTilPost(utkast, kind, punkt, register, registerFilter)
      if (kind !== 'normal' || !mapData.indeks) return ny
      const beste = foreslaBeskrivelse(mapData.indeks, punkt, 1, { ringRadius: normradius })[0]
      return beste
        ? { ...ny, utkast: settBeskrivelse(ny.utkast, ny.id, beste.entries) }
        : ny
    }

    if (verktøy === 'klype') {
      if (!løype || erPoengløype(løype)) return
      // En post i løypa er den klypene henger på; alt annet er ekstraposten.
      if (treff && medILøypa(løype, treff.id)) {
        setValgtId(kanHaKlyper(event, løype, treff.id) ? treff.id : null)
        return
      }
      if (!klypeutgang) return
      const ny = treff ? null : nyPost('normal', p)
      gjør(settKlypepost(ny?.utkast ?? utkast, løype.id, klypeutgang, treff?.id ?? ny!.id))
      // Klar for neste post med klyper.
      setValgtId(null)
      return
    }

    if (!løype) {
      if (treff) {
        setVerktøy('velg')
        setValgtId(treff.id)
        return
      }
      const ny = nyPost(slag, p)
      gjør(ny.utkast)
      // Kryssingspunktet må som regel dreies etter gjerdet: velg det med en gang.
      if (slag === 'crossing-point') {
        setVerktøy('velg')
        setValgtId(ny.id)
      }
      return
    }

    const mellom = slag === 'normal' || slag === 'crossing-point' || slag === 'map-exchange'
    if (erGaflet && mellom) {
      if (!innsettingspunkt) return
      const ny = treff ? null : nyPost(slag, p)
      const postId = treff?.id ?? ny!.id
      const satt = settInnVedInnsettingspunkt(ny?.utkast ?? utkast, løype.id, innsettingspunkt, postId)
      // Posten står alt rett foran eller etter: da er det ingenting å sette inn.
      if (!satt.leddId) return
      gjør(satt.utkast)
      // Neste post kommer etter den som nettopp ble satt, i den samme greina.
      setValgtId(postId)
      setUtpekt({ punkt: { slag: 'etter', ledd: satt.leddId }, valgt: postId })
      visVariantMed(satt.utkast, satt.leddId)
      return
    }
    const valgtPlass = valgtId && mellom ? løype.controlIds.lastIndexOf(valgtId) : -1
    const plass = innsettingsplass(løype, valgtPlass >= 0 ? valgtPlass : undefined)
    if (treff) {
      gjør(settInnILøype(utkast, løype.id, treff.id, plass))
      if (valgtPlass >= 0) setValgtId(treff.id)
      return
    }
    const ny = nyPost(slag, p)
    let satt = settInnILøype(ny.utkast, løype.id, ny.id, plass)
    if (slag === 'crossing-point') {
      // Åpningen i symbolet legges langs løypa; den kan dreies etterpå.
      const retning = retningILøypa(satt.event, løype.id, ny.id)
      if (retning !== null) satt = settRetning(satt, ny.id, retning)
    }
    gjør(satt)
    // Var en post valgt, følger valget med: neste post kommer etter den nye.
    if (valgtPlass >= 0) setValgtId(ny.id)
    if (slag === 'map-issue' || slag === 'map-exchange') {
      setVerktøy('velg')
      setValgtId(ny.id)
    }
  }

  // Start og mål settes én gang per løype. Etterpå er det postene som står for tur.
  useEffect(() => {
    if (!løype) return
    const har = endepunkter(event, løype)
    if (verktøy === 'start' && har.start) setVerktøy('post')
    if (verktøy === 'mål' && har.mål) setVerktøy('velg')
    // Bare utkastets egne endringer skal flytte verktøyet, ikke et drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [løype?.controlIds.join(), løype?.ledd, verktøy])

  /**
   * Viser en variant som løper leddet, når varianten som er valgt, ikke gjør
   * det — ellers ville posten som settes i en annen grein, ikke synes.
   */
  const visVariantMed = (u: Løypeutkast, leddId: string) => {
    if (!gyldigVariant) return
    const l = u.event.courses.find((c) => c.id === løypeId)
    const varianter = l ? alleVarianter(u.event, l) : []
    if (varianter.find((v) => v.kode === gyldigVariant)?.leddIder.includes(leddId)) return
    setAktivVariant(varianter.find((v) => v.leddIder.includes(leddId))?.kode ?? null)
  }

  /** En plass i treet er pekt ut: neste post som settes i kartet, går inn der. */
  const settInnHer = (punkt: Innsettingspunkt) => {
    setAktivDel(null)
    setValgtId(null)
    setUtpekt({ punkt, valgt: null })
    visVariantMed(utkast, punkt.ledd)
    setVerktøy('post')
    setVisning('kart')
  }

  /** «Legg postene på merkene»: ett angresteg, og kvitteringen til kortet. */
  const leggPosterPåMerkene = (): string => {
    if (!postforslag) return ''
    const indeks = mapData.indeks
    const fraKartet = indeks
      ? (p: Punkt) => foreslaBeskrivelse(indeks, p, 1, { ringRadius: normradius })[0]?.entries
      : undefined
    const målestokk = mapData.crs.scale
    const tilDetaljen =
      indeks && målestokk
        ? (ankere: Punkt[], beskrivelse: DescriptionEntry[]) =>
            finnDetaljen(indeks, ankere, beskrivelse, { målestokk, ringRadius: normradius })
        : undefined
    const r = leggPosterFraForslag(
      utkast,
      postforslag.forslag,
      postforslag.rekkefølge,
      løypeId ?? null,
      fraKartet,
      tilDetaljen,
    )
    gjør(r.utkast)
    if (r.løypeId && r.løypeId !== løypeId) {
      setLøypeId(r.løypeId)
      setValgtId(null)
    }
    // Postene står; det som gjenstår, er å flytte dem som bommer. Et verktøy for
    // neste post ville vist et strekk fra løypa til pekeren som ingen skal legge.
    setVerktøy('velg')
    setUtpekt(null)
    setTegner([])
    const deler = [
      r.nye > 0 ? `${r.nye} ${r.nye === 1 ? 'ny post' : 'nye poster'}` : '',
      r.flyttet > 0 ? `${r.flyttet} flyttet` : '',
    ].filter(Boolean)
    let tekst = deler.length > 0 ? deler.join(', ') + '.' : 'Postene står alt på merkene.'
    if (r.løypeId) tekst += ' Satt inn i løypa i stemplingsrekkefølgen.'
    if (r.fraLøpet > 0) tekst += ` ${r.fraLøpet} med postbeskrivelsen fra løpet.`
    if (r.påDetaljen > 0)
      tekst += ` ${r.påDetaljen} flyttet til detaljen beskrivelsen sier.`
    else if (indeks) tekst += ' Beskrivelsene er det kartet foreslår.'
    if (postforslag.utenfor > 0) tekst += ` ${postforslag.utenfor} stemplinger er utenfor sporet.`
    return tekst + ' Flytt dem som bommer.'
  }

  // Auto: postene legges på merkene av seg selv, én gang, når forslagene er klare.
  const autoLagt = useRef(false)
  useEffect(() => {
    if (!onAutoLagt || autoLagt.current || !postforslag || postforslag.forslag.length === 0) return
    autoLagt.current = true
    onAutoLagt(leggPosterPåMerkene())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onAutoLagt, postforslag])

  const byttLøype = (id: string) => {
    if (id === 'ny') {
      const ny = nyLøype(utkast, '', lengdeForNyLøype(grunnPaatrykk.norm, event.mapScale, ocad))
      gjør(ny.utkast)
      setLøypeId(ny.id)
      setValgtId(null)
      const l = ny.utkast.event.courses.find((c) => c.id === ny.id)
      // En tom løype begynner med starten.
      setVerktøy(l && l.controlIds.length > 0 ? 'post' : 'start')
      return
    }
    setLøypeId(id)
    setAktivVariant(null)
    setAktivDel(null)
    setValgtId(null)
    setValgtObjektId(null)
    setTegner([])
  }

  /** Kopierer løypa og åpner kopien — den er det man vil endre på. */
  const dupliser = (id: string) => {
    const ny = dupliserLøype(utkast, id)
    if (!ny) return
    gjør(ny.utkast)
    byttLøype(ny.id)
    setVerktøy('velg')
  }

  const slett = (id: string) => {
    const l = utkast.event.courses.find((c) => c.id === id)
    if (!l) return
    if (!window.confirm(`Slette ${l.name}? Postene blir stående.`)) return
    gjør(slettLøype(utkast, id))
    if (løypeId === id) byttLøype('alle')
  }

  const nyttNavn = (id: string) => {
    const l = utkast.event.courses.find((c) => c.id === id)
    if (!l) return
    const svar = window.prompt('Nytt navn på løypa', l.name)?.trim()
    if (!svar || svar === l.name) return
    if (ledigLøypenavn(utkast.event, svar, id) !== svar) {
      window.alert(`En annen løype heter ${svar}. Løypene må ha hvert sitt navn.`)
      return
    }
    gjør(endreLøype(utkast, id, { name: svar }))
  }

  const erMåling = verktøy === 'linjal' || verktøy === 'areal'
  const målepunkterTilKart = useMemo<Punkt[] | null>(() => {
    if (!erMåling) return null
    if (tegner.length > 0) return peker ? [...tegner, peker] : tegner
    if (ferdigMåling) return ferdigMåling.punkter
    return []
  }, [erMåling, tegner, peker, ferdigMåling])
  const aktivMåleModus: 'linje' | 'flate' =
    ferdigMåling && tegner.length === 0
      ? ferdigMåling.modus
      : verktøy === 'areal'
        ? 'flate'
        : 'linje'
  const måling =
    verktøy === 'linjal' && målepunkterTilKart && målepunkterTilKart.length >= 2
      ? målLinje(målepunkterTilKart, aktivtPaatrykk.kartmålestokk)
      : null
  const arealMåling = useMemo(() => {
    if (verktøy !== 'areal' || !målepunkterTilKart || målepunkterTilKart.length < 2) return null
    const crs = { ...mapData.crs, scale: aktivtPaatrykk.kartmålestokk }
    const m2 = målepunkterTilKart.length >= 3 ? arealMm(målepunkterTilKart, crs) : 0
    const omkretsM = omkretsMm(målepunkterTilKart, crs)
    return { m2, omkretsM }
  }, [verktøy, målepunkterTilKart, mapData.crs, aktivtPaatrykk.kartmålestokk])
  const måleTotalEtikett =
    verktøy === 'linjal' && måling
      ? formaterMeter(måling.totalM)
      : verktøy === 'areal' && arealMåling && (målepunkterTilKart?.length ?? 0) >= 3
        ? formaterAreal(arealMåling.m2)
        : null
  const trengerLøype = (verktøy === 'knekk' || verktøy === 'bue' || verktøy === 'merk' || verktøy === 'klype' || verktøy === 'veivalg') && !løype
  const melding =
    feil ??
    (velgerKartsenter
      ? 'Trykk der midten av arket skal stå. Ramma og layouten flyttes med.'
      : arkdrag
      ? 'Slipp der arket skal stå. Ramma og layouten flyttes med.'
      : fortsetter
      ? `Fortsetter fra ${fortsetter.ende === 'start' ? 'starten' : 'slutten'} — trykk nye punkter, dobbeltklikk eller Enter for å fullføre`
      : erMåling
      ? null
      : verktøy === 'velg'
      ? flervalg.length > 0
        ? `${flervalg.length} objekter valgt — dra i «flytt» for å flytte dem sammen`
        : rammevalg
        ? 'Slipp, så kommer alt som ligger helt inni rammen, med i valget'
        : velgFlere && !valgtObjekt && !valgtSymbol
        ? erLayoutModus
          ? 'Trykk på objektene som skal være med i valget, eller dra en ramme rundt dem'
          : 'Trykk på objektene som skal være med i valget'
        : valgt
        ? erLayoutModus
          ? harMus
            ? 'Dra i postnummeret for å flytte det — Shift for finjustering, Esc avbryter'
            : 'Dra i «nummer» for å flytte postnummeret'
          : harMus
            ? 'Dra i posten for å flytte den — trådkorset viser midten. Shift for finjustering, Esc avbryter'
            : 'Dra i knotten for å flytte posten'
        : valgtObjekt
          ? valgtObjekt.art === 'bilde'
            ? 'Dra i knottene for å flytte og endre størrelsen — hold Shift for å strekke bildet fritt'
            : valgtObjekt.art === 'beskrivelse'
              ? 'Dra i «flytt» for å plassere, «kolonner» for å dele i 1–3 kolonner, eller «størrelse» for rutestørrelsen'
            : erPenselstrøk(valgtObjekt)
              ? 'Dra i «flytt» for å flytte strøket. Med «Skrapepensel» (S) skraper du videre, og Alt (⌥) visker ut'
            : valgtObjekt.kurve && !valgtObjekt.kartform
              ? valgtObjekt.innfelt
                ? KURVEHJELP.replace('masken', 'ramma')
                : KURVEHJELP
            : punktform(valgtObjekt)
              ? PUNKTHJELP
              : 'Dra i knottene for å flytte og endre størrelsen'
          : valgtSymbol
            ? valgtSymbol.punkter.length === 1
              ? 'Dra i knotten for å flytte symbolet'
              : PUNKTHJELP
            : null
      : trengerLøype
        ? 'Velg en løype først — strekkene hører til løypa'
      : verktøy === 'knekk'
        ? 'Trykk der strekket skal knekke. Dra i en knekk for å flytte den, trykk på den for å ta den bort'
      : verktøy === 'bue'
        ? 'Trykk på en post et strekk går gjennom, så legges strekket i en bue rundt den. Trykk på posten igjen for å ta buen bort, eller på et buet strekk for å gjøre det rett'
      : verktøy === 'veivalg'
        ? erPoengløype(løype)
          ? 'I en poengløype velger løperne rekkefølgen selv, og strekkene har ingen veivalg'
          : veimelding
            ? veimelding
          : !valgtVei
            ? 'Trykk på strekket du vil se veivalgene på'
            : veislag === 'valg'
              ? finnerVei
                ? 'Finner veien …'
                : plassIStrekket !== null
                  ? harMus
                    ? 'Dra i veien for å legge den om, eller trykk med Shift for et punkt til. Delete tar den bort'
                    : 'Dra i veien for å legge den om'
                  : harMus
                    ? 'Trykk i kartet der et nytt veivalg skal gå. Dra i postene for å flytte dem, eller i en vei for å legge den om'
                    : 'Trykk der et nytt veivalg skal gå'
            : tegner.length > 0
              ? `Trykk langs den lovlige veien fra ${strekkende(perId.get(valgtVei.fraId))}, og avslutt i ${strekkende(perId.get(valgtVei.tilId))}`
              : veiFørDraget
                ? 'Dra i veien der den skal gå et annet sted, så får den et punkt der. Trykk på et punkt for å ta det bort, eller på et annet strekk'
                : 'Kartet viser ingen lovlig vei her. Går det an likevel, tegner du veien selv med «Tegn veien»'
      : verktøy === 'klype'
        ? erPoengløype(løype)
          ? 'Klype-O trenger poster i en bestemt rekkefølge, og går ikke i en poengløype'
          : klypeutgang
            ? `Trykk der ekstraposten for klypene på post ${perId.get(klypeutgang)?.code ?? ''} skal stå, eller på en post utenfor løypa`
            : 'Trykk på posten i løypa det skal henge klyper på'
      : verktøy === 'merk'
        ? merkevalg === 'hele'
          ? 'Trykk på strekket som er merket hele veien'
          : merkevalg === 'første-del'
            ? 'Trykk på strekket der merkinga ut fra posten slutter'
            : merkevalg === 'siste-del'
              ? 'Trykk på strekket der merkinga inn mot posten begynner'
              : 'Trykk på strekket som ikke skal være merket'
      : verktøy === 'klipp'
        ? klippforslag
          ? antallKlippforslag > 0
            ? `${antallKlippforslag} forslag til klipp står som stiplede røde rammer der ringene og strekkene dekker noe i kartet. Trykk på dem du vil ha med, og «Klipp» for å klippe der`
            : 'Ingen forslag: ringene og strekkene dekker ingen detaljer appen kjenner igjen i kartet'
          : løype
          ? ringklippGjelder === 'løypa'
            ? `Dra langs ringen eller strekket over det som skal klippes. Ringklipp gjelder bare ${løype.name}. Dra i ankrene for å endre et klipp, trykk på det for å ta det bort`
            : 'Dra langs ringen eller strekket over det som skal klippes. Ringklipp gjelder alle løyper. Dra i ankrene for å endre et klipp, trykk på det for å ta det bort'
          : 'Dra langs ringen over det som skal klippes — klippet gjelder alle løyper. Dra i ankrene for å endre et klipp. Strekk klippes inne i en løype'
      : erLayout(verktøy)
        ? toHjørner && tegner.length === 1
          ? 'Trykk i det motstående hjørnet'
          : verktøy === 'maskering'
            ? 'Trykk rundt det som skal synes — alt utenfor blir hvitt. Hold og dra for å bøye kurven selv. Trykk på første punkt, dobbeltklikk eller Enter for å lukke'
          : verktøy === 'kartform'
            ? kartformring
              ? 'Trykk i to motstående hjørner der formen skal stå — kartet synes bare inni den. Størrelsen kan dras etterpå'
              : kartform.form === 'svg'
                ? 'Velg en SVG-fil med formen'
                : 'Trykk rundt området som skal synes — trykk på første punkt, dobbeltklikk eller Enter for å lukke'
          : verktøy === 'whiteout'
            ? hvitt.form === 'rektangel'
              ? hvitt.utenfor
                ? 'Trykk i to motstående hjørner av området som skal synes — alt utenfor blir hvitt'
                : 'Trykk i to motstående hjørner av området som skal bli hvitt'
              : hvitt.utenfor
                ? 'Trykk rundt området som skal synes — trykk på første punkt eller Enter for å lukke'
                : 'Trykk rundt området som skal bli hvitt — trykk på første punkt eller Enter for å lukke'
            : verktøy === 'område'
              ? `Trykk rundt området som er ${OMRÅDENAVN[områdeart].replace(/ område$/, '').toLowerCase()} — trykk på første punkt, dobbeltklikk eller Enter for å lukke`
            : verktøy === 'kutt' && !løype
              ? 'Velg løypa kuttingen skal ligge i først — den vises bare i den løypa'
            : verktøy === 'forbudt-rute'
              ? forbudtForm === 'linje'
                ? 'Trykk punktene langs den forbudte ruta — dobbeltklikk eller Enter når den er ferdig'
                : 'Trykk der krysset for forbudt rute skal stå'
            : (LAYOUT.find((l) => l.id === verktøy)?.hjelp ?? null)
      : innsetting?.treff && løype
        // Et trykk her åpner ikke panelet for posten, så meldingen sier hva som gjør det.
        ? innsetting.treff.kind === 'normal' && !erGaflet && (innsetting.fra || innsetting.til) && medILøypa(løype, innsetting.treff.id)
          ? `Trykk for å ta med post ${innsetting.treff.code ?? ''} en gang til — med «Velg og flytt» (V) åpner du panelet for den`
          : innsetting.fra || innsetting.til || innsetting.slag !== 'normal'
          ? `Trykk for å ta med ${innsetting.treff.kind === 'normal' ? `post ${innsetting.treff.code ?? ''}` : innsetting.treff.kind === 'start' ? 'starten' : innsetting.treff.kind === 'finish' ? 'målet' : 'kryssingspunktet'} her`
          : 'Posten står alt her i løypa'
      : verktøy === 'post'
        ? løype
          ? innsettingstekst
            ? `${innsettingstekst} — trykk der den skal stå, eller på en post som finnes`
            : fortsetterFra
            ? `Neste post kommer etter ${fortsetterFra} — trykk der den skal stå, eller på en post som finnes`
            : 'Trykk der neste post skal stå — eller på en post som finnes'
          : 'Trykk der posten skal stå'
        : verktøy === 'kartutdeling'
          ? kartutdelingForm === 'på-strekk'
            ? løype
              ? 'Trykk på et strekk for å sette eller fjerne kartutdeling midt på strekket — eller dra i merket'
              : 'Velg en løype for å sette kartutdeling midt på et strekk'
            : løype
              ? 'Trykk der kartutdelinga før start skal stå (stiplet merking legges til starten)'
              : 'Trykk der kartutdelinga skal stå'
        : verktøy === 'kartbytte'
          ? løype
            ? innsettingstekst
              ? `${innsettingstekst.replace('Neste post', 'Kartbyttepunktet')} — deler løypa i Del 1 og Del 2`
              : fortsetterFra
              ? `Kartbyttepunktet kommer etter ${fortsetterFra} — deler løypa i Del 1 og Del 2`
              : 'Trykk der kartbyttepunktet skal stå — deler løypa i Del 1 og Del 2'
            : 'Trykk der kartbyttepunktet skal stå'
        : verktøy === 'kryssing'
          ? løype
            ? innsettingstekst
              ? `${innsettingstekst.replace('Neste post', 'Kryssingspunktet')} — trykk der løperne må krysse`
              : fortsetterFra
              ? `Kryssingspunktet kommer etter ${fortsetterFra} — trykk der løperne må krysse`
              : 'Trykk der løperne må krysse — punktet kommer med i løypa'
            : 'Trykk der løperne må krysse'
        : verktøy === 'start'
          ? løype
            ? 'Trykk der starten er — eller på en start som finnes'
            : 'Trykk der starten skal stå'
          : løype
            ? 'Trykk der målet er — eller på et mål som finnes'
            : 'Trykk der målet skal stå')
  const kanFullføre =
    (verktøy === 'veivalg' && tegner.length >= 2) ||
    (verktøy === 'linjal' && tegner.length >= 2) ||
    (verktøy === 'areal' && tegner.length >= 3) ||
    (hvittverktøy && !toHjørner && tegner.length >= 3) ||
    (verktøy === 'maskering' && tegner.length >= 3) ||
    (verktøy === 'område' && tegner.length >= 3) ||
    (verktøy === 'stengt-område' && tegner.length >= 3) ||
    (verktøy === 'filterområde' && tegner.length >= 3) ||
    ((verktøy === 'linje' || verktøy === 'linjetekst' || verktøy === 'korridor' || verktøy === 'grense' || verktøy === 'sperring' || verktøy === 'kryssingsseksjon' || verktøy === 'kutt') && tegner.length >= 2) ||
    (verktøy === 'forbudt-rute' && forbudtForm === 'linje' && tegner.length >= 2)

  const dobbeltklikk = () => {
    if (kanFullføre) fullførTegning()
  }

  // --- Hurtigtaster ---
  /** Utkastet med posten tatt ut av løypa som er åpen, eller `null` når den ikke er i den. */
  const utenPosten = (postId: string): Løypeutkast | null => {
    if (!løype) return null
    // Er den ekstraposten i en klype-O, er det koblingen som fjernes.
    const klype = klyperI(løype).filter((k) => k.ekstra === postId)
    if (klype.length > 0) return klype.reduce((u, k) => settKlypepost(u, løype.id, k.post, null), utkast)
    // Står den i en annen grein enn varianten som vises, tas den ut der: ellers
    // ble den slettet helt, som om den ikke var i løypa.
    return taUtAvLøypa(utkast, løype.id, postId, gyldigVariant)
  }

  const slettValgt = () => {
    if (flervalg.length > 0) {
      gjør(slettObjekter(utkast, flervalg))
      setValgtObjektId(null)
    } else if (valgt && !erLayoutModus) {
      // Inne i en løype tas posten bare ut av den (som «Ta ut av …» i
      // postpanelet), og blir stående i kartet og i de andre løypene. Den
      // slettes helt bare fra Alle poster, eller når den ikke er i løypa.
      const uten = utenPosten(valgt.id)
      if (uten) {
        gjør(uten)
        setValgtId(null)
        return
      }
      if (!bekreftSlettPost(antallLøyper.get(valgt.id) ?? 0)) return
      gjør(slettPost(utkast, valgt.id))
      setValgtId(null)
    } else if (valgtObjekt && erLayoutModus) {
      gjør(slettObjekt(utkast, valgtObjekt.id))
      setValgtObjektId(null)
    } else if (valgtSymbol && !erLayoutModus) {
      gjør(slettSymbol(utkast, valgtSymbol.id!))
      setValgtObjektId(null)
    }
  }

  /** Flytter det som er valgt et lite stykke, målt på utskriften. */
  const dytt = (dx: number, dy: number) => {
    if (flervalg.length > 0) {
      gjør(flyttObjekter(visUtkast, flervalg, dx, dy))
    } else if (valgt && !erLayoutModus) {
      gjør(flyttPost(utkast, valgt.id, { x: valgt.x + dx, y: valgt.y + dy }))
    } else if (valgtObjekt && erLayoutModus) {
      gjør(
        endreObjekt(visUtkast, valgtObjekt.id, (o) => ({
          ...o,
          punkter: o.punkter.map((q) => ({ x: q.x + dx, y: q.y + dy })),
        })),
      )
    } else if (valgtSymbol && !erLayoutModus) {
      const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
      gjør(
        endreSymbol(utkast, valgtSymbol.id!, (s) => ({
          ...s,
          punkter: flytt(s.punkter),
          ...(s.hull ? { hull: s.hull.map(flytt) } : {}),
        })),
      )
    }
  }

  const byttTilLøype = (steg: -1 | 1) => {
    const ider = ['alle', ...event.courses.map((l) => l.id)]
    const i = ider.indexOf(løypeId)
    byttLøype(ider[(i + steg + ider.length) % ider.length]!)
  }

  /**
   * Zoomer ett trinn. Flere trykk mens kartet ennå zoomer, legges sammen —
   * ellers ville hvert trykk startet fra et sted midt i forrige animasjon.
   */
  const zoomMål = useRef<number | null>(null)
  const zoom = (trinn: number) => {
    if (!kartet) return
    setEnTilEn(false)
    const fra = kartet.isZooming() && zoomMål.current !== null ? zoomMål.current : kartet.getZoom()
    zoomMål.current = Math.min(kartet.getMaxZoom(), Math.max(kartet.getMinZoom(), fra + trinn))
    kartet.easeTo({ zoom: zoomMål.current, duration: 180 })
  }

  const tilpassHeleKartet = () => {
    if (!kartet) return
    setEnTilEn(false)
    kartet.fitBounds(synlig(), { padding: luftRundt(kartet.getContainer()), duration: 200, bearing: kartet.getBearing() })
  }

  /**
   * Zoomer til hele arket, ved siden av paletten. Regnes i skjermpiksler, så et
   * dreid kart (eller et dreid ark) får like tett plass som et rett.
   */
  const zoomTilArket = (varighet = 220): boolean => {
    const punkter = gjeldende[0]?.punkter
    if (!kartet || !punkter) return false
    // Ruta kan nettopp ha fått ny bredde, før kartet har rukket å se det.
    kartet.resize()
    const beholder = kartet.getContainer()
    const flate = beholder.getBoundingClientRect()
    const palett = beholder.closest('.kartflate')?.querySelector('.kart-knapper.palett')
    const luft = luftRundt(beholder, 16)
    const venstre = palett ? Math.max(luft.left, palett.getBoundingClientRect().right - flate.left + 12) : luft.left
    const bredde = flate.width - venstre - luft.right
    const høyde = flate.height - luft.top - luft.bottom
    if (bredde <= 0 || høyde <= 0) return false
    const px = punkter.map((p) => kartet.project(mmToSynth(p.x, p.y, mapData.crs)))
    const [x0, x1] = [Math.min(...px.map((p) => p.x)), Math.max(...px.map((p) => p.x))]
    const [y0, y1] = [Math.min(...px.map((p) => p.y)), Math.max(...px.map((p) => p.y))]
    const faktor = Math.min(bredde / (x1 - x0), høyde / (y1 - y0))
    if (!Number.isFinite(faktor) || faktor <= 0) return false
    setEnTilEn(false)
    kartet.easeTo({
      center: kartet.unproject([(x0 + x1) / 2, (y0 + y1) / 2]),
      zoom: Math.min(kartet.getMaxZoom(), Math.max(kartet.getMinZoom(), kartet.getZoom() + Math.log2(faktor))),
      offset: [(venstre - luft.right) / 2, (luft.top - luft.bottom) / 2],
      duration: varighet,
    })
    return true
  }

  /**
   * Løyper og Utskrift deler kartet, men har hvert sitt utsnitt på bred skjerm:
   * Utskrift åpner med hele arket, og tilbake i Løyper står kartet der man la
   * løypa. Er det samme arket åpent når man kommer tilbake til Utskrift, står
   * det også der det sto. En telefon beholder utsnittet mellom fanene.
   */
  const utsnittIModus = useRef<{
    kart: MapLibreMap | null
    modus: LoypeleggerModus | null
    løyper?: { løypeId: string; center: LngLat; zoom: number }
    layout?: { ark: string; center: LngLat; zoom: number }
  }>({ kart: null, modus: null })
  const zoomTilArketRef = useRef(zoomTilArket)
  zoomTilArketRef.current = zoomTilArket
  const arknøkkel = arkboks ? `${utskriftNøkkel} ${JSON.stringify(arkboks)}` : ''
  useEffect(() => {
    if (!bredSkjerm || !kartet) return
    const u = utsnittIModus.current
    const nyttKart = u.kart !== kartet
    const forrige = nyttKart ? null : u.modus
    if (forrige === modus) return
    u.kart = kartet
    u.modus = modus
    const her = { center: kartet.getCenter(), zoom: kartet.getZoom() }
    if (forrige === 'løyper') u.løyper = { løypeId, ...her }
    if (forrige === 'layout') u.layout = { ark: arknøkkel, ...her }
    // I 1:1 er zoomen låst, og det er brukeren som har bedt om den.
    if (enTilEn) return
    if (modus === 'layout') {
      if (!nyttKart && arknøkkel && u.layout?.ark === arknøkkel) kartet.jumpTo(u.layout)
      else zoomTilArketRef.current(0)
    } else if (u.løyper?.løypeId === løypeId && forrige === 'layout') {
      kartet.jumpTo(u.løyper)
    }
    // Bare når området byttes, eller kartet er nytt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modus, kartet, bredSkjerm])

  /** Zoomer til det som er valgt (post, objekt, symbol), eller hele den åpne løypa (arket i Utskrift). */
  const zoomTilValgtEllerLøype = () => {
    if (!kartet) return
    const punkter: Punkt[] = []
    if (valgt) {
      punkter.push({ x: valgt.x, y: valgt.y })
    } else if (flervalg.length > 0) {
      const sett = new Set(flervalg)
      for (const o of event.objekter ?? []) if (sett.has(o.id)) punkter.push(...o.punkter)
      for (const s of event.symboler ?? []) if (s.id && sett.has(s.id)) punkter.push(...s.punkter)
    } else if (valgtObjekt && erLayoutModus) {
      const k = layoutboks(valgtObjekt, arkFor)
      if (k) punkter.push({ x: k.minX, y: k.minY }, { x: k.maxX, y: k.maxY })
      else punkter.push(...valgtObjekt.punkter)
    } else if (valgtSymbol && !erLayoutModus) {
      punkter.push(...valgtSymbol.punkter)
    } else if (erLayoutModus && zoomTilArket()) {
      return
    } else if (medEkstra.length > 0) {
      for (const c of medEkstra) punkter.push({ x: c.x, y: c.y })
    }
    if (punkter.length === 0) return tilpassHeleKartet()
    setEnTilEn(false)
    const b = boks(punkter)
    const marg = b.minX === b.maxX && b.minY === b.maxY ? 25 * tilKartMm : 12 * tilKartMm
    const sw = mmToSynth(b.minX - marg, b.minY - marg, mapData.crs)
    const ne = mmToSynth(b.maxX + marg, b.maxY + marg, mapData.crs)
    kartet.fitBounds([sw, ne], { padding: luftRundt(kartet.getContainer(), 64), maxZoom: 18.5, duration: 220, bearing: kartet.getBearing() })
  }

  /** Dupliserer valgt(e) layoutobjekt(er) eller påtrykksymbol(er) med ⌘D. */
  const dupliserValgt = () => {
    const ider =
      flervalg.length > 0
        ? flervalg
        : erLayoutModus && valgtObjekt
          ? [valgtObjekt.id]
          : !erLayoutModus && valgtSymbol?.id
            ? [valgtSymbol.id]
            : []
    if (ider.length === 0) return
    const steg = 4 * tilKartMm
    const res = dupliserObjekter(visUtkast, ider, steg, -steg)
    if (res.ider.length === 0) return
    gjør(res.utkast)
    if (res.ider.length === 1) setValgtObjektId(res.ider[0]!)
    else settValgteObjekter(res.ider)
  }

  /** Kopierer valgt(e) layoutobjekt(er) eller påtrykksymbol(er) til internt utklipp. */
  const kopierValgt = () => {
    const ider =
      flervalg.length > 0
        ? new Set(flervalg)
        : erLayoutModus && valgtObjekt
          ? new Set([valgtObjekt.id])
          : !erLayoutModus && valgtSymbol?.id
            ? new Set([valgtSymbol.id])
            : null
    if (!ider || ider.size === 0) return
    const objekter = (event.objekter ?? []).filter((o) => ider.has(o.id))
    const symboler = (event.symboler ?? []).filter((s) => s.id && ider.has(s.id))
    if (objekter.length === 0 && symboler.length === 0) return
    utklipp.current = { objekter, symboler }
  }

  /** Limer inn fra internt utklipp ved pekeren (eller forskjøvet hvis peker ikke er over kartet). */
  const limInn = (mål?: Punkt | null) => {
    const k = utklipp.current
    if (!k) return
    const objekter = erLayoutModus ? k.objekter : []
    const symboler = erLayoutModus ? [] : k.symboler
    if (objekter.length === 0 && symboler.length === 0) return
    const res = limInnObjekter(visUtkast, objekter, symboler, mål ?? sistPeker.current, løype?.id ?? null)
    if (res.ider.length === 0) return
    gjør(res.utkast)
    setValgtId(null)
    if (res.ider.length === 1) setValgtObjektId(res.ider[0]!)
    else settValgteObjekter(res.ider)
  }

  /**
   * Høyreklikk i kartet:
   * - Mens man tegner en linje/flate: fullfør (eller fjern siste punkt).
   * - I et annet verktøy enn «Velg»: gå raskt tilbake til «Velg og flytt».
   * - I «Velg»: åpne hurtigmeny tilpasset det brukeren klikket på.
   */
  const høyreklikk = (p: Punkt, skjerm: { x: number; y: number }) => {
    if (velgerKartsenter) {
      setVelgerKartsenter(false)
      return
    }
    if (kanFullføre) {
      fullførTegning()
      return
    }
    if (tegner.length > 0) {
      if (erMåling) {
        setTegner([])
        setPeker(null)
      } else if (verktøy === 'veivalg') {
        velgVeistrekk(null)
      } else if (fortsetter && tegner.length <= 1) {
        setFortsetter(null)
        setTegner([])
        setPeker(null)
        setVerktøy('velg')
      } else {
        setTegner((t) => t.slice(0, -1))
      }
      return
    }
    if (ferdigMåling) {
      setFerdigMåling(null)
      return
    }
    if (verktøy !== 'velg') {
      velgVerktøy('velg')
      return
    }
    const postTreff = postVed(medEkstra, p, ringradius * 1.1) ?? (!erLayoutModus ? postVed(event.controls, p, ringradius * 1.1) : undefined)
    const valgtObjPunkt =
      erLayoutModus && valgtObjekt && punktform(valgtObjekt) && nærmestePunkt(valgtObjekt.punkter, p, ringradius * 0.9) !== null
        ? valgtObjekt
        : undefined
    const objTreff = erLayoutModus
      ? valgtObjPunkt ?? objektVed(objekterFor(event, løype?.id ?? null, gyldigDel), p, ringradius * 0.6)
      : undefined
    const valgtSymPunkt =
      !erLayoutModus && valgtSymbol && punktform(valgtSymbol) && nærmestePunkt(valgtSymbol.punkter, p, ringradius * 0.9) !== null
        ? valgtSymbol
        : undefined
    const symTreff = !erLayoutModus
      ? valgtSymPunkt ?? symbolVed(symbolerFor(event, løype?.id ?? null, gyldigDel), p, ringradius * 0.6)
      : undefined

    if (postTreff) {
      setValgtId(postTreff.id)
      setValgtObjektId(null)
    } else if (objTreff && !flervalg.includes(objTreff.id)) {
      setValgtObjektId(objTreff.id)
      setValgtId(null)
    } else if (symTreff?.id && !flervalg.includes(symTreff.id)) {
      setValgtObjektId(symTreff.id)
      setValgtId(null)
    }

    setKontekstmeny({
      x: skjerm.x,
      y: skjerm.y,
      kartPunkt: p,
      postId: postTreff?.id ?? null,
      objektId: objTreff?.id ?? null,
      symbolId: symTreff?.id ?? null,
    })
  }

  /**
   * Sanntidsmål til statuslinja: viser strekklengde og retning mens man setter
   * eller drar en post, måler med linjalen, eller tegner linjer/flater/rammer.
   */
  const liveMål = useMemo<string | null>(() => {
    const skala = aktivtPaatrykk.kartmålestokk
    if (verktøy === 'linjal' && måling) {
      return (målepunkterTilKart?.length ?? 0) >= 3
        ? `${formaterMeter(måling.totalM)} (siste ${formaterMeter(måling.sisteM)} · ${String(måling.grader).padStart(3, '0')}° ${måling.retning})`
        : `${formaterMeter(måling.totalM)} · ${String(måling.grader).padStart(3, '0')}° ${måling.retning}`
    }
    if (verktøy === 'areal' && arealMåling) {
      return `${formaterAreal(arealMåling.m2)} · omkrets ${formaterMeter(arealMåling.omkretsM)}`
    }
    if (innsetting && (innsetting.fra || innsetting.til)) {
      const deler: string[] = []
      if (innsetting.fra) {
        const m = målLinje([innsetting.fra, innsetting.p], skala)
        if (m) deler.push(`Inn: ${m.totalM} m (${m.grader}° ${m.retning})`)
      }
      if (innsetting.til) {
        const m = målLinje([innsetting.p, innsetting.til], skala)
        if (m) deler.push(`Ut: ${m.totalM} m`)
      }
      if (deler.length > 0) return deler.join('  ·  ')
    }
    if (drag?.id === 'post' && valgt && løype) {
      const idx = løype.controlIds.indexOf(valgt.id)
      if (idx >= 0) {
        const før = idx > 0 ? perId.get(løype.controlIds[idx - 1]!) : undefined
        const etter = idx < løype.controlIds.length - 1 ? perId.get(løype.controlIds[idx + 1]!) : undefined
        const p = { x: drag.x, y: drag.y }
        const deler: string[] = []
        if (før) {
          const m = målLinje([før, p], skala)
          if (m) deler.push(`Inn: ${m.totalM} m (${m.grader}° ${m.retning})`)
        }
        if (etter) {
          const m = målLinje([p, etter], skala)
          if (m) deler.push(`Ut: ${m.totalM} m`)
        }
        if (deler.length > 0) return deler.join('  ·  ')
      }
    }
    if (tegner.length > 0 && peker && verktøy === 'veivalg') {
      const m = målLinje([...tegner, shift.current ? låsRetning(tegner.at(-1)!, peker) : peker], skala)
      return m ? `${m.totalM} m` : null
    }
    if (tegner.length > 0 && peker && erLayout(verktøy)) {
      const aktivP =
        shift.current
          ? toHjørner
            ? låsKvadrat(tegner[0]!, peker)
            : låsRetning(tegner.at(-1)!, peker)
          : peker
      if (toHjørner) {
        const a = tegner[0]!
        const bMm = Math.abs(aktivP.x - a.x) / tilKartMm
        const hMm = Math.abs(aktivP.y - a.y) / tilKartMm
        const lås = shift.current ? ' · 1:1' : ''
        return `${bMm.toFixed(1).replace('.', ',')} × ${hMm.toFixed(1).replace('.', ',')} mm på arket${lås}`
      }
      const m = målLinje([...tegner, aktivP], skala)
      if (m) {
        const lås = shift.current ? ' · 45°/90°' : ''
        return tegner.length >= 2
          ? `${m.totalM} m (siste ${m.sisteM} m · ${m.grader}° ${m.retning})${lås}`
          : `${m.totalM} m · ${m.grader}° ${m.retning}${lås}`
      }
    }
    return null
  }, [
    aktivtPaatrykk.kartmålestokk,
    verktøy,
    måling,
    arealMåling,
    målepunkterTilKart,
    tegner,
    innsetting,
    drag,
    valgt,
    løype,
    perId,
    peker,
    shift,
    toHjørner,
    tilKartMm,
  ])

  const tast = (e: KeyboardEvent) => {
    if (e.defaultPrevented || iSkrivefelt(e.target)) return
    const mod = e.metaKey || e.ctrlKey
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (hjelp) {
      if (k === 'Escape' || k === '?' || k === '/') {
        e.preventDefault()
        setHjelp(false)
      }
      return
    }
    // En åpen dialog eier tastaturet.
    if (
      lagrer || skriverUt || utseendeÅpen || omnummererÅpen || beskrivelserÅpen ||
      stafettÅpen || løperlisteFor !== null || klasserÅpen || nivåerÅpen || oppsettÅpen || rapportÅpen || opptatt || kalibrerer
    ) return
    // Det samme gjelder dialoger andre åpner, som symbolvelgeren fra postarket:
    // ellers tok Escape både velgeren og posten under den.
    if (document.querySelector('.overlegg')) return

    const ta = (gjøre: () => void) => {
      e.preventDefault()
      gjøre()
    }
    // På norsk tastatur ligger [ og ] bak ⌥ (Mac) eller AltGr (som melder
    // Ctrl+Alt), så de må tas før modifikatorene siles bort. ⌘[ alene er
    // nettleserens «tilbake» og får være i fred.
    if ((k === '[' || k === ']') && (!mod || e.altKey)) {
      return ta(() => byttTilLøype(k === '[' ? -1 : 1))
    }
    if (mod) {
      if (e.altKey) return
      if (k === 'z' && !e.shiftKey) return ta(() => gå(-1))
      if ((k === 'z' && e.shiftKey) || k === 'y') return ta(() => gå(1))
      if (k === 's') return ta(() => endret && setLagrer(true))
      if (k === 'p' && erLayoutModus) return ta(() => event.controls.length > 0 && setSkriverUt(true))
      if (k === 'b' && !e.shiftKey && bredSkjerm) return ta(() => leggSidespalteSammen(!sidespalteSammen))
      if (k === 'g') return ta(() => velgVerktøy('klipp'))
      if (k === '0') return ta(tilpassHeleKartet)
      if (k === 'd') return ta(dupliserValgt)
      if (k === 'c') return ta(kopierValgt)
      if (k === 'v') return ta(() => limInn())
      return
    }

    const skritt = (e.shiftKey ? 1 : 0.25) * tilKartMm
    const pil: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const kanRedigereValg = erLayoutModus
      ? Boolean(valgtObjekt || flervalg.length > 0)
      : Boolean(valgt || valgtSymbol || flervalg.length > 0)
    if (k in pil) {
      const [dx, dy] = pil[k]!
      if (e.altKey && kanRedigereValg) return ta(() => dytt(dx * skritt, -dy * skritt))
      // I «Veivalg» blar ← og → mellom strekkene. Mens en vei tegnes, og med
      // Shift, flytter de kartet som ellers.
      if (dx !== 0 && verktøy === 'veivalg' && tegner.length === 0 && !e.shiftKey && !e.altKey && veistrekkene.length > 0) {
        return ta(() => blaIVeistrekk(dx > 0 ? 1 : -1))
      }
      const lengde = e.shiftKey ? 400 : 120
      // Uten animasjon: en ny animasjon avbryter den forrige, så to raske
      // trykk i hver sin retning ville bare flyttet kartet den siste veien.
      return ta(() => kartet?.panBy([dx * lengde, dy * lengde], { animate: false }))
    }
    if (e.altKey) return
    // Shift+C–H åpner en kolonne i postbeskrivelsen i panelet for posten
    // (DescriptionGrid), så her gjør de ingenting — ellers zoomet Shift+C
    // og Shift+G valgte saksa.
    if (e.shiftKey && !erLayoutModus && valgt?.kind === 'normal' && 'cdefgh'.includes(k) && k.length === 1) return

    switch (k) {
      case 'Escape':
        return ta(() => {
          if (kontekstmeny) setKontekstmeny(null)
          else if (velgerKartsenter) setVelgerKartsenter(false)
          else if (verktøy === 'veivalg' && valgtVei) {
            // Først det som er tegnet, så strekket.
            if (tegner.length > 1) setTegner(tegner.slice(0, 1))
            else if (plassIStrekket !== null) setVeiplass(null)
            else velgVeistrekk(null)
          } else if (tegner.length > 0) {
            if (fortsetter) {
              setFortsetter(null)
              setVerktøy('velg')
            }
            setTegner([])
            setPeker(null)
          } else if (ferdigMåling) {
            setFerdigMåling(null)
          } else if (åpenGruppe) setÅpenGruppe(null)
          else if (valgt || valgtObjekt || valgtSymbol || flervalg.length > 0 || velgFlere) {
            setValgtId(null)
            setValgtObjektId(null)
          } else velgVerktøy('velg')
        })
      case 'Enter':
        return kanFullføre ? ta(fullførTegning) : undefined
      case 'Backspace':
      case 'Delete':
        if (tegner.length > 0) {
          return ta(() => {
            if (fortsetter && tegner.length <= 1) {
              setFortsetter(null)
              setTegner([])
              setPeker(null)
              setVerktøy('velg')
            } else if (verktøy !== 'veivalg' || tegner.length > 1) {
              // Et veivalg begynner i posten, så det første punktet står.
              setTegner((t) => t.slice(0, -1))
            }
          })
        }
        if (verktøy === 'veivalg' && plassIStrekket !== null) return ta(() => valgtStrekk && taBortValg(valgtStrekk, plassIStrekket))
        return kanRedigereValg ? ta(slettValgt) : undefined
      case ',':
      case '.':
        return iVeivalg
          ? ta(() => {
              if (verktøy !== 'veivalg') velgVerktøy('veivalg')
              blaIVeistrekk(k === '.' ? 1 : -1)
            })
          : undefined
      case '+':
      case '=':
        return ta(() => zoom(1))
      case '-':
        return ta(() => zoom(-1))
      case '0':
        return ta(tilpassHeleKartet)
      case 'c':
        return ta(zoomTilValgtEllerLøype)
      case '?':
      case '/':
        return ta(() => setHjelp(true))
      case 'i':
        return erLayoutModus ? ta(() => setLogobankÅpen(true)) : undefined
      case 't':
        // ⇧T er tekst langs linje; T alene er vanlig tekst (under).
        if (erLayoutModus && e.shiftKey && tillatteVerktøy.has('linjetekst')) return ta(() => velgVerktøy('linjetekst'))
        break
      case 'g':
        // I Løyper er G sperringa (VERKTØY under); saksa har ⌘G der.
        return erLayoutModus ? ta(() => velgVerktøy('klipp')) : undefined
      case 'w':
        return erLayoutModus
          ? ta(() => {
              // Shift+W gir hvitt utenfor; W alene hvitt innenfor.
              setHvitt((h) => ({ ...h, utenfor: e.shiftKey }))
              velgVerktøy('whiteout')
            })
          : undefined
    }
    const verktøyForTast = [...VERKTØY, ...LAYOUT].find(
      (v) =>
        tillatteVerktøy.has(v.id) &&
        v.tast.length === 1 &&
        v.tast.toLowerCase() === k &&
        v.id !== 'bilde',
    )
    if (verktøyForTast && !e.shiftKey) ta(() => velgVerktøy(verktøyForTast.id))
  }
  const tastRef = useRef(tast)
  tastRef.current = tast
  useEffect(() => {
    const lytter = (e: KeyboardEvent) => tastRef.current(e)
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [])

  // Kartets egne piltaster ville flyttet kartet en gang til, og et dobbeltklikk
  // mens en flate tegnes skal sette to punkter, ikke zoome.
  useEffect(() => {
    if (!kartet) return
    kartet.keyboard.disable()
    if (verktøy === 'velg') kartet.doubleClickZoom.enable()
    else kartet.doubleClickZoom.disable()
  }, [kartet, verktøy])

  // Skrapepenselen viser ringen sin under pekeren hele tiden.
  const følgPeker = plasserer || verktøy === 'pensel' || (tegner.length > 0 && (erLayout(verktøy) || erMåling || verktøy === 'veivalg'))
  const følgPekerRef = useRef(følgPeker)
  følgPekerRef.current = følgPeker
  const flyttPeker = useCallback((p: Punkt | null) => {
    sistPeker.current = p
    if (!følgPekerRef.current) return
    if (pekerRamme.current !== null) cancelAnimationFrame(pekerRamme.current)
    pekerRamme.current = requestAnimationFrame(() => {
      pekerRamme.current = null
      setPeker(p)
    })
  }, [])

  const verktøyknapp = (v: Verktøyinfo, onClick?: () => void) => (
    <button
      key={v.id}
      onMouseDown={utenFokus}
      onClick={
        onClick ??
        (v.id === 'bilde' ? () => setLogobankÅpen(true) : () => velgVerktøy(v.id))
      }
      aria-pressed={verktøy === v.id}
      aria-label={v.navn}
      title={v.tast ? `${v.navn} (${v.tast})` : v.navn}
      aria-keyshortcuts={v.tast ? v.tast.replace('⌘', 'Meta+').replace('Ctrl+', 'Control+') : undefined}
    >
      <v.ikon aria-hidden="true" />
      {bredSkjerm && v.tast && <kbd aria-hidden="true">{v.tast.replace('Ctrl+', '^')}</kbd>}
    </button>
  )
  /** Samleknappen viser verktøyet som er i bruk fra gruppa, eller det som sist var det, og åpner menyen med ett trykk. */
  const gruppeknapp = (g: Verktøygruppe) => {
    const aktiv = g.verktøy.includes(verktøy)
    const vist = aktiv ? verktøy : sistIGruppe[g.id]
    const åpen = åpenGruppe === g.id
    return (
      <div key={g.id} className="verktøygruppe">
        <button
          onMouseDown={utenFokus}
          onClick={() => setÅpenGruppe(åpen ? null : g.id)}
          aria-pressed={aktiv}
          aria-haspopup="menu"
          aria-expanded={åpen}
          aria-label={g.navn}
          title={g.navn}
        >
          {(() => {
            const Ikon = vist ? verktøyinfo(vist).ikon : g.ikon
            return <Ikon aria-hidden="true" />
          })()}
          <span className="verktøygruppe-merke" aria-hidden="true" />
        </button>
        {åpen && (
          <div className="layoutmeny" role="menu" aria-label={g.tittel}>
            <div className="layoutmeny-tittel">{g.tittel}</div>
            {g.verktøy.map((id) => {
              const v = verktøyinfo(id)
              return (
                <button
                  key={id}
                  role="menuitemradio"
                  aria-checked={verktøy === id}
                  aria-keyshortcuts={
                    v.tast ? v.tast.replace('⌘', 'Meta+').replace('Ctrl+', 'Control+') : undefined
                  }
                  onClick={() => {
                    if (id === 'bilde') {
                      setÅpenGruppe(null)
                      setLogobankÅpen(true)
                    } else velgVerktøy(id)
                  }}
                >
                  <v.ikon className="layoutmeny-tegn" aria-hidden="true" />
                  <span className="layoutmeny-navn">{v.navn}</span>
                  {bredSkjerm && v.tast && <kbd aria-hidden="true">{v.tast.replace('Ctrl+', '^')}</kbd>}
                </button>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  /** Et verktøy slik skinna og arket på en telefon viser det. */
  const somValg = (id: Verktøy): Verktøyvalg => {
    const v = verktøyinfo(id)
    return {
      id,
      navn: v.navn,
      kort: v.kort,
      ikon: v.ikon,
      valgt: verktøy === id,
      onVelg: id === 'bilde' ? () => setLogobankÅpen(true) : () => velgVerktøy(id),
    }
  }
  /** Det som står framme i kartet på en telefon: å velge og flytte, og i Løyper å sette en post. */
  const fasteVerktøy: Verktøy[] = erLayoutModus ? ['velg'] : ['velg', 'post']
  /** Alle verktøyene på telefon, med gruppene fra paletten som overskrifter. */
  const verktøybolker = () => {
    const løse = aktivVerktøylinje.filter((v): v is Verktøy => typeof v === 'string' && v !== 'skille')
    return [
      { verktøy: løse.map(somValg) },
      ...aktivVerktøylinje
        .filter((v): v is Verktøygruppe => typeof v !== 'string')
        .map((g) => ({ tittel: g.tittel, verktøy: g.verktøy.map(somValg) })),
    ]
  }

  /**
   * Et punkt i en flate eller linje som slippes oppå naboen sin, tas bort.
   * Gir utkastet uten punktet, eller `null` når slippet er en vanlig flytting.
   */
  const punktSluppetPåNabo = (id: string, p: Punkt): Løypeutkast | null => {
    const m = /^o\|(\d+)$/.exec(id)
    if (!m || !valgtObjektId) return null
    const i = Number(m[1])
    const o =
      (event.objekter ?? []).find((q) => q.id === valgtObjektId) ??
      (event.symboler ?? []).find((q) => q.id === valgtObjektId)
    const form = o && punktform(o)
    if (!o || !form) return null
    const nær = naboer(o.punkter, i, form.lukket).some(
      (q) => Math.hypot(q.x - p.x, q.y - p.y) < ringradius * 0.5,
    )
    const punkter = nær ? fjernPunkt(o.punkter, i, form.lukket) : null
    if (!punkter) return null
    return isKartobjekt(o)
      ? endreObjekt(visUtkast, o.id, {
          punkter,
          ...(o.art === 'korridor' ? { bredder: bredderUtenPunkt(o, i, STANDARD_KORRIDOR_MM) } : {}),
        })
      : endreSymbol(utkast, valgtObjektId, { punkter })
  }

  // --- Utskrift ---
  /** Lagrer arket på løypa (eller delen) i utkastet, eller tar det bort. */
  // Alle på én gang, så de havner i ett angresteg og ikke skriver over hverandre.
  // Layouten som er dratt med arket i utskriften, flyttes like langt — men
  // layout som står i flere av løypene, bare én gang.
  const lagreUtsnitt = (
    utsnitt: {
      løypeId: string | null
      del?: number | null
      utskrift: Utskrift | undefined
      lagtVed?: Punkt
    }[],
  ) => {
    // Layouten følger arket (`flyttArket`).
    gjør(
      utsnitt.reduce(
        (u, { løypeId, del, utskrift, lagtVed }) =>
          utskrift && lagtVed
            ? flyttArket(u, løypeId, del, utskrift, lagtVed)
            : settUtskrift(u, løypeId, utskrift, del),
        utkast,
      ),
    )
  }

  /**
   * Flytter arket løypa (eller delen) skrives ut på, så midten står i `midt`,
   * og lagrer det i løypefila. Layouten flyttes med. En plassering som er
   * husket fra utskriften, slippes, så det som står i fila gjelder.
   */
  const settKartsenter = (x: number, y: number) => {
    setVelgerKartsenter(false)
    if (!løypeRå) return
    const nøkkel = gyldigDel !== null ? `${løypeRå.id}#${gyldigDel}` : løypeRå.id
    const husket = utskriftsvalg?.[nøkkel]
    const flyttet = arkMedMidt(
      event,
      løypeRå.id,
      { ...aktivtPaatrykk, utskriftsmålestokk: standardSkala },
      { x, y },
      husket,
      gyldigDel,
    )
    if (!flyttet) return
    gjør(flyttArket(utkast, løypeRå.id, gyldigDel, flyttet.utskrift, { x: x - flyttet.dx, y: y - flyttet.dy }))
    if (husket && onUtskriftsvalg) {
      onUtskriftsvalg({ ...utskriftsvalg, [nøkkel]: { ...husket, papir: 'fil', midt: undefined, lagtVed: undefined, layoutFlytt: undefined } })
    }
  }
  /**
   * Et ark som er dratt i utskriften, står bare i nettleseren, med layouten
   * flyttet med seg der. Her redigeres løypefila, og layouten står der den
   * er lagt ut — så arket tas inn i utkastet: utsnittet lagres i løypa, og
   * layouten følger arket (`flyttArket`). Da viser løypeleggeren, utskriften og neste
   * versjon det samme.
   */
  const tattInn = useRef(new Set<string>())
  useEffect(() => {
    // Ikke mens løypeleggeren står skjult, eller utskriften er åpen: der
    // flyttes layouten fortsatt med arket, og arket ville hoppet.
    if (!løypeRå || !onUtskriftsvalg || opptatt || skriverUt || visForhånd) return
    const nøkkel = gyldigDel !== null ? `${løypeRå.id}#${gyldigDel}` : løypeRå.id
    const husket = utskriftsvalg?.[nøkkel]
    if (!husket?.midt || !husket.lagtVed) return
    // React kan kjøre effekten to ganger før det huskede er oppdatert.
    const merke = `${nøkkel}|${husket.midt.x}|${husket.midt.y}`
    if (tattInn.current.has(merke)) return
    tattInn.current.add(merke)
    const flyttet = arkMedMidt(
      event,
      løypeRå.id,
      { ...aktivtPaatrykk, utskriftsmålestokk: standardSkala },
      husket.midt,
      { ...husket, midt: undefined, lagtVed: undefined },
      gyldigDel,
    )
    if (!flyttet) return
    gjør(flyttArket(utkast, løypeRå.id, gyldigDel, flyttet.utskrift, husket.lagtVed))
    onUtskriftsvalg({ ...utskriftsvalg, [nøkkel]: { ...husket, papir: 'fil', midt: undefined, lagtVed: undefined, layoutFlytt: undefined } })
  }, [løypeRå?.id, gyldigDel, utskriftsvalg, opptatt, skriverUt, visForhånd])
  /** Flytter arket så løypa står midt i kartet på arket. */
  const midtstillArket = () => {
    if (!løypeRå) return
    const nøkkel = gyldigDel !== null ? `${løypeRå.id}#${gyldigDel}` : løypeRå.id
    const m = midtPåLøypa(
      event,
      løypeRå.id,
      { ...aktivtPaatrykk, utskriftsmålestokk: standardSkala },
      utskriftsvalg?.[nøkkel],
      gyldigDel,
    )
    if (m) settKartsenter(m.x, m.y)
  }

  /**
   * Om et punkt ligger på den stiplede kanten av arket, så den kan gripes og
   * dras. Bare med «Velg» og en løype, og ikke mens noe er valgt — da er
   * draget for det valgte. `piksel` er kartmillimeter per skjermpiksel; kanten
   * kan gripes noen piksler til hver side.
   */
  const påArkkanten = (p: Punkt, piksel: number): boolean => {
    if (verktøy !== 'velg' || !løypeRå || !arkboks || velgerKartsenter) return false
    if (valgt || valgtObjekt || valgtSymbol || flervalg.length > 0 || velgFlere) return false
    const tol = 6 * piksel
    const b = arkboks
    const innenfor = (d: number) =>
      p.x >= b.minX - d && p.x <= b.maxX + d && p.y >= b.minY - d && p.y <= b.maxY + d
    return innenfor(tol) && !innenfor(-tol)
  }
  const arkstrøk = {
    start: (p: Punkt, piksel: number) => {
      if (!påArkkanten(p, piksel)) return false
      setArkdrag({ fra: p, til: p })
      return true
    },
    flytt: (p: Punkt) => setArkdrag((d) => (d ? { ...d, til: p } : d)),
    slutt: (p: Punkt, dratt: boolean) => {
      const d = arkdragRef.current
      setArkdrag(null)
      if (!d || !dratt || !arkboks) return
      settKartsenter(
        (arkboks.minX + arkboks.maxX) / 2 + p.x - d.fra.x,
        (arkboks.minY + arkboks.maxY) / 2 + p.y - d.fra.y,
      )
    },
    avbryt: () => setArkdrag(null),
    over: påArkkanten,
  }

  /** Velger det som står under et trykk, slik et trykk i tomt kart gjør. */
  const trykkILayout = (p: Punkt, leggTil: boolean) => {
    const id = objektVed(objekterFor(event, løype?.id ?? null, gyldigDel), p, ringradius * 0.5)?.id ?? null
    if (leggTil || velgFlere) {
      if (id) veksleObjekt(id)
    } else {
      setValgtObjektId(id)
      setValgtId(null)
    }
  }
  /**
   * Drag i kartet med «Velg» i Utskrift: den stiplede kanten av arket flytter
   * arket, og med Shift eller «Velg flere» trekker et drag en ramme rundt
   * layouten som skal med i valget. Tekst, bilder og postbeskrivelsen tar
   * trykket selv, og knottene står utenfor (`MapView`).
   */
  const layoutstrøk = {
    start: (p: Punkt, piksel: number) => {
      strøkslag.current = null
      if (løypeRå && arkboks && arkstrøk.start(p, piksel)) {
        strøkslag.current = 'ark'
        return true
      }
      if (!shift.current && !velgFlere) return false
      strøkslag.current = 'ramme'
      rammestart.current = p
      setRammevalg({ fra: p, til: p })
      return true
    },
    flytt: (p: Punkt) => {
      if (strøkslag.current === 'ark') arkstrøk.flytt(p)
      else if (strøkslag.current === 'ramme') setRammevalg((r) => (r ? { ...r, til: p } : r))
    },
    slutt: (p: Punkt, dratt: boolean) => {
      const slag = strøkslag.current
      strøkslag.current = null
      if (slag === 'ark') return arkstrøk.slutt(p, dratt)
      setRammevalg(null)
      const fra = rammestart.current
      if (slag !== 'ramme' || !fra) return
      // Et trykk uten drag velger som et vanlig trykk med Shift.
      if (!dratt) return trykkILayout(fra, true)
      const inni = objekterIRamme(objekter, fra, p, arkFor)
      if (inni.length === 0) return
      const før = flervalg.length > 0 ? flervalg : valgtObjektId ? [valgtObjektId] : []
      settValgteObjekter([...new Set([...før, ...inni])])
      setValgtId(null)
    },
    avbryt: () => {
      strøkslag.current = null
      arkstrøk.avbryt()
      setRammevalg(null)
    },
    over: (p: Punkt, piksel: number) => Boolean(løypeRå && arkboks && påArkkanten(p, piksel)),
  }

  const flervalgpanel = (
    <Flervalgpanel
      antall={flervalg.length}
      arter={flervalgArter}
      velgFlere={velgFlere}
      onVelgFlere={() => setVelgFlere((v) => !v)}
      onSlett={slettValgt}
      onLukk={() => setValgtObjektId(null)}
    />
  )

  /** Forhåndsvisningen av utskriften, ved siden av kartet eller i en egen fane på telefon. */
  const utskriftsrute = (plass: {
    panelMål?: HTMLElement | null
    toppMål?: HTMLElement | null
    knappMål?: HTMLElement | null
    arbeidslinjeMål?: HTMLElement | null
    arbeidsMål?: HTMLElement | null
    arbeidsvisning?: Arbeidsvisning
    onArbeidsvisning?: (v: Arbeidsvisning) => void
    panelUnder?: boolean
    sammen?: boolean
    onVis?: () => void
    onLukk: () => void
  }) => (
    <Utskriftsmodus
      innebygd
      onKartform={setArkform}
      {...plass}
      tittel={tittel}
      event={event}
      løypeId={event.courses.some((l) => l.id === løypeId) ? løypeId : null}
      variant={gyldigVariant}
      del={gyldigDel}
      paatrykk={aktivtPaatrykk}
      kartinfo={kartinfo}
      løpsdato={løpsdato}
      hentKart={hentKart}
      raster={raster}
      kropp={kropp}
      georef={georef}
      arrangementId={arrangementId}
      husket={utskriftsvalg}
      onHusk={onUtskriftsvalg}
      onLagreUtsnitt={lagreUtsnitt}
      fargejustering={fargejustering}
      fargeoppsett={fargeoppsett}
      onFargejustering={onFargejustering}
      klubbfarger={klubbfarger}
      profiler={utskriftsprofiler}
      utgaver={utskriftsutgaver}
      onUtgaver={onUtskriftsutgaver}
      løperlister={løperlister}
      onLøperliste={onLøpere ? setLøperlisteFor : undefined}
      påtrykk={onPaatrykkoppsett ? påtrykkoppsett : undefined}
      onPåtrykk={onPaatrykkoppsett}
      onKartpåtrykk={onPaatrykk ? () => onPaatrykk(løype?.id ?? null) : undefined}
      kartpåtrykk={
        kartpåtrykk ? <Kartpaatrykkvalg key={løype?.id ?? ''} {...kartpåtrykk} startløype={løype?.id ?? null} /> : undefined
      }
      treningskart={treningskart}
      onTreningskart={onTreningskart}
      skjulTreningskart={skjulTreningskart}
      onKorridor={() => {
        velgVerktøy('korridor')
        tilKartet()
      }}
      onPensel={() => {
        velgVerktøy('pensel')
        tilKartet()
      }}
      onInnfelt={() => {
        velgVerktøy('innfelt')
        tilKartet()
      }}
      plassering={
        løype ? (
          <>
            <button
              onClick={() => {
                setVelgerKartsenter((v) => !v)
                tilKartet()
              }}
              aria-pressed={velgerKartsenter}
              title="Trykk i kartet der midten av arket skal stå"
            >
              {velgerKartsenter ? 'Trykk i kartet …' : 'Velg i kartet'}
            </button>
            <button onClick={midtstillArket} title="Flytt arket så løypa står midt i kartet på arket">
              Midt på løypa
            </button>
          </>
        ) : undefined
      }
      onVelgLøype={(id, variant, del) => {
        byttLøype(id ?? 'alle')
        setAktivVariant(variant)
        setAktivDel(del)
      }}
    />
  )

  /** Draget som vises, ellers det med posten som er valgt (den som sist ble satt ut), eller det siste. */
  const dragILegging = useMemo(() => {
    if (!effektivLøype || gafletAlle) return null
    const drag = dragILøypa(vist, effektivLøype)
    const plass = valgtId ? effektivLøype.controlIds.lastIndexOf(valgtId) : -1
    const i = drag.findIndex((d) => plass > d.fra && plass <= d.til)
    const vistDrag = gyldigDel !== null && delerRå[0]?.drag ? gyldigDel : i
    const nr = vistDrag >= 0 ? vistDrag : drag.length - 1
    return nr >= 0 ? `drag ${nr + 1}: ${(drag[nr]!.lengdeM / 1000).toFixed(2).replace('.', ',')} km` : null
  }, [vist, effektivLøype, gafletAlle, valgtId, gyldigDel, delerRå])

  const aktivtVerktøyNavn = verktøyinfo(verktøy).navn
  const løypeSammendrag = løype
    ? erPoengløype(løype)
      ? `${antallPoster(event, løype.controlIds)} poster · ${poengsum(løype)} p`
      : `${antallPoster(event, løype.controlIds)} poster · ${(løype.lengthM / 1000).toFixed(1).replace('.', ',')} km`
    : `${event.controls.filter((c) => c.kind === 'normal').length} poster`

  /** Navnet på løypa og varianten som vises, i kartet på en telefon. */
  const vistNavn = løype
    ? [
        løype.name,
        gyldigVariant && `variant ${gyldigVariant}`,
        gyldigDel !== null && `${delerRå[0]?.drag ? 'drag' : 'del'} ${gyldigDel + 1}`,
        // Mens postene settes ut, er lengden på draget det man legger etter.
        gyldigDel === null && verktøy === 'post' && dragILegging,
      ]
        .filter(Boolean)
        .join(' · ')
    : null

  /** Bytter mellom veivalgene og veien lengden måles langs. */
  const veibytte = løype?.lengdemåling === 'lovlig' && (
    <Valgknapper<'valg' | 'lovlig'>
      navn="Vis i kartet"
      verdi={veislag}
      valg={[
        ['valg', 'Veivalgene'],
        ['lovlig', 'Lovlig vei'],
      ]}
      onChange={(v) => {
        setVeislag(v)
        setVeiplass(null)
        setTegner([])
      }}
    />
  )
  /** Det C gjør når ingenting er valgt. */
  const zoomnavn = erLayoutModus && arkboks ? 'Zoom til arket' : 'Zoom til løypa'
  const kart = (
    <div
      className={`loype-arbeidsflate${!bredSkjerm && visning !== 'kart' ? ' gjemt' : ''}`}
      style={åpenForhånd ? { flex: `0 1 calc((100% - var(--sidespalte-bredde)) * ${kartandel})` } : undefined}
    >
      {åpenForhånd && arbeidsvisning !== 'layout' && <div className="arbeidsvalg-flate" ref={setArbeidsMål} />}
      <div
        className={`kartflate${verktøy !== 'velg' ? ' plasserer' : ''}${plasserer ? ' setter-poster' : ''}${innsetting ? ' skisserer' : ''}`}
        data-verktoy={verktøy}
      >
        <DeltMapView
          mapData={mapData}
          valgtIRo
          panorerMedMellomrom
          onHøyreklikk={høyreklikk}
          visMålestokk={visMålestokk}
          onVekslMålestokk={onVekslMålestokk}
          spor={erLayoutModus ? undefined : spor}
          stemplingsmerker={erLayoutModus ? undefined : stemplingsmerker}
        controls={iLøypa}
        ekstraPoster={løype ? vist.controls : undefined}
        objekter={erLayoutModus ? objekter : INGEN_OBJEKTER}
        skisse={hjelpestreker}
        nummerplass={løype?.nummerplass}
        løypeklipp={løype?.ringklipp}
        ferdigeNummerplasser={nummerplasser}
        beskrivelse={arkFor}
        tekstmakro={tekstmakro}
        valgtObjektId={valgtObjektId}
        flervalg={flervalg}
        onVelgObjekt={
          erLayoutModus
            ? (id, leggTil) => {
                if (leggTil || velgFlere) veksleObjekt(id)
                else setValgtObjektId(id)
                setValgtId(null)
                setVerktøy('velg')
              }
            : undefined
        }
        onTomtTrykk={(x, y, leggTil) => {
          const id = erLayoutModus
            ? (objektVed(objekterFor(event, løype?.id ?? null, gyldigDel), { x, y }, ringradius * 0.5)
                ?.id ?? null)
            : (symbolVed(symbolerFor(event, løype?.id ?? null, gyldigDel), { x, y }, ringradius * 0.5)
                ?.id ?? null)
          // Et bomtrykk mens flere velges, lar valget stå.
          const vei = !id && !leggTil && !velgFlere ? lengdeveiVed({ x, y }, kartet ? pikselMm(kartet, mapData.crs) : 0) : null
          if (vei) return visLovligStrekk(vei[0], vei[1], !harMus)
          if (leggTil || velgFlere) {
            if (id) veksleObjekt(id)
          } else {
            setValgtObjektId(id)
            if (erLayoutModus) setValgtId(null)
          }
        }}
        positionOf={positionOf}
        sequence={sekvens}
        etiketter={etiketter}
        showLegs={Boolean(løype) && !erPoengløype(løype)}
        strekkPar={erPoengløype(løype) ? undefined : strekkPar}
        kartbytteStartId={kartbytteStartId}
        dragstarter={(alleVar ?? aktivDelVisning)?.dragstarter}
        ekstraMål={ekstraMål}
        klyper={klyper}
        legs={strekk}
        symboler={symboler}
        selectedId={valgtId}
        andresPoster={erLayoutModus ? undefined : andresPoster}
        onSelect={
          erLayoutModus
            ? (id) => {
                if (!id || !løype || verktøy !== 'velg') {
                  velgPost(null)
                  return
                }
                const post = perId.get(id)
                velgPost(post && nummerpunkt(post) ? id : null)
              }
            : verktøy === 'veivalg'
              ? (id) => {
                  const post = id && perId.get(id)
                  if (post) trykkVeivalg(post)
                }
              : velgPost
        }
        moveMode={!erLayoutModus && Boolean(valgt) && verktøy === 'velg'}
        handles={håndtak}
        onHandleMove={flyttHåndtak}
        nummerhåndtak={nummerhåndtak}
        onHandleAvbryt={avbrytDrag}
        onHandleTrykk={(id) => {
          // Et trykk på et punkt i en vei tar det bort.
          const via = /^va\|(\d+)\|(\d+)$/.exec(id)
          if (via) {
            endreValgt((q, i) => {
              if (i !== Number(via[1])) return q
              const { auto: _a, ...resten } = q
              return { ...resten, via: q.via.filter((_, k) => k !== Number(via[2])), grunnlag: '' }
            })
            return
          }
          const post = /^vp\|(.+)$/.exec(id)?.[1]
          if (post) return trykkValg(perId.get(post)!)
          const v = /^v\|(\d+)$/.exec(id)
          if (v && valgtVei && veiFørDraget) {
            gjør(medVei(utkast, valgtVei, veiFørDraget.filter((_, i) => i !== Number(v[1]))))
            return
          }
          const m = /^o\|k\|(\d+)$/.exec(id)
          if (m && valgtObjektId) setKurvevalg({ id: valgtObjektId, i: Number(m[1]) })
        }}
        onHandleDrop={(id, x, y) => {
          if (id.startsWith('va|')) {
            if (veidras && valgtStrekk) lagreValg(valgtStrekk, tilLagring(valgtStrekk))
            setDrag(null)
            return
          }
          setDrag(null)
          if (id.startsWith('v|')) return gjør(veidragRef.current(utkast, id, { x, y }))
          // Punktet som ble dratt i en maske, er det som er valgt etterpå.
          const m = /^o\|(kn?)\|(\d+)$/.exec(id)
          if (m && valgtObjektId) {
            const i = Number(m[2])
            const o = (event.objekter ?? []).find((q) => q.id === valgtObjektId)
            const kurve = o && m[1] === 'k' ? kurveIKartet(o) : null
            const uten = kurve && utenKurvepunkt(kurve, i)
            const nabo = [-1, 1].some((d) => {
              const q = kurve?.[(i + d + kurve.length) % kurve.length]
              return q && Math.hypot(q.x - x, q.y - y) < ringradius * 0.5
            })
            if (o && uten && nabo) {
              setKurvevalg(null)
              return gjør(endreObjekt(visUtkast, o.id, (q) => medKurve(q, uten)))
            }
            setKurvevalg({ id: valgtObjektId, i: m[1] === 'kn' ? i + 1 : i })
          }
          const uten = punktSluppetPåNabo(id, { x, y })
          if (uten) return gjør(uten)
          const { p } = snappRef.current(id, { x, y })
          gjør(medDrag(visUtkast, id, p, valgtId, valgtObjektId, shift.current, beskrivelsesKolonner, flervalg, vistBane))
        }}
        ownPosition={null}
        onPickPoint={
          erLayoutModus && velgerKartsenter
            ? settKartsenter
            : verktøy === 'velg'
              ? undefined
              : trykk
        }
        onDobbeltklikk={
          erMåling ||
          verktøy === 'veivalg' ||
          verktøy === 'område' ||
          verktøy === 'stengt-område' ||
          verktøy === 'grense' ||
          verktøy === 'sperring' ||
          verktøy === 'kryssingsseksjon' ||
          verktøy === 'kutt' ||
          verktøy === 'linje' ||
          verktøy === 'linjetekst' ||
          verktøy === 'korridor' ||
          verktøy === 'filterområde' ||
          (hvittverktøy && !toHjørner) ||
          verktøy === 'maskering' ||
          (verktøy === 'forbudt-rute' && forbudtForm === 'linje')
            ? dobbeltklikk
            : undefined
        }
        målepunkter={målepunkterTilKart}
        måleModus={aktivMåleModus}
        måleTotalEtikett={måleTotalEtikett}
        onPeker={flyttPeker}
        onStrøk={
          verktøy === 'klipp'
            ? { start: strøkStart, flytt: strøkFlytt, slutt: strøkSlutt, avbryt: () => setStrøk(null) }
            : verktøy === 'pensel'
              ? penselstrøk
            : verktøy === 'maskering' && !velgerKartsenter
              ? maskestrøk
            : erLayoutModus && verktøy === 'velg'
              ? layoutstrøk
            : verktøy === 'veivalg' && valgtVei
              ? veislag === 'valg'
                ? valgstrøk
                : veistrøk
            : verktøy === 'velg' && visLovlig && løype?.lengdemåling === 'lovlig'
              ? lengdeveipeker
              : undefined
        }
        sikte={drag?.id.startsWith('v|grep|') || drag?.id.startsWith('vg|') ? { x: drag.x, y: drag.y } : null}
        veivalgslapper={veivalgslapper}
        onVelgVeivalg={(id) => {
          const skille = id.lastIndexOf('|')
          const s = veivalgene.strekk.find((q) => q.nøkkel === id.slice(0, skille))
          const plass = Number(id.slice(skille + 1))
          if (s) velgVeivalg(s, s === valgtStrekk && plass === plassIStrekket ? null : plass)
        }}
        onKart={setKartet}
        paatrykk={aktivtPaatrykk}
        kropp={kropp}
      />
      {klokkeavvik && !erLayoutModus && (
        <Klokkeavvikpanel
          verdi={klokkeavvik.verdi}
          forslag={klokkeavvik.forslag}
          onEndre={klokkeavvik.onEndre}
          onLeggPoster={postforslag && postforslag.forslag.length > 0 ? leggPosterPåMerkene : undefined}
        />
      )}
      {erMåling && (
        <div className="måle-kort" role="status" aria-live="polite">
          <div className="måle-kort-modus" role="group" aria-label="Målemåte">
            <button
              type="button"
              aria-pressed={verktøy === 'linjal'}
              onClick={() => velgVerktøy('linjal')}
            >
              Avstand
            </button>
            <button
              type="button"
              aria-pressed={verktøy === 'areal'}
              onClick={() => velgVerktøy('areal')}
            >
              Overflate
            </button>
          </div>
          <div className="måle-kort-tall">
            {verktøy === 'linjal' ? (
              <>
                <span className="måle-kort-verdi">
                  {måling ? formaterMeter(måling.totalM) : '0\u00a0m'}
                </span>
                <span className="måle-kort-detalj">
                  {måling ? (
                    <>
                      {(målepunkterTilKart?.length ?? 0) >= 3 && (
                        <span className="måle-kort-siste">
                          siste <span className="måle-fast-m">{formaterMeter(måling.sisteM)}</span>
                          {' · '}
                        </span>
                      )}
                      <span className="måle-fast-grad">
                        {String(måling.grader).padStart(3, '0')}°
                      </span>{' '}
                      <span className="måle-fast-ret">{måling.retning}</span>
                    </>
                  ) : (
                    'Trykk i kartet'
                  )}
                </span>
              </>
            ) : (
              <>
                <span className="måle-kort-verdi">
                  {arealMåling && (målepunkterTilKart?.length ?? 0) >= 3
                    ? formaterAreal(arealMåling.m2)
                    : '0\u00a0m²'}
                </span>
                <span className="måle-kort-detalj">
                  {arealMåling ? (
                    <>
                      omkrets{' '}
                      <span className="måle-fast-m">{formaterMeter(arealMåling.omkretsM)}</span>
                    </>
                  ) : (
                    'Trykk rundt området'
                  )}
                </span>
              </>
            )}
          </div>
          <div className="måle-kort-handlinger">
            {ferdigMåling ? (
              <>
                <span className="måle-kort-tips">Trykk i kartet for ny måling</span>
                <button
                  type="button"
                  className="liten"
                  onClick={() => setFerdigMåling(null)}
                >
                  Tøm
                </button>
              </>
            ) : tegner.length > 0 ? (
              <>
                <span className="måle-kort-tips">Dobbeltklikk for å avslutte</span>
                {kanFullføre && (
                  <button type="button" className="liten" onClick={fullførTegning}>
                    Ferdig
                  </button>
                )}
                <button
                  type="button"
                  className="liten"
                  onClick={() => {
                    setTegner([])
                    setPeker(null)
                  }}
                >
                  Tøm
                </button>
              </>
            ) : (
              <span className="måle-kort-tips">Dobbeltklikk for å avslutte</span>
            )}
          </div>
        </div>
      )}
      {melding && (
        <div className="kart-melding">
          {melding}
          {kanFullføre && (
            <>
              {' '}
              <button className="liten" onClick={fullførTegning}>
                Ferdig
              </button>
            </>
          )}
          {velgerKartsenter && (
            <>
              {' '}
              <button className="liten" onClick={() => setVelgerKartsenter(false)}>
                Avbryt
              </button>
            </>
          )}
          {tegner.length > 0 && (
            <>
              {' '}
              <button className="liten" onClick={() => (verktøy === 'veivalg' ? velgVeistrekk(null) : setTegner([]))}>
                Avbryt
              </button>
            </>
          )}
        </div>
      )}
      {/* På en telefon velges 1:1 bak «⋯», og boksen står bare mens den er på. */}
      {kanEnTilEn && (bredSkjerm || enTilEn) && (
        <div className="ekte-størrelse">
          <button
            aria-pressed={enTilEn}
            onClick={veksleEnTilEn}
            title={
              enTilEn
                ? 'Slå av 1:1 og zoom fritt igjen'
                : 'Vis kartet i samme størrelse som på det utskrevne arket'
            }
          >
            1:1
          </button>
          {enTilEn && (
            <span className="ekte-størrelse-tekst">
              som på arket, {målestokkTekst(aktivtPaatrykk.utskriftsmålestokk)}
              {skjermmål.kilde !== 'kalibrert' && ' · anslått'}
            </span>
          )}
          <button
            className="ekte-størrelse-innstilling"
            onClick={() => setKalibrerer(true)}
            title="Skjermstørrelse og kalibrering for 1:1"
            aria-label="Kalibrer skjermen for 1:1"
          >
            ⚙
          </button>
        </div>
      )}
      {bredSkjerm ? (
      <div
        className="kart-knapper palett"
        role="toolbar"
        aria-label="Verktøy"
        aria-orientation="vertical"
      >
        {aktivVerktøylinje.map((v, i) =>
          v === 'skille' ? (
            <div key={`skille-${i}`} className="kart-knapper-skille" role="separator" />
          ) : typeof v === 'string' ? (
            verktøyknapp(verktøyinfo(v))
          ) : (
            gruppeknapp(v)
          ),
        )}
      </div>
      ) : (
        <Verktøyskinne
          liste={
            erLayoutModus
              ? event.controls.length > 0
                ? { id: 'forhånd', navn: 'Forhåndsvis arket', ikon: Eye, onVelg: () => setVisning('utskrift') }
                : undefined
              : {
                  id: 'liste',
                  navn: løype ? 'Vis løypa og postene i den' : 'Vis postene',
                  ikon: ListIcon,
                  onVelg: () => setVisning('liste'),
                }
          }
          faste={fasteVerktøy.map(somValg)}
          aktivt={fasteVerktøy.includes(verktøy) ? null : somValg(verktøy)}
          onÅpne={() => setVerktøyarkÅpent(true)}
        />
      )}
      {!bredSkjerm && (
        <Kartvenstre
          onAngre={historie.i > 0 ? () => gå(-1) : undefined}
          løype={vistNavn}
          onLøype={kort?.onÅpne}
        />
      )}
      {!bredSkjerm && verktøyarkÅpent && (
        <Verktøyark bolker={verktøybolker()} onLukk={() => setVerktøyarkÅpent(false)} />
      )}
      {verktøy === 'veivalg' && løype && !erPoengløype(løype) && (
        <div className="verktøyvalg veivalg" role="group" aria-label="Valg for verktøyet">
          {veislag === 'valg' ? (
            <Veivalgslinje
              strekk={valgtStrekk}
              plass={plassIStrekket}
              onPlass={setVeiplass}
              onForrige={() => blaIVeistrekk(-1)}
              onNeste={() => blaIVeistrekk(1)}
              onBest={() =>
                endreValgt(({ best: _b, ...v }, i) =>
                  i === plassIStrekket && !_b ? { ...v, best: true as const } : v,
                )
              }
              onRett={
                veivalgskart.hvorforIkke
                  ? undefined
                  : () =>
                      endreValgt((v, i) => {
                        if (i !== plassIStrekket) return v
                        const { rett, auto: _a, ...resten } = v
                        return rett ? { ...resten, grunnlag: '' } : { ...resten, punkter: v.via, grunnlag: '', rett: true as const }
                      })
              }
              onTaBort={(plass) => valgtStrekk && taBortValg(valgtStrekk, plass)}
              onHentTilbake={hentTilbakeAvviste}
              onForeslå={veivalgskart.hvorforIkke ? undefined : () => void foreslåPåNytt()}
              jobber={finnerVei}
              bytte={veibytte}
            />
          ) : (
            <Lovliglinje
              {...lovliglengder}
              bytte={veibytte}
              harVei={Boolean(veiFørDraget)}
              egen={Boolean(valgtVei && veimotor.lovlig(valgtVei.fraId, valgtVei.tilId)?.egen)}
              tegner={tegner.length > 0}
              onForrige={() => blaIVeistrekk(-1)}
              onNeste={() => blaIVeistrekk(1)}
              onTegn={() => valgtVei && velgVeistrekk([valgtVei.fraId, valgtVei.tilId], true)}
              onAppens={() => valgtVei && gjør(medVei(utkast, valgtVei, null))}
            />
          )}
        </div>
      )}
      {(verktøy === 'whiteout' ||
        verktøy === 'maskering' ||
        verktøy === 'filterområde' ||
        verktøy === 'kartform' ||
        verktøy === 'klipp' ||
        verktøy === 'merk' ||
        verktøy === 'kartutdeling' ||
        verktøy === 'forbudt-rute' ||
        verktøy === 'sperring' ||
        verktøy === 'område' ||
        verktøy === 'linje' ||
        (verktøy === 'korridor' && iLøypa.length >= 2) ||
        verktøy === 'pensel' ||
        verktøy === 'ramme' ||
        verktøy === 'ellipse') && (
        <div className="verktøyvalg" role="group" aria-label="Valg for verktøyet">
          {verktøy === 'maskering' ? (
            <Valgknapper<'myk' | 'hjørne'>
              navn="Trykk gir"
              verdi={maskepunkt}
              valg={[
                ['myk', 'Mykt punkt'],
                ['hjørne', 'Hjørne'],
              ]}
              onChange={setMaskepunkt}
            />
          ) : verktøy === 'pensel' ? (
            <>
              <Valgknapper
                navn="Penselen"
                verdi={penselVisker ? 'visk' : 'skrap'}
                valg={[
                  ['skrap', 'Skrap fram'],
                  ['visk', 'Visk ut'],
                ]}
                onChange={(v) => setPenselVisker(v === 'visk')}
              />
              <label className="penselbredde" data-omvisning="penselbredde">
                <span>Bredde</span>
                <input
                  type="range"
                  min={5}
                  max={200}
                  step={5}
                  value={penselM}
                  aria-label="Penselens bredde i meter"
                  onChange={(e) => setPenselM(Number(e.target.value))}
                />
                <span>{penselM} m</span>
              </label>
            </>
          ) : verktøy === 'korridor' ? (
            <>
              <button type="button" onClick={korridorLangsLøypa} data-omvisning="korridor-langs-løypa">
                <Route aria-hidden="true" /> Langs hele løypa
              </button>
              <Korridorstrekning
                poster={iLøypa.map((c) => ({ id: c.id, navn: korridorpost(c) }))}
                videre={korridorveier}
                onLag={korridorMellom}
              />
            </>
          ) : verktøy === 'klipp' ? (
            <>
            {løype && (
              <Valgknapper
                navn="Ringklipp gjelder"
                verdi={ringklippGjelder}
                valg={[
                  ['løypa', 'Denne løypa'],
                  ['alle', 'Alle løyper'],
                ]}
                onChange={setRingklippGjelder}
              />
            )}
            {klippforslag ? (
              <span className="klippforslag">
                <span>
                  {antallKlippforslag === 0
                    ? 'Ingen forslag'
                    : `${klippValgt.size} av ${antallKlippforslag} valgt`}
                </span>
                {antallKlippforslag > 0 && (
                  <button
                    type="button"
                    className="primar"
                    onClick={brukKlippforslag}
                    disabled={klippValgt.size === 0}
                    title={klippValgt.size === 0 ? 'Trykk på forslagene du vil ha med, i kartet' : undefined}
                  >
                    {klippValgt.size > 0 ? `Klipp ${klippValgt.size}` : 'Klipp'}
                  </button>
                )}
                {antallKlippforslag > 0 && klippValgt.size < antallKlippforslag && (
                  <button type="button" onClick={velgAlleKlippforslag}>
                    Velg alle
                  </button>
                )}
                <button type="button" onClick={() => setKlippforslag(null)}>
                  {antallKlippforslag > 0 ? 'Forkast' : 'Lukk'}
                </button>
              </span>
            ) : (
              <>
              <button
                type="button"
                onClick={foreslåKlipp}
                disabled={!mapData.indeks}
                title={
                  mapData.indeks
                    ? løype
                      ? 'Finn det ringene og strekkene dekker i kartet, og foreslå klipp der'
                      : 'Finn det ringene dekker i kartet, og foreslå klipp der. Strekkene er med inne i en løype'
                    : 'Bare for OCAD- og Mapper-kart: et bildekart har ingen detaljer å kjenne igjen'
                }
                data-omvisning="foreslå-klipp"
              >
                <Sparkles aria-hidden="true" /> Foreslå klipp
              </button>
              {mapData.indeks && (
                <label className="klippforslag" title="Tar også med stier, bekker og gjerder som krysser en ring. Langs et strekk er de alltid med">
                  <input
                    type="checkbox"
                    checked={klippLinjer}
                    onChange={(e) => setKlippLinjer(e.target.checked)}
                  />
                  Også stier og bekker
                </label>
              )}
              </>
            )}
            </>
          ) : verktøy === 'merk' ? (
            <Valgknapper navn="Merket" verdi={merkevalg} valg={MERKEVALG} onChange={setMerkevalg} />
          ) : verktøy === 'kartutdeling' ? (
            <Valgknapper
              navn="Kartutdeling"
              verdi={kartutdelingForm}
              valg={[
                ['før-start', 'Før start'],
                ['på-strekk', 'Midt på strekk'],
              ]}
              onChange={setKartutdelingForm}
            />
          ) : verktøy === 'forbudt-rute' ? (
            <Valgknapper
              navn="Form"
              verdi={forbudtForm}
              valg={[
                ['punkt', 'Enkelt kryss'],
                ['linje', 'Langs linje'],
              ]}
              onChange={(v) => {
                setForbudtForm(v)
                setTegner([])
              }}
            />
          ) : verktøy === 'sperring' ? (
            <Valgknapper
              navn="Belte"
              verdi={String(sperrebelteMm)}
              valg={SPERREBELTER_MM.map((mm): [string, string] => [String(mm), `${mm} mm`])}
              onChange={(v) => setSperrebelteMm(Number(v))}
            />
          ) : verktøy === 'område' ? (
            <Valgknapper
              navn="Område"
              verdi={områdeart}
              valg={Object.entries(OMRÅDENAVN).map(
                ([art, navn]) => [art as Områdeart, navn.replace(/ område$/, '')] as [Områdeart, string],
              )}
              onChange={setOmrådeart}
            />
          ) : verktøy === 'kartform' ? (
            <>
              <Valgknapper<Kartformvalg>
                navn="Form"
                verdi={kartform.form}
                valg={[
                  ...KARTFORMER.map((f): [Kartformvalg, string] => [f.form, f.navn]),
                  ['svg', kartform.svg ? 'Fra SVG-fil' : 'SVG-fil …'],
                  ['egen', 'Tegn selv'],
                ]}
                onChange={(form) => {
                  setTegner([])
                  setKartformFeil(null)
                  // Uten en fil er det ingenting å sette ut: da spørres det etter en.
                  if (form === 'svg' && !kartform.svg) return kartformFil.current?.click()
                  setKartform((k) => ({ ...k, form }))
                }}
              />
              <input
                ref={kartformFil}
                type="file"
                accept=".svg,image/svg+xml"
                hidden
                aria-label="SVG-fil med formen"
                onChange={(e) => {
                  void lesKartformFil(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {kartform.form === 'svg' && (
                <button type="button" className="liten" onClick={() => kartformFil.current?.click()}>
                  Velg en annen fil …
                </button>
              )}
              {kartform.form === 'egen' && (
                <label className="løypelegger-kryss">
                  <input
                    type="checkbox"
                    checked={kartform.myk}
                    onChange={(e) => setKartform((k) => ({ ...k, myk: e.target.checked }))}
                  />
                  Myke kanter
                </label>
              )}
              {kartformring && iLøypa.length > 0 && (
                <button type="button" onClick={kartformRundtLøypa}>
                  Legg rundt løypa
                </button>
              )}
              {kartformFeil && (
                <span className="feil" role="alert">
                  {kartformFeil}
                </span>
              )}
            </>
          ) : verktøy === 'filterområde' ? (
            <Valgknapper
              navn="Inni"
              verdi={områdevalgFor(filterområdevalg) ?? 'kurvekart'}
              valg={OMRÅDEVALG.map((f) => [f.id, f.navn] as [string, string])}
              onChange={(id) => setFilterområdevalg(OMRÅDEVALG.find((f) => f.id === id)?.skjul ?? [])}
            />
          ) : verktøy === 'whiteout' ? (
            <>
              <Valgknapper
                navn="Form"
                verdi={hvitt.form}
                valg={[
                  ['rektangel', 'Rektangel'],
                  ['mangekant', 'Mangekant'],
                ]}
                onChange={(form) => {
                  setHvitt((h) => ({ ...h, form }))
                  setTegner([])
                }}
              />
              <Valgknapper
                navn="Dekk"
                verdi={hvitt.utenfor ? 'utenfor' : 'innenfor'}
                valg={[
                  ['innenfor', 'Innsida'],
                  ['utenfor', 'Alt utenfor'],
                ]}
                onChange={(v) => setHvitt((h) => ({ ...h, utenfor: v === 'utenfor' }))}
              />
            </>
          ) : (
            <Strekvalg
              stil={
                verktøy === 'linje'
                  ? linjestil
                  : verktøy === 'ramme'
                    ? rammestil
                    : ellipsestil
              }
              visHjørne={verktøy === 'ramme'}
              onChange={
                verktøy === 'linje'
                  ? setLinjestil
                  : verktøy === 'ramme'
                    ? setRammestil
                    : setEllipsestil
              }
            />
          )}
        </div>
      )}
      {!bredSkjerm && !erLayoutModus && !valgt && valgtSymbol && (
        <Symbolpanel
          symbol={valgtSymbol}
          løype={løype}
          antallDeler={delerRå.length}
          utkast={utkast}
          gjør={gjør}
          onLukk={() => setValgtObjektId(null)}
          velgFlere={velgFlere}
          onVelgFlere={() => setVelgFlere((v) => !v)}
          kutt={valgtKutt}
          kuttlengder={kuttlengder}
          normTilKartMm={(mm) => kartMm(mm, aktivtPaatrykk)}
          onFortsett={
            valgtSymbol.id &&
            (valgtSymbol.art === 'forbudt-grense' || valgtSymbol.art === 'kryssingsseksjon')
              ? (ende) => startFortsett('symbol', valgtSymbol.id!, ende)
              : undefined
          }
        />
      )}
      {!bredSkjerm && erLayoutModus && !valgt && flervalg.length > 0 && flervalgpanel}
      {!bredSkjerm && erLayoutModus && !valgt && valgtObjekt && (
        <Objektpanel
          objekt={valgtObjekt}
          løype={løype}
          antallDeler={delerRå.length}
          utkast={visUtkast}
          gjør={gjør}
          ytterkant={ytterkant}
          tilKartMm={tilKartMm}
          kartmålestokk={aktivtPaatrykk.kartmålestokk}
          raderPerKolonne={(k) => arkFor(k).rader}
          synlige={synligeObjekter}
          onLukk={() => setValgtObjektId(null)}
          bildekart={raster !== undefined}
          velgFlere={velgFlere}
          onVelgFlere={() => setVelgFlere((v) => !v)}
          kurvepunkt={kurvevalg?.id === valgtObjekt.id ? kurvevalg.i : null}
          onKurvepunkt={(i) => setKurvevalg(i === null ? null : { id: valgtObjekt.id, i })}
          onFortsett={
            (valgtObjekt.art === 'korridor' && !erPenselstrøk(valgtObjekt)) || valgtObjekt.art === 'linje' || valgtObjekt.art === 'linjetekst'
              ? (ende) => startFortsett('objekt', valgtObjekt.id, ende)
              : undefined
          }
        />
      )}
      {!bredSkjerm && !erLayoutModus && valgt && (
        <Postpanel
          post={valgt}
          løype={løype}
          variant={gyldigVariant}
          onVelgVariant={setAktivVariant}
          onLeggIGrein={settInnHer}
          onSettKlype={() => velgVerktøy('klype')}
          antallLøyper={antallLøyper.get(valgt.id) ?? 0}
          kartindeks={mapData.indeks}
          ringradius={normradius}
          flyttes={drag?.id === 'post'}
          hurtigtaster={!opptatt}
          utkast={utkast}
          gjør={gjør}
          onLukk={() => setValgtId(null)}
        />
      )}
      {!bredSkjerm && erLayoutModus && valgt && løype && (
        <Postnummerpanel
          post={valgt}
          løype={løype}
          utkast={utkast}
          gjør={gjør}
          onLukk={() => setValgtId(null)}
        />
      )}
      </div>
      {bredSkjerm && (
        <footer className="loype-status" aria-label="Statuslinje">
          <div className="loype-status-venstre">
            <span className="loype-status-verktoy">{aktivtVerktøyNavn}</span>
            {liveMål ? (
              <span className="loype-status-mal">{liveMål}</span>
            ) : (
              <span className="loype-status-tips">
                {kanFullføre
                  ? 'Enter eller høyreklikk for å fullføre · ⇧ låser vinkel'
                  : tegner.length > 0 && toHjørner
                    ? 'Trykk i motsatt hjørne · ⇧ for 1:1'
                    : verktøy !== 'velg'
                      ? 'Høyreklikk eller Esc for Velg · Mellomrom + dra for å panorere'
                      : 'Mellomrom + dra for å panorere · Høyreklikk for meny'}
              </span>
            )}
          </div>
          <div className="loype-status-hoyre">
            <span className="loype-status-sammendrag">{[løypeSammendrag, dragILegging].filter(Boolean).join(' · ')}</span>
            <span className="loype-status-skille" aria-hidden="true" />
            <div className="loype-zoomgruppe" role="group" aria-label="Zoom">
              <button
                type="button"
                onMouseDown={utenFokus}
                onClick={() => zoom(-1)}
                aria-label="Zoom ut"
                title="Zoom ut (−)"
              >
                <ZoomOut aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={utenFokus}
                onClick={zoomTilValgtEllerLøype}
                aria-label={valgt || valgtObjekt || valgtSymbol ? 'Zoom til valgt' : zoomnavn}
                title={valgt || valgtObjekt || valgtSymbol ? 'Zoom til valgt (C)' : `${zoomnavn} (C)`}
              >
                <Focus aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={utenFokus}
                onClick={tilpassHeleKartet}
                aria-label="Tilpass hele kartet"
                title="Tilpass hele kartet (0)"
              >
                <Maximize2 aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={utenFokus}
                onClick={() => zoom(1)}
                aria-label="Zoom inn"
                title="Zoom inn (+)"
              >
                <ZoomIn aria-hidden="true" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  )

  const liste = (
    <div className="liste løypelegger-liste" ref={listeRef}>
      {!erLayoutModus && feltrettelser > 0 && (
        <p className="varsel">
          {feltrettelser === 1
            ? 'Én rettelse fra felt står ikke i løypa ennå.'
            : `${feltrettelser} rettelser fra felt står ikke i løypa ennå.`}{' '}
          Ta dem inn under Versjoner først, så bygger du videre på postene der
          de faktisk står.
        </p>
      )}
      {erLayoutModus ? (
        <Layoutpanel
          løype={løype}
          standardSkala={standardSkala}
          aktivSkala={aktivtPaatrykk.utskriftsmålestokk}
          objekter={objekter}
          valgtObjektId={valgtObjektId}
          utkast={utkast}
          gjør={gjør}
          velgerKartsenter={velgerKartsenter}
          onVelgKartsenter={() => {
            setVelgerKartsenter((v) => !v)
            setVisning('kart')
          }}
          onMidtstillArket={midtstillArket}
          onVelgObjekt={(id) => {
            setValgtObjektId(id)
            setValgtId(null)
            setVerktøy('velg')
            setVisning('kart')
          }}
          onKartoppsett={() => setOppsettÅpen(true)}
          onUtseende={() => setUtseendeÅpen(true)}
          onPaatrykk={åpnePåtrykk}
          onKartopplysninger={onKartopplysninger}
          onVariantblokk={
            løype && harGafling(løype)
              ? () => {
                  setNesteTekst('$(Variation)')
                  setVerktøy('tekst')
                  setVisning('kart')
                }
              : undefined
          }
          venterPåVariantblokk={nesteTekst === '$(Variation)' && verktøy === 'tekst'}
          onLøperblokk={
            løype && harGafling(løype) && onLøpere
              ? () => {
                  setNesteTekst(LØPERTEKST)
                  setVerktøy('tekst')
                  setVisning('kart')
                }
              : undefined
          }
          venterPåLøperblokk={nesteTekst === LØPERTEKST && verktøy === 'tekst'}
          medUtskrift={visForhånd}
        />
      ) : løype ? (
        <Løypeskjema
          key={løype.id}
          løype={løype}
          variant={gyldigVariant}
          varianter={varianterRå}
          onVelgVariant={(v) => {
            setAktivVariant(v)
            setAktivDel(null)
          }}
          onTsjekkisk={() => setTsjekkiskÅpen(true)}
          onIntervaller={() => setIntervallerÅpen(true)}
          onVelgLøype={byttLøype}
          plan={plan}
          onKlasser={() => setKlasserÅpen(true)}
          del={gyldigDel}
          deler={delerRå}
          onVelgDel={setAktivDel}
          poster={(effektivLøype?.controlIds ?? løype.controlIds)
            .map((id) => perId.get(id))
            .filter((c): c is Control => Boolean(c))}
          standardSkala={standardSkala}
          valgtId={valgtId}
          utkast={utkast}
          gjør={gjør}
          onVelg={(id, leddId) => {
            setValgtId(id)
            // En rad i treet er en bestemt plass: neste post kommer etter den,
            // også når posten står flere steder i løypa.
            if (leddId && perId.get(id)?.kind !== 'finish') {
              setUtpekt({ punkt: { slag: 'etter', ledd: leddId }, valgt: id })
            }
            setVerktøy('velg')
            setVisning('kart')
          }}
          numre={trenumre}
          innsettingspunkt={innsettingspunkt}
          setter={verktøy === 'post' || verktøy === 'kryssing' || verktøy === 'kartbytte'}
          onLeggIGrein={settInnHer}
          onDupliser={() => dupliser(løype.id)}
          onSlett={() => slett(løype.id)}
          onGåTilLayout={onGåTilLayout}
          veimotor={veimotor}
          sprint={(grunnPaatrykk.norm ?? normForMålestokk(event.mapScale)) === 'issprom'}
          onVeivalg={() => {
            velgVerktøy('veivalg')
            setVisning('kart')
          }}
          veivalgspanel={veivalgspanel}
          onVeivalgspanel={(på) => {
            setVeivalgspanel(på)
            if (på) velgVerktøy('veivalg')
            else if (verktøy === 'veivalg') velgVerktøy('velg')
          }}
          veivalgsliste={
            <Veivalgsliste
              veivalg={veivalgene}
              hvorforIkke={veivalgskart.hvorforIkke}
              valgt={
                valgtStrekk
                  ? { nøkkel: valgtStrekk.nøkkel, plass: plassIStrekket }
                  : veistrekk && { nøkkel: legNøkkel(veistrekk.fraId, veistrekk.tilId), plass: null }
              }
              onVelg={(s, plass) => {
                velgVeivalg(s, plass)
                setVisning('kart')
                visValgtStrekk([s.fra.id, s.til.id])
              }}
              onTaBort={taBortValg}
              onBehold={() =>
                gjørMed((u) =>
                  veivalgene.strekk.reduce(
                    (ut, s) => (s.foreslått && s.valg.length > 0 ? settValg(ut, løype.id, s.fra.id, s.til.id, tilLagring(s)) : ut),
                    u,
                  ),
                )
              }
            />
          }
          visVeivalg={visVeivalg}
          onVisVeivalg={setVisVeivalg}
          visLovlig={visLovlig}
          onVisLovlig={setVisLovlig}
          onStrekk={visLovligStrekk}
        />
      ) : (
        <AllePoster
          event={event}
          antallLøyper={antallLøyper}
          valgtId={valgtId}
          register={register}
          registerFilter={registerFilter}
          onRegisterFilter={setRegisterFilter}
          onVelg={(id) => {
            setValgtId(id)
            setVerktøy('velg')
            setVisning('kart')
          }}
          onNyLøype={() => byttLøype('ny')}
          onÅpneLøype={byttLøype}
          onNyttNavn={nyttNavn}
          onDupliser={dupliser}
          onSlett={slett}
          onFlytt={(id, steg) => gjør(flyttLøype(utkast, id, steg))}
          onOmnummerer={() => setOmnummererÅpen(true)}
          onSlettUbrukte={() => {
            const ubrukte = ubruktePoster(event)
            if (ubrukte.length === 0) return
            const koder = ubrukte
              .map((c) => (c.kind === 'normal' ? (c.code ?? '?') : KIND_LABEL[c.kind]))
              .join(', ')
            if (
              !window.confirm(
                `Slette ${ubrukte.length === 1 ? '1 ubrukt post' : `${ubrukte.length} ubrukte poster`} (${koder})?`,
              )
            ) {
              return
            }
            gjør(slettUbruktePoster(utkast))
            if (valgtId && ubrukte.some((c) => c.id === valgtId)) setValgtId(null)
          }}
        />
      )}
      {endret && (
        <p className="løypelegger-forkast">
          <button
            className="liten fare"
            onClick={forkastUtkast}
          >
            Forkast utkastet
          </button>
        </p>
      )}
    </div>
  )

  /**
   * Det man gjør en sjelden gang. På bred skjerm står det som knapper i raden.
   * På en telefon brakk de raden over fire linjer og tok kartet sin plass, så
   * der ligger de bak «⋯», og raden holder seg på én linje. «Lagre» ligger
   * der også: utkastet lagres for hvert grep, så en versjon lages sjelden, og
   * en prikk på «⋯» sier at det er noe å lagre.
   */
  const sjeldne: {
    navn: string
    /** Kortere navn på flisa på en telefon. */
    kort?: string
    ikon: LucideIcon
    merke?: string
    varsel?: boolean
    title: string
    av?: boolean
    onClick: () => void
  }[] = erLayoutModus
    ? // «Arkmal …» og «Utseende …» står i spalta (`Layoutpanel`), så raden
      // over kartet holder seg til løypa, angre og lagre. Resten ligger bak «⋯».
      [
        {
          navn: 'Løse postbeskrivelser …',
          kort: 'Løse beskrivelser',
          ikon: IkonPostbeskrivelse,
          title: 'Lag PDF med løse postbeskrivelser til kutting og utdeling',
          av: event.controls.length === 0,
          onClick: () => setBeskrivelserÅpen(true),
        },
      ]
    : [
        {
          navn: 'Klasser',
          ikon: UsersRound,
          title: plan?.courses.length
            ? 'Klassene i hver løype, og klasseplanen fra arrangørsystemet'
            : 'Klassene som går hver løype',
          onClick: () => setKlasserÅpen(true),
        },
        {
          navn: 'Løypenivåer',
          ikon: GraduationCap,
          title: 'Hva som kjennetegner en løype på N-, C-, B- og A-nivå, og tips til løypeleggeren',
          onClick: () => setNivåerÅpen(true),
        },
        {
          navn: 'Rapporter',
          ikon: ClipboardCheck,
          title: 'Rapporter: kvalitetskontroll, løypeoversikt, belastning og postmatrise',
          av: event.controls.length === 0 && event.courses.length === 0,
          onClick: () => setRapportÅpen(true),
        },
        ...(onVelgSpor
          ? [
              {
                navn: 'Spor',
                ikon: Footprints,
                merke: spor && spor.length > 0 ? `${spor.length}` : undefined,
                varsel: false,
                title: 'Vis loggsporene fra utsettingen eller spor fra løpet under løypa',
                onClick: onVelgSpor,
              },
            ]
          : []),
        ...(versjoner
          ? [
              {
                navn: 'Versjoner',
                ikon: History,
                merke: versjoner.merke,
                varsel: versjoner.varsel,
                title: versjoner.varsel
                  ? 'Løypeversjoner — rettelser i felt er ikke tatt med i en versjon'
                  : 'Løypeversjoner: last opp ny løypefil, eller gå tilbake til en tidligere',
                onClick: versjoner.onÅpne,
              },
            ]
          : []),
      ]
  const sjeldentVarsel = sjeldne.some((k) => k.varsel)
  const sjeldenInnhold = (k: (typeof sjeldne)[number]) => (
    <>
      {k.navn}
      {k.merke && <span className="knappmerke">{k.merke}</span>}
      {k.varsel && <span className="varselprikk" aria-hidden="true" />}
    </>
  )
  const sjeldenKnapp = (k: (typeof sjeldne)[number]) => (
    <button key={k.navn} onClick={k.onClick} disabled={k.av} title={k.title}>
      {sjeldenInnhold(k)}
    </button>
  )
  const lagreknapp = (
    <button
      className="primar"
      onClick={() => setLagrer(true)}
      disabled={!endret}
      title={endret ? `Lagre som versjon ${nesteVersjon} (${MOD}S)` : 'Ingenting er endret'}
    >
      Lagre
    </button>
  )

  /** Varianten og delen av løypa som vises. */
  const antallLøpere = (løype && løperlister?.[løype.id]?.length) || 0
  const harDelvalg = Boolean(løype) && (varianterRå.length > 0 || delerRå.length > 1)
  const delvalg = (
    <>
        {løype && varianterRå.length > 0 && (
          <>
            <select
              value={gyldigVariant ?? 'alle'}
              onChange={(e) => {
                setAktivVariant(e.target.value === 'alle' ? null : e.target.value)
                setAktivDel(null)
              }}
              aria-label="Variant"
              title="Velg gaflingsvariant eller alle varianter"
            >
              <option value="alle">Alle varianter ({varianterRå.length})</option>
              <Variantvalg varianter={varianterRå} />
            </select>
            {onLøpere && (
              <button
                onClick={() => setLøperlisteFor(løype.id)}
                title="Hvem som løper hvilken gafling: skriv eller lim inn løperne, og fordel gaflingene"
              >
                <UsersRound aria-hidden="true" /> Løpere
                {antallLøpere > 0 && <span className="knappmerke">{antallLøpere}</span>}
              </button>
            )}
            {!erLayoutModus && (
              <button
                onClick={() => setStafettÅpen(true)}
                title="Stafettlag, etapper og gaflingsfordeling"
              >
                Stafett
              </button>
            )}
          </>
        )}
        {løype && delerRå.length > 1 && (
          <select
            value={gyldigDel === null ? 'alle' : String(gyldigDel)}
            onChange={(e) =>
              setAktivDel(e.target.value === 'alle' ? null : Number(e.target.value))
            }
            aria-label={delerRå[0]!.drag ? 'Drag' : 'Kartdel'}
            title={`Velg ${delerRå[0]!.drag ? 'hvilket drag' : 'hvilken kartdel'} som vises`}
          >
            <option value="alle">
              {delerRå[0]!.drag ? 'Alle dragene' : 'Alle deler'} ({delerRå.length})
            </option>
            {delerRå.map((d) => (
              <option key={d.del} value={String(d.del)}>
                {d.drag ? 'Drag' : 'Del'} {d.del + 1} ({(d.lengdeM / 1000).toFixed(d.drag ? 2 : 1).replace('.', ',')} km)
                {d.slutterMedKartbytte?.vending ? ' ↻' : ''}
              </option>
            ))}
          </select>
        )}
    </>
  )

  const løypevelger = (
        <select
          value={løypeId}
          onChange={(e) => {
            byttLøype(e.target.value)
            kort?.onLukk()
          }}
          aria-label="Løype"
        >
          <option value="alle">Alle poster</option>
          {event.courses.map((l) => {
            const pSum = erPoengløype(l) ? poengsum(l) : 0
            return (
              <option key={l.id} value={l.id}>
                {l.name}
                {` (${
                    erPoengløype(l)
                      ? pSum > 0
                        ? `poeng · ${pSum} p`
                        : 'poeng'
                      : `${(l.lengthM / 1000).toFixed(1)} km`
                  })`}
              </option>
            )
          })}
          {!erLayoutModus && <option value="ny">＋ Ny løype</option>}
        </select>
  )

  /** Flisene i kortet på en telefon: det som gjøres av og til. */
  const fliser: Kortflis[] = [
    ...(historie.i < historie.steg.length - 1
      ? [{ id: 'gjør-om', navn: 'Gjør om', ikon: Redo2, onClick: () => gå(1) }]
      : []),
    ...sjeldne.map((k) => ({
      id: k.navn,
      navn: k.kort ?? k.navn,
      ikon: k.ikon,
      hjelp: k.title,
      merkelapp: k.merke,
      varsel: k.varsel,
      av: k.av,
      onClick: k.onClick,
    })),
    {
      id: 'vis-alt',
      navn: erLayoutModus && arkboks ? 'Vis hele arket' : løype ? 'Vis hele løypa' : 'Vis alle postene',
      ikon: Focus,
      hjelp: 'Zoom kartet så alt kommer med',
      onClick: () => {
        setVisning('kart')
        zoomTilValgtEllerLøype()
      },
    },
    ...(kanEnTilEn
      ? [
          {
            id: 'en-til-en',
            navn: 'Størrelse 1:1',
            ikon: Maximize2,
            hjelp: enTilEn
              ? 'Slå av, og zoom fritt igjen'
              : 'Vis kartet i samme størrelse som på det utskrevne arket',
            merkelapp: enTilEn ? 'på' : undefined,
            onClick: () => {
              setVisning('kart')
              veksleEnTilEn()
            },
          },
        ]
      : []),
  ]

  return (
    <div
      className={`app løypelegger${bredSkjerm ? '' : ' mobil'}${!bredSkjerm && visning === 'kart' ? ' mobilkart' : ''}`}
      ref={appRef}
    >
      {hode}
      {bredSkjerm && (
      <div className="toppbar verktøyrad">
        {løypevelger}
        {delvalg}
        <button
          onClick={() => gå(-1)}
          disabled={historie.i === 0}
          aria-label="Angre"
          title={`Angre (${MOD}Z)`}
        >
          <Undo2 aria-hidden="true" />
        </button>
        <button
          onClick={() => gå(1)}
          disabled={historie.i >= historie.steg.length - 1}
          aria-label="Gjør om"
          title={`Gjør om (${MOD}⇧Z)`}
        >
          <Redo2 aria-hidden="true" />
        </button>
        <button onClick={() => setHjelp(true)} aria-label="Hurtigtaster" title="Hurtigtaster (?)">
          <Keyboard aria-hidden="true" />
        </button>
        {romsligVerktøyrad ? (
          <>
            {sjeldne.map(sjeldenKnapp)}
            {lagreknapp}
          </>
        ) : (
          <>
            <div className="verktøygruppe mermeny">
              <button
                onClick={() => setÅpenGruppe(åpenGruppe === 'mer' ? null : 'mer')}
                aria-haspopup="menu"
                aria-expanded={åpenGruppe === 'mer'}
                aria-label={sjeldentVarsel ? 'Mer — noe krever oppmerksomhet' : 'Mer'}
                title="Flere verktøy og dialoger"
              >
                <Ellipsis aria-hidden="true" />
                {sjeldentVarsel && <span className="varselprikk" aria-hidden="true" />}
              </button>
              {åpenGruppe === 'mer' && (
                <div className="layoutmeny" role="menu" aria-label="Mer">
                  {sjeldne.map((k) => (
                    <button
                      key={k.navn}
                      role="menuitem"
                      disabled={k.av}
                      onClick={() => {
                        setÅpenGruppe(null)
                        k.onClick()
                      }}
                    >
                      {sjeldenInnhold(k)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {lagreknapp}
          </>
        )}
        <button
            onMouseDown={utenFokus}
            onClick={() => leggSidespalteSammen(!sidespalteSammen)}
            aria-pressed={!sidespalteSammen}
            aria-label={sidespalteSammen ? 'Vis sidepanelet' : 'Skjul sidepanelet'}
            title={`${sidespalteSammen ? 'Vis' : 'Skjul'} sidepanelet (${MOD}B)`}
          >
            {sidespalteSammen ? (
              <PanelRightOpen aria-hidden="true" />
            ) : (
              <PanelRightClose aria-hidden="true" />
            )}
          </button>
        {/* Hva venstre rute viser — layouten eller trykket; Utskriftsmodus fyller den. */}
        {åpenForhånd && <div className="arbeidslinje" ref={setArbeidslinjeMål} />}
      </div>
      )}
      {!bredSkjerm && kort?.åpent && (
        <Områdekort tittel={erLayoutModus ? 'Utskrift' : 'Løyper'} onLukk={kort.onLukk}>
          {/* Utkastet lagres på telefonen for hvert grep. Versjonen er det de
              andre får, så den står øverst når det er noe å lagre. */}
          {endret && (
            <Kortlagring
              lagre={`Lagre som versjon ${nesteVersjon}`}
              onLagre={() => setLagrer(true)}
              onForkast={forkastUtkast}
              onLukk={kort.onLukk}
            />
          )}
          <Kortvisninger
            onLukk={kort.onLukk}
            visninger={[
              { navn: 'Kart', ikon: MapIcon, valgt: visning === 'kart', onVelg: () => setVisning('kart') },
              {
                navn: erLayoutModus ? 'Layout' : løype ? 'Løypa' : 'Postene',
                ikon: erLayoutModus ? LayoutTemplate : ListIcon,
                valgt: visning === 'liste',
                onVelg: () => setVisning('liste'),
              },
              ...(erLayoutModus && event.controls.length > 0
                ? [
                    {
                      navn: 'Forhåndsvis',
                      ikon: Eye,
                      valgt: visning === 'utskrift',
                      onVelg: () => setVisning('utskrift'),
                    },
                  ]
                : []),
            ]}
          />
          <div className="kortvelgere">
            {løypevelger}
            {harDelvalg && delvalg}
          </div>
          <Kortfliser fliser={fliser} onLukk={kort.onLukk} />
        </Områdekort>
      )}

      <div
        className={`innhold${bredSkjerm ? ' delt' : ''}${visForhånd ? ' forhåndsviser' : ''}${bredSkjerm && sidespalteSammen ? ' sidespalte-sammen' : ''}`}
        ref={innholdRef}
        style={
          bredSkjerm && !sidespalteSammen && panelBredde
            ? ({ '--sidespalte-bredde': `min(${panelBredde}px, 40vw)` } as CSSProperties)
            : undefined
        }
      >
        {/* Kartet står i live bak Løype/Layout/Forhåndsvisning på telefon, så
            det slipper å lese kartet på nytt og beholder zoom og utsnitt. */}
        {kart}
        {visForhånd && (
          <>
            {åpenForhånd && (
            <div
              className="delingslinje"
              role="separator"
              aria-orientation="vertical"
              aria-label="Bredden på kartet og forhåndsvisningen"
              aria-valuemin={Math.round(MINSTE_ANDEL * 100)}
              aria-valuemax={Math.round(STØRSTE_ANDEL * 100)}
              aria-valuenow={Math.round(kartandel * 100)}
              tabIndex={0}
              title="Dra for å endre hvor mye plass kartet og forhåndsvisningen får"
              onPointerDown={begynnDeling}
              onKeyDown={skyvDeling}
              onDoubleClick={() => {
                setKartandel(VANLIG_ANDEL)
                skrivStreng(ANDELNØKKEL, null)
              }}
            />
            )}
            <Suspense fallback={<div className={`utskrift-innebygd${forhåndSammen ? ' sammen' : ''}`} />}>
              {utskriftsrute({
                panelMål: utskriftspanel,
                toppMål: utskriftstopp,
                knappMål: pdfknappMål,
                arbeidslinjeMål,
                arbeidsMål,
                arbeidsvisning,
                onArbeidsvisning: setArbeidsvisning,
                sammen: forhåndSammen,
                onVis: () => leggForhåndSammen(false),
                onLukk: () => leggForhåndSammen(true),
              })}
            </Suspense>
          </>
        )}
        {bredSkjerm ? (
          sidespalteSammen ? (
            <aside
              className="sidespalte sammen"
              ref={sidespalteRef}
              aria-label={erLayoutModus ? 'Layout og utskrift' : 'Løype og poster'}
            >
              <button
                className="sidespalte-fold"
                onClick={() => leggSidespalteSammen(false)}
                aria-label="Vis sidepanelet"
                title={`Vis sidepanelet (${MOD}B)`}
              >
                <ChevronsLeft aria-hidden="true" />
                <span>{erLayoutModus ? 'Layout og utskrift' : 'Løype og poster'}</span>
              </button>
            </aside>
          ) : (
          <>
            <div
              className="loype-skillelinje"
              role="separator"
              aria-orientation="vertical"
              aria-label="Bredden på sidepanelet"
              aria-valuemin={MIN_PANELBREDDE}
              aria-valuemax={MAKS_PANELBREDDE}
              aria-valuenow={panelBredde ?? 384}
              tabIndex={0}
              title="Dra for å endre bredden på sidepanelet (dobbeltklikk for standard)"
              onPointerDown={begynnPaneldrag}
              onKeyDown={skyvPanel}
              onDoubleClick={() => {
                setPanelBredde(null)
                skrivStreng(PANELBREDDE_NØKKEL, null)
              }}
            />
            <aside
              className={`sidespalte${visForhånd ? ' rullende' : ''}`}
              ref={sidespalteRef}
              aria-label={erLayoutModus ? 'Layout og utskrift' : 'Løype og poster'}
            >
            {erLayoutModus && !valgt && flervalg.length > 0 && flervalgpanel}
            {erLayoutModus && !valgt && valgtObjekt && (
              <Objektpanel
                objekt={valgtObjekt}
                løype={løype}
                antallDeler={delerRå.length}
                utkast={visUtkast}
                gjør={gjør}
                ytterkant={ytterkant}
                tilKartMm={tilKartMm}
                kartmålestokk={aktivtPaatrykk.kartmålestokk}
                raderPerKolonne={(k) => arkFor(k).rader}
                synlige={synligeObjekter}
                onLukk={() => setValgtObjektId(null)}
                bildekart={raster !== undefined}
                velgFlere={velgFlere}
                onVelgFlere={() => setVelgFlere((v) => !v)}
                kurvepunkt={kurvevalg?.id === valgtObjekt.id ? kurvevalg.i : null}
                onKurvepunkt={(i) => setKurvevalg(i === null ? null : { id: valgtObjekt.id, i })}
                onFortsett={
                  (valgtObjekt.art === 'korridor' && !erPenselstrøk(valgtObjekt)) || valgtObjekt.art === 'linje' || valgtObjekt.art === 'linjetekst'
                    ? (ende) => startFortsett('objekt', valgtObjekt.id, ende)
                    : undefined
                }
              />
            )}
            {erLayoutModus && valgt && løype && (
              <Postnummerpanel
                post={valgt}
                løype={løype}
                utkast={utkast}
                gjør={gjør}
                onLukk={() => setValgtId(null)}
              />
            )}
            {/* Rekkefølgen følger arbeidet: løype, ark, målestokk og plassering
                først, så det som står på arket, så trykket og PDF-en. */}
            {visForhånd && <div className="sidespalte-utskrift topp" ref={setUtskriftstopp} />}
            <div className="sidespalte-liste">{liste}</div>
            {/* I Løyper står panelet under lista. Over den skjøv det postene ned
                hver gang en post ble valgt, og opp igjen når den ble sluppet. */}
            {!erLayoutModus && !valgt && valgtSymbol && (
              <Symbolpanel
                symbol={valgtSymbol}
                løype={løype}
                antallDeler={delerRå.length}
                utkast={utkast}
                gjør={gjør}
                onLukk={() => setValgtObjektId(null)}
                velgFlere={velgFlere}
                onVelgFlere={() => setVelgFlere((v) => !v)}
                kutt={valgtKutt}
                kuttlengder={kuttlengder}
                normTilKartMm={(mm) => kartMm(mm, aktivtPaatrykk)}
                onFortsett={
                  valgtSymbol.id &&
                  (valgtSymbol.art === 'forbudt-grense' || valgtSymbol.art === 'kryssingsseksjon')
                    ? (ende) => startFortsett('symbol', valgtSymbol.id!, ende)
                    : undefined
                }
              />
            )}
            {!erLayoutModus && valgt && (
              <Postpanel
                post={valgt}
                løype={løype}
                variant={gyldigVariant}
                onVelgVariant={setAktivVariant}
                onLeggIGrein={settInnHer}
                onSettKlype={() => velgVerktøy('klype')}
                antallLøyper={antallLøyper.get(valgt.id) ?? 0}
                kartindeks={mapData.indeks}
                ringradius={normradius}
                flyttes={drag?.id === 'post'}
                hurtigtaster={!opptatt}
                utkast={utkast}
                gjør={gjør}
                onLukk={() => setValgtId(null)}
              />
            )}
            {/* Trykk og PDF under layouten, og «Lag PDF» fast nederst i spalta. */}
            {visForhånd && <div className="sidespalte-utskrift" ref={setUtskriftspanel} />}
            {visForhånd && <div className="sidespalte-pdf" ref={setPdfknappMål} />}
            </aside>
          </>
          )
        ) : (
          <>
            {visning === 'liste' && liste}
            {visning !== 'kart' && <Kartpille onKart={() => setVisning('kart')} />}
            {visning === 'utskrift' && erLayoutModus && (
              <Suspense fallback={<div className="utskrift-innebygd" />}>
                {utskriftsrute({ panelUnder: true, onLukk: () => setVisning('kart') })}
              </Suspense>
            )}
          </>
        )}
      </div>

      {fot}

      <Suspense fallback={null}>
        {skriverUt && (
          <Utskriftsmodus
            tittel={tittel}
            event={event}
            løypeId={event.courses.some((l) => l.id === løypeId) ? løypeId : null}
            variant={gyldigVariant}
            del={gyldigDel}
            paatrykk={aktivtPaatrykk}
            kartinfo={kartinfo}
            løpsdato={løpsdato}
            hentKart={hentKart}
            raster={raster}
            georef={georef}
            arrangementId={arrangementId}
            husket={utskriftsvalg}
            onHusk={onUtskriftsvalg}
            onLagreUtsnitt={lagreUtsnitt}
            fargejustering={fargejustering}
            fargeoppsett={fargeoppsett}
            onFargejustering={onFargejustering}
            klubbfarger={klubbfarger}
            onLukk={() => setSkriverUt(false)}
          />
        )}
        {oppsettÅpen && (
          <KartoppsettDialog
            løypenavn={løype?.name ?? null}
            ramme={arkramme}
            objekter={objekter}
            onBruk={(oppsett, { alle, erstatt }) => {
              if (!arkramme) return
              const nye = tilKartobjekter(oppsett, arkramme, ytterkant)
              gjør(
                brukOppsett(
                  visUtkast,
                  nye.map((o) => ({ ...o, ...arkmerke })),
                  alle ? null : (løype?.id ?? null),
                  erstatt,
                ),
              )
              setValgtObjektId(null)
              setValgtId(null)
            }}
            onLukk={() => setOppsettÅpen(false)}
          />
        )}
        {rapportÅpen && (
          <RapportDialog
            tittel={tittel}
            event={event}
            meldeposter={meldeposter}
            onHoppTil={({ postId, løypeId: målLøype, variant }) => {
              if (målLøype) {
                setLøypeId(målLøype)
                setAktivVariant(variant ?? null)
                setAktivDel(null)
              }
              if (postId) {
                setValgtId(postId)
                setValgtObjektId(null)
                const post = event.controls.find((c) => c.id === postId)
                if (post && kartet) {
                  kartet.easeTo({ center: mmToSynth(post.x, post.y, mapData.crs), duration: 250 })
                }
              }
              setVerktøy('velg')
              setVisning('kart')
              setRapportÅpen(false)
            }}
            onLukk={() => setRapportÅpen(false)}
          />
        )}
      {logobankÅpen && (
        <Suspense fallback={null}>
          <LogobankDialog
            objekter={utkast.event.objekter}
            kartinfo={kartinfo}
            kobling={logokobling}
            onVelg={(logo) => {
              setLogobankÅpen(false)
              setBilde(logo)
              velgVerktøy('bilde')
            }}
            onLukk={() => setLogobankÅpen(false)}
          />
        </Suspense>
      )}
      {kalibrerer && (
        <EkteStorrelseDialog
          skjerm={skjermmål.skjerm}
          mmPerPiksel={skjermmål.mmPerPiksel}
          kilde={skjermmål.kilde}
          navn={skjermmål.navn}
          kartPiksler={
            kartet
              ? {
                  bredde: kartet.getContainer().clientWidth,
                  høyde: kartet.getContainer().clientHeight,
                }
              : undefined
          }
          målestokk={aktivtPaatrykk.utskriftsmålestokk}
          onKalibrer={skjermmål.kalibrer}
          onLukk={() => setKalibrerer(false)}
        />
      )}
      {utseendeÅpen && (
        <Utseendedialog
          utkast={utkast}
          paatrykk={aktivtPaatrykk}
          standardSkala={standardSkala}
          gjør={gjør}
          onPaatrykk={åpnePåtrykk}
          onLukk={() => setUtseendeÅpen(false)}
        />
      )}
      {omnummererÅpen && (
        <OmnummererDialog
          utkast={utkast}
          register={register}
          registerFilter={registerFilter}
          gjør={gjør}
          onLukk={() => setOmnummererÅpen(false)}
        />
      )}
      {beskrivelserÅpen && (
        <BeskrivelsesPdfDialog
          tittel={tittel}
          event={event}
          aktivLøypeId={løype?.id ?? null}
          onLukk={() => setBeskrivelserÅpen(false)}
        />
      )}
      {klasserÅpen && (
        <KlasserDialog
          utkast={utkast}
          plan={plan}
          gjør={gjør}
          onVelgLøype={byttLøype}
          onNivåer={() => setNivåerÅpen(true)}
          lengdemåling={lengdeForNyLøype(grunnPaatrykk.norm, event.mapScale, ocad)}
          onLukk={() => setKlasserÅpen(false)}
        />
      )}
      {nivåerÅpen && (
        <NivaguideDialog
          start={
            løype
              ? nivåFra([
                  plan?.courses.find((p) => p.name.trim().toLowerCase() === løype.name.trim().toLowerCase())?.level,
                  løype.name,
                  ...klasserILøype(løype),
                ])
              : null
          }
          løypenavn={løype?.name ?? null}
          onLukk={() => setNivåerÅpen(false)}
        />
      )}
      {intervallerÅpen && løype && (
        <IntervallDialog
          løype={løype}
          utkast={utkast}
          gjør={gjør}
          onLukk={() => setIntervallerÅpen(false)}
        />
      )}
      {tsjekkiskÅpen && løype && (
        <TsjekkiskDialog
          key={løype.id}
          løype={løype}
          utkast={utkast}
          indeks={mapData.indeks}
          gjør={gjør}
          onVelgLøype={byttLøype}
          onLukk={() => setTsjekkiskÅpen(false)}
        />
      )}
      {løperlisteFor !== null && onLøpere && (
        <LøperlisteDialog
          event={event}
          løypeId={løperlisteFor}
          lister={løperlister}
          onLøpere={onLøpere}
          onLukk={() => setLøperlisteFor(null)}
        />
      )}
      {stafettÅpen && løype && harGafling(løype) && (
        <StafettDialog
          løype={løype}
          utkast={utkast}
          plan={plan}
          gjør={gjør}
          onLukk={() => setStafettÅpen(false)}
        />
      )}
      </Suspense>
      {kontekstmeny && (
        <Portal>
          <div
            className="loype-kontekstmeny"
            role="menu"
            aria-label="Hurtigmeny"
            style={{
              left: Math.min(kontekstmeny.x, Math.max(8, window.innerWidth - 240)),
              top: Math.min(kontekstmeny.y, Math.max(8, window.innerHeight - 280)),
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
          >
            {(() => {
              const lukk = () => setKontekstmeny(null)
              const kjør = (fn: () => void) => () => {
                lukk()
                fn()
              }
              const post = kontekstmeny.postId ? perId.get(kontekstmeny.postId) : null
              const iAktivLøype = post ? medILøypa(løype, post.id) : false
              const endepunkteneILøypa = løype ? endepunkter(event, løype) : null
              const harNummerFlytt = Boolean(post && løype?.nummerplass?.[post.id])
              const harUtklipp = erLayoutModus
                ? Boolean(utklipp.current?.objekter.length)
                : Boolean(utklipp.current?.symboler.length)

              if (post && !erLayoutModus) {
                return (
                  <>
                    <button role="menuitem" onClick={kjør(zoomTilValgtEllerLøype)}>
                      <span>Zoom til posten</span>
                      <kbd>C</kbd>
                    </button>
                    {løype && (
                      <>
                        {iAktivLøype ? (
                          <>
                            <button
                              role="menuitem"
                              onClick={kjør(() => {
                                setValgtId(post.id)
                                velgVerktøy('post')
                              })}
                            >
                              <span>Sett inn post etter denne</span>
                              <kbd>P</kbd>
                            </button>
                            <button
                              role="menuitem"
                              onClick={kjør(() => {
                                const uten = utenPosten(post.id)
                                if (uten) gjør(uten)
                              })}
                            >
                              <span>Ta ut av løypa</span>
                              <kbd>⌫</kbd>
                            </button>
                          </>
                        ) : (
                          <button
                            role="menuitem"
                            onClick={kjør(() => {
                              const plass = innsettingsplass(løype)
                              gjør(settInnILøype(utkast, løype.id, post.id, plass))
                            })}
                          >
                            <span>Legg til i løypa</span>
                          </button>
                        )}
                      </>
                    )}
                    {post.kind === 'normal' && (
                      <button role="menuitem" onClick={kjør(() => velgVerktøy('klipp'))}>
                        <span>Klipp i ringen</span>
                        <kbd>G</kbd>
                      </button>
                    )}
                    {harNummerFlytt && løype && (
                      <button
                        role="menuitem"
                        onClick={kjør(() => gjør(settNummerplass(utkast, løype.id, post.id, null)))}
                      >
                        <span>Tilbakestill postnummer</span>
                      </button>
                    )}
                    <hr />
                    <button
                      role="menuitem"
                      className="fare"
                      onClick={kjør(() => {
                        if (!bekreftSlettPost(antallLøyper.get(post.id) ?? 0)) return
                        gjør(slettPost(utkast, post.id))
                        setValgtId(null)
                      })}
                    >
                      <span>Slett post …</span>
                      {!iAktivLøype && <kbd>⌫</kbd>}
                    </button>
                  </>
                )
              }

              if (post && erLayoutModus) {
                return (
                  <>
                    {post.kind === 'normal' && (
                      <button role="menuitem" onClick={kjør(() => velgVerktøy('klipp'))}>
                        <span>Klipp i ringen</span>
                        <kbd>G</kbd>
                      </button>
                    )}
                    {harNummerFlytt && løype && (
                      <button
                        role="menuitem"
                        onClick={kjør(() => gjør(settNummerplass(utkast, løype.id, post.id, null)))}
                      >
                        <span>Tilbakestill postnummer</span>
                      </button>
                    )}
                    <button role="menuitem" onClick={kjør(zoomTilValgtEllerLøype)}>
                      <span>Zoom til posten</span>
                      <kbd>C</kbd>
                    </button>
                  </>
                )
              }

              if ((erLayoutModus && (kontekstmeny.objektId || flervalg.length > 0)) || (!erLayoutModus && kontekstmeny.symbolId)) {
                const slag: 'objekt' | 'symbol' = erLayoutModus ? 'objekt' : 'symbol'
                const målId = erLayoutModus ? kontekstmeny.objektId : kontekstmeny.symbolId
                const mål =
                  målId && flervalg.length === 0
                    ? erLayoutModus
                      ? (event.objekter ?? []).find((o) => o.id === målId)
                      : (event.symboler ?? []).find((s) => s.id === målId)
                    : undefined
                const form = mål ? punktform(mål) : null
                const pktIdx =
                  mål && form
                    ? nærmestePunkt(mål.punkter, kontekstmeny.kartPunkt, ringradius * 0.9)
                    : null
                const kant =
                  mål && form && pktIdx === null
                    ? nærmesteKant(mål.punkter, kontekstmeny.kartPunkt, form.lukket)
                    : null
                const kanFortsette = Boolean(
                  mål &&
                    form &&
                    !form.lukket &&
                    mål.punkter.length >= 2 &&
                    (mål.art === 'korridor' ||
                      mål.art === 'linje' ||
                      mål.art === 'linjetekst' ||
                      mål.art === 'forbudt-grense' ||
                      mål.art === 'kryssingsseksjon'),
                )
                const nærmestStart =
                  mål && mål.punkter.length >= 2
                    ? Math.hypot(
                        mål.punkter[0]!.x - kontekstmeny.kartPunkt.x,
                        mål.punkter[0]!.y - kontekstmeny.kartPunkt.y,
                      ) <
                      Math.hypot(
                        mål.punkter[mål.punkter.length - 1]!.x - kontekstmeny.kartPunkt.x,
                        mål.punkter[mål.punkter.length - 1]!.y - kontekstmeny.kartPunkt.y,
                      )
                    : false
                const kanDele = Boolean(
                  kanFortsette &&
                    mål &&
                    pktIdx !== null &&
                    pktIdx > 0 &&
                    pktIdx < mål.punkter.length - 1,
                )
                const kanFjernePunkt = Boolean(
                  mål && form && pktIdx !== null && fjernPunkt(mål.punkter, pktIdx, form.lukket),
                )
                const harPunktvalg = kanFortsette || kanDele || kanFjernePunkt || Boolean(kant)
                return (
                  <>
                    {kanFortsette && målId && mål && (
                      pktIdx === 0 ? (
                        <button
                          role="menuitem"
                          onClick={kjør(() => startFortsett(slag, målId, 'start'))}
                        >
                          <span>Fortsett herfra (starten)</span>
                        </button>
                      ) : pktIdx === mål.punkter.length - 1 ? (
                        <button
                          role="menuitem"
                          onClick={kjør(() => startFortsett(slag, målId, 'slutt'))}
                        >
                          <span>Fortsett herfra (slutten)</span>
                        </button>
                      ) : (
                        <>
                          <button
                            role="menuitem"
                            onClick={kjør(() =>
                              startFortsett(slag, målId, nærmestStart ? 'start' : 'slutt'),
                            )}
                          >
                            <span>
                              {nærmestStart ? 'Fortsett fra starten' : 'Fortsett fra slutten'}
                            </span>
                          </button>
                          <button
                            role="menuitem"
                            onClick={kjør(() =>
                              startFortsett(slag, målId, nærmestStart ? 'slutt' : 'start'),
                            )}
                          >
                            <span>
                              {nærmestStart ? 'Fortsett fra slutten' : 'Fortsett fra starten'}
                            </span>
                          </button>
                        </>
                      )
                    )}
                    {kanDele && målId && pktIdx !== null && (
                      <button
                        role="menuitem"
                        onClick={kjør(() => delVedPunkt(slag, målId, pktIdx))}
                      >
                        <span>Del i to her</span>
                      </button>
                    )}
                    {kant && målId && (
                      <button
                        role="menuitem"
                        onClick={kjør(() => settInnPunktPå(slag, målId, kant.etter, kant.punkt))}
                      >
                        <span>Legg til punkt her</span>
                      </button>
                    )}
                    {kanFjernePunkt && målId && form && pktIdx !== null && (
                      <button
                        role="menuitem"
                        onClick={kjør(() => fjernPunktFra(slag, målId, pktIdx, form.lukket))}
                      >
                        <span>Fjern dette punktet</span>
                      </button>
                    )}
                    {harPunktvalg && <hr />}
                    <button role="menuitem" onClick={kjør(dupliserValgt)}>
                      <span>Dupliser</span>
                      <kbd>{MOD}D</kbd>
                    </button>
                    <button role="menuitem" onClick={kjør(kopierValgt)}>
                      <span>Kopier</span>
                      <kbd>{MOD}C</kbd>
                    </button>
                    <button role="menuitem" onClick={kjør(zoomTilValgtEllerLøype)}>
                      <span>Zoom til valgt</span>
                      <kbd>C</kbd>
                    </button>
                    <hr />
                    <button role="menuitem" className="fare" onClick={kjør(slettValgt)}>
                      <span>Slett</span>
                      <kbd>⌫</kbd>
                    </button>
                  </>
                )
              }

              // Tomt kart
              return erLayoutModus ? (
                <>
                  {løype && (
                    <>
                      <button
                        role="menuitem"
                        onClick={kjør(() =>
                          settKartsenter(kontekstmeny.kartPunkt.x, kontekstmeny.kartPunkt.y),
                        )}
                      >
                        <span>Sett midten av arket her</span>
                      </button>
                      <button role="menuitem" onClick={kjør(midtstillArket)}>
                        <span>Midt på løypa</span>
                      </button>
                    </>
                  )}
                  {harUtklipp && (
                    <button role="menuitem" onClick={kjør(() => limInn(kontekstmeny.kartPunkt))}>
                      <span>Lim inn her</span>
                      <kbd>{MOD}V</kbd>
                    </button>
                  )}
                  {(løype || harUtklipp) && <hr />}
                  <button role="menuitem" onClick={kjør(zoomTilValgtEllerLøype)}>
                    <span>{zoomnavn}</span>
                    <kbd>C</kbd>
                  </button>
                  <button role="menuitem" onClick={kjør(tilpassHeleKartet)}>
                    <span>Tilpass hele kartet</span>
                    <kbd>0</kbd>
                  </button>
                </>
              ) : (
                <>
                  <button
                    role="menuitem"
                    onClick={kjør(() => {
                      const ny = leggTilPost(utkast, 'normal', kontekstmeny.kartPunkt, register, registerFilter)
                      const neste = løype
                        ? settInnILøype(ny.utkast, løype.id, ny.id, innsettingsplass(løype))
                        : ny.utkast
                      gjør(neste)
                      setValgtId(ny.id)
                    })}
                  >
                    <span>Sett post her</span>
                    <kbd>P</kbd>
                  </button>
                  {!endepunkteneILøypa?.start && (
                    <button
                      role="menuitem"
                      onClick={kjør(() => {
                        const ny = leggTilPost(utkast, 'start', kontekstmeny.kartPunkt, register, registerFilter)
                        const neste = løype ? settInnILøype(ny.utkast, løype.id, ny.id, 0) : ny.utkast
                        gjør(neste)
                        setValgtId(ny.id)
                      })}
                    >
                      <span>Sett start her</span>
                      <kbd>S</kbd>
                    </button>
                  )}
                  {!endepunkteneILøypa?.mål && (
                    <button
                      role="menuitem"
                      onClick={kjør(() => {
                        const ny = leggTilPost(utkast, 'finish', kontekstmeny.kartPunkt, register, registerFilter)
                        const neste = løype
                          ? settInnILøype(ny.utkast, løype.id, ny.id, løype.controlIds.length)
                          : ny.utkast
                        gjør(neste)
                        setValgtId(ny.id)
                      })}
                    >
                      <span>Sett mål her</span>
                      <kbd>M</kbd>
                    </button>
                  )}
                  <button
                    role="menuitem"
                    onClick={kjør(() => {
                      velgVerktøy('linjal')
                      setTegner([kontekstmeny.kartPunkt])
                    })}
                  >
                    <span>Mål avstand herfra</span>
                    <kbd>D</kbd>
                  </button>
                  {harUtklipp && (
                    <button role="menuitem" onClick={kjør(() => limInn(kontekstmeny.kartPunkt))}>
                      <span>Lim inn her</span>
                      <kbd>{MOD}V</kbd>
                    </button>
                  )}
                  <hr />
                  <button role="menuitem" onClick={kjør(zoomTilValgtEllerLøype)}>
                    <span>{zoomnavn}</span>
                    <kbd>C</kbd>
                  </button>
                  <button role="menuitem" onClick={kjør(tilpassHeleKartet)}>
                    <span>Tilpass hele kartet</span>
                    <kbd>0</kbd>
                  </button>
                </>
              )
            })()}
          </div>
        </Portal>
      )}
      {hjelp && (
        <Hurtigtaster
          grupper={erLayoutModus ? LAYOUT_HURTIGTASTER : LØYPE_HURTIGTASTER}
          onLukk={() => setHjelp(false)}
        />
      )}
      {lagrer && (
        <Lagredialog
          basis={basis}
          event={event}
          ocad={ocad}
          nesteVersjon={nesteVersjon}
          onLagre={onLagre}
          onLukk={() => setLagrer(false)}
        />
      )}
    </div>
  )
})

