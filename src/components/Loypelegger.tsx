import {
  KUTTFARGE,
  kuttfarge,
  kuttinfo,
  kuttmakro,
  kuttoversikt,
  postVed as postIKutt,
  utenDoble,
  type Kuttinfo,
  type Kuttoversikt,
} from '../lib/kutting'
import { tilKartobjekter, type Arkramme } from '../lib/kartoppsett'
import { formarkIKartet, sirkelradius, type Kartform } from '../lib/trykk/dreining'
import { kanLagresIOcad } from '../lib/ocadKonvertering'
import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { lazyNamed } from './lazyNamed'
import { useShiftKeyRef } from './editorHooks'
import { OriginalfilVarsel } from './OriginalfilVarsel'
import { rettMotNaboer } from '../lib/rettLinje'
import { lesStreng, skrivStreng } from '../lib/lagring'

const Utskriftsmodus = lazyNamed(() => import('./Utskriftsmodus'), 'Utskriftsmodus')
import type { Arbeidsvisning } from './Utskriftsmodus'
import { Kartpaatrykkvalg, type KartpaatrykkKilde } from './Kartpaatrykkvalg'
const KartoppsettDialog = lazyNamed(() => import('./KartoppsettDialog'), 'KartoppsettDialog')
const RapportDialog = lazyNamed(() => import('./RapportDialog'), 'RapportDialog')
const EkteStorrelseDialog = lazyNamed(() => import('./EkteStorrelseDialog'), 'EkteStorrelseDialog')
const BeskrivelsesPdfDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'BeskrivelsesPdfDialog')
const OmnummererDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'OmnummererDialog')
const StafettDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'StafettDialog')
const KlasserDialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'KlasserDialog')
const NivaguideDialog = lazyNamed(() => import('./Nivaguide'), 'NivaguideDialog')
const Utseendedialog = lazyNamed(() => import('./LoypeleggerDialoger'), 'Utseendedialog')
const LogobankDialog = lazyNamed(() => import('./LogobankDialog'), 'LogobankDialog')
import { bilderIArrangementet, leggILogobanken, type Logo } from '../lib/logobank'
import { finnMerke } from '../lib/godkjenningsmerke'
import { MapView, kroppBounds, type DragHandle, type Kropp } from './MapView'
import { DescriptionGrid } from './ControlSheet'
import { Portal } from './Ark'
import { Foldbolk } from './Foldbolk'
import { Hurtigtaster } from './Hurtigtaster'
import type { Tastegruppe } from './Hurtigtaster'
import {
  ArrowDown,
  ArrowUp,
  ChevronsLeft,
  Circle,
  CircleDashed,
  Copy,
  Ellipsis,
  Eraser,
  Shapes,
  Eye,
  Fence,
  Focus,
  GripVertical,
  ImageIcon,
  Keyboard,
  LayoutTemplate,
  Map as MapIcon,
  Maximize2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Paintbrush,
  Pencil,
  Plus,
  RectangleHorizontal,
  Redo2,
  RotateCw,
  Ruler,
  Scissors,
  Sparkles,
  Spline,
  ArrowRight,
  GitFork,
  Split,
  Route,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react'
import {
  IkonDrikke,
  IkonForbudtOmråde,
  IkonForbudtRute,
  IkonFørstehjelp,
  IkonInformasjon,
  IkonKartbytte,
  IkonKartutdeling,
  IkonKnekk,
  IkonKryssing,
  IkonKorridor,
  IkonKryssingsseksjon,
  IkonMål,
  IkonMålAreal,
  IkonMerketLøype,
  IkonParkering,
  IkonPost,
  IkonPostbeskrivelse,
  IkonStart,
  IkonStengtOmråde,
  IkonToalett,
} from './ikoner'
import { KIND_LABEL } from '../lib/control'
import { beskrivPost } from '../lib/merking'
import { foreslaBeskrivelse, type Kartindeks } from '../lib/kartgjenkjenning'
import {
  baneutsnitt,
  foreslåRingklipp,
  foreslåStrekklipp,
  forslagVed,
  sideforskjøvet,
  strekkforslagVed,
} from '../lib/klippforslag'
import { ringklippSomTegnes } from '../lib/ringklipp'
import { legNøkkel, legOppslag, projiser } from '../lib/legs'
import { kryssluftKartMm, radiusKartMm, ringVisningsskala, strekkuttKartMm } from '../lib/postsymbol'
import { buerForNyeGjennomganger } from '../lib/buerundt'
import { oversiktsstrekk } from '../lib/gaflingsoversikt'
import { VANLIGE_MALESTOKKER, forLøype, kartMm, målestokkTekst, normmål } from '../lib/kartnorm'
import { langsLinja } from '../lib/kartsymboler'
import { BeskrivelsesarkPanel } from './BeskrivelsesarkPanel'
import { nummerLuft, nummerSkrift, plasserNumre } from '../lib/postnummer'
import { beskrivelsesark } from '../lib/beskrivelsesark'
import {
  NUMMERERINGSSTIL_VALG,
  effektivNummereringsstil,
  erPoengløype,
  førsteNummer,
  poengForPost,
  poengsum,
  postEtikettPåKart,
  stilBrukerSekvens,
} from '../lib/etikett'
import {
  alleVarianter,
  alleVarianterVisning,
  greinBokstaver,
  harGafling,
  innsettingssted,
  type Innsettingspunkt,
  kanLageDiamant,
  løypestruktur,
  punktEtterPost,
  punktFinnes,
  sammePunkt,
  sisteLeddIGrein,
  standardpunkt,
  type Strukturledd,
  variantantall,
  variantLøype,
} from '../lib/gafling'
import {
  delvisning,
  harKartvending,
  løypedeler,
  løypeStrekkGeometri,
  midtpunktPåStrekk,
} from '../lib/loypedeler'
import { useBredSkjerm, useMediaQuery } from '../lib/skjerm'
import { useSkjermmål, zoomForEnTilEn } from '../lib/ektestorrelse'
import {
  arealMm,
  avstandSynth,
  formaterAreal,
  formaterMeter,
  harMålestokk,
  omkretsMm,
} from '../lib/maling'
import type { OcadMapResult } from '../lib/ocadMap'
import { bakgrunnFra, type Mørkekart } from '../lib/kartmorke'
import type { Kartinfo } from '../lib/kartinfo'
import type { Kartnorm, Paatrykk, PaatrykkModus, Symbolstørrelser } from '../lib/kartnorm'
import {
  arkMedMidt,
  gjeldendeArk,
  gjeldendeArkplass,
  gjeldendeArkramme,
  midtPåLøypa,
  type Utskriftsvalg,
} from '../lib/trykk/utskriftsvalg'
import type { Profilpaatrykk, Utskriftsprofiler } from '../lib/trykk/utskriftsprofil'
import {
  KARTFORMER,
  enhetsring,
  formIRuta,
  hullMedMål,
  hullMedStørrelse,
  kartformstørrelse,
  mykRing,
  størrelsesknotter,
  størsteRing,
  type Kartformvalg,
  type Størrelsesgrep,
} from '../lib/kartform'
import { omrissFraSvg, omrissIKartet, plasserOmriss } from '../lib/trykk/formmaske'
import type { Utskriftsutgaver } from '../lib/trykk/utgaver'
import type { Klasseplan } from '../lib/utkast'
import { klasserILøype, planMotLøypene } from '../lib/planavvik'
import { nivåFra } from '../lib/loypeniva'
import {
  filtrerteLedige,
  harRegistervalg,
  medStandardfilter,
  registerValg,
  type Postregister,
  type Registerfilter,
} from '../lib/postregister'
import {
  bruk,
  byttUtPost,
  endreLøype,
  settKlasser,
  endreObjekt,
  endreSymbol,
  erOmråde,
  bueRundtPost,
  fjernBueRundtPost,
  rettUtStrekk,
  fjernKnekk,
  flyttKnekk,
  leggTilKnekk,
  leggTilObjekt,
  brukOppsett,
  leggTilSymbol,
  nærmesteStrekk,
  objekterFor,
  objektVed,
  slettObjekt,
  flyttObjekter,
  flyttObjektILaget,
  slettObjekter,
  dupliserObjekter,
  limInnObjekter,
  låsRetning,
  låsKvadrat,
  slettSymbol,
  strekkbane,
  symbolerFor,
  symbolVed,
  type Områdeart,
  vekslRingklipp,
  vekslStrekklipp,
  flyttRingklippEnde,
  flyttStrekklippEnde,
  punktLangs,
  leggTilRingklipp,
  leggTilStrekklipp,
  erEndret,
  fjernFraLøype,
  fjernFraVariant,
  fjernGafling,
  flyttILøype,
  flyttTilPlass,
  flyttPost,
  innsettingsplass,
  lagDiamant,
  lagGafling,
  leggTilGrein,
  leggTilPost,
  merknader,
  nyLøype,
  oppsummer,
  postVed,
  settBeskrivelse,
  settInnILøype,
  gjentaplasser,
  taMedIgjen,
  settInnVedInnsettingspunkt,
  settMaksVarianter,
  lagGaflingFraLedd,
  taUtLedd,
  settKode,
  settMerking,
  settMålmerking,
  settRetning,
  retningILøypa,
  settUtskrift,
  flyttArket,
  settLøypeMålestokk,
  settDelValg,
  settKartbyttePåPost,
  settKartutdelingPlass,
  settKartutdelingPåStrekk,
  settNummerplass,
  settPostPoeng,
  settPoengEtterKode,
  slettLøype,
  dupliserLøype,
  flyttLøype,
  ledigLøypenavn,
  medArrangementsnavn,
  velgDel,
  velgLøype,
  slettPost,
  slettUbruktePoster,
  ubruktePoster,
  type Løypeutkast,
} from '../lib/loypelegging'
import { layoutPåArket } from '../lib/layoutPaArket'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { mmToSynth, synthToMm } from '../lib/geo'
import type { Fargejustering, Fargeoppsett } from '../lib/fargejustering'
import type { Klubbfargekobling } from '../lib/klubbfarger'
import type { Logokobling } from './LogobankDialog'
import {
  LAYOUTFARGER,
  TEKSTMAKROER,
  beskrivelsesKolonnerFraBredde,
  boks,
  delBredder,
  delPunkter,
  ellipsePunkter,
  erstattTekstmakroer,
  fargeHex,
  bildehjørne,
  fjernPunkt,
  flyttHvittFelt,
  forlengBredder,
  forlengPunkter,
  hexTilFarge,
  hvittUtenfor,
  layoutboks,
  løypeplassering,
  løyperForNyttObjekt,
  ALLE_POSTER,
  mellompunkter,
  målLinje,
  naboer,
  nærmesteKant,
  nærmestePunkt,
  nøkkelhull,
  objektfarge,
  objekterIRamme,
  tegnelag,
  tegnerekkefølge,
  objekterIVisningen,
  snappBoks,
  type Hjelpelinje,
  rektangel,
  settInnPunkt,
  type Boks,
} from '../lib/layoutverktoy'
import {
  breddeFraHåndtak,
  bredderMedNyttPunkt,
  bredderUtenPunkt,
  kantpunkter,
  kartMmTilMeter,
  korridorbredde,
  meterTilKartMm,
  MINSTE_KORRIDORBREDDE,
  STANDARD_KORRIDORBREDDE_M,
} from '../lib/korridor'
import { erPenselstrøk, penselpunkter, STANDARD_PENSEL_M, viskUt } from '../lib/pensel'
import { harKorridor } from '../lib/treningskart'
import type {
  Beskrivelsesmodus,
  Control,
  ControlKind,
  EventData,
  Georef,
  Kartobjekt,
  KartobjektArt,
  Kartsymbol,
  Leg,
  Merking,
  Punkt,
  Rasterplassering,
  Ringklipp,
  Strekklipp,
  Utskrift,
} from '../lib/types'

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
  /**
   * Om treningskart er slått på for arrangementet (`lib/treningskart.ts`).
   * Uten `onTreningskart` står korridor og valgene i utskriften alltid framme.
   */
  treningskart?: boolean
  onTreningskart?: (på: boolean) => void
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
  /**
   * Den felles toppbaren i appen, over løypeleggerens egen verktøyrad. Veien
   * ut av arrangementet og til de andre områdene står der, så løypeleggeren
   * er et område som de andre og ikke en skjerm for seg.
   */
  hode?: ReactNode
  /** Områdene som bunnlinje på en telefon. */
  fot?: ReactNode
  /**
   * Knappen først i verktøyraden, som åpner det som hører til området:
   * løypeversjonene og rapportene for versjonen som er i bruk.
   */
  meny?: ReactNode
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
   * eller menyen bak tittelen — eller løypeleggeren står skjult bak et annet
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
}

/**
 * Det som kan legges på kartet: layoutobjektene, og forbudte, farlige og
 * stengte områder, grenser, kryssingsseksjoner og punktsymboler — de er påtrykk.
 */
type PunktsymbolVerktøy =
  | 'frivillig-kryssing'
  | 'drikke'
  | 'førstehjelp'
  | 'parkering'
  | 'informasjon'
  | 'toalett'
type Layoutverktøy =
  | KartobjektArt
  | 'pensel'
  | 'kartform'
  | 'område'
  | 'stengt-område'
  | 'grense'
  | 'forbudt-rute'
  | 'kryssingsseksjon'
  | 'kutt'
  | PunktsymbolVerktøy
type Verktøy =
  | 'velg'
  | 'post'
  | 'start'
  | 'mål'
  | 'kartutdeling'
  | 'kartbytte'
  | 'kryssing'
  | 'knekk'
  | 'bue'
  | 'merk'
  | 'klipp'
  | 'linjal'
  | 'areal'
  | Layoutverktøy

const PUNKTSYMBOL_ART: Record<PunktsymbolVerktøy, Kartsymbol['art']> = {
  'frivillig-kryssing': 'kryssingspunkt',
  drikke: 'drikke',
  førstehjelp: 'førstehjelp',
  parkering: 'parkering',
  informasjon: 'informasjon',
  toalett: 'toalett',
}
const erPunktsymbolVerktøy = (v: Verktøy): v is PunktsymbolVerktøy => v in PUNKTSYMBOL_ART

/** Valgene i verktøyet for merket løype. */
const MERKEVALG: [Merking, string][] = [
  ['hele', 'Hele strekket'],
  ['første-del', 'Ut fra posten'],
  ['siste-del', 'Inn mot posten'],
  ['ingen', 'Fjern'],
]

/** Mac viser ⌘ der andre maskiner har Ctrl. */
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
const MOD = MAC ? '⌘' : 'Ctrl+'

interface Verktøyinfo {
  id: Verktøy
  ikon: LucideIcon
  navn: string
  /** Hurtigtasten, slik den vises. */
  tast: string
}

const VERKTØY: Verktøyinfo[] = [
  { id: 'velg', ikon: MousePointer2, navn: 'Velg og flytt', tast: 'V' },
  { id: 'post', ikon: IkonPost, navn: 'Sett post', tast: 'P' },
  { id: 'start', ikon: IkonStart, navn: 'Sett start', tast: 'S' },
  { id: 'mål', ikon: IkonMål, navn: 'Sett mål', tast: 'M' },
  { id: 'kartutdeling', ikon: IkonKartutdeling, navn: 'Sett kartutdeling', tast: 'H' },
  { id: 'kartbytte', ikon: IkonKartbytte, navn: 'Sett kartbyttepunkt', tast: 'Y' },
  { id: 'kryssing', ikon: IkonKryssing, navn: 'Obligatorisk kryssingspunkt', tast: 'X' },
  { id: 'knekk', ikon: IkonKnekk, navn: 'Knekk et strekk', tast: 'K' },
  { id: 'bue', ikon: CircleDashed, navn: 'Bue rundt post', tast: 'A' },
  { id: 'merk', ikon: IkonMerketLøype, navn: 'Merket løype', tast: 'N' },
  { id: 'klipp', ikon: Scissors, navn: 'Klipp i ring eller strekk', tast: `${MOD}G` },
  { id: 'linjal', ikon: Ruler, navn: 'Mål avstand og retning', tast: 'D' },
  { id: 'areal', ikon: IkonMålAreal, navn: 'Mål overflate (areal)', tast: 'Q' },
]

