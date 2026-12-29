import {
ArrowDown,
ArrowLeft,
ArrowRight,
ArrowUp,
ChevronDown,
ChevronLeft,
ChevronRight,
ChevronsLeft,
ChevronsRight,
Hand,
LayoutGrid,
Plus,
Scissors,
SlidersHorizontal,
X
} from 'lucide-react'
import { Dragsider } from './Dragsider'
import { useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react'
import { createPortal } from 'react-dom'
import { lastNedFil } from '../lib/eksport'
import {
rensJustering,
type Fargejustering,
type Fargeoppsett,
type Kartfarge,
} from '../lib/fargejustering'
import { alleVarianter,harGafling,stafettFordeling,variantLøype,type Variant } from '../lib/gafling'
import { greinsteder,type Greinsted } from '../lib/gaflingsvalg'
import { georeferertBilde,lastNedFiler,type Nedlasting } from '../lib/georefbilde'
import { VANLIGE_MALESTOKKER,målestokkTekst,normForMålestokk,type Paatrykk } from '../lib/kartnorm'
import { harLøpertekst, iKartvinduet, objekterIVisningen, type Kartløper } from '../lib/layoutverktoy'
import { dragoversikt } from '../lib/drag'
import { delNavn,harKartvending,løypedeler } from '../lib/loypedeler'
import { useMellomrom } from '../lib/skjerm'
import { harKorridor,trykketErTreningskart } from '../lib/treningskart'
import { sammeDelte } from '../lib/trykk/delteUtgaver'
import {
MINSTE_DIAMETER_MM,
fraKartformen,
graderLangsLøypa,
medKartformen,
rensKartform,
sirkelradius,
størsteDiameter,
tilfeldigKartform,
type Kartform,
} from '../lib/trykk/dreining'
import { FORMER,omrissFraSvg } from '../lib/trykk/formmaske'
import {
FILTERGRUPPER,
FORHÅNDSVALG,
forhåndsvalgFor,
rensKartfilter,
type Filtergruppe,
type Kartfilter,
} from '../lib/trykk/kartfilter'
import type { Sidevalg } from '../lib/trykk/loypePdf'
import type { Lilla } from '../lib/trykk/loypeTegner'
import { LILLA, STREKFORSTØRRELSER, strekTekst } from '../lib/trykk/trykktekster'
import { rensLøypefarge } from '../lib/loypefarge'
import { Løypefargevalg } from './Loypefargevalg'
import {
NORDLINJEFARGER,
NORMAVSTAND_M,
NORMNAVN,
TETTHETER,
endrerNordlinjene,
nordlinjeavstand,
rensNordlinjevalg,
tetthetEtterNormen,
utenKlippVed,
type Nordlinjeklipp,
type Nordlinjevalg,
} from '../lib/trykk/nordlinjevalg'
import { samledeAdvarsler, type Arkadvarsel } from '../lib/trykk/samledeAdvarsler'
import {
MINSTE_STREKFORSTØRRELSE,
STREKGRUPPER,
lagreStrekvalg,
lesStrekvalg,
type Pergruppe,
type Strekgruppe,
type Strektynning,
} from '../lib/trykk/strektynning'
import { rensSymboljustering,type Kartsymbol,type Symboljustering } from '../lib/trykk/symboljustering'
import { MASKER,rensMaske,type Teknikkmaske } from '../lib/trykk/teknikkmaske'
import {
INGEN_UTGAVER,
aktivInnstilling,
delNøkkel,
delteUtgaver,
fraProfiler,
innstillingFor,
ledigInnstillingsnavn,
ledigUtgavenavn,
medDelte,
medEndretUtgave,
medNyInnstilling,
medNyeUtgaver,
medOppdatertInnstilling,
medUtgavenøkler,
nyUtgaveId,
paatrykkMed,
sammeInnstilling,
sammeTrykk,
trykkFra,
utenInnstilling,
utenUtgave,
utgaveFor,
utgavenavn,
sideAvUtgave,
medDragfordeling,
dragfordeling,
halvtOmHalvt,
utgavenøkkel,
type Utskriftsutgaver,
} from '../lib/trykk/utgaver'
import { workerMotor,type Forhåndsvisning,type Utskriftsmotor } from '../lib/trykk/utskriftMotor'
import {
profilark,
sammePåtrykk,
valgFraProfil,
type Profilpaatrykk
} from '../lib/trykk/utskriftsprofil'
import {
PAPIRNAVN,
arkIKartet,
arkMedVinduer,
arkfordeling,
arkmidt,
feltplass,
feltstørrelse,
hvittBarePåArket,
layoutFlyttFor,
layoutForUtskrift,
løypepunkter,
medKartform,
papirvalg,
passendeMålestokk,
pdfFilnavn,
perArk,
plassertUtskrift,
samleark,
samletFilnavn,
sammeArk,
skriverkant,
standardvalg,
utskriftsoppsett,
type Boks,
type Papirvalg,
type Samlevalg,
type Trykkvalg,
type Utskriftsoppsett,
type Utskriftsvalg,
} from '../lib/trykk/utskriftsvalg'
import type { Control,Course,Punkt } from '../lib/types'
import { lesVariantvalg,skrivVariantvalg,type Variantvalg } from '../lib/variantvalg'
import { Gaflingsgruppe, Gaflingsløpere } from './Gaflingsgruppe'
import type { Listeløper } from '../lib/loperliste'
import { BILDE_DPI,FORMATNAVN,huskFilformat,lesFilformat,tilProjeksjon,type Filformat } from '../lib/worldfil'
import { Portal } from './Ark'
import { Foldbolk } from './Foldbolk'
import { Arkdeling } from './Arkdeling'
import { Valgknapper } from './Valgknapper'
import { IkonFlyttIRamma,IkonFlyttRamma } from './ikoner'
import { Kartfarger } from './Kartfarger'
import { KarthuskDialog } from './KarthuskDialog'
import { Kartsymboler } from './Kartsymboler'
import { Blindevalg,Golfvalg } from './Maskevalg'
import './Utskriftsmodus.css'
import { børRettes, børVarsles, graderTekst, lesLøpsdato, medRetting, misvisningFor, MINSTE_RETTING_GRADER } from '../lib/misvisning'
import { EgenMålestokk,Løyperad,KLIPP_MM_PÅ_ARKET,OMGIVELSER,SYNLIG_RUNDT,VENT_MS,arkoppsettene,lagreDramodus,lagreSamlevalg,lesDramodus,lesSamlevalg,lukkBilder,mm,nøkkel,parseNøkkel,plassmelding,rect,type Arbeidsvisning,type Dramodus,type UtskriftsmodusProps } from './UtskriftsmodusHjelpere'
export type { Arbeidsvisning,UtskriftsmodusProps } from './UtskriftsmodusHjelpere'

/**
 * Utskriftsmodusen: kartet slik det skrives ut, og valgene for utskriften i
 * et panel på høyre side — der postlista ellers står.
 *
 * Den samme modusen åpnes fra kontrollrunden og fra løypeleggeren, med de
 * samme valgene. Forhåndsvisningen er tegnet fra den samme tegnelista som
 * PDF-en, så det som står på skjermen er det som kommer på arket. Kartet rundt
 * arket vises dempet, og arket flyttes ved å dra kartet under det.
 *
 * Flere løyper kan krysses av og lages i én PDF, en side per løype, hver med
 * sin målestokk og sitt ark — eller flere på samme ark, hver i sitt felt.
 */
/** Hvordan dragene i en intervalløype kommer på papiret. */
type Dragoppsett = 'hel' | 'drag' | 'sider'

/** Om to bokser er like store (de kan stå hvert sitt sted). */
/** Den samme tomme lista hver gang, så det som er regnet av den, står. */
const INGEN_NØKLER: string[] = []

/** Hva et kart av en variant er: løypa (eller delene ved et kartbytte), ett av dragene, eller en utgave. */
type Variantkartslag = 'standard' | 'drag' | 'utgave'

/** En gaflet løype i løypelista, med kartene hver variant kan skrives ut med. */
interface Gaflingsgruppedata {
  løype: Course
  varianter: readonly Variant[]
  steder: Greinsted[]
  /** Kartet med alle gaflingene, og utgavene av det. */
  oversikt: string[]
  /** Per variantkode; `id` er den samme for det samme kartet av hver variant. */
  kart: Map<string, { n: string; id: string; slag: Variantkartslag }[]>
}

const likeStore = (a: Boks, b: Boks) =>
  Math.abs(a.maxX - a.minX - (b.maxX - b.minX)) < 1e-6 && Math.abs(a.maxY - a.minY - (b.maxY - b.minY)) < 1e-6

export function Utskriftsmodus({
  tittel,
  event,
  løypeId,
  variant = null,
  del = null,
  paatrykk,
  kartinfo,
  løpsdato,
  hentKart,
  raster,
  georef = null,
  kropp,
  lagMotor,
  arrangementId = null,
  husket,
  onHusk,
  onLagreUtsnitt,
  fargejustering: lagretFargejustering,
  fargeoppsett: lagretFargeoppsett,
  onFargejustering,
  klubbfarger,
  innebygd = false,
  panelMål = null,
  knappMål = null,
  toppMål = null,
  panelUnder = false,
  arbeidslinjeMål = null,
  arbeidsMål = null,
  arbeidsvisning = 'layout',
  onArbeidsvisning,
  utgaver: lagredeUtgaver,
  onUtgaver,
  løperlister,
  onLøperliste,
  profiler: lagredeProfiler,
  påtrykk,
  onPåtrykk,
  onKartpåtrykk,
  kartpåtrykk,
  treningskart = false,
  onTreningskart,
  skjulTreningskart = false,
  onKorridor,
  onPensel,
  onInnfelt,
  plassering,
  onVelgLøype,
  onKartform,
  sammen = false,
  onVis,
  onLukk,
}: UtskriftsmodusProps) {
  // --- Motoren ---------------------------------------------------------------
  // Lages i en effekt, så den avsluttes og lages på nytt i takt med React —
  // også når React monterer to ganger for å finne feil.
  const [motor, setMotor] = useState<Utskriftsmotor | null>(null)
  // Arbeidsområdet kan endres i Kart mens Utskrift står i live i bakgrunnen;
  // da leses kartet på nytt med det nye.
  const kroppNøkkel = kropp ? `${kropp.minX}|${kropp.minY}|${kropp.maxX}|${kropp.maxY}` : ''
  useEffect(() => {
    const m = (lagMotor ?? (() => workerMotor(hentKart, raster, kropp, { nyttForsøk: true })))()
    setMotor(m)
    return () => m.avslutt()
    // Motoren lages én gang per åpning og arbeidsområde; kartet byttes ikke mens den er åpen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kroppNøkkel])

  // --- Kartets farger ------------------------------------------------------------
  const [kartfarger, setKartfarger] = useState<Kartfarge[] | null>(null)
  useEffect(() => {
    if (!motor?.kartfarger) return
    let aktuell = true
    motor.kartfarger().then(
      (f) => aktuell && setKartfarger(f),
      () => aktuell && setKartfarger([]),
    )
    return () => {
      aktuell = false
    }
  }, [motor])
  // --- Symbolene i kartet ---------------------------------------------------------
  const [kartsymboler, setKartsymboler] = useState<Kartsymbol[] | null>(null)
  useEffect(() => {
    if (!motor?.kartsymboler) return
    let aktuell = true
    motor.kartsymboler().then(
      (s) => aktuell && setKartsymboler(s),
      () => aktuell && setKartsymboler([]),
    )
    return () => {
      aktuell = false
    }
  }, [motor])
  // Avstanden mellom kartets nordlinjer, til panelet «Nordlinjer»: meter og normen.
  const [nordavstand, setNordavstand] = useState<number | null>(null)
  useEffect(() => {
    if (!motor?.nordlinjeavstand) return
    let aktuell = true
    motor.nordlinjeavstand().then(
      (a) => aktuell && setNordavstand(a),
      () => aktuell && setNordavstand(null),
    )
    return () => {
      aktuell = false
    }
  }, [motor])
  const [fargejustering, setFargejustering] = useState(lagretFargejustering)
  const [fargeoppsett, setFargeoppsett] = useState<Fargeoppsett[]>(lagretFargeoppsett ?? [])
  // Fargene som kommer fra laget mens utskriften står åpen, tas inn — men ikke
  // midt i en endring her som ikke er lagret ennå.
  useEffect(() => {
    if (!lagreFargerRef.current) setFargejustering(lagretFargejustering)
  }, [lagretFargejustering])
  useEffect(() => {
    if (!lagreFargerRef.current) setFargeoppsett(lagretFargeoppsett ?? [])
  }, [lagretFargeoppsett])
  // Glideren lagres når den har stått litt, ikke for hvert trinn.
  type Fargelagring = { j: Fargejustering | undefined; o: Fargeoppsett[] }
  const lagreFargerRef = useRef<({ t: ReturnType<typeof setTimeout> } & Fargelagring) | null>(null)
  const lagreFarger = ({ j, o }: Fargelagring) => {
    if (!onFargejustering) return
    if (!kartfarger) return onFargejustering(j, o)
    // Oppsettene renses likt med fargene som gjelder, så de fortsatt er like.
    onFargejustering(
      rensJustering(j, kartfarger),
      o.map((x) => ({ ...x, justering: rensJustering(x.justering, kartfarger) ?? x.justering })),
    )
  }
  const lagreFargerFn = useRef(lagreFarger)
  lagreFargerFn.current = lagreFarger
  useEffect(
    () => () => {
      const v = lagreFargerRef.current
      if (v) {
        clearTimeout(v.t)
        lagreFargerFn.current(v)
      }
    },
    [],
  )
  const endreFarger = (j: Fargejustering | undefined, o: Fargeoppsett[]) => {
    setFargejustering(j)
    setFargeoppsett(o)
    setFerdig(null)
    if (lagreFargerRef.current) clearTimeout(lagreFargerRef.current.t)
    lagreFargerRef.current = {
      j,
      o,
      t: setTimeout(() => {
        lagreFargerRef.current = null
        lagreFargerFn.current({ j, o })
      }, 500),
    }
  }

  // --- Valgene -----------------------------------------------------------------
  /** Løypene, variantene og delene — uten utgavene. */
  const basisnøkler = useMemo(
    () => [
      '',
      ...event.courses.flatMap((l) => {
        if (harGafling(l)) {
          const varianter = alleVarianter(event, l)
          if (varianter.length > 0) {
            // Først oversikten med alle gaflingene på ett kart, så variantene.
            return [
              nøkkel(l.id),
              ...varianter.flatMap((v) => {
                const vl = variantLøype(event, l, v.kode)
                const deler = løypedeler(event, vl)
                const delnøkler = deler.length > 1 ? deler.map((d) => nøkkel(l.id, d.del, v.kode)) : []
                // Som i en intervalløype uten gafling: varianten hel, og dragene for seg.
                if (deler[0]?.drag) return [nøkkel(l.id, null, v.kode), ...delnøkler]
                return delnøkler.length > 0 ? delnøkler : [nøkkel(l.id, null, v.kode)]
              }),
            ]
          }
        }
        const deler = løypedeler(event, l)
        // En intervalløype står hel på kartet, og dragene kan i tillegg skrives ut hver for seg.
        if (deler[0]?.drag && deler.length > 1) {
          return [nøkkel(l.id), ...deler.map((d) => nøkkel(l.id, d.del))]
        }
        return deler.length > 1 ? deler.map((d) => nøkkel(l.id, d.del)) : [nøkkel(l.id)]
      }),
    ],
    [event],
  )
  // Utgavene og innstillingene holdes her, så det som endres, og valgene det
  // gir, kommer i samme tegning. De gamle utskriftsoppsettene gjøres om
  // første gang, og lagres da med en gang.
  const [utg, setUtg] = useState<Utskriftsutgaver>(() =>
    !onUtgaver
      ? INGEN_UTGAVER
      : (lagredeUtgaver ??
        (lagredeProfiler && lagredeProfiler.liste.length > 0
          ? fraProfiler(event, lagredeProfiler, basisnøkler, parseNøkkel, paatrykk)
          : INGEN_UTGAVER)),
  )
  // Flere endringer i samme grep bygger på hverandre, ikke på det som stod da det ble tegnet.
  const utgRef = useRef(utg)
  /** Det som er sendt herfra, så det ikke tas inn igjen som om det kom fra laget. */
  const sendteUtg = useRef(new WeakSet<Utskriftsutgaver>())
  const endreUtg = (neste: Utskriftsutgaver) => {
    if (neste === utgRef.current) return
    utgRef.current = neste
    sendteUtg.current.add(neste)
    setUtg(neste)
    onUtgaver?.(neste)
  }
  // Utgavene og innstillingene deles med laget: det en annen har endret, tas
  // inn mens utskriften står åpen. Trykket som står her, blir stående.
  useEffect(() => {
    if (!onUtgaver || !lagredeUtgaver || lagredeUtgaver === utgRef.current) return
    if (sendteUtg.current.has(lagredeUtgaver)) return
    const delt = delteUtgaver(lagredeUtgaver)
    if (sammeDelte(delt, delteUtgaver(utgRef.current))) return
    const neste = medDelte(utgRef.current, delt)
    utgRef.current = neste
    setUtg(neste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lagredeUtgaver])
  useEffect(() => {
    if (onUtgaver && !lagredeUtgaver && utg !== INGEN_UTGAVER) onUtgaver(utg)
    // Bare ved åpning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /**
   * Oversikten over alle gaflingene i en løype: løypa uten variant. Den er
   * til løypeleggeren og kontrolløren, ikke til løperne, så den krysses
   * aldri av uten at brukeren ber om det.
   */
  const erOversikt = (n: string) => {
    const r = parseNøkkel(n)
    return r.løypeId !== null && r.variant === null && harGafling(event.courses.find((l) => l.id === r.løypeId))
  }
  /** Hele løypa eller varianten et drag hører til. */
  const helNøkkel = (n: string) => {
    const r = parseNøkkel(n)
    return nøkkel(r.løypeId ?? '', null, r.variant)
  }
  /** Siden når nøkkelen er en av sidene dragene er fordelt på, ellers `null`. */
  const dragsideFor = (n: string) => sideAvUtgave(delNøkkel(n).utgave ?? '')
  /**
   * Dragene i hver intervalløype (eller variant av den), etter nøkkelen til
   * hele løypa. En gaflet intervalløype har fort tusenvis av nøkler, og det
   * spørres om dem for hver rad: her er det oppslag, aldri et søk i lista.
   */
  const { basissett, dragPerLøype } = useMemo(() => {
    const basissett = new Set(basisnøkler)
    const dragPerLøype = new Map<string, string[]>()
    for (const n of basisnøkler) {
      if (parseNøkkel(n).del === null) continue
      const hel = helNøkkel(n)
      if (!basissett.has(hel)) continue
      const drag = dragPerLøype.get(hel)
      if (drag) drag.push(n)
      else dragPerLøype.set(hel, [n])
    }
    return { basissett, dragPerLøype }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basisnøkler])
  /** Et drag i en intervalløype, skrevet ut for seg. Til vanlig står hele løypa på ett kart. */
  const erDrag = (n: string) => parseNøkkel(n).del !== null && basissett.has(helNøkkel(n))
  /** Det «Alle løyper» krysser av. */
  const alleLøypene = useMemo(
    () => basisnøkler.filter((n) => (n !== '' || event.courses.length === 0) && !erOversikt(n) && !erDrag(n)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [basisnøkler, event.courses],
  )
  /** Alt som kan krysses av: hver løype fulgt av utgavene sine. */
  const nøkler = useMemo(
    // Sidene dragene er fordelt på, gir bare mening så lenge løypa har drag.
    () =>
      medUtgavenøkler(basisnøkler, utg).filter((n) => {
        const { basis } = delNøkkel(n)
        return dragsideFor(n) === null || dragPerLøype.has(basis)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [basisnøkler, dragPerLøype, utg],
  )
  /**
   * De gaflede løypene, hver som én gruppe i lista: variantene, stedene
   * løperne skilles, og kartene hver variant kan skrives ut med — hele løypa
   * eller delene, dragene for seg, og utgavene.
   */
  const grupper = useMemo(() => {
    const ut = new Map<string, Gaflingsgruppedata>()
    for (const løype of event.courses) {
      if (!harGafling(løype)) continue
      const varianter = alleVarianter(event, løype)
      if (varianter.length === 0) continue
      ut.set(løype.id, {
        løype,
        varianter,
        steder: greinsteder(løype),
        oversikt: [],
        kart: new Map(varianter.map((v) => [v.kode, []])),
      })
    }
    if (ut.size === 0) return ut
    for (const n of nøkler) {
      const r = parseNøkkel(n)
      const g = r.løypeId === null ? undefined : ut.get(r.løypeId)
      if (!g) continue
      if (r.variant === null) g.oversikt.push(n)
      else {
        g.kart.get(r.variant)?.push({
          n,
          id: `${r.del ?? ''}|${r.utgave ?? ''}`,
          slag: r.utgave ? 'utgave' : erDrag(n) ? 'drag' : 'standard',
        })
      }
    }
    return ut
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, nøkler, basissett])
  /** Variantene som sist var krysset av i hver løype, også når en annen løype er valgt. */
  const sisteVarianter = useRef<Variantvalg | null>(null)
  sisteVarianter.current ??= lesVariantvalg(arrangementId)
  /** Det som er husket for løypa og fortsatt finnes. Er greinene endret, betyr kodene noe annet. */
  const husketFor = (løypeId: string): string[] => {
    const h = sisteVarianter.current?.[løypeId]
    const g = grupper.get(løypeId)
    if (!h || !g || h.av !== g.varianter.length) return INGEN_NØKLER
    const finnes = new Set([...g.oversikt, ...[...g.kart.values()].flatMap((k) => k.map((x) => x.n))])
    return h.nøkler.filter((n) => finnes.has(n))
  }
  /** Løypa (variant, del) som er valgt utenfor, og hvilke som da krysses av. */
  const startFor = (id: string | null, vr: string | null, d: number | null) => {
    const startLøype = event.courses.find((l) => l.id === id) ?? null
    const startVarianter = startLøype && harGafling(startLøype) ? alleVarianter(event, startLøype) : []
    // Uten variant er det oversikten over alle gaflingene som vises.
    const startVariant =
      startVarianter.length > 0 && vr
        ? (startVarianter.find((v) => v.kode === vr)?.kode ?? startVarianter[0]!.kode)
        : null
    const startEffektiv =
      startLøype && startVariant ? variantLøype(event, startLøype, startVariant) : startLøype
    const oversikt = startVarianter.length > 0 && !startVariant
    const startDeler = startEffektiv && !oversikt ? løypedeler(event, startEffektiv) : []
    // En intervalløype vises hel til ett av dragene er valgt.
    const hel = startDeler[0]?.drag && (d === null || d < 0 || d >= startDeler.length)
    const iDrag = Boolean(startDeler[0]?.drag) && !hel
    const start = !startLøype
      ? ''
      : startDeler.length > 1 && !hel
        ? nøkkel(
            startLøype.id,
            d !== null && d >= 0 && d < startDeler.length ? d : 0,
            startVariant,
          )
        : nøkkel(startLøype.id, null, startVariant)
    // Variantene brukeren sist valgte, ellers alle.
    const husketHer = startLøype && startVarianter.length > 0 ? husketFor(startLøype.id) : INGEN_NØKLER
    const husketVarianter = new Set(husketHer.flatMap((n) => parseNøkkel(n).variant ?? []))
    const startValgte =
      startLøype && startVarianter.length > 0
        ? husketHer.length > 0 && (!iDrag || husketHer.some(erDrag))
          ? new Set(husketHer)
          : new Set(
              basisnøkler.filter((n) => {
                const r = parseNøkkel(n)
                if (r.løypeId !== startLøype.id || r.variant === null || erDrag(n) !== iDrag) return false
                return husketVarianter.size === 0 || husketVarianter.has(r.variant)
              }),
            )
        : startLøype && startDeler.length > 1 && !hel
          ? new Set(startDeler.map((dl) => nøkkel(startLøype.id, dl.del)))
          : new Set([start])
    return { start, startValgte }
  }
  const [init] = useState(() => {
    const { start, startValgte } = startFor(løypeId, variant, del)
    const startRef = parseNøkkel(start)
    // Trykket arrangementet husker, går foran det som huskes på tvers av
    // arrangementer (strektykkelsen).
    const trykk = utg.trykk
    const startLilla =
      trykk?.lilla ??
      husket?.[start]?.lilla ??
      standardvalg(event, startRef.løypeId, paatrykk, startRef.del).lilla
    return { start, startValgte, startLilla, trykk }
  })
  const [aktiv, setAktiv] = useState(init.start)
  const [valgte, setValgte] = useState<Set<string>>(init.startValgte)
  // Variantene som er valgt, huskes: Utskrift lukkes når man går til Løyper.
  useEffect(() => {
    const valg = { ...sisteVarianter.current }
    let endret = false
    for (const [id, g] of grupper) {
      const variantkart = [...g.kart.values()].flat()
      const mine = variantkart.filter((k) => valgte.has(k.n))
      const oversikt = g.oversikt.filter((n) => valgte.has(n))
      if (mine.length + oversikt.length === 0) continue
      // Alle variantene hele er utgangspunktet, og trenger ikke huskes.
      const standard =
        oversikt.length === 0 && variantkart.every((k) => valgte.has(k.n) === (k.slag === 'standard'))
      if (standard && !valg[id]) continue
      if (standard) delete valg[id]
      else {
        const nøklene = [...oversikt, ...mine.map((k) => k.n)]
        const før = valg[id]
        if (før?.av === g.varianter.length && før.nøkler.join() === nøklene.join()) continue
        valg[id] = { av: g.varianter.length, nøkler: nøklene }
      }
      endret = true
    }
    if (!endret) return
    sisteVarianter.current = valg
    skrivVariantvalg(arrangementId, valg)
  }, [valgte, grupper, arrangementId])
  const [egne, setEgne] = useState<Record<string, Utskriftsvalg>>(() => husket ?? {})
  // Innebygd følger utskriften løypa som velges i Layout.
  const [fulgt, setFulgt] = useState(() => init.start)
  useEffect(() => {
    if (!innebygd) return
    const { start, startValgte } = startFor(løypeId, variant, del)
    // En utgave av løypa som er valgt, blir stående.
    if (start === delNøkkel(fulgt).basis) return
    setFulgt(start)
    setAktiv(start)
    // Er løypa alt krysset av (som når den står på et felles ark med andre),
    // beholdes avkryssingen, så arket ikke mister de andre løypene.
    // Det samme gjelder variantene som er valgt i en gaflet løype, når en
    // annen variant av den vises — er bare én krysset av, følger krysset med.
    setValgte((før) => {
      if ([...startValgte].every((n) => før.has(n))) return før
      const r = parseNøkkel(start)
      if (r.løypeId === null || !grupper.has(r.løypeId)) return startValgte
      const her = [...før].filter((n) => {
        const x = parseNøkkel(n)
        return x.løypeId === r.løypeId && x.variant !== null
      })
      if (her.length === 0 || (erDrag(start) && !her.some(erDrag))) return startValgte
      return før.size === 1 && før.has(aktiv) && r.variant !== null ? new Set([start]) : før
    })
    setFerdig(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [innebygd, løypeId, variant, del])
  // Det løypeleggeren endrer i det huskede (som når arket settes i Layout),
  // tas inn her — men ikke det som nettopp er sendt herfra.
  const sendtRef = useRef(husket)
  useEffect(() => {
    if (!innebygd || husket === sendtRef.current) return
    sendtRef.current = husket
    setEgne(husket ?? {})
  }, [innebygd, husket])
  const [lilla, setLilla] = useState<Lilla>(init.startLilla)
  // Fargen på løypetrykket, når den ikke er kartets (lib/loypefarge.ts).
  const [løypefarge, setLøypefarge] = useState<string | undefined>(() => rensLøypefarge(init.trykk?.løypefarge))
  // Huskes fra sist, så man slipper å velge på nytt for hver løype.
  const [strek, setStrek] = useState<number | null>(() => (init.trykk ? init.trykk.strek : lesStrekvalg().strek))
  const [strekgrupper, setStrekgrupper] = useState<Strekgruppe[]>(() => init.trykk?.grupper ?? lesStrekvalg().grupper)
  const [strekPerGruppe, setStrekPerGruppe] = useState<Pergruppe | undefined>(() =>
    init.trykk ? init.trykk.perGruppe : lesStrekvalg().perGruppe,
  )
  // Kartfilteret for alle løypene. Det huskes på arrangementet, ikke på tvers
  // av dem, så et kurvekart ikke henger igjen til neste vanlige utskrift.
  const [kartfilter, setKartfilter] = useState<Kartfilter | undefined>(() => rensKartfilter(init.trykk?.filter))
  // Maskeringen (golf, smultring, blinde strekk, form) huskes på samme måte.
  const [maske, setMaske] = useState<Teknikkmaske | undefined>(() => rensMaske(init.trykk?.maske))
  // Formmasken: fila med en egen form, og feilen hvis den ikke kunne leses.
  const svgFormRef = useRef<HTMLInputElement>(null)
  const [svgFeil, setSvgFeil] = useState<string | null>(null)
  const [kartform, setKartform] = useState<Kartform | undefined>(() => rensKartform(init.trykk?.form))
  // Strekbredder, tagger og overtrykk på enkelte symboler, huskes som filteret.
  const [symboljustering, setSymboljustering] = useState<Symboljustering | undefined>(() =>
    rensSymboljustering(init.trykk?.symboler),
  )
  // Nordlinjenes farge, tetthet og klipp, huskes som filteret.
  const [nordlinjevalg, setNordlinjevalg] = useState<Nordlinjevalg | undefined>(() =>
    rensNordlinjevalg(init.trykk?.nordlinjer),
  )
  // «Eget utvalg» er valgt, også mens avkrysningene ennå svarer til et ferdig kart.
  const [egetFilter, setEgetFilter] = useState(false)
  const [enFil, setEnFil] = useState(true)
  // PDF, eller bilder av arkene. Huskes på enheten, som strekvalgene.
  const [filformat, setFilformat] = useState<Filformat>(lesFilformat)
  const velgFilformat = (f: Filformat) => {
    setFilformat(f)
    huskFilformat(f)
  }
  const [bildeDpi, setBildeDpi] = useState<number>(300)
  const [bildeZip, setBildeZip] = useState(false)
  // Flere løyper på samme ark: hver løype (eller del) får et felt av arket.
  const [samle, setSamle] = useState<Samlevalg | null>(lesSamlevalg)
  const [dramodus, setDramodus] = useState<Dramodus>(lesDramodus)
  // Hånda er valgt når forhåndsvisningen åpnes: da flyttes ingenting ved et uhell.
  const [hånd, setHånd] = useState(true)
  /** «Klipp i nordlinjene» er valgt i forhåndsvisningen. */
  const [klipper, setKlipper] = useState(false)
  const velgHånd = (på: boolean) => {
    setHånd(på)
    if (på) setKlipper(false)
    // Hånda ser på arket: da vises hele, når løypene deler ark.
    if (på) setHelArk(true)
  }
  /**
   * Når løypene deler ark, vises hele arket slik det blir i PDF-en — ellers
   * bare feltet til løypa som er åpen, så kartet kan dras i det.
   */
  const [helArk, setHelArk] = useState(true)
  // Mellomrom holdt inne gir hånda så lenge, som i Photoshop — men bare med
  // pekeren over forhåndsvisningen, så tastaturet ellers er i fred.
  const overFlataRef = useRef(false)
  const mellomrom = useMellomrom(overFlataRef)
  /** Hånda gjelder: valgt, eller mens mellomrom holdes inne. */
  const panorerer = hånd || mellomrom
  const velgDramodus = (m: Dramodus) => {
    setDramodus(m)
    lagreDramodus(m)
    velgHånd(false)
    setKlipper(false)
  }
  // Håndas drag: hvor visningen stod og hvor pekeren begynte.
  const panRef = useRef<{ x0: number; y0: number; sx: number; sy: number } | null>(null)
  const arkoppsett = useMemo(arkoppsettene, [])
  /** Kartoppsettet med kartvinduer, når løypene skal på et felles ark med det. */
  const vindusoppsett = samle?.oppsett ? (arkoppsett.find((o) => o.navn === samle.oppsett) ?? null) : null
  const fellesArk = useMemo(
    () => (!samle ? null : samle.oppsett ? (vindusoppsett ? arkMedVinduer(samle.ark, vindusoppsett) : null) : samleark(samle)),
    [samle, vindusoppsett],
  )
  const felt = fellesArk ? feltstørrelse(fellesArk) : null
  /**
   * Arrangementet slik løypene skrives ut. På et ark med kartvinduer står
   * oppsettets layout én gang på arket, og løypenes egen er ikke med.
   */
  const utskriftEvent = useMemo(() => (vindusoppsett ? { ...event, objekter: [] } : event), [event, vindusoppsett])
  /** Løypene og delene som skal med, i rekkefølgen de fyller feltene. */
  const iRekkefølge = useMemo(() => nøkler.filter((n) => valgte.has(n)), [nøkler, valgte])
  /** Det som er endret her for løypene, og arkene til utgavene. */
  const alleEgne = useMemo(() => {
    const ut: Record<string, Utskriftsvalg> = { ...egne }
    for (const [basis, liste] of Object.entries(utg.utgaver)) {
      for (const u of liste) ut[utgavenøkkel(basis, u.id)] = u.valg
    }
    return ut
  }, [egne, utg.utgaver])
  /** Løypa står på et ark for seg, når de andre deler ark. */
  const egetArkFor = (n: string) => Boolean(fellesArk && alleEgne[n]?.egetArk)
  /** Hvilke av løypene som skal med, som står på hvilket ark. Tom uten felles ark. */
  const fordeling = useMemo(
    () => (fellesArk ? arkfordeling(iRekkefølge.map((n) => Boolean(alleEgne[n]?.egetArk)), perArk(fellesArk)) : []),
    [fellesArk, iRekkefølge, alleEgne],
  )
  /** Løypene som deler ark, i rekkefølgen de fyller feltene. */
  const iFeltene = useMemo(
    () => (fellesArk ? iRekkefølge.filter((n) => !alleEgne[n]?.egetArk) : INGEN_NØKLER),
    [fellesArk, iRekkefølge, alleEgne],
  )
  const plassIFeltene = useMemo(() => new Map(iFeltene.map((n, i) => [n, i])), [iFeltene])
  /** Arrangementet løypa skrives ut med: en løype med eget ark har sin egen layout, ikke kartvinduenes. */
  const eventFor = (n: string) => (egetArkFor(n) ? event : utskriftEvent)
  const regnValg = (n: string, plass: number): Utskriftsvalg => {
    const egen = alleEgne[n]
    const { løypeId: id, variant: vr, del: d, utgave } = parseNøkkel(n)
    // Arket i løypefila er hovedutgavens; en utgave har alltid sitt eget.
    const gyldig =
      egen && papirvalg(event, id, d).includes(egen.papir) && !(utgave && egen.papir === 'fil') ? egen : undefined
    const f = fellesArk && !egen?.egetArk ? feltstørrelse(fellesArk, Math.max(0, plass)) : null
    return {
      ...(gyldig ?? standardvalg(event, id, paatrykk, d)),
      ...(vr !== null ? { variant: vr } : {}),
      // En utgave kan ha bare noen av dragene; ellers er delen den nøkkelen sier.
      ...(d !== null ? { del: d } : utgave && Array.isArray(egen?.del) ? { del: egen.del } : { del: undefined }),
      lilla: gyldig?.trykk?.lilla ?? innstillingFor(utg, n)?.lilla ?? lilla,
      felt: f ?? undefined,
    }
  }
  /**
   * Valgene som er regnet ut. De regnes først når noen spør om løypa, og på
   * nytt bare når noe som gjelder den, er endret: en løype med mange varianter
   * har hundrevis av nøkler, og et grep gjelder som regel én av dem.
   */
  const valgminne = useMemo(
    () => new Map<string, { egen?: Utskriftsvalg; innstilling: ReturnType<typeof innstillingFor>; plass: number; valg: Utskriftsvalg }>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, paatrykk, lilla, fellesArk],
  )
  /** Valgene for en løype, variant eller del: det som er endret her, ellers det fila sier. */
  const valgFor = (n: string): Utskriftsvalg => {
    const egen = alleEgne[n]
    const innstilling = innstillingFor(utg, n)
    const plass = plassIFeltene.get(n) ?? 0
    const husket = valgminne.get(n)
    if (husket && husket.egen === egen && husket.innstilling === innstilling && husket.plass === plass) {
      return husket.valg
    }
    const valg = regnValg(n, plass)
    valgminne.set(n, { egen, innstilling, plass, valg })
    return valg
  }
  /** Påtrykket for løypa eller utgaven: en utgave som bruker lagrede innstillinger, tegnes med påtrykket derfra. */
  const paatrykkFor = (n: string): Paatrykk => paatrykkMed(paatrykk, innstillingFor(utg, n)?.paatrykk)

  /** Arkene som er regnet ut, etter valgene de er regnet av (`valgminne` gir et nytt objekt når noe er endret). */
  const oppsettminne = useMemo(
    () => new WeakMap<Utskriftsvalg, Utskriftsoppsett | null>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, utskriftEvent, paatrykk],
  )
  const oppsettFor = (n: string): Utskriftsoppsett | null => {
    const v = valgFor(n)
    let o = oppsettminne.get(v)
    if (o === undefined) {
      try {
        o = utskriftsoppsett(eventFor(n), v, paatrykkFor(n))
      } catch {
        o = null
      }
      oppsettminne.set(v, o)
    }
    return o
  }

  /**
   * Valgene med feltet løypa faktisk får nå: det i rekkefølgen når den deler
   * ark, ellers ingen. Feltet regnes her og er ikke noe brukeren velger, men
   * løypeleggeren tegner arket etter det som huskes — et felt fra før løypa
   * fikk eget ark (eller arkene ble delt annerledes) ville gitt feil ark der.
   * Gir det samme objektet tilbake når feltet stemmer.
   */
  const medRiktigFelt = (n: string, v: Utskriftsvalg): Utskriftsvalg => {
    const i = fellesArk && !v.egetArk ? (plassIFeltene.get(n) ?? -1) : -1
    const f = fellesArk && i >= 0 ? feltstørrelse(fellesArk, i) : undefined
    if (f?.bredde === v.felt?.bredde && f?.høyde === v.felt?.høyde) return v
    const { felt: _, ...uten } = v
    return f ? { ...uten, felt: f } : uten
  }
  /** Rydder feltene i det som huskes, når arkene deles på en ny måte. */
  const feltnøkkel = JSON.stringify([fellesArk, iFeltene])
  useEffect(() => {
    const alle: Record<string, Utskriftsvalg> = { ...egne }
    for (const [basis, liste] of Object.entries(utgRef.current.utgaver)) {
      for (const u of liste) alle[utgavenøkkel(basis, u.id)] = u.valg
    }
    if (Object.entries(alle).some(([n, v]) => medRiktigFelt(n, v) !== v)) endreEgne(alle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltnøkkel])

  /**
   * Tar inn nye valg. Det som gjelder en utgave, lagres i utgaven; resten
   * huskes som før.
   */
  const endreEgne = (neste: Record<string, Utskriftsvalg>) => {
    const vanlige: Record<string, Utskriftsvalg> = {}
    let u = utgRef.current
    for (const [n, rå] of Object.entries(neste)) {
      const v = medRiktigFelt(n, rå)
      if (!delNøkkel(n).utgave) vanlige[n] = v
      else if (v !== utgaveFor(u, n)?.valg) u = medEndretUtgave(u, n, { valg: v })
    }
    endreUtg(u)
    const k = Object.keys(vanlige)
    if (k.length === Object.keys(egne).length && k.every((n) => vanlige[n] === egne[n])) return
    setEgne(vanlige)
    sendtRef.current = vanlige
    onHusk?.(vanlige)
  }
  const endre = (n: string, del: Partial<Utskriftsvalg>) => {
    endreEgne({ ...egne, [n]: { ...valgFor(n), ...del } })
    setFerdig(null)
    setFeil(null)
  }
  /**
   * Ny målestokk for løypa. Står arket i løypefila, skrives målestokken dit
   * også, så det stiplede arket i kartet og neste versjon følger med.
   */
  const endreMålestokk = (n: string, målestokk: number) => {
    const v = valgFor(n)
    if (innebygd && onLagreUtsnitt && !v.felt && v.papir === 'fil') {
      lagreUtsnittMed([{ n, v: { ...v, målestokk } }])
      return
    }
    endre(n, { målestokk })
  }
  const endreSamle = (neste: Samlevalg | null) => {
    setSamle(neste)
    lagreSamlevalg(neste)
    setFerdig(null)
    setFeil(null)
  }
  /** Retningen på rutene som gir plass til flest av løypene som er krysset av. */
  const retningFor = (v: Samlevalg): Samlevalg['felt'] => {
    const plassTil = (retning: Samlevalg['felt']) => {
      const rute = feltstørrelse(samleark({ ...v, felt: retning }))
      return iRekkefølge.filter((n) => {
        if (alleEgne[n]?.egetArk) return false
        try {
          return utskriftsoppsett(event, { ...valgFor(n), felt: rute }, paatrykkFor(n)).løypaPasser
        } catch {
          return false
        }
      }).length
    }
    const andre = v.felt === 'stående' ? 'liggende' : 'stående'
    return plassTil(andre) > plassTil(v.felt) ? andre : v.felt
  }
  /** Løypene med drag: om de avkryssede står hele på ett kart, eller med hvert drag for seg. */
  const dragløyper = useMemo(() => basisnøkler.filter((n) => dragPerLøype.has(n)), [basisnøkler, dragPerLøype])
  const dragHverForSeg = [...valgte].some(erDrag)
  const dragPåSider = iRekkefølge.some((n) => dragsideFor(n) !== null)
  const dragoppsett: Dragoppsett = dragPåSider ? 'sider' : dragHverForSeg ? 'drag' : 'hel'
  /** Dragene i en intervalløype (eller en variant av den), hvert for seg. */
  const dragene = (n: string): readonly string[] => dragPerLøype.get(n) ?? INGEN_NØKLER
  const sidene = (u: Utskriftsutgaver, n: string) =>
    (u.utgaver[n] ?? []).flatMap((x) => (sideAvUtgave(x.id) === null ? [] : [utgavenøkkel(n, x.id)]))
  const erMed = (n: string) => [n, ...dragene(n), ...sidene(utg, n)].some((x) => valgte.has(x))
  const velgDragoppsett = (slag: Dragoppsett) => {
    // De som er krysset av, hele eller som drag — ellers alle intervalløypene.
    const med = dragløyper.some(erMed) ? dragløyper.filter(erMed) : dragløyper
    let u = utgRef.current
    if (slag === 'sider') {
      for (const n of med) {
        // Fordelingen fra sist står, ellers begynner vi med halvparten på hver side.
        if (sidene(u, n).length === 0) u = medDragfordeling(u, n, halvtOmHalvt(dragene(n).length), () => utgavevalg(n))
      }
      endreUtg(u)
    }
    const nøklene = (n: string) => (slag === 'sider' ? sidene(u, n) : slag === 'drag' ? dragene(n) : [n])
    const neste = new Set(valgte)
    for (const n of med) {
      for (const x of [n, ...dragene(n), ...sidene(u, n)]) neste.delete(x)
      for (const x of nøklene(n)) neste.add(x)
    }
    const aktivHel = helNøkkel(delNøkkel(aktiv).basis)
    if (dragløyper.includes(aktivHel)) velgAktiv(nøklene(aktivHel)[0] ?? aktivHel)
    // Etter velgAktiv, som lar avkrysningen følge løypa når bare den er krysset av.
    setValgte(neste)
    setFerdig(null)
  }
  /** Løypa eller varianten dragene fordeles for: den som er åpen, ellers den første som er med. */
  const fordelesFor = dragløyper.includes(helNøkkel(delNøkkel(aktiv).basis))
    ? helNøkkel(delNøkkel(aktiv).basis)
    : (dragløyper.find(erMed) ?? dragløyper[0])
  /** Variantene av den samme løypa, som til vanlig fordeles likt. */
  const søsken = dragløyper.filter((n) => parseNøkkel(n).løypeId === parseNøkkel(fordelesFor ?? '').løypeId)
  const [bareVarianten, setBareVarianten] = useState(false)
  /** Flytter draget til en side (fra 1), eller tar det bort fra alle (0). */
  const settDragside = (drag: number, side: number) => {
    let u = utgRef.current
    const neste = new Set(valgte)
    for (const n of bareVarianten && fordelesFor ? [fordelesFor] : søsken) {
      const antall = dragene(n).length
      if (drag >= antall) continue
      const fordeling = dragfordeling(u, n, antall) ?? halvtOmHalvt(antall)
      const med = erMed(n)
      for (const x of sidene(u, n)) neste.delete(x)
      u = medDragfordeling(u, n, fordeling.map((s, d) => (d === drag ? side : s)), () => utgavevalg(n))
      if (med) for (const x of sidene(u, n)) neste.add(x)
    }
    endreUtg(u)
    setValgte(neste)
    setFerdig(null)
  }
  const endreLilla = (l: Lilla) => {
    setLilla(l)
    endreEgne(Object.fromEntries(Object.entries(egne).map(([k, v]) => [k, v.trykk ? v : { ...v, lilla: l }])))
    setFerdig(null)
  }

  const valg = valgFor(aktiv)
  /** Løypa som er åpen, står i et felt på et felles ark (ikke på et ark for seg). */
  const iFelt = Boolean(valg.felt)
  const aktivRef = parseNøkkel(aktiv)
  const oppsett = oppsettFor(aktiv)
  const forstørrelse = paatrykk.kartmålestokk / valg.målestokk
  const papirer = papirvalg(event, aktivRef.løypeId, aktivRef.del).filter((p) => !aktivRef.utgave || p !== 'fil')
  const målestokker = [...new Set([...VANLIGE_MALESTOKKER, paatrykk.kartmålestokk])].sort((a, b) => b - a)
  // En målestokk utenfor lista er skrevet inn for hånd, og vises i feltet for det.
  const [skriverEgen, setSkriverEgen] = useState<string | null>(null)
  const egenMålestokk = skriverEgen === aktiv || !målestokker.includes(valg.målestokk)

  // Tynning gir bare mening i et vektorkart.
  const strekvalg = raster ? [] : STREKFORSTØRRELSER.filter((v) => v < forstørrelse - 1e-9)
  const fellesTrykk: Trykkvalg = {
    lilla,
    ...(løypefarge ? { løypefarge } : {}),
    strek,
    grupper: strekgrupper,
    ...(strekPerGruppe ? { perGruppe: strekPerGruppe } : {}),
    ...(kartfilter ? { filter: kartfilter } : {}),
    ...(maske ? { maske } : {}),
    ...(kartform ? { form: kartform } : {}),
    ...(symboljustering ? { symboler: symboljustering } : {}),
    ...(nordlinjevalg ? { nordlinjer: nordlinjevalg } : {}),
  }
  // Trykket som gjelder alle løypene, huskes på arrangementet.
  const trykkLagret = useRef(false)
  useEffect(() => {
    if (!trykkLagret.current) {
      trykkLagret.current = true
      return
    }
    if (!onUtgaver || sammeTrykk(utgRef.current.trykk, fellesTrykk)) return
    endreUtg({ ...utgRef.current, trykk: trykkFra(fellesTrykk) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lilla, løypefarge, strek, strekgrupper, strekPerGruppe, kartfilter, maske, kartform, symboljustering, nordlinjevalg])
  /**
   * Trykket for en løype, variant, del eller utgave: dens eget, ellers
   * innstillingene en utgave har valgt, ellers det felles.
   */
  const trykkFor = (n: string): Trykkvalg => {
    const eget = valgFor(n).trykk
    if (eget) return eget
    const i = innstillingFor(utg, n)
    return i ? trykkFra(i) : fellesTrykk
  }
  const tynningFor = (f: number, t: Trykkvalg): Strektynning | undefined =>
    !raster && t.strek !== null && t.strek < f - 1e-9 && t.grupper.length > 0
      ? { strekforstørrelse: t.strek, grupper: t.grupper, ...(t.perGruppe ? { perGruppe: t.perGruppe } : {}) }
      : undefined
  /**
   * Misvisningen der løypene ligger, på løpsdagen (eller i dag), se
   * lib/misvisning.ts. `null` for et kart uten georeferering og et bildekart.
   */
  const misvisning = useMemo(() => {
    if (raster || !georef) return null
    const poster = event.controls
    const punkt =
      poster.length > 0
        ? {
            x: (Math.min(...poster.map((c) => c.x)) + Math.max(...poster.map((c) => c.x))) / 2,
            y: (Math.min(...poster.map((c) => c.y)) + Math.max(...poster.map((c) => c.y))) / 2,
          }
        : oppsett
          ? { x: (oppsett.utsnitt.minX + oppsett.utsnitt.maxX) / 2, y: (oppsett.utsnitt.minY + oppsett.utsnitt.maxY) / 2 }
          : { x: 0, y: 0 }
    try {
      return misvisningFor(georef, punkt, lesLøpsdato(løpsdato) ?? new Date())
    } catch {
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raster, georef, event.controls, løpsdato])
  /** Dreiningen for misvisningen for en løype: bare når den er slått på og stor nok. */
  const rettingFor = (n: string): number =>
    børRettes(misvisning) && rensNordlinjevalg(trykkFor(n).nordlinjer)?.misvisning ? misvisning.retting : 0
  /** Formen kartet har på arket, med rettingen for misvisningen. */
  const formFor = (n: string): Kartform | undefined => medRetting(rensKartform(trykkFor(n).form), rettingFor(n))
  /**
   * Oppsettet med plass-sjekken slik kartet faktisk ligger på arket: dreid,
   * speilvendt eller klippet til en sirkel.
   */
  const sjekket = <T extends Utskriftsoppsett | null>(n: string, o: T): T =>
    o ? (medKartform(utskriftEvent, valgFor(n), o, formFor(n), paatrykkFor(n)) as T) : o
  /** Om trykket som vises, er løypas eget framfor det felles. */
  const egetTrykk = aktivRef.løypeId !== null && valg.trykk !== undefined
  const aktivtTrykk = trykkFor(aktiv)
  /** Treningskart som alt er satt opp, skal aldri stå uten valgene sine. */
  const treningskartIBruk =
    trykketErTreningskart(fellesTrykk) ||
    Object.values(alleEgne).some((v) => trykketErTreningskart(v.trykk)) ||
    nøkler.some((n) => trykketErTreningskart(innstillingFor(utg, n) ?? undefined)) ||
    harKorridor(event)
  const visTreningskart = !onTreningskart || treningskart || treningskartIBruk
  useEffect(() => {
    if (treningskartIBruk && !treningskart) onTreningskart?.(true)
  }, [treningskartIBruk, treningskart, onTreningskart])
  const aktivStrek = aktivtTrykk.strek
  const aktiveGrupper = aktivtTrykk.grupper
  const strekAktiv = aktivStrek !== null && strekvalg.includes(aktivStrek)

  /**
   * Setter (eller slipper) det løypa som er åpen, har for seg selv, i alle
   * dens deler og varianter. En utgave har sitt for seg, og slipper da
   * innstillingene den ellers brukte.
   */
  const settEgetTrykk = (t: Trykkvalg | undefined) => {
    const id = aktivRef.løypeId
    if (id === null) return
    if (aktivRef.utgave) {
      const { trykk: _, ...uten } = valgFor(aktiv)
      endreUtg(
        medEndretUtgave(utgRef.current, aktiv, {
          valg: t ? { ...uten, trykk: t, lilla: t.lilla } : { ...uten, lilla },
          ...(t ? { innstilling: undefined } : {}),
        }),
      )
      setFerdig(null)
      return
    }
    const neste = { ...egne }
    for (const n of basisnøkler) {
      if (parseNøkkel(n).løypeId !== id) continue
      const { trykk: _, ...uten } = valgFor(n)
      neste[n] = t ? { ...uten, trykk: t, lilla: t.lilla } : { ...uten, lilla }
    }
    endreEgne(neste)
    setFerdig(null)
  }
  const endreTrykk = (endring: Partial<Trykkvalg>) => {
    // En ny felles strektykkelse gjelder alle gruppene igjen.
    if (endring.strek !== undefined && !('perGruppe' in endring)) endring = { ...endring, perGruppe: undefined }
    if (egetTrykk) {
      const { perGruppe: _, ...uten } = aktivtTrykk
      const pg = 'perGruppe' in endring ? endring.perGruppe : aktivtTrykk.perGruppe
      const { perGruppe: __, ...rest } = endring
      return settEgetTrykk({ ...uten, ...rest, ...(pg ? { perGruppe: pg } : {}) })
    }
    if (endring.lilla) endreLilla(endring.lilla)
    if ('løypefarge' in endring) {
      setLøypefarge(endring.løypefarge)
      setFerdig(null)
    }
    if ('filter' in endring) {
      setKartfilter(endring.filter)
      setFerdig(null)
    }
    if ('maske' in endring) {
      setMaske(endring.maske)
      setFerdig(null)
    }
    if ('form' in endring) {
      setKartform(endring.form)
      setFerdig(null)
    }
    if ('symboler' in endring) {
      setSymboljustering(endring.symboler)
      setFerdig(null)
    }
    if ('nordlinjer' in endring) {
      setNordlinjevalg(endring.nordlinjer)
      setFerdig(null)
    }
    if (endring.strek !== undefined || endring.grupper || 'perGruppe' in endring) {
      const s = endring.strek !== undefined ? endring.strek : strek
      const g = endring.grupper ?? strekgrupper
      const pg = 'perGruppe' in endring ? endring.perGruppe : strekPerGruppe
      setStrek(s)
      setStrekgrupper(g)
      setStrekPerGruppe(pg)
      lagreStrekvalg({ strek: s, grupper: g, ...(pg ? { perGruppe: pg } : {}) })
      setFerdig(null)
    }
  }
  const endreStrek = (verdi: number | null) => endreTrykk({ strek: verdi })
  /** Strektykkelsen for én gruppe; den felles verdien slipper gruppa fri igjen. */
  const endreGruppestrek = (gruppe: Strekgruppe, verdi: number) => {
    const { [gruppe]: _, ...andre } = aktivtTrykk.perGruppe ?? {}
    const neste: Pergruppe = Math.abs(verdi - (aktivStrek ?? 0)) < 1e-9 ? andre : { ...andre, [gruppe]: verdi }
    endreTrykk({ perGruppe: Object.keys(neste).length > 0 ? neste : undefined })
  }
  /** Det minste og største gliderne går til: den minste tykkelsen og ren forstørrelse. */
  const gliderMin = MINSTE_STREKFORSTØRRELSE
  const gliderMaks = Math.max(gliderMin, Math.round(forstørrelse * 100) / 100)
  // Symbolene kan bare siles i et vektorkart; et bildekart kan bare bli grått.
  const aktivtFilter: Kartfilter | undefined = raster
    ? aktivtTrykk.filter?.gråtoner
      ? { skjul: [], gråtoner: true }
      : undefined
    : aktivtTrykk.filter
  const filtervalg = egetFilter ? null : forhåndsvalgFor(aktivtFilter)
  const endreFilter = (f: Kartfilter | undefined) => {
    const filter = rensKartfilter(f)
    if (egetTrykk) {
      const { filter: _, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, ...(filter ? { filter } : {}) })
    }
    endreTrykk({ filter })
  }
  const endreSymboler = (j: Symboljustering | undefined) => {
    const symboler = rensSymboljustering(j)
    if (egetTrykk) {
      const { symboler: _, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, ...(symboler ? { symboler } : {}) })
    }
    endreTrykk({ symboler })
  }
  const endreNordlinjer = (v: Nordlinjevalg | undefined) => {
    const nordlinjer = rensNordlinjevalg(v)
    if (egetTrykk) {
      const { nordlinjer: _, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, ...(nordlinjer ? { nordlinjer } : {}) })
    }
    endreTrykk({ nordlinjer })
  }
  const aktiveNordlinjer = rensNordlinjevalg(aktivtTrykk.nordlinjer)
  const aktivForm = aktivtTrykk.form
  const formnøkkel = JSON.stringify(formFor(aktiv) ?? null)
  useEffect(() => {
    onKartform?.(JSON.parse(formnøkkel) ?? undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formnøkkel])
  const endreForm = (f: Kartform | undefined) => {
    const ny = rensKartform(f)
    if (egetTrykk) {
      const { form: _, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, ...(ny ? { form: ny } : {}) })
    }
    endreTrykk({ form: ny })
  }
  /** Rundt, tilfeldig dreid og uten nordlinjer: ingenting på arket viser nord. */
  const utenNord = () => {
    const form = { ...tilfeldigKartform(aktivForm), rundt: true }
    const skjul = [...new Set([...(aktivtFilter?.skjul ?? []), 'nordlinjer' as Filtergruppe])]
    const filter = raster ? aktivtTrykk.filter : rensKartfilter({ ...aktivtFilter, skjul })
    if (egetTrykk) {
      const { form: _, filter: __, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, form, ...(filter ? { filter } : {}) })
    }
    endreTrykk({ form, filter })
  }
  const dreiKartet = (grader: number) =>
    endreForm({ ...aktivForm, grader: ((aktivForm?.grader ?? 0) + grader) % 360, frø: aktivForm?.frø ?? 'a' })
  const aktivMaske = aktivtTrykk.maske
  // Postene som får smultring: de vanlige postene i løypa som er åpen, i rekkefølge.
  const smultringposter = (() => {
    const perId = new Map(event.controls.map((c) => [c.id, c]))
    const løypa = aktivRef.løypeId !== null ? event.courses.find((c) => c.id === aktivRef.løypeId) : undefined
    const alle = løypa ? løypa.controlIds.map((id) => perId.get(id)) : event.controls
    const sett = new Set<string>()
    return alle.filter((c): c is Control => {
      if (!c || c.kind !== 'normal' || sett.has(c.id)) return false
      sett.add(c.id)
      return true
    })
  })()
  const endreMaske = (m: Teknikkmaske | undefined) => {
    const ny = rensMaske(m)
    if (egetTrykk) {
      const { maske: _, ...uten } = aktivtTrykk
      return settEgetTrykk({ ...uten, ...(ny ? { maske: ny } : {}) })
    }
    endreTrykk({ maske: ny })
  }
  /** Tar bort alt som gjør kartet til et treningskart: maskering, kartinnhold og dreining. */
  const vanligKart = () => {
    setEgetFilter(false)
    if (egetTrykk) {
      const { filter: _f, maske: _m, form: _o, ...uten } = aktivtTrykk
      return settEgetTrykk(uten)
    }
    endreTrykk({ filter: undefined, maske: undefined, form: undefined })
  }
  const visFiltergruppe = (gruppe: Filtergruppe, vis: boolean) => {
    const skjul = (aktivtFilter?.skjul ?? []).filter((g) => g !== gruppe)
    endreFilter({ ...aktivtFilter, skjul: vis ? skjul : [...skjul, gruppe] })
  }
  const veksleGruppe = (gruppe: Strekgruppe, på: boolean) =>
    endreTrykk({
      grupper: på ? [...aktiveGrupper, gruppe] : aktiveGrupper.filter((x) => x !== gruppe),
    })

  /** Det som sendes til tegningen for en løype, variant eller del. */
  const sidevalg = (n: string, o: Utskriftsoppsett, løper?: Kartløper): Sidevalg => {
    const v = valgFor(n)
    const { løypeId: id, variant: vr } = parseNøkkel(n)
    const d = v.del ?? null
    const paatrykk = paatrykkFor(n)
    const tynning = tynningFor(paatrykk.kartmålestokk / v.målestokk, trykkFor(n))
    // Et bildekart har ingen symboler å sile; bare gråtonene gjelder.
    const hele = rensKartfilter(trykkFor(n).filter)
    const filter = raster ? (hele?.gråtoner ? { skjul: [], gråtoner: true } : undefined) : hele
    const maskering = rensMaske(trykkFor(n).maske)
    const form = formFor(n)
    const retting = rettingFor(n)
    const farge = rensLøypefarge(trykkFor(n).løypefarge)
    const symboler = raster ? undefined : rensSymboljustering(trykkFor(n).symboler)
    const nordlinjer = raster ? undefined : rensNordlinjevalg(trykkFor(n).nordlinjer)
    // Kartet dreies om midten av utsnittet, og sirkelen står midt i det,
    // 5 mm fra kanten av arket.
    const midt = { x: (o.utsnitt.minX + o.utsnitt.maxX) / 2, y: (o.utsnitt.minY + o.utsnitt.maxY) / 2 }
    const radius = sirkelradius(o.utsnitt, form, v.målestokk / paatrykk.kartmålestokk)
    return {
      // Layout som er lagt ut for en annen målestokk, følger arket. På et ark
      // med kartvinduer er bare postbeskrivelsen løypa har fått satt ut (den
      // står der den er satt, i stedet for den i oppsettet) og hvite felt som
      // dekker terreng, med.
      event: layoutForUtskrift(
        vindusoppsett && !egetArkFor(n) ? { ...event, objekter: iKartvinduet(event.objekter, id, d) } : eventFor(n),
        v,
        o,
        paatrykk,
        Boolean(form?.grader || form?.speilet),
      ),
      løypeId: id,
      ...(vr !== null ? { variant: vr } : {}),
      ...(d !== null ? { del: d } : {}),
      ...(egetArkFor(n) ? { egetArk: true } : {}),
      // Målestokken her gjelder for denne utskriften; resten av påtrykket er
      // som ellers i appen.
      paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
      utsnitt: o.utsnitt,
      papir: o.papir,
      lilla: v.lilla,
      ...(farge ? { løypefarge: farge } : {}),
      ...(tynning ? { tynning } : {}),
      ...(filter ? { filter } : {}),
      ...(symboler ? { symboler } : {}),
      ...(nordlinjer && (endrerNordlinjene(nordlinjer) || retting) ? { nordlinjer } : {}),
      ...(retting ? { misvisning: retting } : {}),
      ...(maskering ? { maske: maskering } : {}),
      ...(form?.grader ? { rotasjon: { grader: form.grader, midt, ...(form.frø ? { frø: form.frø } : {}) } } : {}),
      // Speilet om midten av arket, også når forhåndsvisningen tegner et større utsnitt.
      ...(form?.speilet ? { speilet: true, ...(form.grader ? {} : { rotasjon: { grader: 0, midt } }) } : {}),
      ...(form?.rundt && radius > 0 ? { sirkel: { midt, radius, ...(form.kant ? { kant: true, ...(form.stiplet ? { stiplet: true } : {}) } : {}) } } : {}),
      ...(kartinfo ? { kartinfo } : {}),
      ...(løpsdato ? { løpsdato } : {}),
      ...(løper ? { løper } : {}),
      ...(fargejustering ? { fargejustering } : {}),
    }
  }

  // --- Arket i forhåndsvisningen ----------------------------------------------
  const ark = oppsett ? arkIKartet(oppsett, forstørrelse) : null
  const [feltområde, felttegning]: [Boks, Boks] | [null, null] = useMemo(() => {
    if (!ark) return [null, null]
    const side = Math.max(ark.maxX - ark.minX, ark.maxY - ark.minY)
    const rundt = (andel: number): Boks => ({
      minX: ark.minX - side * andel,
      minY: ark.minY - side * andel,
      maxX: ark.maxX + side * andel,
      maxY: ark.maxY + side * andel,
    })
    return [rundt(SYNLIG_RUNDT), rundt(OMGIVELSER)]
    // Regnes bare på nytt når arket faktisk flytter seg.
  }, [ark?.minX, ark?.minY, ark?.maxX, ark?.maxY])

  // --- Hele arket, når løypene deler ark ---------------------------------------
  /** Arket der løypa som er åpen, står med andre (ikke et ark den har for seg). */
  const arkNr = fordeling.findIndex((a) => !a.eget && a.sider.some((i) => iRekkefølge[i] === aktiv))
  /** Løypene på arket der den åpne står, i feltenes rekkefølge. */
  const arkNøkler = arkNr >= 0 ? fordeling[arkNr]!.sider.map((i) => iRekkefølge[i]!) : []
  const arkOppsett = arkNøkler.map((n) => oppsettFor(n))
  const antallArk = fordeling.length
  /** Om hele arket vises: alle feltene på det har noe å skrive ut. */
  const kanViseArk =
    Boolean(fellesArk && motor?.forhåndsvisArk) && arkNøkler.length > 0 && arkOppsett.every((o) => o !== null)
  const visArk = helArk && kanViseArk
  const arkområde: Boks | null = useMemo(() => {
    if (!fellesArk) return null
    const luft = Math.max(fellesArk.bredde, fellesArk.høyde) * 0.04
    return { minX: -luft, minY: -luft, maxX: fellesArk.bredde + luft, maxY: fellesArk.høyde + luft }
  }, [fellesArk?.bredde, fellesArk?.høyde])
  /** Det forhåndsvisningen viser: kartet rundt arket, eller hele det felles arket i millimeter på arket. */
  const område = visArk ? arkområde : feltområde
  /** Det som tegnes: mer av kartet rundt arket enn det som synes, til et drag. */
  const tegneområde = visArk ? arkområde : felttegning

  const flateRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const [flatemål, setFlatemål] = useState({ bredde: 800, høyde: 600 })
  useLayoutEffect(() => {
    const el = flateRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const mål = () => {
      const bredde = el.clientWidth
      const høyde = el.clientHeight
      setFlatemål((f) => (f.bredde === bredde && f.høyde === høyde ? f : { bredde, høyde }))
    }
    mål()
    const obs = new ResizeObserver(mål)
    obs.observe(el)
    return () => obs.disconnect()
    // Flata finnes ikke mens forhåndsvisningen er lagt sammen.
  }, [sammen])

  /** Valgene under forhåndsvisningen på en telefon er åpnet. */
  const [valgÅpne, setValgÅpne] = useState(false)
  const [zoom, setZoom] = useState(1)
  /**
   * Punktet under musa når det zoomes med hjulet: hvor i scenen (som andel)
   * og hvor på flata. Det legges tilbake under musa når scenen har fått ny
   * størrelse.
   */
  const hjulankerRef = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  // Hjulet zoomer hele arket, rundt punktet under musa — ikke kartet under
  // ramma — slik det zoomer kartet i Løyper og Utskrift. Knip på styreflata
  // kommer som Ctrl + hjul og gjør det samme. Man kommer rundt med hånda
  // («Panorer», som er valgt når Utskrift åpnes), mellomrom eller midtknappen.
  // Lytteren må være aktiv (ikke passiv) for at nettleseren verken skal rulle
  // flata eller zoome hele siden.
  useEffect(() => {
    const flate = flateRef.current
    if (!flate) return
    const hjul = (e: WheelEvent) => {
      const scene = sceneRef.current
      if (!scene) return
      e.preventDefault()
      // Mus (rundt 100 per hakk) og styreflate (små steg) gir like jevn zoom.
      const linjer = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1
      const faktor = Math.exp(-e.deltaY * linjer * 0.002)
      const før = zoomRef.current
      const neste = Math.min(8, Math.max(0.5, før * faktor))
      if (neste === før) return
      const boks = flate.getBoundingClientRect()
      const x = e.clientX - boks.left
      const y = e.clientY - boks.top
      hjulankerRef.current = {
        fx: (x + flate.scrollLeft - scene.offsetLeft) / Math.max(1, scene.offsetWidth),
        fy: (y + flate.scrollTop - scene.offsetTop) / Math.max(1, scene.offsetHeight),
        x,
        y,
      }
      zoomRef.current = neste
      setZoom(neste)
    }
    flate.addEventListener('wheel', hjul, { passive: false })
    return () => flate.removeEventListener('wheel', hjul)
    // Flata finnes ikke mens forhåndsvisningen er lagt sammen.
  }, [sammen])
  const luftRundt = 24
  // Over arket flyter verktøyene i den innebygde ruta (`.utskrift-flatebeholder`).
  const luftOver = innebygd && !panelUnder ? 60 : luftRundt
  const tilpass =
    område && flatemål.bredde > 0
      ? Math.min(
          (flatemål.bredde - 2 * luftRundt) / (område.maxX - område.minX),
          (flatemål.høyde - luftRundt - luftOver) / (område.maxY - område.minY),
        )
      : 1
  /** Skjermpiksler per kart-millimeter. */
  const skala = Math.max(0.01, tilpass * zoom)
  // Hele piksler: en brøkdel over flata gir rullefelt, som gjør flata
  // smalere, som gjør arket mindre, som tar bort rullefeltet — og arket dirrer.
  const scenebredde = område ? Math.floor((område.maxX - område.minX) * skala) : 0
  const scenehøyde = område ? Math.floor((område.maxY - område.minY) * skala) : 0
  // Punktet som var under musa, legges tilbake dit etter hjulzoom.
  useLayoutEffect(() => {
    const anker = hjulankerRef.current
    const flate = flateRef.current
    const scene = sceneRef.current
    if (!anker || !flate || !scene) return
    hjulankerRef.current = null
    flate.scrollLeft = scene.offsetLeft + anker.fx * scene.offsetWidth - anker.x
    flate.scrollTop = scene.offsetTop + anker.fy * scene.offsetHeight - anker.y
  }, [scenebredde, scenehøyde])
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  // Rundet til hele trinn, så litt endring i vindusstørrelsen ikke tegner på nytt.
  const tegneside = tegneområde
    ? Math.max(tegneområde.maxX - tegneområde.minX, tegneområde.maxY - tegneområde.minY) * skala
    : 0
  const piksler = Math.min(4096, Math.max(1024, Math.ceil((tegneside * dpr) / 512) * 512))

  /** Om dialogen for karthusk-arket er åpen, se `KarthuskDialog`. */
  const [visKarthusk, setVisKarthusk] = useState(false)
  /** Forhåndsvisningen som står, med løypa og arket (i kartet) den er tegnet for. */
  const [visning, setVisning] = useState<(Forhåndsvisning & { løype: string; ark: Boks | null }) | null>(null)
  const [tegner, setTegner] = useState(false)
  const [visFeil, setVisFeil] = useState<string | null>(null)
  const forespørsel = useRef(0)

  // Uten løper, som i PDF-en av variantene: navnet kommer bare på kartene fra
  // «Lag PDF til løperne».
  const aktivSide = oppsett ? sidevalg(aktiv, oppsett) : null
  const arkSider = visArk ? arkNøkler.map((n, i) => sidevalg(n, arkOppsett[i]!)) : null
  /**
   * Om forhåndsvisningen også skal tegnes som kart og layout hver for seg:
   * når kartet dras under layouten, står layouten i ro mens kartet flytter seg.
   */
  const kanDraILag = Boolean(oppsett) && (dramodus === 'kart' || valg.papir === 'utsnitt' || Boolean(valg.felt))
  const sideNøkkel = arkSider
    ? JSON.stringify({ ark: arkSider.map((s) => ({ ...s, event: undefined })), fellesArk, område: tegneområde, piksler })
    : aktivSide
      ? JSON.stringify({ ...aktivSide, event: undefined, område: tegneområde, piksler })
      : null

  useEffect(() => {
    if (!tegneområde || !motor || sammen) return
    if (!arkSider && !aktivSide) return
    const nr = ++forespørsel.current
    const tegnetFor = arkSider ? null : ark
    setTegner(true)
    // Feilen fra forrige gang står ikke mens det prøves på nytt.
    setVisFeil(null)
    const t = setTimeout(() => {
      const tegning =
        arkSider && fellesArk && motor.forhåndsvisArk
          ? // Kartet i et felt dras alltid under layouten.
            motor.forhåndsvisArk(arkSider, fellesArk, piksler, true)
          : // Kartet rundt arket skal synes, dempet, selv om layouten dekker
            // alt utenfor ramma med hvitt.
            motor.forhåndsvis(
              ark ? { ...aktivSide!, event: hvittBarePåArket(aktivSide!.event, ark) } : aktivSide!,
              tegneområde,
              piksler,
              kanDraILag,
            )
      tegning.then(
        (v) => {
          if (nr !== forespørsel.current) {
            // Lukk utdatert ImageBitmap med en gang så GPU-minne ikke lekker.
            lukkBilder(v)
            return
          }
          setVisning((forrige) => {
            if (forrige && forrige.bilde !== v.bilde) lukkBilder(forrige)
            return { ...v, løype: aktiv, ark: tegnetFor }
          })
          setVisFeil(null)
          setTegner(false)
        },
        (err: unknown) => {
          if (nr !== forespørsel.current) return
          setVisFeil(err instanceof Error ? err.message : 'Klarte ikke å tegne forhåndsvisningen.')
          setTegner(false)
        },
      )
    }, VENT_MS)
    return () => clearTimeout(t)
    // Tegnes på nytt når det som havner på arket endrer seg.
  }, [sideNøkkel, event, motor, kanDraILag, sammen])

  // Sammenlagt holdes ikke bildet i minnet; det tegnes på nytt når den folder seg ut.
  useEffect(() => {
    if (!sammen) return
    forespørsel.current++
    setTegner(false)
    setVisning((v) => {
      if (v) lukkBilder(v)
      return null
    })
  }, [sammen])

  // Bildet tegnes på et lerret, så det kan byttes uten å lage en fil av det.
  const lerret = useRef<HTMLCanvasElement>(null)
  const kartlerret = useRef<HTMLCanvasElement>(null)
  const layoutlerret = useRef<HTMLCanvasElement>(null)
  // Før skjermen tegnes, så bildet og plassen det står på, byttes samtidig.
  useLayoutEffect(() => {
    const tegn = (c: HTMLCanvasElement | null, b: ImageBitmap | undefined) => {
      if (!c) return
      c.width = b?.width ?? 0
      c.height = b?.height ?? 0
      if (b) c.getContext('2d')?.drawImage(b, 0, 0)
    }
    if (!visning) return
    tegn(lerret.current, visning.bilde)
    tegn(kartlerret.current, visning.lag?.kart)
    tegn(layoutlerret.current, visning.lag?.layout)
  }, [visning])

  // Lukk siste ImageBitmap og frigjør lerretbufferet når utskriftsmodusen lukkes.
  const visningRef = useRef(visning)
  visningRef.current = visning
  useEffect(() => {
    return () => {
      forespørsel.current++
      if (visningRef.current) lukkBilder(visningRef.current)
      for (const c of [lerret.current, kartlerret.current, layoutlerret.current]) {
        if (!c) continue
        c.width = 0
        c.height = 0
      }
    }
  }, [])

  // --- Dra arket ---------------------------------------------------------------
  // Holdes i refs og skrives rett til DOM under draget, så pekerbevegelser ikke
  // re-rendrer hele utskriftsdialogen på hver piksel.
  const dragRef = useRef<{ x0: number; y0: number; dx: number; dy: number; lag: boolean } | null>(null)
  const kanDra = Boolean(oppsett) && !visArk
  /**
   * Arket står fast på skjermen, og det som dras, glir under det: «Bare
   * kartet» flytter kartet og løypa under layouten, som står fast på arket;
   * «Alt» flytter kartet, løypa og layouten sammen på arket.
   */
  const altKanFlyttes = Boolean(oppsett) && valg.papir !== 'utsnitt' && !valg.felt
  const flytter: Dramodus = altKanFlyttes ? dramodus : 'kart'
  /**
   * Arket er flyttet over kartet siden forhåndsvisningen ble tegnet, og den
   * nye er ikke klar. Bildet som står, er plassert etter kartet, så layouten
   * i det ville fulgt kartet; kartet og layouten vises da hver for seg, med
   * layouten der arket står nå, som under draget.
   */
  const forskjøvet = Boolean(
    flytter === 'kart' &&
      !visArk &&
      visning?.lag &&
      visning.løype === aktiv &&
      visning.ark &&
      ark &&
      likeStore(visning.ark, ark) &&
      (Math.abs(visning.ark.minX - ark.minX) > 1e-6 || Math.abs(visning.ark.minY - ark.minY) > 1e-6),
  )
  const forskjøvetRef = useRef(forskjøvet)
  forskjøvetRef.current = forskjøvet

  /** En flytting på arket, slik den er i kartet når kartet er dreid på arket. */
  const iDreidKart = (n: string, dx: number, dy: number) => {
    const form = formFor(n)
    const v = (-(form?.grader ?? 0) * Math.PI) / 180
    // Et speilvendt kart er speilet før det er dreid: øst og vest bytter plass.
    const x = dx * Math.cos(v) - dy * Math.sin(v)
    return { x: form?.speilet ? -x : x, y: dx * Math.sin(v) + dy * Math.cos(v) }
  }

  /** Flytter det som dras `dx`, `dy` kart-millimeter (y oppover); arket går motsatt vei i kartet. */
  const flytt = (dx: number, dy: number) => {
    if (!oppsett) return
    const m = arkmidt(oppsett)
    const k = iDreidKart(aktiv, dx, dy)
    const neste: Partial<Utskriftsvalg> = { midt: { x: m.x - k.x, y: m.y - k.y }, lagtVed: valg.lagtVed ?? m }
    if (flytter === 'alt') {
      // Layouten blir liggende på kartet, og flyttes like langt på arket.
      const f = layoutFlyttFor(utskriftEvent, valg) ?? { x: 0, y: 0 }
      neste.layoutFlytt = { x: f.x + dx * forstørrelse, y: f.y - dy * forstørrelse }
    }
    // Ved siden av Layout er det arket i løypefila som flyttes, så den
    // stiplede kanten i kartet og forhåndsvisningen står likt.
    // En utgave har arket sitt for seg, og rører ikke løypefila.
    if (innebygd && onLagreUtsnitt && !valg.felt && !aktivRef.utgave) {
      lagreUtsnittMed([{ n: aktiv, v: { ...valg, ...neste } }])
      return
    }
    endre(aktiv, neste)
  }

  // --- Dra kartet i et felt på hele arket ----------------------------------------
  // Arket står slik det skrives ut; bare kartet i feltet som dras, glir. Mens
  // draget varer, vises en kopi av kartet forskjøvet, klippet til feltet, og
  // layouten står over den i ro.
  const feltdragRef = useRef<{ n: string; x0: number; y0: number; dx: number; dy: number } | null>(null)
  const feltkopiRef = useRef<HTMLDivElement>(null)
  const begynnFeltdrag = (n: string, plass: { left: number; top: number; width: number; height: number }, x0: number, y0: number) => {
    feltdragRef.current = { n, x0, y0, dx: 0, dy: 0 }
    const boks = feltkopiRef.current
    const kilde = visning?.lag?.kart ?? lerret.current
    if (!boks || !kilde || !bildeplass) return
    if (visning?.lag) vis(layoutlerret.current, true)
    let kopi = boks.firstElementChild as HTMLCanvasElement | null
    if (!kopi) {
      kopi = document.createElement('canvas')
      boks.append(kopi)
    }
    kopi.width = kilde.width
    kopi.height = kilde.height
    kopi.getContext('2d')?.drawImage(kilde, 0, 0)
    Object.assign(kopi.style, {
      position: 'absolute',
      left: `${bildeplass.left - plass.left}px`,
      top: `${bildeplass.top - plass.top}px`,
      width: `${bildeplass.width}px`,
      height: `${bildeplass.height}px`,
      transform: '',
    })
    Object.assign(boks.style, {
      left: `${plass.left}px`,
      top: `${plass.top}px`,
      width: `${plass.width}px`,
      height: `${plass.height}px`,
    })
  }
  const draFelt = (dx: number, dy: number) => {
    const d = feltdragRef.current
    if (!d) return
    d.dx = dx
    d.dy = dy
    const boks = feltkopiRef.current
    const kopi = boks?.firstElementChild as HTMLCanvasElement | null
    if (!boks || !kopi) return
    boks.style.visibility = 'visible'
    kopi.style.transform = `translate(${dx}px, ${dy}px)`
  }
  /** Tar bort kopien av feltet; den står til det nye bildet er tegnet. */
  const skjulFeltkopi = () => {
    const boks = feltkopiRef.current
    if (boks) boks.style.visibility = 'hidden'
    if (visArk) vis(layoutlerret.current, false)
  }
  useEffect(skjulFeltkopi, [visning])
  const slippFelt = () => {
    const d = feltdragRef.current
    feltdragRef.current = null
    if (!d || Math.hypot(d.dx, d.dy) < 3) {
      skjulFeltkopi()
      return
    }
    const o = oppsettFor(d.n)
    if (!o) return skjulFeltkopi()
    const v = valgFor(d.n)
    // Piksler på skjermen er millimeter på arket; kartet er forstørret i feltet.
    const f = (paatrykk.kartmålestokk / v.målestokk) * skala
    const m = arkmidt(o)
    const k = iDreidKart(d.n, d.dx / f, -d.dy / f)
    endre(d.n, { midt: { x: m.x - k.x, y: m.y - k.y }, lagtVed: v.lagtVed ?? m })
  }

  /**
   * Mens kartet dras under layouten, vises kartet og layouten hver for seg:
   * kartet flytter seg, layouten står. Ellers flyttes hele bildet.
   */
  const vis = (c: HTMLCanvasElement | null, synlig: boolean, flytt?: string) => {
    if (!c) return
    c.style.visibility = synlig ? '' : 'hidden'
    c.style.transform = flytt ?? ''
  }
  /** Lagene slik de står når ingenting dras. */
  const hvile = () => {
    const f = forskjøvetRef.current
    vis(lerret.current, !f)
    vis(kartlerret.current, f)
    vis(layoutlerret.current, f)
  }
  useLayoutEffect(() => {
    if (!dragRef.current) hvile()
  }, [forskjøvet, visning])
  const begynnDrag = (x0: number, y0: number) => {
    const lag = flytter === 'kart' && Boolean(visning?.lag) && visning?.løype === aktiv
    dragRef.current = { x0, y0, dx: 0, dy: 0, lag }
    sceneRef.current?.classList.add('drar')
    vis(lerret.current, !lag)
    vis(kartlerret.current, lag)
    vis(layoutlerret.current, lag)
  }
  const dra = (dx: number, dy: number) => {
    const d = dragRef.current
    if (!d) return
    d.dx = dx
    d.dy = dy
    vis(d.lag ? kartlerret.current : lerret.current, true, `translate(${dx}px, ${dy}px)`)
  }

  const avsluttDrag = () => {
    dragRef.current = null
    sceneRef.current?.classList.remove('drar')
    hvile()
  }

  const slipp = () => {
    const d = dragRef.current
    avsluttDrag()
    if (!d || !oppsett) return
    const { dx, dy } = d
    if (Math.hypot(dx, dy) < 3) return
    flytt(dx / skala, -dy / skala)
  }

  // --- Klipp i nordlinjene ---------------------------------------------------
  /**
   * Strøket som dras med saksa, i kartets millimeter. Det tegnes rett i en
   * sti over forhåndsvisningen, så appen ikke tegnes på nytt for hvert punkt.
   */
  const klippRef = useRef<{ punkter: Punkt[]; sx: number; sy: number } | null>(null)
  const klippstiRef = useRef<SVGPathElement>(null)
  /** Bredden på et klipp: 1,5 mm på arket, i kartets millimeter. */
  const klippbredde = () => KLIPP_MM_PÅ_ARKET / Math.max(1e-6, forstørrelse)
  /**
   * Klippene står i kartets millimeter, før kartet dreies eller speilvendes
   * (en dreining for misvisningen, et treningskart); på arket står de der
   * kartet havner, dreid om midten av utsnittet som i `sidevalg`.
   */
  const klippform = formFor(aktiv)
  const klippmidt = oppsett
    ? { x: (oppsett.utsnitt.minX + oppsett.utsnitt.maxX) / 2, y: (oppsett.utsnitt.minY + oppsett.utsnitt.maxY) / 2 }
    : { x: 0, y: 0 }
  const iKartet = (cx: number, cy: number): Punkt | null => {
    const scene = sceneRef.current
    if (!scene || !område) return null
    const r = scene.getBoundingClientRect()
    const påArket = { x: område.minX + (cx - r.left) / skala, y: område.maxY - (cy - r.top) / skala }
    return fraKartformen(påArket, klippform, klippmidt)
  }
  const klippsti = (punkter: readonly Punkt[]) =>
    område
      ? punkter
          .map((k) => medKartformen(k, klippform, klippmidt))
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${(p.x - område.minX) * skala} ${(område.maxY - p.y) * skala}`)
          .join('') + (punkter.length === 1 ? 'l0.01 0' : '')
      : ''
  const begynnKlipp = (cx: number, cy: number, viskUt: boolean) => {
    const p = iKartet(cx, cy)
    if (!p) return
    const nv = aktiveNordlinjer ?? {}
    if (viskUt) {
      const igjen = utenKlippVed(nv.klipp ?? [], p, 6 / skala)
      if (igjen.length !== (nv.klipp ?? []).length) endreNordlinjer({ ...nv, klipp: igjen })
      return
    }
    klippRef.current = { punkter: [p], sx: cx, sy: cy }
    klippstiRef.current?.setAttribute('d', klippsti([p]))
  }
  const draKlipp = (cx: number, cy: number) => {
    const k = klippRef.current
    if (!k) return
    if (Math.hypot(cx - k.sx, cy - k.sy) < 3) return
    const p = iKartet(cx, cy)
    if (!p) return
    k.punkter.push(p)
    k.sx = cx
    k.sy = cy
    klippstiRef.current?.setAttribute('d', klippsti(k.punkter))
  }
  const slippKlipp = () => {
    const k = klippRef.current
    klippRef.current = null
    klippstiRef.current?.setAttribute('d', '')
    if (!k) return
    const nv = aktiveNordlinjer ?? {}
    const nytt: Nordlinjeklipp = { punkter: k.punkter, bredde: klippbredde() }
    endreNordlinjer({ ...nv, klipp: [...(nv.klipp ?? []), nytt] })
  }

  // --- PDF ------------------------------------------------------------------
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  /** Advarslene fra arkene, hver ting én gang. Er det bare ett ark, trengs ikke navnet. */
  const samlet = (a: Arkadvarsel[], antall: number) =>
    antall === 1 ? [...new Set(a.map((x) => x.tekst))] : samledeAdvarsler(a, antall, 'løyper')
  const [ferdig, setFerdig] = useState<{ navn: string[]; advarsler: string[] } | null>(
    null,
  )

  const navneminne = useMemo(
    () => new Map<string, string>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, utg],
  )
  const regnNavn = (n: string): string => {
    // En utgave heter som løypa, med navnet sitt bak.
    const u = utgaveFor(utg, n)
    if (u) return `${navnPå(delNøkkel(n).basis)} · ${u.navn}`
    const { løypeId: id, variant: vr, del: d } = parseNøkkel(n)
    // Uten poster er det bare kartet som skrives ut (et kart uten løp).
    if (id === null) return event.controls.length === 0 ? 'Kartet' : 'Alle poster'
    const løype = event.courses.find((l) => l.id === id)
    if (!løype) return n
    const baseNavn = vr ? `${løype.name} ${vr}` : harGafling(løype) ? `${løype.name} – alle gaflinger` : løype.name
    if (d === null) return baseNavn
    const effektiv = vr ? variantLøype(event, løype, vr) : løype
    const deler = løypedeler(event, effektiv)
    const base = delNavn(baseNavn, d, deler.length, deler[0]?.drag)
    return harKartvending(effektiv) && !deler[0]?.drag ? `${base} (snu)` : base
  }
  const navnPå = (n: string): string => {
    let navn = navneminne.get(n)
    if (navn === undefined) navneminne.set(n, (navn = regnNavn(n)))
    return navn
  }
  /** Filnavnet for løypa eller utgaven; en utgave har navnet sitt med, så to av samme løype ikke får samme fil. */
  const filnavnFor = (n: string) => {
    const fil = pdfFilnavn(tittel, event, valgFor(n))
    const u = utgaveFor(utg, n)
    if (!u) return fil
    const navn = u.navn.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
    return fil.replace(/\.pdf$/i, ` ${navn}.pdf`)
  }
  const skalMed = iRekkefølge
  const harValgtDeler = skalMed.some((n) => {
    const r = parseNøkkel(n)
    return r.del !== null || r.variant !== null
  })
  const harValgtKartvending = skalMed.some((n) => {
    const { løypeId: id } = parseNøkkel(n)
    return id !== null && harKartvending(event.courses.find((l) => l.id === id) ?? null)
  })
  const aktivLøypeObj = aktivRef.løypeId
    ? (event.courses.find((l) => l.id === aktivRef.løypeId) ?? null)
    : null
  const aktivStafettFordeling = useMemo(() => {
    if (!aktivLøypeObj || !harGafling(aktivLøypeObj) || !aktivLøypeObj.stafett?.lag) return null
    return stafettFordeling(alleVarianter(event, aktivLøypeObj), aktivLøypeObj.stafett)
  }, [event, aktivLøypeObj])

  /** Lager én stafett-PDF sortert lag for lag (eller etappe for etappe) etter stafettoppsettet. */
  const lagStafettPdf = async () => {
    if (!motor || !aktivLøypeObj || !aktivStafettFordeling) return
    const sider: Sidevalg[] = []
    for (const lag of aktivStafettFordeling) {
      for (const e of lag.etapper) {
        const k = nøkkel(aktivLøypeObj.id, null, e.variantKode)
        const o = oppsettFor(k)
        if (o) sider.push(sidevalg(k, o))
      }
    }
    if (sider.length === 0) return
    setJobber(true)
    setFeil(null)
    setFerdig(null)
    try {
      const r = await motor.lagPdf(sider, `${aktivLøypeObj.name} stafett`, ...(fellesArk ? [fellesArk] : []))
      const filnavn = `${tittel} ${aktivLøypeObj.name} stafett (${aktivStafettFordeling.length} lag).pdf`
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
      lastNedFil(new Blob([r.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), filnavn)
      setFerdig({ navn: [filnavn], advarsler: [] })
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lage stafett-PDF.')
    } finally {
      setJobber(false)
    }
  }

  /**
   * Kartene til løperne i løperlista, i den rekkefølgen de står der: gaflingen
   * hver har, med de kartene variantene er krysset av med (delene, dragene for
   * seg, en utgave).
   */
  const løperkart = (g: Gaflingsgruppedata): { løper: Listeløper; nøkler: string[] }[] => {
    const slag = new Set([...g.kart.values()].flat().filter((k) => valgte.has(k.n)).map((k) => k.id))
    return (løperlister?.[g.løype.id] ?? []).flatMap((løper) => {
      const kart = løper.gafling ? g.kart.get(løper.gafling) : undefined
      if (!kart?.length) return []
      const med = kart.filter((k) => slag.has(k.id))
      return [{ løper, nøkler: (med.length > 0 ? med : kart.slice(0, 1)).map((k) => k.n) }]
    })
  }

  /** Én PDF med kartene til løperne, i rekkefølgen i lista. */
  const lagLøperPdf = async (g: Gaflingsgruppedata) => {
    if (!motor) return
    const kart = løperkart(g)
    const sider = kart.flatMap(({ løper, nøkler: n }) =>
      n.flatMap((k) => {
        const o = oppsettFor(k)
        return o ? [{ n: k, løper, side: sidevalg(k, o, løper) }] : []
      }),
    )
    if (sider.length === 0) return
    setJobber(true)
    setFeil(null)
    setFerdig(null)
    try {
      const r = await motor.lagPdf(sider.map((s) => s.side), `${g.løype.name} løpere`, ...(fellesArk ? [fellesArk] : []))
      const filnavn = `${tittel} ${g.løype.name} løpere (${kart.length}).pdf`
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
      lastNedFil(new Blob([r.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), filnavn)
      const advarsler = r.advarsler.flatMap((a, i) => a.map((tekst) => ({ om: navnPå(sider[i]!.n), tekst })))
      // De som løper det samme, har det samme kartet.
      setFerdig({ navn: [filnavn], advarsler: samlet(advarsler, new Set(sider.map((x) => x.n)).size) })
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lage PDF-en til løperne.')
    } finally {
      setJobber(false)
    }
  }

  const lag = async () => {
    if (!motor) return
    const sider = skalMed.map((n) => ({ n, o: oppsettFor(n) }))
    const tomme = sider.filter((s) => !s.o)
    if (sider.length === 0) return
    if (tomme.length > 0) {
      setFeil(`Ingen poster å skrive ut i ${tomme.map((s) => navnPå(s.n)).join(', ')}.`)
      return
    }
    if (filformat !== 'pdf') {
      await lagBilder(filformat, sider.map((s) => s.n))
      return
    }
    setJobber(true)
    setFeil(null)
    setFerdig(null)
    try {
      const navn: string[] = []
      const advarsler: Arkadvarsel[] = []
      const last = (pdf: Uint8Array, filnavn: string) => {
        lastNedFil(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), filnavn)
        navn.push(filnavn)
      }
      if (enFil || fellesArk || sider.length === 1) {
        const r = await motor.lagPdf(
          sider.map((s) => sidevalg(s.n, s.o!)),
          event.title || tittel,
          ...(fellesArk ? [fellesArk] : []),
        )
        last(r.pdf, sider.length === 1 ? filnavnFor(sider[0]!.n) : samletFilnavn(tittel, sider.length))
        r.advarsler.forEach((a, i) => a.forEach((tekst) => advarsler.push({ om: navnPå(sider[i]!.n), tekst })))
      } else {
        for (const s of sider) {
          const r = await motor.lagPdf([sidevalg(s.n, s.o!)], event.title || tittel)
          last(r.pdf, filnavnFor(s.n))
          r.advarsler[0]?.forEach((tekst) => advarsler.push({ om: navnPå(s.n), tekst }))
        }
      }
      setFerdig({ navn, advarsler: samlet(advarsler, sider.length) })
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lage PDF-en.')
    } finally {
      setJobber(false)
    }
  }

  /**
   * Arkene som bilder framfor PDF: ett bilde per ark, med world-fil og .prj
   * når arket har ett felt og kartet er georeferert. Felles ark viser flere
   * biter av kartet, og kan ikke legges på plass med én world-fil.
   */
  const lagBilder = async (format: 'png' | 'jpeg', nøkler: string[]) => {
    if (!motor?.arkbilder) return
    setJobber(true)
    setFeil(null)
    setFerdig(null)
    try {
      const sider = nøkler.map((n) => sidevalg(n, oppsettFor(n)!))
      const r = await motor.arkbilder(sider, format, bildeDpi, ...(fellesArk ? [fellesArk] : []))
      const proj = georef ? tilProjeksjon(georef) : null
      const utenEndelse = (f: string) => f.replace(/\.pdf$/i, '')
      const filer: Nedlasting[] = []
      const flere = r.bilder.length > 1
      for (const [i, b] of r.bilder.entries()) {
        const navn = fellesArk
          ? `${utenEndelse(samletFilnavn(tittel, nøkler.length))}${flere ? ` ark ${i + 1}` : ''}`
          : utenEndelse(filnavnFor(nøkler[i]!))
        filer.push(...georeferertBilde(navn, format, b.data, proj, b.kart, b))
      }
      const zipnavn = `${utenEndelse(nøkler.length === 1 && !fellesArk ? filnavnFor(nøkler[0]!) : samletFilnavn(tittel, nøkler.length))} ${format.toUpperCase()}.zip`
      const navn = await lastNedFiler(filer, bildeZip, zipnavn)
      const omArkene: Arkadvarsel[] = []
      r.advarsler.forEach((a, i) => a.forEach((tekst) => omArkene.push({ om: navnPå(nøkler[i]!), tekst })))
      const advarsler = samlet(omArkene, nøkler.length)
      const lavere = r.bilder.find((b) => b.dpi < bildeDpi)
      if (lavere) {
        advarsler.push(`Oppløsningen er satt ned til ${lavere.dpi} dpi, for arket er stort.`)
      }
      if (!proj) {
        advarsler.push('Kartet er ikke georeferert i UTM, så bildet har ingen world-fil.')
      } else if (r.bilder.some((b) => !b.kart)) {
        advarsler.push('Felles ark viser flere biter av kartet, og får ingen world-fil.')
      }
      setFerdig({ navn, advarsler })
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lage bildet.')
    } finally {
      setJobber(false)
    }
  }

  const onLukkRef = useRef(onLukk)
  onLukkRef.current = onLukk
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape' || jobber) return
      if (document.querySelector('.overlegg')) return
      onLukkRef.current()
    }
    if (innebygd) return
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  }, [jobber, innebygd])

  /**
   * Viser en annen løype. Er bare den forrige krysset av, følger krysset med:
   * den som blar seg fram til én løype, vil skrive ut den.
   */
  const velgAktiv = (n: string) => {
    if (valgte.size === 1 && valgte.has(aktiv)) setValgte(new Set([n]))
    setAktiv(n)
    setUtgaveskjema(null)
    setFerdig(null)
    if (innebygd && onVelgLøype) {
      // Når Layout har byttet, er det denne løypa som følges.
      setFulgt(n)
      const r = parseNøkkel(n)
      onVelgLøype(r.løypeId, r.variant, r.del)
    }
  }

  const radRef = useRef<{
    veksleValgt: (n: string, på: boolean) => void
    velgAktiv: (n: string) => void
    veksleVariant: (løypeId: string, kode: string, på: boolean) => void
    velgVariant: (løypeId: string, kode: string | null) => void
  } | null>(null)
  const radVeksle = useCallback((n: string, på: boolean) => radRef.current?.veksleValgt(n, på), [])
  const radVelg = useCallback((n: string) => radRef.current?.velgAktiv(n), [])
  const variantVeksle = useCallback(
    (løypeId: string, kode: string, på: boolean) => radRef.current?.veksleVariant(løypeId, kode, på),
    [],
  )
  const variantVelg = useCallback((løypeId: string, kode: string | null) => radRef.current?.velgVariant(løypeId, kode), [])
  const veksleValgt = (n: string, på: boolean) => {
    const neste = new Set(valgte)
    if (på) neste.add(n)
    else neste.delete(n)
    setValgte(neste)
    setFerdig(null)
  }

  /** Variantene av en gaflet løype som er med, med ett eller flere kart. */
  const variantvalg = (g: Gaflingsgruppedata, sett: ReadonlySet<string> = valgte) =>
    new Set([...g.kart].filter(([, kart]) => kart.some((k) => sett.has(k.n))).map(([kode]) => kode))
  /**
   * Velger variantene med `koder` og ingen andre. De som alt er med, står; en
   * ny får de samme kartene som de andre har — hele løypa, dragene for seg,
   * en utgave — ellers som sist.
   */
  const settVarianter = (løypeId: string, koder: ReadonlySet<string>) => {
    const g = grupper.get(løypeId)
    if (!g) return
    let mal: ReadonlySet<string> = valgte
    let med = variantvalg(g)
    if (med.size === 0) med = variantvalg(g, (mal = new Set(husketFor(løypeId))))
    const maler = [...med].map((kode) => g.kart.get(kode)!)
    const ider = new Set(maler.flatMap((kart) => kart.filter((k) => mal.has(k.n)).map((k) => k.id)))
    // Har de som er med, alle dragene (eller delene), får den nye det også, om den har flere eller ikke.
    const alleAv = (slag: Variantkartslag) =>
      maler.some((kart) => kart.some((k) => k.slag === slag)) &&
      maler.every((kart) => kart.every((k) => k.slag !== slag || mal.has(k.n)))
    const hele = { standard: alleAv('standard'), drag: alleAv('drag'), utgave: false }
    const neste = new Set(valgte)
    for (const [kode, kart] of g.kart) {
      const har = kart.some((k) => valgte.has(k.n))
      if (!koder.has(kode)) {
        if (har) for (const k of kart) neste.delete(k.n)
        continue
      }
      if (har) continue
      const som = kart.filter((k) => hele[k.slag] || ider.has(k.id))
      for (const k of som.length > 0 ? som : kart.filter((x) => x.slag === 'standard')) neste.add(k.n)
    }
    setValgte(neste)
    setFerdig(null)
  }
  const veksleVariant = (løypeId: string, kode: string, på: boolean) => {
    const g = grupper.get(løypeId)
    if (!g) return
    const koder = variantvalg(g)
    if (på) koder.add(kode)
    else koder.delete(kode)
    settVarianter(løypeId, koder)
  }
  /** Viser varianten med det samme kartet som vises nå (draget, utgaven), når den har det. */
  const velgVariant = (løypeId: string, kode: string | null) => {
    const kart = kode === null ? undefined : grupper.get(løypeId)?.kart.get(kode)
    if (!kart?.length) return
    const { del: d, utgave: u, løypeId: aktivId } = parseNøkkel(aktiv)
    const samme = aktivId === løypeId ? kart.find((k) => k.id === `${d ?? ''}|${u ?? ''}`) : undefined
    velgAktiv((samme ?? kart.find((k) => valgte.has(k.n)) ?? kart[0]!).n)
  }
  /** Kartene med id-en: hos variantene som er med, ellers hos alle som har det. */
  const kartMed = (g: Gaflingsgruppedata, id: string): string[] => {
    const alle = [...g.kart].flatMap(([kode, kart]) => kart.filter((k) => k.id === id).map((k) => ({ kode, n: k.n })))
    const koder = variantvalg(g)
    const hos = alle.filter((k) => koder.has(k.kode))
    return (hos.length > 0 ? hos : alle).map((k) => k.n)
  }
  const veksleKart = (løypeId: string, id: string, på: boolean) => {
    const g = grupper.get(løypeId)
    if (!g) return
    const neste = new Set(valgte)
    for (const n of kartMed(g, id)) {
      if (på) neste.add(n)
      else neste.delete(n)
    }
    setValgte(neste)
    setFerdig(null)
  }

  /**
   * Målestokk, ark og plassering for den aktive løypa, på alle som er krysset
   * av. Løyper med samme ramme havner på det samme arket; en løype som ikke
   * får plass der, sentreres på seg selv.
   */
  const brukPåAlle = () => {
    const neste = { ...egne }
    for (const n of skalMed) {
      if (n === aktiv) continue
      const { løypeId: id } = parseNøkkel(n)
      const v = sammeArk(utskriftEvent, valg, id, paatrykk, valgFor(n))
      // Arket i løypefila er hovedutgavens; en utgave får et vanlig ark på samme sted.
      neste[n] =
        delNøkkel(n).utgave && v.papir === 'fil'
          ? { ...v, papir: oppsett && oppsett.papir.bredde >= oppsett.papir.høyde ? 'a4-liggende' : 'a4-stående' }
          : v
    }
    endreEgne(neste)
    setFerdig(null)
  }

  /** Målestokkene som tilbys: de vanlige og kartets egen. */
  const kandidater = useMemo(
    () => [...VANLIGE_MALESTOKKER, paatrykk.kartmålestokk],
    [paatrykk.kartmålestokk],
  )
  /** Største målestokk der løypa får plass midt på arket eller i feltet, når den ikke gjør det nå. */
  const forslagminne = useMemo(
    () => new WeakMap<Utskriftsvalg, ReturnType<typeof passendeMålestokk>>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event, utskriftEvent, paatrykk, kandidater],
  )
  const forslagFor = (n: string) => {
    const o = oppsettFor(n)
    if (!o || o.løypaPasser) return null
    const v = valgFor(n)
    let f = forslagminne.get(v)
    if (f === undefined) forslagminne.set(v, (f = passendeMålestokk(utskriftEvent, v, paatrykk, kandidater)))
    return f
  }
  const forslag = forslagFor(aktiv)
  const andreSomIkkePasser = skalMed.filter((n) => n !== aktiv && forslagFor(n))
  /** Setter hver løype som ikke får plass, i den største målestokken der den gjør det. */
  const tilpassMålestokk = (hvilke: string[]) => {
    const neste = { ...egne }
    for (const n of hvilke) {
      const f = forslagFor(n)
      const o = oppsettFor(n)
      if (!f || !o) continue
      const v = valgFor(n)
      // Layouten følger arket dit, som når det dras.
      neste[n] = { ...v, ...f, lagtVed: v.midt && v.lagtVed ? v.lagtVed : arkmidt(o) }
    }
    endreEgne(neste)
    setFerdig(null)
    setFeil(null)
  }

  /**
   * Lagrer arket der det står i løypefila, for løypene/delene i `hvilke`.
   */
  const lagreUtsnitt = (hvilke: string[]) =>
    lagreUtsnittMed(hvilke.filter((n) => !delNøkkel(n).utgave).map((n) => ({ n, v: valgFor(n) })))
  function lagreUtsnittMed(par: { n: string; v: Utskriftsvalg }[]) {
    if (!onLagreUtsnitt) return
    const lagres = par.flatMap(({ n, v }) => {
      let o: Utskriftsoppsett | null
      try {
        o = utskriftsoppsett(utskriftEvent, v, paatrykk)
      } catch {
        o = null
      }
      return o ? [{ n, v, o }] : []
    })
    if (lagres.length === 0) return
    onLagreUtsnitt(
      lagres.map(({ n, v, o }) => {
        const { løypeId: id, del: d } = parseNøkkel(n)
        const m = arkmidt(o)
        const flytt = layoutFlyttFor(utskriftEvent, v)
        return {
          løypeId: id,
          ...(d !== null ? { del: d } : {}),
          utskrift: {
            ...plassertUtskrift(m, o.papir, v.målestokk, paatrykk),
            ...(flytt ? { layoutFlytt: { ...flytt } } : {}),
          },
          // Layouten som er dratt med arket, følger arket i fila også.
          ...(v.midt && v.lagtVed ? { lagtVed: v.lagtVed } : {}),
        }
      }),
    )
    const neste = { ...egne }
    for (const { n, v } of lagres) neste[n] = { ...v, papir: 'fil', midt: undefined, lagtVed: undefined, layoutFlytt: undefined }
    endreEgne(neste)
    setFerdig(null)
    setFeil(null)
  }
  const fjernUtsnitt = () => {
    if (!onLagreUtsnitt || !oppsett) return
    const { løypeId: id, del: d } = parseNøkkel(aktiv)
    if (d !== null && id !== null) {
      onLagreUtsnitt([{ løypeId: id, del: d, utskrift: undefined }])
    } else {
      const før = id === null ? event.utskrift : event.courses.find((l) => l.id === id)?.utskrift
      onLagreUtsnitt([
        { løypeId: id, utskrift: før?.målestokk ? { målestokk: før.målestokk } : undefined },
      ])
    }
    endre(aktiv, {
      papir: oppsett.papir.bredde >= oppsett.papir.høyde ? 'a4-liggende' : 'a4-stående',
      midt: undefined,
      lagtVed: undefined,
      layoutFlytt: undefined,
    })
  }

  const lillaValg = LILLA.find((l) => l.verdi === aktivtTrykk.lilla)!

  // --- Utgaver -----------------------------------------------------------------
  // En utgave er et ark til for løypa, med sin egen målestokk og plassering.
  // Den står i lista under løypa og krysses av for seg.
  const aktivUtgave = utgaveFor(utg, aktiv)
  const aktivBasis = delNøkkel(aktiv).basis
  // En utgave en annen i laget har slettet, kan ikke stå åpen: da vises løypa.
  const utgaveBorte = delNøkkel(aktiv).utgave !== null && !aktivUtgave
  useEffect(() => {
    if (!utgaveBorte) return
    setAktiv(aktivBasis)
    setFulgt(aktivBasis)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utgaveBorte])
  /** Løypene som er krysset av, én gang hver, enten det er løypa selv eller en utgave av den. */
  const avkryssedeLøyper = [...new Set(skalMed.map((n) => delNøkkel(n).basis))]
  /** Om arket kan stå i løypefila: bare hovedutgaven kan det. */
  const kanIFila = Boolean(onLagreUtsnitt) && !aktivRef.utgave
  const [utgaveskjema, setUtgaveskjema] = useState<{ slag: 'ny' | 'flere' | 'navn'; tekst: string } | null>(null)
  /** Arket slik det står for løypa nå, som en utgave kan begynne med — aldri arket i fila. */
  const utgavevalg = (n: string): Utskriftsvalg => {
    const v = valgFor(n)
    const r = valgFraProfil(event, parseNøkkel(n), profilark(event, v, paatrykk), lilla, paatrykk, false).valg
    return {
      ...r,
      ...(r.papir === 'fil' ? { papir: 'a4-liggende' as const } : {}),
      // Har utgaven bare noen av dragene, har den nye det også.
      ...(Array.isArray(v.del) ? { del: v.del } : {}),
    }
  }
  /** Lager en utgave av hver av løypene, lik arket de har nå, og åpner den for løypa som er åpen. */
  const lagUtgaver = (navn: string, fra: string[]) => {
    const id = nyUtgaveId()
    const sett = new Set<string>()
    const løyper = fra.flatMap((n) => {
      const basis = delNøkkel(n).basis
      if (sett.has(basis)) return []
      sett.add(basis)
      return [{ basis, valg: utgavevalg(n) }]
    })
    if (løyper.length === 0) return
    endreUtg(medNyeUtgaver(utgRef.current, navn, løyper, id))
    const nye = løyper.map((l) => utgavenøkkel(l.basis, id))
    setValgte((før) => new Set([...før, ...nye]))
    const åpen = utgavenøkkel(aktivBasis, id)
    if (nye.includes(åpen)) {
      setAktiv(åpen)
      setFulgt(åpen)
    }
    setFerdig(null)
    setFeil(null)
  }
  const lagreUtgaveskjema = () => {
    if (!utgaveskjema || !utgaveskjema.tekst.trim()) return
    if (utgaveskjema.slag === 'navn') endreUtg(medEndretUtgave(utgRef.current, aktiv, { navn: utgaveskjema.tekst }))
    else lagUtgaver(utgaveskjema.tekst, utgaveskjema.slag === 'flere' ? skalMed : [aktiv])
    setUtgaveskjema(null)
  }
  const slettUtgave = () => {
    if (!aktivUtgave || !window.confirm(`Slette utgaven «${navnPå(aktiv)}»? Løypa og de andre utgavene blir stående.`)) return
    const n = aktiv
    setValgte((før) => {
      if (!før.has(n)) return før
      const neste = new Set(før)
      neste.delete(n)
      if (neste.size === 0) neste.add(aktivBasis)
      return neste
    })
    setAktiv(aktivBasis)
    setFulgt(aktivBasis)
    setUtgaveskjema(null)
    endreUtg(utenUtgave(utgRef.current, n))
    setFerdig(null)
  }

  // --- Lagrede utskriftsinnstillinger ---------------------------------------------
  // Trykket og kartpåtrykket under et navn. De lagres bare når brukeren ber
  // om det: det som endres etterpå, gjelder utskriften, ikke det lagrede.
  // Påtrykket lagres på arrangementet og kommer tilbake litt etter at
  // innstillinger er tatt i bruk. Til da gjelder det de satte — ellers ville
  // de sett endret ut med en gang.
  const [ventetPåtrykk, setVentetPåtrykk] = useState<{ mål: Profilpaatrykk; fra: Profilpaatrykk | undefined } | null>(null)
  const venter = ventetPåtrykk !== null && sammePåtrykk(påtrykk, ventetPåtrykk.fra)
  const gjeldendePåtrykk = venter ? ventetPåtrykk.mål : påtrykk
  useEffect(() => {
    if (ventetPåtrykk && !venter) setVentetPåtrykk(null)
  }, [ventetPåtrykk, venter])
  const aktivInn = onUtgaver ? aktivInnstilling(utg) : null
  /** Om det som står nå, er endret siden innstillingene ble brukt eller lagret. */
  const innEndret = aktivInn !== null && !sammeInnstilling(aktivInn, fellesTrykk, gjeldendePåtrykk)
  /** Innstillingene utgaven som er åpen, tegnes med — da kan trykket ikke endres her. */
  const bundet = aktivUtgave && !valg.trykk ? innstillingFor(utg, aktiv) : null
  /** Tar lagrede innstillinger i bruk for alle løypene: trykket her, og kartpåtrykket på arrangementet. */
  const brukInnstilling = (id: string) => {
    const p = utgRef.current.innstillinger.find((x) => x.id === id)
    if (!p) {
      // «Ikke lagret»: det som står, blir stående, men følger ingen innstillinger.
      const { aktiv: _, ...uten } = utgRef.current
      endreUtg(uten)
      return
    }
    const t = trykkFra(p)
    endreLilla(t.lilla)
    setLøypefarge(t.løypefarge)
    setStrek(t.strek)
    setStrekgrupper(t.grupper)
    setStrekPerGruppe(t.perGruppe)
    setKartfilter(t.filter)
    setMaske(t.maske)
    setKartform(t.form)
    setSymboljustering(t.symboler)
    setNordlinjevalg(t.nordlinjer)
    setEgetFilter(false)
    lagreStrekvalg({ strek: t.strek, grupper: t.grupper, ...(t.perGruppe ? { perGruppe: t.perGruppe } : {}) })
    if (p.paatrykk && onPåtrykk && !sammePåtrykk(p.paatrykk, gjeldendePåtrykk)) {
      setVentetPåtrykk({ mål: p.paatrykk, fra: påtrykk })
      onPåtrykk(p.paatrykk)
    }
    endreUtg({ ...utgRef.current, aktiv: p.id, trykk: t })
    setFerdig(null)
    setFeil(null)
  }
  const [innskjema, setInnskjema] = useState<{ slag: 'ny' | 'navn'; tekst: string } | null>(null)
  const lagreInnskjema = () => {
    if (!innskjema || !innskjema.tekst.trim()) return
    if (innskjema.slag === 'ny') {
      endreUtg(medNyInnstilling(utgRef.current, innskjema.tekst, fellesTrykk, gjeldendePåtrykk))
    } else if (aktivInn) {
      const u = utgRef.current
      endreUtg({
        ...u,
        innstillinger: u.innstillinger.map((i) =>
          i.id === aktivInn.id ? { ...i, navn: ledigInnstillingsnavn(innskjema.tekst, u.innstillinger, i.id) } : i,
        ),
      })
    }
    setInnskjema(null)
  }
  const oppdaterInnstilling = () => {
    if (aktivInn) endreUtg(medOppdatertInnstilling(utgRef.current, aktivInn.id, fellesTrykk, gjeldendePåtrykk))
  }
  const slettInnstilling = () => {
    if (!aktivInn) return
    const brukes = Object.values(utg.utgaver).flat().filter((u) => u.innstilling === aktivInn.id).length
    const følge = brukes > 0 ? ` ${brukes === 1 ? 'Utgaven' : `De ${brukes} utgavene`} som bruker dem, følger da det som gjelder alle løypene.` : ''
    if (!window.confirm(`Slette innstillingene «${aktivInn.navn}»? Trykket som står nå, blir stående.${følge}`)) return
    endreUtg(utenInnstilling(utgRef.current, aktivInn.id))
  }
  /** Lar utgaven som er åpen, tegnes med lagrede innstillinger (eller det som gjelder alle, uten id). */
  const bindUtgave = (id: string) => {
    if (!aktivUtgave) return
    const { trykk: _, ...uten } = valgFor(aktiv)
    endreUtg(medEndretUtgave(utgRef.current, aktiv, { valg: uten, innstilling: id || undefined }))
    setFerdig(null)
  }

  // --- Tegning av scenen ------------------------------------------------------
  /** Kart-millimeter til piksler i scenen. */
  const px = (b: Boks) =>
    område
      ? {
          left: (b.minX - område.minX) * skala,
          top: (område.maxY - b.maxY) * skala,
          width: (b.maxX - b.minX) * skala,
          height: (b.maxY - b.minY) * skala,
        }
      : { left: 0, top: 0, width: 0, height: 0 }
  const bildeplass = visning ? px(visning.område) : null
  const arkplass = ark ? px(ark) : null
  /** Layoutlaget står med arket: der arket står nå, ikke der det stod da bildet ble tegnet. */
  const layoutplass =
    bildeplass && forskjøvet && arkplass && visning?.ark
      ? {
          ...bildeplass,
          left: bildeplass.left + arkplass.left - px(visning.ark).left,
          top: bildeplass.top + arkplass.top - px(visning.ark).top,
        }
      : bildeplass
  const utsnittplass = oppsett ? px(oppsett.utsnitt) : null
  const kant = skriverkant(visArk ? 1 : forstørrelse) * skala
  /** Feltene på det felles arket som vises, i millimeter på arket. */
  const arkfelt =
    visArk && fellesArk
      ? arkNøkler.map((n, k) => {
          const p = feltplass(fellesArk, k)
          const f = feltstørrelse(fellesArk, k)
          return { n, boks: { minX: p.x, minY: p.y, maxX: p.x + f.bredde, maxY: p.y + f.høyde } }
        })
      : []
  const arktittel = antallArk > 1 ? `ark ${arkNr + 1} av ${antallArk}` : 'hele arket'
  const helarkplass = visArk && fellesArk ? px({ minX: 0, minY: 0, maxX: fellesArk.bredde, maxY: fellesArk.høyde }) : null

  const status = (n: string): { tekst: string; passer: boolean } => {
    const o = oppsettFor(n)
    if (!o) return { tekst: 'Ingen poster', passer: false }
    const v = valgFor(n)
    return {
      tekst: `${målestokkTekst(v.målestokk)} · ${v.felt ? `rute ${mm(o.papir.bredde)}×${mm(o.papir.høyde)} mm` : v.papir === 'utsnitt' ? `${mm(o.papir.bredde)}×${mm(o.papir.høyde)} mm` : PAPIRNAVN[v.papir]}${fellesArk && v.egetArk ? ' · eget ark' : ''}${v.midt ? ' · flyttet' : ''}`,
      // Et dreid, speilvendt eller rundt kart har løypa et annet sted på arket.
      passer: sjekket(n, o).passer,
    }
  }

  /** Knappene zoomer om midten av det som synes, så arket ikke glir ut av ruta. */
  const zoomOmMidten = (neste: number) => {
    const før = zoomRef.current
    neste = Math.min(8, Math.max(0.5, neste))
    if (neste === før) return
    const flate = flateRef.current
    const scene = sceneRef.current
    if (flate && scene) {
      const x = flate.clientWidth / 2
      const y = flate.clientHeight / 2
      hjulankerRef.current = {
        fx: (x + flate.scrollLeft - scene.offsetLeft) / Math.max(1, scene.offsetWidth),
        fy: (y + flate.scrollTop - scene.offsetTop) / Math.max(1, scene.offsetHeight),
        x,
        y,
      }
    }
    zoomRef.current = neste
    setZoom(neste)
  }
  const zoomknapper = (
    <span className="utskrift-zoom" role="group" aria-label="Forstørrelse">
      <button onClick={() => zoomOmMidten(zoomRef.current / 1.5)} aria-label="Zoom ut" title="Zoom ut">
        −
      </button>
      <button onClick={() => setZoom(1)} aria-label="Tilpass til vinduet" title="Tilpass til vinduet">
        {Math.round(zoom * 100)} %
      </button>
      <button onClick={() => zoomOmMidten(zoomRef.current * 1.5)} aria-label="Zoom inn" title="Zoom inn">
        +
      </button>
    </span>
  )
  const lagknapp = (
    <button
      className="primar"
      onClick={() => void lag()}
      disabled={jobber || skalMed.length === 0}
      title={`Lag ${FORMATNAVN[filformat]} av løypene som er krysset av`}
    >
      {jobber
        ? `Lager ${FORMATNAVN[filformat]} …`
        : skalMed.length > 1
          ? `Lag ${FORMATNAVN[filformat]} (${skalMed.length})`
          : `Lag ${FORMATNAVN[filformat]}`}
    </button>
  )
  /** Hånda, eller midtknappen med hvilket verktøy som helst, flytter visningen. */
  const startPan = (flate: HTMLDivElement, cx: number, cy: number, pointerId?: number) => {
    if (panRef.current) return
    if (pointerId !== undefined) {
      try {
        flate.setPointerCapture?.(pointerId)
      } catch {
        // En peker som ikke lenger er nede, kan ikke fanges; draget går likevel.
      }
    }
    panRef.current = { x0: cx, y0: cy, sx: flate.scrollLeft, sy: flate.scrollTop }
    flate.classList.add('panorerer')
  }
  const begynnPan = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!(e.button === 1 || (e.button === 0 && panorerer))) return
    e.preventDefault()
    startPan(e.currentTarget, e.clientX, e.clientY, e.pointerId)
  }
  const pan = (e: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => {
    const p = panRef.current
    if (!p) return
    e.currentTarget.scrollLeft = p.sx - (e.clientX - p.x0)
    e.currentTarget.scrollTop = p.sy - (e.clientY - p.y0)
  }
  const sluttPan = (e: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => {
    if (!panRef.current) return
    panRef.current = null
    e.currentTarget.classList.remove('panorerer')
  }
  /** Hva forhåndsvisningen viser når løypene deler ark: hele arket, eller feltet til løypa alene. */
  const arkknapp = kanViseArk ? (
    <span className="utskrift-verktøy utskrift-visvalg" role="radiogroup" aria-label="Vis i forhåndsvisningen">
      <button
        role="radio"
        aria-checked={visArk}
        title="Hele arket med alle kartene, slik det blir i PDF-en"
        onClick={() => {
          setHelArk(true)
          velgHånd(true)
        }}
      >
        <LayoutGrid aria-hidden="true" />
        <span>Hele arket</span>
      </button>
      <button
        role="radio"
        aria-checked={!visArk}
        title={`Bare ${navnPå(aktiv)}, med kartet rundt ruta`}
        onClick={() => setHelArk(false)}
      >
        <span>{navnPå(aktiv)}</span>
      </button>
    </span>
  ) : null
  /**
   * Saksa står framme når utskriften legger til nordlinjer, som kan klippes:
   * tettere linjer, eller alle linjene når kartet er dreid for misvisningen.
   */
  const nordlinjeklipp = !raster && ((aktiveNordlinjer?.tetthet ?? 1) > 1 || rettingFor(aktiv) !== 0)
  const kanKlippe = nordlinjeklipp && !visArk
  const klipperNå = klipper && kanKlippe && !hånd
  const verktøyknapper = oppsett ? (
    <span className="utskrift-verktøy" role="radiogroup" aria-label="Verktøy i forhåndsvisningen">
      <button
        role="radio"
        aria-checked={hånd}
        aria-label="Panorer"
        title="Panorer: flytt visningen når det er zoomet inn (hold mellomrom eller bruk midtknappen for å panorere med et annet verktøy)"
        onClick={() => velgHånd(true)}
      >
        <Hand aria-hidden="true" />
      </button>
      <button
        role="radio"
        aria-checked={!hånd && !klipperNå && flytter === 'kart'}
        aria-label="Flytt kartet"
        title="Flytt kartet og løypa under layouten, som står fast på arket"
        onClick={() => velgDramodus('kart')}
      >
        <IkonFlyttIRamma aria-hidden="true" />
      </button>
      <button
        role="radio"
        aria-checked={!hånd && !klipperNå && !visArk && flytter === 'alt'}
        aria-label="Flytt alt"
        title={
          altKanFlyttes
            ? 'Flytt kartet, løypa og layouten sammen på arket — hele trykket'
            : 'Går ikke her: arket er et lagret utsnitt eller et felt på et felles ark'
        }
        disabled={!altKanFlyttes}
        onClick={() => velgDramodus('alt')}
      >
        <IkonFlyttRamma aria-hidden="true" />
      </button>
      {nordlinjeklipp && (
        <button
          role="radio"
          aria-checked={klipperNå}
          aria-label="Klipp i nordlinjene"
          title={
            kanKlippe
              ? 'Klipp i nordlinjene: dra over linjene der de går over tekst eller detaljer. Alt og et trykk tar bort et klipp.'
              : 'Velg løypa over forhåndsvisningen for å klippe i nordlinjene'
          }
          disabled={!kanKlippe}
          onClick={() => {
            setHånd(false)
            setKlipper(true)
          }}
        >
          <Scissors aria-hidden="true" />
        </button>
      )}
    </span>
  ) : null
  const flaten = (
    <div
      className={`utskrift-flate${zoom > 1 ? ' zoomet' : ''}${panorerer ? ' hånd' : ''}`}
      ref={flateRef}
      aria-label="Forhåndsvisning"
      onPointerEnter={() => (overFlataRef.current = true)}
      onPointerLeave={() => (overFlataRef.current = false)}
      onPointerDown={begynnPan}
      onMouseDown={(e) => {
        if (e.button !== 1) return
        e.preventDefault()
        startPan(e.currentTarget, e.clientX, e.clientY)
      }}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault()
      }}
      onPointerMove={pan}
      onMouseMove={pan}
      onPointerUp={sluttPan}
      onMouseUp={sluttPan}
      onPointerCancel={sluttPan}
    >
      {visArk && helarkplass ? (
        <div ref={sceneRef} className="utskrift-scene" style={{ width: scenebredde, height: scenehøyde }}>
          {bildeplass && <canvas ref={lerret} className="utskrift-bilde" style={bildeplass} />}
          <svg className="utskrift-ark" width={scenebredde} height={scenehøyde} aria-hidden="true">
            <rect className="utskrift-kant" {...rect(helarkplass)} />
            {kant > 2 && (
              <rect
                className="utskrift-skriverkant"
                x={helarkplass.left + kant}
                y={helarkplass.top + kant}
                width={Math.max(0, helarkplass.width - 2 * kant)}
                height={Math.max(0, helarkplass.height - 2 * kant)}
              />
            )}
          </svg>
          <div ref={feltkopiRef} className="utskrift-feltkopi" aria-hidden="true" />
          {/* Layouten på arket står over kartet som dras i et felt. */}
          {bildeplass && (
            <canvas ref={layoutlerret} className="utskrift-bilde" style={{ ...bildeplass, visibility: 'hidden' }} />
          )}
          {/* Et trykk på et felt åpner løypa som står der; med «Flytt kartet»
              dras kartet i feltet. */}
          {arkfelt.map(({ n, boks }) => (
            <button
              key={n}
              className={`utskrift-arkfelt${n === aktiv ? ' aktiv' : ''}${panorerer ? '' : ' drabar'}`}
              style={px(boks)}
              aria-label={`Vis ${navnPå(n)}`}
              aria-pressed={n === aktiv}
              title={panorerer ? (n === aktiv ? navnPå(n) : `Vis ${navnPå(n)}`) : `Dra for å flytte kartet i ${navnPå(n)}`}
              onPointerDown={(e) => {
                if (panorerer || e.button !== 0) return
                ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
                if (n !== aktiv) velgAktiv(n)
                begynnFeltdrag(n, px(boks), e.clientX, e.clientY)
              }}
              onPointerMove={(e) => {
                const d = feltdragRef.current
                if (d) draFelt(e.clientX - d.x0, e.clientY - d.y0)
              }}
              onPointerUp={slippFelt}
              onPointerCancel={() => {
                feltdragRef.current = null
                skjulFeltkopi()
              }}
              onClick={() => {
                // Etter et drag med hånda kommer et trykk også; det velger ikke.
                if (!panorerer && n !== aktiv) velgAktiv(n)
              }}
            />
          ))}
          {(tegner || !visning) && !visFeil && (
            <div className="utskrift-tegner" role="status">
              Tegner …
            </div>
          )}
        </div>
      ) : område && arkplass && utsnittplass ? (
        <div
          ref={sceneRef}
          style={{ width: scenebredde, height: scenehøyde }}
          className={`utskrift-scene${klipperNå && !panorerer ? ' klipper' : ''}`}
          onPointerDown={(e) => {
            if (klipperNå && !panorerer && e.button === 0) {
              ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
              begynnKlipp(e.clientX, e.clientY, e.altKey)
              return
            }
            if (!kanDra || panorerer || e.button !== 0) return
            ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
            begynnDrag(e.clientX, e.clientY)
          }}
          onPointerMove={(e) => {
            if (klippRef.current) return draKlipp(e.clientX, e.clientY)
            const d = dragRef.current
            if (d) dra(e.clientX - d.x0, e.clientY - d.y0)
          }}
          onPointerUp={() => (klippRef.current ? slippKlipp() : slipp())}
          onPointerCancel={() => {
            klippRef.current = null
            klippstiRef.current?.setAttribute('d', '')
            avsluttDrag()
          }}
          title={
            panorerer
              ? 'Dra for å flytte visningen'
              : klipperNå
                ? 'Dra over nordlinjene der de skal klippes; Alt og et trykk tar bort et klipp'
                : flytter === 'alt'
                ? 'Dra for å flytte kartet, løypa og layouten på arket'
                : 'Dra for å flytte kartet og løypa under layouten'
          }
        >
          {bildeplass && (
            <>
              <canvas ref={lerret} className="utskrift-bilde" style={bildeplass} />
              {/* Mens kartet dras under layouten: kartet flytter seg, layouten står. */}
              <canvas ref={kartlerret} className="utskrift-bilde" style={{ ...bildeplass, visibility: 'hidden' }} />
              <canvas ref={layoutlerret} className="utskrift-bilde" style={{ ...layoutplass, visibility: 'hidden' }} />
            </>
          )}
          <svg
            className="utskrift-ark"
            width={scenebredde}
            height={scenehøyde}
            aria-hidden="true"
          >
            <path
              className="utskrift-slør"
              fillRule="evenodd"
              d={`M0 0H${scenebredde}V${scenehøyde}H0Z M${arkplass.left} ${arkplass.top}h${arkplass.width}v${arkplass.height}h${-arkplass.width}Z`}
            />
            {(Math.abs(utsnittplass.width - arkplass.width) > 0.5 ||
              Math.abs(utsnittplass.height - arkplass.height) > 0.5) && (
              <path
                className="utskrift-blankt"
                fillRule="evenodd"
                d={`M${arkplass.left} ${arkplass.top}h${arkplass.width}v${arkplass.height}h${-arkplass.width}Z M${utsnittplass.left} ${utsnittplass.top}h${utsnittplass.width}v${utsnittplass.height}h${-utsnittplass.width}Z`}
              />
            )}
            <rect className="utskrift-kant" {...rect(arkplass)} />
            {kant > 2 && (
              <rect
                className="utskrift-skriverkant"
                x={arkplass.left + kant}
                y={arkplass.top + kant}
                width={Math.max(0, arkplass.width - 2 * kant)}
                height={Math.max(0, arkplass.height - 2 * kant)}
              />
            )}
            {klipperNå &&
              (aktiveNordlinjer?.klipp ?? []).map((k, i) => (
                <path key={i} className="nordlinjeklipp" d={klippsti(k.punkter)} strokeWidth={Math.max(2, k.bredde * skala)} />
              ))}
            <path ref={klippstiRef} className="nordlinjeklipp ny" d="" strokeWidth={Math.max(2, klippbredde() * skala)} />
          </svg>
          {(tegner || !visning) && !visFeil && (
            <div className="utskrift-tegner" role="status">
              Tegner …
            </div>
          )}
        </div>
      ) : (
        <p className="utskrift-tom">Det er ingen poster å skrive ut i {navnPå(aktiv)}.</p>
      )}
      {visFeil && (
        <p className="feil utskrift-visfeil" role="alert">
          {visFeil}
        </p>
      )}
    </div>

  )
  const justerte = fargejustering ? Object.keys(fargejustering).length : 0
  const fargesammendrag =
    kartfarger && kartfarger.length > 0
      ? justerte > 0
        ? `${justerte} justert`
        : 'Som i kartfila'
      : undefined
  // Radene i lista tegnes bare på nytt når noe i dem er endret, så de får faste
  // funksjoner som slår opp det som gjelder når de blir trykket på.
  radRef.current = { veksleValgt, velgAktiv, veksleVariant, velgVariant }
  const rad = (n: string, innrykk = false) => {
    const s = status(n)
    const u = utgaveFor(utg, n)
    return (
      <Løyperad
        key={n}
        n={n}
        navn={navnPå(n)}
        utgavenavn={u?.navn}
        innrykk={innrykk || Boolean(u)}
        tekst={s.tekst}
        passer={s.passer}
        valgt={valgte.has(n)}
        aktiv={n === aktiv}
        låst={jobber}
        onVeksle={radVeksle}
        onVelg={radVelg}
      />
    )
  }
  /** Om nøkkelen står i lista nå: dragene og sidene bare når løypene skrives ut slik. */
  const vises = (n: string) => {
    if (n === aktiv) return true
    if (dragsideFor(n) !== null) return dragPåSider
    return !erDrag(delNøkkel(n).basis) || dragHverForSeg || Boolean(utgaveFor(utg, n))
  }
  const kodeFor = (postId: string) => {
    const c = event.controls.find((x) => x.id === postId)
    return c?.kind === 'start' ? 'start' : (c?.code ?? '?')
  }
  /** En gaflet løype: én rad i lista, med valget av variantene under seg. */
  const gruppe = (g: Gaflingsgruppedata) => {
    const { løype } = g
    const koder = variantvalg(g)
    const her = aktivRef.løypeId === løype.id
    const aktivKart = her && aktivRef.variant ? g.kart.get(aktivRef.variant) : undefined
    const slag = new Map<string, string>()
    for (const kart of g.kart.values()) {
      for (const k of kart) if (!slag.has(k.id) && vises(k.n)) slag.set(k.id, k.n)
    }
    return (
      <Gaflingsgruppe
        key={løype.id}
        løypeId={løype.id}
        navn={løype.name}
        varianter={g.varianter}
        steder={g.steder}
        kodeFor={kodeFor}
        valgte={koder}
        aktiv={her}
        aktivVariant={her ? aktivRef.variant : null}
        ikkePasser={[...g.kart.values()].flat().filter((k) => valgte.has(k.n) && !status(k.n).passer).length}
        statusFor={(kode) => {
          const kart = g.kart.get(kode)!
          const med = kart.filter((k) => valgte.has(k.n))
          const alle = (med.length > 0 ? med : kart.slice(0, 1)).map((k) => status(k.n))
          return alle.find((s) => !s.passer) ?? alle[0]!
        }}
        kart={
          slag.size < 2
            ? []
            : [...slag].map(([id, første]) => {
                const hos = kartMed(g, id)
                const n = aktivKart?.find((k) => k.id === id)?.n ?? hos[0] ?? første
                const med = hos.filter((x) => valgte.has(x)).length
                const s = status(n)
                const { variant: kode, løypeId: lid } = parseNøkkel(n)
                const hele = navnPå(nøkkel(lid, null, kode))
                return {
                  id,
                  // Navnet uten løypa og varianten foran: «Drag 2», «Del 1 · 1:7 500».
                  navn: navnPå(n).slice(hele.length).replace(/^ [–·] /, '') || 'Hele løypa',
                  tekst: hos.length < koder.size ? `${s.tekst} · bare ${hos.length} av variantene` : s.tekst,
                  passer: s.passer,
                  valgt: med === 0 ? ('ingen' as const) : med === hos.length ? ('alle' as const) : ('noen' as const),
                  aktiv: n === aktiv,
                }
              })
        }
        låst={jobber}
        løpere={
          onLøperliste && (
            <Gaflingsløpere
              antall={løperlister?.[løype.id]?.length ?? 0}
              medKart={løperkart(g).length}
              navnetStår={harLøpertekst(objekterIVisningen(event.objekter ?? [], løype.id, null))}
              onÅpne={() => onLøperliste(løype.id)}
            />
          )
        }
        onVarianter={settVarianter}
        onVeksle={variantVeksle}
        onVelg={variantVelg}
        onKart={veksleKart}
        onVelgKart={(_, id) => velgAktiv(aktivKart?.find((k) => k.id === id)?.n ?? kartMed(g, id)[0]!)}
        oversikt={<ul className="utskrift-løyper">{g.oversikt.map((n) => rad(n))}</ul>}
      />
    )
  }
  const panelTopp = (
    <>
      <section className="utskrift-bolk">
        <h2>Løyper</h2>
        <ul className="utskrift-løyper" data-omvisning="utgaver">
          {nøkler.map((n) => {
            const { løypeId: id } = parseNøkkel(n)
            const g = id === null ? undefined : grupper.get(id)
            // Hele den gaflede løypa står der den første nøkkelen dens er.
            if (g) return n === g.oversikt[0] ? gruppe(g) : null
            return vises(n) ? rad(n, erDrag(delNøkkel(n).basis)) : null
          })}
        </ul>
        {dragløyper.length > 0 && (
          <div className="arkdeling" data-omvisning="dragoppsett">
            <Valgknapper<Dragoppsett>
              navn={dragløyper.length > 1 ? 'Intervalløypene skrives ut med' : 'Intervalløypa skrives ut med'}
              verdi={dragoppsett}
              valg={[
                ['hel', 'Alle dragene på ett kart'],
                ['drag', 'Hvert drag for seg'],
                // Sidene er utgaver, og de lagres på arrangementet.
                ...(onUtgaver ? ([['sider', 'Dragene fordelt på sider']] as [Dragoppsett, string][]) : []),
              ]}
              onChange={(v) => !jobber && velgDragoppsett(v)}
            />
            {dragPåSider && fordelesFor && (
              <Dragsider
                navn={navnPå(fordelesFor)}
                drag={dragoversikt(
                  event,
                  event.courses.find((l) => l.id === parseNøkkel(fordelesFor).løypeId)!,
                  parseNøkkel(fordelesFor).variant,
                )}
                fordeling={dragfordeling(utg, fordelesFor, dragene(fordelesFor).length) ?? []}
                flereVarianter={søsken.length > 1}
                bareVarianten={bareVarianten}
                onBareVarianten={setBareVarianten}
                onSide={settDragside}
                låst={jobber}
              />
            )}
          </div>
        )}
        <div className="knapperad">
          <button
            className="liten"
            disabled={jobber}
            onClick={() => setValgte(new Set(alleLøypene))}
          >
            Alle løyper
          </button>
          <button className="liten" disabled={jobber} onClick={() => setValgte(new Set([aktiv]))}>
            Bare {navnPå(aktiv)}
          </button>
          {utgavenavn(utg).map((navn) => (
            <button
              key={navn}
              className="liten"
              disabled={jobber}
              title={`Kryss av utgaven «${navn}» av hver løype som har den, og ingenting annet`}
              onClick={() => {
                setValgte(new Set(nøkler.filter((n) => utgaveFor(utg, n)?.navn === navn)))
                setFerdig(null)
              }}
            >
              Alle «{navn}»
            </button>
          ))}
        </div>
        {onUtgaver &&
          (utgaveskjema && utgaveskjema.slag !== 'navn' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                lagreUtgaveskjema()
              }}
            >
              <div className="felt">
                <label htmlFor="utskrift-utgavenavn">
                  {utgaveskjema.slag === 'flere'
                    ? `Navn på den nye utgaven av de ${avkryssedeLøyper.length} avkryssede løypene`
                    : `Navn på den nye utgaven av ${navnPå(aktivBasis)}`}
                </label>
                <input
                  id="utskrift-utgavenavn"
                  type="text"
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  value={utgaveskjema.tekst}
                  onChange={(e) => setUtgaveskjema({ ...utgaveskjema, tekst: e.target.value })}
                />
              </div>
              <div className="knapperad">
                <button type="submit" className="primar" disabled={!utgaveskjema.tekst.trim()}>
                  Lag utgaven
                </button>
                <button type="button" onClick={() => setUtgaveskjema(null)}>
                  Avbryt
                </button>
              </div>
              <p className="hjelp">
                Utgaven begynner som arket står nå. Sett så målestokk, ark og plassering for den — løypa
                beholder sitt.
              </p>
            </form>
          ) : (
            <div className="knapperad utskrift-nyutgave">
              <button
                disabled={jobber}
                title="Et ark til for samme løype, med sin egen målestokk og plassering — som 1:7 500 ved siden av 1:10 000"
                onClick={() =>
                  setUtgaveskjema({
                    slag: 'ny',
                    tekst: ledigUtgavenavn('Utgave 2', utg.utgaver[aktivBasis] ?? []),
                  })
                }
              >
                <Plus aria-hidden="true" />
                Ny utgave av {navnPå(aktivBasis)} …
              </button>
              {avkryssedeLøyper.length > 1 && (
                <button
                  disabled={jobber}
                  title="En utgave med samme navn for hver av løypene som er krysset av"
                  onClick={() => setUtgaveskjema({ slag: 'flere', tekst: 'Utgave 2' })}
                >
                  … av de avkryssede ({avkryssedeLøyper.length})
                </button>
              )}
            </div>
          ))}
      </section>

      <section className="utskrift-bolk" data-omvisning="arkdeling">
        <h2>Løyper per ark</h2>
        <Arkdeling
          samle={samle}
          onSamle={endreSamle}
          retningFor={retningFor}
          oppsett={arkoppsett}
          vindusoppsett={vindusoppsett}
          fellesArk={fellesArk}
          felt={felt}
          løyper={iRekkefølge}
          navnPå={navnPå}
          harEgetArk={egetArkFor}
          onEgetArk={(n, eget) => endre(n, { egetArk: eget ? true : undefined })}
          kanFlere={alleLøypene.length > 1}
          onAlle={() => setValgte(new Set(alleLøypene))}
          låst={jobber}
        />
      </section>

      <section className="utskrift-bolk">
        <h2>{iFelt ? 'Målestokk' : 'Ark og målestokk'} · {navnPå(aktiv)}</h2>
        {aktivUtgave &&
          (utgaveskjema?.slag === 'navn' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                lagreUtgaveskjema()
              }}
            >
              <div className="felt">
                <label htmlFor="utskrift-utgavenavn">Nytt navn på utgaven</label>
                <input
                  id="utskrift-utgavenavn"
                  type="text"
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  value={utgaveskjema.tekst}
                  onChange={(e) => setUtgaveskjema({ ...utgaveskjema, tekst: e.target.value })}
                />
              </div>
              <div className="knapperad">
                <button type="submit" className="primar" disabled={!utgaveskjema.tekst.trim()}>
                  Gi navn
                </button>
                <button type="button" onClick={() => setUtgaveskjema(null)}>
                  Avbryt
                </button>
              </div>
            </form>
          ) : (
            <p className="hjelp">
              En utgave av {navnPå(aktivBasis)}, med sitt eget ark. Løypefila og den stiplede rammen i
              kartet følger fortsatt løypas eget ark.{' '}
              <button
                type="button"
                className="liten"
                disabled={jobber}
                onClick={() => setUtgaveskjema({ slag: 'navn', tekst: aktivUtgave.navn })}
              >
                Gi nytt navn …
              </button>{' '}
              <button type="button" className="liten fare" disabled={jobber} onClick={slettUtgave}>
                Slett utgaven
              </button>
            </p>
          ))}
        <div className="felt-par">
        {!iFelt && (
          <div className="felt">
            <label htmlFor="utskrift-papir">Ark</label>
            <select
              id="utskrift-papir"
              value={valg.papir}
              disabled={jobber}
              onChange={(e) => endre(aktiv, { papir: e.target.value as Papirvalg, midt: undefined, lagtVed: undefined, layoutFlytt: undefined })}
            >
              {papirer.map((p) => (
                <option key={p} value={p}>
                  {PAPIRNAVN[p]}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="felt">
          <label htmlFor="utskrift-målestokk">Målestokk</label>
          <select
            id="utskrift-målestokk"
            value={egenMålestokk ? 'egen' : valg.målestokk}
            disabled={jobber}
            onChange={(e) => {
              if (e.target.value === 'egen') return setSkriverEgen(aktiv)
              setSkriverEgen(null)
              endreMålestokk(aktiv, Number(e.target.value))
            }}
          >
            {målestokker.map((m) => (
              <option key={m} value={m}>
                {målestokkTekst(m)}
                {m === paatrykk.kartmålestokk ? ' — kartets egen' : ''}
              </option>
            ))}
            <option value="egen">Egen målestokk …</option>
          </select>
        </div>
        </div>
        {egenMålestokk && (
          <EgenMålestokk
            key={aktiv}
            verdi={valg.målestokk}
            disabled={jobber}
            onEndre={(m) => endreMålestokk(aktiv, m)}
          />
        )}

        {oppsett ? (
          <p className={sjekket(aktiv, oppsett).passer ? 'hjelp' : 'advarsel'} role="status">
            {iFelt ? 'Ruta' : 'Arket'} blir {mm(oppsett.papir.bredde)} × {mm(oppsett.papir.høyde)} mm.{' '}
            {sjekket(aktiv, oppsett).passer
              ? valg.papir === 'utsnitt' && !valg.midt && !iFelt
                ? 'Det er laget akkurat stort nok til løypa.'
                : 'Løypa får plass.'
              : plassmelding(sjekket(aktiv, oppsett), valg.målestokk, iFelt)}
          </p>
        ) : (
          <p className="advarsel" role="status">
            Det er ingen poster å skrive ut.
          </p>
        )}
        {(forslag || andreSomIkkePasser.length > 0) && (
          <div className="knapperad">
            {forslag && (
              <button disabled={jobber} onClick={() => tilpassMålestokk([aktiv])}>
                {forslag.målestokk === valg.målestokk
                  ? `Midtstill løypa ${iFelt ? 'i ruta' : 'på arket'}`
                  : `Bruk ${målestokkTekst(forslag.målestokk)} — den største som får plass`}
              </button>
            )}
            {andreSomIkkePasser.length > 0 && (
              <button
                disabled={jobber}
                onClick={() => tilpassMålestokk([...(forslag ? [aktiv] : []), ...andreSomIkkePasser])}
              >
                Tilpass målestokken for alle som ikke får plass (
                {andreSomIkkePasser.length + (forslag ? 1 : 0)})
              </button>
            )}
          </div>
        )}

      </section>

      {oppsett && (
        <section className="utskrift-bolk">
          <Foldbolk
            nøkkel="utskrift.plassering"
            tittel={`Plassering · ${navnPå(aktiv)}`}
            sammendrag={valg.midt || layoutFlyttFor(utskriftEvent, valg) ? 'Flyttet' : 'Dra i forhåndsvisningen'}
            overskrift=""
          >
            {altKanFlyttes && (
              <div className="valgknapper utskrift-dra" role="radiogroup" aria-label="Det som flyttes">
                <span className="valgknapper-navn">Flytt</span>
                <button role="radio" aria-checked={!hånd && dramodus === 'kart'} onClick={() => velgDramodus('kart')}>
                  Bare kartet
                </button>
                <button role="radio" aria-checked={!hånd && dramodus === 'alt'} onClick={() => velgDramodus('alt')}>
                  Alt
                </button>
              </div>
            )}
            <p className="hjelp">
              {flytter === 'alt'
                ? 'Dra i forhåndsvisningen for å flytte kartet, løypa og layouten sammen på arket — hele trykket.'
                : 'Dra i forhåndsvisningen for å flytte kartet og løypa under layouten, som står fast på arket.'}
              {valg.midt && !onLagreUtsnitt && !aktivUtgave && ' Plasseringen huskes i denne nettleseren; lagre den i løypefila fra løypeleggeren.'}
            </p>
            <div className="utskrift-flytt" role="group" aria-label={flytter === 'alt' ? 'Flytt alt' : 'Flytt kartet'}>
              {(
                [
                  [ArrowLeft, 'til venstre', -1, 0],
                  [ArrowUp, 'opp', 0, 1],
                  [ArrowDown, 'ned', 0, -1],
                  [ArrowRight, 'til høyre', 1, 0],
                ] as const
              ).map(([Pil, retning, x, y]) => [Pil, `${flytter === 'alt' ? 'Flytt alt' : 'Flytt kartet'} ${retning}`, x, y] as const)
              .map(([Pil, navn, x, y]) => (
                <button
                  key={navn}
                  aria-label={navn}
                  title={navn}
                  disabled={jobber}
                  // Ti millimeter på arket.
                  onClick={() => flytt((x * 10) / forstørrelse, (y * 10) / forstørrelse)}
                >
                  <Pil aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="knapperad">
              {!iFelt && !aktivUtgave && plassering}
              {valg.midt && (
                <button disabled={jobber} onClick={() => endre(aktiv, { midt: undefined, lagtVed: undefined, layoutFlytt: undefined })}>
                  Tilbake til midten
                </button>
              )}
              {layoutFlyttFor(utskriftEvent, valg) && (
                <button
                  disabled={jobber}
                  title="Layouten tilbake på sin plass på arket; kartet og løypa blir stående"
                  onClick={() => endre(aktiv, { layoutFlytt: { x: 0, y: 0 } })}
                >
                  Layouten tilbake på arket
                </button>
              )}
              {kanIFila && (valg.midt || valg.layoutFlytt || valg.papir !== 'fil') && (
                <button disabled={jobber} onClick={() => lagreUtsnitt([aktiv])}>
                  Lagre arket i løypefila
                </button>
              )}
              {kanIFila && skalMed.filter((n) => !delNøkkel(n).utgave).length > 1 && (
                <button disabled={jobber} onClick={() => lagreUtsnitt(skalMed)}>
                  Lagre arkene til alle avkryssede ({skalMed.filter((n) => !delNøkkel(n).utgave).length})
                </button>
              )}
              {kanIFila && valg.papir === 'fil' && !valg.midt && (
                <button disabled={jobber} onClick={fjernUtsnitt}>
                  Fjern det lagrede utsnittet
                </button>
              )}
              {skalMed.length > 1 && (
                <button disabled={jobber} onClick={brukPåAlle}>
                  Samme ark og plassering på alle
                </button>
              )}
            </div>
          </Foldbolk>
        </section>
      )}
    </>
  )
  /** Trykket, symbolene, treningskart og fargene får venstre rute på bred skjerm. */
  const iVenstre = Boolean(innebygd && !sammen && !panelUnder && arbeidslinjeMål && onArbeidsvisning)
  const harTreningskart = !skjulTreningskart || treningskartIBruk
  const harSymboler = Boolean(!raster && motor?.kartsymboler && kartsymboler && kartsymboler.length > 0)
  const harFarger = Boolean(!raster && motor?.kartfarger)
  const tilgjengelig = (v: Arbeidsvisning) =>
    v === 'layout' || v === 'trykk' || (v === 'treningskart' ? harTreningskart : harFarger)
  // Et kart uten farger (eller treningskart som er valgt bort) gir layouten igjen.
  useEffect(() => {
    // Først når motoren er klar: før den er det, vet vi ikke om kartet har farger.
    if (iVenstre && motor && !tilgjengelig(arbeidsvisning)) onArbeidsvisning?.('layout')
  })
  const visIVenstre = (v: Arbeidsvisning) => {
    if (v === 'treningskart' && !visTreningskart) onTreningskart?.(true)
    onArbeidsvisning?.(v)
  }
  /** Bolkene som bare gjelder trykket: i sidespalta, eller i venstre rute når den viser dem (`arbeidsvisning`). */
  const trykkbolk = (
      <section className="utskrift-bolk">
        <Foldbolk
          nøkkel="utskrift.trykk"
          tittel="Trykk"
          sammendrag={aktivInn ? aktivInn.navn : strekAktiv ? 'Tynnere streker' : 'Som kartet'}
          overskrift=""
          åpen={iVenstre}
        >
        {onUtgaver && (
          <div data-omvisning="utskriftsinnstillinger">
            <div className="felt">
              <label htmlFor="utskrift-innstillinger">Lagrede innstillinger</label>
              <select
                id="utskrift-innstillinger"
                value={aktivInn?.id ?? ''}
                disabled={jobber}
                onChange={(e) => {
                  setInnskjema(null)
                  brukInnstilling(e.target.value)
                }}
              >
                <option value="">Ikke lagret</option>
                {utg.innstillinger.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.navn}
                  </option>
                ))}
              </select>
            </div>
            {innskjema ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  lagreInnskjema()
                }}
              >
                <div className="felt">
                  <label htmlFor="utskrift-innstillingsnavn">
                    {innskjema.slag === 'ny' ? 'Navn på de nye innstillingene' : `Nytt navn på «${aktivInn?.navn ?? ''}»`}
                  </label>
                  <input
                    id="utskrift-innstillingsnavn"
                    type="text"
                    autoFocus
                    onFocus={(e) => e.target.select()}
                    value={innskjema.tekst}
                    onChange={(e) => setInnskjema({ ...innskjema, tekst: e.target.value })}
                  />
                </div>
                <div className="knapperad">
                  <button type="submit" className="primar" disabled={!innskjema.tekst.trim()}>
                    {innskjema.slag === 'ny' ? 'Lagre innstillingene' : 'Gi navn'}
                  </button>
                  <button type="button" onClick={() => setInnskjema(null)}>
                    Avbryt
                  </button>
                </div>
              </form>
            ) : (
              <div className="knapperad">
                {innEndret && (
                  <button
                    className="liten"
                    disabled={jobber}
                    title={`Lagre trykket og kartpåtrykket som står nå, i «${aktivInn?.navn ?? ''}»`}
                    onClick={oppdaterInnstilling}
                  >
                    Oppdater «{aktivInn?.navn}»
                  </button>
                )}
                <button
                  className="liten"
                  disabled={jobber}
                  title="Lagre trykket og kartpåtrykket som står nå, under et nytt navn"
                  onClick={() =>
                    setInnskjema({
                      slag: 'ny',
                      tekst: ledigInnstillingsnavn(strekAktiv ? 'Tynne streker' : 'Innstillinger', utg.innstillinger),
                    })
                  }
                >
                  Lagre som nye …
                </button>
                {aktivInn && (
                  <button
                    className="liten"
                    disabled={jobber}
                    onClick={() => setInnskjema({ slag: 'navn', tekst: aktivInn.navn })}
                  >
                    Gi nytt navn …
                  </button>
                )}
                {aktivInn && (
                  <button className="liten fare" disabled={jobber} onClick={slettInnstilling}>
                    Slett
                  </button>
                )}
              </div>
            )}
            {innEndret && (
              <p className="hjelp" role="status">
                Endret siden «{aktivInn?.navn}» ble lagret. Endringene gjelder utskriften, og lagres
                ikke i innstillingene før du trykker «Oppdater».
              </p>
            )}
          </div>
        )}
        {aktivUtgave ? (
          <div className="felt">
            <label htmlFor="utskrift-trykk-gjelder">{aktivUtgave.navn} tegnes med</label>
            <select
              id="utskrift-trykk-gjelder"
              value={egetTrykk ? 'eget' : (bundet?.id ?? '')}
              disabled={jobber}
              onChange={(e) => {
                // Eget trykk starter med det utgaven har nå, så ingenting
                // endres før man velger noe nytt.
                if (e.target.value === 'eget') settEgetTrykk(aktivtTrykk)
                else bindUtgave(e.target.value)
              }}
            >
              <option value="">Det som gjelder alle løypene</option>
              {utg.innstillinger.map((p) => (
                <option key={p.id} value={p.id}>
                  Innstillingene «{p.navn}»
                </option>
              ))}
              {aktivLøypeObj && <option value="eget">Sitt eget trykk</option>}
            </select>
          </div>
        ) : (
          aktivLøypeObj && (
            <div className="felt">
              <label htmlFor="utskrift-trykk-gjelder">Gjelder</label>
              <select
                id="utskrift-trykk-gjelder"
                value={egetTrykk ? 'løype' : 'alle'}
                disabled={jobber}
                onChange={(e) =>
                  // Løypa starter med det som gjelder de andre, så ingenting
                  // endres før man velger noe nytt.
                  settEgetTrykk(e.target.value === 'løype' ? fellesTrykk : undefined)
                }
              >
                <option value="alle">Alle løyper</option>
                <option value="løype">Bare {aktivLøypeObj.name}</option>
              </select>
            </div>
          )
        )}
        {bundet ? (
          <p className="hjelp">
            Utgaven tegnes med trykket og kartpåtrykket i «{bundet.navn}», uten at noe endres for de
            andre. Vil du endre dem, velger du «{bundet.navn}» under «Lagrede innstillinger», endrer
            og trykker «Oppdater».
          </p>
        ) : (
          egetTrykk && (
            <p className="hjelp">
              {aktivUtgave ? navnPå(aktiv) : aktivLøypeObj?.name} har sitt eget trykk. Velg «
              {aktivUtgave ? 'Det som gjelder alle løypene' : 'Alle løyper'}» for å la den følge de
              andre igjen.
            </p>
          )
        )}
        <fieldset className="utskrift-låsbar" disabled={Boolean(bundet)}>
        <div className="felt">
          <label htmlFor="utskrift-lilla">Løypepåtrykket</label>
          <select
            id="utskrift-lilla"
            value={aktivtTrykk.lilla}
            disabled={jobber}
            onChange={(e) => endreTrykk({ lilla: e.target.value as Lilla })}
          >
            {LILLA.map((l) => (
              <option key={l.verdi} value={l.verdi}>
                {l.navn}
              </option>
            ))}
          </select>
        </div>
        <p className="hjelp">{lillaValg.hjelp}</p>
        <Løypefargevalg
          key={aktiv}
          farge={rensLøypefarge(aktivtTrykk.løypefarge)}
          disabled={jobber}
          onEndre={(f) => endreTrykk({ løypefarge: f })}
        />

        {strekvalg.length > 0 && (
          <>
            <div className="felt">
              <label htmlFor="utskrift-strek">Strektykkelse</label>
              <select
                id="utskrift-strek"
                value={strekAktiv ? String(aktivStrek) : ''}
                disabled={jobber}
                onChange={(e) => endreStrek(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">
                  Ren forstørrelse ({Math.round(forstørrelse * 100)} %) — som kartnormen
                </option>
                {strekvalg.map((v) => (
                  <option key={v} value={v}>
                    Tynnere: {strekTekst(v, paatrykk.kartmålestokk)}
                  </option>
                ))}
              </select>
            </div>
            {strekAktiv ? (
              <fieldset className="strekgrupper" disabled={jobber}>
                <legend>Tynn strekene i</legend>
                {STREKGRUPPER.map((g) => {
                  const på = aktiveGrupper.includes(g.gruppe)
                  const egen = aktivtTrykk.perGruppe?.[g.gruppe]
                  const verdi = Math.min(gliderMaks, Math.max(gliderMin, egen ?? aktivStrek ?? gliderMaks))
                  return (
                    <div key={g.gruppe} className="strekgruppe">
                      <label className="avkryss">
                        <input
                          type="checkbox"
                          checked={på}
                          onChange={(e) => veksleGruppe(g.gruppe, e.target.checked)}
                        />
                        <span>{g.navn}</span>
                      </label>
                      {på && (
                        <div className="strekglider">
                          <input
                            type="range"
                            aria-label={`Strektykkelse ${g.hundre}xx`}
                            min={gliderMin}
                            max={gliderMaks}
                            step={0.05}
                            value={verdi}
                            onChange={(e) => endreGruppestrek(g.gruppe, Number(e.target.value))}
                          />
                          <span className={egen !== undefined ? 'strekverdi egen' : 'strekverdi'}>
                            {Math.round(verdi * 100)} %
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
                <p className="hjelp">
                  Gliderne setter tykkelsen for hver gruppe, i forhold til hvordan kartet er
                  tegnet ({Math.round(gliderMaks * 100)} % er ren forstørrelse). Valget over
                  setter alle gruppene likt igjen. Bare selve linja blir tynnere. Punktsymboler,
                  flater, veier og løypepåtrykket står i full forstørrelse.
                </p>
              </fieldset>
            ) : (
              <p className="hjelp">
                Kartet er tegnet for {målestokkTekst(paatrykk.kartmålestokk)} og blir
                forstørret {Math.round(forstørrelse * 100)} %. Med tynnere streker blir
                kurver og grenser mindre dominerende, og kartet får mer luft.
              </p>
            )}
          </>
        )}
        {onKartpåtrykk && !(iVenstre && kartpåtrykk) && (
          <>
            <div className="knapperad">
              <button disabled={jobber} onClick={onKartpåtrykk}>
                Kartpåtrykk …
              </button>
            </div>
            <p className="hjelp">
              Symbolstørrelse, kartnorm, strekbredde og ringer, for alle løypene eller én om gangen.
            </p>
          </>
        )}
        </fieldset>
        </Foldbolk>
      </section>
  )
  const treningsbolk = harTreningskart ? (
      <section className="utskrift-bolk treningskart" data-omvisning="treningskart">
        {onTreningskart && !treningskartIBruk && !iVenstre ? (
          <h2 className="foldbolk-tittel">
            <button
              className="foldbolk-knapp"
              aria-expanded={visTreningskart}
              aria-controls="utskrift-treningskart"
              onClick={() => onTreningskart(!visTreningskart)}
            >
              {visTreningskart ? (
                <ChevronDown aria-hidden="true" className="foldbolk-pil" />
              ) : (
                <ChevronRight aria-hidden="true" className="foldbolk-pil" />
              )}
              <span>Treningskart</span>
              {!visTreningskart && <small className="foldbolk-sammendrag">Kurvekart, golf, korridor …</small>}
            </button>
          </h2>
        ) : (
          <h2>Treningskart</h2>
        )}
        <div id="utskrift-treningskart" hidden={!visTreningskart}>
      {visTreningskart && (
        <>
          <p className="hjelp">
            {bundet
              ? `Følger innstillingene «${bundet.navn}».`
              : aktivLøypeObj
                ? egetTrykk
                  ? `Gjelder bare ${aktivUtgave ? navnPå(aktiv) : aktivLøypeObj.name} — valget øverst under «Trykk» bestemmer.`
                  : 'Gjelder alle løypene — valget øverst under «Trykk» bestemmer.'
                : 'Kart til teknikktrening: dekk deler av kartet, ta bort innhold, eller ta bort nord.'}
          </p>

          <fieldset className="utskrift-låsbar" disabled={Boolean(bundet)}>
          <div className="treningsgruppe" data-omvisning="maskering">
            <h3 id="utskrift-maske-tittel">Maskering</h3>
            <div className="brikker" role="group" aria-labelledby="utskrift-maske-tittel">
              <button
                type="button"
                aria-pressed={!aktivMaske}
                disabled={jobber}
                onClick={() => endreMaske(undefined)}
              >
                Ingen
              </button>
              {MASKER.map((m) => (
                <button
                  key={m.slag}
                  type="button"
                  aria-pressed={aktivMaske?.slag === m.slag}
                  disabled={jobber}
                  title={m.hjelp}
                  onClick={() => endreMaske(aktivMaske?.slag === m.slag ? undefined : { slag: m.slag })}
                >
                  {m.navn.split(' (')[0]}
                </button>
              ))}
            </div>
            {aktivMaske ? (
              <fieldset className="strekgrupper" disabled={jobber}>
                <p className="hjelp">
                  {MASKER.find((m) => m.slag === aktivMaske.slag)?.hjelp}
                  {aktivMaske.slag !== 'linje' ? ' Avstandene er meter i terrenget.' : ''}
                </p>
              {(aktivMaske.slag === 'golf' || aktivMaske.slag === 'smultring') && (
                <div className="strekglider">
                  <span className="glider-navn">Radius rundt posten</span>
                  <input
                    type="range"
                    aria-label="Radius rundt posten"
                    min={20}
                    max={aktivMaske.slag === 'golf' ? 300 : 200}
                    step={5}
                    value={aktivMaske.radius ?? 0}
                    onChange={(e) => endreMaske({ ...aktivMaske, radius: Number(e.target.value) })}
                  />
                  <span className="strekverdi">{Math.round(aktivMaske.radius ?? 0)} m</span>
                </div>
              )}
              {aktivMaske.slag === 'form' && (
                <>
                  <div className="felt">
                    <label htmlFor="utskrift-maskeform">Form</label>
                    <select
                      id="utskrift-maskeform"
                      value={aktivMaske.form ?? 'juletre'}
                      onChange={(e) => {
                        if (e.target.value === 'svg') {
                          if (aktivMaske.omriss) endreMaske({ ...aktivMaske, form: 'svg' })
                          else svgFormRef.current?.click()
                          return
                        }
                        const { omriss: _o, filnavn: _f, ...uten } = aktivMaske
                        endreMaske({ ...uten, form: e.target.value as Teknikkmaske['form'] })
                      }}
                    >
                      {FORMER.map((f) => (
                        <option key={f.form} value={f.form}>
                          {f.navn}
                        </option>
                      ))}
                      <option value="svg">{aktivMaske.filnavn ? `SVG: ${aktivMaske.filnavn}` : 'Egen SVG-fil …'}</option>
                    </select>
                  </div>
                  <div className="knapperad">
                    <button type="button" className="liten" onClick={() => svgFormRef.current?.click()}>
                      Last inn SVG …
                    </button>
                    <input
                      ref={svgFormRef}
                      type="file"
                      accept=".svg,image/svg+xml"
                      hidden
                      onChange={async (e) => {
                        const fil = e.target.files?.[0]
                        e.target.value = ''
                        if (!fil) return
                        try {
                          const omriss = omrissFraSvg(await fil.text())
                          setSvgFeil(null)
                          endreMaske({ ...aktivMaske, form: 'svg', omriss, filnavn: fil.name })
                        } catch (feil) {
                          setSvgFeil(feil instanceof Error ? feil.message : 'Kunne ikke lese SVG-fila.')
                        }
                      }}
                    />
                  </div>
                  {svgFeil && <p className="feil">{svgFeil}</p>}
                  <div className="strekglider">
                    <span className="glider-navn">Luft mellom løypa og kanten</span>
                    <input
                      type="range"
                      aria-label="Luft mellom løypa og kanten"
                      min={0}
                      max={300}
                      step={10}
                      value={aktivMaske.luft ?? 0}
                      onChange={(e) => endreMaske({ ...aktivMaske, luft: Number(e.target.value) })}
                    />
                    <span className="strekverdi">{Math.round(aktivMaske.luft ?? 0)} m luft</span>
                  </div>
                  <div className="strekglider">
                    <span className="glider-navn">Større form</span>
                    <input
                      type="range"
                      aria-label="Større form"
                      min={0}
                      max={200}
                      step={5}
                      value={aktivMaske.større ?? 0}
                      onChange={(e) => endreMaske({ ...aktivMaske, større: Number(e.target.value) })}
                    />
                    <span className="strekverdi">+{Math.round(aktivMaske.større ?? 0)} % større</span>
                  </div>
                </>
              )}
              {(aktivMaske.slag === 'golf' || aktivMaske.slag === 'form') && (
                <>
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={!aktivMaske.utenNordlinjer}
                      onChange={(e) => endreMaske({ ...aktivMaske, utenNordlinjer: !e.target.checked })}
                    />
                    <span>Nordlinjer i det hvite</span>
                  </label>
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={Boolean(aktivMaske.kant)}
                      onChange={(e) => endreMaske({ ...aktivMaske, kant: e.target.checked })}
                    />
                    <span>{aktivMaske.slag === 'form' ? 'Tynn strek rundt formen' : 'Tynn strek rundt vinduene'}</span>
                  </label>
                </>
              )}
              {aktivMaske.slag === 'golf' && (
                <Golfvalg maske={aktivMaske} event={event} løypeId={aktivRef.løypeId} onEndre={endreMaske} />
              )}
              {aktivMaske.slag === 'smultring' && (
                <>
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={!aktivMaske.utenHull}
                      onChange={(e) => endreMaske({ ...aktivMaske, utenHull: !e.target.checked })}
                    />
                    <span>Vis det som er inne i postringen</span>
                  </label>
                  {!aktivMaske.utenHull && (
                    <div className="strekglider">
                      <span className="glider-navn">Hvor langt det hvite går inn i postringen</span>
                      <input
                        type="range"
                        aria-label="Hvor langt det hvite går inn i postringen"
                        min={0}
                        max={90}
                        step={5}
                        value={aktivMaske.innover ?? 0}
                        onChange={(e) => endreMaske({ ...aktivMaske, innover: Number(e.target.value) })}
                      />
                      <span className="strekverdi">
                        {aktivMaske.innover ? `${Math.round(aktivMaske.innover)} % inn i ringen` : 'Hele ringen synes'}
                      </span>
                    </div>
                  )}
                  <details className="smultringposter">
                    <summary>
                      Egen størrelse for enkelte poster
                      {Object.keys(aktivMaske.perPost ?? {}).length > 0
                        ? ` (${Object.keys(aktivMaske.perPost ?? {}).length})`
                        : ''}
                    </summary>
                    {smultringposter.map((c, i) => {
                      const egen = aktivMaske.perPost?.[c.id]
                      return (
                        <div key={c.id} className="strekglider">
                          <span className="strekverdi">
                            {aktivRef.løypeId !== null ? `${i + 1} (${c.code})` : c.code}
                          </span>
                          <input
                            type="range"
                            aria-label={`Radius rundt post ${c.code}`}
                            min={20}
                            max={200}
                            step={5}
                            value={egen ?? aktivMaske.radius ?? 0}
                            onChange={(e) =>
                              endreMaske({
                                ...aktivMaske,
                                perPost: { ...aktivMaske.perPost, [c.id]: Number(e.target.value) },
                              })
                            }
                          />
                          <span className={egen !== undefined ? 'strekverdi egen' : 'strekverdi'}>
                            {Math.round(egen ?? aktivMaske.radius ?? 0)} m
                          </span>
                          {egen !== undefined && (
                            <button
                              type="button"
                              className="liten"
                              onClick={() => {
                                const { [c.id]: _, ...andre } = aktivMaske.perPost ?? {}
                                endreMaske({ ...aktivMaske, perPost: andre })
                              }}
                            >
                              Som de andre
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </details>
                </>
              )}
              {aktivMaske.slag === 'blinde' && (
                <>
                  <div className="strekglider">
                    <span className="glider-navn">Del av strekket som dekkes</span>
                    <input
                      type="range"
                      aria-label="Del av strekket som dekkes"
                      min={0.2}
                      max={0.8}
                      step={0.05}
                      value={aktivMaske.andel ?? 0.5}
                      onChange={(e) => endreMaske({ ...aktivMaske, andel: Number(e.target.value) })}
                    />
                    <span className="strekverdi">{Math.round((aktivMaske.andel ?? 0.5) * 100)} % av strekket</span>
                  </div>
                  <div className="strekglider">
                    <span className="glider-navn">Bredden på beltet</span>
                    <input
                      type="range"
                      aria-label="Bredden på beltet"
                      min={20}
                      max={500}
                      step={10}
                      value={aktivMaske.bredde ?? 0}
                      onChange={(e) => endreMaske({ ...aktivMaske, bredde: Number(e.target.value) })}
                    />
                    <span className="strekverdi">{Math.round(aktivMaske.bredde ?? 0)} m bredt</span>
                  </div>
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={Boolean(aktivMaske.annethvert)}
                      onChange={(e) => endreMaske({ ...aktivMaske, annethvert: e.target.checked })}
                    />
                    <span>Bare annethvert strekk</span>
                  </label>
                  <Blindevalg maske={aktivMaske} event={event} løypeId={aktivRef.løypeId} onEndre={endreMaske} />
                </>
              )}
              </fieldset>
            ) : (
              <p className="hjelp">Hele kartet synes. Velg en type for å dekke deler av det med hvitt.</p>
            )}
            {onKorridor && (
              <p className="hjelp">
                <button type="button" className="liten" disabled={jobber} onClick={onKorridor}>
                  Tegn korridor …
                </button>{' '}
                Kartet synes bare i et belte, i hele løypa eller en del av den, med verktøyet «Korridor» (K).
              </p>
            )}
            {onInnfelt && (
              <p className="hjelp">
                <button type="button" className="liten" disabled={jobber} onClick={onInnfelt}>
                  Innfelt kart …
                </button>{' '}
                Mikroorientering: en del av løypa i større målestokk på det samme arket, med «Innfelt
                kart» (N).
              </p>
            )}
            {onPensel && (
              <p className="hjelp">
                <button type="button" className="liten" disabled={jobber} onClick={onPensel}>
                  Skrap fram kartet …
                </button>{' '}
                Forenklingskart: skrap bort det hvite med en pensel der kartet skal synes, med
                «Skrapepensel» (S).
              </p>
            )}
          </div>

          {raster && (
            <div className="treningsgruppe" data-omvisning="kartfilter">
              <h3>Kartinnhold</h3>
              <label className="avkryss">
                <input
                  type="checkbox"
                  disabled={jobber}
                  checked={Boolean(aktivtFilter?.gråtoner)}
                  onChange={(e) => endreFilter({ skjul: [], gråtoner: e.target.checked })}
                />
                <span>Kartet i gråtoner</span>
              </label>
              <p className="hjelp">
                Et bildekart har ingen symboler å ta bort, men kan trykkes i gråtoner. Løypa er fortsatt
                lilla.
              </p>
            </div>
          )}
          {!raster && (
            <div className="treningsgruppe" data-omvisning="kartfilter">
              <h3>
                <label htmlFor="utskrift-kartfilter">Kartinnhold</label>
              </h3>
              <select
                id="utskrift-kartfilter"
                value={filtervalg ?? 'eget'}
                disabled={jobber}
                onChange={(e) => {
                  const valgt = FORHÅNDSVALG.find((f) => f.id === e.target.value)
                  setEgetFilter(!valgt)
                  if (valgt) endreFilter(valgt.filter)
                }}
              >
                {FORHÅNDSVALG.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.navn}
                  </option>
                ))}
                <option value="eget">Eget utvalg …</option>
              </select>
              {filtervalg === null ? (
                <fieldset className="strekgrupper" disabled={jobber}>
                  <legend className="glider-navn">Vis i kartet</legend>
                  {FILTERGRUPPER.map((g) => (
                    <label key={g.gruppe} className="avkryss">
                      <input
                        type="checkbox"
                        checked={!aktivtFilter?.skjul.includes(g.gruppe)}
                        onChange={(e) => visFiltergruppe(g.gruppe, e.target.checked)}
                      />
                      <span>{g.navn}</span>
                    </label>
                  ))}
                  <label className="avkryss">
                    <input
                      type="checkbox"
                      checked={Boolean(aktivtFilter?.gråtoner)}
                      onChange={(e) =>
                        endreFilter({ skjul: aktivtFilter?.skjul ?? [], gråtoner: e.target.checked })
                      }
                    />
                    <span>Kartet i gråtoner</span>
                  </label>
                  <p className="hjelp">
                    Det som ikke er krysset av, tas bort på utskriften. Kartfila endres ikke, og
                    løypepåtrykket står som før.
                  </p>
                </fieldset>
              ) : (
                FORHÅNDSVALG.find((f) => f.id === filtervalg)?.hjelp && (
                  <p className="hjelp">{FORHÅNDSVALG.find((f) => f.id === filtervalg)?.hjelp}</p>
                )
              )}
            </div>
          )}

          <div className="treningsgruppe" data-omvisning="kartform">
            <h3>Nord og retning</h3>
            <div className="knapperad">
              <button type="button" disabled={jobber} onClick={utenNord}>
                Uten nord
              </button>
            </div>
            <p className="hjelp">
              «Uten nord» gjør alt på en gang: rundt kart, tilfeldig dreid og uten nordlinjer. Eller sett
              det selv:
            </p>
            <label className="glider-navn" htmlFor="utskrift-dreining">
              Dreining
            </label>
            <div className="strekglider">
              <input
                id="utskrift-dreining"
                type="range"
                min={0}
                max={359}
                step={1}
                value={aktivForm?.grader ?? 0}
                disabled={jobber}
                onChange={(e) =>
                  endreForm({ ...aktivForm, grader: Number(e.target.value), frø: aktivForm?.frø ?? 'a' })
                }
              />
              <span className="strekverdi">{aktivForm?.grader ?? 0}°</span>
            </div>
            <div className="knapperad">
              <button type="button" disabled={jobber} onClick={() => endreForm(tilfeldigKartform(aktivForm))}>
                Tilfeldig
              </button>
              <button type="button" disabled={jobber} onClick={() => dreiKartet(90)}>
                Drei 90°
              </button>
              <button type="button" disabled={jobber} onClick={() => dreiKartet(180)}>
                Opp ned
              </button>
              {oppsett && aktivRef.løypeId !== null && (
                <button
                  type="button"
                  disabled={jobber}
                  title="Dreier kartet så løypa ligger langs den lengste sida av arket"
                  onClick={() =>
                    endreForm({
                      ...aktivForm,
                      grader: graderLangsLøypa(
                        løypepunkter(utskriftEvent, aktivRef.løypeId, aktivRef.del, aktivRef.variant),
                        oppsett.papir.bredde >= oppsett.papir.høyde,
                      ),
                      frø: aktivForm?.frø ?? 'a',
                    })
                  }
                >
                  Juster til løypa
                </button>
              )}
              {aktivForm?.grader ? (
                <button type="button" disabled={jobber} onClick={() => endreForm({ ...aktivForm, grader: 0 })}>
                  Rett opp
                </button>
              ) : null}
            </div>
            <div className="avkryssliste">
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={Boolean(aktivForm?.rundt)}
                  disabled={jobber}
                  onChange={(e) => endreForm({ ...aktivForm, rundt: e.target.checked })}
                />
                <span>Rundt kart</span>
              </label>
              {aktivForm?.rundt && (
                <label className="avkryss">
                  <input
                    type="checkbox"
                    checked={Boolean(aktivForm.kant)}
                    disabled={jobber}
                    onChange={(e) => endreForm({ ...aktivForm, kant: e.target.checked })}
                  />
                  <span>Tynn strek rundt sirkelen</span>
                </label>
              )}
              {aktivForm?.rundt && aktivForm.kant && (
                <label className="avkryss">
                  <input
                    type="checkbox"
                    checked={Boolean(aktivForm.stiplet)}
                    disabled={jobber}
                    onChange={(e) => endreForm({ ...aktivForm, stiplet: e.target.checked })}
                  />
                  <span>Stiplet, som klippekant</span>
                </label>
              )}
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={Boolean(aktivForm?.speilet)}
                  disabled={jobber}
                  onChange={(e) => endreForm({ ...aktivForm, speilet: e.target.checked })}
                />
                <span>Speilvendt kart</span>
              </label>
            </div>
            {aktivForm?.rundt && oppsett && (
              <>
                <label className="glider-navn" htmlFor="utskrift-diameter">
                  Diameter på sirkelen
                </label>
                <div className="strekglider">
                  <input
                    id="utskrift-diameter"
                    type="range"
                    min={MINSTE_DIAMETER_MM}
                    max={størsteDiameter(oppsett.papir)}
                    step={1}
                    value={Math.min(aktivForm.diameter ?? Infinity, størsteDiameter(oppsett.papir))}
                    disabled={jobber}
                    onChange={(e) => {
                      // Helt ut er «størst mulig», og følger arket om det byttes.
                      const { diameter: _, ...uten } = aktivForm
                      const d = Number(e.target.value)
                      endreForm(d >= størsteDiameter(oppsett.papir) ? uten : { ...uten, diameter: d })
                    }}
                  />
                  <span className="strekverdi">
                    {aktivForm.diameter !== undefined && aktivForm.diameter < størsteDiameter(oppsett.papir)
                      ? `${aktivForm.diameter} mm`
                      : `Størst mulig (${størsteDiameter(oppsett.papir)} mm)`}
                  </span>
                </div>
              </>
            )}
            {aktivForm && (
              <p className="hjelp">
                {aktivForm.grader
                  ? 'Kartet og løypa er dreid om midten av arket, og hvert postnummer står i sin egen tilfeldige retning. Tittel, rammer og postbeskrivelse står rett. '
                  : ''}
                {aktivForm.rundt ? 'Kartet er klippet til en sirkel, så papirkanten ikke viser nord. ' : ''}
                {aktivForm.speilet
                  ? 'Kartet og løypa er speilvendt, så øst og vest har byttet plass. Postnumre, stedsnavn, tittel og postbeskrivelse står leselig.'
                  : ''}
              </p>
            )}
          </div>

          {aktivRef.løypeId !== null && motor?.forhåndsvisArk && (
            <div className="treningsgruppe" data-omvisning="karthusk">
              <h3>Karthusk</h3>
              <div className="knapperad">
                <button type="button" disabled={jobber || !aktivSide} onClick={() => setVisKarthusk(true)}>
                  Karthusk-ark …
                </button>
              </div>
              <p className="hjelp">
                Ett lite kartutsnitt per strekk, i et rutenett på arket: klipp det i biter og heng dem på
                postene, så løperen må huske veien.
              </p>
            </div>
          )}

          {(aktivMaske || aktivtFilter || aktivForm) && (
            <div className="treningsgruppe">
              <div className="knapperad">
                <button type="button" disabled={jobber} onClick={vanligKart}>
                  Tilbake til vanlig kart
                </button>
              </div>
            </div>
          )}
          </fieldset>
        </>
      )}
        </div>
      </section>
  ) : null
  const symbolbolk = harSymboler ? (
        <section className="utskrift-bolk" data-omvisning="kartsymboler">
          <Foldbolk
            nøkkel="utskrift.kartsymboler"
            tittel="Symboler"
            antall={aktivtTrykk.symboler ? Object.keys(aktivtTrykk.symboler).length : undefined}
            sammendrag={aktivtTrykk.symboler ? 'Endret i utskriften' : 'Som i kartfila'}
            overskrift=""
            åpen={iVenstre}
          >
            <Kartsymboler
              symboler={kartsymboler}
              justering={aktivtTrykk.symboler}
              onEndre={endreSymboler}
              disabled={jobber || Boolean(bundet)}
              farger={kartfarger}
            />
          </Foldbolk>
        </section>
  ) : null
  const kanRettes = børRettes(misvisning)
  const retterNå = rettingFor(aktiv) !== 0
  const varsleMisvisning = børVarsles(misvisning) && !retterNå
  /**
   * Kompasset bommer med mer enn `VARSEL_OVER_GRADER` på nordlinjene, og
   * rettingen er ikke slått på: det sies fra ved «Lag PDF» og under
   * «Nordlinjer», så ingen skriver ut uten å ha tenkt på det. Ved knappen er
   * det én linje, så valgene over beholder plassen; forklaringen står under
   * «Nordlinjer».
   */
  const misvisningsvarsel =
    // Med valgene åpne på en telefon står det under «Nordlinjer» der.
    varsleMisvisning && !(panelUnder && valgÅpne) ? (
      <p
        className="advarsel misvisningsvarsel"
        role="status"
        title={`Et vanlig kompass peker ${graderTekst(misvisning.retting)} for nordlinjene i kartet. «Rett opp misvisningen» står under «Nordlinjer».`}
      >
        <span>Misvisning {graderTekst(misvisning.retting)}</span>
        {iVenstre && arbeidsvisning !== 'trykk' ? (
          <button type="button" className="lenkeknapp" onClick={() => visIVenstre('trykk')}>
            Vis nordlinjene
          </button>
        ) : (
          <span>{panelUnder ? 'Se «Nordlinjer» under «Valg»' : 'Se «Nordlinjer»'}</span>
        )}
      </p>
    ) : null
  /**
   * «Lag PDF» står fast nederst i spalta, så den kan nås uansett hvor langt
   * ned valgene går. Der panelet ikke ruller selv (i sidespalta i Utskrift),
   * tegnes linja i `knappMål`, som står fast nederst i den.
   */
  const aktivGruppe = aktivRef.løypeId ? grupper.get(aktivRef.løypeId) : undefined
  const antallLøperkart = aktivGruppe ? løperkart(aktivGruppe).length : 0
  const pdflinje = (
    <div className="utskrift-pdflinje knapperad fyll">
      {misvisningsvarsel}
      <button
        className="primar"
        onClick={() => void lag()}
        disabled={jobber || skalMed.length === 0}
      >
        {jobber
          ? `Lager ${FORMATNAVN[filformat]} …`
          : skalMed.length > 1
            ? `Lag ${FORMATNAVN[filformat]} av ${skalMed.length} ${skalMed.every(erDrag) ? 'drag' : harValgtDeler ? 'sider' : 'løyper'}`
            : `Lag ${FORMATNAVN[filformat]} av ${skalMed[0] !== undefined ? navnPå(skalMed[0]) : 'løypa'}`}
      </button>
      {aktivGruppe && antallLøperkart > 0 && (
        <button
          disabled={jobber}
          onClick={() => void lagLøperPdf(aktivGruppe)}
          title={`Ett kart til hver løper i løperlista til ${aktivGruppe.løype.name}, i den rekkefølgen de står der`}
        >
          Lag PDF til løperne ({antallLøperkart})
        </button>
      )}
      {/* Der «Lag PDF til løperne» kommer når noen er lagt inn. */}
      {aktivGruppe && antallLøperkart === 0 && onLøperliste && (
        <button
          disabled={jobber}
          onClick={() => onLøperliste(aktivGruppe.løype.id)}
          title="Skriv eller lim inn løperne og gi dem hver sin variant, så lages ett kart til hver"
        >
          Legg inn løpere …
        </button>
      )}
      {/* Med en løperliste er det den som sier hvem som løper hva. */}
      {antallLøperkart === 0 && aktivStafettFordeling && aktivStafettFordeling.length > 0 && aktivLøypeObj?.stafett && (
        <button disabled={jobber} onClick={() => void lagStafettPdf()}>
          Lag stafett-PDF ({aktivStafettFordeling.length} lag × {aktivLøypeObj.stafett.etapper} etapper)
        </button>
      )}
    </div>
  )
  const nordlinjesammendrag = [
    retterNå ? 'Mot magnetisk nord i dag' : kanRettes ? `Misvisning ${graderTekst(misvisning.retting)}` : null,
    aktiveNordlinjer?.farge ? (aktiveNordlinjer.farge === 'svart' ? 'Svarte' : 'Blå') : null,
    (aktiveNordlinjer?.tetthet ?? 1) > 1 ? `${aktiveNordlinjer!.tetthet}× så tette` : null,
  ]
    .filter(Boolean)
    .join(', ')
  const antallKlipp = aktiveNordlinjer?.klipp?.length ?? 0
  // Avstanden med hver tetthet, i terrenget og på arket, holdt mot normen.
  const nordpaatrykk = paatrykkFor(aktiv)
  const nordmål = {
    kartmålestokk: nordpaatrykk.kartmålestokk,
    utskriftsmålestokk: valg.målestokk,
    norm: nordpaatrykk.norm ?? normForMålestokk(nordpaatrykk.kartmålestokk),
  }
  const avstandMed = (t: number) => (nordavstand ? nordlinjeavstand(nordavstand, t, nordmål) : null)
  const valgtAvstand = avstandMed(aktiveNordlinjer?.tetthet ?? 1)
  const kartetsAvstand = avstandMed(1)
  const normtetthet = nordavstand ? tetthetEtterNormen(nordavstand, nordmål) : null
  const normtekst = `${NORMNAVN[nordmål.norm]} sier ${NORMAVSTAND_M[nordmål.norm]} m i terrenget (${mm(
    (NORMAVSTAND_M[nordmål.norm] * 1000) / nordmål.utskriftsmålestokk,
  )} mm på arket ved ${målestokkTekst(nordmål.utskriftsmålestokk)})`
  const nordlinjebolk = !raster ? (
        <section className="utskrift-bolk" data-omvisning="nordlinjer">
          <Foldbolk
            nøkkel="utskrift.nordlinjer"
            tittel="Nordlinjer"
            sammendrag={nordlinjesammendrag || undefined}
            overskrift=""
            åpen={iVenstre}
          >
            <fieldset className="utskrift-låsbar" disabled={jobber || Boolean(bundet)}>
              {misvisning && (
                <div className="treningsgruppe" data-omvisning="misvisning">
                  <h3>Misvisning</h3>
                  <p className="hjelp">
                    Kartet står {graderTekst(misvisning.kartnord)} for geografisk nord. Magnetisk nord er{' '}
                    {graderTekst(misvisning.magnetisk)} {løpsdato ? 'på løpsdagen' : 'i dag'} (World Magnetic Model).
                    {kanRettes
                      ? ` Et vanlig kompass peker ${Math.abs(misvisning.retting).toFixed(1).replace('.', ',')}° ${
                          misvisning.retting > 0 ? 'øst' : 'vest'
                        } for nordlinjene i kartet.`
                      : ` Avviket er under ${MINSTE_RETTING_GRADER}°, så kartet trenger ingen retting.`}
                  </p>
                  {varsleMisvisning && (
                    <p className="advarsel" role="status">
                      Det er så mye at du virkelig bør vurdere å rette det opp før kartet skrives ut.
                    </p>
                  )}
                  {kanRettes && (
                    <ul className="avkryssliste">
                      <li>
                        <label>
                          <input
                            type="checkbox"
                            checked={Boolean(aktiveNordlinjer?.misvisning)}
                            onChange={(e) => {
                              const { misvisning: _, ...uten } = aktiveNordlinjer ?? {}
                              endreNordlinjer({ ...uten, ...(e.target.checked ? { misvisning: true as const } : {}) })
                            }}
                          />
                          <span>Rett opp misvisningen</span>
                        </label>
                      </li>
                      {aktiveNordlinjer?.misvisning && (
                        <li>
                          <label>
                            <input
                              type="checkbox"
                              checked={!aktiveNordlinjer.tekstMedKartet}
                              onChange={(e) => {
                                const { tekstMedKartet: _, ...uten } = aktiveNordlinjer
                                endreNordlinjer({ ...uten, ...(e.target.checked ? {} : { tekstMedKartet: true as const }) })
                              }}
                            />
                            <span>Vannrett tekst i kartet står rett på arket</span>
                          </label>
                        </li>
                      )}
                    </ul>
                  )}
                  {kanRettes && (
                    <p className="hjelp">
                      {aktiveNordlinjer?.misvisning
                        ? `Kartet og løypa dreies ${Math.abs(misvisning.retting).toFixed(1).replace('.', ',')}° på arket, og nordlinjene tegnes på nytt mot magnetisk nord, parallelt med kanten av arket. ${
                            aktiveNordlinjer.tekstMedKartet
                              ? 'Teksten i kartet dreies med kartet.'
                              : 'Tekst som står vannrett i kartet, dreies tilbake; tekst på skrå følger kartet.'
                          } De nye nordlinjene er hele: klipp dem med saksa over forhåndsvisningen. Kartfila endres ikke.`
                        : 'Dreier kartet og løypa på arket og tegner nordlinjene på nytt mot magnetisk nord, bare i utskriften.'}
                    </p>
                  )}
                  {kanRettes && misvisning.utenforModellen && (
                    <p className="advarsel" role="status">
                      Modellen gjelder for 2025–2030, så tallet er mer usikkert for {Math.floor(misvisning.år)}.
                    </p>
                  )}
                </div>
              )}
              <div className="treningsgruppe">
                <h3 id="utskrift-nordfarge-tittel">Farge</h3>
                <div className="brikker" role="group" aria-labelledby="utskrift-nordfarge-tittel">
                  {NORDLINJEFARGER.map(({ farge, navn }) => (
                    <button
                      key={navn}
                      type="button"
                      aria-pressed={aktiveNordlinjer?.farge === farge}
                      onClick={() => {
                        const { farge: _, ...uten } = aktiveNordlinjer ?? {}
                        endreNordlinjer({ ...uten, ...(farge ? { farge } : {}) })
                      }}
                    >
                      {navn}
                    </button>
                  ))}
                </div>
              </div>
              <div className="treningsgruppe">
                <h3 id="utskrift-nordtett-tittel">Tetthet</h3>
                <div className="brikker" role="group" aria-labelledby="utskrift-nordtett-tittel">
                  {TETTHETER.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={(aktiveNordlinjer?.tetthet ?? 1) === t}
                      title={t === 1 ? 'Bare nordlinjene i kartet' : `${t - 1} ${t === 2 ? 'linje' : 'linjer'} mellom hvert par i kartet`}
                      onClick={() => {
                        const { tetthet: _, ...uten } = aktiveNordlinjer ?? {}
                        endreNordlinjer({ ...uten, ...(t > 1 ? { tetthet: t } : {}) })
                      }}
                    >
                      {t === 1 ? 'Som i kartet' : `${t}× så tett`}
                      {avstandMed(t) && <span className="dempet"> · {Math.round(avstandMed(t)!.meter)} m</span>}
                    </button>
                  ))}
                </div>
              </div>
              {valgtAvstand && (
                <p className="hjelp" data-omvisning="nordlinjeavstand">
                  Hver {Math.round(valgtAvstand.meter)} m i terrenget, {mm(valgtAvstand.påArket)} mm på arket.
                </p>
              )}
              {valgtAvstand && valgtAvstand.motNormen !== 'lik' && (
                <p className="advarsel" role="status">
                  {valgtAvstand.motNormen === 'tettere'
                    ? (aktiveNordlinjer?.tetthet ?? 1) > 1
                      ? `Tettere enn normen: ${normtekst}. Greit på trening, men ikke i løp som skal følge normen.`
                      : `Kartet har tettere nordlinjer enn normen: ${normtekst}.`
                    : `Glissere enn normen: ${normtekst}.${
                        normtetthet && normtetthet !== (aktiveNordlinjer?.tetthet ?? 1)
                          ? ` «${normtetthet}× så tett» treffer den.`
                          : kartetsAvstand && kartetsAvstand.motNormen === 'glissere' && !normtetthet
                            ? ' Ingen av tetthetene treffer den nøyaktig, siden de nye linjene legges midt mellom kartets egne.'
                            : ''
                      }`}
                </p>
              )}
              <p className="hjelp">
                {(aktiveNordlinjer?.tetthet ?? 1) > 1 || retterNå
                  ? 'Linjene som legges til, er hele. Klipp dem der de går over tekst eller detaljer: velg saksa over forhåndsvisningen og dra over linja.'
                  : 'Forstørres kartet, blir det langt mellom nordlinjene på arket. Tettere linjer legges mellom kartets egne, som står som karttegneren tegnet dem.'}
              </p>
              {antallKlipp > 0 && (
                <div className="knapperad">
                  <button
                    type="button"
                    onClick={() => {
                      const { klipp: _, ...uten } = aktiveNordlinjer ?? {}
                      endreNordlinjer(uten)
                    }}
                  >
                    Fjern {antallKlipp === 1 ? 'klippet' : `alle ${antallKlipp} klipp`}
                  </button>
                </div>
              )}
            </fieldset>
          </Foldbolk>
        </section>
  ) : null
  const fargebolk = harFarger ? (
        <section className="utskrift-bolk">
          <Foldbolk
            nøkkel="utskrift.kartfarger"
            tittel="Kartets farger"
            antall={kartfarger && kartfarger.length > 0 ? kartfarger.length : undefined}
            sammendrag={fargesammendrag}
            overskrift=""
            åpen={iVenstre}
          >
            <Kartfarger
              farger={kartfarger}
              justering={fargejustering}
              oppsett={fargeoppsett}
              onEndre={endreFarger}
              klubb={klubbfarger}
              filnavn={tittel}
              disabled={jobber}
            />
          </Foldbolk>
        </section>
  ) : null
  const filbolk = (
      <section className="utskrift-bolk">
        <h2>Fil</h2>
        <fieldset className="strekgrupper" disabled={jobber}>
          <legend>Filformat</legend>
          {(['pdf', 'png', 'jpeg'] as const).map((f) => (
            <label key={f} className="avkryss">
              <input
                type="radio"
                name="utskrift-filformat"
                checked={filformat === f}
                onChange={() => velgFilformat(f)}
              />
              <span>{FORMATNAVN[f]}</span>
            </label>
          ))}
        </fieldset>
        {filformat !== 'pdf' && (
          <>
            <div className="felt">
              <label htmlFor="utskrift-dpi">Oppløsning</label>
              <select id="utskrift-dpi" value={bildeDpi} onChange={(e) => setBildeDpi(Number(e.target.value))} disabled={jobber}>
                {BILDE_DPI.map((d) => (
                  <option key={d} value={d}>
                    {d} dpi
                  </option>
                ))}
              </select>
            </div>
            <label className="avkryss">
              <input type="checkbox" checked={bildeZip} onChange={(e) => setBildeZip(e.target.checked)} disabled={jobber} />
              <span>Pakk filene i en ZIP</span>
            </label>
            <p className="hjelp">
              Ett bilde per ark, slik det står i PDF-en.{' '}
              {georef && tilProjeksjon(georef)
                ? `Hvert ark med én løype får en world-fil (${filformat === 'png' ? '.pgw' : '.jgw'}) og .prj ved siden av, så QGIS, OCAD og andre kartprogram legger det på plass.`
                : 'Kartet er ikke georeferert i UTM, så bildene får ingen world-fil.'}
            </p>
          </>
        )}
        {fellesArk && skalMed.length > 0 && (
          <p className="hjelp" role="status">
            {skalMed.length} {harValgtDeler ? 'felt' : skalMed.length === 1 ? 'løype' : 'løyper'} på{' '}
            {fordeling.length} ark
            {fordeling.some((a) => a.eget)
              ? ` (${fordeling.filter((a) => a.eget).length} for seg)`
              : ''}
            {fordeling.length > 1 ? ' — skriv ut tosidig for å få dem på hver sin side.' : '.'}
          </p>
        )}
        {filformat === 'pdf' && !fellesArk && skalMed.length > 1 && (
          <fieldset className="strekgrupper" disabled={jobber}>
            <legend>{skalMed.length} {harValgtDeler ? 'sider' : 'løyper'}</legend>
            <label className="avkryss">
              <input type="radio" name="utskrift-filer" checked={enFil} onChange={() => setEnFil(true)} />
              <span>
                {harValgtKartvending
                  ? 'Én PDF, klar for tosidig utskrift (kartvending)'
                  : harValgtDeler
                    ? 'Én PDF, en side per løype/del'
                    : 'Én PDF, en side per løype'}
              </span>
            </label>
            <label className="avkryss">
              <input type="radio" name="utskrift-filer" checked={!enFil} onChange={() => setEnFil(false)} />
              <span>{harValgtDeler ? 'En PDF per løype/del' : 'En PDF per løype'}</span>
            </label>
          </fieldset>
        )}
        {filformat === 'pdf' && harValgtKartvending && enFil && !fellesArk && (
          <p className="hjelp">
            Kartvending: Del 1 og Del 2 legges etter hverandre som side 1 og 2 i PDF-en — skriv
            ut tosidig (vend langs langsiden/kortsiden etter arkretning).
          </p>
        )}
        <p className="hjelp">
          Kartet tegnes rett fra kartfila, med løypene slik de står nå — også det som ikke er
          lagret som versjon ennå.
        </p>
        {feil && <p className="feil">{feil}</p>}
        {ferdig && (
          <div className="varsel" role="status">
            <strong>Lastet ned {ferdig.navn.join(', ')}</strong>
            {ferdig.advarsler.length > 0 && (
              <>
                <p>Se over disse før kartet trykkes:</p>
                <ul>
                  {ferdig.advarsler.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
  )
  const trykksammendrag = [
    aktivInn ? aktivInn.navn : strekAktiv ? 'Tynnere streker' : 'Som kartet',
    aktivtTrykk.symboler ? 'symboler endret' : null,
    nordlinjesammendrag ? `nordlinjer ${nordlinjesammendrag.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(', ')
  const påtrykkNorm = paatrykk.norm ?? normForMålestokk(paatrykk.kartmålestokk)
  const påtrykksammendrag = [
    påtrykkNorm === 'issprom' ? 'ISSprOM' : 'ISOM',
    paatrykk.perLøype && Object.keys(paatrykk.perLøype).length > 0 ? 'egne per løype' : null,
  ]
    .filter(Boolean)
    .join(', ')
  /** Kartpåtrykket ved siden av trykket og symbolene, bare i venstre rute. */
  const påtrykkbolk = kartpåtrykk ? (
    <section className="utskrift-bolk kartpaatrykk" data-omvisning="kartpaatrykk" aria-label="Kartpåtrykk">
      <h2>Kartpåtrykk</h2>
      <p className="hjelp">
        Postringer, streker og numre: normen, størrelsen og strekbredden, for alle løypene eller én
        om gangen. Gjelder kartet i appen og utskriften.
      </p>
      {kartpåtrykk}
    </section>
  ) : null
  const arbeidsvisninger: { v: Arbeidsvisning; navn: string; sammendrag?: string }[] = [
    { v: 'layout', navn: 'Layout' },
    {
      v: 'trykk',
      navn: harSymboler ? 'Trykk og symboler' : 'Trykk',
      sammendrag: kartpåtrykk ? `${trykksammendrag}; påtrykk ${påtrykksammendrag}` : trykksammendrag,
    },
    ...(harTreningskart
      ? [
          {
            v: 'treningskart' as const,
            navn: 'Treningskart',
            sammendrag: trykketErTreningskart(aktivtTrykk) || harKorridor(event) ? 'I bruk' : 'Kurvekart, golf, korridor …',
          },
        ]
      : []),
    ...(harFarger ? [{ v: 'farger' as const, navn: 'Kartets farger', sammendrag: fargesammendrag }] : []),
  ]
  /** Linja over venstre rute: layouten i kartet, eller et av valgene for trykket. */
  const arbeidslinje = (
    <div className="arbeidsveksler" role="group" aria-label="Hva venstre rute viser" data-omvisning="arbeidsveksler">
      {arbeidsvisninger.map(({ v, navn }) => (
        <button
          key={v}
          type="button"
          aria-pressed={arbeidsvisning === v}
          onClick={() => visIVenstre(v)}
          title={v === 'layout' ? 'Kartet med layoutverktøyene' : `${navn} med god plass, ved siden av forhåndsvisningen`}
        >
          {navn}
        </button>
      ))}
    </div>
  )
  /** I sidespalta: hva trykket står på, og en lenke til venstre rute, der valgene står. */
  const arbeidsvalg = (
    <section className="utskrift-bolk arbeidsvalg-lenker">
      <h2>Trykk og kartinnhold</h2>
      {arbeidsvisninger
        .filter(({ v }) => v !== 'layout')
        .map(({ v, navn, sammendrag }) => (
          <button
            key={v}
            type="button"
            className="arbeidsvalg-rad"
            aria-pressed={arbeidsvisning === v}
            onClick={() => visIVenstre(arbeidsvisning === v ? 'layout' : v)}
            title={arbeidsvisning === v ? 'Tilbake til layouten i venstre rute' : `Åpne ${navn.toLowerCase()} i venstre rute`}
          >
            <ChevronLeft aria-hidden="true" />
            <span className="arbeidsvalg-navn">{navn}</span>
            {sammendrag && <small>{arbeidsvisning === v ? 'Vises til venstre' : sammendrag}</small>}
          </button>
        ))}
    </section>
  )
  /** Det venstre rute viser når den ikke viser layouten. */
  const arbeidsflate =
    arbeidsvisning === 'layout' || !tilgjengelig(arbeidsvisning) ? null : (
      <div
        className={`utskrift-panel arbeidsvalg arbeidsvalg-${arbeidsvisning}`}
        role="region"
        aria-label={arbeidsvisninger.find((a) => a.v === arbeidsvisning)?.navn}
      >
        {arbeidsvisning === 'trykk' && (
          <>
            {trykkbolk}
            {påtrykkbolk}
            {nordlinjebolk}
            {symbolbolk}
          </>
        )}
        {arbeidsvisning === 'treningskart' && (
          <>
            {treningsbolk}
            {onTreningskart && !treningskartIBruk && (
              <div className="knapperad arbeidsvalg-fot">
                <button
                  type="button"
                  onClick={() => {
                    onTreningskart(false)
                    onArbeidsvisning?.('layout')
                  }}
                  title="Ta bort valgene og verktøyene for treningskart til du ber om dem igjen"
                >
                  Skjul treningskart
                </button>
              </div>
            )}
          </>
        )}
        {arbeidsvisning === 'farger' && fargebolk}
      </div>
    )
  const venstreRute = iVenstre ? (
    <>
      {arbeidslinjeMål && createPortal(arbeidslinje, arbeidslinjeMål)}
      {arbeidsMål && arbeidsflate && createPortal(arbeidsflate, arbeidsMål)}
    </>
  ) : null
  const panelBunn = (
    <>
      {iVenstre ? (
        arbeidsvalg
      ) : (
        <>
          {trykkbolk}
          {treningsbolk}
          {nordlinjebolk}
          {symbolbolk}
          {fargebolk}
        </>
      )}
      {visKarthusk && motor && aktivSide && (
        <KarthuskDialog
          motor={motor}
          side={aktivSide}
          løypenavn={navnPå(aktiv)}
          tittel={event.title || tittel}
          onLukk={() => setVisKarthusk(false)}
        />
      )}
      {filbolk}
    </>
  )
  // På en telefon er valgene framme bare når de åpnes: panelet er lengre enn
  // tre skjermer, og sammen med arket ble begge deler for små til å bruke.
  const panelet = panelUnder ? (
    <>
      {valgÅpne && (
        <aside className="utskrift-panel" aria-label="Valg for utskriften">
          {panelTopp}
          {panelBunn}
        </aside>
      )}
      <div className="utskrift-bunnlinje">
        <button
          className="utskrift-valgknapp"
          aria-expanded={valgÅpne}
          onClick={() => setValgÅpne((v) => !v)}
        >
          {valgÅpne ? <ChevronDown aria-hidden="true" /> : <SlidersHorizontal aria-hidden="true" />}
          {valgÅpne ? 'Lukk' : 'Valg'}
        </button>
        {pdflinje}
      </div>
    </>
  ) : (
    <aside className="utskrift-panel" aria-label="Valg for utskriften">
      {panelTopp}
      {panelBunn}
      {!knappMål && pdflinje}
    </aside>
  )
  /**
   * Valgene i sidespalta ved siden av redigereren: delt i to når spalta har et
   * eget sted for den øvre delen, så layouten kan stå mellom.
   */
  const panelISpalta =
    toppMål && panelMål ? (
      <>
        {createPortal(
          <aside className="utskrift-panel" aria-label="Oppsett, løyper og ark">
            {panelTopp}
          </aside>,
          toppMål,
        )}
        {createPortal(
          <aside className="utskrift-panel" aria-label="Trykk og PDF">
            {panelBunn}
            {!knappMål && pdflinje}
          </aside>,
          panelMål,
        )}
      </>
    ) : (
      panelMål && createPortal(panelet, panelMål)
    )

  if (innebygd && sammen) {
    return (
      <div className="utskrift-innebygd sammen" role="region" aria-label="Forhåndsvisning av utskriften">
        <button
          className="utskrift-fold"
          onClick={onVis}
          aria-label="Vis forhåndsvisningen"
          title="Vis forhåndsvisningen av arket"
        >
          <ChevronsLeft aria-hidden="true" />
          <span>Forhåndsvisning</span>
        </button>
        {panelISpalta}
        {knappMål && createPortal(pdflinje, knappMål)}
      </div>
    )
  }

  if (innebygd && !panelUnder) {
    // Verktøyene flyter over det grå bordet arket ligger på, i stedet for i en
    // egen linje over: den brakk over to linjer i en smal rute og tok plass
    // fra arket. Navnet står i løypevelgeren og i lista i spalta.
    return (
      <div className="utskrift-innebygd" role="region" aria-label="Forhåndsvisning av utskriften">
        <div className="utskrift-flatebeholder">
          {flaten}
          <div className="utskrift-flytende">
            <div className="utskrift-flytende-gruppe">
              {arkknapp}
              {verktøyknapper}
            </div>
            <div className="utskrift-flytende-gruppe">
              {zoomknapper}
              <button
                className="utskrift-fold"
                onClick={onLukk}
                aria-label="Legg sammen forhåndsvisningen"
                title="Legg sammen forhåndsvisningen — da tegnes den ikke"
              >
                <ChevronsRight aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        {panelISpalta}
        {venstreRute}
        {knappMål && createPortal(pdflinje, knappMål)}
      </div>
    )
  }

  if (innebygd) {
    return (
      <div
        className={`utskrift-innebygd${panelUnder ? ' panel-under' : ''}`}
        role="region"
        aria-label="Forhåndsvisning av utskriften"
      >
        <div className="utskrift-linje">
          <span className="utskrift-linje-navn">
            Forhåndsvisning · {visArk ? arktittel : navnPå(aktiv)}
          </span>
          {arkknapp}
          {verktøyknapper}
          {zoomknapper}
          {/* «Lag PDF» står fast nederst i panelet (`pdflinje`), ikke også her. */}
          {!panelUnder && (
            <button
              className="utskrift-fold"
              onClick={onLukk}
              aria-label="Legg sammen forhåndsvisningen"
              title="Legg sammen forhåndsvisningen — da tegnes den ikke"
            >
              <ChevronsRight aria-hidden="true" />
            </button>
          )}
        </div>
        {flaten}
        {panelUnder ? panelet : panelISpalta}
        {!panelUnder && knappMål && createPortal(pdflinje, knappMål)}
      </div>
    )
  }

  return (
    <Portal>
      <div className="app utskriftsmodus" role="dialog" aria-label="Utskrift">
        {/* «‹» øverst til venstre er alltid veien til arrangementslista. Utskriften
            ligger over appen og lukkes med et kryss til høyre, som en dialog. */}
        <div className="toppbar">
          <h1>Utskrift · {tittel}</h1>
          {arkknapp}
          {verktøyknapper}
          {zoomknapper}
          {lagknapp}
          <button onClick={onLukk} disabled={jobber} aria-label="Lukk utskriften" title="Lukk (Esc)">
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="innhold utskrift-innhold">
          {flaten}
          {panelet}
        </div>
      </div>
    </Portal>
  )
}
