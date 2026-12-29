import type { Feature } from 'geojson'
import {
ArrowLeftRight,
ChevronDown,
ChevronsLeft,
ClipboardPen,
Copy,
Footprints,
GitMerge,
Keyboard,
Layers,
Magnet,
Maximize2,
MessageSquareText,
PanelRightClose,
PanelRightOpen,
Redo2,
RotateCcw,
RotateCw,
SlidersHorizontal,
Trash2,
Undo2,
Users,
X,
ZoomIn,
ZoomOut
} from 'lucide-react'
import type { FilterSpecification,GeoJSONSource,LayerSpecification,Map as MapLibreMap } from 'maplibre-gl'
import type { CSSProperties } from 'react'
import { memo,useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore } from 'react'
import { erNotat,skrevetNår } from '../lib/annotations'
import type { UnderlagId } from '../lib/bakgrunnskart'
import { UNDERLAG,underlag } from '../lib/bakgrunnskart'
import { norskDato } from '../lib/eksport'
import { mmToSynth,synthToMm } from '../lib/geo'
import type {
Boks,
Kartobjekt,
Kartutkast,
SnappTreff,
Tegnepunkt,
Utkastkonflikt
} from '../lib/kartobjekt'
import {
FLATEOBJEKT,
LINJEOBJEKT,
PUNKTOBJEKT,
ankernaboer,
antallEndringer,
avstandTil,
avstandTilKant,
boksRundt,
dreidOm,
endringslogg,
erKontrollpunkt,
erTomt,
flyttet,
gjeldende,
hullMed,
klippFlate,
klippLinje,
kontrollarmer,
låstVinkel,
medBuer,
medEndret,
medFlyttetPunkt,
medHull,
medNytt,
medNyttPunkt,
medVinkel,
midtenAv,
nærmesteSted,
objekterI,
objekterVed,
polylinjer,
punktVed,
punkthåndtak,
rettvinklet,
rettvinkletPunkt,
slåttSammen,
snappPunkt,
snudd,
utenHull,
utenObjekt,
utenPunkt,
vinkelI,
} from '../lib/kartobjekt'
import {
endredeNøkler,
medIRetting,
medRetting,
medRettingskommentar,
rettingFor,
rettingene,
utenIRetting,
utenRetting,
ventende,
} from '../lib/kartretting'
import { lesStreng,skrivStreng } from '../lib/lagring'
import { objektpost,type Tegner } from '../lib/kartutkastdeling'
import { pekepunkt } from '../lib/hender'
import { tegnerfarge } from '../lib/tegnerfarger'
import type { Angresvar } from '../lib/kartutkastkobling'
import { kanBrukeMin,medKonfliktvalg } from '../lib/utkastflytting'
import { minstemålsgrunnlag,underMinstemål } from '../lib/minstemal'
import type { Kartredigering,Kartsymbol } from '../lib/ocadMap'
import { åpneKartredigering } from '../lib/ocadMap'
import { karttegnelaget } from '../lib/karttegnelag'
import { needsGlyphs } from '../lib/ocadStil'
import { kanRedigeres,ocadVersjon } from '../lib/ocadVersjon'
import { omapFormat } from '../lib/omapLes'
import { rettMotNaboer } from '../lib/rettLinje'
import type { Kartutsnitt } from '../lib/sistevisning'
import { luftRundt,useKartUnderLinjene } from '../lib/helskjerm'
import { useBredSkjerm,useMediaQuery } from '../lib/skjerm'
import { ArkHank,Portal } from './Ark'
import { type Verktøyvalg,Verktøyark,Verktøyskinne } from './Verktoyark'
import { Kartvenstre,Kortfliser,Kortlagring,Områdekort,useUlagretPrikk } from './Omradekort'
import { somFliser } from './VerktoyMeny'
import { Hurtigtaster } from './Hurtigtaster'
import { Tegnere } from './Tegnere'
import { visHender } from './kartlagHender'
import './Kartredigerer.css'
import { type Drag,type Dreiing,type Kontekstmeny,type Props,type Verktøy,delingsstatus,BAKGRUNNSVALG,BAKGRUNN_JUSTERING,BUEVALG,DREIESTEG,HURTIGTASTER,ANDREKILDE,INGEN_KOMMENTARER,INGEN_KONFLIKTER,INGEN_SYMBOLER,KARTDEKKEVNE,MAC,MAKS_PANELBREDDE,MAKS_PUNKTHÅNDTAK,MERKEKILDE,MIN_PANELBREDDE,MOD,PANELBREDDE,RETTINGSMODUS,RETTMODUSVALG,SIDESPALTE_SAMMEN,SNAPPVALG,Symbolikon,Symbolvelger,TOM,TREFF_PX,TYPENAVN,TYPE_BESTEMT,Tips,UTKASTKILDE,VERKTØY,VIS_ANDRES,VIS_HJELP,VIS_KOMMENTARER,eiendoms,husk,konflikttekst,lagMarkørbilde,lestBakgrunn,lestBakgrunnJustering,lestBuevalg,lestKartdekkevne,lestPanelbredde,lestRettModus,lestRettingsmodus,lestSnapp,lestVisAndres,lestVisHjelp,lestVisKommentarer,utenFokus } from './KartredigererHjelpere'
import { utkastlag } from '../lib/utkastlag'
import { MapView } from './MapView'
import { KartversjonVarselDialog,skalVarsleOmOriginalfil } from './OriginalfilVarsel'
import type { BakgrunnJustering,Bakgrunnslag } from './bakgrunnslag'
import { STANDARD_BAKGRUNN_JUSTERING,kobleBakgrunnslag } from './bakgrunnslag'
import { useAltKeyRef,useShiftKeyRef } from './editorHooks'
import {
Ikon90Modus,
IkonBuer,
IkonFjernPunkt,
IkonLagHull,
IkonNyttPunkt,
IkonRetteVinkler,
IkonSlåSammen
} from './ikoner'
export { lestBakgrunnJustering,lestRettModus,lestSnapp,lestVisKommentarer } from './KartredigererHjelpere'