const LAYOUT: (Verktøyinfo & { id: Layoutverktøy; hjelp: string })[] = [
  { id: 'whiteout', ikon: Eraser, navn: 'Hvitt felt', tast: 'W', hjelp: '' },
  { id: 'kartform', ikon: Shapes, navn: 'Kartform (kartet synes bare inni en form)', tast: 'F', hjelp: '' },
  { id: 'område', ikon: IkonForbudtOmråde, navn: 'Forbudt / farlig område', tast: 'F', hjelp: '' },
  { id: 'stengt-område', ikon: IkonStengtOmråde, navn: 'Midlertidig stengt område', tast: '', hjelp: 'Trykk rundt det stengte området (fortau, kafé, telt) — trykk på første punkt, dobbeltklikk eller Enter for å lukke' },
  { id: 'grense', ikon: Fence, navn: 'Grense som ikke skal krysses', tast: 'U', hjelp: 'Trykk punktene langs grensa — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'forbudt-rute', ikon: IkonForbudtRute, navn: 'Forbudt rute', tast: 'O', hjelp: '' },
  { id: 'kutt', ikon: Split, navn: 'Kutting (kortere løype på samme kart)', tast: 'J', hjelp: 'Trykk i posten kuttingen går fra, eventuelle knekk, og posten den går til — Enter eller dobbeltklikk når den er ferdig. Linja blir blå' },
  { id: 'kryssingsseksjon', ikon: IkonKryssingsseksjon, navn: 'Kryssingsseksjon', tast: '', hjelp: 'Trykk punktene langs kryssingsseksjonen — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'frivillig-kryssing', ikon: IkonKryssing, navn: 'Frivillig kryssingspunkt', tast: '', hjelp: 'Trykk der det frivillige kryssingspunktet skal stå' },
  { id: 'drikke', ikon: IkonDrikke, navn: 'Drikkepost', tast: '', hjelp: 'Trykk der drikkeposten skal stå' },
  { id: 'førstehjelp', ikon: IkonFørstehjelp, navn: 'Førstehjelp', tast: '', hjelp: 'Trykk der førstehjelpsposten skal stå' },
  { id: 'parkering', ikon: IkonParkering, navn: 'Parkering (P)', tast: '', hjelp: 'Trykk der parkeringssymbolet skal stå' },
  { id: 'informasjon', ikon: IkonInformasjon, navn: 'Informasjon (i)', tast: '', hjelp: 'Trykk der informasjonssymbolet skal stå' },
  { id: 'toalett', ikon: IkonToalett, navn: 'Toalett (WC)', tast: '', hjelp: 'Trykk der toalettsymbolet skal stå' },
  { id: 'korridor', ikon: IkonKorridor, navn: 'Korridor', tast: 'K', hjelp: 'Trykk punktene langs midten av korridoren — Enter eller dobbeltklikk når den er ferdig. Alt utenfor blir hvitt på arket' },
  { id: 'pensel', ikon: Paintbrush, navn: 'Skrapepensel (forenklingskart)', tast: 'S', hjelp: 'Dra over kartet der det skal synes — det hvite skrapes bort. Hold Alt (⌥), eller velg «Visk ut», for å legge det hvite tilbake' },
  { id: 'linje', ikon: Spline, navn: 'Linje', tast: 'L', hjelp: 'Trykk punktene i linja — Enter eller dobbeltklikk når den er ferdig' },
  { id: 'ramme', ikon: RectangleHorizontal, navn: 'Ramme', tast: 'R', hjelp: 'Trykk i to motstående hjørner' },
  { id: 'ellipse', ikon: Circle, navn: 'Ellipse', tast: 'E', hjelp: 'Trykk i to motstående hjørner' },
  { id: 'tekst', ikon: Type, navn: 'Tekst', tast: 'T', hjelp: 'Trykk der teksten skal stå' },
  { id: 'bilde', ikon: ImageIcon, navn: 'Bilde', tast: 'I', hjelp: 'Velg en logo fra logobanken eller last opp, og trykk der den skal stå. SVG blir skarp på trykk' },
  { id: 'beskrivelse', ikon: IkonPostbeskrivelse, navn: 'Postbeskrivelse', tast: 'B', hjelp: 'Trykk der øvre venstre hjørne skal stå' },
]
/** Verktøyene som hører til treningskart, og bare står framme når de er slått på. */
const TRENINGSVERKTØY = new Set<Verktøy>(['korridor', 'pensel'])
const erLayout = (v: Verktøy): v is Layoutverktøy => LAYOUT.some((l) => l.id === v)

/**
 * Verktøylinja: de vanligste verktøyene står rett fram (Velg, Start, Post, Mål),
 * mens spesialpunkter, strekk, forbudt/grenser, terrengsymboler og måling er
 * samlet i tydelige grupper med skillelinjer imellom.
 */
interface Verktøygruppe {
  id: string
  /** Kort overskrift øverst i menyen når gruppa åpnes. */
  tittel: string
  navn: string
  ikon: LucideIcon
  verktøy: Verktøy[]
}
type VerktøylinjePost = Verktøy | Verktøygruppe | 'skille'
const LØYPE_VERKTØYLINJE_BRED: VerktøylinjePost[] = [
  'velg',
  'skille',
  'start',
  'post',
  'mål',
  {
    id: 'spesialpost',
    tittel: 'Spesialpunkter i løypa',
    navn: 'Spesialpunkter: kartutdeling, kartbytte og obligatorisk kryssingspunkt',
    ikon: IkonKartutdeling,
    verktøy: ['kartutdeling', 'kartbytte', 'kryssing'],
  },
  'skille',
  {
    id: 'strekk',
    tittel: 'Strekk og klipp',
    navn: 'Strekk: knekk, bue rundt post, merket løype, klipp og kutting',
    ikon: IkonKnekk,
    verktøy: ['knekk', 'bue', 'merk', 'klipp', 'kutt'],
  },
  'skille',
  {
    id: 'forbudt',
    tittel: 'Forbudt og grenser',
    navn: 'Forbudt område, midlertidig stengt område, grense, forbudt rute og kryssingsseksjon',
    ikon: IkonForbudtOmråde,
    verktøy: ['område', 'stengt-område', 'grense', 'forbudt-rute', 'kryssingsseksjon'],
  },
  {
    id: 'terrengsymbol',
    tittel: 'Terreng- og arenasymboler',
    navn: 'Drikkepost, førstehjelp, frivillig kryssingspunkt, parkering, info og toalett',
    ikon: IkonDrikke,
    verktøy: ['drikke', 'førstehjelp', 'frivillig-kryssing', 'parkering', 'informasjon', 'toalett'],
  },
  'skille',
  {
    id: 'måleverktøy',
    tittel: 'Mål i kartet',
    navn: 'Mål avstand eller overflate (areal)',
    ikon: Ruler,
    verktøy: ['linjal', 'areal'],
  },
]
const LØYPE_VERKTØYLINJE_SMAL: VerktøylinjePost[] = [
  'velg',
  'post',
  {
    id: 'løype',
    tittel: 'Start, mål og spesialpunkter',
    navn: 'Start, mål, kartutdeling, kartbytte og obligatorisk kryssingspunkt',
    ikon: IkonStart,
    verktøy: ['start', 'mål', 'kartutdeling', 'kartbytte', 'kryssing'],
  },
  {
    id: 'strekk',
    tittel: 'Strekk og klipp',
    navn: 'Strekk: knekk, bue rundt post, merket løype, klipp og kutting',
    ikon: IkonKnekk,
    verktøy: ['knekk', 'bue', 'merk', 'klipp', 'kutt'],
  },
  {
    id: 'forbudt',
    tittel: 'Forbudt og grenser',
    navn: 'Forbudt område, midlertidig stengt område, grense, forbudt rute og kryssingsseksjon',
    ikon: IkonForbudtOmråde,
    verktøy: ['område', 'stengt-område', 'grense', 'forbudt-rute', 'kryssingsseksjon'],
  },
  {
    id: 'terrengsymbol',
    tittel: 'Terreng- og arenasymboler',
    navn: 'Drikkepost, førstehjelp, frivillig kryssingspunkt, parkering, info og toalett',
    ikon: IkonDrikke,
    verktøy: ['drikke', 'førstehjelp', 'frivillig-kryssing', 'parkering', 'informasjon', 'toalett'],
  },
  {
    id: 'måleverktøy',
    tittel: 'Mål i kartet',
    navn: 'Mål avstand eller overflate (areal)',
    ikon: Ruler,
    verktøy: ['linjal', 'areal'],
  },
]
const LAYOUT_VERKTØYLINJE_BRED: VerktøylinjePost[] = [
  'velg',
  'klipp',
  'whiteout',
  'kartform',
  'korridor',
  'pensel',
  'ramme',
  'linje',
  'ellipse',
  'tekst',
  'bilde',
  'beskrivelse',
]
const LAYOUT_VERKTØYLINJE_SMAL: VerktøylinjePost[] = [
  'velg',
  'klipp',
  'whiteout',
  'kartform',
  'korridor',
  'pensel',
  {
    id: 'figur',
    tittel: 'Figurer',
    navn: 'Ramme, linje og ellipse',
    ikon: RectangleHorizontal,
    verktøy: ['ramme', 'linje', 'ellipse'],
  },
  'tekst',
  'bilde',
  'beskrivelse',
]
const LØYPE_VERKTØY_ID = new Set<Verktøy>([
  'velg', 'post', 'start', 'mål', 'kartutdeling', 'kartbytte', 'kryssing',
  'knekk', 'bue', 'merk', 'klipp', 'kutt',
  'område', 'stengt-område', 'grense', 'forbudt-rute', 'kryssingsseksjon',
  'frivillig-kryssing', 'drikke', 'førstehjelp', 'parkering', 'informasjon', 'toalett',
  'linjal', 'areal',
])
const LAYOUT_VERKTØY_ID = new Set<Verktøy>([
  'velg', 'klipp', 'whiteout', 'kartform', 'korridor', 'pensel', 'ramme', 'linje', 'ellipse', 'tekst', 'bilde', 'beskrivelse',
])
const verktøyinfo = (id: Verktøy): Verktøyinfo => [...VERKTØY, ...LAYOUT].find((v) => v.id === id)!

/** Det en ny linje, ramme eller ellipse får: farge, strekbredde, type og ev. hjørneradius. */
interface Strekstil {
  farge: string
  bredde: number
  slag: 'single' | 'dashed' | 'double'
  mellomrom?: number
  hjørne?: number
}

/** Hvordan et nytt hvitt felt tegnes, og om det dekker innsida eller utsida. */
interface Hvittvalg {
  form: 'rektangel' | 'mangekant'
  utenfor: boolean
}

/** Det verktøyet «Kartform» setter ut: en ferdig form, en fra en SVG-fil, eller en som tegnes. */
interface Kartformstate {
  form: Kartformvalg
  /** Ringen fra SVG-fila, i enhetsruta. */
  svg?: Punkt[]
  /** Egen form: runde kanter gjennom punktene, framfor rette stykker. */
  myk: boolean
}

function strekFra(stil: Strekstil): NonNullable<Kartobjekt['linje']> {
  if (stil.slag === 'dashed') {
    return {
      slag: 'dashed',
      bredde: stil.bredde,
      strek: 2,
      mellomrom: stil.mellomrom ?? 0.5,
      ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
    }
  }
  if (stil.slag === 'double') {
    return {
      slag: 'double',
      bredde: stil.bredde,
      mellomrom: stil.mellomrom ?? 0.5,
      ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
    }
  }
  return {
    slag: 'single',
    bredde: stil.bredde,
    ...(stil.hjørne ? { hjørne: stil.hjørne } : {}),
  }
}

/** Om et tastetrykk er ment for et skrivefelt, og ikke for kartet. */
function iSkrivefelt(mål: EventTarget | null): boolean {
  if (!(mål instanceof HTMLElement)) return false
  return (
    mål.isContentEditable ||
    mål.tagName === 'INPUT' ||
    mål.tagName === 'TEXTAREA' ||
    mål.tagName === 'SELECT'
  )
}

/** Spør før en post som står i løyper, slettes. */
function bekreftSlettPost(antallLøyper: number): boolean {
  return (
    antallLøyper === 0 ||
    window.confirm(
      `Posten står i ${antallLøyper === 1 ? 'én løype' : `${antallLøyper} løyper`}. Slette den fra alle?`,
    )
  )
}

const OMRÅDENAVN: Record<Områdeart, string> = {
  'forbudt-område': 'Forbudt område',
  'farlig-område': 'Farlig område',
  'stengt-område': 'Midlertidig stengt område',
}

/** Påtrykket som ikke tegnes her, men kan velges, flyttes og slettes. */
const SYMBOLNAVN: Record<Kartsymbol['art'], string> = {
  ...OMRÅDENAVN,
  kryssingspunkt: 'Frivillig kryssingspunkt',
  kryssingsseksjon: 'Kryssingsseksjon',
  'forbudt-rute': 'Forbudt rute',
  'forbudt-grense': 'Forbudt grense',
  førstehjelp: 'Førstehjelp',
  drikke: 'Drikkepost',
  parkering: 'Parkering (P)',
  informasjon: 'Informasjon (i)',
  toalett: 'Toalett (WC)',
  kartutdeling: 'Kartutdeling',
  kutt: 'Kutting',
}

/**
 * Hvor nær hjørnet der begge stykkene inn til et dratt punkt blir rette, punktet
 * må være for å legges der når Shift holdes nede, i millimeter i kartet.
 */
const HJØRNERADIUS_MM = 1.5

const OBJEKTNAVN: Record<KartobjektArt, string> = {
  whiteout: 'Hvitt felt',
  tekst: 'Tekst',
  bilde: 'Bilde',
  linje: 'Linje',
  ramme: 'Ramme',
  ellipse: 'Ellipse',
  beskrivelse: 'Postbeskrivelse',
  korridor: 'Korridor',
}
/** Navnet på objektet i panelet og listene: et penselstrøk er en korridor, men heter ikke det. */
const objektnavn = (o: Kartobjekt) => (erPenselstrøk(o) ? 'Skrapt fram' : OBJEKTNAVN[o.art])

/**
 * Utkastet slik det blir om håndtaket slippes der det er nå.
 *
 * Ett sted for både forhåndsvisningen under draget og selve endringen når det
 * slippes, så kartet aldri viser noe annet enn det som blir lagret.
 */
function medDrag(
  utkast: Løypeutkast,
  håndtak: string,
  p: Punkt,
  valgtId: string | null,
  valgtObjektId: string | null,
  /**
   * Shift holdt nede: punkter i linjer, flater og strekk legges så stykket
   * inn til dem blir vannrett, loddrett eller 45°, det som flyttes, flyttes
   * bare i 45°-steg, og et bilde strekkes fritt, uten fast
   * størrelsesforhold.
   */
  shift = false,
  /** Bredden på postbeskrivelsesarket i ruter, så størrelsesdraget stemmer også i tekstmodus. */
  beskrivelsesKolonner?: (kolonner: number) => number,
  /** Objektene som er valgt sammen, når flere er valgt. */
  flervalg: readonly string[] = [],
  /** Banen et strekk tegnes med, når den ikke er den lagrede, se `vistBane`. */
  strekketsBane: (event: EventData, fraId: string, tilId: string) => Punkt[] = strekkbane,
): Løypeutkast {
  const [slag, a, b, c, d] = håndtak.split('|')
  /** Et punkt rettet inn mot naboene sine når Shift holdes nede. */
  const rett = (naboer: Punkt[], start: Punkt): Punkt =>
    shift
      ? rettMotNaboer(
          naboer.filter((q) => q.x !== start.x || q.y !== start.y),
          p,
          start,
          HJØRNERADIUS_MM,
        )
      : p
  if (slag === 'fl') {
    const m = gruppemidt(utkast.event, flervalg)
    if (!m) return utkast
    const q = rett([], m)
    return flyttObjekter(utkast, flervalg, q.x - m.x, q.y - m.y)
  }
  if (slag === 'rk') {
    const post = utkast.event.controls.find((k) => k.id === a)
    if (!post) return utkast
    const vinkel = (Math.atan2(p.y - post.y, p.x - post.x) * 180) / Math.PI
    return flyttRingklippEnde(utkast, a!, Number(b), c as 'fra' | 'til', vinkel, d || null)
  }
  if (slag === 'sk') {
    const bane = strekketsBane(utkast.event, a!, b!)
    if (bane.length < 2) return utkast
    return flyttStrekklippEnde(utkast, a!, b!, Number(c), d as 'fra' | 'til', projiser(bane, p).langs)
  }
  if (slag === 'post') return valgtId ? flyttPost(utkast, valgtId, p) : utkast
  if (slag === 'k') {
    const bane = strekkbane(utkast.event, a!, b!)
    const nr = Number(c)
    const her = bane[nr + 1]
    const q = her ? rett([bane[nr], bane[nr + 2]].filter((x) => x !== undefined), her) : p
    return flyttKnekk(utkast, a!, b!, nr, q)
  }
  if (slag === 'ku') {
    const bane = strekkbane(utkast.event, a!, b!)
    if (bane.length < 2) return utkast
    return settKartutdelingPåStrekk(utkast, a!, b!, projiser(bane, p).punkt)
  }
  if (slag === 'nr') {
    // Nummeret lagres som avstanden fra posten, så det følger med når posten flyttes.
    const post = utkast.event.controls.find((k) => k.id === b)
    return post ? settNummerplass(utkast, a!, post.id, { x: p.x - post.x, y: p.y - post.y }) : utkast
  }
  if (slag !== 'o' || !valgtObjektId) return utkast
  if ((utkast.event.symboler ?? []).some((s) => s.id === valgtObjektId)) {
    return endreSymbol(utkast, valgtObjektId, (s) => {
      if (a === 'flytt') {
        const m = midtpunkt(s.punkter)
        const q = rett([], m)
        const dx = q.x - m.x
        const dy = q.y - m.y
        const flytt = (ring: Punkt[]) => ring.map((q) => ({ x: q.x + dx, y: q.y + dy }))
        return { ...s, punkter: flytt(s.punkter), ...(s.hull ? { hull: s.hull.map(flytt) } : {}) }
      }
      const lukket = punktform(s)?.lukket ?? false
      if (a === 'ny') {
        const etter = Number(b)
        const før = s.punkter[etter]
        const neste = s.punkter[(etter + 1) % s.punkter.length]
        const q = før && neste ? rett([før, neste], p) : p
        return { ...s, punkter: settInnPunkt(s.punkter, etter, q) }
      }
      const i = Number(a)
      const her = s.punkter[i]
      const q = her ? rett(naboer(s.punkter, i, lukket), her) : p
      return { ...s, punkter: s.punkter.map((r, j) => (j === i ? q : r)) }
    })
  }
  return endreObjekt(utkast, valgtObjektId, (o) => {
    const flytt = (dx: number, dy: number) => ({
      ...o,
      punkter: o.punkter.map((q) => ({ x: q.x + dx, y: q.y + dy })),
    })
    if (a === 'flytt') {
      const m = objektmidt(o)
      const q = rett([], m)
      if (o.art === 'whiteout') {
        return { ...o, punkter: flyttHvittFelt(o.punkter, q.x - m.x, q.y - m.y) }
      }
      return flytt(q.x - m.x, q.y - m.y)
    }
    const form = punktform(o)
    if (a === 'ny') {
      const etter = Number(b)
      const før = o.punkter[etter]
      const neste = o.punkter[(etter + 1) % o.punkter.length]
      const q = form && før && neste ? rett([før, neste], p) : p
      return {
        ...o,
        punkter: settInnPunkt(o.punkter, etter, q),
        // Det nye punktet i en korridor får bredden midt mellom naboene.
        ...(o.art === 'korridor' ? { bredder: bredderMedNyttPunkt(o, etter, STANDARD_KORRIDOR_MM) } : {}),
      }
    }
    if (a === 'str') {
      // Boksen rundt en kartform dras i et hjørne eller en kant; Shift lar hjørnet gå fritt.
      return o.art === 'whiteout' ? { ...o, punkter: hullMedStørrelse(o.punkter, b as Størrelsesgrep, p, shift) } : o
    }
    if (a === 'bredde') {
      // Kanten av korridoren dras ut eller inn ved punktet: bredden der er to
      // ganger avstanden fra midtlinja.
      const i = Number(b)
      const bredder = o.punkter.map((_, j) => korridorbredde(o, j, STANDARD_KORRIDOR_MM))
      bredder[i] = breddeFraHåndtak(o, i, p)
      return { ...o, bredder }
    }
    if (a === 'rute') {
      // Arket er 8 (symboler), 12 (tekst) eller 17 (begge) ruter per spalte pluss mellomrom.
      const hjørne = o.punkter[0]!
      const spalter = Math.max(1, o.kolonner ?? 1)
      const kolonner = beskrivelsesKolonner?.(spalter) ?? spalter * 8 + (spalter - 1) * 0.5
      const rute = Math.max(1, (p.x - hjørne.x) / kolonner)
      return { ...o, punkter: [hjørne, { x: hjørne.x + rute, y: hjørne.y }] }
    }
    if (a === 'spalter') {
      // Dra høyre kant bredere eller smalere for å dele postbeskrivelsen i 1–3 kolonner.
      const [hjørne, annet] = o.punkter as [Punkt, Punkt]
      const rute = Math.hypot(annet.x - hjørne.x, annet.y - hjørne.y)
      const enKolonneRuter = beskrivelsesKolonner?.(1) ?? 8
      const antall = beskrivelsesKolonnerFraBredde(p.x - hjørne.x, rute, enKolonneRuter)
      const ny = { ...o }
      if (antall > 1) ny.kolonner = antall
      else delete ny.kolonner
      return ny
    }
    const i = Number(a)
    // Postbeskrivelsen flyttes i hjørnet sitt; det andre punktet er bare
    // rutestørrelsen, og følger med.
    if (o.art === 'beskrivelse' && i === 0) {
      return flytt(p.x - o.punkter[0]!.x, p.y - o.punkter[0]!.y)
    }
    // Et bilde beholder forholdet mellom bredde og høyde, med mindre Shift
    // holdes nede — ellers blir en logo fort skjev.
    if (o.art === 'bilde' && !shift && o.punkter.length === 2) {
      const fast = o.punkter[1 - i]!
      const ny = bildehjørne(fast, o.punkter[i]!, p)
      return { ...o, punkter: i === 0 ? [ny, fast] : [fast, ny] }
    }
    // Et hvitt felt utenfor et område har broen sin i punkter som står to
    // ganger; de flyttes sammen, så broen ikke åpner seg.
    const gammel = o.punkter[i]!
    const ny = form ? rett(naboer(o.punkter, i, form.lukket), gammel) : p
    return {
      ...o,
      punkter: o.punkter.map((q, j) =>
        j === i || (q.x === gammel.x && q.y === gammel.y) ? ny : q,
      ),
    }
  })
}

/**
 * Om punktene i objektet kan legges til og tas bort, og om de lukker en
 * flate: hvite felt og påtrykte områder er flater, linjene er åpne. Rammer,
 * tekst og bilder har bare to hjørner, og er ikke med.
 */
function punktform(o: Kartobjekt | Kartsymbol): { lukket: boolean } | null {
  if (isKartobjekt(o)) {
    if (o.art === 'whiteout') return { lukket: true }
    // Et penselstrøk har ingen punkter å dra i, dele eller fortsette fra.
    if (erPenselstrøk(o)) return null
    if (o.art === 'linje' || o.art === 'korridor') return { lukket: false }
    return null
  }
  if (erOmråde(o)) return { lukket: true }
  return o.punkter.length >= 2 ? { lukket: false } : null
}

const KARTOBJEKTARTER: readonly string[] = [
  'whiteout', 'tekst', 'bilde', 'linje', 'ramme', 'ellipse', 'beskrivelse', 'korridor',
] satisfies KartobjektArt[]
function isKartobjekt(o: Kartobjekt | Kartsymbol): o is Kartobjekt {
  return KARTOBJEKTARTER.includes(o.art)
}

const PUNKTHJELP =
  'Dra i knottene for å flytte det eller punktene i det. Dra i + for et nytt punkt, og slipp et punkt på naboen for å ta det bort'

/** Knotter midt på kantene i en flate eller linje: dras de, blir det et nytt punkt. */
function mellomknotter(o: Kartobjekt | Kartsymbol): DragHandle[] {
  const form = punktform(o)
  if (!form) return []
  return mellompunkter(o.punkter, form.lukket).map(({ etter, punkt }) => ({
    id: `o|ny|${etter}`,
    point: punkt,
    etikett: '+',
    stil: 'mellom' as const,
  }))
}

/**
 * Der flytteknotten for flere valgte objekter står: midt i boksen rundt dem.
 * Postbeskrivelsen teller med hjørnet sitt; det andre punktet er rutestørrelsen.
 */
function gruppemidt(event: EventData, ider: readonly string[]): Punkt | null {
  const valgt = new Set(ider)
  const punkter = [
    ...(event.objekter ?? [])
      .filter((o) => valgt.has(o.id))
      .flatMap((o) => (o.art === 'beskrivelse' ? o.punkter.slice(0, 1) : o.punkter)),
    ...(event.symboler ?? []).filter((s) => s.id && valgt.has(s.id)).flatMap((s) => s.punkter),
  ]
  if (punkter.length === 0) return null
  const b = boks(punkter)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
}

/** Layout som snapper til arket og de andre objektene når den dras. */
const SNAPPER = new Set<KartobjektArt>(['tekst', 'bilde', 'ramme', 'ellipse', 'whiteout'])

/** Der flytteknotten står: midt i objektet, eller midt i hullet i et hvitt felt utenfor. */
function objektmidt(o: Kartobjekt): Punkt {
  const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter) : null
  return midtpunkt(hull ? hull.indre : o.punkter)
}

function midtpunkt(punkter: Punkt[]): Punkt {
  const n = Math.max(1, punkter.length)
  return {
    x: punkter.reduce((s, q) => s + q.x, 0) / n,
    y: punkter.reduce((s, q) => s + q.y, 0) / n,
  }
}

/** Legger bildet i et layoutobjekt i logobanken, så det kan brukes i andre løp. */
function TilLogobanken({ objekt }: { objekt: Kartobjekt }) {
  const [lagt, setLagt] = useState(false)
  useEffect(() => setLagt(false), [objekt.id])
  const logo = bilderIArrangementet([objekt])[0]
  if (!logo) return null
  return (
    <button
      className="liten"
      disabled={lagt}
      onClick={() =>
        leggILogobanken({ ...logo, id: undefined }).then(() => setLagt(true))
      }
    >
      {lagt ? 'Lagt i logobanken' : 'Legg i logobanken'}
    </button>
  )
}

const SLAG = {
  post: 'normal',
  start: 'start',
  mål: 'finish',
  kartutdeling: 'map-issue',
  kartbytte: 'map-exchange',
  kryssing: 'crossing-point',
} as const

const INGEN_NUMRE: Map<string, number[]> = new Map()
const INGEN_STREKK: Map<string, Leg> = new Map()
/** Om forhåndsvisningen ved siden av kartet i Layout er lagt sammen (bred skjerm). */
const SAMMENNØKKEL = 'loypelegging.layout.forhandsvisning.sammen'
/** Hvor mye av bredden kartet får ved siden av forhåndsvisningen. */
const ANDELNØKKEL = 'loypelegging.layout.kartandel'
const MINSTE_ANDEL = 0.2
const STØRSTE_ANDEL = 0.8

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

export const Loypelegger = memo(function Loypelegger({
  modus = 'løyper',
  onGåTilLayout,
  utskriftsvalg,
  onUtskriftsvalg,
  fargejustering,
  fargeoppsett,
  onFargejustering,
  klubbfarger,
  logokobling,
  utskriftsprofiler,
  utskriftsutgaver,
  onUtskriftsutgaver,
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
  kropp,
  onForkastet,
  startløype,
  onLøype,
  hode,
  fot,
  meny,
  åpneOppsett = 0,
  åpneRapport = 0,
  meldeposter,
  opptatt = false,
  overstyrt,
  onPaatrykk,
  kartpåtrykk,
  onKartopplysninger,
  versjoner,
}: LoypeleggerProps) {
  const bredSkjerm = useBredSkjerm()
  /** Romslig nok til å vise de sjeldne knappene rett i verktøyraden uten at den bryter til to linjer. */
  const romsligVerktøyrad = useMediaQuery('(min-width: 1200px)')
  /** Mus: posten dras i ringen og nummeret i tallet, se `DragHandle.ringFor`. */
  const harMus = useMediaQuery('(hover: hover) and (pointer: fine)')
  const erLayoutModus = modus === 'layout'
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
  const tillatteVerktøy = useMemo(
    () => (utenKorridor ? new Set([...alleTillatte].filter((v) => !TRENINGSVERKTØY.has(v))) : alleTillatte),
    [utenKorridor, alleTillatte],
  )
  const aktivVerktøylinje = useMemo(
    () => (utenKorridor ? heleVerktøylinja.filter((v) => typeof v !== 'string' || !TRENINGSVERKTØY.has(v as Verktøy)) : heleVerktøylinja),
    [utenKorridor, heleVerktøylinja],
  )

  const [løypeId, setLøypeId] = useState(() =>
    startløype && start.event.courses.some((l) => l.id === startløype) ? startløype : 'alle',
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
  const [valgtId, setValgtId] = useState<string | null>(null)
  /**
   * Innsettingspunktet brukeren har pekt ut i en gaflet løype (en plass i
   * treet, eller en rad i det), og posten som var valgt da. Det gjelder så
   * lenge den samme posten er valgt; ellers følger punktet den valgte posten.
   */
  const [utpekt, setUtpekt] = useState<{ punkt: Innsettingspunkt; valgt: string | null } | null>(null)
  /** Teksten det neste tekstobjektet får, når en ferdig tekstblokk (variantkoden) skal settes ut. */
  const [nesteTekst, setNesteTekst] = useState<string | null>(null)
  const [verktøy, setVerktøy] = useState<Verktøy>(
    modus === 'løyper' && start.event.controls.length === 0 ? 'post' : 'velg',
  )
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
    return Number.isFinite(v) && v >= MINSTE_ANDEL && v <= STØRSTE_ANDEL ? v : 0.5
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
  const [tegner, setTegner] = useState<Punkt[]>([])
  /** Samleknappen som står åpen, og verktøyet som sist ble brukt fra hver av dem. */
  const [åpenGruppe, setÅpenGruppe] = useState<string | null>(null)
  const [sistIGruppe, setSistIGruppe] = useState<Record<string, Verktøy>>({})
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
  /** Hva verktøyet for merket løype setter på strekket som trykkes. */
  const [merkevalg, setMerkevalg] = useState<Merking>('hele')
  /**
   * Om saksa klipper ringen for løypa som er åpen, eller for alle løyper.
   * I Alle poster gjelder klippet alltid alle løyper.
   */
  const [ringklippGjelder, setRingklippGjelder] = useState<'løypa' | 'alle'>('løypa')
  /** Forbudt rute: enkelt kryss eller kryss langs en opptegnet linje. */
  const [forbudtForm, setForbudtForm] = useState<'punkt' | 'linje'>('punkt')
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
  const alt = useRef(false)
  useEffect(() => {
    const sett = (ev: KeyboardEvent) => {
      alt.current = ev.altKey
    }
    const slipp = () => {
      alt.current = false
    }
    window.addEventListener('keydown', sett)
    window.addEventListener('keyup', sett)
    window.addEventListener('blur', slipp)
    return () => {
      window.removeEventListener('keydown', sett)
      window.removeEventListener('keyup', sett)
      window.removeEventListener('blur', slipp)
    }
  }, [])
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
  const delerRå = useMemo(
    () => (effektivLøypeRå ? løypedeler(event, effektivLøypeRå) : []),
    [event, effektivLøypeRå],
  )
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
    const norm = overstyrt?.norm ?? event.kartnorm ?? paatrykk.norm
    const størrelser = overstyrt?.størrelser ?? event.symbolforhold ?? paatrykk.størrelser
    return {
      ...paatrykk,
      kartmålestokk: event.mapScale || paatrykk.kartmålestokk,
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
    const les = () => setRingskala(ringVisningsskala('normal', aktivtPaatrykk, kartet.getZoom()))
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
  }, [kartet, aktivtPaatrykk])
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
      if (v !== 'post' && v !== 'kartbytte' && v !== 'kryssing') setValgtId(null)
    }
  }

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
  /** Det kartet viser: utkastet, med draget som pågår lagt oppå. */
  const vist = useMemo(
    () =>
      drag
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
  const [ringskala, setRingskala] = useState(1)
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
  const etiketter = useMemo(() => {
    if (!løype) return undefined
    const ut = new Map<string, string>()
    for (const c of iLøypa) {
      if (c.kind === 'normal') {
        ut.set(c.id, postEtikettPåKart(c, løype, sekvens.get(c.id)))
      }
    }
    return ut
  }, [løype, iLøypa, sekvens])
  const strekkPar = alleVar?.strekkPar
  const kartbytteStartId = aktivDelVisning?.kartbytteStartId ?? null
  const ekstraMål = aktivDelVisning?.ekstraMål ?? null
  const lagredeStrekk = useMemo(
    () => (løype ? legOppslag(vist.legs ?? [], løype.id) : INGEN_STREKK),
    [vist, løype],
  )
  // I Utskrift står oversikten over alle gaflingene som på arket: strekk som
  // går gjennom andre poster eller oppå hverandre, er buet (gaflingsoversikt.ts).
  // I Løyper står strekkene slik de er lagt, så de kan knekkes for hånd.
  const strekk = useMemo(
    () =>
      erLayoutModus && alleVar
        ? oversiktsstrekk(alleVar.poster, alleVar.strekkPar, lagredeStrekk, {
            fri: (c) =>
              strekkuttKartMm(c.kind, aktivtPaatrykk) + kartMm(normmål(aktivtPaatrykk).strek, aktivtPaatrykk) / 2,
          })
        : lagredeStrekk,
    [erLayoutModus, alleVar, lagredeStrekk, aktivtPaatrykk],
  )
  /**
   * Strekkene som vises: alle i en gaflet løype når alle variantene står
   * framme, ellers de i varianten som er valgt. `løype.controlIds` er bare den
   * første varianten, så alt som leter etter et strekk i kartet — saksa,
   * knekk, bue, merking og klippforslagene — går over disse.
   */
  const vistePar = useMemo<(readonly [string, string])[]>(() => {
    const ider = (effektivLøype ?? løype)?.controlIds ?? []
    const alle = alleVar
      ? alleVar.strekkPar.map((s) => [s.fromId, s.toId] as const)
      : ider.slice(1).map((til, i) => [ider[i]!, til] as const)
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
  /** Hva kuttet som er valgt, gjør med løypa: postene det hopper over og lengden. */
  const valgtKutt = useMemo(
    () =>
      valgtSymbol?.art === 'kutt' && løype
        ? kuttinfo(valgtSymbol, løype, perId, (c) => c, () => ringradius, aktivtPaatrykk.kartmålestokk, vist.legs ?? [])
        : null,
    [valgtSymbol, løype, perId, ringradius, aktivtPaatrykk.kartmålestokk, vist.legs],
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
      }),
    [beskrevet, beskrevetEffektiv, aktivtPaatrykk.utskriftsmålestokk, gyldigDel, aktivDelVisning?.antallDeler, gyldigVariant, kartinfo, løpsdato],
  )
  /**
   * Der nummeret til en post i løypa står: flyttet for hånd, eller der det
   * finner plass selv — samme valg som kartet og PDF-en gjør.
   */
  const nummerplasser = useMemo(() => {
    if (!løype) return null
    const skrift = nummerSkrift(kartMm(normmål(aktivtPaatrykk).nummer, aktivtPaatrykk))
    const luft = nummerLuft(skrift) + kartMm(normmål(aktivtPaatrykk).strek, aktivtPaatrykk) / 2
    const løypeGeo = erPoengløype(løype)
      ? null
      : løypeStrekkGeometri(
          iLøypa,
          strekk,
          (kind) => strekkuttKartMm(kind, aktivtPaatrykk),
          positionOf,
          strekkPar,
        )
    const allePoster =
      ekstraMål && !iLøypa.some((c) => c.id === ekstraMål.id)
        ? [...iLøypa, ekstraMål]
        : iLøypa
    return plasserNumre(
      allePoster.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        r: radiusKartMm(c.kind, aktivtPaatrykk),
        label:
          kartbytteStartId && c.id === kartbytteStartId
            ? ''
            : (etiketter?.get(c.id) ?? sekvens.get(c.id)?.join('/') ?? ''),
        naboer: løypeGeo?.naboer.get(c.id) ?? [],
      })),
      skrift,
      luft,
      løype.nummerplass ?? {},
      løypeGeo?.strekk ?? [],
      bakgrunnFra(mørkekart),
    )
  }, [løype, sekvens, etiketter, iLøypa, ekstraMål, kartbytteStartId, strekk, strekkPar, positionOf, aktivtPaatrykk, mørkekart])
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
      const iLøypaId = new Set(iLøypa.map((c) => c.id))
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
    ])
  }, [valgt, valgtObjekt, valgtSymbol, valgtObjektId, flervalg, event, drag, verktøy, løype, vist, arkFor, nummerpunkt, iLøypa, ringradius, erLayoutModus, ringklippGjelder, nummerhåndtak])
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
    verktøy === 'ramme' || verktøy === 'ellipse' || (hvittverktøy && hvittNå.form === 'rektangel')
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
    (verktøy === 'kartutdeling' && kartutdelingForm === 'før-start')

  /**
   * Posten som er i ferd med å settes: der pekeren er, eller fanget av en post
   * som står der fra før — og postene før og etter den i løypa, som i Purple Pen.
   */
  const innsetting = useMemo(() => {
    if (!plasserer || !peker) return null
    const slag = SLAG[verktøy as keyof typeof SLAG]
    const treff = postVed(
      event.controls.filter((c) => c.kind === slag),
      peker,
      radiusKartMm(slag, aktivtPaatrykk),
    )
    const p = treff ? { x: treff.x, y: treff.y } : peker
    let fra: Control | undefined
    let til: Control | undefined
    /** Etter en gafling kommer strekket fra den siste posten i hver grein. */
    let fraFlere: Control[] = []
    const mellom = slag === 'normal' || slag === 'crossing-point' || slag === 'map-exchange'
    if (løype && erGaflet && mellom) {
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
  }, [plasserer, peker, verktøy, event, aktivtPaatrykk, løype, perId, valgtId, erGaflet, innsettingsted])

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
      const r = radiusKartMm(slag, aktivtPaatrykk)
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
          })),
        )
      } else {
        ut.push(strek('skisse-ring', sirkel(r)))
        if (slag === 'finish') ut.push(strek('skisse-ring2', sirkel(r * 0.7)))
      }
      // Trådkorset midt i ringen: punktet posten havner i.
      const k = r * 0.45
      ut.push(
        strek('skisse-kors1', [{ x: p.x - k, y: p.y }, { x: p.x + k, y: p.y }], false, 'purple', 0.18),
        strek('skisse-kors2', [{ x: p.x, y: p.y - k }, { x: p.x, y: p.y + k }], false, 'purple', 0.18),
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
        const linje = strekk(fra, radiusKartMm(fra.kind, aktivtPaatrykk), p, r)
        if (linje) ut.push(strek('skisse-fra', linje, true))
      }
      fraFlere.forEach((c, i) => {
        const linje = strekk(c, radiusKartMm(c.kind, aktivtPaatrykk), p, r)
        if (linje) ut.push(strek(`skisse-fra-${i}`, linje, true))
      })
      if (til) {
        const linje = strekk(til, radiusKartMm(til.kind, aktivtPaatrykk), p, r)
        if (linje) ut.push(strek('skisse-til', linje.reverse(), true))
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
      } else if ((hvittverktøy || verktøy === 'område' || verktøy === 'stengt-område') && punkter.length >= 3) {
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
    const stil =
      verktøy === 'linje'
        ? linjestil
        : verktøy === 'ramme'
          ? rammestil
          : verktøy === 'ellipse'
            ? ellipsestil
            : null
    return [
      strek('tegner', punkter, true, stil?.farge ?? (verktøy === 'kutt' ? KUTTFARGE : 'purple'), Math.max(0.35, stil?.bredde ?? 0.35)),
    ]
  }, [innsetting, aktivtPaatrykk, tegner, verktøy, peker, toHjørner, linjestil, rammestil, ellipsestil, strøk, klippforslag, klippValgt, event, ringradius, fortsetter, penselM, penselVisker, penselbane])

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
  const hjelpestreker = useMemo(
    () => [...gjeldende, ...skisse, ...flervalgsrammer, ...rammestrek, ...snapplinjer],
    [gjeldende, skisse, flervalgsrammer, rammestrek, snapplinjer],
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
  const lagKorridor = (punkter: Punkt[]) => {
    const bredde = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, aktivtPaatrykk.kartmålestokk)
    const ny = leggTilObjekt(visUtkast, {
      art: 'korridor',
      punkter,
      bredder: punkter.map(() => bredde),
      nordlinjer: true,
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
  /** Korridor langs løypa som er åpen: gjennom postene, med knekkene i strekkene. */
  const korridorLangsLøypa = () => {
    const punkter: Punkt[] = []
    iLøypa.forEach((post, i) => {
      const neste = iLøypa[i + 1]
      // Hvert strekk uten sitt siste punkt, som er det første i det neste.
      if (neste) punkter.push(...strekkbane(vist, post.id, neste.id).slice(0, -1))
      else punkter.push({ x: post.x, y: post.y })
    })
    const uten = punkter.filter((q, i) => i === 0 || q.x !== punkter[i - 1]!.x || q.y !== punkter[i - 1]!.y)
    if (uten.length >= 2) lagKorridor(uten)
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
  const nyttSymbol = (symbol: Pick<Kartsymbol, 'art' | 'punkter' | 'vinkel'>) => {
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
        : mål.art === 'linje'
          ? 'linje'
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
    if (hvittverktøy && !toHjørner && tegner.length >= 3) {
      lagHvittFelt(tegner)
    } else if (verktøy === 'område' && tegner.length >= 3) {
      lagOmråde(tegner)
    } else if (verktøy === 'stengt-område' && tegner.length >= 3) {
      nyttSymbol({ art: 'stengt-område', punkter: tegner })
    } else if (verktøy === 'grense' && tegner.length >= 2) {
      nyttSymbol({ art: 'forbudt-grense', punkter: tegner })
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
    } else if (v === 'whiteout' || v === 'kartform' || v === 'område' || v === 'stengt-område') {
      // Et trykk på det første punktet lukker flata, som i tegneprogrammer.
      const første = tegner[0]
      if (
        første &&
        tegner.length >= 3 &&
        Math.hypot(første.x - p.x, første.y - p.y) < ringradius * 0.5
      ) {
        if (v === 'område') lagOmråde(tegner)
        else if (v === 'stengt-område') nyttSymbol({ art: 'stengt-område', punkter: tegner })
        else lagHvittFelt(tegner)
      } else setTegner((t) => [...t, p])
    } else if (v === 'linje' || v === 'korridor' || v === 'grense' || v === 'kryssingsseksjon') {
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
      nyttObjekt({
        art: 'tekst',
        punkter: [p, { x: p.x + (nesteTekst ? 18 : 45) * tilKartMm, y: p.y - 7 * tilKartMm }],
        tekst: nesteTekst ?? 'Tekst',
        farge: 'purple',
        skrift: { navn: 'Arial', fet: true, kursiv: false, høyde: nesteTekst ? 6 : 4 },
      })
      setNesteTekst(null)
    } else if (v === 'bilde') {
      if (!bilde) return
      // Et godkjenningsmerke legges ut i størrelsen det har i kretsens fil.
      const merke = finnMerke(bilde.godkjenningsmerke)
      const b = (merke ? merke.boks.maxX - merke.boks.minX : 30) * tilKartMm
      nyttObjekt({
        art: 'bilde',
        punkter: [p, { x: p.x + b, y: p.y - b * bilde.forhold }],
        tekst: bilde.navn,
        bilde: { format: bilde.format, data: bilde.data },
        ...(merke ? { godkjenningsmerke: merke.id } : {}),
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
    iLøypa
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
    const finnes = ringklippSomTegnes(iLøypa, løype, normradius)
    const funn = new Map<string, Ringklipp[]>()
    for (const c of iLøypa) {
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

  const trykk = (x: number, y: number) => {
    if (verktøy === 'velg') return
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
    if (!treff && slag === 'normal') {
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
      const beste = foreslaBeskrivelse(mapData.indeks, punkt, 1)[0]
      return beste
        ? { ...ny, utkast: settBeskrivelse(ny.utkast, ny.id, beste.entries) }
        : ny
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
    const poster = løype.controlIds.map((id) => perId.get(id))
    if (verktøy === 'start' && poster[0]?.kind === 'start') setVerktøy('post')
    if (verktøy === 'mål' && poster.at(-1)?.kind === 'finish') setVerktøy('velg')
    // Bare utkastets egne endringer skal flytte verktøyet, ikke et drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [løype?.controlIds.join(), verktøy])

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

  const byttLøype = (id: string) => {
    if (id === 'ny') {
      const ny = nyLøype(utkast, '')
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
  const trengerLøype = (verktøy === 'knekk' || verktøy === 'bue' || verktøy === 'merk') && !løype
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
        ? innsetting.fra || innsetting.til || innsetting.slag !== 'normal'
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
    (verktøy === 'linjal' && tegner.length >= 2) ||
    (verktøy === 'areal' && tegner.length >= 3) ||
    (hvittverktøy && !toHjørner && tegner.length >= 3) ||
    (verktøy === 'område' && tegner.length >= 3) ||
    (verktøy === 'stengt-område' && tegner.length >= 3) ||
    ((verktøy === 'linje' || verktøy === 'korridor' || verktøy === 'grense' || verktøy === 'kryssingsseksjon' || verktøy === 'kutt') && tegner.length >= 2) ||
    (verktøy === 'forbudt-rute' && forbudtForm === 'linje' && tegner.length >= 2)

  const dobbeltklikk = () => {
    if (kanFullføre) fullførTegning()
  }

  // --- Hurtigtaster ---
  const slettValgt = () => {
    if (flervalg.length > 0) {
      gjør(slettObjekter(utkast, flervalg))
      setValgtObjektId(null)
    } else if (valgt && !erLayoutModus) {
      // Inne i en løype tas posten bare ut av den (som «Ta ut av …» i
      // postpanelet), og blir stående i kartet og i de andre løypene. Den
      // slettes helt bare fra Alle poster, eller når den ikke er i løypa.
      if (løype) {
        // Vises alle variantene, gjelder den første som løper posten: ellers
        // ble en post i en annen grein slettet helt, som om den ikke var i løypa.
        const kode = erGaflet
          ? (gyldigVariant ?? varianterRå.find((v) => v.controlIds.includes(valgt.id))?.kode ?? null)
          : null
        const aktiv = kode ? variantLøype(utkast.event, løype, kode) : løype
        const plass = aktiv.controlIds.lastIndexOf(valgt.id)
        if (plass >= 0) {
          gjør(
            kode
              ? fjernFraVariant(utkast, løype.id, kode, plass)
              : fjernFraLøype(utkast, løype.id, plass),
          )
          setValgtId(null)
          return
        }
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
    kartet.fitBounds(synlig(), { padding: 24, duration: 200, bearing: kartet.getBearing() })
  }

  /** Zoomer til det som er valgt (post, objekt, symbol), eller hele den åpne løypa. */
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
    } else if (iLøypa.length > 0) {
      for (const c of iLøypa) punkter.push({ x: c.x, y: c.y })
    }
    if (punkter.length === 0) return tilpassHeleKartet()
    setEnTilEn(false)
    const b = boks(punkter)
    const marg = b.minX === b.maxX && b.minY === b.maxY ? 25 * tilKartMm : 12 * tilKartMm
    const sw = mmToSynth(b.minX - marg, b.minY - marg, mapData.crs)
    const ne = mmToSynth(b.maxX + marg, b.maxY + marg, mapData.crs)
    kartet.fitBounds([sw, ne], { padding: 64, maxZoom: 18.5, duration: 220, bearing: kartet.getBearing() })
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
    const postTreff = postVed(iLøypa, p, ringradius * 1.1) ?? (!erLayoutModus ? postVed(event.controls, p, ringradius * 1.1) : undefined)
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
      stafettÅpen || klasserÅpen || nivåerÅpen || oppsettÅpen || rapportÅpen || opptatt || kalibrerer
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
      const lengde = e.shiftKey ? 400 : 120
      // Uten animasjon: en ny animasjon avbryter den forrige, så to raske
      // trykk i hver sin retning ville bare flyttet kartet den siste veien.
      return ta(() => kartet?.panBy([dx * lengde, dy * lengde], { animate: false }))
    }
    if (e.altKey) return

    switch (k) {
      case 'Escape':
        return ta(() => {
          if (kontekstmeny) setKontekstmeny(null)
          else if (velgerKartsenter) setVelgerKartsenter(false)
          else if (tegner.length > 0) {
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
            } else {
              setTegner((t) => t.slice(0, -1))
            }
          })
        }
        return kanRedigereValg ? ta(slettValgt) : undefined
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
      case 'g':
        return ta(() => velgVerktøy('klipp'))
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
  const følgPeker = plasserer || verktøy === 'pensel' || (tegner.length > 0 && (erLayout(verktøy) || erMåling))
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

  const aktivtVerktøyNavn = verktøyinfo(verktøy).navn
  const løypeSammendrag = løype
    ? erPoengløype(løype)
      ? `${antallPoster(event, løype.controlIds)} poster · ${poengsum(løype)} p`
      : `${antallPoster(event, løype.controlIds)} poster · ${(løype.lengthM / 1000).toFixed(1).replace('.', ',')} km`
    : `${event.controls.filter((c) => c.kind === 'normal').length} poster`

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
        <MapView
          mapData={mapData}
          panorerMedMellomrom
          onHøyreklikk={høyreklikk}
          visMålestokk={visMålestokk}
          onVekslMålestokk={onVekslMålestokk}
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
        ekstraMål={ekstraMål}
        legs={strekk}
        symboler={symboler}
        selectedId={valgtId}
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
            : velgPost
        }
        moveMode={!erLayoutModus && Boolean(valgt) && verktøy === 'velg'}
        handles={håndtak}
        onHandleMove={flyttHåndtak}
        nummerhåndtak={nummerhåndtak}
        onHandleAvbryt={avbrytDrag}
        onHandleDrop={(id, x, y) => {
          setDrag(null)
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
          verktøy === 'område' ||
          verktøy === 'stengt-område' ||
          verktøy === 'grense' ||
          verktøy === 'kryssingsseksjon' ||
          verktøy === 'kutt' ||
          verktøy === 'linje' ||
          verktøy === 'korridor' ||
          (hvittverktøy && !toHjørner) ||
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
            : erLayoutModus && verktøy === 'velg'
              ? layoutstrøk
              : undefined
        }
        onKart={setKartet}
        paatrykk={aktivtPaatrykk}
        kropp={kropp}
      />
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
              <button className="liten" onClick={() => setTegner([])}>
                Avbryt
              </button>
            </>
          )}
        </div>
      )}
      {kanEnTilEn && (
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
      <div
        className={`kart-knapper${bredSkjerm ? ' palett' : ''}`}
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
      {(verktøy === 'whiteout' ||
        verktøy === 'kartform' ||
        verktøy === 'klipp' ||
        verktøy === 'merk' ||
        verktøy === 'kartutdeling' ||
        verktøy === 'forbudt-rute' ||
        verktøy === 'område' ||
        verktøy === 'linje' ||
        (verktøy === 'korridor' && iLøypa.length >= 2) ||
        verktøy === 'pensel' ||
        verktøy === 'ramme' ||
        verktøy === 'ellipse') && (
        <div className="verktøyvalg" role="group" aria-label="Valg for verktøyet">
          {verktøy === 'pensel' ? (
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
            <button type="button" onClick={korridorLangsLøypa} data-omvisning="korridor-langs-løypa">
              <Route aria-hidden="true" /> Langs løypa
            </button>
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
          velgFlere={velgFlere}
          onVelgFlere={() => setVelgFlere((v) => !v)}
          onFortsett={
            (valgtObjekt.art === 'korridor' && !erPenselstrøk(valgtObjekt)) || valgtObjekt.art === 'linje'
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
          antallLøyper={antallLøyper.get(valgt.id) ?? 0}
          kartindeks={mapData.indeks}
          flyttes={drag?.id === 'post'}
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
            <span className="loype-status-sammendrag">{løypeSammendrag}</span>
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
                aria-label={valgt || valgtObjekt || valgtSymbol ? 'Zoom til valgt' : 'Zoom til løypa'}
                title={valgt || valgtObjekt || valgtSymbol ? 'Zoom til valgt (C)' : 'Zoom til løypa (C)'}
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
    <div className="liste løypelegger-liste">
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
          venterPåVariantblokk={nesteTekst !== null && verktøy === 'tekst'}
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
          onStafett={() => setStafettÅpen(true)}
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
          innsettingspunkt={innsettingspunkt}
          setter={verktøy === 'post' || verktøy === 'kryssing' || verktøy === 'kartbytte'}
          onLeggIGrein={settInnHer}
          onDupliser={() => dupliser(løype.id)}
          onSlett={() => slett(løype.id)}
          onGåTilLayout={onGåTilLayout}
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
            onClick={() => {
              if (!window.confirm('Forkaste alt som er gjort i utkastet?')) return
              onUtkast(null)
              onForkastet()
            }}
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
          title: 'Lag PDF med løse postbeskrivelser til kutting og utdeling',
          av: event.controls.length === 0,
          onClick: () => setBeskrivelserÅpen(true),
        },
        ...(bredSkjerm
          ? [
              {
                navn: 'Hurtigtaster',
                title: 'Hurtigtaster (?)',
                onClick: () => setHjelp(true),
              },
            ]
          : []),
      ]
    : [
        {
          navn: 'Klasser',
          title: plan?.courses.length
            ? 'Klassene i hver løype, og klasseplanen fra arrangørsystemet'
            : 'Klassene som går hver løype',
          onClick: () => setKlasserÅpen(true),
        },
        {
          navn: 'Løypenivåer',
          title: 'Hva som kjennetegner en løype på N-, C-, B- og A-nivå, og tips til løypeleggeren',
          onClick: () => setNivåerÅpen(true),
        },
        {
          navn: 'Rapporter',
          title: 'Rapporter: kvalitetskontroll, løypeoversikt, belastning og postmatrise',
          av: event.controls.length === 0 && event.courses.length === 0,
          onClick: () => setRapportÅpen(true),
        },
        ...(versjoner
          ? [
              {
                navn: 'Versjoner',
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

  return (
    <div className="app løypelegger">
      {hode}
      <div className="toppbar verktøyrad">
        {meny}
        <select
          value={løypeId}
          onChange={(e) => byttLøype(e.target.value)}
          aria-label="Løype"
        >
          <option value="alle">Alle poster</option>
          {event.courses.map((l) => {
            const pSum = erPoengløype(l) ? poengsum(l) : 0
            return (
              <option key={l.id} value={l.id}>
                {l.name}
                {/* På en telefon er velgeren smal, og «Løype 1 (» sa ingenting;
                    lengden står i løypeskjemaet. */}
                {bredSkjerm &&
                  ` (${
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
              {varianterRå.map((v) => (
                <option key={v.kode} value={v.kode}>
                  Variant {v.kode} ({(v.lengdeM / 1000).toFixed(2)} km)
                </option>
              ))}
            </select>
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
            aria-label="Kartdel"
            title="Velg hvilken kartdel som vises"
          >
            <option value="alle">Alle deler ({delerRå.length})</option>
            {delerRå.map((d) => (
              <option key={d.del} value={String(d.del)}>
                Del {d.del + 1} ({(d.lengdeM / 1000).toFixed(1)} km)
                {d.slutterMedKartbytte?.vending ? ' ↻' : ''}
              </option>
            ))}
          </select>
        )}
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
        {bredSkjerm && !erLayoutModus && (
          <button onClick={() => setHjelp(true)} aria-label="Hurtigtaster" title="Hurtigtaster (?)">
            <Keyboard aria-hidden="true" />
          </button>
        )}
        {bredSkjerm && romsligVerktøyrad && !erLayoutModus ? (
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
                aria-label={
                  (!bredSkjerm && endret) || sjeldentVarsel
                    ? 'Mer — noe krever oppmerksomhet'
                    : 'Mer'
                }
                title={
                  bredSkjerm
                    ? 'Flere verktøy og dialoger'
                    : 'Lagre, utseende, rapporter og utskrift'
                }
              >
                <Ellipsis aria-hidden="true" />
                {((!bredSkjerm && endret) || sjeldentVarsel) && (
                  <span className="varselprikk" aria-hidden="true" />
                )}
              </button>
              {åpenGruppe === 'mer' && (
                <div className="layoutmeny" role="menu" aria-label="Mer">
                  {!bredSkjerm && (
                    <button
                      role="menuitem"
                      className="primar"
                      disabled={!endret}
                      onClick={() => {
                        setÅpenGruppe(null)
                        setLagrer(true)
                      }}
                    >
                      {endret ? `Lagre som versjon ${nesteVersjon}` : 'Ingenting å lagre'}
                    </button>
                  )}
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
            {bredSkjerm && lagreknapp}
          </>
        )}
        {bredSkjerm && (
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
        )}
        {/* Hva venstre rute viser — layouten eller trykket; Utskriftsmodus fyller den. */}
        {åpenForhånd && <div className="arbeidslinje" ref={setArbeidslinjeMål} />}
        {!bredSkjerm && (
          <div className="veksler" role="tablist" aria-label="Visning">
            {/* I Utskrift er det tre faner, og med ord på brakk de ut på en
                egen linje over kartet. Tegn holder dem i verktøyraden. */}
            <button
              role="tab"
              aria-selected={visning === 'kart'}
              onClick={() => setVisning('kart')}
              aria-label={erLayoutModus ? 'Kart' : undefined}
              title={erLayoutModus ? 'Kart' : undefined}
            >
              {erLayoutModus ? <MapIcon aria-hidden="true" /> : 'Kart'}
            </button>
            <button
              role="tab"
              aria-selected={visning === 'liste'}
              onClick={() => setVisning('liste')}
              aria-label={erLayoutModus ? 'Layout' : undefined}
              title={erLayoutModus ? 'Layout: objektene på arket' : undefined}
            >
              {erLayoutModus ? (
                <LayoutTemplate aria-hidden="true" />
              ) : løype ? (
                'Løype'
              ) : (
                'Poster'
              )}
            </button>
            {erLayoutModus && event.controls.length > 0 && (
              <button
                role="tab"
                aria-selected={visning === 'utskrift'}
                onClick={() => setVisning('utskrift')}
                aria-label="Forhåndsvisning"
                title="Forhåndsvisning: arket slik det skrives ut"
              >
                <Eye aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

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
                setKartandel(0.5)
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
                onFortsett={
                  valgtSymbol.id &&
                  (valgtSymbol.art === 'forbudt-grense' || valgtSymbol.art === 'kryssingsseksjon')
                    ? (ende) => startFortsett('symbol', valgtSymbol.id!, ende)
                    : undefined
                }
              />
            )}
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
                velgFlere={velgFlere}
                onVelgFlere={() => setVelgFlere((v) => !v)}
                onFortsett={
                  (valgtObjekt.art === 'korridor' && !erPenselstrøk(valgtObjekt)) || valgtObjekt.art === 'linje'
                    ? (ende) => startFortsett('objekt', valgtObjekt.id, ende)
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
                antallLøyper={antallLøyper.get(valgt.id) ?? 0}
                kartindeks={mapData.indeks}
                flyttes={drag?.id === 'post'}
                utkast={utkast}
                gjør={gjør}
                onLukk={() => setValgtId(null)}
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
            {/* Trykk og PDF under layouten, og «Lag PDF» fast nederst i spalta. */}
            {visForhånd && <div className="sidespalte-utskrift" ref={setUtskriftspanel} />}
            {visForhånd && <div className="sidespalte-pdf" ref={setPdfknappMål} />}
            </aside>
          </>
          )
        ) : (
          <>
            {visning === 'liste' && liste}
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
              const iAktivLøype = post && løype ? løype.controlIds.includes(post.id) : false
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
                                const plass = løype.controlIds.lastIndexOf(post.id)
                                if (plass >= 0) gjør(fjernFraLøype(utkast, løype.id, plass))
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
                    <span>Zoom til løypa</span>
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
                  {(!løype || perId.get(løype.controlIds[0] ?? '')?.kind !== 'start') && (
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
                  {(!løype || perId.get(løype.controlIds.at(-1) ?? '')?.kind !== 'finish') && (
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
                    <span>Zoom til løypa</span>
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

/** Panelet for posten som er valgt: kode, beskrivelse og hva den er med i. */
function Postpanel({
  post,
  løype,
  variant: valgtVariant,
  onVelgVariant,
  onLeggIGrein,
  antallLøyper,
  kartindeks,
  flyttes = false,
  utkast,
  gjør,
  onLukk,
}: {
  post: Control
  løype: EventData['courses'][number] | null
  variant: string | null
  onVelgVariant: (v: string | null) => void
  /** Setter ut poster i en grein av gaflingen, fra plassen `etter` i varianten. */
  onLeggIGrein: (punkt: Innsettingspunkt) => void
  antallLøyper: number
  kartindeks?: Kartindeks
  /**
   * Posten dras nå. Forslagene til postbeskrivelse regnes først når den er
   * sluppet: å slå opp kartet rundt hvert punkt underveis koster, og
   * forslagene ville bare flimret forbi.
   */
  flyttes?: boolean
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const erGaflet = Boolean(løype && harGafling(løype))
  /**
   * Varianten panelet regner plassen i. Vises alle variantene, er det den
   * første som løper posten: en post i grein B er med i løypa, selv om den
   * første varianten ikke har den.
   */
  const variant = useMemo(() => {
    if (!løype || !erGaflet) return null
    if (valgtVariant) return valgtVariant
    const alle = alleVarianter(utkast.event, løype)
    return (alle.find((v) => v.controlIds.includes(post.id)) ?? alle[0])?.kode ?? null
  }, [løype, erGaflet, valgtVariant, utkast.event, post.id])
  const aktivLøype =
    løype && variant && erGaflet ? variantLøype(utkast.event, løype, variant) : løype
  const plass = aktivLøype ? aktivLøype.controlIds.lastIndexOf(post.id) : -1
  const splitLedd = løype?.ledd?.find((l) => l.postId === post.id && l.gafling)
  /**
   * En post kan stå flere ganger i løypa, og i en sommerfugl er det vanlig.
   * Med postverktøyet gjøres det ved å trykke på posten i kartet, men på en
   * telefon ligger panelet over kartet, og der fantes det ingen vei. Her
   * velges plassen direkte: i en gaflet løype gjelder den varianten som er
   * valgt, eller den første når alle vises.
   */
  const gjentaVariant =
    løype && erGaflet ? variant : null
  const plasser = useMemo(
    () =>
      løype && post.kind === 'normal' && plass >= 0 && !erPoengløype(løype) && (!erGaflet || gjentaVariant)
        ? gjentaplasser(utkast.event, løype, gjentaVariant, post.id)
        : [],
    [utkast.event, løype, post.id, post.kind, plass, erGaflet, gjentaVariant],
  )
  const [gjentar, setGjentar] = useState(false)
  const [gjentaEtter, setGjentaEtter] = useState<number | null>(null)
  const valgtPlass = plasser.find((p) => p.etter === gjentaEtter) ?? plasser.at(-1)
  const bokstaver = useMemo(() => (løype ? greinBokstaver(løype) : new Map<string, string>()), [løype])
  const kodeFor = (postId: string | undefined) => {
    const c = utkast.event.controls.find((k) => k.id === postId)
    return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
  }
  /**
   * Greinene i gaflingen som går fra posten: postene i hver, og plassen i en
   * variant der neste post i greina skal inn (etter den siste i greina).
   */
  const greiner = useMemo(() => {
    const g = splitLedd?.gafling
    if (!løype?.ledd || !g) return []
    const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
    const hoder = g.type === 'sløyfe' ? g.greiner.slice(1) : g.greiner
    return hoder.map((hode) => {
      const poster: (string | undefined)[] = []
      let p = perLedd.get(hode)?.neste
      while (p && p !== g.sluttLedd && poster.length < 500) {
        poster.push(perLedd.get(p)?.postId)
        p = perLedd.get(p)?.neste
      }
      return { bokstav: bokstaver.get(hode) ?? '?', poster, etter: sisteLeddIGrein(løype, hode, g.sluttLedd) }
    })
  }, [splitLedd, løype, utkast.event, bokstaver])
  const dobbel = utkast.event.controls.some(
    (c) => c.id !== post.id && c.kind === 'normal' && post.code && c.code === post.code,
  )
  const lagret = post.descriptions.find((d) => d.box === 'all')?.ref ?? '16.3'
  const målsymbol = lagret.startsWith('16.1') ? '16.1' : lagret.startsWith('16.2') ? '16.2' : '16.3'
  const forslagX = flyttes ? null : post.x
  const forslagY = flyttes ? null : post.y
  const forslag = useMemo(
    () =>
      post.kind === 'normal' && forslagX !== null && forslagY !== null
        ? foreslaBeskrivelse(kartindeks, { x: forslagX, y: forslagY })
        : [],
    [kartindeks, post.kind, forslagX, forslagY],
  )
  /** Posten valgene for en diamant er åpne for, så de lukkes når en annen post velges. */
  const [diamantFor, setDiamantFor] = useState<string | null>(null)
  const diamant = diamantFor === post.id
  const [diamantX, setDiamantX] = useState('')
  const [diamantY, setDiamantY] = useState('')
  /** Posten diamanten møtes på igjen: neste post i løypa (eller varianten). */
  const diamantSlutt = plass >= 0 ? aktivLøype?.controlIds[plass + 1] : undefined
  const kanDiamant = Boolean(
    løype && plass >= 0 && !erPoengløype(løype) && kanLageDiamant(utkast.event, løype, plass, variant),
  )
  const [bytter, setBytter] = useState(false)
  const [byttTil, setByttTil] = useState('')
  const [slettEtterBytte, setSlettEtterBytte] = useState(false)
  const andrePoster = useMemo(
    () =>
      post.kind === 'normal'
        ? utkast.event.controls
            .filter((c) => c.kind === 'normal' && c.id !== post.id)
            .sort((a, b) => (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }))
        : [],
    [utkast.event.controls, post.id, post.kind],
  )

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        {post.kind === 'normal' ? (
          <label className="løypelegger-kode">
            <span className="skjult">Postkode</span>
            <input
              // Nøkkelen bytter feltet ut når en annen post velges, så det som
              // sto halvskrevet i forrige ikke følger med over. Verdien er med
              // så feltet også følger angre: ellers viste det den angrede
              // koden, og satte den på nytt når feltet ble forlatt.
              key={`${post.id}:${post.code ?? ''}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={post.code ?? ''}
              aria-invalid={dobbel}
              onBlur={(e) => {
                if (e.target.value.trim() !== (post.code ?? '')) {
                  gjør(settKode(utkast, post.id, e.target.value))
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        ) : (
          <span className="panel-kode">{KIND_LABEL[post.kind]}</span>
        )}
        <span className="panel-rolle">
          {post.kind === 'normal' ? 'Post · ' : ''}
          {antallLøyper === 0
            ? 'ikke i noen løype'
            : antallLøyper === 1
              ? 'i 1 løype'
              : `i ${antallLøyper} løyper`}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>
      {dobbel && <p className="feil">Koden står på en annen post også.</p>}

      {post.kind === 'normal' && løype && erPoengløype(løype) && (
        <div className="felt">
          <label htmlFor="post-poeng">Poeng i {løype.name}</label>
          <input
            id="post-poeng"
            key={`${løype.id}:${post.id}:${poengForPost(løype, post.id) ?? 0}`}
            type="number"
            min={0}
            step={10}
            inputMode="numeric"
            placeholder="0"
            defaultValue={poengForPost(løype, post.id) ?? ''}
            onBlur={(e) => {
              const p = Number(e.target.value)
              gjør(settPostPoeng(utkast, løype.id, post.id, p > 0 ? p : undefined))
            }}
          />
        </div>
      )}

      {post.kind === 'finish' && (
        <>
          <p className="beskrivelse">{beskrivPost(utkast.event, post)}</p>
          <Valgknapper
            navn="Til mål"
            verdi={målsymbol}
            valg={[
              ['16.1', 'Merket'],
              ['16.2', 'Fra innløpet'],
              ['16.3', 'Ikke merket'],
            ]}
            onChange={(ref) => gjør(settMålmerking(utkast, post.id, ref))}
          />
          <p className="hjelp">
            {målsymbol === '16.2'
              ? 'Vis hvor innløpet begynner med verktøyet Merket løype (N), «Inn mot posten», på strekket inn til mål.'
              : 'Avstanden fra siste post regnes ut av strekket, og står i postbeskrivelsen.'}
          </p>
        </>
      )}
      {post.kind === 'crossing-point' && (
        <Retningsvalg
          verdi={post.orientation ?? 0}
          onChange={(v) => gjør(settRetning(utkast, post.id, v))}
        />
      )}
      {post.kind === 'map-issue' && (() => {
        const nesteId = løype && plass >= 0 ? løype.controlIds[plass + 1] : undefined
        const strekkMedPunkt = nesteId
          ? (utkast.event.legs ?? []).find(
              (l) => !l.courseId && l.fromId === post.id && l.toId === nesteId,
            )
          : undefined
        return (
          <>
            <Valgknapper
              navn="Kartutdeling"
              verdi={post.kartutdelingPlass ?? 'start'}
              valg={[
                ['start', 'Ved starten'],
                ['midt', 'Midt på strekket'],
                ['slutt', 'Ved starttrekanten'],
              ]}
              onChange={(nyPlass) => {
                let u = settKartutdelingPlass(utkast, post.id, nyPlass)
                if (nyPlass === 'midt' && nesteId && !strekkMedPunkt?.kartutdelingPunkt) {
                  const midt = midtpunktPåStrekk(u.event, post.id, nesteId, løype?.id)
                  if (midt) u = settKartutdelingPåStrekk(u, post.id, nesteId, midt)
                } else if (nyPlass !== 'midt' && nesteId && strekkMedPunkt?.kartutdelingPunkt) {
                  u = settKartutdelingPåStrekk(u, post.id, nesteId, null)
                }
                gjør(u)
              }}
            />
            <p className="hjelp">
              {(post.kartutdelingPlass ?? 'start') === 'midt'
                ? 'Dra håndtaket «kartutdeling» langs strekket for å flytte merket.'
                : 'Stiplet merking tegnes automatisk fra kartutdelinga til starttrekanten.'}
            </p>
          </>
        )
      })()}
      {post.kind === 'map-exchange' && (
        <p className="hjelp">
          Eget kartbyttepunkt — deler løypa i Del 1 (inn til byttet) og Del 2 (ut fra byttet).
          Bruk «Merket løype» (N) på strekket inn for merket løype til kartbytte.
        </p>
      )}
      {post.kind === 'normal' && (
        <>
          <p className="beskrivelse">
            {beskrivPost(utkast.event, post) || 'Ingen postbeskrivelse ennå'}
          </p>
          <DescriptionGrid
            descriptions={post.descriptions}
            forslag={forslag}
            hurtigtaster="forslag"
            onChange={(rad) => gjør(settBeskrivelse(utkast, post.id, rad))}
          />
          {løype && plass > 0 && plass < løype.controlIds.length - 1 && (() => {
            const nåBytte = løype.kartbytter?.find((k) => k.plass === plass)
            const verdi = !nåBytte ? 'ingen' : nåBytte.vending ? 'vending' : 'bytte'
            return (
              <>
                <Valgknapper
                  navn="Kartbytte"
                  verdi={verdi}
                  valg={[
                    ['ingen', 'Ingen'],
                    ['bytte', 'Kartbytte'],
                    ['vending', 'Kartvending ↻'],
                  ]}
                  onChange={(v) =>
                    gjør(
                      settKartbyttePåPost(utkast, løype.id, plass, {
                        aktiv: v !== 'ingen',
                        vending: v === 'vending',
                      }),
                    )
                  }
                />
                {nåBytte && (
                  <p className="hjelp">
                    {nåBytte.vending
                      ? 'Løypa deles her for kartvending (tosidig ark). Posten får trekant i ring på neste side.'
                      : 'Løypa deles i kartdeler her. Posten får trekant i ring som start på neste kart.'}
                  </p>
                )}
              </>
            )
          })()}
        </>
      )}

      {post.kind === 'normal' && antallLøyper > 0 && andrePoster.length > 0 && bytter && (
        <div className="felt">
          <label htmlFor="bytt-post-til">Erstatt med post i alle løyper</label>
          <select
            id="bytt-post-til"
            value={byttTil || andrePoster[0]!.id}
            onChange={(e) => setByttTil(e.target.value)}
          >
            {andrePoster.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code ?? '?'} — {beskrivPost(utkast.event, c) || 'uten beskrivelse'}
              </option>
            ))}
          </select>
          <label className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={slettEtterBytte}
              onChange={(e) => setSlettEtterBytte(e.target.checked)}
            />
            Slett post {post.code ?? ''} etter byttet
          </label>
          <div className="knapperad">
            <button onClick={() => setBytter(false)}>Avbryt</button>
            <button
              className="primar"
              onClick={() => {
                const målId = byttTil || andrePoster[0]!.id
                gjør(byttUtPost(utkast, post.id, målId, slettEtterBytte))
                setBytter(false)
                if (slettEtterBytte) onLukk()
              }}
            >
              Bytt ut
            </button>
          </div>
        </div>
      )}

      {løype && gjentar && valgtPlass && (
        <div className="felt">
          <label htmlFor="gjenta-etter">
            Ta med post {post.code ?? ''} en gang til i{' '}
            {gjentaVariant ? `${løype.name} ${gjentaVariant}` : løype.name}, etter
          </label>
          <select
            id="gjenta-etter"
            value={valgtPlass.etter}
            onChange={(e) => setGjentaEtter(Number(e.target.value))}
          >
            {plasser.map((p) => (
              <option key={p.etter} value={p.etter}>
                {p.tekst}
              </option>
            ))}
          </select>
          {erGaflet && !valgtVariant && (
            <p className="hjelp">
              Plassene er fra variant {gjentaVariant}. Velg en annen variant øverst for å sette
              posten inn i en bestemt grein eller sløyfe.
            </p>
          )}
          <div className="knapperad">
            <button onClick={() => setGjentar(false)}>Avbryt</button>
            <button
              className="primar"
              onClick={() => {
                gjør(taMedIgjen(utkast, løype.id, gjentaVariant, post.id, valgtPlass.etter))
                setGjentar(false)
                setGjentaEtter(null)
              }}
            >
              Sett inn
            </button>
          </div>
        </div>
      )}

      {løype && (post.kind === 'normal' || post.kind === 'start') && plass >= 0 && plass < (aktivLøype?.controlIds.length ?? 0) - 1 && (
        <div className="felt">
          {splitLedd?.gafling ? (
            <>
              {(() => {
                const g = splitLedd.gafling
                const fra = kodeFor(post.id)
                const til = kodeFor(løype.ledd?.find((l) => l.id === g.sluttLedd)?.postId)
                return (
                  <>
                    <label>
                      {g.type === 'sløyfe'
                        ? `Sommerfugl på ${fra} (${greiner.length} sløyfer)`
                        : `Gafling fra ${fra} til ${til} (${greiner.length} greiner)`}
                    </label>
                    <ul className="greinliste">
                      {greiner.map((gr) => (
                        <li key={gr.bokstav}>
                          <span className="greinliste-navn">{gr.bokstav}</span>
                          <span className="greinliste-poster">
                            {[fra, ...gr.poster.map(kodeFor), g.type === 'sløyfe' ? fra : til].join(' – ')}
                            {gr.poster.length === 0 && <em> (tom)</em>}
                          </span>
                          <button
                            onClick={() => onLeggIGrein({ slag: 'etter', ledd: gr.etter })}
                            title={`Sett ut poster i ${g.type === 'sløyfe' ? 'sløyfe' : 'grein'} ${gr.bokstav}: de kommer etter den siste som står der`}
                          >
                            Legg poster i {gr.bokstav}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="hjelp">
                      Trykk «Legg poster i …» og sett ut postene i kartet: de kommer i den{' '}
                      {g.type === 'sløyfe' ? 'sløyfa' : 'greina'}, i den rekkefølgen du trykker.
                      Postlista viser hele treet, med merket «Neste post kommer her».
                    </p>
                  </>
                )
              })()}
              <div className="knapperad">
                <button onClick={() => gjør(leggTilGrein(utkast, løype.id, splitLedd.id))}>
                  + {splitLedd.gafling.type === 'sløyfe' ? 'Sløyfe' : 'Grein'}
                </button>
                <button
                  className="fare"
                  onClick={() => {
                    gjør(fjernGafling(utkast, løype.id, splitLedd.id))
                    onVelgVariant(null)
                  }}
                >
                  Fjern {splitLedd.gafling.type === 'sløyfe' ? 'sommerfugl' : 'gafling'}
                </button>
              </div>
            </>
          ) : (
            <>
              <label>Gafling / sommerfugl fra denne posten</label>
              <div className="knapperad">
                <button
                  onClick={() => {
                    const neste = lagGafling(utkast, løype.id, plass, 'gafling', 2, variant)
                    gjør(neste)
                    const nyLøype = neste.event.courses.find((c) => c.id === løype.id)
                    const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                    if (nyVar.length >= 2) onVelgVariant(nyVar[1]!.kode)
                  }}
                  title="Del løypa i to parallelle greiner som samles på neste post"
                >
                  + Gafling (2 greiner)
                </button>
                {post.kind === 'normal' && (
                  <button
                    onClick={() => {
                      const neste = lagGafling(utkast, løype.id, plass, 'sløyfe', 2, variant)
                      gjør(neste)
                      const nyLøype = neste.event.courses.find((c) => c.id === løype.id)
                      const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                      if (nyVar.length >= 1) onVelgVariant(nyVar[0]!.kode)
                    }}
                    title="Legg to sløyfer (sommerfugl) som starter og slutter på denne posten"
                  >
                    + Sommerfugl (2 sløyfer)
                  </button>
                )}
                {kanDiamant && !diamant && (
                  <button
                    onClick={() => {
                      setDiamantFor(post.id)
                      setDiamantX('')
                      setDiamantY('')
                    }}
                    title="To varianter med de samme strekkene: fra denne posten til neste og tilbake, via to poster du velger"
                  >
                    + Diamant
                  </button>
                )}
              </div>
              {kanDiamant && diamant && (() => {
                const kodeFor = (id: string | undefined) =>
                  utkast.event.controls.find((c) => c.id === id)?.code ?? '?'
                const a = post.code ?? '?'
                const b = kodeFor(diamantSlutt)
                const valg = andrePoster.filter((c) => c.id !== diamantSlutt)
                const x = kodeFor(diamantX || undefined)
                const y = kodeFor(diamantY || undefined)
                const klar = Boolean(diamantX && diamantY && diamantX !== diamantY)
                return (
                  <div className="felt diamantvalg">
                    <p className="hjelp">
                      Diamant fra {a} til {b}: løperne tar {a}–{b}, {b}–X–{a} og {a}–Y–{b} i hver sin
                      rekkefølge, så begge variantene har de samme strekkene.
                    </p>
                    <label>
                      Posten fra {b} tilbake til {a} (X)
                      <select value={diamantX} onChange={(e) => setDiamantX(e.target.value)}>
                        <option value="">Velg post</option>
                        {valg.map((c) => (
                          <option key={c.id} value={c.id} disabled={c.id === diamantY}>
                            {c.code ?? c.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Posten fra {a} til {b} på den andre veien (Y)
                      <select value={diamantY} onChange={(e) => setDiamantY(e.target.value)}>
                        <option value="">Velg post</option>
                        {valg.map((c) => (
                          <option key={c.id} value={c.id} disabled={c.id === diamantX}>
                            {c.code ?? c.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    {klar && (
                      <p className="hjelp">
                        A: {a}–{b}–{x}–{a}–{y}–{b}
                        <br />
                        B: {a}–{y}–{b}–{x}–{a}–{b}
                      </p>
                    )}
                    <div className="knapperad">
                      <button onClick={() => setDiamantFor(null)}>Avbryt</button>
                      <button
                        className="primar"
                        disabled={!klar}
                        onClick={() => {
                          const neste = lagDiamant(utkast, løype!.id, plass, diamantX, diamantY, variant)
                          gjør(neste)
                          setDiamantFor(null)
                          const nyLøype = neste.event.courses.find((c) => c.id === løype!.id)
                          const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                          if (nyVar.length >= 1) onVelgVariant(nyVar[0]!.kode)
                        }}
                      >
                        Lag diamant
                      </button>
                    </div>
                  </div>
                )
              })()}
            </>
          )}
        </div>
      )}
      {løype && (post.kind === 'normal' || post.kind === 'start') && !erPoengløype(løype) && (
        plass < 0 ? (
          <p className="hjelp">
            {post.kind === 'start' ? 'Starten' : 'Posten'} er ikke med i{' '}
            {erGaflet && variant ? `${løype.name} ${variant}` : løype.name}. Trykk på den med «
            {post.kind === 'start' ? 'Sett start' : 'Sett post'}» for å ta den med, så kan du gafle fra
            den.
          </p>
        ) : plass === (aktivLøype?.controlIds.length ?? 0) - 1 ? (
          <p className="hjelp">
            En gafling går fra denne posten og møtes igjen på neste post i løypa. Sett ut neste post
            først, så kommer valget her.
          </p>
        ) : null
      )}
      {!løype && (post.kind === 'normal' || post.kind === 'start') && (
        <p className="hjelp">
          Velg en løype øverst for å gafle løypa eller lage en sommerfugl eller diamant fra denne posten.
        </p>
      )}

      <div className="knapperad løypelegger-postknapper">
        {løype && plass >= 0 && (
          <button
            onClick={() =>
              gjør(
                erGaflet && variant
                  ? fjernFraVariant(utkast, løype.id, variant, plass)
                  : fjernFraLøype(utkast, løype.id, plass),
              )
            }
          >
            Ta ut av {erGaflet && variant ? `${løype.name} ${variant}` : løype.name}
          </button>
        )}
        {løype?.nummerplass?.[post.id] && (
          <button
            onClick={() => gjør(settNummerplass(utkast, løype.id, post.id, null))}
            title="Nummeret flyttes tilbake dit det finner plass selv"
          >
            Nummeret tilbake
          </button>
        )}
        {løype && plass < 0 && (
          <button
            className="primar"
            onClick={() => gjør(settInnILøype(utkast, løype.id, post.id))}
          >
            Ta med i {løype.name}
          </button>
        )}
        {plasser.length > 0 && !gjentar && (
          <button
            onClick={() => setGjentar(true)}
            title="Sett posten inn i løypa en gang til, på en plass du velger"
          >
            Ta med en gang til …
          </button>
        )}
        {post.kind === 'normal' && antallLøyper > 0 && andrePoster.length > 0 && !bytter && (
          <button onClick={() => setBytter(true)} title="Bytt ut denne posten med en annen i alle løyper">
            Bytt ut …
          </button>
        )}
        <button
          className="fare"
          onClick={() => {
            if (!bekreftSlettPost(antallLøyper)) return
            gjør(slettPost(utkast, post.id))
            onLukk()
          }}
        >
          Slett posten
        </button>
      </div>
    </div>
  )
}

/** Panelet for layoutobjektet som er valgt. */
/** Standardbredden i millimeter når målestokken ikke er kjent: 60 m i 1:10 000. */
const STANDARD_KORRIDOR_MM = meterTilKartMm(STANDARD_KORRIDORBREDDE_M, 10000)

/** Valgene for en korridor: bredden, nordlinjene og kantlinja. */
function Korridorvalg({
  objekt,
  kartmålestokk,
  endre,
  onFortsett,
}: {
  objekt: Kartobjekt
  kartmålestokk: number
  endre: (felt: Partial<Kartobjekt>) => void
  onFortsett?: (ende: 'start' | 'slutt') => void
}) {
  const bredder = objekt.punkter.map((_, i) => korridorbredde(objekt, i, STANDARD_KORRIDOR_MM))
  const meter = bredder.map((b) => Math.round(kartMmTilMeter(b, kartmålestokk)))
  const lik = meter.every((m) => m === meter[0])
  const smalest = Math.min(...meter)
  const bredest = Math.max(...meter)
  const pensel = erPenselstrøk(objekt)
  return (
    <>
      <div className="felt">
        <label htmlFor="korridorbredde">{pensel ? 'Bredden på strøket (meter i terrenget)' : 'Bredde (meter i terrenget)'}</label>
        <input
          id="korridorbredde"
          type="number"
          min={5}
          max={2000}
          step={5}
          key={`${objekt.id}:${meter.join(',')}`}
          defaultValue={lik ? meter[0] : ''}
          placeholder={lik ? undefined : `${smalest}–${bredest}`}
          onBlur={(e) => {
            const m = Number(e.target.value)
            if (!(m > 0) || (lik && m === meter[0])) return
            const mm = Math.max(MINSTE_KORRIDORBREDDE, meterTilKartMm(m, kartmålestokk))
            endre({ bredder: objekt.punkter.map(() => mm) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </div>
      {pensel ? (
        <p className="hjelp">
          Skrapt fram med skrapepenselen (S). Skrap videre med den, eller visk ut med Alt (⌥)
          holdt nede. Alt utenfor det som er skrapt fram og korridorene i løypa, blir hvitt på arket.
        </p>
      ) : (
      <p className="hjelp">
        {lik
          ? 'Samme bredde hele veien.'
          : `Bredden varierer fra ${smalest} til ${bredest} m. Et tall her setter alle punktene likt.`}{' '}
        Dra i knottene på kanten av korridoren for å gjøre den smalere eller bredere ved ett
        punkt. Alt utenfor korridorene i løypa blir hvitt på arket.
      </p>
      )}
      {!pensel && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={!objekt.kantet}
            onChange={(e) => endre({ kantet: e.target.checked ? undefined : true })}
          />
          Myke svinger (Bézier-kurve gjennom punktene)
        </label>
      )}
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.utenStrekk ?? false}
          onChange={(e) => endre({ utenStrekk: e.target.checked || undefined })}
        />
        Ingen streker mellom postene på arket
      </label>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.nordlinjer ?? false}
          onChange={(e) => endre({ nordlinjer: e.target.checked || undefined })}
        />
        Nordlinjer i det hvite langs korridoren
      </label>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.linje !== undefined}
          onChange={(e) =>
            endre(
              e.target.checked
                ? { linje: { slag: 'single', bredde: 0.18 }, farge: 'black' }
                : { linje: undefined, farge: undefined },
            )
          }
        />
        Strek langs kanten
      </label>
      {objekt.linje && (
        <div className="strekvalg">
          <Fargevelger farge={objekt.farge ?? 'black'} onChange={(farge) => endre({ farge })} />
          <label className="strekvalg-bredde">
            <span>Strek</span>
            <select
              aria-label="Tykkelse på streken langs kanten"
              value={objekt.linje.bredde}
              onChange={(e) => endre({ linje: { ...objekt.linje!, bredde: Number(e.target.value) } })}
            >
              {(BREDDER.includes(objekt.linje.bredde) ? BREDDER : [...BREDDER, objekt.linje.bredde].sort((a, b) => a - b)).map(
                (b) => (
                  <option key={b} value={b}>
                    {b.toLocaleString('nb')} mm
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
      )}
      {onFortsett && (
        <div className="knapperad">
          <button type="button" onClick={() => onFortsett('start')}>
            Fortsett fra starten
          </button>
          <button type="button" onClick={() => onFortsett('slutt')}>
            Fortsett fra slutten
          </button>
        </div>
      )}
    </>
  )
}

/**
 * Bredden og høyden på en kartform, i millimeter på arket. Formen strekkes om
 * midten sin, så den kan gjøres smalere eller høyere uten å flytte seg.
 */
function Kartformmål({
  objekt,
  tilKartMm,
  onEndre,
}: {
  objekt: Kartobjekt
  /** Kartmillimeter per millimeter på arket. */
  tilKartMm: number
  onEndre: (felt: Partial<Kartobjekt>) => void
}) {
  const mål = kartformstørrelse(objekt.punkter)
  if (!mål) return null
  const felt = (navn: string, verdi: number, sett: (mm: number) => Punkt[]) => {
    const vist = Math.round((verdi / tilKartMm) * 10) / 10
    return (
      <div className="felt">
        <label htmlFor={`kartform-${navn}`}>{navn} (mm)</label>
        <input
          id={`kartform-${navn}`}
          key={`${objekt.id}:${vist}`}
          type="number"
          min={1}
          step={1}
          defaultValue={vist}
          onBlur={(e) => {
            const mm = Number(e.target.value)
            if (mm > 0 && mm !== vist) onEndre({ punkter: sett(mm * tilKartMm) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </div>
    )
  }
  return (
    <>
      <div className="løypelegger-tall">
        {felt('Bredde', mål.bredde, (b) => hullMedMål(objekt.punkter, b, mål.høyde))}
        {felt('Høyde', mål.høyde, (h) => hullMedMål(objekt.punkter, mål.bredde, h))}
      </div>
      <p className="hjelp">
        Dra i hjørnene for å endre størrelsen, og i kantene for bare bredden eller høyden. Shift lar hjørnet gå fritt.
      </p>
    </>
  )
}

function Objektpanel({
  objekt,
  løype,
  antallDeler,
  utkast,
  gjør,
  ytterkant,
  tilKartMm,
  kartmålestokk,
  raderPerKolonne,
  synlige,
  onLukk,
  velgFlere,
  onVelgFlere,
  onFortsett,
}: {
  objekt: Kartobjekt
  løype: EventData['courses'][number] | null
  antallDeler: number
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  ytterkant: (ring: Punkt[]) => Boks
  /** Kartmillimeter per millimeter på arket. */
  tilKartMm: number
  /** Kartets målestokk, til bredden på en korridor i meter. */
  kartmålestokk: number
  raderPerKolonne: (kolonner: number) => number
  /** Id-ene til objektene på arket som vises: naboene «Fram» og «Bak» flytter forbi. */
  synlige: readonly string[]
  onLukk: () => void
  /** Om «Velg flere» er på. */
  velgFlere: boolean
  onVelgFlere: () => void
  onFortsett?: (ende: 'start' | 'slutt') => void
}) {
  const endre = (felt: Partial<Kartobjekt>) => gjør(endreObjekt(utkast, objekt.id, felt))
  const harStrek = objekt.art === 'linje' || objekt.art === 'ramme' || objekt.art === 'ellipse'
  const linje = objekt.linje ?? { slag: 'single' as const, bredde: 0.35 }
  const hull = objekt.art === 'whiteout' ? nøkkelhull(objekt.punkter) : null
  const lag = tegnelag(objekt)
  const fram = useMemo(
    () => flyttObjektILaget(utkast, synlige, objekt.id, 'fram'),
    [utkast, synlige, objekt.id],
  )
  const bak = useMemo(
    () => flyttObjektILaget(utkast, synlige, objekt.id, 'bak'),
    [utkast, synlige, objekt.id],
  )

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{objektnavn(objekt)}</span>
        <span className="panel-rolle">
{løypeplassering(objekt.løyper)}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      {objekt.art === 'tekst' && (
        <>
          <div className="felt">
            <label htmlFor="objekttekst">Tekst</label>
            <textarea
              id="objekttekst"
              key={`${objekt.id}:${objekt.tekst ?? ''}`}
              rows={2}
              defaultValue={objekt.tekst ?? ''}
              onBlur={(e) => {
                if (e.target.value !== (objekt.tekst ?? '')) endre({ tekst: e.target.value })
              }}
            />
            <div className="knapperad" aria-label="Sett inn plassholder">
              {TEKSTMAKROER.map((m) => (
                <button
                  key={m.makro}
                  type="button"
                  title={`Sett inn ${m.makro}`}
                  onClick={() =>
                    endre({
                      tekst: objekt.tekst ? `${objekt.tekst} ${m.makro}` : m.makro,
                    })
                  }
                >
                  <Plus aria-hidden="true" /> {m.navn}
                </button>
              ))}
            </div>
            {(objekt.tekst ?? '').includes('\n') && (
              <p className="hjelp">
                Purple Pen kan ikke vise linjeskift, så hver linje blir et eget
                tekstobjekt når løypefila lagres.
              </p>
            )}
          </div>
          <div className="felt">
            <label htmlFor="objektfont">Skrifttype</label>
            <select
              id="objektfont"
              value={objekt.skrift?.navn ?? 'Arial'}
              onChange={(e) =>
                endre({
                  skrift: { fet: false, kursiv: false, ...objekt.skrift, navn: e.target.value },
                })
              }
            >
              {[
                ...new Set([
                  'Arial',
                  'Helvetica',
                  'Times New Roman',
                  'Georgia',
                  'Courier New',
                  ...(objekt.skrift?.navn ? [objekt.skrift.navn] : []),
                ]),
              ].map((navn) => (
                <option key={navn} value={navn}>
                  {navn}
                </option>
              ))}
            </select>
          </div>
          <div className="løypelegger-tall">
            <div className="felt">
              <label htmlFor="objektskrift">Skrifthøyde (mm)</label>
              <Skrifthøyde
                key={objekt.id}
                høyde={objekt.skrift?.høyde}
                onChange={(høyde) => {
                  const skrift = { navn: 'Arial', fet: false, kursiv: false, ...objekt.skrift }
                  if (høyde) skrift.høyde = høyde
                  else delete skrift.høyde
                  endre({ skrift })
                }}
              />
            </div>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.fet ?? false}
                onChange={(e) =>
                  endre({
                    skrift: { navn: 'Arial', kursiv: false, ...objekt.skrift, fet: e.target.checked },
                  })
                }
              />
              Fet
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.kursiv ?? false}
                onChange={(e) =>
                  endre({
                    skrift: { navn: 'Arial', fet: false, ...objekt.skrift, kursiv: e.target.checked },
                  })
                }
              />
              Kursiv
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.hvitBunn ?? false}
                onChange={(e) => endre({ hvitBunn: e.target.checked || undefined })}
              />
              Hvit bunn
            </label>
          </div>
        </>
      )}

      {harStrek && (
        <Strekvalg
          stil={{
            farge: objekt.farge ?? 'purple',
            bredde: linje.bredde,
            slag: linje.slag,
            mellomrom: linje.mellomrom,
            hjørne: linje.hjørne,
          }}
          visHjørne={objekt.art === 'ramme'}
          onChange={(stil) =>
            endre({
              farge: stil.farge,
              linje: {
                ...linje,
                ...strekFra(stil),
                ...(objekt.art === 'ramme' ? { hjørne: stil.hjørne ?? 0 } : {}),
              },
            })
          }
        />
      )}

      {objekt.art === 'tekst' && (
        <Fargevelger farge={objekt.farge ?? 'purple'} onChange={(farge) => endre({ farge })} />
      )}

      {objekt.art === 'whiteout' && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={hull !== null}
            onChange={(e) =>
              endre({
                punkter: e.target.checked
                  ? hvittUtenfor(objekt.punkter, ytterkant(objekt.punkter))
                  : (hull?.indre ?? objekt.punkter),
              })
            }
          />
          Dekk alt utenfor området
        </label>
      )}
      {hull && (
        <Valgknapper<'størrelse' | 'punkter'>
          navn="Dra i"
          verdi={objekt.kartform ? 'størrelse' : 'punkter'}
          valg={[
            ['størrelse', 'Størrelsen'],
            ['punkter', 'Punktene'],
          ]}
          onChange={(v) => endre({ kartform: v === 'størrelse' ? true : undefined })}
        />
      )}
      {hull && objekt.kartform && <Kartformmål objekt={objekt} tilKartMm={tilKartMm} onEndre={endre} />}
      {objekt.art === 'whiteout' && (
        <label className="løypelegger-kryss" data-omvisning="hvitt-nordlinjer">
          <input
            type="checkbox"
            checked={objekt.nordlinjer ?? false}
            onChange={(e) => endre({ nordlinjer: e.target.checked || undefined })}
          />
          Slipp nordlinjene gjennom
        </label>
      )}

      {objekt.art === 'korridor' && (
        <Korridorvalg
          objekt={objekt}
          kartmålestokk={kartmålestokk}
          endre={endre}
          onFortsett={onFortsett}
        />
      )}
      {objekt.art === 'linje' && onFortsett && (
        <div className="knapperad">
          <button type="button" onClick={() => onFortsett('start')}>
            Fortsett fra starten
          </button>
          <button type="button" onClick={() => onFortsett('slutt')}>
            Fortsett fra slutten
          </button>
        </div>
      )}

      {objekt.art === 'bilde' && <p className="hjelp">{objekt.tekst}</p>}
      {objekt.art === 'bilde' && objekt.bilde && (
        <TilLogobanken objekt={objekt} />
      )}
      {objekt.art === 'beskrivelse' && (
        <Radhøyde
          objekt={objekt}
          tilKartMm={tilKartMm}
          raderPerKolonne={raderPerKolonne}
          endre={endre}
        />
      )}

      <Løypevalg
        løyper={objekt.løyper}
        alleLøyper={utkast.event.courses}
        medAllePoster
        onChange={(løyper) =>
          gjør(
            endreObjekt(utkast, objekt.id, (o) => {
              const ny = { ...o }
              if (løyper) ny.løyper = løyper
              else delete ny.løyper
              return ny
            }),
          )
        }
      />
      {løype && antallDeler > 1 && (!objekt.løyper || objekt.løyper.includes(løype.id)) && (
        <Delvalg
          løype={løype}
          antallDeler={antallDeler}
          deler={objekt.deler}
          onChange={(deler) =>
            gjør(
              endreObjekt(utkast, objekt.id, (o) => {
                const ny = { ...o }
                if (!ny.løyper) ny.løyper = utkast.event.courses.map((c) => c.id)
                if (deler) ny.deler = deler
                else delete ny.deler
                return ny
              }),
            )
          }
        />
      )}

      {lag.nøkkel !== 'hvitt' && (fram !== utkast || bak !== utkast) && (
        <div className="felt">
          <label>Rekkefølge · {lag.navn}</label>
          <div className="knapperad">
            <button disabled={fram === utkast} onClick={() => gjør(fram)} title="Legg over neste objekt i samme lag">
              <ArrowUp aria-hidden="true" /> Fram
            </button>
            <button disabled={bak === utkast} onClick={() => gjør(bak)} title="Legg under forrige objekt i samme lag">
              <ArrowDown aria-hidden="true" /> Bak
            </button>
          </div>
        </div>
      )}

      <div className="knapperad løypelegger-postknapper">
        <button
          aria-pressed={velgFlere}
          onClick={onVelgFlere}
          title="Trykk på flere objekter for å flytte dem sammen (eller hold ⇧ eller ⌘ og klikk)"
        >
          Velg flere
        </button>
        <button
          className="fare"
          onClick={() => {
            gjør(slettObjekt(utkast, objekt.id))
            onLukk()
          }}
        >
          Slett
        </button>
      </div>
    </div>
  )
}

/** Radhøydene postbeskrivelsen kan få med ett trykk, i mm på arket. */
const RADHØYDER = [5, 6, 7, 8]

/**
 * Høyden på radene i postbeskrivelsen, i millimeter på arket. Ruta er
 * kvadratisk, så høyden er også bredden på hver kolonne. IOF anbefaler
 * 5–7 mm; 6 mm er det vanlige.
 */
function Radhøyde({
  objekt,
  tilKartMm,
  raderPerKolonne,
  endre,
}: {
  objekt: Kartobjekt
  tilKartMm: number
  raderPerKolonne: (kolonner: number) => number
  endre: (felt: Partial<Kartobjekt>) => void
}) {
  const [hjørne, annet] = objekt.punkter as [Punkt, Punkt]
  const mm = Math.round((Math.hypot(annet.x - hjørne.x, annet.y - hjørne.y) / tilKartMm) * 10) / 10
  const kolonner = Math.min(3, Math.max(1, objekt.kolonner ?? 1))
  const rader = raderPerKolonne(kolonner)
  const sett = (ny: number) => {
    if (!(ny > 0) || ny === mm) return
    endre({ punkter: [hjørne, { x: hjørne.x + ny * tilKartMm, y: hjørne.y }] })
  }
  return (
    <>
      <div className="felt">
        <label htmlFor="radhoyde">Radhøyde (mm på arket)</label>
        <input
          id="radhoyde"
          key={`${objekt.id}-${mm}`}
          type="number"
          min={2}
          max={20}
          step={0.5}
          defaultValue={mm}
          onBlur={(e) => sett(Number(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') sett(Number(e.currentTarget.value))
          }}
        />
      </div>
      <div className="knapperad">
        {RADHØYDER.map((h) => (
          <button key={h} aria-pressed={mm === h} onClick={() => sett(h)}>
            {h} mm
          </button>
        ))}
      </div>
      <Valgknapper
        navn="Kolonner"
        verdi={String(kolonner)}
        valg={[
          ['1', '1'],
          ['2', '2'],
          ['3', '3'],
        ]}
        onChange={(v) => {
          const n = Number(v)
          endre({ kolonner: n > 1 ? n : undefined })
        }}
      />
      <p className="hjelp">
        {kolonner === 1
          ? `1 kolonne (${rader} rader). Dra i «kolonner» på høyre kant for å dele i 2 eller 3 kolonner, eller i «størrelse» for rutestørrelsen.`
          : `${kolonner} kolonner (opptil ${rader} rader per kolonne). Dra i «kolonner» på høyre kant for å justere, eller i «størrelse» for rutestørrelsen.`}
      </p>
    </>
  )
}

/** Panelet for påtrykket som er valgt: et forbudt område, eller annet påtrykk. */
/**
 * Hvilke løyper et layoutobjekt eller symbol står i: «Alle løyper» (også de
 * som legges til senere) eller et utvalg, med én avkrysning per løype.
 */
function Løypevalg({
  løyper,
  alleLøyper,
  medAllePoster = false,
  onChange,
}: {
  løyper: string[] | undefined
  alleLøyper: EventData['courses']
  /**
   * Om «Alle poster» kan krysses av som en løype. Layoutobjekter kan høre til
   * den alene, som postbeskrivelsen for alle postene; påtrykk vises alltid der.
   */
  medAllePoster?: boolean
  onChange: (løyper: string[] | undefined) => void
}) {
  if (alleLøyper.length === 0) return null
  const alle = !løyper || løyper.length === 0
  const valg = [
    ...(medAllePoster ? [{ id: ALLE_POSTER, name: 'Alle poster' }] : []),
    ...alleLøyper.map((l) => ({ id: l.id, name: l.name })),
  ]
  const ider = valg.map((l) => l.id)
  const valgt = (id: string) => alle || løyper!.includes(id)
  const antallValgt = ider.filter(valgt).length

  return (
    <fieldset className="løypevalg">
      <legend>Vis i løypene</legend>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={alle}
          onChange={(e) => onChange(e.target.checked ? undefined : ider)}
        />
        Alle løyper, også nye
      </label>
      <div className="løypevalg-liste">
        {valg.map((l) => (
          <label key={l.id} className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={valgt(l.id)}
              disabled={valgt(l.id) && antallValgt === 1}
              onChange={(e) => onChange(velgLøype(løyper, ider, l.id, e.target.checked))}
            />
            {l.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Hvilke kartdeler av en flerdelt løype et objekt eller symbol vises på. */
function Delvalg({
  løype,
  antallDeler,
  deler,
  onChange,
}: {
  løype: EventData['courses'][number]
  antallDeler: number
  deler: Record<string, number[]> | undefined
  onChange: (deler: Record<string, number[]> | undefined) => void
}) {
  const mine = deler?.[løype.id]
  const alle = !mine || mine.length === 0
  const valgt = (d: number) => alle || mine.includes(d)
  const antallValgt = alle ? antallDeler : mine.length

  return (
    <fieldset className="løypevalg">
      <legend>Kartdeler i {løype.name}</legend>
      <div className="løypevalg-liste">
        {Array.from({ length: antallDeler }, (_, d) => (
          <label key={d} className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={valgt(d)}
              disabled={valgt(d) && antallValgt === 1}
              onChange={(e) => onChange(velgDel(deler, løype.id, antallDeler, d, e.target.checked))}
            />
            Del {d + 1}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Dreier et kryssingspunkt. Symbolet er likt begge veier, så en halv runde er
 * alt som trengs; 0° er et gjerde som går øst–vest på kartet.
 */
function Retningsvalg({ verdi, onChange }: { verdi: number; onChange: (v: number) => void }) {
  const [dratt, setDratt] = useState<number | null>(null)
  const nå = dratt ?? Math.round(((verdi % 180) + 180) % 180)
  return (
    <div className="felt">
      <label htmlFor="retning">Retning langs gjerdet eller grensa: {nå}°</label>
      <input
        id="retning"
        type="range"
        min={0}
        max={179}
        step={1}
        value={nå}
        onChange={(e) => setDratt(Number(e.target.value))}
        // Ett angresteg per drag, ikke ett per grad.
        onPointerUp={() => {
          if (dratt !== null) onChange(dratt)
          setDratt(null)
        }}
        onKeyUp={() => {
          if (dratt !== null) onChange(dratt)
          setDratt(null)
        }}
      />
    </div>
  )
}

/** Panelet når flere layoutobjekter er valgt sammen. */
/**
 * Skrifthøyden på et tekstobjekt. Endringen vises i kartet med en gang
 * (pilene og hvert tall som skrives), ikke først når feltet forlates. Feltet
 * holder det som står i det, så et halvskrevet tall ikke byttes ut, og tar
 * imot verdien utenfra når den endres der (angre).
 */
function Skrifthøyde({
  høyde,
  onChange,
}: {
  høyde: number | undefined
  onChange: (høyde: number | undefined) => void
}) {
  const [tekst, setTekst] = useState(høyde == null ? '' : String(høyde))
  const sist = useRef(høyde)
  if (sist.current !== høyde) {
    sist.current = høyde
    if ((Number(tekst) || undefined) !== høyde) setTekst(høyde == null ? '' : String(høyde))
  }
  return (
    <input
      id="objektskrift"
      type="number"
      min={1}
      step={0.5}
      value={tekst}
      placeholder="fyller boksen"
      onChange={(e) => {
        setTekst(e.target.value)
        const ny = Number(e.target.value) || undefined
        // Et tall under 1 mm er som regel bare starten på et som skrives.
        if (ny != null && ny < 1) return
        if (ny !== høyde) {
          sist.current = ny
          onChange(ny)
        }
      }}
      onBlur={() => setTekst(høyde == null ? '' : String(høyde))}
    />
  )
}

export function Flervalgpanel({
  antall,
  arter,
  velgFlere,
  onVelgFlere,
  onSlett,
  onLukk,
}: {
  antall: number
  /** Hva som er valgt, med navn, f.eks. «2 tekster»-aktige oppføringer. */
  arter: string[]
  velgFlere: boolean
  onVelgFlere: () => void
  onSlett: () => void
  onLukk: () => void
}) {
  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{antall} objekter valgt</span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Fjern valget">
          <X aria-hidden="true" />
        </button>
      </div>
      {arter.length > 0 && <p className="hjelp">{arter.join(', ')}</p>}
      <p className="hjelp">
        Dra i «flytt» for å flytte dem sammen. Trykk på et objekt med «Velg flere» på
        (eller ⇧/⌘-klikk) for å ta det med eller ut av valget. I Utskrift kan du også dra
        en ramme i kartet (med ⇧ eller «Velg flere») for å ta med alt inni den.
      </p>
      <div className="knapperad løypelegger-postknapper">
        <button aria-pressed={velgFlere} onClick={onVelgFlere}>
          Velg flere
        </button>
        <button onClick={onLukk}>Fjern valg</button>
        <button className="fare" onClick={onSlett}>
          Slett {antall}
        </button>
      </div>
    </div>
  )
}

/** Meter som «3,8 km», eller «850 m» under en kilometer. */
function kmTekst(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`
}

/**
 * Lengdene løypa får med kuttingene: hver farge for seg (alle kuttene i den
 * fargen er én kortere løype) og fargene i kombinasjon. Plassholderen bak
 * hver rad skriver lengden på arket; et trykk kopierer den.
 */
function Kuttlengder({ oversikt, valgt }: { oversikt: Kuttoversikt; valgt: string }) {
  const [kopiert, setKopiert] = useState<string | null>(null)
  const kopier = async (makro: string) => {
    try {
      await navigator.clipboard.writeText(makro)
      setKopiert(makro)
    } catch {
      setKopiert(null)
    }
  }
  const rader = [
    ...oversikt.grupper.map((g) => ({
      farger: [g.farge],
      navn: g.navn,
      lengdeM: g.lengdeM,
      spartM: g.spartM,
      antall: g.kutt.length,
    })),
    ...oversikt.kombinasjoner.map((k) => ({ ...k, antall: 0 })),
  ]
  return (
    <div className="kuttlengder">
      <table>
        <caption>Lengder med kutting</caption>
        <tbody>
          <tr>
            <th scope="row">Uten kutting</th>
            <td className="tall">{kmTekst(oversikt.helM)}</td>
            <td />
            <td />
          </tr>
          {rader.map((r) => {
            const makro = kuttmakro(r.navn, r.farger)
            return (
              <tr
                key={r.farger.join('|')}
                className={r.farger.length === 1 && r.farger[0] === valgt ? 'valgt' : undefined}
              >
                <th scope="row">
                  <span className="kuttprikker" aria-hidden="true">
                    {r.farger.map((f) => (
                      <span key={f} style={{ background: objektfarge(f) }} />
                    ))}
                  </span>
                  {r.navn}
                  {r.antall > 1 ? ` (${r.antall} kutt)` : ''}
                </th>
                {r.lengdeM === null ? (
                  <td colSpan={2} className="advarsel">
                    Overlapper
                  </td>
                ) : (
                  <>
                    <td className="tall">{kmTekst(r.lengdeM)}</td>
                    <td className="tall spart">−{kmTekst(r.spartM)}</td>
                  </>
                )}
                <td>
                  {r.lengdeM !== null && (
                    <button
                      type="button"
                      className="lenkeknapp"
                      title={`Kopier ${makro}, og lim den inn i en tekst i Utskrift`}
                      onClick={() => void kopier(makro)}
                    >
                      <code>{kopiert === makro ? 'Kopiert' : makro}</code>
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {rader.some((r) => r.lengdeM === null) && (
        <p className="hjelp">
          «Overlapper»: to kutt går over noe av den samme løypa, så ingen kan løpe dem sammen.
        </p>
      )}
      {oversikt.grupper.length > 5 && (
        <p className="hjelp">Kombinasjonene er bare regnet for de fem første fargene.</p>
      )}
      {oversikt.uregnet > 0 && (
        <p className="hjelp">
          {oversikt.uregnet === 1 ? 'Ett kutt' : `${oversikt.uregnet} kutt`} har ikke begge endene i
          en post i løypa og er ikke regnet med.
        </p>
      )}
      <p className="hjelp">
        Kuttene i samme farge er én kortere løype. Trykk på plassholderen for å kopiere den, og lim
        den inn i en tekst i Utskrift for å skrive lengden på arket.
      </p>
    </div>
  )
}

function Symbolpanel({
  symbol,
  løype,
  antallDeler,
  utkast,
  gjør,
  onLukk,
  velgFlere,
  onVelgFlere,
  onFortsett,
  kutt,
  kuttlengder,
}: {
  symbol: Kartsymbol
  løype: EventData['courses'][number] | null
  antallDeler: number
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
  /** Om «Velg flere» er på. */
  velgFlere: boolean
  onVelgFlere: () => void
  onFortsett?: (ende: 'start' | 'slutt') => void
  /** For et kutt: postene det går mellom og lengden, når begge endene står i en post i løypa. */
  kutt?: Kuttinfo | null
  /** Lengdene med kuttingene i løypa, per farge og i kombinasjon. */
  kuttlengder?: Kuttoversikt | null
}) {
  const id = symbol.id!
  const postnavn = (c: Control) =>
    c.kind === 'start' ? 'starten' : c.kind === 'finish' ? 'målet' : `post ${c.code ?? ''}`.trim()
  const alle = !symbol.løyper || symbol.løyper.length === 0

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{SYMBOLNAVN[symbol.art]}</span>
        <span className="panel-rolle">
          {alle
            ? 'i alle løyper'
            : symbol.løyper!.length === 1
              ? 'i 1 løype'
              : `i ${symbol.løyper!.length} løyper`}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      {symbol.art === 'kutt' && (
        <>
          {kutt ? (
            <>
            <p className="hjelp">
              Fra {postnavn(kutt.fra.post)} til {postnavn(kutt.til.post)}
              {kutt.hopperOver.length > 0
                ? `, forbi ${kutt.hopperOver.length === 1 ? postnavn(kutt.hopperOver[0]!) : `${kutt.hopperOver.length} poster`}`
                : ''}
              . Linja er {kutt.lengdeM} m.
            </p>
            {kuttlengder && <Kuttlengder oversikt={kuttlengder} valgt={kuttfarge(symbol)} />}
            </>
          ) : (
            <p className="hjelp">
              Begge endene av kuttingen bør stå i en post i løypa, så linja stopper ved ringen
              og lengden kan regnes ut.
            </p>
          )}
          <div className="felt">
            <span>Farge</span>
            <Fargevelger
              farge={kuttfarge(symbol)}
              onChange={(farge) =>
                gjør(
                  endreSymbol(utkast, id, (s) => {
                    const ny = { ...s }
                    if (farge === KUTTFARGE) delete ny.farge
                    else ny.farge = farge
                    return ny
                  }),
                )
              }
            />
          </div>
        </>
      )}
      {symbol.art === 'kryssingspunkt' && (
        <Retningsvalg
          verdi={symbol.vinkel ?? 0}
          onChange={(vinkel) => gjør(endreSymbol(utkast, id, { vinkel }))}
        />
      )}
      {onFortsett && (
        <div className="knapperad">
          <button type="button" onClick={() => onFortsett('start')}>
            Fortsett fra starten
          </button>
          <button type="button" onClick={() => onFortsett('slutt')}>
            Fortsett fra slutten
          </button>
        </div>
      )}
      {erOmråde(symbol) && (
        <>
          <Valgknapper
            navn="Område"
            verdi={symbol.art as Områdeart}
            valg={Object.entries(OMRÅDENAVN).map(
              ([art, navn]) => [art as Områdeart, navn.replace(/ område$/, '')] as [Områdeart, string],
            )}
            onChange={(art) => gjør(endreSymbol(utkast, id, { art }))}
          />
          <p className="hjelp">
            Forbudt område skraveres begge veier, farlig område én vei, og midlertidig stengt
            område (fortau, kafé, telt) får tett krysskravur med kantlinje.
          </p>
        </>
      )}

      <Løypevalg
        løyper={symbol.løyper}
        alleLøyper={utkast.event.courses}
        onChange={(løyper) =>
          gjør(
            endreSymbol(utkast, id, (s) => {
              const ny = { ...s }
              if (løyper) ny.løyper = løyper
              else delete ny.løyper
              return ny
            }),
          )
        }
      />
      {løype && antallDeler > 1 && (!symbol.løyper || symbol.løyper.includes(løype.id)) && (
        <Delvalg
          løype={løype}
          antallDeler={antallDeler}
          deler={symbol.deler}
          onChange={(deler) =>
            gjør(
              endreSymbol(utkast, id, (s) => {
                const ny = { ...s }
                if (!ny.løyper) ny.løyper = utkast.event.courses.map((c) => c.id)
                if (deler) ny.deler = deler
                else delete ny.deler
                return ny
              }),
            )
          }
        />
      )}

      <div className="knapperad løypelegger-postknapper">
        <button
          aria-pressed={velgFlere}
          onClick={onVelgFlere}
          title="Trykk på flere objekter for å flytte dem sammen (eller hold ⇧ eller ⌘ og klikk)"
        >
          Velg flere
        </button>
        <button
          className="fare"
          onClick={() => {
            gjør(slettSymbol(utkast, id))
            onLukk()
          }}
        >
          Slett
        </button>
      </div>
    </div>
  )
}

/** Postene arrangementet har, og løypene som er bygd av dem. */
function AllePoster({
  event,
  antallLøyper,
  valgtId,
  register,
  registerFilter,
  onRegisterFilter,
  onVelg,
  onNyLøype,
  onÅpneLøype,
  onNyttNavn,
  onDupliser,
  onSlett,
  onFlytt,
  onOmnummerer,
  onSlettUbrukte,
}: {
  event: EventData
  antallLøyper: Map<string, number>
  valgtId: string | null
  register?: Postregister | null
  registerFilter: Registerfilter
  onRegisterFilter: (f: Registerfilter) => void
  onVelg: (id: string) => void
  onNyLøype: () => void
  onÅpneLøype: (id: string) => void
  onNyttNavn: (id: string) => void
  onDupliser: (id: string) => void
  onSlett: (id: string) => void
  onFlytt: (id: string, steg: -1 | 1) => void
  onOmnummerer: () => void
  onSlettUbrukte: () => void
}) {
  const poster = useMemo(() => {
    const orden = { start: 0, 'map-issue': 0, normal: 1, 'crossing-point': 2, 'map-exchange': 2, finish: 3 }
    return [...event.controls].sort(
      (a, b) =>
        orden[a.kind] - orden[b.kind] ||
        (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }),
    )
  }, [event])
  const ubrukte = useMemo(() => ubruktePoster(event), [event])
  const antallVanlige = event.controls.filter((c) => c.kind === 'normal').length

  return (
    <>
      <h2 className="gruppe-tittel">Løyper</h2>
      {event.courses.map((l, i) => (
        <div key={l.id} className="rad løypelegger-rad">
          <button className="løypelegger-post" onClick={() => onÅpneLøype(l.id)}>
            <span className="tekst">
              {l.name}
              <small>
                {l.controlIds.length === 0
                  ? 'Ingen poster ennå'
                  : `${(l.lengthM / 1000).toFixed(1)} km · ${antallPoster(event, l.controlIds)} poster`}
                {l.undertittel ? ` · ${l.undertittel}` : ''}
              </small>
            </span>
          </button>
          <button
            onClick={() => onFlytt(l.id, -1)}
            disabled={i === 0}
            aria-label={`Flytt ${l.name} opp i løypelista`}
            title="Flytt opp"
          >
            <ArrowUp aria-hidden="true" />
          </button>
          <button
            onClick={() => onFlytt(l.id, 1)}
            disabled={i === event.courses.length - 1}
            aria-label={`Flytt ${l.name} ned i løypelista`}
            title="Flytt ned"
          >
            <ArrowDown aria-hidden="true" />
          </button>
          <button
            onClick={() => onNyttNavn(l.id)}
            aria-label={`Gi ${l.name} nytt navn`}
            title="Gi nytt navn"
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            onClick={() => onDupliser(l.id)}
            aria-label={`Dupliser ${l.name}`}
            title="Dupliser"
          >
            <Copy aria-hidden="true" />
          </button>
          {/* Ordet framfor et kryss: krysset betyr «lukk» i panelene rett over,
              og skal ikke også kunne slette en løype. */}
          <button
            className="med-tekst"
            onClick={() => onSlett(l.id)}
            aria-label={`Slett ${l.name}`}
            title="Slett løypa"
          >
            <Trash2 aria-hidden="true" /> Slett
          </button>
        </div>
      ))}
      <button className="rad løypelegger-ny" onClick={onNyLøype}>
        <Plus aria-hidden="true" /> Ny løype
      </button>

      <h2 className="gruppe-tittel">Poster ({event.controls.length})</h2>
      {register && harRegistervalg(register) && (() => {
        const valg = registerValg(register)
        const ledige = filtrerteLedige(
          register,
          event.controls.map((c) => c.code),
          registerFilter,
        )
        return (
          <div className="løypelegger-registerfilter" aria-label="Utstyrsfilter for postkoder">
            {valg.pakker.length > 0 && (
              <label className="felt">
                <span>Postpakke</span>
                <select
                  value={registerFilter.pakkeId ?? ''}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, pakkeId: e.target.value || null })
                  }
                >
                  <option value="">Alle pakker</option>
                  {valg.pakker.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sti ?? p.navn}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {valg.typer.length > 1 && (
              <label className="felt">
                <span>Posttype</span>
                <select
                  value={registerFilter.type ?? ''}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, type: e.target.value || null })
                  }
                >
                  <option value="">Alle typer</option>
                  {valg.typer.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {valg.harSatAv && (
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={Boolean(registerFilter.bareSatAv)}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, bareSatAv: e.target.checked })
                  }
                />
                Kun satt av til løpet
              </label>
            )}
            <p className="hjelp">
              {ledige.length > 0
                ? `${ledige.length} ledige i utvalget (neste: ${ledige[0]})`
                : 'Ingen ledige koder i valgt utvalg — faller tilbake på resten av registeret.'}
            </p>
          </div>
        )
      })()}
      {(antallVanlige > 0 || (ubrukte.length > 0 && event.courses.length > 0)) && (
        <div className="knapperad løypelegger-postverktoy">
          {antallVanlige > 0 && (
            <button onClick={onOmnummerer} title="Gi alle poster nye koder fra valgt startnummer">
              Omnummerer koder …
            </button>
          )}
          {ubrukte.length > 0 && event.courses.length > 0 && (
            <button
              className="fare"
              onClick={onSlettUbrukte}
              title="Fjern alle poster som ikke inngår i noen løype"
            >
              Slett ubrukte ({ubrukte.length})
            </button>
          )}
        </div>
      )}
      {poster.length === 0 && (
        <p className="hjelp">
          Ingen poster ennå. Velg <IkonPost className="i-tekst" aria-label="postverktøyet" /> og trykk i kartet der posten skal stå. Start
          og mål har hvert sitt verktøy.
        </p>
      )}
      {poster.map((c) => {
        const n = antallLøyper.get(c.id) ?? 0
        return (
          <button
            key={c.id}
            className="rad"
            aria-current={c.id === valgtId}
            onClick={() => onVelg(c.id)}
          >
            <span className="kode">{c.kind === 'normal' ? (c.code ?? '–') : KIND_LABEL[c.kind]}</span>
            <span className="tekst">
              {beskrivPost(event, c) || '–'}
              <small>
                {n === 0 ? 'Ikke i noen løype' : n === 1 ? '1 løype' : `${n} løyper`}
              </small>
            </span>
          </button>
        )
      })}
    </>
  )
}

function antallPoster(event: EventData, ider: string[]): number {
  const vanlige = new Set(
    event.controls.filter((c) => c.kind === 'normal').map((c) => c.id),
  )
  return ider.filter((id) => vanlige.has(id)).length
}

/**
 * Postlista for en gaflet løype, som et tre nedover: stammen er postene alle
 * variantene løper, og en gafling eller sommerfugl deler seg i greiner som
 * står innrykket under posten de går fra, hver med fargen og bokstaven sin,
 * til de møtes igjen.
 *
 * Mellom radene står plassene der en post kan settes inn. Den ene som
 * gjelder nå (`punkt`), er merket «Neste post kommer her», så det synes før
 * man trykker i kartet om posten havner i en grein eller blir felles. Et
 * trykk på en plass peker den ut og velger postverktøyet.
 */
function Strukturliste({
  løype,
  aktiv,
  valgtId,
  utkast,
  gjør,
  punkt,
  setter,
  onVelg,
  onSettInnHer,
  onVelgVariant,
}: {
  løype: EventData['courses'][number]
  /** Varianten som er valgt øverst; greinene den ikke løper, er tonet ned. */
  aktiv: ReturnType<typeof alleVarianter>[number] | null
  valgtId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  /** Der neste post går inn. */
  punkt: Innsettingspunkt | null
  /** Om et verktøy som setter poster, er valgt: da er merket fylt. */
  setter: boolean
  onVelg: (id: string, leddId?: string) => void
  onSettInnHer: (punkt: Innsettingspunkt) => void
  onVelgVariant: (v: string | null) => void
}) {
  const struktur = useMemo(() => løypestruktur(løype), [løype])
  const perId = useMemo(() => new Map(utkast.event.controls.map((c) => [c.id, c])), [utkast.event.controls])
  const perLedd = useMemo(() => new Map((løype.ledd ?? []).map((l) => [l.id, l])), [løype.ledd])
  const kode = (postId: string | undefined) => {
    const c = postId ? perId.get(postId) : undefined
    return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
  }
  const aktiveLedd = useMemo(() => new Set(aktiv?.leddIder ?? []), [aktiv])

  /** En plass mellom radene. `fast` er teksten som alltid står der (sist i en grein, en tom grein). */
  const plass = (p: Innsettingspunkt, hvor: string, fast?: string) => {
    const her = sammePunkt(punkt, p)
    return (
      <button
        key={`p-${p.slag}-${p.ledd}`}
        type="button"
        className={`treplass${her ? ' her' : ''}${her && setter ? ' setter' : ''}${fast ? ' fast' : ''}`}
        onClick={() => onSettInnHer(p)}
        title={her ? `Neste post du setter ut, kommer ${hvor}` : `Sett ut neste post ${hvor}`}
      >
        <span className="treplass-merke" aria-hidden="true">
          {her ? <ArrowRight /> : <Plus />}
        </span>
        <span className="treplass-tekst">
          {her ? 'Neste post kommer her' : (fast ?? 'Sett inn post her')}
        </span>
      </button>
    )
  }

  const rad = (ledd: Extract<Strukturledd, { slag: 'post' }>) => {
    const c = perId.get(ledd.postId)
    if (!c) return null
    const vanlig = c.kind === 'normal'
    const node = perLedd.get(ledd.leddId)
    const navn = vanlig ? `post ${c.code ?? ''}` : KIND_LABEL[c.kind].toLowerCase()
    const SpesialIkon =
      c.kind === 'start'
        ? IkonStart
        : c.kind === 'finish'
          ? IkonMål
          : c.kind === 'map-issue'
            ? IkonKartutdeling
            : c.kind === 'map-exchange'
              ? IkonKartbytte
              : c.kind === 'crossing-point'
                ? IkonKryssing
                : null
    return (
      <div key={`r-${ledd.leddId}`} className={`postrad${vanlig ? '' : ' spesial'}`} aria-current={c.id === valgtId}>
        <button className="postrad-knapp" onClick={() => onVelg(c.id, ledd.leddId)}>
          <span className={`postrad-merke${vanlig ? '' : ' spesial'}`} aria-hidden="true">
            {SpesialIkon ? <SpesialIkon aria-hidden="true" /> : '·'}
          </span>
          <span className="postrad-info">
            <span className="postrad-tittel">
              <strong>{vanlig ? (c.code ?? 'uten kode') : KIND_LABEL[c.kind]}</strong>
            </span>
            {c.kind !== 'start' && (
              <span className="postrad-besk">{beskrivPost(utkast.event, c) || 'Uten beskrivelse'}</span>
            )}
          </span>
        </button>
        {node && !node.gafling && (
          <div className="postrad-hoyre">
            <div className="postrad-handlinger">
              {(vanlig || c.kind === 'start') && node.neste && (
                <button
                  onClick={() => gjør(lagGaflingFraLedd(utkast, løype.id, ledd.leddId, 'gafling', 2))}
                  aria-label={`Gafling fra ${navn}`}
                  title={`Gafling fra ${vanlig ? (c.code ?? 'posten') : 'starten'}: to greiner som møtes på neste post. Sommerfugl og diamant finner du i panelet for posten.`}
                >
                  <GitFork aria-hidden="true" />
                </button>
              )}
              <button
                onClick={() => gjør(taUtLedd(utkast, løype.id, ledd.leddId))}
                aria-label={`Ta ${navn} ut av løypa her`}
                title="Ta ut av løypa på denne plassen — posten blir stående i kartet"
                className="ta-ut"
              >
                Ta ut
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  const tegn = (
    ledd: Strukturledd[],
    grein: { bokstav: string; ord: string } | null,
  ): ReactNode[] => {
    const ut: ReactNode[] = []
    ledd.forEach((l, i) => {
      const sist = i === ledd.length - 1
      const fast = grein && sist ? `Post i ${grein.ord} ${grein.bokstav}` : undefined
      const iGreina = grein ? `i ${grein.ord} ${grein.bokstav}` : 'felles for alle variantene'
      if (l.slag === 'post') {
        ut.push(rad(l))
        if (perId.get(l.postId)?.kind === 'finish') return
        // Etter posten en gafling går fra, står plassene i greinene.
        const neste = ledd[i + 1]
        if (neste?.slag === 'gafling' && neste.fraLedd === l.leddId) return
        ut.push(plass({ slag: 'etter', ledd: l.leddId }, `etter ${kode(l.postId)}, ${iGreina}`, fast))
        return
      }
      const fra = kode(perLedd.get(l.fraLedd)?.postId)
      const til = kode(perLedd.get(l.sluttLedd)?.postId)
      const sløyfe = l.type === 'sløyfe'
      const ord = sløyfe ? 'sløyfe' : 'grein'
      ut.push(
        <div key={`g-${l.fraLedd}`} className="gaffel">
          <div className="gaffel-hode">
            <GitFork aria-hidden="true" />
            <span className="gaffel-navn">
              {sløyfe ? `Sommerfugl på ${fra}` : `Gafling fra ${fra}`}
            </span>
            {l.greiner.length < 4 && (
              <button
                className="liten"
                onClick={() => gjør(leggTilGrein(utkast, løype.id, l.fraLedd))}
                title={`Legg til en ${ord} (opptil fire)`}
              >
                + {sløyfe ? 'Sløyfe' : 'Grein'}
              </button>
            )}
            <button
              className="liten fare"
              onClick={() => {
                gjør(fjernGafling(utkast, løype.id, l.fraLedd))
                onVelgVariant(null)
              }}
              title={`Fjern ${sløyfe ? 'sommerfuglen' : 'gaflingen'}: bare ${ord} ${l.greiner[0]?.bokstav ?? 'A'} blir stående`}
            >
              Fjern
            </button>
          </div>
          {l.greiner.map((g, gi) => {
            const utenfor = aktiveLedd.size > 0 && !aktiveLedd.has(g.hode)
            const navn = { bokstav: g.bokstav, ord }
            const først: Innsettingspunkt = { slag: 'etter', ledd: g.hode }
            return (
              <div key={g.hode} className={`gaffelgrein grein-${gi % 4}${utenfor ? ' utenfor' : ''}`}>
                <div className="gaffelgrein-hode">
                  <span className="gaffelgrein-bokstav">{g.bokstav}</span>
                  <span className="gaffelgrein-navn">
                    {sløyfe ? 'Sløyfe' : 'Grein'} {g.bokstav}
                  </span>
                  <span className="gaffelgrein-vei">
                    {[fra, ...g.innhold.flatMap((x) => (x.slag === 'post' ? [kode(x.postId)] : [])), sløyfe ? fra : til].join(' – ')}
                  </span>
                </div>
                <div className="gaffelgrein-poster">
                  {g.innhold.length === 0
                    ? plass(først, `i ${ord} ${g.bokstav}`, 'Tom — sett ut poster her')
                    : [plass(først, `først i ${ord} ${g.bokstav}`), ...tegn(g.innhold, navn)]}
                </div>
              </div>
            )
          })}
          <div className="gaffel-fot">
            {sløyfe ? `Videre fra ${fra} når sløyfene er løpt` : `Greinene møtes på ${til}`}
          </div>
        </div>,
      )
      ut.push(
        plass(
          sløyfe ? { slag: 'etter', ledd: l.fraLedd } : { slag: 'etterGafling', ledd: l.fraLedd },
          `etter ${sløyfe ? 'sommerfuglen' : 'gaflingen'}, ${iGreina}`,
          fast,
        ),
      )
    })
    return ut
  }

  return (
    <div className="postliste struktur" data-omvisning="gaffeltre">
      {tegn(struktur, null)}
    </div>
  )
}

/** Løypas navn, klasser og stigning, og postene i rekkefølge. */
function Løypeskjema({
  løype,
  variant,
  varianter,
  onVelgVariant,
  onStafett,
  plan,
  onKlasser,
  del,
  deler,
  onVelgDel,
  poster,
  standardSkala,
  valgtId,
  utkast,
  gjør,
  onVelg,
  innsettingspunkt,
  setter,
  onLeggIGrein,
  onDupliser,
  onSlett,
  onGåTilLayout,
}: {
  løype: EventData['courses'][number]
  variant: string | null
  varianter: ReturnType<typeof alleVarianter>
  onVelgVariant: (v: string | null) => void
  onStafett: () => void
  plan?: Klasseplan | null
  onKlasser: () => void
  del: number | null
  deler: ReturnType<typeof løypedeler>
  onVelgDel: (del: number | null) => void
  poster: Control[]
  standardSkala: number
  valgtId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  /** `leddId` følger med fra treet i en gaflet løype: raden er en bestemt plass. */
  onVelg: (id: string, leddId?: string) => void
  /** Der neste post går inn i en gaflet løype, og om et verktøy som setter poster, er valgt. */
  innsettingspunkt: Innsettingspunkt | null
  setter: boolean
  /** Peker ut plassen neste post skal inn på, og velger postverktøyet. */
  onLeggIGrein: (punkt: Innsettingspunkt) => void
  onDupliser: () => void
  onSlett: () => void
  onGåTilLayout?: () => void
}) {
  const navnetErTatt = (navn: string) =>
    ledigLøypenavn(utkast.event, navn.trim(), løype.id) !== navn.trim()
  const [navnefeil, setNavnefeil] = useState(false)
  const [visning, setVisning] = useState<'liste' | 'ark'>('liste')
  const [drarIndeks, setDrarIndeks] = useState<number | null>(null)
  const [slippIndeks, setSlippIndeks] = useState<number | null>(null)
  // Fast referanse, så IOF-arket ikke tegnes på nytt for hver bevegelse i et drag.
  const sisteOnVelg = useRef(onVelg)
  sisteOnVelg.current = onVelg
  const velgFraArket = useCallback((id: string) => sisteOnVelg.current(id), [])
  const erGaflet = varianter.length > 0
  const antall = useMemo(() => variantantall(løype), [løype])
  const erPoeng = erPoengløype(løype)
  const stil = effektivNummereringsstil(løype)
  const viserSekvens = stilBrukerSekvens(stil)
  const totalPoeng = erPoeng
    ? poengsum(løype, new Map(utkast.event.controls.map((c) => [c.id, c])))
    : 0
  const aktivVariantInfo = variant ? varianter.find((v) => v.kode === variant) : null
  const planrad = useMemo(() => {
    if (!plan || plan.courses.length === 0) return undefined
    const i = utkast.event.courses.findIndex((c) => c.id === løype.id)
    return planMotLøypene(plan, utkast.event.courses).rader.find((r) => r.fil === i) ?? null
  }, [plan, utkast.event.courses, løype.id])
  const kartbyttePerPlass = new Map(
    (aktivVariantInfo?.kartbytter ?? løype.kartbytter ?? []).map((k) => [k.plass, k]),
  )
  const aktivDelInfo = del !== null ? (deler[del] ?? null) : null
  const målestokker = [
    ...new Set([
      ...VANLIGE_MALESTOKKER,
      utkast.event.mapScale,
      ...(løype.utskrift?.målestokk ? [løype.utskrift.målestokk] : []),
    ]),
  ].sort((a, b) => b - a)
  let nr = førsteNummer(løype) - 1
  return (
    <>
      <div className="felt">
        <label htmlFor="løypenavn">Navn</label>
        <input
          id="løypenavn"
          // Verdien i nøkkelen lar feltet følge angre, som i postpanelet.
          key={løype.name}
          type="text"
          autoComplete="off"
          defaultValue={løype.name}
          aria-invalid={navnefeil}
          aria-describedby={navnefeil ? 'løypenavn-feil' : undefined}
          onChange={(e) => setNavnefeil(navnetErTatt(e.target.value))}
          onBlur={(e) => {
            if (e.target.value.trim() && e.target.value.trim() !== løype.name) {
              gjør(endreLøype(utkast, løype.id, { name: e.target.value }))
            }
          }}
        />
        {navnefeil && (
          <p className="hjelp" id="løypenavn-feil">
            En annen løype heter det samme. Tidtaking og eksport kjenner løypene
            på navnet, så gi dem hvert sitt.
          </p>
        )}
      </div>
      <div className="felt">
        <label htmlFor="løypeklasser">Klasser</label>
        <input
          id="løypeklasser"
          key={løype.undertittel ?? ''}
          type="text"
          autoComplete="off"
          placeholder="H 17-20, D 21"
          defaultValue={løype.undertittel ?? ''}
          onBlur={(e) => {
            if (e.target.value.trim() !== (løype.undertittel ?? '')) {
              gjør(endreLøype(utkast, løype.id, { undertittel: e.target.value }))
            }
          }}
        />
        {/* Klasseplanen fra arrangørsystemet, når arrangementet er koblet dit. */}
        {planrad === null && (
          <p className="hjelp">
            Løypa står ikke i klasseplanen fra arrangørsystemet.{' '}
            <button type="button" className="lenkeknapp" onClick={onKlasser}>
              Se planen
            </button>
          </p>
        )}
        {planrad?.status === 'stemmer' && (
          <p className="hjelp">
            <span aria-hidden="true">✓ </span>Stemmer med klasseplanen
            {planrad.plan.name !== løype.name ? ` («${planrad.plan.name}»)` : ''}.
          </p>
        )}
        {planrad?.status === 'ulik' && (
          <p className="hjelp">
            Klasseplanen har <strong>{planrad.plan.classes.join(', ') || 'ingen klasser'}</strong>
            {planrad.plan.name !== løype.name ? ` på «${planrad.plan.name}»` : ''}.{' '}
            <button
              type="button"
              className="liten"
              onClick={() => gjør(settKlasser(utkast, løype.id, planrad.plan.classes))}
            >
              Bruk dem
            </button>
          </p>
        )}
      </div>
      <div className="løypelegger-tall">
        <div className="felt">
          <label htmlFor="løypestigning">Stigning (m)</label>
          <input
            id="løypestigning"
            key={løype.climbM ?? 0}
            type="number"
            min={0}
            step={5}
            inputMode="numeric"
            defaultValue={løype.climbM ?? ''}
            onBlur={(e) => {
              const m = Number(e.target.value) || 0
              if (m !== (løype.climbM ?? 0)) {
                gjør(endreLøype(utkast, løype.id, { climbM: m }))
              }
            }}
          />
        </div>
        <p className="løypelegger-lengde">
          <strong>
            {erPoeng
              ? totalPoeng > 0
                ? `${totalPoeng} poeng`
                : 'Poengløype'
              : `${((aktivVariantInfo?.lengdeM ?? løype.lengthM) / 1000).toFixed(2)} km`}
          </strong>
          <small>
            {poster.filter((c) => c.kind === 'normal').length} poster
            {erGaflet ? ` · ${varianter.length} varianter` : ''}
          </small>
        </p>
      </div>
      <div className="løypelegger-tall">
        <div className="felt">
          <label htmlFor="løypeart">Løypeart</label>
          <select
            id="løypeart"
            value={løype.art ?? 'normal'}
            onChange={(e) =>
              gjør(
                endreLøype(utkast, løype.id, {
                  art: e.target.value as 'normal' | 'poeng',
                }),
              )
            }
          >
            <option value="normal">Vanlig løype</option>
            <option value="poeng">Poengløype (Score-O)</option>
          </select>
        </div>
        <div className="felt">
          <label htmlFor="løypenummerering">Nummerering på kart</label>
          <select
            id="løypenummerering"
            value={stil}
            onChange={(e) =>
              gjør(
                endreLøype(utkast, løype.id, {
                  nummereringsstil: e.target.value as typeof stil,
                }),
              )
            }
          >
            {NUMMERERINGSSTIL_VALG.filter((v) => erPoeng || !v.kunPoeng).map((v) => (
              <option key={v.verdi} value={v.verdi}>
                {v.navn} ({v.eksempel})
              </option>
            ))}
          </select>
        </div>
      </div>
      {(viserSekvens || erPoeng) && (
        <div className="løypelegger-tall">
          {viserSekvens && (
            <div className="felt">
              <label htmlFor="løypeforstenr">Første postnummer</label>
              <input
                id="løypeforstenr"
                key={løype.førstePostnummer ?? 1}
                type="number"
                min={1}
                max={999}
                inputMode="numeric"
                defaultValue={førsteNummer(løype)}
                onBlur={(e) => {
                  const n = Math.max(1, Math.floor(Number(e.target.value) || 1))
                  if (n !== førsteNummer(løype)) {
                    gjør(endreLøype(utkast, løype.id, { førstePostnummer: n }))
                  }
                }}
              />
            </div>
          )}
          {erPoeng && (
            <div className="felt">
              <label htmlFor="løypepoengkolonne">Poengkolonne i ark</label>
              <select
                id="løypepoengkolonne"
                value={løype.poengkolonne ?? (viserSekvens ? 'H' : 'A')}
                onChange={(e) =>
                  gjør(
                    endreLøype(utkast, løype.id, {
                      poengkolonne: e.target.value as 'A' | 'B' | 'H',
                    }),
                  )
                }
              >
                <option value="A">Kolonne A (venstre)</option>
                <option value="B">Kolonne B (kode)</option>
                <option value="H">Kolonne H (høyre)</option>
              </select>
            </div>
          )}
          {erPoeng && (
            <div className="felt" data-omvisning="poeng-etter-kode">
              <label htmlFor="poeng-etter-kode">Poeng etter koden</label>
              <div className="knapperad">
                <button
                  id="poeng-etter-kode"
                  type="button"
                  title="Tierssifferet i koden gir poengene: 31–39 gir 3 poeng, 41–49 gir 4"
                  onClick={() => gjør(settPoengEtterKode(utkast, løype.id, 1))}
                >
                  31 → 3 p
                </button>
                <button
                  type="button"
                  title="Tierssifferet i koden gir poengene i tiere: 31–39 gir 30 poeng, 41–49 gir 40"
                  onClick={() => gjør(settPoengEtterKode(utkast, løype.id, 10))}
                >
                  31 → 30 p
                </button>
              </div>
              <p className="hjelp">
                Hver post kan også få egne poeng under «Poeng i …» når den er valgt. Makstid og trekk
                for å komme for sent settes når løpet lages i «Løp med klokka».
              </p>
            </div>
          )}
        </div>
      )}
      <div className="løypelegger-tall">
        <div className="felt">
          <label htmlFor="løypemalestokk">Målestokk for denne løypa</label>
          <select
            id="løypemalestokk"
            value={løype.utskrift?.målestokk ?? ''}
            onChange={(e) => {
              const v = Number(e.target.value)
              gjør(settLøypeMålestokk(utkast, løype.id, v > 0 ? v : undefined))
            }}
          >
            <option value="">Standard ({målestokkTekst(standardSkala)})</option>
            {målestokker.map((s) => (
              <option key={s} value={s}>
                {målestokkTekst(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="felt">
          <label htmlFor="løypebeskrivelse">Postbeskrivelse</label>
          <select
            id="løypebeskrivelse"
            value={løype.beskrivelsesmodus ?? 'symboler'}
            onChange={(e) =>
              gjør(
                endreLøype(utkast, løype.id, {
                  beskrivelsesmodus: e.target.value as Beskrivelsesmodus,
                }),
              )
            }
          >
            <option value="symboler">IOF-symboler</option>
            <option value="tekst">Tekst</option>
            <option value="begge">Symboler og tekst</option>
          </select>
        </div>
      </div>

      {onGåTilLayout && (
        <p className="hjelp">
          Den stiplede rammen viser arket i valgt målestokk.{' '}
          <button type="button" className="lenkeknapp" onClick={onGåTilLayout}>
            Flytt arket og sett opp layout i Utskrift
          </button>
        </p>
      )}

      {erGaflet && (
        <div className="felt">
          <label>
            Varianter ({varianter.length}
            {antall.mulige > varianter.length ? ` av ${antall.mulige}${antall.flere ? '+' : ''}` : ''}
            {løype.stafett?.lag ? ` · stafett ${løype.stafett.lag} lag` : ''})
          </label>
          {varianter.length <= 8 ? (
            <div className="knapperad">
              <button aria-pressed={variant === null} onClick={() => onVelgVariant(null)}>
                Alle
              </button>
              {varianter.map((v) => (
                <button
                  key={v.kode}
                  aria-pressed={variant === v.kode}
                  onClick={() => onVelgVariant(v.kode)}
                  title={`Variant ${v.kode}: ${(v.lengdeM / 1000).toFixed(2)} km`}
                >
                  {v.kode}
                </button>
              ))}
            </div>
          ) : (
            <select
              value={variant ?? 'alle'}
              onChange={(e) => onVelgVariant(e.target.value === 'alle' ? null : e.target.value)}
            >
              <option value="alle">Alle varianter ({varianter.length})</option>
              {varianter.map((v) => (
                <option key={v.kode} value={v.kode}>
                  Variant {v.kode} ({(v.lengdeM / 1000).toFixed(2)} km)
                </option>
              ))}
            </select>
          )}
          <div className="maksvarianter">
            <label htmlFor="maks-varianter">Høyst antall varianter</label>
            <input
              id="maks-varianter"
              key={løype.maksVarianter ?? 'alle'}
              type="number"
              min={1}
              max={512}
              inputMode="numeric"
              placeholder="Alle"
              defaultValue={løype.maksVarianter ?? ''}
              onBlur={(e) => {
                const n = Number(e.target.value)
                const ny = n >= 1 ? Math.min(512, Math.floor(n)) : undefined
                if (ny === løype.maksVarianter) return
                gjør(settMaksVarianter(utkast, løype.id, ny))
                // Varianten som var valgt, er kanskje ikke med lenger.
                onVelgVariant(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </div>
          {antall.mulige > varianter.length && (
            <p className="hjelp">
              Løypa kan gi {antall.mulige}
              {antall.flere ? ' eller flere' : ''} varianter; {varianter.length} brukes, valgt så
              greinene kommer med like ofte. Utskriften, stafettfordelingen og eksporten bruker bare dem.
            </p>
          )}
          <div className="knapperad">
            <button onClick={onStafett}>Stafett &amp; fordeling …</button>
          </div>
          <p className="hjelp">
            {variant === null
              ? 'Kartet viser alle variantene. Velg én for å se bare den.'
              : `Kartet viser variant ${variant}. Treet under viser alltid hele løypa.`}
          </p>
        </div>
      )}

      {deler.length > 1 && (
        <div className="felt">
          <label>
            Kartdeler ({deler.length}
            {harKartvending(løype) ? <> · kartvending <RotateCw className="i-tekst" aria-hidden="true" /></> : ''})
          </label>
          <div className="knapperad">
            <button aria-pressed={del === null} onClick={() => onVelgDel(null)}>
              Alle
            </button>
            {deler.map((d) => (
              <button
                key={d.del}
                aria-pressed={del === d.del}
                onClick={() => onVelgDel(d.del)}
                title={`Del ${d.del + 1}: ${(d.lengdeM / 1000).toFixed(2)} km`}
              >
                Del {d.del + 1}
              </button>
            ))}
          </div>
          {aktivDelInfo && aktivDelInfo.del < deler.length - 1 && (
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={aktivDelInfo.visMål}
                onChange={(e) =>
                  gjør(settDelValg(utkast, løype.id, aktivDelInfo.del, { visMål: e.target.checked }))
                }
              />
              Vis målpost på Del {aktivDelInfo.del + 1}
            </label>
          )}
        </div>
      )}

      <div className="løypelegger-fane">
        <h2 className="gruppe-tittel">
          {visning === 'ark' ? (
            'Postbeskrivelse (IOF)'
          ) : (
            <>
              Poster
              {poster.length > 0 && (
                <span className="postliste-antall">
                  {poster.filter((c) => c.kind === 'normal').length}
                </span>
              )}
            </>
          )}
        </h2>
        <div className="veksler" role="tablist" aria-label="Visning av løypa">
          <button
            role="tab"
            aria-selected={visning === 'liste'}
            onClick={() => setVisning('liste')}
          >
            Liste
          </button>
          <button
            role="tab"
            aria-selected={visning === 'ark'}
            onClick={() => setVisning('ark')}
          >
            IOF-ark
          </button>
        </div>
      </div>

      {visning === 'ark' ? (
        <BeskrivelsesarkPanel
          løype={løype}
          variant={variant}
          del={del}
          valgtId={valgtId}
          utkast={utkast}
          gjør={gjør}
          onVelg={velgFraArket}
        />
      ) : (
        <>
          {poster.length === 0 ? (
            <p className="hjelp">
              Løypa er tom. Velg <IkonStart className="i-tekst" aria-label="startverktøyet" /> og
              trykk der starten er, så <IkonPost className="i-tekst" aria-label="postverktøyet" /> for
              hver post, og <IkonMål className="i-tekst" aria-label="målverktøyet" /> for målet til slutt.
            </p>
          ) : erGaflet ? (
            <Strukturliste
              løype={løype}
              aktiv={aktivVariantInfo ?? null}
              valgtId={valgtId}
              utkast={utkast}
              gjør={gjør}
              punkt={innsettingspunkt}
              setter={setter}
              onVelg={onVelg}
              onSettInnHer={onLeggIGrein}
              onVelgVariant={onVelgVariant}
            />
          ) : (
            <div className={`postliste${erPoeng ? ' poeng' : ''}`}>
              {poster.map((c, i) => {
                if (c.kind === 'normal') nr++
                const vanlig = c.kind === 'normal'
                const kanDras = vanlig && !erGaflet
                const bytte = kartbyttePerPlass.get(i)
                const SpesialIkon =
                  c.kind === 'start'
                    ? IkonStart
                    : c.kind === 'finish'
                      ? IkonMål
                      : c.kind === 'map-issue'
                        ? IkonKartutdeling
                        : c.kind === 'map-exchange'
                          ? IkonKartbytte
                          : c.kind === 'crossing-point'
                            ? IkonKryssing
                            : null
                const tegn = vanlig ? nr : SpesialIkon ? <SpesialIkon aria-hidden="true" /> : '·'
                const uthevetDel =
                  aktivDelInfo && (i < aktivDelInfo.fraIndeks || i > aktivDelInfo.tilIndeks)
                const forrige = i > 0 ? poster[i - 1] : null
                const strekkM =
                  !erPoeng && forrige && utkast.event.mapScale > 0
                    ? Math.round(
                        strekkbane(utkast.event, forrige.id, c.id).reduce(
                          (sum, p, idx, arr) =>
                            idx === 0
                              ? 0
                              : sum + Math.hypot(p.x - arr[idx - 1]!.x, p.y - arr[idx - 1]!.y),
                          0,
                        ) *
                          (utkast.event.mapScale / 1000),
                      )
                    : null
                const slippKlasse =
                  drarIndeks !== null && slippIndeks === i && drarIndeks !== i
                    ? drarIndeks < i
                      ? ' slipp-under'
                      : ' slipp-over'
                    : ''
                return (
                  <div
                    key={`${c.id}-${i}`}
                    className={`postrad${vanlig ? '' : ' spesial'}${drarIndeks === i ? ' dras' : ''}${slippKlasse}`}
                    aria-current={c.id === valgtId}
                    style={uthevetDel ? { opacity: 0.45 } : undefined}
                    draggable={kanDras}
                    onDragStart={(e) => {
                      if (!kanDras) return
                      setDrarIndeks(i)
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(i))
                    }}
                    onDragOver={(e) => {
                      if (drarIndeks === null || !kanDras) return
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (slippIndeks !== i) setSlippIndeks(i)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (drarIndeks !== null && kanDras && drarIndeks !== i) {
                        gjør(flyttTilPlass(utkast, løype.id, drarIndeks, i))
                      }
                      setDrarIndeks(null)
                      setSlippIndeks(null)
                    }}
                    onDragEnd={() => {
                      setDrarIndeks(null)
                      setSlippIndeks(null)
                    }}
                  >
                    {kanDras && (
                      <span
                        className="postrad-grep"
                        aria-hidden="true"
                        title="Dra for å flytte i rekkefølgen"
                      >
                        <GripVertical />
                      </span>
                    )}
                    <button className="postrad-knapp" onClick={() => onVelg(c.id)}>
                      <span className={`postrad-merke${vanlig ? '' : ' spesial'}`} aria-hidden="true">
                        {vanlig && erPoeng
                          ? poengForPost(løype, c.id)
                            ? `${poengForPost(løype, c.id)}p`
                            : '·'
                          : tegn}
                      </span>
                      <span className="postrad-info">
                        <span className="postrad-tittel">
                          <strong>{vanlig ? (c.code ?? 'uten kode') : KIND_LABEL[c.kind]}</strong>
                          {bytte && (
                            <span className="postrad-merkelapp">
                              {bytte.vending ? (
                                <>
                                  Kartvending <RotateCw className="i-tekst" aria-hidden="true" />
                                </>
                              ) : (
                                'Kartbytte'
                              )}
                            </span>
                          )}
                        </span>
                        {c.kind !== 'start' && (
                          <span className="postrad-besk">
                            {beskrivPost(utkast.event, c) || 'Uten beskrivelse'}
                          </span>
                        )}
                      </span>
                    </button>
                    {vanlig && erPoeng && (
                      <input
                        key={`${løype.id}:${c.id}:${poengForPost(løype, c.id) ?? 0}`}
                        type="number"
                        min={0}
                        step={10}
                        inputMode="numeric"
                        placeholder="p"
                        aria-label={`Poeng for post ${c.code ?? nr}`}
                        title="Poeng for denne posten"
                        defaultValue={poengForPost(løype, c.id) ?? ''}
                        className="postrad-poeng"
                        onBlur={(e) => {
                          const p = Number(e.target.value)
                          gjør(settPostPoeng(utkast, løype.id, c.id, p > 0 ? p : undefined))
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                      />
                    )}
                    <div className="postrad-hoyre">
                      {strekkM !== null && (
                        <span className="postrad-strekk" title="Strekklengde fra forrige post">
                          {strekkM} m
                        </span>
                      )}
                      <div className="postrad-handlinger">
                        {(vanlig || c.kind === 'start') && !erGaflet && !erPoeng && i < poster.length - 1 && (
                          <button
                            onClick={() => {
                              gjør(lagGafling(utkast, løype.id, i, 'gafling', 2))
                              onVelgVariant(null)
                            }}
                            aria-label={`Gafling fra ${vanlig ? `post ${c.code ?? ''}` : 'starten'}`}
                            title={`Gafling fra ${vanlig ? (c.code ?? 'posten') : 'starten'}: to greiner som møtes på neste post. Sommerfugl og diamant finner du i panelet for posten.`}
                          >
                            <GitFork aria-hidden="true" />
                          </button>
                        )}
                        {vanlig && !erGaflet && (
                          <>
                            <button
                              onClick={() => gjør(flyttILøype(utkast, løype.id, i, -1))}
                              disabled={poster[i - 1]?.kind !== 'normal'}
                              aria-label={`Flytt post ${c.code ?? ''} tidligere i løypa`}
                              title="Tidligere"
                            >
                              <ArrowUp aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => gjør(flyttILøype(utkast, løype.id, i, 1))}
                              disabled={poster[i + 1]?.kind !== 'normal'}
                              aria-label={`Flytt post ${c.code ?? ''} senere i løypa`}
                              title="Senere"
                            >
                              <ArrowDown aria-hidden="true" />
                            </button>
                          </>
                        )}
                        {(!erGaflet || variant !== null) && (
                          <button
                            onClick={() =>
                              gjør(
                                erGaflet && variant
                                  ? fjernFraVariant(utkast, løype.id, variant, i)
                                  : fjernFraLøype(utkast, løype.id, i),
                              )
                            }
                            aria-label={`Ta ${vanlig ? `post ${c.code ?? ''}` : KIND_LABEL[c.kind].toLowerCase()} ut av løypa`}
                            title="Ta ut av løypa — posten blir stående i kartet"
                            className="ta-ut"
                          >
                            Ta ut
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      <p className="løypelegger-forkast">
        <button className="liten" onClick={onDupliser}>
          Dupliser løypa
        </button>
        <button className="liten fare" onClick={onSlett}>
          Slett løypa
        </button>
      </p>
    </>
  )
}

/** Lite panel i Layout når en post er valgt for å flytte postnummeret. */
function Postnummerpanel({
  post,
  løype,
  utkast,
  gjør,
  onLukk,
}: {
  post: Control
  løype: EventData['courses'][number]
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const flyttet = Boolean(løype.nummerplass?.[post.id])
  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">
          {post.kind === 'normal' ? `Post ${post.code ?? '–'}` : KIND_LABEL[post.kind]}
        </span>
        <span className="panel-rolle">Postnummer</span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>
      <p className="hjelp">
        Dra i postnummeret i kartet (på telefon i «nummer»-knotten) for å flytte det. Selve posten endres i Løyper.
      </p>
      {flyttet && (
        <div className="knapperad løypelegger-postknapper">
          <button
            onClick={() => gjør(settNummerplass(utkast, løype.id, post.id, null))}
            title="Nummeret flyttes tilbake dit det finner plass selv"
          >
            Nummeret tilbake
          </button>
        </div>
      )}
    </div>
  )
}

/** Sidepanelet i Layout-modusen: arket, kartsenteret og layoutobjektene på arket. */
function Layoutpanel({
  løype,
  standardSkala,
  aktivSkala,
  objekter,
  valgtObjektId,
  utkast,
  gjør,
  velgerKartsenter,
  onVelgKartsenter,
  onMidtstillArket,
  onVelgObjekt,
  onKartoppsett,
  onUtseende,
  onPaatrykk,
  onKartopplysninger,
  onVariantblokk,
  venterPåVariantblokk = false,
  medUtskrift = false,
}: {
  løype: EventData['courses'][number] | null
  standardSkala: number
  aktivSkala: number
  objekter: Kartobjekt[]
  valgtObjektId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  velgerKartsenter: boolean
  onVelgKartsenter: () => void
  onMidtstillArket: () => void
  onVelgObjekt: (id: string) => void
  onKartoppsett: () => void
  onUtseende: () => void
  /** «Kartpåtrykk»: det ene stedet målestokk, norm og symbolstørrelse settes. */
  onPaatrykk?: () => void
  /** «Kartopplysninger» har hjemmet sitt i Kart; her er veien dit. */
  onKartopplysninger?: () => void
  /**
   * Løypa er gaflet: setter ut variantkoden som en tekst (`$(Variation)`) der
   * det trykkes i kartet. Postbeskrivelsen viser aldri koden.
   */
  onVariantblokk?: () => void
  venterPåVariantblokk?: boolean
  /**
   * Utskriftsvalgene står i samme spalte: løype, ark, målestokk og plassering
   * står da over, og her står bare det som ligger på arket.
   */
  medUtskrift?: boolean
}) {
  const målestokker = [
    ...new Set([
      ...VANLIGE_MALESTOKKER,
      utkast.event.mapScale,
      ...(løype?.utskrift?.målestokk ? [løype.utskrift.målestokk] : []),
    ]),
  ].sort((a, b) => b - a)
  const synlige = objekter.map((o) => o.id)

  return (
    <>
      <h2 className="gruppe-tittel">
        {medUtskrift ? 'Innhold på arket' : løype ? `Ark · ${løype.name}` : 'Ark · Alle poster'}
      </h2>
      {medUtskrift ? (
        <p className="hjelp">
          Ramme, tekst, logo og postbeskrivelse{løype ? ` for ${løype.name}` : ' for alle løyper'}.
          Hent en ferdig arkmal, eller tegn med verktøyene til venstre.
        </p>
      ) : løype ? (
        <>
          <div className="felt">
            <label htmlFor="layout-malestokk">Målestokk for denne løypa</label>
            <select
              id="layout-malestokk"
              value={løype.utskrift?.målestokk ?? ''}
              onChange={(e) => {
                const v = Number(e.target.value)
                gjør(settLøypeMålestokk(utkast, løype.id, v > 0 ? v : undefined))
              }}
            >
              <option value="">Standard ({målestokkTekst(standardSkala)})</option>
              {målestokker.map((s) => (
                <option key={s} value={s}>
                  {målestokkTekst(s)}
                </option>
              ))}
            </select>
          </div>
          <div className="felt">
            <label>Plassering av arket</label>
            <div className="knapperad">
              <button
                onClick={onVelgKartsenter}
                aria-pressed={velgerKartsenter}
                title="Trykk i kartet der midten av arket skal stå"
              >
                {velgerKartsenter ? 'Trykk i kartet …' : 'Velg i kartet'}
              </button>
              <button
                onClick={onMidtstillArket}
                title="Flytt arket så løypa står midt i kartet på arket"
              >
                Midt på løypa
              </button>
            </div>
            <p className="hjelp">
              Flytter arket — det stiplede — med ramma og layouten. Du kan også dra i den stiplede
              kanten i kartet.
            </p>
          </div>
        </>
      ) : (
        <p className="hjelp">
          Utskriftsmålestokk {målestokkTekst(aktivSkala)}. Velg en løype øverst for å plassere
          arket for den løypa, eller legg ut felles ramme, tekst og logo for alle løyper.
        </p>
      )}

      <div className="knapperad løypelegger-postverktoy">
        <button onClick={onKartoppsett} title="Hent eller lagre en ferdig arkmal: rammer, tekst, postbeskrivelse og kartvinduer">
          Arkmal …
        </button>
        <button onClick={onUtseende}>Utseende …</button>
        {onPaatrykk && (
          <button
            onClick={onPaatrykk}
            title="Kartpåtrykk: utskriftsmålestokk, kartnorm og størrelsen på symbolene"
          >
            Kartpåtrykk
            <span className="knappmerke">{målestokkTekst(aktivSkala)}</span>
          </button>
        )}
        {onKartopplysninger && (
          <button
            onClick={onKartopplysninger}
            title="Kartnavn, utgitt og revidert år, ekvidistanse og karteier — trykkes på arket"
          >
            Kartopplysninger …
          </button>
        )}
        {onVariantblokk && (
          <button
            onClick={onVariantblokk}
            aria-pressed={venterPåVariantblokk}
            title="Setter ut en tekst med variantkoden (A, B, AB …) der du trykker i kartet. Postbeskrivelsen viser ikke koden."
          >
            Variantkode på arket …
          </button>
        )}
      </div>
      {onVariantblokk && (
        <p className="hjelp">
          {venterPåVariantblokk
            ? 'Trykk i kartet der variantkoden skal stå. Den blir en vanlig tekst du kan flytte og gi annen skrift.'
            : 'Løypa er gaflet. Variantkoden står ikke i postbeskrivelsen: sett den ut som en egen tekst der du vil ha den, eller skriv $(Variation) i en tekst.'}
        </p>
      )}

      <Foldbolk nøkkel="utskrift.objekter" tittel="Objekter på arket" antall={objekter.length}>
        {objekter.length === 0 ? (
          <p className="hjelp">
            Ingen layoutobjekter på dette arket ennå. Hent en ferdig arkmal, eller legg til
            ramme, hvitt felt, tekst, logo og postbeskrivelse fra verktøyene til venstre.
          </p>
        ) : (
          <>
            <p className="hjelp">
              Øverst ligger øverst på arket. Fargen bestemmer laget: hvite felt nederst,
              så lilla, egne farger, SVG-bilder, svart og bilder, og postbeskrivelsen
              øverst. Innenfor et lag flytter du med pilene hva som ligger foran.
            </p>
            {tegnerekkefølge(objekter).map(({ lag, objekter: iLaget }) => {
              // Hvite felt er like hvite uansett rekkefølge.
              const kanFlyttes = iLaget.length > 1 && lag.nøkkel !== 'hvitt'
              return (
                <div key={lag.nøkkel} className="tegnelag" role="group" aria-label={lag.navn}>
                  <h3 className="tegnelag-tittel">{lag.navn}</h3>
                  {iLaget.map((o, i) => {
                    const detalj =
                      o.art === 'tekst'
                        ? (o.tekst?.split('\n')[0]?.trim() || 'Tom tekst')
                        : o.art === 'bilde'
                          ? (o.tekst || 'Bilde')
                          : o.art === 'whiteout' && nøkkelhull(o.punkter)
                            ? o.kartform
                              ? 'Kartform (alt utenfor)'
                              : 'Nøkkelhull (alt utenfor)'
                            : løypeplassering(o.løyper)
                    const navn = `${objektnavn(o)}${o.art === 'tekst' ? ` «${detalj}»` : ''}`
                    return (
                      <div key={o.id} className="rad løypelegger-rad" aria-current={o.id === valgtObjektId}>
                        <button className="løypelegger-post" onClick={() => onVelgObjekt(o.id)}>
                          <span className="tekst">
                            {objektnavn(o)}
                            <small>{detalj}</small>
                          </span>
                        </button>
                        {kanFlyttes && (
                          <>
                            <button
                              onClick={() => gjør(flyttObjektILaget(utkast, synlige, o.id, 'fram'))}
                              disabled={i === 0}
                              aria-label={`Flytt ${navn} fram`}
                              title="Fram (legg over)"
                            >
                              <ArrowUp aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => gjør(flyttObjektILaget(utkast, synlige, o.id, 'bak'))}
                              disabled={i === iLaget.length - 1}
                              aria-label={`Flytt ${navn} bak`}
                              title="Bak (legg under)"
                            >
                              <ArrowDown aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </>
        )}
      </Foldbolk>
    </>
  )
}

/** Siste stopp før utkastet blir en versjon. */
function Lagredialog({
  basis,
  event,
  ocad,
  nesteVersjon,
  onLagre,
  onLukk,
}: {
  basis: EventData
  event: EventData
  ocad: boolean
  nesteVersjon: number
  onLagre: (event: EventData, note: string, tilPurplePen?: boolean) => Promise<void>
  onLukk: () => void
}) {
  const [note, setNote] = useState(() => oppsummer(basis, event))
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const åSeOver = useMemo(() => merknader(event), [event])
  /** Om OCAD-fila kan ta imot utkastet. Kan den ikke, må løypene gjøres om. */
  const iOcad = useMemo(() => ocad && kanLagresIOcad(basis, event), [ocad, basis, event])
  const [gjørOm, setGjørOm] = useState(false)
  const tilPurplePen = ocad && (!iOcad || gjørOm)

  const lagre = async () => {
    setJobber(true)
    setFeil(null)
    try {
      await onLagre(event, note.trim(), tilPurplePen)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      setJobber(false)
    }
  }

  return (
    <Portal>
      <div className="overlegg" onClick={jobber ? undefined : onLukk}>
        <div
          className="dialog"
          role="dialog"
          aria-label="Lagre løypene som ny versjon"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Lagre som versjon {nesteVersjon}</h2>
          {!ocad ? (
            <p>
              Løypene skrives inn i Purple Pen-fila, og versjonen tas i bruk for
              hele klubben. Utsnittet og plasseringen av postnumrene følger med, og
              kartene skrives ut fra Utskrift.
            </p>
          ) : iOcad ? (
            <>
              <p>
                Postene som er flyttet eller har fått ny kode eller beskrivelse,
                skrives inn i OCAD-fila, og versjonen tas i bruk for hele klubben.
              </p>
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={gjørOm}
                  onChange={(e) => setGjørOm(e.target.checked)}
                />
                Gjør løypene om til Purple Pen-format (.ppen), så alt kan lagres
                senere også
              </label>
              {!gjørOm && <OriginalfilVarsel hva="løype" />}
            </>
          ) : (
            <p>
              Løypefila er fra OCAD, og utkastet har mer enn den kan ta imot. Løypene
              gjøres derfor om til Purple Pen-format (.ppen), appens eget, og
              versjonen tas i bruk for hele klubben. Feltarbeidet følger med postene,
              og OCAD-fila blir liggende som versjonen før.
            </p>
          )}
          {åSeOver.length > 0 && (
            <div className="varsel">
              <strong>Verdt å se over først</strong>
              <ul>
                {åSeOver.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="felt">
            <label htmlFor="versjonsnotat">Hva er gjort?</label>
            <input
              id="versjonsnotat"
              type="text"
              autoComplete="off"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {feil && <p className="feil">{feil}</p>}
          <div className="knapperad fyll">
            <button onClick={onLukk} disabled={jobber}>
              Avbryt
            </button>
            <button className="primar" onClick={() => void lagre()} disabled={jobber}>
              {jobber ? 'Lagrer …' : 'Lagre versjon'}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

/** En rad med knapper der én er valgt — som en segmentert kontroll. */
function Valgknapper<T extends string>({
  navn,
  verdi,
  valg,
  onChange,
}: {
  navn: string
  verdi: T
  valg: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="valgknapper" role="radiogroup" aria-label={navn}>
      <span className="valgknapper-navn">{navn}</span>
      {valg.map(([v, tekst]) => (
        <button
          key={v}
          role="radio"
          aria-checked={verdi === v}
          onClick={() => onChange(v)}
        >
          {tekst}
        </button>
      ))}
    </div>
  )
}

/** Strekbreddene som ligger klare, i millimeter på utskriften. */
const BREDDER = [0.18, 0.25, 0.35, 0.5, 0.7, 1, 1.5]
/** Avstand mellom strekene i en dobbeltlinje, i mm. */
const DOBBEL_AVSTAND = [0.25, 0.35, 0.5, 0.75, 1, 1.5]
/** Hjørneradier for avrundede rammer, i mm. */
const HJØRNERADIER = [0, 1, 2, 3, 5, 8, 12]

/** Farge, strekbredde, type (hel/stiplet/dobbel) og ev. hjørneradius for en linje, ramme eller ellipse. */
function Strekvalg({
  stil,
  visHjørne = false,
  onChange,
}: {
  stil: Strekstil
  visHjørne?: boolean
  onChange: (stil: Strekstil) => void
}) {
  const bredder = BREDDER.includes(stil.bredde)
    ? BREDDER
    : [...BREDDER, stil.bredde].sort((a, b) => a - b)
  const avstand = stil.mellomrom ?? 0.5
  const avstander = DOBBEL_AVSTAND.includes(avstand)
    ? DOBBEL_AVSTAND
    : [...DOBBEL_AVSTAND, avstand].sort((a, b) => a - b)
  const hjørne = stil.hjørne ?? 0
  const hjørner = HJØRNERADIER.includes(hjørne)
    ? HJØRNERADIER
    : [...HJØRNERADIER, hjørne].sort((a, b) => a - b)
  return (
    <div className="strekvalg">
      <Fargevelger farge={stil.farge} onChange={(farge) => onChange({ ...stil, farge })} />
      <label className="strekvalg-bredde">
        <span>Strek</span>
        <select
          value={stil.bredde}
          onChange={(e) => onChange({ ...stil, bredde: Number(e.target.value) })}
        >
          {bredder.map((b) => (
            <option key={b} value={b}>
              {b.toLocaleString('nb')} mm
            </option>
          ))}
        </select>
      </label>
      <Valgknapper
        navn="Strektype"
        verdi={stil.slag}
        valg={[
          ['single', '———'],
          ['dashed', '– – –'],
          ['double', '═══'],
        ]}
        onChange={(slag) =>
          onChange({
            ...stil,
            slag,
            ...(slag === 'double' ? { mellomrom: stil.mellomrom ?? 0.5 } : {}),
          })
        }
      />
      {stil.slag === 'double' && (
        <label className="strekvalg-bredde">
          <span>Avstand</span>
          <select
            value={avstand}
            onChange={(e) => onChange({ ...stil, mellomrom: Number(e.target.value) })}
          >
            {avstander.map((a) => (
              <option key={a} value={a}>
                {a.toLocaleString('nb')} mm
              </option>
            ))}
          </select>
        </label>
      )}
      {visHjørne && (
        <label className="strekvalg-bredde">
          <span>Hjørne</span>
          <select
            value={hjørne}
            onChange={(e) => onChange({ ...stil, hjørne: Number(e.target.value) })}
          >
            {hjørner.map((r) => (
              <option key={r} value={r}>
                {r === 0 ? 'Skarpt' : `${r.toLocaleString('nb')} mm`}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

/** Fargene som ligger klare, og en velger for alle andre. */
function Fargevelger({
  farge,
  onChange,
}: {
  farge: string
  onChange: (farge: string) => void
}) {
  const egen = !LAYOUTFARGER.some((f) => f.farge === farge)
  return (
    <div className="fargevelger" role="radiogroup" aria-label="Farge">
      {LAYOUTFARGER.map((f) => (
        <button
          key={f.farge}
          role="radio"
          aria-checked={f.farge === farge}
          aria-label={f.navn}
          title={f.navn}
          className="fargeprikk"
          style={{ background: objektfarge(f.farge) }}
          onClick={() => onChange(f.farge)}
        />
      ))}
      <label
        className="fargeprikk egen"
        title="Egen farge"
        aria-checked={egen}
        style={egen ? { background: objektfarge(farge) } : undefined}
      >
        <span className="skjult">Egen farge</span>
        <input
          type="color"
          value={fargeHex(farge)}
          onChange={(e) => onChange(hexTilFarge(e.target.value))}
        />
      </label>
    </div>
  )
}

const LØYPE_HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Verktøy',
    taster: [
      ['V  ·  Esc', 'Velg og flytt'],
      ['P', 'Sett post'],
      ['S', 'Sett start'],
      ['M', 'Sett mål'],
      ['H', 'Sett kartutdeling'],
      ['Y', 'Sett kartbyttepunkt'],
      ['X', 'Sett obligatorisk kryssingspunkt'],
      ['K', 'Knekk et strekk'],
      ['A', 'Bue rundt post'],
      ['N', 'Merket løype på et strekk'],
      [`${MOD}G  ·  G`, 'Klipp i ring eller strekk'],
      ['J', 'Kutting: blå linje som hopper over poster, for en kortere løype'],
    ],
  },
  {
    gruppe: 'Påtrykk',
    taster: [
      ['F', 'Forbudt / farlig / stengt område'],
      ['U', 'Grense som ikke skal krysses'],
      ['O', 'Forbudt rute'],
    ],
  },
  {
    gruppe: 'Mens du tegner',
    taster: [
      ['⇧ (hold)', 'Lås retning til 45°/90°, også når et punkt eller knekk dras'],
      ['Dobbeltklikk  ·  Enter  ·  Høyreklikk', 'Fullfør linje, område eller måling'],
      ['⌫', 'Ta bort siste punkt'],
      ['Esc  ·  Høyreklikk', 'Avbryt / tilbake til Velg'],
    ],
  },
  {
    gruppe: 'Kartet',
    taster: [
      ['Mellomrom + dra', 'Panorer kartet uansett verktøy'],
      ['Midtknapp + dra', 'Panorer kartet uansett verktøy'],
      ['← ↑ → ↓', 'Panorer (⇧ for lengre)'],
      ['+  ·  −', 'Zoom inn og ut'],
      [`0  ·  ${MOD}0`, 'Hele kartet, eller utsnittet'],
      ['C', 'Zoom til valgt, eller til løypa'],
      ['D', 'Mål avstand og retning'],
      ['Q', 'Mål overflate (areal)'],
      ['[  ·  ]', 'Forrige og neste løype'],
    ],
  },
  {
    gruppe: 'Det som er valgt',
    taster: [
      [MAC ? '⌥ + piler' : 'Alt + piler', 'Dytt (⇧ for lengre)'],
      ['Høyreklikk', 'Hurtigmeny for post, påtrykk eller kart'],
      [`${MOD}D`, 'Dupliser valgt påtrykk'],
      [`${MOD}C  ·  ${MOD}V`, 'Kopier og lim inn påtrykk ved pekeren'],
      ['⌫  ·  Delete', 'Slett (en post i løypa tas bare ut av den)'],
      ['1  ·  2  ·  3', 'Bruk et forslag til postbeskrivelse'],
      ['Esc', 'Fjern valget'],
    ],
  },
  {
    gruppe: 'Arbeidet',
    taster: [
      [`${MOD}Z`, 'Angre'],
      [`${MOD}⇧Z`, 'Gjør om'],
      [`${MOD}S`, 'Lagre som versjon'],
      [`${MOD}B`, 'Vis eller skjul sidepanelet'],
      ['?', 'Vis hurtigtastene'],
    ],
  },
]

const LAYOUT_HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Layoutverktøy',
    taster: [
      ['V  ·  Esc', 'Velg og flytt (også postnummer og arkkant)'],
      [`${MOD}G  ·  G`, 'Klipp i ring eller strekk'],
      ['W', 'Hvitt felt'],
      ['⇧W', 'Hvitt felt utenfor et område (nøkkelhull)'],
      ['F', 'Kartform: kartet synes bare inni et hjerte, juletre, en egen form …'],
      ['R', 'Ramme'],
      ['K', 'Korridor (alt utenfor blir hvitt)'],
      ['S', 'Skrapepensel: skrap fram kartet i det hvite (⌥ visker ut)'],
      ['L', 'Linje'],
      ['E', 'Ellipse'],
      ['T', 'Tekst'],
      ['I', 'Bilde / logo'],
      ['B', 'Postbeskrivelse på kartet'],
    ],
  },
  {
    gruppe: 'Mens du tegner',
    taster: [
      ['⇧ (hold)', 'Lås retning til 45°/90°, også når et punkt dras, eller 1:1 for ramme/ellipse'],
      ['Enter  ·  Høyreklikk', 'Fullfør linje eller flate'],
      ['⌫', 'Ta bort siste punkt'],
      ['Esc  ·  Høyreklikk', 'Avbryt / tilbake til Velg'],
    ],
  },
  {
    gruppe: 'Kartet',
    taster: [
      ['Mellomrom + dra', 'Panorer kartet uansett verktøy'],
      ['Midtknapp + dra', 'Panorer kartet uansett verktøy'],
      ['← ↑ → ↓', 'Panorer (⇧ for lengre)'],
      ['+  ·  −', 'Zoom inn og ut'],
      [`0  ·  ${MOD}0`, 'Hele kartet, eller utsnittet'],
      ['C', 'Zoom til valgt, eller til løypa'],
      ['[  ·  ]', 'Forrige og neste løype'],
    ],
  },
  {
    gruppe: 'Det som er valgt',
    taster: [
      [MAC ? '⌥ + piler' : 'Alt + piler', 'Dytt (⇧ for lengre)'],
      ['Høyreklikk', 'Hurtigmeny for objekt, post eller ark'],
      [`${MOD}D`, 'Dupliser valgt(e) layoutobjekt(er)'],
      [`${MOD}C  ·  ${MOD}V`, 'Kopier og lim inn ved pekeren (også mellom løyper)'],
      [MAC ? '⇧ / ⌘ + klikk' : '⇧ / Ctrl + klikk', 'Velg flere objekter og flytt dem sammen'],
      ['⇧ + dra', 'Strekk et bilde uten å beholde forholdet'],
      ['⌫  ·  Delete', 'Slett layoutobjekt'],
      ['Esc', 'Fjern valget'],
    ],
  },
  {
    gruppe: 'Arbeidet',
    taster: [
      [`${MOD}Z`, 'Angre'],
      [`${MOD}⇧Z`, 'Gjør om'],
      [`${MOD}S`, 'Lagre som versjon'],
      [`${MOD}P`, 'Vis forhåndsvisningen av utskriften'],
      [`${MOD}B`, 'Vis eller skjul sidepanelet'],
      ['?', 'Vis hurtigtastene'],
    ],
  },
]

/** Saksa underveis: over en postring, eller langs et strekk. */
type Strøk =
  | {
      slag: 'ring'
      postId: string
      /** Retningen draget begynte i, i grader. */
      fra: number
      siste: number
      /** Hvor langt rundt draget har gått, med fortegn: positivt mot klokka. */
      sveip: number
    }
  | { slag: 'strekk'; fraId: string; tilId: string; a: number; b: number }

const INGEN_VALGT: ReadonlySet<string> = new Set()

/** Forslagene til klipp langs ett strekk. */
interface Strekkforslag {
  fraId: string
  tilId: string
  klipp: Strekklipp[]
}

/** Det kartet foreslår å klippe: buer i ringene per post, og biter av strekkene. */
interface Klippforslag {
  ringer: Map<string, Ringklipp[]>
  strekk: Strekkforslag[]
}

/** Nøkkelen til forslag nummer `i` i strekk nummer `j`, ved siden av `forslagsnøkkel`. */
function strekknøkkelFor(j: number, i: number): string {
  return `\u0000strekk|${j}|${i}`
}

/** Nøkkelen til forslag nummer `i` for en post, til å huske hvilke som er valgt. */
function forslagsnøkkel(postId: string, i: number): string {
  return `${postId}|${i}`
}

/** Fargen forslagene til klipp tegnes i (CMYK): rødt, som ikke finnes i et o-kart. */
const FORSLAGSFARGE = '0,1,1,0'

/** En bue av ringen rundt posten, fra `fra` og `sveip` grader videre. */
function bue(post: Punkt, radius: number, fra: number, sveip: number): Punkt[] {
  const n = Math.max(2, Math.ceil(Math.abs(sveip) / 5) + 1)
  return Array.from({ length: n }, (_, i) => {
    const v = ((fra + (sveip * i) / (n - 1)) * Math.PI) / 180
    return { x: post.x + radius * Math.cos(v), y: post.y + radius * Math.sin(v) }
  })
}

/** Retningen fra posten til punktet, i grader slik ringklippene regnes. */
function vinkelTil(post: Punkt, p: Punkt): number {
  return (Math.atan2(p.y - post.y, p.x - post.x) * 180) / Math.PI
}

/** Linja saksa er dratt over: en bue av ringen, eller en bit av strekket. */
function strøkbane(
  s: Strøk,
  event: EventData,
  ringradius: number,
  strekketsBane: (event: EventData, fraId: string, tilId: string) => Punkt[] = strekkbane,
): Punkt[] {
  if (s.slag === 'ring') {
    const post = event.controls.find((c) => c.id === s.postId)
    if (!post) return []
    const n = Math.max(2, Math.ceil(Math.abs(s.sveip) / 5) + 1)
    return Array.from({ length: n }, (_, i) => {
      const v = ((s.fra + (s.sveip * i) / (n - 1)) * Math.PI) / 180
      return { x: post.x + ringradius * Math.cos(v), y: post.y + ringradius * Math.sin(v) }
    })
  }
  const bane = strekketsBane(event, s.fraId, s.tilId)
  const fra = Math.min(s.a, s.b)
  const til = Math.max(s.a, s.b)
  const ut: Punkt[] = []
  let d = 0
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    const på = (t: number) => ({ x: a.x + ((b.x - a.x) * t) / (l || 1), y: a.y + ((b.y - a.y) * t) / (l || 1) })
    if (d + l >= fra && d <= til) {
      if (ut.length === 0) ut.push(på(Math.max(0, fra - d)))
      ut.push(på(Math.min(l, til - d)))
    }
    d += l
  }
  return ut
}