export default memo(function Kartredigerer({
  hode,
  fot,
  kort,
  menyrader,
  opptatt = false,
  kartRevId,
  hentKart,
  kobling,
  versjon,
  onLagre,
  nesteVersjon,
  paatrykk,
  visMålestokk,
  onVekslMålestokk,
  kropp,
  georef,
  spor,
  onVelgSpor,
  kartkommentarer,
  onByttStatus,
}: Props) {
  const bredSkjerm = useBredSkjerm()
  /** Med mus kan man panorere med mellomrom og avslutte med høyreklikk; uten sier meldingene noe annet. */
  const harMus = useMediaQuery('(hover: hover) and (pointer: fine)')
  /** På en telefon: arket med verktøyene eller symbolene. */
  const [ark, setArk] = useState<'verktøy' | 'symboler' | null>(null)
  const appRef = useRef<HTMLDivElement>(null)
  useKartUnderLinjene(appRef, !bredSkjerm)
  const [red, setRed] = useState<Kartredigering | null>(null)
  const [feil, setFeil] = useState<string | null>(null)

  /** Utkastet, som kan være felles med laget. Se lib/kartutkastkobling.ts. */
  const bilde = useSyncExternalStore(kobling.abonner, kobling.hentBilde)
  const { utkast } = bilde
  /** Det som ikke kunne følge med til denne kartversjonen, til brukeren har valgt. */
  const konflikter = utkast.konflikter ?? INGEN_KONFLIKTER
  /** Konflikten som er trykket på, vist i kartet med begge utgavene. */
  const [vistKonflikt, setVistKonflikt] = useState<string | null>(null)
  /** På en telefon kan panelet med konfliktene lukkes; «Lag kartversjon» tar det fram igjen. */
  const [visKonflikter, setVisKonflikter] = useState(true)
  /** Om det de andre har endret, er merket med fargene deres. Huskes på enheten. */
  const [visAndres, setVisAndres] = useState(lestVisAndres)
  const vekslAndres = () => {
    setVisAndres(!visAndres)
    husk(VIS_ANDRES, visAndres ? 'av' : 'på')
  }
  const [verktøy, setVerktøy] = useState<Verktøy>('velg')
  const [symbol, setSymbol] = useState<Kartsymbol | null>(null)
  /**
   * Objektene som er valgt. Punktene i et objekt, og det som ellers gjelder ett
   * objekt, er bare framme når akkurat ett er valgt: da er det `valgt`.
   */
  const [valgte, setValgte] = useState<number[]>([])
  const valgt = valgte.length === 1 ? valgte[0]! : null
  const setValgt = useCallback((n: number | null) => setValgte(n === null ? [] : [n]), [])
  /** «Velg flere»: trykk legger til og tar ut, og et drag trekker en ramme. */
  const [flere, setFlere] = useState(false)
  /** Shift gjør det samme som «Velg flere» i Velg, og låser vinkler under tegning og flytting. */
  const shift = useShiftKeyRef()
  /** Alt/Option slår magnetisk snapping midlertidig av eller på. */
  const alt = useAltKeyRef()
  /** Ramma som trekkes for å velge alt inni den. */
  const [boks, setBoks] = useState<{
    fra: { x: number; y: number }
    til: { x: number; y: number }
  } | null>(null)
  const [valgtPunkt, setValgtPunkt] = useState<number | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [dragSnapp, setDragSnapp] = useState<SnappTreff | null>(null)
  const [dreiing, setDreiing] = useState<Dreiing | null>(null)
  const [tegnes, setTegnes] = useState<Tegnepunkt[]>([])
  /**
   * Punktet som settes mens musa holdes nede med buer på, og håndtaket som
   * dras ut fra det. Det legges til i `tegnes` når musa slippes.
   */
  const [håndtak, setHåndtak] = useState<Required<Tegnepunkt> | null>(null)
  /** Der et klipp tvers over en flate begynner, til det andre trykket kommer. */
  const [klippFra, setKlippFra] = useState<{ nøkkel: number; x: number; y: number } | null>(null)
  /** Hvorfor det siste trykket ikke gjorde noe. Står til neste trykk. */
  const [varsel, setVarsel] = useState<string | null>(null)
  /** Om stykkene som tegnes blir myke buer. Valget huskes på enheten. */
  const [buer, setBuer] = useState(lestBuevalg)
  /** Om 90°-modus (ortogonal tegning) er på. Utelukker buer, og huskes på enheten. */
  const [rettModus, setRettModus] = useState(() => !lestBuevalg() && lestRettModus())
  /** Om magnetisk snapping til punkter og linjer er på. Huskes på enheten. */
  const [snapp, setSnapp] = useState(lestSnapp)
  const vekslBuer = useCallback(() => {
    setBuer((b) => {
      const neste = !b
      husk(BUEVALG, neste ? '1' : '0')
      if (neste) {
        setRettModus(false)
        husk(RETTMODUSVALG, '0')
      }
      return neste
    })
  }, [])
  const vekslRettModus = useCallback(() => {
    setRettModus((r) => {
      const neste = !r
      husk(RETTMODUSVALG, neste ? '1' : '0')
      if (neste) {
        setBuer(false)
        husk(BUEVALG, '0')
      }
      return neste
    })
  }, [])
  const vekslSnapp = useCallback(() => {
    setSnapp((s) => {
      const neste = !s
      husk(SNAPPVALG, neste ? '1' : '0')
      return neste
    })
  }, [])
  /** Kopierte objekter til ⌘C / ⌘V. */
  const [utklipp, setUtklipp] = useState<Kartobjekt[]>([])
  /** Sist brukte symbolnumre, til hurtigraden og bytte med X. */
  const [sistBrukteIder, setSistBrukteIder] = useState<number[]>([])
  const forrigeSymbol = useRef<Kartsymbol | null>(null)
  /** Høyreklikk-menyen over kartet. */
  const [kontekstmeny, setKontekstmeny] = useState<Kontekstmeny | null>(null)
  /** Bredden på sidepanelet på bred skjerm, justerbar ved å dra skillelinja. */
  const [panelBredde, setPanelBredde] = useState<number | null>(lestPanelbredde)
  const [sidespalteSammen, setSidespalteSammen] = useState(
    () => lesStreng(SIDESPALTE_SAMMEN) === '1' && !kobling.utkast.konflikter?.length,
  )
  const leggSidespalteSammen = (sammen: boolean) => {
    setSidespalteSammen(sammen)
    skrivStreng(SIDESPALTE_SAMMEN, sammen ? '1' : null)
  }
  /** Trigges når Shift eller Alt trykkes/slippes under tegning, så skissen oppdateres straks. */
  const [modTick, setModTick] = useState(0)
  const [peker, setPeker] = useState<{ x: number; y: number } | null>(null)
  const sistePeker = useRef<{ x: number; y: number } | null>(null)
  const pekerRamme = useRef<number | null>(null)
  const nestePeker = useRef<{ x: number; y: number } | null>(null)
  const trengerLivePeker = useRef(false)
  const flyttPeker = useCallback((p: { x: number; y: number } | null) => {
    sistePeker.current = p
    if (!trengerLivePeker.current) return
    nestePeker.current = p
    if (pekerRamme.current !== null) return
    pekerRamme.current = requestAnimationFrame(() => {
      pekerRamme.current = null
      setPeker(nestePeker.current)
    })
  }, [])
  useEffect(() => {
    return () => {
      if (pekerRamme.current !== null) cancelAnimationFrame(pekerRamme.current)
    }
  }, [])
  const [kart, setKart] = useState<MapLibreMap | null>(null)
  const [kartKlart, setKartKlart] = useState(false)
  const [bakgrunn, setBakgrunn] = useState<UnderlagId | null>(lestBakgrunn)
  const [bakgrunnSkjult, setBakgrunnSkjult] = useState(false)
  const [kartSkjult, setKartSkjult] = useState(false)
  const [opasitetMelding, setOpasitetMelding] = useState<string | null>(null)
  const opasitetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sistBakgrunn = useRef<UnderlagId | null>(lestBakgrunn())
  const [kartdekkevne, setKartdekkevne] = useState(lestKartdekkevne)
  useEffect(() => {
    return () => {
      if (opasitetTimer.current !== null) clearTimeout(opasitetTimer.current)
    }
  }, [])
  const visOpasitetKort = useCallback((tekst: string) => {
    setOpasitetMelding(tekst)
    if (opasitetTimer.current !== null) clearTimeout(opasitetTimer.current)
    opasitetTimer.current = setTimeout(() => {
      opasitetTimer.current = null
      setOpasitetMelding(null)
    }, 1500)
  }, [])
  const [bakgrunnJustering, setBakgrunnJustering] = useState<BakgrunnJustering>(
    lestBakgrunnJustering,
  )
  const [visBakgrunnPanel, setVisBakgrunnPanel] = useState<{ left: number; top: number } | null>(
    null,
  )
  const bakgrunnKnappRef = useRef<HTMLButtonElement>(null)
  const endreBakgrunnJustering = useCallback((del: Partial<BakgrunnJustering>) => {
    setBakgrunnJustering((forrige) => {
      const neste = { ...forrige, ...del }
      husk(BAKGRUNN_JUSTERING, JSON.stringify(neste))
      return neste
    })
  }, [])
  const harBakgrunnJustering =
    bakgrunnJustering.dekkevne !== STANDARD_BAKGRUNN_JUSTERING.dekkevne ||
    bakgrunnJustering.metning !== STANDARD_BAKGRUNN_JUSTERING.metning ||
    bakgrunnJustering.kontrast !== STANDARD_BAKGRUNN_JUSTERING.kontrast ||
    bakgrunnJustering.lysstyrke !== STANDARD_BAKGRUNN_JUSTERING.lysstyrke
  /** Om kartkommentarene vises, og den som er valgt i lista. */
  const [visKommentarer, setVisKommentarer] = useState(lestVisKommentarer)
  /**
   * «Kartretting»: det som er endret siden forrige retting, samles under én
   * kommentar til karttegneren (lib/kartretting.ts). Teksten som skrives nå.
   */
  const [rettingsmodus, setRettingsmodus] = useState(lestRettingsmodus)
  const [rettingstekst, setRettingstekst] = useState('')
  const [valgtKommentar, setValgtKommentar] = useState<string | null>(null)
  /** De løste står bare framme når man ber om dem («Vis løste» i lista). */
  const [visLøste, setVisLøste] = useState(false)
  const løsteKommentarer = useMemo(
    () => kartkommentarer.filter((a) => !erNotat(a) && a.status === 'løst'),
    [kartkommentarer],
  )
  const kommentarerÅVise = useMemo(
    () => (visLøste ? kartkommentarer : kartkommentarer.filter((a) => erNotat(a) || a.status !== 'løst')),
    [kartkommentarer, visLøste],
  )
  const visteKommentarer = visKommentarer ? kommentarerÅVise : INGEN_KOMMENTARER
  /** Tallet på knappen: det som gjenstår, ikke det som er løst. */
  const åpneKommentarer = kartkommentarer.length - løsteKommentarer.length
  /** Kommentaren som er trykket på, vist i et kort i kartet med «Løs». */
  const åpenKommentar = visKommentarer
    ? kartkommentarer.find((a) => a.id === valgtKommentar)
    : undefined
  const åpenKommentarLøst = åpenKommentar ? !erNotat(åpenKommentar) && åpenKommentar.status === 'løst' : false
  const bakgrunnslag = useRef<Bakgrunnslag | null>(null)
  const [lagrer, setLagrer] = useState(false)
  const [visTaster, setVisTaster] = useState(false)
  const [visHjelp, setVisHjelp] = useState(lestVisHjelp)
  const byttVisHjelp = (på: boolean) => {
    setVisHjelp(på)
    husk(VIS_HJELP, på ? 'på' : 'av')
  }
  const søkefelt = useRef<HTMLInputElement>(null)
  /** Der kartet sto sist, så en ny kartversjon åpner seg på samme sted. */
  const utsnitt = useRef<Kartutsnitt | null>(null)

  // --- Kartfila ---
  const hentKartRef = useRef(hentKart)
  hentKartRef.current = hentKart
  const kroppNøkkel = kropp
    ? `${kropp.minX}|${kropp.minY}|${kropp.maxX}|${kropp.maxY}`
    : ''
  const kroppRef = useRef(kropp)
  kroppRef.current = kropp
  useEffect(() => {
    let aktiv = true
    let åpnet: Kartredigering | null = null
    // En ny kartversjon eller et nytt arbeidsområde leser kartet på nytt.
    setRed(null)
    setKart(null)
    setKartKlart(false)
    void (async () => {
      try {
        const buffer = await hentKartRef.current()
        if (omapFormat(buffer)) {
          throw new Error(
            'Redigering av OpenOrienteering Mapper-kart (.omap/.xmap) støttes ikke ennå.',
          )
        }
        const sperre = kanRedigeres(ocadVersjon(buffer))
        if (sperre) throw new Error(sperre)
        const aktivKropp = kroppRef.current
        const lest = await åpneKartredigering(
          buffer,
          aktivKropp ? { ...aktivKropp, marginM: 0 } : undefined,
        )
        if (!aktiv) return lest.lukk()
        åpnet = lest
        setRed(lest)
      } catch (err) {
        if (aktiv) setFeil(err instanceof Error ? err.message : String(err))
      }
    })()
    return () => {
      aktiv = false
      åpnet?.lukk()
    }
  }, [kartRevId, kroppNøkkel])

  const iFila = useMemo(
    () => new Map((red?.objekter ?? []).map((o) => [o.nøkkel, o])),
    [red],
  )
  const fraFila = useCallback((nøkkel: number) => iFila.get(nøkkel), [iFila])
  const symboler = useMemo(
    () => new Map((red?.symboler ?? []).map((s) => [s.sym, s])),
    [red],
  )
  /** Ikonene i symbolvelgeren, som adresser til PNG-er tegnet av arbeideren. */
  const [ikoner, setIkoner] = useState<Map<number, string>>(() => new Map())
  useEffect(() => {
    if (!red || typeof URL.createObjectURL !== 'function') return
    let aktiv = true
    const adresser = new Map<number, string>()
    const px = Math.min(128, Math.round(36 * (window.devicePixelRatio || 1)))
    void red.ikoner(red.symboler, px).then((bilder) => {
      if (!aktiv) return
      for (const [sym, blob] of Object.entries(bilder)) {
        adresser.set(Number(sym), URL.createObjectURL(blob))
      }
      setIkoner(adresser)
    })
    return () => {
      aktiv = false
      for (const a of adresser.values()) URL.revokeObjectURL(a)
      setIkoner(new Map())
    }
  }, [red])
  const utstrekning = useCallback((sym: number) => symboler.get(sym)?.utstrekning ?? 0, [symboler])

  /** Objektene slik kartet er nå: fila med utkastet lagt på. */
  const alle = useCallback(
    function* (): Generator<Kartobjekt> {
      const slettet = new Set(utkast.slettet)
      for (const o of red?.objekter ?? []) {
        if (slettet.has(o.nøkkel)) continue
        yield utkast.endret[o.nøkkel] ?? o
      }
      yield* utkast.nye
    },
    [red, utkast],
  )

  const valgtObjekt = valgt === null ? undefined : gjeldende(utkast, valgt, fraFila)
  const valgteObjekter = useMemo(
    () =>
      valgte
        .map((n) => gjeldende(utkast, n, fraFila))
        .filter((o): o is Kartobjekt => o !== undefined),
    [valgte, utkast, fraFila],
  )

  /** Endret, men ikke med i noen kartretting ennå, og rettingene som er lagret. */
  // I et felles utkast er det bare det brukeren selv har endret: rettingen skal ikke
  // samle opp det en annen holder på med.
  const venter = useMemo(
    () => ventende(bilde.utkast).filter((n) => kobling.erMitt(n)),
    [bilde, kobling],
  )
  const lagredeRettinger = useMemo(() => rettingene(utkast), [utkast])
  /** Objektet slik det er nå, eller slik det var for et slettet. */
  const objektFor = useCallback(
    (n: number) => gjeldende(utkast, n, fraFila) ?? fraFila(n),
    [utkast, fraFila],
  )
  /** Det som gjelder nå for et objekt i konflikt; det kan være endret siden konflikten oppsto. */
  const stårNå = useCallback(
    (k: Utkastkonflikt) => (k.nøkkel === undefined ? k.deres : gjeldende(utkast, k.nøkkel, fraFila)),
    [utkast, fraFila],
  )
  const delnavn = (n: number) => {
    const o = objektFor(n)
    const s = o ? symboler.get(o.sym) : undefined
    const slag = n < 0 ? 'Nytt' : utkast.slettet.includes(n) ? 'Slettet' : 'Endret'
    return { slag, symbol: s ? `${s.nummer} ${s.navn}` : 'Ukjent symbol' }
  }

  /** Hvem i laget som endret objektet sist, eller `null` når det var brukeren selv. */
  const avHvem = (n: number) => kobling.avPost(objektpost(n))

  /**
   * Et grep. `fortsetter` er navnet på noe som pågår, som når dreiningen dras
   * fram og tilbake: da blir det ett steg å angre, ikke ett per grad. Grepet er
   * regnet av `utkast` slik det sto på skjermen, og koblingen legger det på det
   * som gjelder nå, så noe laget nettopp tegnet, ikke forsvinner.
   */
  const gjør = useCallback(
    (neste: Kartutkast, fortsetter?: string) => kobling.gjør(neste, fortsetter, utkast),
    [kobling, utkast],
  )
  useEffect(() => kobling.nyttSteg(), [kobling, valgte])

  // Utkastet hører til kartversjonen. Byttes den — en annen i laget lagde en ny,
  // eller det kom et nytt kart — kommer det en ny kobling, med utkastet slik det
  // er flyttet dit (lib/utkastflytting.ts). Det som var valgt, var objekter i den
  // gamle fila.
  const forrigeKobling = useRef(kobling)
  useEffect(() => {
    if (forrigeKobling.current === kobling) return
    forrigeKobling.current = kobling
    setValgte([])
    setValgtPunkt(null)
    setKlippFra(null)
    setDrag(null)
    setDreiing(null)
    setVistKonflikt(null)
    if (kobling.utkast.konflikter?.length) {
      setVisKonflikter(true)
      setSidespalteSammen(false)
    }
  }, [kobling])
  // Noe brukeren gjorde, ble en konflikt med det en annen gjorde: panelet fram.
  useEffect(() => {
    kobling.onKonflikt = () => {
      setVisKonflikter(true)
      setSidespalteSammen(false)
    }
    return () => {
      kobling.onKonflikt = null
    }
  }, [kobling])

  /** Sier fra når noe ikke ble angret, fordi en annen har endret det siden. */
  const etterAngring = useCallback(({ hoppet, av }: Angresvar) => {
    setValgtPunkt(null)
    if (hoppet === 0) return
    const hvem = av.length > 0 ? av.join(' og ') : 'En annen'
    setVarsel(`${hvem} har endret ${hoppet === 1 ? 'objektet' : `${hoppet} av objektene`} siden, så det står.`)
  }, [])
  const angre = useCallback(() => etterAngring(kobling.angre()), [kobling, etterAngring])
  const gjørOm = useCallback(() => etterAngring(kobling.gjørOm()), [kobling, etterAngring])

  // --- Kartlagene ---
  const grunnfiltre = useRef(new Map<string, FilterSpecification | undefined>())
  const sisteSkjulte = useRef<string | null>(null)
  // Stilen kartet er laget av. Kartet lages på nytt når den byttes.
  const kartstil = useRef<LayerSpecification[]>([])
  kartstil.current = red?.mapData.style ?? []
  useEffect(() => {
    if (!kart) return
    setKartKlart(false)
    const rigg = () => {
      if (kart.getSource(UTKASTKILDE)) return
      const alleLag = kart.getStyle().layers ?? []
      const lag = alleLag.filter((l) => 'source' in l && l.source === 'kart')
      kart.addSource(UTKASTKILDE, { type: 'geojson', data: TOM })
      kart.addSource(MERKEKILDE, { type: 'geojson', data: TOM })
      grunnfiltre.current = new Map()
      sisteSkjulte.current = null
      for (const l of lag) {
        grunnfiltre.current.set(l.id, 'filter' in l ? (l.filter as FilterSpecification | undefined) : undefined)
      }
      // Tvillingene ligger rett over lagene sine, så fargerekkefølgen holder, og
      // symbolene kartet ikke bruker, har lag bare her.
      const stil = kartstil.current.filter((l) => !needsGlyphs(l))
      for (const { lag: l, under } of utkastlag(stil, 'kropp')) {
        kart.addLayer({ ...l, id: `${l.id}@utkast`, source: UTKASTKILDE } as never, under)
      }
      // Det de andre har endret (svakt) og valgt (tydelig), under brukerens eget valg.
      kart.addSource(ANDREKILDE, { type: 'geojson', data: TOM })
      const andreStrek = (slag: string): FilterSpecification => [
        'all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'slag'], slag],
      ]
      kart.addLayer({
        id: 'kart-andre-endret',
        type: 'line',
        source: ANDREKILDE,
        filter: andreStrek('endret'),
        paint: { 'line-color': ['get', 'farge'], 'line-width': 7, 'line-opacity': 0.35 },
      })
      // En klar strek i midten: på en tykk kurve forsvant det svake merket.
      kart.addLayer({
        id: 'kart-andre-endret-midt',
        type: 'line',
        source: ANDREKILDE,
        filter: andreStrek('endret'),
        paint: { 'line-color': ['get', 'farge'], 'line-width': 2 },
      })
      kart.addLayer({
        id: 'kart-andre-slettet',
        type: 'line',
        source: ANDREKILDE,
        filter: andreStrek('slettet'),
        paint: { 'line-color': ['get', 'farge'], 'line-width': 2, 'line-opacity': 0.7, 'line-dasharray': [2, 2] },
      })
      kart.addLayer({
        id: 'kart-andre-valgt-kant',
        type: 'line',
        source: ANDREKILDE,
        filter: andreStrek('valgt'),
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.8 },
      })
      kart.addLayer({
        id: 'kart-andre-valgt',
        type: 'line',
        source: ANDREKILDE,
        filter: andreStrek('valgt'),
        paint: { 'line-color': ['get', 'farge'], 'line-width': 3 },
      })
      kart.addLayer({
        id: 'kart-andre-punkt',
        type: 'circle',
        source: ANDREKILDE,
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 10,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': ['get', 'farge'],
          'circle-stroke-width': 4,
          'circle-stroke-opacity': 0.45,
        },
      })
      // Hvit kant under den blå streken, så markeringen synes på alle farger.
      kart.addLayer({
        id: 'kart-merke-kant',
        type: 'line',
        source: MERKEKILDE,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['!', ['in', ['get', 'slag'], ['literal', ['hjelp', 'guide', 'arm']]]],
        ],
        paint: { 'line-color': '#ffffff', 'line-width': 5, 'line-opacity': 0.75 },
      })
      kart.addLayer({
        id: 'kart-merke-linje',
        type: 'line',
        source: MERKEKILDE,
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['!', ['in', ['get', 'slag'], ['literal', ['hjelp', 'guide', 'arm']]]],
        ],
        paint: {
          'line-color': ['match', ['get', 'slag'], 'deres', '#e65100', '#0a66ff'],
          'line-width': ['match', ['get', 'slag'], 'deres', 3, 'min', 3, 2],
          'line-dasharray': [2, 1.5],
        },
      })
      // Dempet hjelpelinje sendt ut fra startpunktet i 90°-modus før man snapper inn.
      kart.addLayer({
        id: 'kart-merke-guide',
        type: 'line',
        source: MERKEKILDE,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'slag'], 'guide']],
        paint: {
          'line-color': '#1b8a3f',
          'line-width': 1.4,
          'line-opacity': 0.45,
          'line-dasharray': [4, 4],
        },
      })
      // Hjelpelinjer for 90°-modus (hjørnemerke og aktiv lukkelinje mot startpunktet).
      kart.addLayer({
        id: 'kart-merke-hjelp',
        type: 'line',
        source: MERKEKILDE,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'slag'], 'hjelp']],
        paint: { 'line-color': '#1b8a3f', 'line-width': 2, 'line-dasharray': [3, 2] },
      })
      // Tynne, heltrukne tangentarmer mellom ankerpunkt og bézierhåndtak.
      kart.addLayer({
        id: 'kart-merke-arm-kant',
        type: 'line',
        source: MERKEKILDE,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'slag'], 'arm']],
        paint: { 'line-color': '#ffffff', 'line-width': 3.5, 'line-opacity': 0.8 },
      })
      kart.addLayer({
        id: 'kart-merke-arm',
        type: 'line',
        source: MERKEKILDE,
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'slag'], 'arm']],
        paint: { 'line-color': '#8b2cf5', 'line-width': 1.5 },
      })
      const bilder: [string, 'firkant' | 'sirkel', string, string, number][] = [
        ['kart-anker', 'firkant', '#ffffff', '#0a66ff', 14],
        ['kart-anker-valgt', 'firkant', '#0a66ff', '#ffffff', 16],
        ['kart-handtak', 'sirkel', '#f3e8ff', '#8b2cf5', 13],
        ['kart-handtak-valgt', 'sirkel', '#8b2cf5', '#ffffff', 15],
      ]
      let harBilder = true
      for (const [navn, form, fyll, kant, størrelse] of bilder) {
        if (!kart.hasImage(navn)) {
          const bilde = lagMarkørbilde(form, fyll, kant, størrelse, 2)
          if (bilde) kart.addImage(navn, bilde, { pixelRatio: 2 })
          else harBilder = false
        }
      }
      kart.addLayer({
        id: 'kart-merke-punkt',
        type: 'circle',
        source: MERKEKILDE,
        filter: harBilder
          ? [
              'all',
              ['==', ['geometry-type'], 'Point'],
              ['in', ['get', 'slag'], ['literal', ['ring', 'min-ring', 'deres-ring', 'snapp', 'snapp-start']]],
            ]
          : ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': [
            'match',
            ['get', 'slag'],
            'ring',
            11,
            'min-ring',
            11,
            'deres-ring',
            14,
            'snapp',
            8,
            'snapp-start',
            8,
            'kontroll',
            4,
            'kontroll-valgt',
            5,
            5,
          ],
          'circle-color': [
            'match',
            ['get', 'slag'],
            'ring',
            'rgba(0,0,0,0)',
            'min-ring',
            'rgba(0,0,0,0)',
            'deres-ring',
            'rgba(0,0,0,0)',
            'snapp',
            'rgba(255,109,0,0.18)',
            'snapp-start',
            'rgba(27,138,63,0.2)',
            'valgt',
            '#0a66ff',
            'kontroll',
            '#f3e8ff',
            'kontroll-valgt',
            '#8b2cf5',
            '#ffffff',
          ],
          'circle-stroke-color': [
            'match',
            ['get', 'slag'],
            'deres-ring',
            '#e65100',
            'snapp',
            '#e86a00',
            'snapp-start',
            '#1b8a3f',
            'kontroll',
            '#8b2cf5',
            'kontroll-valgt',
            '#ffffff',
            '#0a66ff',
          ],
          'circle-stroke-width': 2,
        },
      })
      if (harBilder) {
        kart.addLayer({
          id: 'kart-merke-ikon',
          type: 'symbol',
          source: MERKEKILDE,
          filter: [
            'all',
            ['==', ['geometry-type'], 'Point'],
            ['in', ['get', 'slag'], ['literal', ['punkt', 'valgt', 'kontroll', 'kontroll-valgt']]],
          ],
          layout: {
            'icon-image': [
              'match',
              ['get', 'slag'],
              'valgt',
              'kart-anker-valgt',
              'kontroll',
              'kart-handtak',
              'kontroll-valgt',
              'kart-handtak-valgt',
              'kart-anker',
            ],
            'symbol-sort-key': [
              'match',
              ['get', 'slag'],
              'kontroll',
              1,
              'punkt',
              2,
              'kontroll-valgt',
              3,
              4,
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        })
      }
      setKartKlart(true)
    }
    // Stilen kan være lastet uten at kartet er ferdig med dataene, og omvendt:
    // den første av hendelsene som kommer, rigger lagene.
    if (kart.isStyleLoaded()) rigg()
    else {
      kart.once('load', rigg)
      kart.once('idle', rigg)
    }
    return () => {
      kart.off('load', rigg)
      kart.off('idle', rigg)
    }
  }, [kart])

  // --- Bakgrunnskartet under, se components/bakgrunnslag.ts ---
  const crs = red?.mapData.crs
  useEffect(() => {
    if (!kart || !kartKlart || !georef || !crs) return
    const lag = kobleBakgrunnslag(
      kart,
      crs,
      georef,
      (id, kilde) => kilde === 'kart' || kilde === UTKASTKILDE || id.startsWith('kartbilde-'),
    )
    bakgrunnslag.current = lag
    return () => {
      lag.fjern()
      bakgrunnslag.current = null
    }
  }, [kart, kartKlart, georef, crs])
  useEffect(() => {
    const lag = bakgrunnslag.current
    if (!lag) return
    const aktivBakgrunn = bakgrunnSkjult ? null : bakgrunn
    lag.settKropp(kropp)
    lag.settKilde(aktivBakgrunn)
    // Uten bakgrunn er det ingen grunn til å tone ned kartet.
    lag.settKartdekkevne(aktivBakgrunn ? (kartSkjult ? 0 : kartdekkevne) : 1)
    lag.settJustering(bakgrunnJustering)
  }, [bakgrunn, bakgrunnSkjult, kartSkjult, kartdekkevne, bakgrunnJustering, kropp, kart, kartKlart, georef, crs])

  useEffect(() => {
    if (!visBakgrunnPanel) return
    if (!bakgrunn || !georef) {
      setVisBakgrunnPanel(null)
      return
    }
    const lukk = (ev: MouseEvent) => {
      const mål = ev.target
      if (
        mål instanceof Element &&
        (mål.closest('.kartred-bakgrunn-panel') || mål.closest('.kartred-bakgrunn-juster'))
      ) {
        return
      }
      setVisBakgrunnPanel(null)
    }
    const lukkEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setVisBakgrunnPanel(null)
    }
    window.addEventListener('mousedown', lukk)
    window.addEventListener('keydown', lukkEsc)
    return () => {
      window.removeEventListener('mousedown', lukk)
      window.removeEventListener('keydown', lukkEsc)
    }
  }, [visBakgrunnPanel, bakgrunn, georef])

  // Kartets egne piltaster ville flyttet kartet en gang til, og et dobbeltklikk
  // mens en linje eller flate tegnes skal avslutte den, ikke zoome inn.
  useEffect(() => {
    if (!kart) return
    kart.keyboard.disable()
    if (verktøy === 'velg') kart.doubleClickZoom.enable()
    else kart.doubleClickZoom.disable()
  }, [kart, verktøy])

  // Lukk høyreklikk-menyen når kartet flyttes eller noe annet åpnes.
  useEffect(() => {
    if (!kontekstmeny) return
    const lukk = () => setKontekstmeny(null)
    window.addEventListener('mousedown', lukk)
    window.addEventListener('blur', lukk)
    kart?.on('movestart', lukk)
    return () => {
      window.removeEventListener('mousedown', lukk)
      window.removeEventListener('blur', lukk)
      kart?.off('movestart', lukk)
    }
  }, [kontekstmeny, kart])

  // Utkastet i kartet: skjul det som er slettet eller endret, tegn det nye.
  const tegnerunde = useRef(0)
  useEffect(() => {
    if (!kart || !kartKlart || !red) return
    // Den raske tegneren har kartet i ett lag, som selv skjuler det som er endret.
    const raskt = karttegnelaget(kart)
    const skjulte = [...utkast.slettet, ...Object.keys(utkast.endret).map(Number)]
    const skjulteNøkkel = skjulte.length === 0 ? '' : skjulte.join(',')
    if (!raskt && sisteSkjulte.current !== skjulteNøkkel) {
      sisteSkjulte.current = skjulteNøkkel
      const skjul: FilterSpecification = [
        '!',
        ['in', ['get', 'o'], ['literal', skjulte]],
      ] as FilterSpecification
      for (const [id, filter] of grunnfiltre.current) {
        if (!kart.getLayer(id)) continue
        kart.setFilter(
          id,
          skjulte.length === 0
            ? (filter ?? null)
            : filter
              ? (['all', filter, skjul] as FilterSpecification)
              : skjul,
        )
      }
    }
    const runde = ++tegnerunde.current
    void red.tegn([...utkast.nye, ...Object.values(utkast.endret)]).then(({ features, geometri }) => {
      if (runde !== tegnerunde.current) return
      if (raskt) {
        // Samtidig, så et endret objekt verken blinker bort eller står dobbelt.
        raskt.settSkjulte(skjulte)
        raskt.settUtkast(geometri)
        return
      }
      const kilde = kart.getSource(UTKASTKILDE) as GeoJSONSource | undefined
      kilde?.setData({ type: 'FeatureCollection', features })
    }).catch((feil: unknown) => {
      // Lukkes redigereren mens det tegnes, er det ingenting å si fra om.
      if (runde === tegnerunde.current) console.error('[kartredigerer]', feil)
    })
    return () => {
      tegnerunde.current++
    }
  }, [kart, kartKlart, red, utkast])

  // Objektet slik det ser ut mens det dras.
  const vistValgt = useMemo(() => {
    if (!valgtObjekt) return undefined
    if (dreiing) return dreidOm(valgtObjekt, dreiing.cx, dreiing.cy, dreiing.grader)
    if (!drag) return valgtObjekt
    if (drag.punkt === null) return flyttet(valgtObjekt, drag.dx, drag.dy)
    const p = valgtObjekt.punkter[drag.punkt]
    return p ? medFlyttetPunkt(valgtObjekt, drag.punkt, p.x + drag.dx, p.y + drag.dy) : valgtObjekt
  }, [valgtObjekt, drag, dreiing])

  /**
   * Ankerpunktet som dras, i kartets millimeter: MapView skjuler pekeren og
   * setter et trådkors der (`sikte`), så man ser hvor punktet havner.
   */
  const sikte = useMemo(() => {
    if (!drag || drag.punkt === null || !valgtObjekt || valgteObjekter.length > 1) return null
    const p = valgtObjekt.punkter[drag.punkt]
    return p ? { x: (p.x + drag.dx) / 100, y: (p.y + drag.dy) / 100 } : null
  }, [drag, valgtObjekt, valgteObjekter.length])

  // Flere valgte, slik de ser ut mens de dras.
  const visteFlere = useMemo(() => {
    if (valgteObjekter.length < 2) return []
    if (dreiing) {
      return valgteObjekter.map((o) => dreidOm(o, dreiing.cx, dreiing.cy, dreiing.grader))
    }
    if (!drag || drag.punkt !== null) return valgteObjekter
    return valgteObjekter.map((o) => flyttet(o, drag.dx, drag.dy))
  }, [valgteObjekter, drag, dreiing])

  /** Midten «Roter» dreier om: fast mens det dras, ellers midten av det valgte. */
  const dreiemidte = useMemo(
    () =>
      dreiing
        ? { x: dreiing.cx, y: dreiing.cy }
        : verktøy === 'roter'
          ? midtenAv(valgteObjekter)
          : null,
    [dreiing, verktøy, valgteObjekter],
  )

  // Synsfeltet i kartets koordinater (hundredels mm), så et langt objekt får
  // punkthåndtak der man ser på det. Oppdateres når kartet har flyttet seg.
  const [synsfelt, setSynsfelt] = useState<Boks | null>(null)
  useEffect(() => {
    if (!kart || !kartKlart || !crs) return
    const oppdater = () => {
      const c = kart.getCanvas()
      const w = c.clientWidth
      const h = c.clientHeight
      const hjørner = [
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ].map(([x, y]) => {
        const ll = kart.unproject([x!, y!])
        const [mx, my] = synthToMm(ll.lng, ll.lat, crs)
        return { x: mx * 100, y: my * 100 }
      })
      setSynsfelt(boksRundt(hjørner))
    }
    oppdater()
    kart.on('moveend', oppdater)
    kart.on('resize', oppdater)
    return () => {
      kart.off('moveend', oppdater)
      kart.off('resize', oppdater)
    }
  }, [kart, kartKlart, crs])

  // --- De andre i laget ---
  /** Objektene en annen har valgt, slik de er nå. */
  const objekterTil = useCallback(
    (t: Tegner) => t.valgt.map(objektFor).filter((o): o is Kartobjekt => o !== undefined),
    [objektFor],
  )
  const framme = hode !== null
  // Hvor brukeren selv holder på, til de andre.
  useEffect(() => {
    if (!framme) return kobling.settHer(null)
    kobling.settHer({
      valgt: valgte,
      ...(synsfelt
        ? {
            utsnitt: [synsfelt.minX, synsfelt.minY, synsfelt.maxX, synsfelt.maxY].map(Math.round) as [
              number,
              number,
              number,
              number,
            ],
          }
        : {}),
    })
  }, [kobling, framme, valgte, synsfelt])
  useEffect(() => () => kobling.settHer(null), [kobling])

  // Omrissene i fargene deres: det de har endret i utkastet, og det de har valgt.
  useEffect(() => {
    if (!kart || !kartKlart || !crs) return
    const features: Feature[] = []
    const omriss = (o: Kartobjekt, farge: string, slag: string) => {
      const properties = { farge, slag }
      const pos = (x: number, y: number) => mmToSynth(x / 100, y / 100, crs)
      if (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) {
        for (const p of polylinjer(o)) {
          if (p.x.length < 2) continue
          features.push({
            type: 'Feature',
            properties,
            geometry: { type: 'LineString', coordinates: Array.from(p.x, (x, i) => pos(x, p.y[i]!)) },
          })
        }
      } else if (o.punkter[0] && slag !== 'valgt') {
        // Et valgt punkt har ringen ved hånda.
        features.push({
          type: 'Feature',
          properties,
          geometry: { type: 'Point', coordinates: pos(o.punkter[0].x, o.punkter[0].y) },
        })
      }
    }
    const valgtNå = new Set(bilde.andre.flatMap((t) => t.valgt))
    if (visAndres) {
      const slettet = new Set(bilde.utkast.slettet)
      for (const { nøkkel, av } of kobling.andres()) {
        const o = valgtNå.has(nøkkel) ? undefined : objektFor(nøkkel)
        if (o) omriss(o, tegnerfarge(av), slettet.has(nøkkel) ? 'slettet' : 'endret')
      }
    }
    for (const t of bilde.andre) for (const o of objekterTil(t)) omriss(o, tegnerfarge(t.navn), 'valgt')
    const kilde = kart.getSource(ANDREKILDE) as GeoJSONSource | undefined
    kilde?.setData({ type: 'FeatureCollection', features })
  }, [kart, kartKlart, crs, bilde, kobling, visAndres, objektFor, objekterTil])

  // Hånda med navnet, som peker på det hver av dem har valgt.
  useEffect(() => {
    if (!kart || !kartKlart || !crs) return
    return visHender(
      kart,
      bilde.andre.flatMap((t) => {
        const p = pekepunkt(objekterTil(t), synsfelt)
        if (!p) return []
        return [
          {
            id: t.enhet,
            navn: t.navn,
            farge: tegnerfarge(t.navn),
            lngLat: mmToSynth(p.x / 100, p.y / 100, crs) as [number, number],
            ...(p.punkt ? { ring: { px: 12 } } : {}),
          },
        ]
      }),
    )
  }, [kart, kartKlart, crs, bilde.andre, objekterTil, synsfelt])

  /** Treffavstanden i hundredels millimeter, ved zoomen kartet står på. */
  const treffradius = useCallback((): number => {
    if (!kart || !red) return 50
    const a = kart.unproject([0, 0])
    const b = kart.unproject([TREFF_PX, 0])
    const [ax, ay] = synthToMm(a.lng, a.lat, red.mapData.crs)
    const [bx, by] = synthToMm(b.lng, b.lat, red.mapData.crs)
    return Math.hypot(bx - ax, by - ay) * 100
  }, [kart, red])

  const tegner = verktøy === 'tegn' || verktøy === 'hull'
  const tegnerStrek = (verktøy === 'tegn' && symbol?.type !== PUNKTOBJEKT) || verktøy === 'hull'
  trengerLivePeker.current =
    Boolean(klippFra) ||
    (verktøy === 'tegn' && Boolean(symbol) && (tegnes.length > 0 || snapp)) ||
    (verktøy === 'hull' && Boolean(valgtObjekt) && (tegnes.length > 0 || snapp))

  // Oppdater tegneskissen straks når Shift eller Alt trykkes/slippes, uten å måtte røre musa.
  useEffect(() => {
    if (!tegner && !drag && !dreiing) return
    const endret = (ev: KeyboardEvent) => {
      if (ev.key === 'Shift' || ev.key === 'Alt') setModTick((n) => n + 1)
    }
    window.addEventListener('keydown', endret)
    window.addEventListener('keyup', endret)
    return () => {
      window.removeEventListener('keydown', endret)
      window.removeEventListener('keyup', endret)
    }
  }, [tegner, drag, dreiing])

  /**
   * Regner ut det nøyaktige neste punktet under tegning, med 90°-modus,
   * Shift-vinkellås og magnetisk snapping. Brukes både for forhåndsvisningen og
   * selve klikket, så det som vises på kartet er nøyaktig det som settes.
   */
  const beregnTegnepunkt = useCallback(
    (råX: number, råY: number, flate: boolean) => {
      const r = treffradius()
      const shiftPå = shift.current
      const snappPå = snapp !== alt.current
      const start = tegnes.length >= 2 ? tegnes[0]! : null

      if (rettModus && !buer && tegnerStrek) {
        if (tegnes.length === 0) {
          const treff = snappPå ? snappPunkt(alle(), råX, råY, r) : null
          return {
            x: treff ? treff.x : Math.round(råX),
            y: treff ? treff.y : Math.round(råY),
            vinkelrett: false,
            snappTreff: treff,
          }
        }
        if (tegnes.length === 1 && snappPå && !shiftPå) {
          const treff = snappPunkt(alle(), råX, råY, r)
          if (treff) return { x: treff.x, y: treff.y, vinkelrett: false, snappTreff: treff }
        }
        if (snappPå && start && tegnes.length >= 3 && Math.hypot(start.x - råX, start.y - råY) <= r * 1.25) {
          return {
            x: start.x,
            y: start.y,
            vinkelrett: false,
            snappTreff: { x: start.x, y: start.y, slag: 'start' as const },
          }
        }
        const rett = rettvinkletPunkt(
          tegnes,
          { x: råX, y: råY },
          flate,
          snappPå ? r * 1.4 : 0,
          shiftPå,
        )
        return {
          ...rett,
          snappTreff: rett.lukkelinje
            ? ({ x: rett.x, y: rett.y, slag: 'start' } as SnappTreff)
            : (null as SnappTreff | null),
        }
      }

      const siste = tegnes[tegnes.length - 1]
      const låst = shiftPå && siste ? låstVinkel(siste, { x: råX, y: råY }, 45) : null
      const bx = låst ? låst.x : Math.round(råX)
      const by = låst ? låst.y : Math.round(råY)
      if (snappPå && (!låst || start)) {
        const treff = snappPunkt(alle(), bx, by, r, {
          start: flate || tegnes.length >= 2 ? start : null,
        })
        if (treff && (!låst || treff.slag === 'start')) {
          return { x: treff.x, y: treff.y, vinkelrett: false, snappTreff: treff }
        }
      }
      return { x: bx, y: by, vinkelrett: false, snappTreff: null as SnappTreff | null }
    },
    [treffradius, shift, alt, snapp, rettModus, buer, tegnerStrek, tegnes, alle],
  )

  const beregnetPeker = useMemo(() => {
    void modTick
    if (!peker || !tegner) return null
    if (verktøy === 'tegn' && !symbol) return null
    const flate = verktøy === 'hull' || symbol?.type === FLATEOBJEKT
    return beregnTegnepunkt(peker.x * 100, peker.y * 100, flate)
  }, [peker, tegner, verktøy, symbol, beregnTegnepunkt, modTick])

  // Markeringen: omrisset av det valgte, punktene i det, og det som tegnes.
  useEffect(() => {
    if (!kart || !kartKlart || !red) return
    const crs = red.mapData.crs
    const pos = (x: number, y: number) => mmToSynth(x / 100, y / 100, crs)
    const features: Feature[] = []
    const punkt = (x: number, y: number, slag: string) =>
      features.push({
        type: 'Feature',
        properties: { slag },
        geometry: { type: 'Point', coordinates: pos(x, y) },
      })
    const linje = (xs: number[], ys: number[], slag = 'merke') =>
      features.push({
        type: 'Feature',
        properties: { slag },
        geometry: { type: 'LineString', coordinates: xs.map((x, i) => pos(x, ys[i]!)) },
      })

    const konflikt = konflikter.find((k) => k.id === vistKonflikt)
    if (konflikt) {
      // Den andres utgave under, brukerens over.
      for (const [o, slag] of [
        [stårNå(konflikt), 'deres'],
        [konflikt.min, 'min'],
      ] as const) {
        if (!o) continue
        if (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) {
          for (const p of polylinjer(o)) if (p.x.length > 1) linje(p.x, p.y, slag)
        } else if (o.punkter[0]) {
          punkt(o.punkter[0].x, o.punkter[0].y, `${slag}-ring`)
        }
      }
    }
    if (vistValgt) {
      if (vistValgt.type === LINJEOBJEKT || vistValgt.type === FLATEOBJEKT) {
        for (const p of polylinjer(vistValgt)) if (p.x.length > 1) linje(p.x, p.y)
        const synlige = punkthåndtak(vistValgt.punkter, synsfelt, MAKS_PUNKTHÅNDTAK, valgtPunkt)
        const synligMengde = new Set(synlige)
        for (const { anker, kontroll } of kontrollarmer(vistValgt, synligMengde)) {
          linje([anker.x, kontroll.x], [anker.y, kontroll.y], 'arm')
        }
        for (const i of synlige) {
          const p = vistValgt.punkter[i]!
          const erKontroll = erKontrollpunkt(p)
          punkt(
            p.x,
            p.y,
            i === valgtPunkt
              ? erKontroll
                ? 'kontroll-valgt'
                : 'valgt'
              : erKontroll
                ? 'kontroll'
                : 'punkt',
          )
        }
      } else {
        const p = vistValgt.punkter[0]
        if (p) punkt(p.x, p.y, 'ring')
      }
    }
    for (const o of visteFlere) {
      if (o.type === PUNKTOBJEKT) {
        const p = o.punkter[0]
        if (p) punkt(p.x, p.y, 'ring')
      } else if (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) {
        for (const p of polylinjer(o)) if (p.x.length > 1) linje(p.x, p.y)
      } else {
        // Tekst og annet uten strek å vise: ramma rundt punktene.
        const b = boksRundt(o.punkter)
        linje([b.minX, b.maxX, b.maxX, b.minX, b.minX], [b.minY, b.minY, b.maxY, b.maxY, b.minY])
      }
    }
    if (dreiemidte) {
      if (dreiing) linje([dreiemidte.x, dreiing.til.x], [dreiemidte.y, dreiing.til.y])
      punkt(dreiemidte.x, dreiemidte.y, 'valgt')
    }
    if (boks) {
      const { fra, til } = boks
      linje([fra.x, til.x, til.x, fra.x, fra.x], [fra.y, fra.y, til.y, til.y, fra.y])
    }
    if ((verktøy === 'tegn' || verktøy === 'hull') && tegnes.length > 0) {
      // Slik objektet blir om det avsluttes der pekeren står.
      const flate = verktøy === 'hull' || symbol?.type === FLATEOBJEKT
      const med = håndtak
        ? [...tegnes, håndtak]
        : beregnetPeker
          ? [...tegnes, { x: beregnetPeker.x, y: beregnetPeker.y, myk: buer }]
          : tegnes
      const skisse: Kartobjekt = {
        nøkkel: 0,
        sym: 0,
        type: flate && med.length > 2 ? FLATEOBJEKT : LINJEOBJEKT,
        ang: 0,
        punkter: medBuer(med, flate),
      }
      for (const p of polylinjer(skisse)) if (p.x.length > 1) linje(p.x, p.y)
      for (const p of tegnes) punkt(p.x, p.y, 'punkt')

      // 90°-hjørnemerke ved siste knekkpunkt, og lukkelinje mot startpunktet.
      if (beregnetPeker && !håndtak) {
        if (beregnetPeker.vinkelrett && tegnes.length >= 2) {
          const forrige = tegnes[tegnes.length - 2]!
          const nå = tegnes[tegnes.length - 1]!
          const l1 = Math.hypot(forrige.x - nå.x, forrige.y - nå.y)
          const l2 = Math.hypot(beregnetPeker.x - nå.x, beregnetPeker.y - nå.y)
          const s = Math.min(treffradius() * 1.15, l1 * 0.35, l2 * 0.35)
          if (s > 1 && l1 > 0 && l2 > 0) {
            const u1x = ((forrige.x - nå.x) / l1) * s
            const u1y = ((forrige.y - nå.y) / l1) * s
            const u2x = ((beregnetPeker.x - nå.x) / l2) * s
            const u2y = ((beregnetPeker.y - nå.y) / l2) * s
            linje(
              [nå.x + u1x, nå.x + u1x + u2x, nå.x + u2x],
              [nå.y + u1y, nå.y + u1y + u2y, nå.y + u2y],
              'hjelp',
            )
          }
        }
        if (beregnetPeker.lukkelinje) {
          const { fra, til } = beregnetPeker.lukkelinje
          linje([fra.x, til.x], [fra.y, til.y], 'hjelp')
        } else if (beregnetPeker.hjelpelinje) {
          const { fra, til } = beregnetPeker.hjelpelinje
          linje([fra.x, til.x], [fra.y, til.y], 'guide')
        }
      }
    }
    if (beregnetPeker?.snappTreff && !håndtak) {
      punkt(
        beregnetPeker.snappTreff.x,
        beregnetPeker.snappTreff.y,
        beregnetPeker.snappTreff.slag === 'start' ? 'snapp-start' : 'snapp',
      )
    }
    if (dragSnapp) {
      punkt(dragSnapp.x, dragSnapp.y, 'snapp')
    }
    // Håndtaket som dras ut, og det på punktet før: tynn, heltrukken arm gjennom
    // punktet mellom de to runde kontrollpunktene, med firkantet ankerpunkt i midten.
    const sisteSatt = tegnes[tegnes.length - 1]
    for (const h of [håndtak, sisteSatt]) {
      if ((verktøy !== 'tegn' && verktøy !== 'hull') || !h || !(h.hx || h.hy)) continue
      const hx = h.hx ?? 0
      const hy = h.hy ?? 0
      linje([h.x - hx, h.x + hx], [h.y - hy, h.y + hy], 'arm')
      punkt(h.x - hx, h.y - hy, h === håndtak ? 'kontroll-valgt' : 'kontroll')
      punkt(h.x + hx, h.y + hy, h === håndtak ? 'kontroll-valgt' : 'kontroll')
      punkt(h.x, h.y, 'punkt')
    }
    if (verktøy === 'klipp' && klippFra) {
      if (peker) linje([klippFra.x, peker.x * 100], [klippFra.y, peker.y * 100])
      punkt(klippFra.x, klippFra.y, 'valgt')
    }
    const kilde = kart.getSource(MERKEKILDE) as GeoJSONSource | undefined
    kilde?.setData({ type: 'FeatureCollection', features })
  }, [
    kart,
    kartKlart,
    red,
    vistValgt,
    visteFlere,
    dreiemidte,
    dreiing,
    boks,
    valgtPunkt,
    synsfelt,
    verktøy,
    tegnes,
    håndtak,
    peker,
    beregnetPeker,
    dragSnapp,
    symbol,
    buer,
    klippFra,
    treffradius,
    konflikter,
    vistKonflikt,
    stårNå,
  ])

  // --- Tegning ---
  const fullførTegning = useCallback(() => {
    if (verktøy === 'hull') {
      setTegnes([])
      setPeker(null)
      if (!valgtObjekt || tegnes.length < 3) return setVerktøy('velg')
      const medHullet = medHull(valgtObjekt, medBuer(tegnes, true))
      // Etter en feil står verktøyet framme, så hullet kan tegnes på nytt.
      if ('feil' in medHullet) return setVarsel(medHullet.feil)
      gjør(medEndret(utkast, medHullet))
      setVerktøy('velg')
      return
    }
    if (!symbol) return
    const minst = symbol.type === FLATEOBJEKT ? 3 : 2
    if (tegnes.length >= minst) {
      const { utkast: neste, nøkkel } = medNytt(utkast, {
        sym: symbol.sym,
        type: symbol.type,
        ang: 0,
        punkter: medBuer(tegnes, symbol.type === FLATEOBJEKT),
      })
      gjør(neste)
      setValgt(nøkkel)
    }
    setTegnes([])
  }, [symbol, tegnes, utkast, gjør, verktøy, valgtObjekt, setValgt])

  const velgVerktøy = useCallback((v: Verktøy) => {
    setVerktøy(v)
    setTegnes([])
    setPeker(null)
    setKlippFra(null)
    setHåndtak(null)
    setKontekstmeny(null)
    setVarsel(null)
    if (v === 'tegn') setValgt(null)
  }, [setValgt])

  /** Setter aktivt symbol, husker forrige for X-bytte og oppdaterer «Sist brukt». */
  const settAktivtSymbol = useCallback((s: Kartsymbol) => {
    setSymbol((nå) => {
      if (nå && nå.sym !== s.sym) forrigeSymbol.current = nå
      return s
    })
    setSistBrukteIder((liste) => [s.sym, ...liste.filter((id) => id !== s.sym)].slice(0, 8))
  }, [])

  const byttTilForrigeSymbol = useCallback(() => {
    const forrige = forrigeSymbol.current
    if (!forrige) return
    settAktivtSymbol(forrige)
    setVarsel(null)
    if (verktøy !== 'bytt') velgVerktøy('tegn')
  }, [settAktivtSymbol, verktøy, velgVerktøy])

  const sistBrukte = useMemo(
    () =>
      sistBrukteIder
        .map((id) => symboler.get(id))
        .filter((s): s is Kartsymbol => s !== undefined),
    [sistBrukteIder, symboler],
  )

  /**
   * Punktet som ligger under pekeren: helst et i det valgte objektet, der også
   * kontrollpunktene på kurvene kan gripes, ellers et ankerpunkt i et hvilket
   * som helst objekt.
   */
  const punktUnder = (x: number, y: number): { nøkkel: number; indeks: number } | null => {
    const r = treffradius() * 1.3
    if (valgtObjekt && (valgtObjekt.type === LINJEOBJEKT || valgtObjekt.type === FLATEOBJEKT)) {
      let best = r
      let indeks = -1
      valgtObjekt.punkter.forEach((q, i) => {
        const d = Math.hypot(q.x - x, q.y - y)
        if (d < best) {
          best = d
          indeks = i
        }
      })
      if (indeks >= 0) return { nøkkel: valgtObjekt.nøkkel, indeks }
    }
    const treff = punktVed(alle(), x, y, r, utstrekning)
    return treff ? { nøkkel: treff.objekt.nøkkel, indeks: treff.indeks } : null
  }

  /** Klipp: en linje deles der det trykkes, en flate etter to trykk på kanten. */
  const klippVed = (x: number, y: number) => {
    const r = treffradius()
    if (klippFra) {
      const flate = gjeldende(utkast, klippFra.nøkkel, fraFila)
      setKlippFra(null)
      setPeker(null)
      if (!flate) return
      const klipt = klippFlate(flate, klippFra, { x, y }, r)
      if ('feil' in klipt) return setVarsel(klipt.feil)
      const { utkast: neste, nøkkel } = medNytt(medEndret(utkast, klipt.første), klipt.andre)
      gjør(neste)
      setValgt(nøkkel)
      setValgtPunkt(null)
      return
    }
    const treff = objekterVed(alle(), x, y, r, utstrekning).filter(
      (o) =>
        (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) && avstandTilKant(o, x, y) <= r,
    )
    // Det valgte går foran, så man kan peke ut hva som skal klippes der flere møtes.
    const o = treff.find((t) => t.nøkkel === valgt) ?? treff[0]
    if (!o) return setVarsel('Trykk på en linje, eller på kanten av en flate.')
    setValgtPunkt(null)
    if (o.type === FLATEOBJEKT) {
      const sted = nærmesteSted(o, x, y, true)
      if (!sted || sted.d > r) {
        return setVarsel('Et klipp i en flate må begynne på ytterkanten, ikke i et hull.')
      }
      setValgt(o.nøkkel)
      setKlippFra({ nøkkel: o.nøkkel, x: sted.x, y: sted.y })
      return
    }
    const klipt = klippLinje(o, x, y, r)
    if (!klipt) return setVarsel('Linja kan ikke klippes i enden.')
    let neste = medEndret(utkast, klipt.første)
    let ny = o.nøkkel
    if (klipt.andre) {
      const lagt = medNytt(neste, klipt.andre)
      neste = lagt.utkast
      ny = lagt.nøkkel
    }
    gjør(neste)
    setValgt(ny)
  }

  /** Om trykk og drag nå legger til i valget, i stedet for å erstatte det. */
  const leggerTil = () => flere || shift.current

  const sisteTrykk = useRef<{ x: number; y: number; nr: number } | null>(null)
  const trykk = (xMm: number, yMm: number) => {
    const x = Math.round(xMm * 100)
    const y = Math.round(yMm * 100)
    setVarsel(null)
    setKontekstmeny(null)
    // Et trykk ved siden av kommentaren lukker den, som et trykk utenfor et valg.
    if (verktøy === 'velg') setValgtKommentar(null)

    if (verktøy === 'plukk') {
      const o = objekterVed(alle(), x, y, treffradius(), utstrekning)[0]
      if (!o) return setVarsel('Trykk på et objekt i kartet for å hente symbolet dets.')
      const s = symboler.get(o.sym)
      if (!s) return setVarsel('Fant ikke symbolet i symbollista.')
      settAktivtSymbol(s)
      velgVerktøy('tegn')
      return
    }

    if (verktøy === 'klipp') return klippVed(x, y)

    if (verktøy === 'bytt') {
      if (!symbol) return setVarsel('Velg symbolet i lista først.')
      const o = objekterVed(alle(), x, y, treffradius(), utstrekning).find(
        (t) => t.type === symbol.type,
      )
      if (!o) {
        return setVarsel(
          `${symbol.nummer} er et symbol for ${TYPENAVN[symbol.type]?.toLowerCase() ?? 'andre objekter'}, og det er ikke noe slikt her.`,
        )
      }
      if (o.sym !== symbol.sym) gjør(medEndret(utkast, { ...o, sym: symbol.sym }))
      setValgt(o.nøkkel)
      setValgtPunkt(null)
      return
    }

    if (verktøy === 'slåsammen' && valgtObjekt) {
      const andre = objekterVed(alle(), x, y, treffradius(), utstrekning).find(
        (t) => t.type === LINJEOBJEKT && t.nøkkel !== valgtObjekt.nøkkel,
      )
      if (!andre) return setVarsel('Trykk på linja som skal hektes på den valgte.')
      if (andre.sym !== valgtObjekt.sym) {
        return setVarsel('Linjene må ha samme symbol for å slås sammen. Bytt symbol på den ene først.')
      }
      const sammen = slåttSammen(valgtObjekt, andre)
      if (sammen) gjør(medEndret(utenObjekt(utkast, andre.nøkkel), sammen))
      setValgtPunkt(null)
      setVerktøy('velg')
      return
    }

    if (verktøy === 'punkt') {
      const treff = punktUnder(x, y)
      if (treff) {
        setValgt(treff.nøkkel)
        setValgtPunkt(treff.indeks)
        return
      }
      // Ikke noe punkt her: objektet velges, så punktene i det kommer fram.
    }

    if ((verktøy === 'tegn' && symbol) || (verktøy === 'hull' && valgtObjekt)) {
      const flate = verktøy === 'hull' || symbol?.type === FLATEOBJEKT
      if (verktøy === 'tegn' && symbol?.type === PUNKTOBJEKT) {
        const beregnet = beregnTegnepunkt(x, y, false)
        const { utkast: neste, nøkkel } = medNytt(utkast, {
          sym: symbol.sym,
          type: PUNKTOBJEKT,
          ang: 0,
          punkter: [{ x: beregnet.x, y: beregnet.y, xf: 0, yf: 0 }],
        })
        gjør(neste)
        setValgt(nøkkel)
        return
      }
      const beregnet = beregnTegnepunkt(x, y, flate)
      const siste = tegnes[tegnes.length - 1]
      // Et dobbelttrykk gir to trykk på samme sted: det andre avslutter.
      if (siste && Math.hypot(siste.x - beregnet.x, siste.y - beregnet.y) < treffradius() * 0.6) {
        fullførTegning()
        return
      }
      // Trykk tilbake på startpunktet lukker og fullfører flata, hullet eller linja.
      if (tegnes.length >= 3 && beregnet.snappTreff?.slag === 'start' && !beregnet.lukkelinje) {
        if (flate) {
          fullførTegning()
        } else if (symbol) {
          const lukketLinje = [...tegnes, { x: beregnet.x, y: beregnet.y, myk: buer }]
          const { utkast: neste, nøkkel } = medNytt(utkast, {
            sym: symbol.sym,
            type: symbol.type,
            ang: 0,
            punkter: medBuer(lukketLinje, false),
          })
          gjør(neste)
          setValgt(nøkkel)
          setTegnes([])
        }
        return
      }
      setTegnes([...tegnes, { x: beregnet.x, y: beregnet.y, myk: buer }])
      return
    }

    if (verktøy === 'nyttpunkt' && valgtObjekt) {
      const ny = medNyttPunkt(valgtObjekt, x, y)
      if (ny) {
        gjør(medEndret(utkast, ny.objekt))
        setValgtPunkt(ny.indeks)
      }
      setVerktøy('velg')
      return
    }

    // Velg: det nærmeste, og det neste under ved et nytt trykk på samme sted.
    const r = treffradius()
    const treff = objekterVed(alle(), x, y, r, utstrekning)
    if (verktøy === 'velg' && leggerTil()) {
      // Det øverste under trykket legges til, eller tas ut om det alt er valgt.
      const o = treff[0]
      if (o) {
        setValgte((v) =>
          v.includes(o.nøkkel) ? v.filter((n) => n !== o.nøkkel) : [...v, o.nøkkel],
        )
      }
      setValgtPunkt(null)
      return
    }
    const forrige = sisteTrykk.current
    const samme = forrige && Math.hypot(forrige.x - x, forrige.y - y) < r
    const nr = samme && treff.length > 0 ? (forrige.nr + 1) % treff.length : 0
    sisteTrykk.current = { x, y, nr }
    setValgt(treff[nr]?.nøkkel ?? null)
    setValgtPunkt(null)
  }

  // --- Drag i det valgte objektet ---
  /** Om et trykk som holdes og dras nå setter et kurvepunkt med håndtak. */
  const drarKurve =
    buer &&
    ((verktøy === 'tegn' && !!symbol && symbol.type !== PUNKTOBJEKT) ||
      (verktøy === 'hull' && !!valgtObjekt))

  const strøk = {
    over: (p: { x: number; y: number }): boolean => {
      const x = p.x * 100
      const y = p.y * 100
      const r = treffradius()
      if (verktøy === 'punkt') return punktUnder(x, y) !== null
      if (verktøy === 'flytt') return objekterVed(alle(), x, y, r, utstrekning).length > 0
      if (verktøy !== 'velg' || leggerTil()) return false
      if (valgteObjekter.length > 1) {
        return valgteObjekter.some(
          (o) =>
            avstandTil(o, x, y) <= r + utstrekning(o.sym) &&
            (o.type !== FLATEOBJEKT || avstandTilKant(o, x, y) <= r),
        )
      }
      if (!valgtObjekt) return false
      if (valgtObjekt.type === LINJEOBJEKT || valgtObjekt.type === FLATEOBJEKT) {
        if (valgtObjekt.punkter.some((q) => Math.hypot(q.x - x, q.y - y) < r * 1.3)) return true
      }
      if (avstandTil(valgtObjekt, x, y) > r + utstrekning(valgtObjekt.sym)) return false
      if (valgtObjekt.type === FLATEOBJEKT && avstandTilKant(valgtObjekt, x, y) > r) return false
      return true
    },
    start: (p: { x: number; y: number }): boolean => {
      setKontekstmeny(null)
      const x = p.x * 100
      const y = p.y * 100
      if (drarKurve) {
        const flate = verktøy === 'hull' || symbol?.type === FLATEOBJEKT
        const beregnet = beregnTegnepunkt(x, y, flate)
        setHåndtak({ x: beregnet.x, y: beregnet.y, myk: true, hx: 0, hy: 0 })
        return true
      }
      if (verktøy === 'punkt') {
        // Bare punkter gripes: et drag et annet sted flytter kartet.
        const treff = punktUnder(x, y)
        if (!treff) return false
        setValgt(treff.nøkkel)
        setValgtPunkt(treff.indeks)
        setDrag({ punkt: treff.indeks, fra: { x, y }, dx: 0, dy: 0 })
        return true
      }
      if (verktøy === 'flytt') {
        // Hele objekter gripes hvor som helst, også inne i en flate. Det som
        // alt er valgt, går foran, så flere valgte flyttes samlet.
        const under = objekterVed(alle(), x, y, treffradius(), utstrekning)
        const iValget = under.find((o) => valgte.includes(o.nøkkel))
        const o = iValget ?? under[0]
        if (!o) return false
        if (!iValget) setValgt(o.nøkkel)
        setValgtPunkt(null)
        setDrag({ punkt: null, fra: { x, y }, dx: 0, dy: 0 })
        return true
      }
      if (verktøy === 'roter') {
        // Et objekt utenfor valget velges og dreies; ellers dreies det valgte.
        const under = objekterVed(alle(), x, y, treffradius(), utstrekning)
        let objekter = valgteObjekter
        if (under[0] && !under.some((o) => valgte.includes(o.nøkkel))) {
          objekter = [under[0]]
          setValgt(under[0].nøkkel)
        }
        const m = midtenAv(objekter)
        if (!m) return false
        setValgtPunkt(null)
        setDreiing({ cx: m.x, cy: m.y, fra: Math.atan2(y - m.y, x - m.x), grader: 0, til: { x, y } })
        return true
      }
      if (verktøy !== 'velg') return false
      const r = treffradius()
      const ramme = (): boolean => {
        if (!leggerTil()) return false
        setBoks({ fra: { x, y }, til: { x, y } })
        return true
      }
      if (valgteObjekter.length > 1) {
        // Flere valgte flyttes samlet, i et av dem. Flater gripes i kanten.
        const grepet = valgteObjekter.some(
          (o) =>
            avstandTil(o, x, y) <= r + utstrekning(o.sym) &&
            (o.type !== FLATEOBJEKT || avstandTilKant(o, x, y) <= r),
        )
        if (!grepet) return ramme()
        setDrag({ punkt: null, fra: { x, y }, dx: 0, dy: 0 })
        return true
      }
      if (!valgtObjekt) return ramme()
      let punkt: number | null = null
      if (valgtObjekt.type === LINJEOBJEKT || valgtObjekt.type === FLATEOBJEKT) {
        let best = r * 1.3
        valgtObjekt.punkter.forEach((q, i) => {
          const d = Math.hypot(q.x - x, q.y - y)
          if (d < best) {
            best = d
            punkt = i
          }
        })
      }
      if (punkt === null && avstandTil(valgtObjekt, x, y) > r + utstrekning(valgtObjekt.sym)) {
        return ramme()
      }
      // En flate dras bare i kanten eller punktene: inne i den flytter man kartet.
      if (
        punkt === null &&
        valgtObjekt.type === FLATEOBJEKT &&
        avstandTilKant(valgtObjekt, x, y) > r
      ) {
        return ramme()
      }
      setDrag({ punkt, fra: { x, y }, dx: 0, dy: 0 })
      return true
    },
    flytt: (p: { x: number; y: number }) => {
      const px = p.x * 100
      const py = p.y * 100
      setHåndtak((h) =>
        h ? { ...h, hx: Math.round(px - h.x), hy: Math.round(py - h.y) } : h,
      )
      setDrag((d) => {
        if (!d) return d
        let dx = px - d.fra.x
        let dy = py - d.fra.y
        if (shift.current) {
          // Shift gir rette linjer: et ankerpunkt legges så stykket inn til
          // en nabo blir vannrett, loddrett eller 45°, ellers flyttes alt
          // bare i 45°-steg.
          const oppr = d.punkt !== null ? valgtObjekt?.punkter[d.punkt] : undefined
          const naboer =
            oppr && valgtObjekt && valgteObjekter.length <= 1 && !erKontrollpunkt(oppr)
              ? ankernaboer(valgtObjekt, d.punkt!)
              : []
          if (oppr && naboer.length > 0) {
            const rett = rettMotNaboer(naboer, { x: oppr.x + dx, y: oppr.y + dy }, oppr, treffradius())
            dx = Math.round(rett.x) - oppr.x
            dy = Math.round(rett.y) - oppr.y
          } else {
            const låst = låstVinkel({ x: 0, y: 0 }, { x: dx, y: dy }, 45)
            dx = låst.x
            dy = låst.y
          }
        }
        // Magnetisk snapping når ett enkelt ankerpunkt dras.
        if (d.punkt !== null && valgtObjekt && snapp !== alt.current && !shift.current) {
          const oppr = valgtObjekt.punkter[d.punkt]
          if (oppr && !erKontrollpunkt(oppr)) {
            const treff = snappPunkt(alle(), oppr.x + dx, oppr.y + dy, treffradius(), {
              utelatt: { nøkkel: valgtObjekt.nøkkel, punkt: d.punkt },
            })
            if (treff) {
              setDragSnapp(treff)
              return { ...d, dx: treff.x - oppr.x, dy: treff.y - oppr.y }
            }
          }
        }
        setDragSnapp(null)
        return { ...d, dx, dy }
      })
      setDreiing((d) => {
        if (!d) return d
        const til = { x: px, y: py }
        let grader = ((Math.atan2(til.y - d.cy, til.x - d.cx) - d.fra) * 180) / Math.PI
        grader = ((grader % 360) + 540) % 360 - 180
        grader = shift.current
          ? Math.round(grader / DREIESTEG) * DREIESTEG
          : Math.round(grader * 10) / 10
        return { ...d, grader, til }
      })
      setBoks((b) => (b ? { ...b, til: { x: px, y: py } } : b))
    },
    slutt: (_p: { x: number; y: number }, dratt: boolean) => {
      setDragSnapp(null)
      const h = håndtak
      if (h) {
        setHåndtak(null)
        // Et trykk uten drag er et hjørne, eller avslutter ved dobbelttrykk.
        if (!dratt || !(h.hx || h.hy)) return trykk(h.x / 100, h.y / 100)
        setTegnes([...tegnes, h])
        return
      }
      const dr = dreiing
      if (dr) {
        setDreiing(null)
        if (!dratt) return trykk(dr.til.x / 100, dr.til.y / 100)
        if (dr.grader === 0) return
        let neste = utkast
        for (const o of valgteObjekter) {
          neste = medEndret(neste, dreidOm(o, dr.cx, dr.cy, dr.grader))
        }
        gjør(neste)
        return
      }
      const d = drag
      const b = boks
      setDrag(null)
      setBoks(null)
      if (b) {
        if (!dratt) return trykk(b.fra.x / 100, b.fra.y / 100)
        const inni = objekterI(alle(), b.fra, b.til).map((o) => o.nøkkel)
        setValgte((v) => [...new Set([...v, ...inni])])
        setValgtPunkt(null)
        return
      }
      if (!d) return
      if (valgteObjekter.length > 1) {
        if (!dratt) return trykk(d.fra.x / 100, d.fra.y / 100)
        let neste = utkast
        for (const o of valgteObjekter) neste = medEndret(neste, flyttet(o, d.dx, d.dy))
        gjør(neste)
        return
      }
      if (!valgtObjekt) return
      if (!dratt) {
        if (d.punkt !== null) setValgtPunkt(d.punkt)
        else trykk(d.fra.x / 100, d.fra.y / 100)
        return
      }
      if (vistValgt && vistValgt !== valgtObjekt) gjør(medEndret(utkast, vistValgt))
      if (d.punkt !== null) setValgtPunkt(d.punkt)
    },
    avbryt: () => {
      setHåndtak(null)
      setDreiing(null)
      setDrag(null)
      setDragSnapp(null)
      setBoks(null)
    },
  }

  /**
   * Høyreklikk i kartet: mens man tegner, avslutter det linja eller flata (som
   * i OCAD og OpenOrienteering Mapper); ellers åpner det en hurtigmeny for
   * objektet eller kartet.
   */
  const høyreklikk = (p: { x: number; y: number }, skjerm: { x: number; y: number }) => {
    const x = Math.round(p.x * 100)
    const y = Math.round(p.y * 100)
    setVarsel(null)
    if (tegner && tegnes.length > 0) {
      const flate = verktøy === 'hull' || symbol?.type === FLATEOBJEKT
      const minst = flate ? 3 : 2
      if (tegnes.length >= minst) fullførTegning()
      else setTegnes([])
      return
    }
    if (verktøy === 'klipp' && klippFra) {
      setKlippFra(null)
      return
    }
    const treff = objekterVed(alle(), x, y, treffradius(), utstrekning)
    if (treff[0] && !valgte.includes(treff[0].nøkkel)) {
      setValgt(treff[0].nøkkel)
      setValgtPunkt(null)
    }
    setKontekstmeny({ x: skjerm.x, y: skjerm.y, kartX: x, kartY: y })
  }

  const slettValgt = useCallback(() => {
    if (valgte.length === 0) return
    let neste = utkast
    for (const n of valgte) neste = utenObjekt(neste, n)
    gjør(neste)
    setValgt(null)
    setValgtPunkt(null)
  }, [valgte, utkast, gjør, setValgt])

  const dupliser = () => {
    if (valgteObjekter.length === 0) return
    // Kopiene legges litt til siden, så de synes og kan gripes.
    const d = Math.max(Math.round(treffradius() * 2), 20)
    let neste = utkast
    const kopier: number[] = []
    for (const o of valgteObjekter) {
      const { nøkkel: _, ...kopi } = flyttet(o, d, -d)
      const lagt = medNytt(neste, kopi)
      neste = lagt.utkast
      kopier.push(lagt.nøkkel)
    }
    gjør(neste)
    setValgte(kopier)
    setValgtPunkt(null)
  }

  /** Gir alle de valgte samme symbol. Gjelder når de er av samme type. */
  const byttSymbolPåValgte = (sym: number) => {
    let neste = utkast
    for (const o of valgteObjekter) if (o.sym !== sym) neste = medEndret(neste, { ...o, sym })
    if (neste !== utkast) gjør(neste)
  }

  const drei = (grader: number) => {
    if (!valgtObjekt) return
    const dreid = medVinkel(valgtObjekt, grader)
    if (dreid !== valgtObjekt) gjør(medEndret(utkast, dreid), `drei:${valgtObjekt.nøkkel}`)
  }

  /** Q: rette vinkler i de valgte linjene og flatene. Ett steg å angre. */
  const rettVinkler = () => {
    const formbare = valgteObjekter.filter(
      (o) => o.type === LINJEOBJEKT || o.type === FLATEOBJEKT,
    )
    if (formbare.length === 0) {
      return setVarsel('Velg en linje eller en flate for å gi den rette vinkler.')
    }
    let neste = utkast
    let feil: string | null = null
    let rettet = 0
    for (const o of formbare) {
      const r = rettvinklet(o)
      if ('feil' in r) feil = r.feil
      else {
        neste = medEndret(neste, r)
        rettet++
      }
    }
    if (rettet > 0) gjør(neste)
    setValgtPunkt(null)
    if (feil) {
      setVarsel(
        rettet > 0
          ? `${formbare.length - rettet} av objektene kunne ikke rettes: ${feil}`
          : feil,
      )
    } else setVarsel(null)
  }

  const fjernHull = () => {
    if (!valgtObjekt || valgtPunkt === null) return
    const uten = utenHull(valgtObjekt, valgtPunkt)
    if (uten) gjør(medEndret(utkast, uten))
    setValgtPunkt(null)
  }

  const snuValgt = () => {
    if (!valgtObjekt) return
    gjør(medEndret(utkast, snudd(valgtObjekt)))
    setValgtPunkt(null)
  }

  const fjernPunkt = useCallback(() => {
    if (!valgtObjekt || valgtPunkt === null) return
    const uten = utenPunkt(valgtObjekt, valgtPunkt)
    if (uten) gjør(medEndret(utkast, uten))
    setValgtPunkt(null)
  }, [valgtObjekt, valgtPunkt, utkast, gjør])

  const kopier = () => {
    if (valgteObjekter.length === 0) return
    setUtklipp(valgteObjekter)
  }

  const limInn = (mål?: { x: number; y: number } | null) => {
    if (utklipp.length === 0) return
    const midt = midtenAv(utklipp)
    const pekerSted =
      mål ?? (sistePeker.current ? { x: sistePeker.current.x * 100, y: sistePeker.current.y * 100 } : null)
    const d = Math.max(Math.round(treffradius() * 2), 20)
    const dx = pekerSted && midt ? pekerSted.x - midt.x : d
    const dy = pekerSted && midt ? pekerSted.y - midt.y : -d
    let neste = utkast
    const kopier: number[] = []
    for (const o of utklipp) {
      const { nøkkel: _, ...kopi } = flyttet(o, dx, dy)
      const lagt = medNytt(neste, kopi)
      neste = lagt.utkast
      kopier.push(lagt.nøkkel)
    }
    gjør(neste)
    setValgte(kopier)
    setValgtPunkt(null)
  }

  const zoomKart = useCallback(
    (retning: 1 | -1) => {
      if (!kart) return
      kart.easeTo({ zoom: kart.getZoom() + retning * 0.8, duration: 150 })
    },
    [kart],
  )

  const tilpassHeleKartet = useCallback(() => {
    if (!kart || !red) return
    const ramme = kropp
      ? ([
          mmToSynth(kropp.minX, kropp.minY, red.mapData.crs),
          mmToSynth(kropp.maxX, kropp.maxY, red.mapData.crs),
        ] as [[number, number], [number, number]])
      : red.mapData.bounds
    kart.fitBounds(ramme, { padding: luftRundt(kart.getContainer()), duration: 220, bearing: kart.getBearing() })
  }, [kart, red, kropp])

  /** `rundt` er terrenget som skal med, i hundredels mm; `nede` er det et panel dekker av kartet. */
  const zoomTil = useCallback((objekter: Kartobjekt[], rundt = 0, nede = 0) => {
    if (!kart || !red || objekter.length === 0) return
    const punkter = objekter.flatMap((o) => o.punkter)
    if (punkter.length === 0) return
    const b = boksRundt(punkter)
    const marg = Math.max(rundt, b.minX === b.maxX && b.minY === b.maxY ? 150 : 60)
    const sw = mmToSynth((b.minX - marg) / 100, (b.minY - marg) / 100, red.mapData.crs)
    const ne = mmToSynth((b.maxX + marg) / 100, (b.maxY + marg) / 100, red.mapData.crs)
    const luft = luftRundt(kart.getContainer(), nede > 0 ? 24 : 72)
    kart.fitBounds([sw, ne], {
      padding: { ...luft, bottom: luft.bottom + nede },
      maxZoom: 19,
      duration: 220,
      bearing: kart.getBearing(),
    })
  }, [kart, red])
  /** Går dit en annen holder på: til det hen har valgt, eller det hen ser på. */
  const visTegner = (t: Tegner) => {
    const valgtAvHen = objekterTil(t)
    if (valgtAvHen.length > 0) return zoomTil(valgtAvHen, 400)
    if (!t.utsnitt || !kart || !red) return
    const [minX, minY, maxX, maxY] = t.utsnitt.map((v) => v / 100) as [number, number, number, number]
    kart.fitBounds(
      [mmToSynth(minX, minY, red.mapData.crs), mmToSynth(maxX, maxY, red.mapData.crs)] as [
        [number, number],
        [number, number],
      ],
      { duration: 220, bearing: kart.getBearing() },
    )
  }
  const zoomTilValgt = useCallback(() => zoomTil(valgteObjekter), [zoomTil, valgteObjekter])

  const vekslBakgrunn = () => {
    if (!georef) return
    if (bakgrunn) {
      setBakgrunnSkjult((s) => !s)
    } else if (sistBakgrunn.current) {
      setBakgrunn(sistBakgrunn.current)
      setBakgrunnSkjult(false)
      husk(BAKGRUNNSVALG, sistBakgrunn.current)
    } else {
      const første = UNDERLAG[0]?.id ?? null
      if (første) {
        sistBakgrunn.current = første
        setBakgrunn(første)
        setBakgrunnSkjult(false)
        husk(BAKGRUNNSVALG, første)
      }
    }
  }

  /** Skjuler eller viser O-kartet over bakgrunnskartet uten å miste valgt opasitet. */
  const vekslKartSynlig = () => {
    if (!georef || !bakgrunn) return
    if (bakgrunnSkjult) {
      setBakgrunnSkjult(false)
      setKartSkjult(true)
      visOpasitetKort('O-kart skjult (W)')
      return
    }
    const neste = !kartSkjult
    setKartSkjult(neste)
    visOpasitetKort(neste ? 'O-kart skjult (W)' : `O-kart: ${Math.round(kartdekkevne * 100)} %`)
  }

  /** Justerer opasiteten på O-kartet over bakgrunnskartet i trinn (f.eks. ±10 %). */
  const justerKartdekkevne = (steg: number) => {
    if (!georef || !bakgrunn) return
    if (bakgrunnSkjult) setBakgrunnSkjult(false)
    const nå = kartSkjult ? 0 : kartdekkevne
    const ny = Math.round(Math.max(0, Math.min(1, nå + steg)) * 100) / 100
    setKartSkjult(false)
    setKartdekkevne(ny)
    husk(KARTDEKKEVNE, String(ny))
    visOpasitetKort(`O-kart: ${Math.round(ny * 100)} %`)
  }

  /** Dra skillelinja mellom kartet og sidepanelet for å justere bredden. */
  const begynnPaneldrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    const startBredde = panelBredde ?? 384
    const flytt = (ev: PointerEvent) => {
      const ny = Math.round(
        Math.max(MIN_PANELBREDDE, Math.min(MAKS_PANELBREDDE, startBredde + (startX - ev.clientX))),
      )
      setPanelBredde(ny)
    }
    const slutt = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', flytt)
      window.removeEventListener('pointerup', slutt)
      window.removeEventListener('pointercancel', slutt)
      const ny = Math.round(
        Math.max(MIN_PANELBREDDE, Math.min(MAKS_PANELBREDDE, startBredde + (startX - ev.clientX))),
      )
      husk(PANELBREDDE, String(ny))
    }
    window.addEventListener('pointermove', flytt)
    window.addEventListener('pointerup', slutt)
    window.addEventListener('pointercancel', slutt)
  }

  // --- Kartretting ---
  /** Det som er endret siden forrige retting, blir en kartretting med kommentaren. */
  const lagreRetting = () => {
    if (venter.length === 0) return
    gjør(medRetting(utkast, rettingstekst, venter))
    setRettingstekst('')
  }
  const vekslRettingsmodus = () => {
    const på = !rettingsmodus
    setRettingsmodus(på)
    husk(RETTINGSMODUS, på ? 'på' : 'av')
    // Panelet er der rettingen skrives; et sammenlagt panel kommer fram.
    if (på && sidespalteSammen) leggSidespalteSammen(false)
  }
  /** Velger objektene i rettingen som finnes, og zoomer til alle, også de slettede. */
  const visObjekter = (nøkler: number[]) => {
    setValgte(nøkler.filter((n) => gjeldende(utkast, n, fraFila) !== undefined))
    setValgtPunkt(null)
    zoomTil(nøkler.map(objektFor).filter((o): o is Kartobjekt => o !== undefined))
  }

  // --- Konflikter ---
  const visKonflikt = (id: string) => {
    const k = konflikter.find((x) => x.id === id)
    if (!k) return
    setValgt(null)
    setValgtPunkt(null)
    setVistKonflikt(id)
    zoomTil(
      [k.min, stårNå(k), k.min || k.deres ? undefined : k.før].filter((o) => o !== undefined),
      // Nok terreng til å se hva som er riktig.
      400,
      appRef.current?.querySelector('.kartred-bunnpanel')?.getBoundingClientRect().height ?? 0,
    )
  }
  /** Avgjør konflikten, og viser den neste i kartet. */
  const avgjør = (id: string, valg: 'min' | 'deres') => {
    const i = konflikter.findIndex((k) => k.id === id)
    gjør(medKonfliktvalg(utkast, id, valg))
    const neste = konflikter[i + 1] ?? konflikter.find((k) => k.id !== id)
    if (neste) visKonflikt(neste.id)
    else setVistKonflikt(null)
  }
  const beholdAlle = () => {
    gjør(konflikter.reduce((u, k) => medKonfliktvalg(u, k.id, 'deres'), utkast))
    setVistKonflikt(null)
  }

  // --- Lagring ---
  /**
   * Før kartversjonen lages, sies det fra at den er appens kopi og ikke en ny
   * originalfil (OriginalfilVarsel), til brukeren krysser av for at hen har
   * forstått det.
   */
  const [varsleOriginal, setVarsleOriginal] = useState(false)
  const beOmVersjon = () => {
    if (!red || lagrer) return
    if (konflikter.length > 0) {
      // En versjon uten dem ville sett ferdig ut, men manglet noe av arbeidet.
      setValgt(null)
      setVisKonflikter(true)
      if (sidespalteSammen) leggSidespalteSammen(false)
      setVarsel(
        konflikter.length === 1
          ? 'Velg hva som gjelder for objektet i konflikt, før du lager kartversjonen.'
          : `Velg hva som gjelder for de ${konflikter.length} objektene i konflikt, før du lager kartversjonen.`,
      )
      return
    }
    if (erTomt(utkast)) return
    if (skalVarsleOmOriginalfil()) setVarsleOriginal(true)
    else void lagVersjon()
  }

  const lagVersjon = async () => {
    if (!red || erTomt(utkast)) return
    setLagrer(true)
    setFeil(null)
    try {
      // En kommentar som er skrevet, men ikke lagret, følger med det som venter.
      if (rettingsmodus && rettingstekst.trim() && venter.length > 0) {
        gjør(medRetting(utkast, rettingstekst, venter))
        setRettingstekst('')
      }
      // Et felles utkast hentes en siste gang, og ingen endrer det mens det
      // skrives: ellers kunne noe falt mellom de to versjonene.
      const klart = await kobling.lukk()
      if ('feil' in klart) {
        setVarsel(klart.feil)
        return
      }
      const buffer = await red.skriv(klart.utkast)
      // Endringene står nå i kartfila, og den nye versjonen leses inn. Angre
      // går ikke tilbake over en lagret versjon; den forrige ligger i Versjoner.
      await onLagre(buffer, endringslogg(klart.utkast, kartRevId, fraFila), klart.utkast)
      setTegnes([])
    } catch (err) {
      void kobling.åpne()
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setLagrer(false)
    }
  }

  const forkast = () => {
    const andres = bilde.deling !== 'av' && endringer + konflikter.length > antallMine
    if (
      !window.confirm(
        andres
          ? `Forkaste det du selv har endret i det felles utkastet (${antallMine})? Det de andre har tegnet, står. Det kan ikke angres.`
          : 'Forkaste alt du har endret i kartet siden siste versjon? Det kan ikke angres.',
      )
    ) {
      return
    }
    kobling.forkast()
    setValgt(null)
    setValgtPunkt(null)
    setTegnes([])
    setKlippFra(null)
  }

  const endringer = antallEndringer(utkast)
  const antallMine = useMemo(
    () =>
      endredeNøkler(bilde.utkast).filter((n) => kobling.erMitt(n)).length +
      (bilde.utkast.konflikter ?? []).filter((k) => kobling.erMinPost(`k:${k.id}`)).length,
    [bilde, kobling],
  )
  /** De andre som har valgt det samme objektet akkurat nå. */
  const ogsåValgtAv = valgt === null ? [] : bilde.andre.filter((t) => t.valgt.includes(valgt)).map((t) => t.navn)
  /** Hvordan det står til med delingen, til statuslinja og kortet på telefon. */
  const delingstekst = delingsstatus(bilde, endringer - antallMine)
  /** Alt som ikke er en kartversjon ennå, også det som må avgjøres først. */
  const ulagret = endringer + konflikter.length
  useUlagretPrikk(kort, ulagret > 0)
  const kanFormes =
    valgtObjekt?.type === LINJEOBJEKT || valgtObjekt?.type === FLATEOBJEKT

  const vekslFlere = () => {
    if (verktøy !== 'velg') velgVerktøy('velg')
    setFlere(verktøy === 'velg' ? !flere : true)
  }
  const vekslNyttPunkt = () => {
    if (kanFormes) setVerktøy(verktøy === 'nyttpunkt' ? 'velg' : 'nyttpunkt')
  }
  const vekslHull = () => {
    if (valgtObjekt?.type !== FLATEOBJEKT) return
    setVarsel(null)
    setTegnes([])
    setPeker(null)
    setValgtPunkt(null)
    setVerktøy(verktøy === 'hull' ? 'velg' : 'hull')
  }
  const vekslSlåSammen = () => {
    if (valgtObjekt?.type !== LINJEOBJEKT) return
    setVarsel(null)
    setVerktøy(verktøy === 'slåsammen' ? 'velg' : 'slåsammen')
  }
  const vekslKommentarer = () => {
    setVisKommentarer(!visKommentarer)
    if (visKommentarer) setValgtKommentar(null)
    husk(VIS_KOMMENTARER, visKommentarer ? 'av' : 'på')
  }
  /** Dytter det valgte punktet eller objektet ett skjermpunkt (ti med Shift). */
  const dytt = (dx: number, dy: number, langt: boolean) => {
    if (valgteObjekter.length === 0) return
    const steg = Math.max(1, Math.round(treffradius() / TREFF_PX)) * (langt ? 10 : 1)
    if (valgtObjekt && valgtPunkt !== null) {
      const p = valgtObjekt.punkter[valgtPunkt]
      if (!p) return
      gjør(
        medEndret(utkast, medFlyttetPunkt(valgtObjekt, valgtPunkt, p.x + dx * steg, p.y + dy * steg)),
        `dytt:${valgtObjekt.nøkkel}:${valgtPunkt}`,
      )
      return
    }
    let neste = utkast
    for (const o of valgteObjekter) neste = medEndret(neste, flyttet(o, dx * steg, dy * steg))
    gjør(neste, `dytt:${valgte.join(',')}`)
  }

  // --- Hurtigtaster ---
  const tast = (ev: KeyboardEvent) => {
    // En dialog over redigereren, eller et annet område framme: tastene er ikke våre.
    if (opptatt || varsleOriginal) return
    const mål = ev.target
    if (mål instanceof HTMLElement && mål.closest('input, textarea, select')) {
      // Esc slipper søkefeltet, så tastene virker igjen.
      if (ev.key === 'Escape' && mål === søkefelt.current) søkefelt.current?.blur()
      return
    }
    if (kontekstmeny && ev.key === 'Escape') {
      ev.preventDefault()
      setKontekstmeny(null)
      return
    }
    if (visTaster) {
      if (ev.key === 'Escape' || ev.key === '?') setVisTaster(false)
      return
    }
    // En dialog fra appen ligger over, og tastene hører til den.
    if (document.querySelector('.overlegg')) return
    const k = ev.key.toLowerCase()
    if (ev.metaKey || ev.ctrlKey) {
      if (ev.altKey) return
      if (k === 'z') {
        ev.preventDefault()
        if (ev.shiftKey) gjørOm()
        else angre()
      } else if (k === 'y') {
        ev.preventDefault()
        gjørOm()
      } else if (k === 's') {
        ev.preventDefault()
        beOmVersjon()
      } else if (k === 'b' && !ev.shiftKey && bredSkjerm) {
        ev.preventDefault()
        leggSidespalteSammen(!sidespalteSammen)
      } else if (k === 'd') {
        ev.preventDefault()
        dupliser()
      } else if (k === 'c') {
        if (valgteObjekter.length > 0) {
          ev.preventDefault()
          kopier()
        }
      } else if (k === 'v') {
        if (utklipp.length > 0) {
          ev.preventDefault()
          limInn()
        }
      } else if (k === 'f') {
        ev.preventDefault()
        søkefelt.current?.focus()
        søkefelt.current?.select()
      } else if (k === '0') {
        ev.preventDefault()
        tilpassHeleKartet()
      }
      return
    }
    const piler: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }
    const pil = piler[ev.key]
    if (pil) {
      if (ev.altKey) {
        if (valgteObjekter.length > 0) {
          ev.preventDefault()
          dytt(pil[0], pil[1], ev.shiftKey)
        }
        return
      }
      if (kart) {
        ev.preventDefault()
        const lengde = ev.shiftKey ? 400 : 120
        kart.panBy([pil[0] * lengde, -pil[1] * lengde], { animate: false })
      }
      return
    }
    if (ev.altKey) return
    if (ev.key === 'Escape' && (drag || dreiing)) {
      // Et drag som pågår, avbrytes: punktet eller objektet står der det stod,
      // og resten av draget (til musa slippes) gjør ingenting.
      ev.preventDefault()
      setDrag(null)
      setDragSnapp(null)
      setDreiing(null)
      return
    }
    if (ev.key === 'Escape') {
      ev.preventDefault()
      setVarsel(null)
      setKontekstmeny(null)
      if (tegner && tegnes.length > 0) setTegnes([])
      else if (klippFra) setKlippFra(null)
      else {
        setVerktøy('velg')
        setFlere(false)
        setValgt(null)
        setValgtPunkt(null)
      }
    } else if (ev.key === 'Enter') {
      if (tegner) {
        ev.preventDefault()
        fullførTegning()
      }
    } else if (ev.key === 'Backspace' || ev.key === 'Delete') {
      // Tasten er sletting her, ikke nettleserens «tilbake».
      ev.preventDefault()
      if (tegner) setTegnes((p) => p.slice(0, -1))
      else if (valgtPunkt !== null) fjernPunkt()
      else slettValgt()
    } else if (ev.key === '?') {
      ev.preventDefault()
      setVisTaster(true)
    } else if (ev.key === '+' || ev.key === '=') {
      ev.preventDefault()
      zoomKart(1)
    } else if (ev.key === '-' || ev.key === '_') {
      ev.preventDefault()
      zoomKart(-1)
    } else if (ev.key === '0') {
      ev.preventDefault()
      tilpassHeleKartet()
    } else if (ev.key === '1') {
      if (valgteObjekter.length > 0) {
        ev.preventDefault()
        zoomTilValgt()
      }
    } else if (ev.key === ',') {
      if (georef && bakgrunn) {
        ev.preventDefault()
        justerKartdekkevne(-0.1)
      }
    } else if (ev.key === '.') {
      if (georef && bakgrunn) {
        ev.preventDefault()
        justerKartdekkevne(0.1)
      }
    } else if (k === 'f' || ev.key === '/') {
      ev.preventDefault()
      søkefelt.current?.focus()
      søkefelt.current?.select()
    } else if (ev.repeat) {
      // Resten er brytere, og skal ikke slå seg av og på mens tasten holdes.
    } else if (k === 'v') {
      velgVerktøy('velg')
      setFlere(false)
    } else if (k === 'm') vekslFlere()
    else if (k === 't') velgVerktøy('flytt')
    else if (k === 'r') velgVerktøy('roter')
    else if (k === 'q') rettVinkler()
    else if (k === 'a') velgVerktøy('punkt')
    else if (k === 'p') velgVerktøy('tegn')
    else if (k === 'k') velgVerktøy('klipp')
    else if (k === 's') velgVerktøy('bytt')
    else if (k === 'e') velgVerktøy('plukk')
    else if (k === 'o') vekslRettModus()
    else if (k === 'b') vekslBuer()
    else if (k === 'g') vekslSnapp()
    else if (k === 'x') byttTilForrigeSymbol()
    else if (k === 'w') vekslKartSynlig()
    else if (k === 'l') {
      if (ev.shiftKey) vekslKartSynlig()
      else vekslBakgrunn()
    }
    else if (k === 'd') dupliser()
    else if (k === 'c') vekslRettingsmodus()
    else if (k === 'u' && bilde.deling !== 'av') vekslAndres()
    else if (k === 'n') vekslNyttPunkt()
    else if (k === 'h') vekslHull()
    else if (k === 'j') vekslSlåSammen()
    else if (k === 'i') {
      if (valgtObjekt?.type === LINJEOBJEKT) snuValgt()
    }
  }
  const tastRef = useRef(tast)
  tastRef.current = tast
  useEffect(() => {
    const lytter = (ev: KeyboardEvent) => tastRef.current(ev)
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [])
  const symbolerPerType = useMemo(() => {
    const ut = new Map<number, Kartsymbol[]>()
    for (const s of red?.symboler ?? []) {
      let liste = ut.get(s.type)
      if (!liste) {
        liste = []
        ut.set(s.type, liste)
      }
      liste.push(s)
    }
    return ut
  }, [red?.symboler])
  const velgSymbolFraListe = useCallback(
    (s: Kartsymbol) => {
      settAktivtSymbol(s)
      setVarsel(null)
      if (verktøy !== 'bytt') velgVerktøy('tegn')
    },
    [settAktivtSymbol, verktøy, velgVerktøy],
  )
  /** Symbolarket på en telefon lukkes når symbolet er valgt, så kartet er framme igjen. */
  const velgSymbolFraArket = useCallback(
    (s: Kartsymbol) => {
      velgSymbolFraListe(s)
      setArk(null)
    },
    [velgSymbolFraListe],
  )
  const lagreUtsnitt = useCallback((u: Kartutsnitt) => {
    utsnitt.current = u
  }, [])
  const velgKommentar = useCallback((id: string | null) => {
    setValgtKommentar((v) => (id === v ? null : id))
  }, [])
  const valgtSymbol = valgtObjekt ? symboler.get(valgtObjekt.sym) : undefined
  const minstegrunnlag = useMemo(
    () => (red ? minstemålsgrunnlag(red.symboler, red.mapData.crs.scale) : null),
    [red],
  )
  /** Advarsel når det valgte objektet er mindre enn normen tillater. */
  const forLite =
    valgtObjekt && valgtSymbol && minstegrunnlag
      ? underMinstemål(valgtObjekt, valgtSymbol, minstegrunnlag)
      : null
  /** Typen og symbolet de valgte har felles, når de har det. */
  const fellesType =
    valgteObjekter.length > 1 && valgteObjekter.every((o) => o.type === valgteObjekter[0]!.type)
      ? valgteObjekter[0]!.type
      : null
  const fellesSym =
    valgteObjekter.length > 1 && valgteObjekter.every((o) => o.sym === valgteObjekter[0]!.sym)
      ? valgteObjekter[0]!.sym
      : null
  /** Hvordan et punkt settes med buer eller 90°-modus på. */
  const modushjelp = buer
    ? ' Hold og dra for en kurve, trykk for et hjørne.'
    : rettModus
      ? tegnes.length === 1
        ? ' 90°-modus: sett retningen på første side (Shift låser til 45°/90°).'
        : ' 90°-modus aktiv: hvert neste stykke låses i 90°.'
      : ''
  const avslutt = harMus
    ? 'Høyreklikk, Enter eller dobbelttrykk for å avslutte.'
    : // «Ferdig» står ved siden av teksten når det er nok punkter.
      ''
  const panorer = harMus ? 'Hold Mellomrom for å panorere.' : 'Flytt kartet med to fingre.'
  const hjelp =
    verktøy === 'tegn' && symbol
      ? symbol.type === PUNKTOBJEKT
        ? `Trykk i kartet for å sette ${symbol.navn.toLowerCase() || 'symbolet'}.`
        : tegnes.length === 0
          ? `Trykk i kartet for å begynne på ${symbol.navn.toLowerCase() || 'objektet'}.${modushjelp}`
          : `Trykk for neste punkt.${modushjelp} ${avslutt}`
      : verktøy === 'tegn'
        ? 'Velg et symbol i lista.'
        : verktøy === 'nyttpunkt'
          ? 'Trykk på streken i objektet der det nye punktet skal stå.'
          : verktøy === 'hull'
            ? tegnes.length === 0
              ? `Trykk inne i flata der hullet skal begynne.${modushjelp}`
              : `Trykk for neste punkt i hullet.${modushjelp} ${avslutt}`
          : verktøy === 'velg' && flere
            ? 'Trykk på objekter for å legge dem til eller ta dem ut. Dra en ramme for å velge alt inni den.'
          : verktøy === 'flytt'
            ? valgte.length > 1
              ? `Dra i et av de valgte for å flytte alle. ${panorer}`
              : `Dra i et objekt for å flytte det, også inne i en flate. ${panorer}`
          : verktøy === 'roter'
            ? dreiing
              ? `Dreid ${Math.abs(dreiing.grader).toLocaleString('nb-NO')}° ${dreiing.grader > 0 ? 'mot' : 'med'} klokka. Hold Shift for hele 15°.`
              : valgte.length > 0
                ? 'Dra rundt midten for å dreie det som er valgt. Trykk på et annet objekt for å dreie det i stedet.'
                : 'Trykk eller dra i objektet som skal dreies.'
          : verktøy === 'punkt'
            ? 'Dra i et punkt for å flytte bare det. Trykk på et objekt for å se punktene i det.'
            : verktøy === 'klipp'
              ? klippFra
                ? `Trykk på kanten der klippet skal ende.${harMus ? ' Høyreklikk eller Esc avbryter.' : ''}`
                : 'Trykk på en linje for å dele den der. I en flate: trykk på kanten der klippet skal begynne.'
              : verktøy === 'bytt'
                ? symbol
                  ? `Trykk på ${TYPE_BESTEMT[symbol.type] ?? 'objektet'} som skal bli ${symbol.nummer} ${symbol.navn.toLowerCase()}.`
                  : 'Velg symbolet i lista, og trykk så på objektene som skal få det.'
                : verktøy === 'plukk'
                  ? 'Trykk på et objekt i kartet for å hente symbolet dets og tegne med det.'
                  : verktøy === 'slåsammen'
                    ? 'Trykk på linja som skal hektes på den valgte.'
                    : verktøy === 'velg' && visHjelp && valgte.length === 0
                      ? harMus
                        ? 'Trykk på det som skal rettes. Hold Mellomrom og dra for å panorere.'
                        : 'Trykk på det som skal rettes, eller velg «Tegn».'
                      : null
  const melding = varsel ?? hjelp

  /** Navnet på verktøyet som er i bruk, foran veiledningen i kartet. */
  const verktøynavn =
    verktøy === 'velg'
      ? flere
        ? 'Velg flere'
        : null
      : verktøy === 'nyttpunkt'
        ? 'Nytt punkt'
        : verktøy === 'hull'
          ? 'Lag hull'
          : verktøy === 'slåsammen'
            ? 'Slå sammen'
            : (VERKTØY.find((v) => v.id === verktøy)?.navn ?? null)

  /** Direkte mål og status for statuslinja nederst i kartet. */
  const tilMeter = (d: number) => (red ? (d * red.mapData.crs.scale) / 100_000 : 0)
  const visMeter = (m: number) =>
    m >= 100 ? `${Math.round(m)} m` : `${m.toFixed(1).replace('.', ',')} m`
  let liveMål: string | null = null
  if (dreiing) {
    liveMål = `Dreid ${Math.abs(dreiing.grader).toLocaleString('nb-NO')}° ${dreiing.grader >= 0 ? 'mot' : 'med'} klokka`
  } else if (drag && (drag.dx !== 0 || drag.dy !== 0)) {
    liveMål = `Δ ${visMeter(tilMeter(Math.hypot(drag.dx, drag.dy)))}${dragSnapp ? ' · Snapp' : ''}`
  } else if (tegner && tegnes.length > 0 && beregnetPeker && !håndtak) {
    const siste = tegnes[tegnes.length - 1]!
    const stykke = Math.hypot(beregnetPeker.x - siste.x, beregnetPeker.y - siste.y)
    let total = stykke
    for (let i = 1; i < tegnes.length; i++) {
      total += Math.hypot(tegnes[i]!.x - tegnes[i - 1]!.x, tegnes[i]!.y - tegnes[i - 1]!.y)
    }
    const deler = [visMeter(tilMeter(stykke))]
    if (beregnetPeker.vinkelrett) deler.push('90°')
    if (tegnes.length >= 2) deler.push(`totalt ${visMeter(tilMeter(total))}`)
    if (beregnetPeker.lukkelinje) deler.push('90° lukking')
    else if (beregnetPeker.snappTreff) {
      deler.push(
        beregnetPeker.snappTreff.slag === 'start'
          ? 'snapp: start'
          : beregnetPeker.snappTreff.slag === 'punkt'
            ? 'snapp: punkt'
            : 'snapp: kant',
      )
    }
    liveMål = deler.join(' · ')
  } else if (valgteObjekter.length > 1) {
    liveMål = `${valgteObjekter.length} objekter valgt`
  } else if (opasitetMelding) {
    liveMål = opasitetMelding
  } else if (georef && bakgrunn && !bakgrunnSkjult && kartSkjult) {
    liveMål = 'O-kart skjult (W)'
  }

  /** Om et verktøy i paletten er i bruk, eller bryteren er på. */
  const erPå = (id: (typeof VERKTØY)[number]['id']): boolean =>
    id === 'velg'
      ? verktøy === 'velg' && !flere
      : id === 'flere'
        ? verktøy === 'velg' && flere
        : id === 'buer'
          ? buer
          : id === 'rett'
            ? rettModus
            : id === 'snapp'
              ? snapp
              : verktøy === id
  const brukVerktøy = (id: (typeof VERKTØY)[number]['id']) => {
    if (id === 'velg') {
      velgVerktøy('velg')
      setFlere(false)
    } else if (id === 'flere') vekslFlere()
    else if (id === 'buer') vekslBuer()
    else if (id === 'rett') vekslRettModus()
    else if (id === 'snapp') vekslSnapp()
    else velgVerktøy(id as Verktøy)
  }
  /** Et verktøy slik skinna og arket på en telefon viser det. */
  const somValg = (id: (typeof VERKTØY)[number]['id']): Verktøyvalg => {
    const v = VERKTØY.find((q) => q.id === id)!
    return {
      id,
      navn: v.navn,
      ikon: v.ikon,
      valgt: erPå(id),
      onVelg: () => {
        // Uten et symbol er det ingenting å tegne med; et trykk til bytter det.
        if ((id === 'tegn' || id === 'bytt') && (!symbol || verktøy === id)) setArk('symboler')
        brukVerktøy(id)
      },
    }
  }

  const verktøyknapper = VERKTØY.map((v) => {
    // 90°-modus og Buer hører til strektegningen, og vises i paletten mens en strek tegnes.
    if ((v.id === 'buer' || v.id === 'rett') && !tegnerStrek) return null
    const på = erPå(v.id)
    const valgtSymbolnavn =
      symbol && (v.id === 'tegn' || (v.id === 'bytt' && verktøy === 'bytt'))
        ? `${symbol.nummer} ${symbol.navn}`
        : null
    return (
      <button
        key={v.id}
        onMouseDown={utenFokus}
        className={
          v.id === 'tegn' || v.id === 'snapp' ? 'kartred-gruppestart' : undefined
        }
        onClick={() => brukVerktøy(v.id)}
        aria-pressed={på}
        aria-label={valgtSymbolnavn ? `${v.navn}: ${valgtSymbolnavn}` : v.navn}
        aria-description={v.hjelp}
        aria-keyshortcuts={v.tast}
      >
        <v.ikon aria-hidden="true" />
        {bredSkjerm && <kbd aria-hidden="true">{v.tast}</kbd>}
        <Tips navn={v.navn} tast={v.tast}>
          {v.hjelp}
          {valgtSymbolnavn && (
            <>
              {' '}
              Valgt: <b>{valgtSymbolnavn}</b>.
            </>
          )}
        </Tips>
      </button>
    )
  })

  const rettingspanel = rettingsmodus && (
    <section className="kartred-valgt kartred-retting" aria-label="Kartretting">
      <h3>
        <ClipboardPen aria-hidden="true" /> Kartretting
      </h3>
      {venter.length === 0 ? (
        <p className="hjelp">
          Gjør det som hører sammen — slett det som er feil, tegn det som er riktig, juster det
          rundt — og skriv så hva du har rettet. Det blir én endring med kartet før og etter i
          «Endringer til karttegneren».
        </p>
      ) : (
        <>
          <p className="kartred-retting-tittel">
            {venter.length === 1 ? '1 objekt' : `${venter.length} objekter`} endret siden forrige
            retting
          </p>
          <ul className="kartred-retting-deler">
            {venter.map((n) => {
              const { slag, symbol } = delnavn(n)
              return (
                <li key={n}>
                  <button onClick={() => visObjekter([n])} title="Vis objektet i kartet">
                    <b>{slag}</b> {symbol}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <label>
        Kommentar til karttegneren
        <textarea
          value={rettingstekst}
          rows={3}
          placeholder="F.eks. «Stien går lenger øst enn på kartet. Myra er mindre.»"
          onChange={(e) => setRettingstekst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              lagreRetting()
            }
          }}
        />
      </label>
      <div className="kartred-knapper">
        <button
          className="gronn"
          onClick={lagreRetting}
          disabled={venter.length === 0}
          title={`Samle endringene under kommentaren (${MOD}Enter)`}
        >
          Lagre kartretting
        </button>
      </div>
      {lagredeRettinger.length > 0 && (
        <>
          <h4>Lagret i utkastet ({lagredeRettinger.length})</h4>
          <ol className="kartred-rettinger">
            {lagredeRettinger.map((r) => {
              const iValget = valgte.filter(
                (n) => venter.includes(n) || (rettingFor(utkast, n) && rettingFor(utkast, n)!.id !== r.id),
              )
              return (
                <li key={r.id}>
                  <textarea
                    // Ny utgave når kommentaren endres utenfra (angre).
                    key={r.kommentar}
                    aria-label="Kommentar til kartrettingen"
                    defaultValue={r.kommentar}
                    rows={2}
                    placeholder="Uten kommentar"
                    onBlur={(e) => {
                      if (e.target.value !== r.kommentar) {
                        gjør(medRettingskommentar(utkast, r.id, e.target.value))
                      }
                    }}
                  />
                  <ul className="kartred-retting-deler">
                    {r.nøkler.map((n) => {
                      const { slag, symbol } = delnavn(n)
                      return (
                        <li key={n}>
                          <button onClick={() => visObjekter([n])} title="Vis objektet i kartet">
                            <b>{slag}</b> {symbol}
                          </button>
                          <button
                            className="kartred-ta-ut"
                            onClick={() => gjør(utenIRetting(utkast, n))}
                            aria-label="Ta ut av kartrettingen"
                            title="Ta ut av kartrettingen (endringen blir værende)"
                          >
                            <X aria-hidden="true" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <div className="kartred-knapper">
                    <button onClick={() => visObjekter(r.nøkler)}>Vis i kartet</button>
                    {iValget.length > 0 && (
                      <button
                        onClick={() => gjør(medIRetting(utkast, r.id, iValget))}
                        title="Legg de valgte endrede objektene til i denne kartrettingen"
                      >
                        Legg til valgte ({iValget.length})
                      </button>
                    )}
                    <button
                      onClick={() => gjør(utenRetting(utkast, r.id))}
                      title="Løs opp kartrettingen. Endringene blir værende, og kan samles på nytt."
                    >
                      Løs opp
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )

  const denne = versjon !== undefined ? `v${versjon}` : 'kartet i bruk'
  const konfliktpanel = konflikter.length > 0 && (bredSkjerm || visKonflikter) && (
    <section className="kartred-valgt kartred-konflikter" aria-label="Konflikter">
      <h3>
        <GitMerge aria-hidden="true" /> Velg hva som gjelder ({konflikter.length})
      </h3>
      <p className="hjelp">
        To har endret det samme. Trykk på et objekt for å se begge utgavene i kartet:{' '}
        <span className="kartred-konflikt-min">
          {konflikter.some((k) => kobling.avPost(`k:${k.id}`)) ? 'den som venter på svar' : 'din'} er blå
        </span>
        ,{' '}
        <span className="kartred-konflikt-deres">den som står nå, er oransje</span>.
      </p>
      <ul>
        {konflikter.map((k) => {
          const s = symboler.get((k.min ?? k.deres ?? k.før)?.sym ?? 0)
          const navn = s ? `${s.nummer} ${s.navn}` : 'Ukjent symbol'
          // I et felles utkast kan det være en annens endring som venter på svar.
          const eier = kobling.avPost(`k:${k.id}`)
          return (
            <li key={k.id} className={k.id === vistKonflikt ? 'valgt' : undefined}>
              <button
                className="kartred-konflikt-navn"
                onClick={() => visKonflikt(k.id)}
                aria-pressed={k.id === vistKonflikt}
                title="Vis objektet i kartet"
              >
                <b>{navn}</b>
                <small>{konflikttekst(k, denne, eier)}</small>
              </button>
              <div className="kartred-knapper">
                {kanBrukeMin(k) && (
                  <button onClick={() => avgjør(k.id, 'min')}>
                    {k.art === 'slettet' ? 'Slett det likevel' : eier ? `Bruk ${eiendoms(eier)}` : 'Bruk min'}
                  </button>
                )}
                <button onClick={() => avgjør(k.id, 'deres')}>
                  {k.grunn === 'egen' || (k.deres && eier)
                    ? 'Behold det som står'
                    : k.deres
                      ? `Behold ${k.av ? eiendoms(k.av) : denne}`
                      : eier
                        ? `Dropp ${eiendoms(eier)}`
                        : 'Dropp min'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {konflikter.length > 1 && (
        <div className="kartred-knapper">
          <button onClick={beholdAlle}>Behold alt som står</button>
        </div>
      )}
    </section>
  )

  /** Det som gjelder det som er valgt, rettingen og kommentarene; symbolene står for seg. */
  const seksjoner = (
    <>
      {konfliktpanel}
      {rettingspanel}
      {valgteObjekter.length > 1 && (
        <section className="kartred-valgt" aria-label="Valgte objekter">
          <h3>{valgteObjekter.length} objekter valgt</h3>
          <p className="hjelp">
            Dra i et av dem for å flytte alle, eller bruk «Flytt» (T) for å gripe hvor som
            helst i dem. Hold Shift, eller bruk «Velg flere» (M), for å
            legge til og ta ut.
          </p>
          {fellesType !== null && (
            <label>
              Symbol
              <select
                value={fellesSym ?? ''}
                onChange={(e) => byttSymbolPåValgte(Number(e.target.value))}
              >
                {fellesSym === null && (
                  <option value="" disabled>
                    Flere symboler
                  </option>
                )}
                {(symbolerPerType.get(fellesType) ?? INGEN_SYMBOLER).map((s) => (
                    <option key={s.sym} value={s.sym}>
                      {s.nummer} {s.navn}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <div className="kartred-knapper">
            <button onClick={dupliser} title="Lag en kopi av hvert objekt ved siden av (D)">
              <Copy aria-hidden="true" /> Dupliser
            </button>
            <button
              onClick={() => velgVerktøy('roter')}
              aria-pressed={verktøy === 'roter'}
              title="Dreie alle de valgte samlet, om midten av dem (R)"
            >
              <RotateCw aria-hidden="true" /> Roter
            </button>
            {valgteObjekter.some((o) => o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) && (
              <button
                onClick={rettVinkler}
                title="Gi linjene og flatene rette vinkler i hjørnene (Q)"
              >
                <IkonRetteVinkler aria-hidden="true" /> Rette vinkler
              </button>
            )}
            <button onClick={() => setValgt(null)}>Opphev valget</button>
            <button className="fare" onClick={slettValgt}>
              <Trash2 aria-hidden="true" /> Slett alle
            </button>
          </div>
        </section>
      )}
      {valgtObjekt && (
        <section className="kartred-valgt" aria-label="Valgt objekt">
          <h3>
            {valgtSymbol && <Symbolikon s={valgtSymbol} url={ikoner.get(valgtSymbol.sym)} />}
            {valgtSymbol ? `${valgtSymbol.nummer} ${valgtSymbol.navn}` : `Symbol ${valgtObjekt.sym / 1000}`}
          </h3>
          <p className="hjelp">
            {valgtObjekt.nøkkel < 0 || utkast.endret[valgtObjekt.nøkkel]
              ? `${valgtObjekt.nøkkel < 0 ? 'Nytt' : 'Endret'} i utkastet${
                  avHvem(valgtObjekt.nøkkel) ? ` av ${avHvem(valgtObjekt.nøkkel)}` : ''
                }.`
              : 'Slik det står i kartfila.'}{' '}
            {kanFormes
              ? verktøy === 'punkt'
                ? 'Dra i et punkt for å endre formen.'
                : verktøy === 'flytt'
                  ? 'Dra hvor som helst i det for å flytte alt.'
                  : 'Dra i et punkt for å endre formen, eller i streken for å flytte alt.'
              : 'Dra for å flytte.'}
          </p>
          {ogsåValgtAv.length > 0 && (
            <p className="advarsel" role="status">
              {ogsåValgtAv.join(' og ')} holder på med det nå.
            </p>
          )}
          {forLite && (
            <p className="advarsel kartred-minstemaal" role="status">
              <b>Under minstemålet.</b> {forLite}
            </p>
          )}
          <label>
            Symbol
            <select
              value={valgtObjekt.sym}
              onChange={(e) => gjør(medEndret(utkast, { ...valgtObjekt, sym: Number(e.target.value) }))}
            >
              {!valgtSymbol && <option value={valgtObjekt.sym}>{valgtObjekt.sym / 1000}</option>}
              {(symbolerPerType.get(valgtObjekt.type) ?? INGEN_SYMBOLER).map((s) => (
                  <option key={s.sym} value={s.sym}>
                    {s.nummer} {s.navn}
                  </option>
                ))}
            </select>
          </label>
          {valgtObjekt.type === PUNKTOBJEKT && (
            <label>
              Dreining
              <span className="kartred-dreining">
                <input
                  type="range"
                  min={0}
                  max={359}
                  step={1}
                  value={Math.round(vinkelI(valgtObjekt)) % 360}
                  onChange={(e) => drei(Number(e.target.value))}
                  aria-label="Dreining i grader, mot klokka"
                />
                <input
                  type="number"
                  min={0}
                  max={360}
                  step={1}
                  value={vinkelI(valgtObjekt)}
                  onChange={(e) => e.target.value !== '' && drei(Number(e.target.value))}
                  aria-label="Dreining i grader"
                />
                °
              </span>
            </label>
          )}
          <div className="kartred-knapper">
            {kanFormes && (
              <button
                onClick={vekslNyttPunkt}
                aria-pressed={verktøy === 'nyttpunkt'}
                title="Sett et nytt punkt på streken (N)"
              >
                <IkonNyttPunkt aria-hidden="true" /> Nytt punkt
              </button>
            )}
            {kanFormes && (
              <button
                onClick={fjernPunkt}
                disabled={valgtPunkt === null}
                title="Ta bort punktet som er valgt (⌫)"
              >
                <IkonFjernPunkt aria-hidden="true" /> Fjern punktet
              </button>
            )}
            {valgtObjekt.type === FLATEOBJEKT && (
              <button
                onClick={vekslHull}
                aria-pressed={verktøy === 'hull'}
                title="Tegn et hull i flata (H)"
              >
                <IkonLagHull aria-hidden="true" /> Lag hull
              </button>
            )}
            {valgtPunkt !== null && hullMed(valgtObjekt, valgtPunkt) !== null && (
              <button onClick={fjernHull} title="Fjern hullet det valgte punktet hører til">
                Fjern hullet
              </button>
            )}
            {valgtObjekt.type === LINJEOBJEKT && (
              <button
                onClick={vekslSlåSammen}
                aria-pressed={verktøy === 'slåsammen'}
                title="Hekt en annen linje med samme symbol på denne (J)"
              >
                <IkonSlåSammen aria-hidden="true" /> Slå sammen
              </button>
            )}
            {kanFormes && (
              <button
                onClick={() => velgVerktøy('roter')}
                aria-pressed={verktøy === 'roter'}
                title="Dreie objektet om midten (R)"
              >
                <RotateCw aria-hidden="true" /> Roter
              </button>
            )}
            {kanFormes && (
              <button onClick={rettVinkler} title="Gi objektet rette vinkler i hjørnene (Q)">
                <IkonRetteVinkler aria-hidden="true" /> Rette vinkler
              </button>
            )}
            {valgtObjekt.type === LINJEOBJEKT && (
              <button onClick={snuValgt} title="Snu retningen på linja, for symboler med en side (I)">
                <ArrowLeftRight aria-hidden="true" /> Snu retning
              </button>
            )}
            <button onClick={dupliser} title="Lag en kopi av objektet ved siden av (D)">
              <Copy aria-hidden="true" /> Dupliser
            </button>
            <button className="fare" onClick={slettValgt} title="Slett objektet (⌫)">
              <Trash2 aria-hidden="true" /> Slett
            </button>
          </div>
        </section>
      )}
      {visHjelp && bredSkjerm && valgte.length === 0 && (
        <section className="kartred-valgt kartred-komigang" aria-label="Kom i gang">
          <h3>Slik retter du kartet</h3>
          <ol>
            <li>
              <b>Rett noe som står der:</b> trykk på det i kartet. Dra for å flytte det, dra i et
              punkt for å endre formen, eller slett det.
            </li>
            <li>
              <b>Tegn noe nytt:</b> velg symbolet i lista under, og trykk i kartet der det skal
              stå. En sti eller en flate tegnes punkt for punkt.
            </li>
            <li>
              <b>Lagre:</b> «Lag kartversjon» skriver endringene inn i en kopi av kartfila. Fram
              til da er alt et utkast, og alt kan angres.
            </li>
            <li>
              <b>Originalfila:</b> kopien er til feltarbeid og utskrift, ikke en ny original.
              Send endringene til karttegneren med «Endringer til karttegneren», så legger hen
              dem inn i OCAD eller OpenOrienteering Mapper.
            </li>
          </ol>
          <div className="kartred-knapper">
            <button onClick={() => setVisTaster(true)}>
              <Keyboard aria-hidden="true" /> Hurtigtaster
            </button>
            <button onClick={() => byttVisHjelp(false)}>Skjul hjelpen</button>
          </div>
        </section>
      )}
      {/* På en telefon tar en tom liste plass fra kartet uten å vise noe. */}
      {visKommentarer && (bredSkjerm || kartkommentarer.length > 0) && (
        <section className="kartred-valgt kartred-kommentarer" aria-label="Kartkommentarer">
          <h3>
            <MessageSquareText aria-hidden="true" /> Kartkommentarer
          </h3>
          {kartkommentarer.length === 0 ? (
            <p className="hjelp">
              Ingen kommentarer er merket «Gjelder kartet». Kryss av for det i kommentaren, så
              vises den her.
            </p>
          ) : (
            <ul>
              {kommentarerÅVise.length === 0 && (
                <li className="hjelp">Alle kommentarene er løst.</li>
              )}
              {kommentarerÅVise.map((a) => {
                const løst = !erNotat(a) && a.status === 'løst'
                return (
                  <li key={a.id}>
                    <button
                      className={a.id === valgtKommentar ? 'valgt' : undefined}
                      aria-pressed={a.id === valgtKommentar}
                      onClick={() => setValgtKommentar(a.id === valgtKommentar ? null : a.id)}
                      title="Vis kommentaren i kartet"
                    >
                      <span className={løst ? 'løst' : undefined}>{a.text || 'Uten tekst'}</span>
                      <small>
                        {a.by ?? 'Ukjent'}
                        {løst ? ' · løst' : ''}
                        {erNotat(a) ? ' · notat' : ''}
                      </small>
                    </button>
                    {!erNotat(a) && (
                      <button
                        className={`kartred-løs${løst ? '' : ' gronn'}`}
                        onClick={() => onByttStatus(a.id)}
                        title={løst ? 'Åpne kommentaren igjen' : 'Marker kommentaren som løst'}
                      >
                        {løst ? 'Åpne igjen' : 'Løs'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {løsteKommentarer.length > 0 && (
            <button
              className="liten"
              aria-pressed={visLøste}
              onClick={() => {
                setVisLøste(!visLøste)
                if (visLøste && løsteKommentarer.some((a) => a.id === valgtKommentar)) setValgtKommentar(null)
              }}
            >
              {visLøste ? 'Skjul løste' : `Vis løste (${løsteKommentarer.length})`}
            </button>
          )}
        </section>
      )}
    </>
  )
  const symbolvelger = (
    <Symbolvelger
      symboler={red?.symboler ?? INGEN_SYMBOLER}
      ikoner={ikoner}
      verktøy={verktøy}
      valgtSymbol={symbol}
      sistBrukte={sistBrukte}
      bredSkjerm={bredSkjerm}
      søkefelt={søkefelt}
      onVelg={velgSymbolFraArket}
    />
  )
  const panel = (
    <div className="kartred-panel">
      {seksjoner}
      {symbolvelger}
    </div>
  )
  /**
   * På en telefon ligger panelet over kartet, og bare når det har noe å vise:
   * symbolene, som før tok to femdeler av skjermen hele tiden, åpnes når det
   * skal tegnes.
   */
  const harSeksjoner =
    (konflikter.length > 0 && visKonflikter && verktøy !== 'tegn') ||
    rettingsmodus ||
    // Det som nettopp er tegnet, er valgt, men panelet ville dekket kartet mens
    // man tegner videre. «Velg» tar det fram.
    (valgteObjekter.length > 0 && verktøy !== 'tegn') ||
    (visKommentarer && kartkommentarer.length > 0)
  const lukkSeksjoner = () => {
    if (valgteObjekter.length > 0) setValgte([])
    else if (konflikter.length > 0 && visKonflikter) {
      setVisKonflikter(false)
      setVistKonflikt(null)
    } else if (visKommentarer && kartkommentarer.length > 0) vekslKommentarer()
    else if (rettingsmodus) vekslRettingsmodus()
  }

  /** Det som styrer hva som vises under og over tegningen: i raden, eller bak «Mer» på telefon. */
  const visningsvalg = (
    <>
        <button
          onMouseDown={utenFokus}
          onClick={onVelgSpor}
          aria-pressed={spor.length > 0}
          aria-label={spor.length > 0 ? `Spor, ${spor.length} vises` : 'Spor'}
        >
          <Footprints aria-hidden="true" />
          {!bredSkjerm && <span>Spor</span>}
          {spor.length > 0 && <span className="kartred-antall">{spor.length}</span>}
          <Tips navn="Spor">
            Vis loggsporene fra utsettingen eller opplastede spor under tegningen.
          </Tips>
        </button>
        <button
          onMouseDown={utenFokus}
          onClick={vekslKommentarer}
          aria-pressed={visKommentarer}
          aria-label={
            åpneKommentarer > 0 ? `Kartkommentarer, ${åpneKommentarer} uløste` : 'Kartkommentarer'
          }
        >
          <MessageSquareText aria-hidden="true" />
          {!bredSkjerm && <span>Kommentarer</span>}
          {åpneKommentarer > 0 && <span className="kartred-antall">{åpneKommentarer}</span>}
          <Tips navn="Kartkommentarer">
            Vis kommentarene og notatene som er merket «Gjelder kartet», over tegningen. De løste
            står bak «Vis løste» i lista.
          </Tips>
        </button>
        <button
          onMouseDown={utenFokus}
          onClick={vekslRettingsmodus}
          aria-pressed={rettingsmodus}
          aria-label={
            rettingsmodus && venter.length > 0
              ? `Kartretting, ${venter.length} venter på kommentar`
              : 'Kartretting'
          }
          aria-keyshortcuts="C"
        >
          <ClipboardPen aria-hidden="true" />
          {!bredSkjerm && <span>Kartretting</span>}
          {rettingsmodus && venter.length > 0 && (
            <span className="kartred-antall">{venter.length}</span>
          )}
          <Tips navn="Kartretting" tast="C">
            Samle endringene som hører sammen under én kommentar, så de står som én endring med
            kartet før og etter i rapporten til karttegneren.
          </Tips>
        </button>
        {bilde.deling !== 'av' && (
          <button
            onMouseDown={utenFokus}
            onClick={vekslAndres}
            aria-pressed={visAndres}
            aria-label="Vis hvem som har tegnet hva"
            aria-keyshortcuts="U"
          >
            <Users aria-hidden="true" />
            {!bredSkjerm && <span>Hvem har tegnet</span>}
            <Tips navn="Hvem har tegnet hva" tast="U">
              Merk det de andre har endret i det felles utkastet, med fargene deres. Det de har
              slettet, er stiplet.
            </Tips>
          </button>
        )}
        <label
          className={`kartred-bakgrunn${bakgrunnSkjult && bakgrunn ? ' skjult-bakgrunn' : ''}`}
          title={
            georef
              ? 'Kart eller flyfoto under det du tegner (L skjuler/viser raskt)'
              : 'Kartet må være georeferert eller kalibrert før et bakgrunnskart kan legges under'
          }
        >
          <Layers aria-hidden="true" />
          <select
            aria-label="Bakgrunnskart"
            value={bakgrunn ?? 'av'}
            disabled={!georef}
            onChange={(e) => {
              const v = e.target.value === 'av' ? null : (e.target.value as UnderlagId)
              setBakgrunn(v)
              setBakgrunnSkjult(false)
              if (v) sistBakgrunn.current = v
              husk(BAKGRUNNSVALG, v ?? 'av')
            }}
          >
            <option value="av">Ingen bakgrunn</option>
            {UNDERLAG.map((k) => (
              <option key={k.id} value={k.id}>
                {k.navn}
              </option>
            ))}
          </select>
        </label>
        {georef && bakgrunn && !bakgrunnSkjult && bredSkjerm && (
          <label
            className="kartred-dekkevne"
            title="Hvor tydelig orienteringskartet står over bakgrunnen (, / . justerer, W skjuler/viser)"
          >
            Kartet
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={kartSkjult ? 0 : kartdekkevne}
              onChange={(e) => {
                const v = Number(e.target.value)
                setKartSkjult(false)
                setKartdekkevne(v)
                husk(KARTDEKKEVNE, String(v))
              }}
            />
          </label>
        )}
        {georef && bakgrunn && (
          <button
            ref={bakgrunnKnappRef}
            type="button"
            className={`kartred-bakgrunn-juster${harBakgrunnJustering ? ' justert' : ''}`}
            onMouseDown={utenFokus}
            aria-pressed={Boolean(visBakgrunnPanel)}
            aria-expanded={Boolean(visBakgrunnPanel)}
            aria-label="Juster bakgrunnskart"
            onClick={() => {
              if (visBakgrunnPanel) return setVisBakgrunnPanel(null)
              const r = bakgrunnKnappRef.current?.getBoundingClientRect()
              setVisBakgrunnPanel({
                left: r ? Math.max(8, Math.min(r.left, window.innerWidth - 296)) : 16,
                // På en telefon trykkes knappen i et ark nederst; panelet står øverst, over kartet.
                top: !bredSkjerm ? 104 : r ? r.bottom + 6 : 96,
              })
            }}
          >
            <SlidersHorizontal aria-hidden="true" />
            <Tips navn="Juster bakgrunnskart">
              Gjennomsiktighet, metning, kontrast og lysstyrke for bakgrunnskartet og flyfoto.
            </Tips>
          </button>
        )}
    </>
  )

  return (
    <div
      className={`app løypelegger kartredigerer${bredSkjerm ? '' : ' mobil mobilkart'}`}
      ref={appRef}
    >
      {hode}
      {bredSkjerm && (
      <div className="toppbar verktøyrad kartred-rad" role="toolbar" aria-label="Kartredigering">
        <button
          onMouseDown={utenFokus}
          onClick={angre}
          disabled={!bilde.kanAngre}
          aria-label="Angre"
          aria-keyshortcuts={MAC ? 'Meta+Z' : 'Control+Z'}
        >
          <Undo2 aria-hidden="true" />
          <Tips navn="Angre" tast={`${MOD}Z`} />
        </button>
        <button
          onMouseDown={utenFokus}
          onClick={gjørOm}
          disabled={!bilde.kanGjøreOm}
          aria-label="Gjør om"
          aria-keyshortcuts={MAC ? 'Meta+Shift+Z' : 'Control+Shift+Z'}
        >
          <Redo2 aria-hidden="true" />
          <Tips navn="Gjør om" tast={`${MOD}⇧Z`} />
        </button>
        <span className="kartred-skille" aria-hidden="true" />
        {visningsvalg}
        <span className="kartred-fyll" />
        <button
            onMouseDown={utenFokus}
            onClick={() => setVisTaster(true)}
            aria-label="Hurtigtaster og hjelp"
            aria-keyshortcuts="?"
            className="tips-høyre"
          >
            <Keyboard aria-hidden="true" />
            <Tips navn="Hurtigtaster og hjelp" tast="?" />
          </button>
        {ulagret > 0 && (
          <button onClick={forkast} title="Forkast alle endringene som ikke er lagret som versjon">
            Forkast
          </button>
        )}
        <button
          className="primar kartred-lagre"
          onClick={beOmVersjon}
          disabled={ulagret === 0 || lagrer || !red}
          title={
            ulagret === 0
              ? 'Ingenting er endret'
              : konflikter.length > 0
                ? 'Velg først hva som gjelder for objektene i konflikt'
                : `Skriv endringene inn i kartfila som kartversjon ${nesteVersjon} (${MOD}S)`
          }
        >
          {lagrer
            ? 'Lagrer …'
            : endringer === 0
              ? 'Lag kartversjon'
              : `Lag kartversjon (${endringer} ${endringer === 1 ? 'endring' : 'endringer'})`}
        </button>
        <button
            onMouseDown={utenFokus}
            onClick={() => leggSidespalteSammen(!sidespalteSammen)}
            aria-pressed={!sidespalteSammen}
            aria-label={sidespalteSammen ? 'Vis sidepanelet' : 'Skjul sidepanelet'}
            className="tips-høyre"
          >
            {sidespalteSammen ? (
              <PanelRightOpen aria-hidden="true" />
            ) : (
              <PanelRightClose aria-hidden="true" />
            )}
            <Tips navn={sidespalteSammen ? 'Vis sidepanelet' : 'Skjul sidepanelet'} tast={`${MOD}B`} />
          </button>
      </div>
      )}
      {feil && <p className="varsel kartred-feil">{feil}</p>}
      <div
        className={`innhold${bredSkjerm ? ' delt' : ''}${bredSkjerm && sidespalteSammen ? ' sidespalte-sammen' : ''}`}
        style={
          bredSkjerm && !sidespalteSammen && panelBredde
            ? ({ '--sidespalte-bredde': `min(${panelBredde}px, 40vw)` } as CSSProperties)
            : undefined
        }
      >
        <div className="kartred-arbeidsflate">
          <div
            className="kartflate"
            data-verktoy={verktøy === 'velg' && flere ? 'flere' : verktøy}
          >
            {red ? (
              <MapView
                mapData={red.mapData}
                visMålestokk={visMålestokk}
                onVekslMålestokk={onVekslMålestokk}
                onPickPoint={trykk}
                onPeker={flyttPeker}
                panorerMedMellomrom={!opptatt}
                onHøyreklikk={høyreklikk}
                sikte={sikte}
                onStrøk={
                  verktøy === 'velg' ||
                  verktøy === 'flytt' ||
                  verktøy === 'roter' ||
                  verktøy === 'punkt' ||
                  drarKurve
                    ? strøk
                    : undefined
                }
                onKart={setKart}
                startUtsnitt={utsnitt.current}
                onUtsnitt={lagreUtsnitt}
                annotations={visteKommentarer}
                selectedAnnotationId={visKommentarer ? valgtKommentar : null}
                onSelectAnnotation={velgKommentar}
                kommentarerTrykkbare={verktøy === 'velg'}
                paatrykk={paatrykk}
                kropp={kropp}
                spor={spor}
              />
            ) : (
              !feil && <p className="kart-melding">Leser kartet …</p>
            )}
            {bredSkjerm && (
              <div
                className="kart-knapper palett kartred-palett"
                role="toolbar"
                aria-label="Verktøy"
                aria-orientation="vertical"
              >
                {verktøyknapper}
              </div>
            )}
            {!bredSkjerm && bilde.kanAngre && <Kartvenstre onAngre={angre} />}
            <Tegnere andre={bilde.andre} onVis={visTegner} korte={!bredSkjerm} />
            {!bredSkjerm && (
              <Verktøyskinne
                faste={[somValg('velg'), somValg('tegn')]}
                aktivt={
                  verktøy === 'tegn' || (verktøy === 'velg' && !flere)
                    ? null
                    : verktøy === 'velg'
                      ? somValg('flere')
                      : VERKTØY.some((v) => v.id === verktøy)
                        ? somValg(verktøy as (typeof VERKTØY)[number]['id'])
                        : null
                }
                onÅpne={() => setArk('verktøy')}
              />
            )}
            {!bredSkjerm && harSeksjoner && !åpenKommentar && (
              <div className="panel kartred-bunnpanel">
                <ArkHank onClose={lukkSeksjoner} />
                <button className="panel-lukk" onClick={lukkSeksjoner} aria-label="Lukk">
                  <X aria-hidden="true" />
                </button>
                {seksjoner}
              </div>
            )}
            {åpenKommentar && (
              <section className="kartred-kommentarkort" aria-label="Kartkommentar">
                <button
                  className="kartred-kommentarkort-lukk"
                  onClick={() => setValgtKommentar(null)}
                  aria-label="Lukk kommentaren"
                >
                  <X aria-hidden="true" />
                </button>
                <p className={åpenKommentarLøst ? 'løst' : undefined}>
                  {åpenKommentar.text || 'Uten tekst'}
                </p>
                <small>
                  {åpenKommentar.by ?? 'Ukjent'} · {norskDato(new Date(skrevetNår(åpenKommentar)))}
                  {erNotat(åpenKommentar) ? ' · notat' : ''}
                  {åpenKommentarLøst ? ' · løst' : ''}
                </small>
                {åpenKommentar.replies.length > 0 && (
                  <ul>
                    {åpenKommentar.replies.map((svar, i) => (
                      <li key={i}>
                        <b>{svar.by ?? 'Ukjent'}:</b> {svar.text}
                      </li>
                    ))}
                  </ul>
                )}
                {!erNotat(åpenKommentar) && (
                  <button
                    className={åpenKommentarLøst ? undefined : 'primar'}
                    onClick={() => onByttStatus(åpenKommentar.id)}
                  >
                    {åpenKommentarLøst ? 'Åpne igjen' : 'Løs'}
                  </button>
                )}
              </section>
            )}
            {georef && bakgrunn && !bakgrunnSkjult && (
              <p className="kartred-opphav">{underlag(bakgrunn).attribution}</p>
            )}
            {melding && (
              <div className="kart-melding">
                {/* På en telefon står symbolet det tegnes med her, og byttes med et trykk. */}
                {!bredSkjerm && symbol && (verktøy === 'tegn' || verktøy === 'bytt') && (
                  <button
                    className="kartred-symbolvalg"
                    onClick={() => setArk('symboler')}
                    aria-label={`Symbol: ${symbol.nummer} ${symbol.navn}. Bytt symbol`}
                  >
                    <Symbolikon s={symbol} url={ikoner.get(symbol.sym)} />
                    <span>
                      {symbol.nummer} {symbol.navn}
                    </span>
                    <ChevronDown aria-hidden="true" />
                  </button>
                )}
                {!varsel && verktøynavn && (bredSkjerm || !symbol || verktøy !== 'tegn') && (
                  <b>{verktøynavn}: </b>
                )}
                {melding}
                {tegner &&
                  tegnes.length >= (verktøy === 'hull' || symbol?.type === FLATEOBJEKT ? 3 : 2) && (
                    <>
                      {' '}
                      <button className="liten" onClick={fullførTegning}>
                        Ferdig
                      </button>
                    </>
                  )}
                {tegner && tegnes.length > 0 && (
                  <>
                    {' '}
                    <button className="liten" onClick={() => setTegnes([])}>
                      Avbryt
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          {bredSkjerm && (
            <footer className="kartred-status" aria-label="Statuslinje">
              <div className="kartred-status-venstre">
                <span className="kartred-status-verktoy">
                  {verktøynavn ?? 'Velg'}
                </span>
                {symbol && (verktøy === 'tegn' || verktøy === 'bytt') && (
                  <span className="kartred-status-symbol">
                    <Symbolikon s={symbol} url={ikoner.get(symbol.sym)} />
                    <span>
                      {symbol.nummer} {symbol.navn}
                    </span>
                  </span>
                )}
                {liveMål ? (
                  <span className="kartred-status-mal">{liveMål}</span>
                ) : (
                  <span className="kartred-status-tips">
                    Mellomrom + dra for å panorere · Høyreklikk for meny
                  </span>
                )}
              </div>
              <div className="kartred-status-hoyre">
                {delingstekst && (
                  <span
                    className={`kartred-deling ${bilde.deling}`}
                    title={delingstekst.hjelp}
                    data-omvisning="kartdeling"
                  >
                    {delingstekst.tekst}
                  </span>
                )}
                <button
                  type="button"
                  className="kartred-modusknapp"
                  onMouseDown={utenFokus}
                  onClick={vekslRettModus}
                  aria-pressed={rettModus}
                  title="90°-modus: lås hvert neste stykke i 90° (O)"
                >
                  <Ikon90Modus aria-hidden="true" />
                  <span>90°</span>
                  <kbd>O</kbd>
                </button>
                <button
                  type="button"
                  className="kartred-modusknapp"
                  onMouseDown={utenFokus}
                  onClick={vekslBuer}
                  aria-pressed={buer}
                  title="Buer: hold og dra for kurver (B)"
                >
                  <IkonBuer aria-hidden="true" />
                  <span>Buer</span>
                  <kbd>B</kbd>
                </button>
                <button
                  type="button"
                  className="kartred-modusknapp"
                  onMouseDown={utenFokus}
                  onClick={vekslSnapp}
                  aria-pressed={snapp}
                  title={`Snapp til punkter og linjer (G). Hold ${MAC ? '⌥' : 'Alt'} for å slå midlertidig av/på.`}
                >
                  <Magnet aria-hidden="true" />
                  <span>Snapp</span>
                  <kbd>G</kbd>
                </button>
                <span className="kartred-status-skille" aria-hidden="true" />
                <div className="kartred-zoomgruppe" role="group" aria-label="Zoom">
                  <button
                    type="button"
                    onMouseDown={utenFokus}
                    onClick={() => zoomKart(-1)}
                    aria-label="Zoom ut"
                    title="Zoom ut (−)"
                  >
                    <ZoomOut aria-hidden="true" />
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
                    onClick={() => zoomKart(1)}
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
        {bredSkjerm ? (
          sidespalteSammen ? (
            <aside className="sidespalte sammen" aria-label="Symboler og valgt objekt">
              <button
                className="sidespalte-fold"
                onClick={() => leggSidespalteSammen(false)}
                aria-label="Vis sidepanelet"
                title={`Vis sidepanelet (${MOD}B)`}
              >
                <ChevronsLeft aria-hidden="true" />
                <span>Symboler</span>
              </button>
            </aside>
          ) : (
            <>
              <div
                className="kartred-skillelinje"
                role="separator"
                aria-orientation="vertical"
                aria-label="Endre bredden på sidepanelet"
                title="Dra for å endre bredden på panelet"
                onPointerDown={begynnPaneldrag}
              />
              <aside className="sidespalte" aria-label="Symboler og valgt objekt">
                {panel}
              </aside>
            </>
          )
        ) : null}
      </div>
      {!bredSkjerm && ark === 'verktøy' && (
        <Verktøyark
          onLukk={() => setArk(null)}
          bolker={[
            { tittel: 'Velg og endre', verktøy: (['velg', 'flere', 'flytt', 'roter', 'punkt'] as const).map(somValg) },
            { tittel: 'Tegn', verktøy: (['tegn', 'klipp', 'bytt', 'plukk'] as const).map(somValg) },
            { tittel: 'Slik tegnes det', verktøy: (['buer', 'rett', 'snapp'] as const).map(somValg) },
          ]}
        />
      )}
      {!bredSkjerm && ark === 'symboler' && (
        <Portal>
          <div className="overlegg lett" onClick={() => setArk(null)}>
            <div
              className="dialog symbolark"
              role="dialog"
              aria-label="Velg symbol"
              onClick={(e) => e.stopPropagation()}
            >
              <ArkHank onClose={() => setArk(null)} />
              {symbolvelger}
            </div>
          </div>
        </Portal>
      )}
      {!bredSkjerm && kort?.åpent && (
        <Områdekort tittel="Kart" onLukk={kort.onLukk}>
          {ulagret > 0 && (
            <Kortlagring
              lagre={lagrer ? 'Lagrer …' : `Lag kartversjon (${endringer})`}
              av={lagrer || !red}
              onLagre={beOmVersjon}
              onForkast={forkast}
              onLukk={kort.onLukk}
            />
          )}
          {delingstekst && (
            <p className={`kartred-deling ${bilde.deling}`} title={delingstekst.hjelp}>
              {delingstekst.tekst}
            </p>
          )}
          {/* Et trykk på en av knappene viser noe i kartet, så kortet går bort.
              Bakgrunnskartet velges i en nedtrekksliste, og kortet står. */}
          <div
            className="kartred-mer"
            role="group"
            aria-label="Vis i kartet"
            onClick={(e) => {
              if ((e.target as Element).closest('button')) kort.onLukk()
            }}
          >
            {visningsvalg}
          </div>
          <Kortfliser
            fliser={[
              ...(bilde.kanGjøreOm
                ? [{ id: 'gjør-om', navn: 'Gjør om', ikon: Redo2, onClick: gjørOm }]
                : []),
              ...somFliser(menyrader ?? []),
            ]}
            onLukk={kort.onLukk}
          />
        </Områdekort>
      )}
      {visBakgrunnPanel && georef && bakgrunn && (
        <section
          className="kartred-bakgrunn-panel"
          aria-label="Juster bakgrunnskart"
          style={{ left: visBakgrunnPanel.left, top: visBakgrunnPanel.top }}
        >
          <div className="kartred-bakgrunn-panel-hode">
            <strong>{underlag(bakgrunn).navn}</strong>
            <button
              type="button"
              className="kartred-bakgrunn-lukk"
              onClick={() => setVisBakgrunnPanel(null)}
              aria-label="Lukk justering"
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <label className="kartred-glider">
            <span>
              <span>O-kartet (, / .)</span>
              <span className="kartred-glider-verdi">
                {kartSkjult ? 'Skjult (W)' : `${Math.round(kartdekkevne * 100)} %`}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={kartSkjult ? 0 : kartdekkevne}
              onChange={(e) => {
                const v = Number(e.target.value)
                setKartSkjult(false)
                setKartdekkevne(v)
                husk(KARTDEKKEVNE, String(v))
              }}
            />
          </label>
          <label className="kartred-glider">
            <span>
              <span>Bakgrunn</span>
              <span className="kartred-glider-verdi">
                {Math.round(bakgrunnJustering.dekkevne * 100)} %
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bakgrunnJustering.dekkevne}
              onChange={(e) => endreBakgrunnJustering({ dekkevne: Number(e.target.value) })}
            />
          </label>
          <label className="kartred-glider">
            <span>
              <span>Metning</span>
              <span className="kartred-glider-verdi">
                {bakgrunnJustering.metning === -1
                  ? 'Gråtoner'
                  : `${bakgrunnJustering.metning > 0 ? '+' : ''}${Math.round(bakgrunnJustering.metning * 100)} %`}
              </span>
            </span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={bakgrunnJustering.metning}
              onChange={(e) => endreBakgrunnJustering({ metning: Number(e.target.value) })}
            />
          </label>
          <label className="kartred-glider">
            <span>
              <span>Kontrast</span>
              <span className="kartred-glider-verdi">
                {bakgrunnJustering.kontrast > 0 ? '+' : ''}
                {Math.round(bakgrunnJustering.kontrast * 100)} %
              </span>
            </span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={bakgrunnJustering.kontrast}
              onChange={(e) => endreBakgrunnJustering({ kontrast: Number(e.target.value) })}
            />
          </label>
          <label className="kartred-glider">
            <span>
              <span>Lysstyrke</span>
              <span className="kartred-glider-verdi">
                {bakgrunnJustering.lysstyrke > 0 ? '+' : ''}
                {Math.round(bakgrunnJustering.lysstyrke * 100)} %
              </span>
            </span>
            <input
              type="range"
              min={-0.5}
              max={0.5}
              step={0.05}
              value={bakgrunnJustering.lysstyrke}
              onChange={(e) => endreBakgrunnJustering({ lysstyrke: Number(e.target.value) })}
            />
          </label>
          <div className="kartred-bakgrunn-panel-fot">
            <button
              type="button"
              aria-pressed={kartSkjult}
              onClick={vekslKartSynlig}
              title="Skjul eller vis O-kartet over bakgrunnskartet (W)"
            >
              {kartSkjult ? 'Vis kart (W)' : 'Skjul kart (W)'}
            </button>
            <button
              type="button"
              aria-pressed={bakgrunnJustering.metning === -1}
              onClick={() =>
                endreBakgrunnJustering({ metning: bakgrunnJustering.metning === -1 ? 0 : -1 })
              }
            >
              Gråtoner
            </button>
            <button
              type="button"
              disabled={!harBakgrunnJustering}
              onClick={() => endreBakgrunnJustering(STANDARD_BAKGRUNN_JUSTERING)}
              title="Tilbakestill metning, kontrast, lysstyrke og dekkevne"
            >
              <RotateCcw aria-hidden="true" /> Nullstill
            </button>
          </div>
        </section>
      )}
      {kontekstmeny && (
        <div
          className="kartred-kontekstmeny"
          role="menu"
          aria-label="Handlinger"
          style={{
            left: Math.min(kontekstmeny.x, Math.max(8, window.innerWidth - 230)),
            top: Math.min(kontekstmeny.y, Math.max(8, window.innerHeight - 320)),
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {valgteObjekter.length > 0 && (
            <>
              {valgtObjekt && symboler.get(valgtObjekt.sym) && (
                <button
                  role="menuitem"
                  onClick={() => {
                    const s = symboler.get(valgtObjekt.sym)
                    if (s) {
                      settAktivtSymbol(s)
                      velgVerktøy('tegn')
                    }
                    setKontekstmeny(null)
                  }}
                >
                  <span>Tegn med samme symbol</span>
                  <kbd>E</kbd>
                </button>
              )}
              <button
                role="menuitem"
                onClick={() => {
                  kopier()
                  setKontekstmeny(null)
                }}
              >
                <span>Kopier</span>
                <kbd>{MOD}C</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  dupliser()
                  setKontekstmeny(null)
                }}
              >
                <span>Dupliser</span>
                <kbd>D</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  velgVerktøy('roter')
                  setKontekstmeny(null)
                }}
              >
                <span>Roter</span>
                <kbd>R</kbd>
              </button>
              {valgteObjekter.some((o) => o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) && (
                <button
                  role="menuitem"
                  onClick={() => {
                    rettVinkler()
                    setKontekstmeny(null)
                  }}
                >
                  <span>Rette vinkler</span>
                  <kbd>Q</kbd>
                </button>
              )}
              {kanFormes && (
                <button
                  role="menuitem"
                  onClick={() => {
                    vekslNyttPunkt()
                    setKontekstmeny(null)
                  }}
                >
                  <span>Nytt punkt</span>
                  <kbd>N</kbd>
                </button>
              )}
              {valgtObjekt?.type === FLATEOBJEKT && (
                <button
                  role="menuitem"
                  onClick={() => {
                    vekslHull()
                    setKontekstmeny(null)
                  }}
                >
                  <span>Lag hull</span>
                  <kbd>H</kbd>
                </button>
              )}
              {valgtObjekt?.type === LINJEOBJEKT && (
                <>
                  <button
                    role="menuitem"
                    onClick={() => {
                      vekslSlåSammen()
                      setKontekstmeny(null)
                    }}
                  >
                    <span>Slå sammen linjer</span>
                    <kbd>J</kbd>
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      snuValgt()
                      setKontekstmeny(null)
                    }}
                  >
                    <span>Snu retning</span>
                    <kbd>I</kbd>
                  </button>
                </>
              )}
              <button
                role="menuitem"
                onClick={() => {
                  zoomTilValgt()
                  setKontekstmeny(null)
                }}
              >
                <span>Zoom til valgt</span>
                <kbd>1</kbd>
              </button>
              <hr />
              <button
                role="menuitem"
                className="fare"
                onClick={() => {
                  slettValgt()
                  setKontekstmeny(null)
                }}
              >
                <span>{valgteObjekter.length > 1 ? 'Slett alle' : 'Slett'}</span>
                <kbd>⌫</kbd>
              </button>
              <hr />
            </>
          )}
          {utklipp.length > 0 && (
            <button
              role="menuitem"
              onClick={() => {
                limInn({ x: kontekstmeny.kartX, y: kontekstmeny.kartY })
                setKontekstmeny(null)
              }}
            >
              <span>Lim inn her</span>
              <kbd>{MOD}V</kbd>
            </button>
          )}
          <button
            role="menuitem"
            disabled={!bilde.kanAngre}
            onClick={() => {
              angre()
              setKontekstmeny(null)
            }}
          >
            <span>Angre</span>
            <kbd>{MOD}Z</kbd>
          </button>
          <button
            role="menuitem"
            disabled={!bilde.kanGjøreOm}
            onClick={() => {
              gjørOm()
              setKontekstmeny(null)
            }}
          >
            <span>Gjør om</span>
            <kbd>{MOD}⇧Z</kbd>
          </button>
          <hr />
          <button
            role="menuitem"
            onClick={() => {
              tilpassHeleKartet()
              setKontekstmeny(null)
            }}
          >
            <span>Tilpass hele kartet</span>
            <kbd>0</kbd>
          </button>
          {georef && (
            <>
              <button
                role="menuitem"
                onClick={() => {
                  vekslBakgrunn()
                  setKontekstmeny(null)
                }}
              >
                <span>{bakgrunn && !bakgrunnSkjult ? 'Skjul bakgrunnskart' : 'Vis bakgrunnskart'}</span>
                <kbd>L</kbd>
              </button>
              {bakgrunn && (
                <button
                  role="menuitem"
                  onClick={() => {
                    vekslKartSynlig()
                    setKontekstmeny(null)
                  }}
                >
                  <span>{kartSkjult ? 'Vis O-kartet' : 'Skjul O-kartet'}</span>
                  <kbd>W</kbd>
                </button>
              )}
            </>
          )}
        </div>
      )}
      {fot}
      {varsleOriginal && (
        <KartversjonVarselDialog
          onAvbryt={() => setVarsleOriginal(false)}
          onLag={() => {
            setVarsleOriginal(false)
            void lagVersjon()
          }}
        />
      )}
      {visTaster && (
        <Hurtigtaster grupper={HURTIGTASTER} onLukk={() => setVisTaster(false)}>
          <label className="kartred-hjelpvalg">
            <input
              type="checkbox"
              checked={visHjelp}
              onChange={(e) => byttVisHjelp(e.target.checked)}
            />
            Vis hjelpen for nye brukere: «Slik retter du kartet» og veiledningen i kartet
          </label>
        </Hurtigtaster>
      )}
    </div>
  )
})
