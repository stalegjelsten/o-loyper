import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  LocateFixed,
  Pause,
  Pencil,
  Play,
  Radio,
  RefreshCw,
  Minus,
  Plus,
  SlidersHorizontal,
  Timer,
  Trash2,
  Tv,
  X,
} from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  type Avspillingsklokke,
  type Avspillingsspor,
  type Avspillingsvalg,
  FARTSFARGER,
  FARTSHAKK,
  fartFraGlider,
  GLIDER_MAKS,
  gliderFraFart,
  gjeldendeFarge,
  iPanelet,
  plassfarge,
  type Sporfarge,
  type Vegvalg,
  haletekst,
  lesHale,
  stegHale,
  kortnavnene,
  løpstid,
  løypedrag,
  løypaTil,
  løypestrekk,
  nesteFart,
  strekktabell,
  varighet,
} from '../lib/avspilling'
import { kanSamles, tidslinjestrekk } from '../lib/avspillingstid'
import type { Sporkartlag } from '../lib/sporkartlag'
import { HØYDER_3D, type Kameravalg } from '../lib/useAvspilling'
import { Fartpulsgraf } from './Fartpulsgraf'
import { førsteValgte, Sporsammenligning } from './Sporsammenligning'
import { beOmFullskjerm, erTvvisning, Tvvisning } from './Tvvisning'

export interface AvspillingProps {
  klokke: Avspillingsklokke
  /** Sporene som spilles: alle, eller kuttet til strekket som er valgt. */
  spor: Avspillingsspor[]
  /** Alle sporene, hele løpet: strekkvelgeren regnes av dem. */
  alleSpor: Avspillingsspor[]
  /** Vegvalgene på strekket som er valgt, se `vegvalg`. Tom uten strekk. */
  vegvalg: Vegvalg[]
  valg: Avspillingsvalg
  onValg: (valg: Avspillingsvalg) => void
  /** Henter nye spor og sporpunkter fra serveren uten å laste kartet på nytt. */
  onOppdater?: () => void
  /** Om en oppdatering mot serveren pågår akkurat nå. */
  oppdaterer?: boolean
  /** Om sanntidsmodus (live-poling) er tilgjengelig. */
  kanLive?: boolean
  /** Uten: avspillingen er hele skjermbildet og kan ikke avsluttes (gjesten fra «Se sporene»). */
  onLukk?: () => void
  /** Navnet på løpet og løypa, til stripa i TV-visningen. Uten finnes ikke visningen. */
  tv?: {
    tittel: string
    undertittel?: string
    /** Legger utsnittet på nytt når kartet har fått en annen størrelse. */
    onTilpass: () => void
    onSkala: (skala: number) => void
  }
  /** Hvordan kartet følger en løper, husket på enheten. */
  kamera?: Kameravalg
  onKamera?: (valg: Kameravalg) => void
  /** Kartet kan vises over terrenget. */
  kan3D?: boolean
  /** Hvor postene står, og det sammenligningen legger i kartet, se `Sporsammenligning`. */
  postplass?: ReadonlyMap<string, { x: number; y: number }>
  kartlag?: Sporkartlag
  /**
   * Starten til hver løper, justert av brukeren og husket på enheten: ms per
   * spor, `sett` (0 tar den bort) og `herfra` (der løperen er nå).
   */
  justertStart?: {
    ms: Readonly<Record<string, number>>
    sett: (id: string, ms: number) => void
    herfra: (id: string) => void
  }
  /**
   * Blyanten ved hver løper: nytt navn, skjul sporet for alle eller slett det
   * for godt. Bare for den som kan føre i arrangementet, og bare for sporene
   * på serveren (`kan`). `skjulte` er sporene som er skjult for alle: de står
   * alltid under løperne (og strekktidene), der de kan tas fram igjen.
   */
  navngi?: {
    kan: (id: string) => boolean
    gi: (id: string, navn: string) => Promise<void>
    skjul: (id: string, skjult: boolean) => Promise<void>
    slett: (id: string) => Promise<void>
    skjulte: { id: string; navn: string }[]
  }
  /** Det man ellers gjør med sporene (velge, laste opp …), nederst i ruta med løperne. */
  handlinger?: ReactNode
}

const KLOKKESLETT = new Intl.DateTimeFormat('nb-NO', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Om valgene i linja og ruta med løperne er lagt sammen, husket på enheten. */
const SAMMEN = 'avspilling.sammen'
const LISTE_SAMMEN = 'avspilling.liste.sammen'
/** Grafen med fart og puls under tidslinja. */
const GRAF = 'avspilling.graf'

/** En bryter som huskes på enheten under `nøkkel`. */
function useHusket(nøkkel: string): [boolean, () => void] {
  const [på, setPå] = useState(() => {
    try {
      return localStorage.getItem(nøkkel) === '1'
    } catch {
      return false
    }
  })
  const veksle = () => {
    setPå((s) => {
      try {
        localStorage.setItem(nøkkel, s ? '0' : '1')
      } catch {
        // Uten lagring gjelder valget til sida lastes på nytt.
      }
      return !s
    })
  }
  return [på, veksle]
}

/** Løypa løperen med id-en løp, når hen har tider ved postene. */
function løypaFor(spor: readonly Avspillingsspor[], id: string | null | undefined): string | undefined {
  const p = id ? spor.find((s) => s.id === id)?.passeringer : null
  return p ? løypaTil(p) : undefined
}

/** «+5 s», «−1:10» eller «0 s»: hvor mye starten er flyttet. */
function sekundtekst(ms: number): string {
  const s = Math.round(Math.abs(ms) / 1000)
  return `${s === 0 ? '' : ms < 0 ? '−' : '+'}${s < 60 ? `${s} s` : varighet(s * 1000)}`
}

/** Om tasten kom fra et sted man skriver, der mellomrom er et mellomrom. */
function iSkrivefelt(mål: EventTarget | null) {
  const el = mål as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/**
 * Det avspillingen dekker av kartet, i piksler: linja nederst, og ruta med
 * løperne under den eller i spalta til høyre. Kartet legger det som skal
 * fram (et strekk, løperen som følges), midt i det som er igjen.
 */
export function dekketAvAvspillingen(): { bunn: number; høyre: number; topp: number } {
  // På en TV er linja bare framme mens noen rører skjermen, og kartet skal ikke flytte seg for den.
  if (erTvvisning()) return { bunn: 0, høyre: 0, topp: 0 }
  const ramme = document.querySelector('.avspilling-ramme')?.getBoundingClientRect()
  const linje = document.querySelector('.avspilling')?.getBoundingClientRect()
  const liste = document.querySelector('.avspilling-liste')?.getBoundingClientRect()
  // Linja for strekkene og løperen som følges: uten noe i seg har den ingen høyde.
  const nav = document.querySelector('.avspilling-topp')?.getBoundingClientRect()
  if (!ramme) return { bunn: 0, høyre: 0, topp: 0 }
  const iSpalte = Boolean(linje && liste && liste.left >= linje.right - 1)
  const øverst = Math.min(linje?.top ?? Infinity, !iSpalte && liste ? liste.top : Infinity)
  return {
    bunn: Number.isFinite(øverst) ? ramme.bottom - øverst : 0,
    høyre: liste && iSpalte ? ramme.right - liste.left : 0,
    topp: nav && nav.height > 0 ? nav.bottom - ramme.top : 0,
  }
}

/**
 * Avspillingen har to moduser, og tre i en intervalløype, valgt i linja nederst:
 *
 * - **Hele løpet**: alle sporene, med løperne i ruta ved siden av. Et trykk
 *   på en løper (eller på navnelappen i kartet) lar kartet følge hen.
 * - **Strekk for strekk** (`valg.strekk`): ett strekk om gangen, med alle fra
 *   posten samtidig og kartet dreid etter strekket. Linja øverst blar med
 *   pilene (← og → på tastaturet) eller rett til et strekk, og ruta viser
 *   strekktidene og vegvalgene.
 * - **Drag for drag** (`valg.drag`), bare når sporene er løpt i en
 *   intervalløype: ett drag om gangen, uten pausene, med alle fra start
 *   samtidig. Linja øverst blar som i strekkene, og ruta viser dragtidene.
 *
 * I linja står bare det man bruker hele tiden: spill, tidslinja, farten
 * (en knapp som åpner en glider med merkede hakk, `FARTSHAKK`), starten (egen, felles eller live, i
 * én veksler) og modusen, alt med korte navn så linja ikke brytes. «Spor
 * bak» og «Farge etter fart» ligger bak «Visning».
 *
 * Mellomrom spiller og stopper. I hele løpet hopper ← og → ti sekunder (med
 * Shift et minutt); strekk for strekk blar de, og Shift hopper i tid. Tastene
 * står i en linje under valgene (ikke på berøringsskjerm).
 *
 * Øyet ved hver løper skjuler hen i kartet (`Avspillingsvalg.skjult`).
 *
 * Løperne (eller strekktabellen) står i en egen rute: en spalte til høyre
 * for kartet når det er bredt nok, ellers under linja. Pila ytterst i linja
 * skjuler valgene, og overskriften i ruta skjuler løperne.
 */
export function Avspilling({
  klokke,
  spor,
  alleSpor,
  vegvalg,
  valg,
  onValg,
  onOppdater,
  oppdaterer,
  kanLive,
  onLukk,
  kamera = { kamera: 'oversikt', slag: 'rolig', høyder: 1 },
  onKamera,
  kan3D = false,
  tv,
  postplass,
  kartlag,
  justertStart,
  navngi,
  handlinger,
}: AvspillingProps) {
  useSyncExternalStore(klokke.abonner, klokke.øyeblikk)
  /** Løperen som får nytt navn nå, og teksten i feltet. */
  const [navngis, setNavngis] = useState<{ id: string; navn: string; feil?: string; slette?: boolean } | null>(
    null,
  )
  /** Et grep på et spor (skjul, vis, slett) som er på vei, og feilen om det gikk galt. */
  const [forvalter, setForvalter] = useState<{ id: string; feil?: string } | null>(null)
  const forvalt = async (id: string, grep: () => Promise<void>) => {
    setForvalter({ id })
    try {
      await grep()
      setForvalter(null)
      setNavngis(null)
    } catch (feil) {
      setForvalter({ id, feil: feil instanceof Error ? feil.message : 'Det gikk ikke.' })
    }
  }
  /** Sporet som sist ble skjult for alle: «Angre» står øverst, så lenge det er skjult. */
  const [sistSkjult, setSistSkjult] = useState<string | null>(null)
  const skjultForAlle = navngi?.skjulte ?? []
  const angreSkjult = skjultForAlle.find((s) => s.id === sistSkjult)
  const lagreNavn = async () => {
    if (!navngis || !navngi) return
    const navn = navngis.navn.trim()
    const før = spor.find((s) => s.id === navngis.id)?.navn
    if (!navn || navn === før) {
      setNavngis(null)
      return
    }
    try {
      await navngi.gi(navngis.id, navn)
      setNavngis(null)
    } catch (feil) {
      setNavngis({ ...navngis, feil: feil instanceof Error ? feil.message : 'Fikk ikke lagret navnet.' })
    }
  }

  const [påTv, setPåTv] = useState(false)
  const åpneTv = () => {
    // Rett i trykket: nettleseren gir ikke fullskjerm senere.
    void beOmFullskjerm()
    setVisning(false)
    setFartÅpen(false)
    setPåTv(true)
  }
  const [sammen, vekslSammen] = useHusket(SAMMEN)
  const [listeSammen, vekslListe] = useHusket(LISTE_SAMMEN)
  const [visning, setVisning] = useState(false)
  const [grafÅpen, vekslGraf] = useHusket(GRAF)
  /** Løperen brukeren har valgt i grafen. Ellers følger den løperen kartet følger. */
  const [grafvalg, setGrafvalg] = useState<string | null>(null)
  /** Glideren for farten, åpnet fra knappen med farten. */
  const [fartÅpen, setFartÅpen] = useState(false)
  const fartRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!fartÅpen) return
    const utenfor = (e: PointerEvent) => {
      if (!fartRef.current?.contains(e.target as Node)) setFartÅpen(false)
    }
    document.addEventListener('pointerdown', utenfor)
    return () => document.removeEventListener('pointerdown', utenfor)
  }, [fartÅpen])
  const settFart = (fart: number) => {
    if (valg.live) onValg({ ...valg, live: false })
    klokke.settFart(fart)
  }

  const løyper = useMemo(() => løypestrekk(alleSpor), [alleSpor])
  const strekk = valg.strekk ?? null
  /** Intervalløypene, og draget som er valgt i en av dem. */
  const dragløyper = useMemo(() => løypedrag(alleSpor), [alleSpor])
  const drag = strekk ? null : (valg.drag ?? null)
  const iDragløypa = dragløyper.find((l) => l.løype === drag?.løype) ?? dragløyper[0]
  /** Et strekk eller et drag er valgt: ruta viser tidene, og alle starter samtidig. */
  const utsnitt = strekk !== null || drag !== null
  const tabell = useMemo(() => (utsnitt ? strekktabell(spor) : []), [utsnitt, spor])
  const korte = useMemo(() => kortnavnene(spor), [spor])
  /** Vegvalget hver løper tok på strekket. */
  const vegvalgFor = useMemo(
    () => new Map(vegvalg.flatMap((v) => v.ider.map((id) => [id, v] as const))),
    [vegvalg],
  )
  const beregnet = useMemo(() => new Set(alleSpor.filter((s) => s.beregnet).map((s) => s.id)), [alleSpor])
  /** Sporene der tidene ved postene er brikketidene fra Eventor (`Passeringer.kilde`). */
  const brikke = useMemo(
    () => new Set(alleSpor.filter((s) => s.passeringer?.kilde === 'brikke').map((s) => s.id)),
    [alleSpor],
  )
  const utenTider = alleSpor.filter((s) => !s.passeringer).length
  /** Strekkene det blas i: i løypa som er valgt, ellers den løperen som følges, løp, ellers den første. */
  const fulgt = alleSpor.find((s) => s.id === valg.følg)?.passeringer
  const iLøypa =
    løyper.find((l) => l.løype === (strekk?.løype ?? (fulgt ? løypaTil(fulgt) : undefined))) ?? løyper[0]
  const antall = iLøypa?.strekk.length ?? 0
  const navnet = strekk ? (iLøypa?.strekk.find((st) => st.i === strekk.i)?.navn ?? '') : ''
  const tilDrag = (nr: number, løype = iDragløypa) => {
    if (!løype || nr < 0 || nr >= løype.drag.length) return
    onValg({
      ...valg,
      live: false,
      strekk: null,
      panel: null,
      drag: { løype: løype.løype, nr },
      startpunkt: null,
      farge: valg.farge === 'vegvalg' ? undefined : valg.farge,
    })
  }
  const tilStrekk = (i: number, løypa = iLøypa) => {
    if (!løypa || i < 0 || i >= løypa.strekk.length) return
    // Fra hele løpet farges strekket etter tiden, med mindre farten er valgt.
    const farge = strekk ? valg.farge : valg.farge === 'fart' ? 'fart' : undefined
    onValg({ ...valg, live: false, strekk: { løype: løypa.løype, i }, drag: null, følg: null, startpunkt: null, farge })
  }
  const bytt = (retning: -1 | 1) =>
    drag ? tilDrag(drag.nr + retning) : tilStrekk(strekk ? strekk.i + retning : retning > 0 ? 0 : antall - 1)
  const heleLøpet = () =>
    onValg({ ...valg, strekk: null, drag: null, farge: valg.farge === 'fart' ? 'fart' : undefined })
  const følg = (id: string) =>
    onValg({ ...valg, følg: valg.følg === id ? null : id, følgRetning: valg.følg === id ? valg.følgRetning : true })
  const vekslLive = () => {
    if (valg.live) {
      onValg({ ...valg, live: false })
    } else {
      onValg({ ...valg, live: true, felles: false, samle: false, strekk: null, drag: null, startpunkt: null })
    }
  }
  /** Sammenligningen i ruta. Den gjelder strekkene, så den går ikke sammen med drag og live. */
  const kanSammenlignes = useMemo(
    () => alleSpor.filter((s) => (s.passeringer?.tider.filter((t) => t !== null).length ?? 0) > 1).length > 1,
    [alleSpor],
  )
  const panel = kanSammenlignes && !drag && !valg.live ? (valg.panel ?? null) : null
  const panelløype =
    strekk?.løype ??
    løypaFor(alleSpor, (panel === 'duell' ? valg.duell : valg.valgte)?.[0]) ??
    iLøypa?.løype ??
    ''
  const velgPanel = (nytt: 'sammenlign' | 'duell' | null) => {
    if (nytt === panel) return
    if (!nytt) {
      onValg({ ...valg, panel: null })
      return
    }
    const finnes = (id: string) => alleSpor.some((s) => s.id === id)
    const løype = strekk?.løype ?? løypaFor(alleSpor, valg.følg) ?? iLøypa?.løype ?? ''
    // De som sammenlignes, følger med mellom de to visningene.
    let valgte = (valg.valgte ?? []).filter(finnes)
    if (valgte.length < 2) valgte = førsteValgte(alleSpor, løype, valg.følg)
    const duell = valg.duell?.every(finnes) ? valg.duell : valgte.length > 1 ? ([valgte[0], valgte[1]] as const) : undefined
    // Hele sporet til alle, stående, som når et strekk velges: «Spill av» begynner forfra.
    klokke.pause()
    onValg({ ...valg, panel: nytt, valgte, duell, følg: null, startpunkt: null, felles: true })
    klokke.sett(klokke.til)
  }
  const skjulte = new Set(valg.skjult ?? [])
  /** Om løperne har poster felles, så «Poster» (felles start fra hver post) gir mening. */
  const samles = useMemo(
    () => kanSamles(alleSpor.filter((s) => !valg.skjult?.includes(s.id))),
    [alleSpor, valg.skjult],
  )
  /** Løperne venter på hverandre ved postene. */
  const samle = Boolean(valg.samle && valg.felles && samles && !utsnitt && !valg.startpunkt)
  /**
   * Løperen strekkene på tidslinja er regnet av: den som følges, ellers den
   * raskeste når alle starter samtidig. Uten felles start har hver løper sine.
   */
  const stripa = useMemo(() => {
    if (utsnitt || valg.live) return null
    const synlige = spor.filter((s) => s.passeringer && !valg.skjult?.includes(s.id))
    const varer = (s: Avspillingsspor) => {
      const tider = s.passeringer!.tider
      const mål = tider[tider.length - 1]
      return mål === null || mål === undefined ? Infinity : løpstid(s.punkter, mål, false, s.pauser) ?? Infinity
    }
    const hvem =
      synlige.find((s) => s.id === valg.følg) ??
      (valg.felles && !valg.startpunkt ? [...synlige].sort((a, b) => varer(a) - varer(b))[0] : undefined)
    if (!hvem) return null
    const deler = tidslinjestrekk(hvem, valg.felles)
    return deler.length > 1 ? { hvem, deler, løype: løypaTil(hvem.passeringer!) } : null
  }, [spor, utsnitt, valg.følg, valg.felles, valg.live, valg.skjult, valg.startpunkt])
  /** Løperen kartet følger, til linja øverst. Sammenligningen har sitt eget utsnitt. */
  const følges = panel ? undefined : spor.find((s) => s.id === valg.følg)
  /**
   * Løperen i grafen: den kartet følger, ellers den som er valgt i grafen,
   * ellers den første som har puls. I sammenligningen er det en av dem som er med.
   */
  const grafløpere = useMemo(() => {
    const med = iPanelet(valg)
    return spor.filter((s) => s.punkter.length > 1 && (med ? med.includes(s.id) : !valg.skjult?.includes(s.id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spor, valg.panel, valg.valgte, valg.duell, valg.skjult])
  const medPuls = useMemo(
    () => new Set(alleSpor.filter((s) => s.punkter.some((p) => p.p !== undefined)).map((s) => s.id)),
    [alleSpor],
  )
  const grafløper =
    grafløpere.find((s) => s.id === følges?.id) ??
    grafløpere.find((s) => s.id === grafvalg) ??
    grafløpere.find((s) => medPuls.has(s.id)) ??
    grafløpere[0]
  const fellestid = valg.felles || utsnitt || Boolean(valg.startpunkt)
  const grafstrekk = useMemo(
    () => (grafløper && !utsnitt && !valg.live ? tidslinjestrekk(grafløper, fellestid) : []),
    [grafløper, utsnitt, valg.live, fellestid],
  )
  /** Løperen som får starten justert nå, åpnet med stoppeklokka i lista. */
  const [justeres, setJusteres] = useState<string | null>(null)
  /** Skjult hos deg med øyet, og skjult for alle: tallet står i overskriften, så ingen blir borte. */
  const skjultHosDeg = alleSpor.filter((s) => skjulte.has(s.id))
  const antallSkjult = skjultHosDeg.length + skjultForAlle.length
  /** Øyet ved løperen: skjuler hen i kartet, eller tar hen fram igjen. */
  const skjul = (id: string) => {
    const neste = new Set(skjulte)
    if (neste.has(id)) neste.delete(id)
    else neste.add(id)
    onValg({ ...valg, skjult: [...neste], følg: neste.has(id) && valg.følg === id ? null : valg.følg })
  }
  const øye = (id: string, navn: string) => {
    const av = skjulte.has(id)
    return (
      <button
        className={av ? 'avspilling-oye av' : 'avspilling-oye'}
        onClick={() => skjul(id)}
        aria-pressed={!av}
        aria-label={av ? `Vis ${navn} i kartet` : `Skjul ${navn} i kartet`}
        title={av ? 'Vis i kartet' : 'Skjul i kartet'}
      >
        {av ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </button>
    )
  }

  const vedTastRef = useRef<(e: KeyboardEvent) => void>(() => {})
  vedTastRef.current = (e: KeyboardEvent) => {
    const iGlideren = fartRef.current?.contains(e.target as Node) ?? false
    if (e.key === 'Escape' && fartÅpen) {
      setFartÅpen(false)
      return
    }
    if ((iSkrivefelt(e.target) && !iGlideren) || e.metaKey || e.ctrlKey || e.altKey) return
    // Pilene flytter glideren når den har fokus.
    if (iGlideren && e.key.startsWith('Arrow')) return
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if ((e.key === 't' || e.key === 'T') && tv && !e.repeat) {
      e.preventDefault()
      if (påTv) setPåTv(false)
      else åpneTv()
    } else if ((e.key === 'g' || e.key === 'G') && !e.repeat && !påTv) {
      e.preventDefault()
      vekslGraf()
    } else if (e.key === ' ') {
      e.preventDefault()
      klokke.veksle()
    } else if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') {
      e.preventDefault()
      if (valg.live) onValg({ ...valg, live: false })
      klokke.settFart(nesteFart(klokke.fart, e.key === '+' || e.key === '=' ? 1 : -1))
    } else if (side && utsnitt && !e.shiftKey) {
      e.preventDefault()
      bytt(side)
    } else if (side) {
      e.preventDefault()
      if (valg.live) onValg({ ...valg, live: false })
      klokke.sett(klokke.t + (e.shiftKey && !utsnitt ? 60_000 : 10_000) * side)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      bytt(e.key === 'ArrowUp' ? -1 : 1)
    } else if (e.key === 'Escape') {
      if (visning) setVisning(false)
      else if (panel) velgPanel(null)
      else if (utsnitt) heleLøpet()
      else onLukk?.()
    }
  }
  useEffect(() => {
    const lytter = (e: KeyboardEvent) => vedTastRef.current(e)
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [])

  // Strekket som er valgt, holdes synlig i raden med alle strekkene.
  const valgtBrikke = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    valgtBrikke.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [strekk?.løype, strekk?.i, drag?.løype, drag?.nr])

  const fraPunktet = !utsnitt && Boolean(valg.startpunkt)
  const tidstekst = valg.felles || utsnitt || fraPunktet
    ? varighet(klokke.t - klokke.fra)
    : KLOKKESLETT.format(klokke.t)
  const farge = gjeldendeFarge(valg)
  const etterFart = farge === 'fart'
  /** Fargevalgene strekk for strekk: tiden, vegvalget og løperen. */
  const strekkfarger: { farge: Sporfarge; navn: string; tittel: string }[] = [
    {
      farge: 'plass',
      navn: 'Tid',
      tittel: `Grønt for den raskeste på ${drag ? 'draget' : 'strekket'}, mot rødt for den tregeste`,
    },
    ...(vegvalg.length > 1
      ? [{ farge: 'vegvalg' as const, navn: 'Vegvalg', tittel: 'Løperne som tok omtrent samme vei, får samme farge' }]
      : []),
    { farge: 'løper', navn: 'Løper', tittel: 'Hver løper i sin egen farge' },
  ]

  /** Linja øverst, til å bla i strekkene eller dragene. */
  const nav =
    strekk && iLøypa
      ? {
          navn: 'Strekk for strekk',
          slag: 'strekk',
          tittel: navnet,
          under: `Strekk ${strekk.i + 1} av ${antall}`,
          i: strekk.i,
          brikker: iLøypa.strekk.map((st) => st.navn),
          løype: iLøypa.løype,
          løyper,
          byttLøype: (id: string) => {
            const til = løyper.find((l) => l.løype === id)
            if (til) tilStrekk(Math.min(strekk.i, til.strekk.length - 1), til)
          },
        }
      : drag && iDragløypa
        ? {
            navn: 'Drag for drag',
            slag: 'drag',
            tittel: `Drag ${drag.nr + 1} av ${iDragløypa.drag.length}`,
            under: iDragløypa.drag[drag.nr] ?? '',
            i: drag.nr,
            brikker: iDragløypa.drag,
            løype: iDragløypa.løype,
            løyper: dragløyper,
            byttLøype: (id: string) => {
              const til = dragløyper.find((l) => l.løype === id)
              if (til) tilDrag(Math.min(drag.nr, til.drag.length - 1), til)
            },
          }
        : null

  /** Strekket det løpes på nå, til stripa på TV-en: det som er valgt, ellers der løperen på tidslinja er. */
  const tvstrekk = nav?.tittel ?? stripa?.deler.find((d) => klokke.t >= d.fra && klokke.t < d.til)?.navn ?? ''
  const tvløpere = spor.filter((s) => !(iPanelet(valg) ? !iPanelet(valg)!.includes(s.id) : skjulte.has(s.id)))

  return (
    <>
    <div className="avspilling-ramme">
    {påTv && (
      <button className="tv-lukk" onClick={() => setPåTv(false)} title="Avslutt TV-visningen (Esc)">
        <X aria-hidden="true" /> Avslutt TV-visningen
      </button>
    )}
    <div className="avspilling-rutenett">
    <div className="avspilling-topp">
    {nav && (
      <div className="avspilling-strekknav" role="group" aria-label={nav.navn}>
        <div className="avspilling-strekkrad">
          <button
            className="avspilling-pil"
            onClick={() => bytt(-1)}
            disabled={nav.i <= 0}
            aria-label={`Forrige ${nav.slag}`}
            title={`Forrige ${nav.slag} (←)`}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <div className="avspilling-strekktittel" aria-live="polite">
            <strong>{nav.tittel}</strong>
            <small>
              {nav.under}
              {nav.løyper.length > 1 && (
                <>
                  {' · '}
                  <select value={nav.løype} onChange={(e) => nav.byttLøype(e.target.value)} aria-label="Løype i avspillingen">
                    {nav.løyper.map((l) => (
                      <option key={l.løype} value={l.løype}>
                        {l.navn}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </small>
            {spor.length === 0 && (
              <small className="avspilling-strekktom">Ingen har tider på dette {drag ? 'draget' : 'strekket'}</small>
            )}
          </div>
          <button
            className="avspilling-pil"
            onClick={() => bytt(1)}
            disabled={nav.i >= nav.brikker.length - 1}
            aria-label={`Neste ${nav.slag}`}
            title={`Neste ${nav.slag} (→)`}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        <div className="avspilling-strekkbrikker" role="list" aria-label={drag ? 'Alle dragene' : 'Alle strekkene'}>
          {nav.brikker.map((navnet, i) => (
            <button
              key={i}
              role="listitem"
              ref={i === nav.i ? valgtBrikke : undefined}
              className={i === nav.i ? 'valgt' : undefined}
              aria-current={i === nav.i ? 'true' : undefined}
              onClick={() => (drag ? tilDrag(i) : tilStrekk(i))}
              title={navnet}
              aria-label={`${drag ? 'Drag' : 'Strekk'} ${i + 1}: ${navnet}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    )}
    {følges && (
      <div className="avspilling-folger" role="group" aria-label={`Kartet følger ${følges.navn}`}>
        <span className="avspilling-folger-navn" title={følges.navn}>
          <span className="avspilling-lapp i-lista" style={{ '--farge': følges.farge } as CSSProperties} aria-hidden="true">
            {korte.get(følges.id)}
          </span>
          <span className="avspilling-navn">{følges.navn}</span>
        </span>
        {onKamera && (
          <div className="avspilling-modus" role="group" aria-label="Hvordan kartet følger løperen">
            <button
              aria-pressed={kamera.kamera === 'oversikt'}
              onClick={() => onKamera({ ...kamera, kamera: 'oversikt' })}
              title="Kartet står stille på de neste strekkene, og glir videre når løperen er gjennom dem"
            >
              Oversikt
            </button>
            <button
              aria-pressed={kamera.kamera === 'bakfra' || (kamera.kamera === '3d' && !kan3D)}
              onClick={() => onKamera({ ...kamera, kamera: 'bakfra' })}
              title="Kameraet følger bak løperen, med veien videre oppover i bildet"
            >
              Bakfra
            </button>
            {kan3D && (
              <button
                aria-pressed={kamera.kamera === '3d'}
                onClick={() => onKamera({ ...kamera, kamera: '3d' })}
                title="Bak løperen, skrått ned på kartet over terrenget"
              >
                3D
              </button>
            )}
          </div>
        )}
        {kamera.kamera === 'oversikt' && (
          <button
            className={valg.følgRetning !== false ? 'avspilling-ikon valgt' : 'avspilling-ikon'}
            aria-pressed={valg.følgRetning !== false}
            aria-label="Kursen opp"
            onClick={() => onValg({ ...valg, følgRetning: valg.følgRetning === false })}
            title={
              valg.følgRetning !== false
                ? 'Kartet dreies så strekkene framover går oppover, og bare der løypa svinger mye. Trykk for å låse nord opp.'
                : 'Drei kartet så strekkene framover går oppover (kursen opp)'
            }
          >
            <Compass aria-hidden="true" />
          </button>
        )}
        <button className="avspilling-ikon" onClick={() => følg(følges.id)} aria-label="Slutt å følge" title="Slutt å følge løperen">
          <X aria-hidden="true" />
        </button>
      </div>
    )}
    </div>
    <div
      className={sammen ? 'avspilling sammen' : 'avspilling'}
      role="group"
      aria-label="Avspilling av spor"
      data-omvisning="avspilling"
    >
      <div className="avspilling-rad">
        <button
          className="avspilling-spill"
          onClick={() => klokke.veksle()}
          aria-label={klokke.spiller ? 'Pause' : 'Spill av'}
          title={klokke.spiller ? 'Pause (mellomrom)' : 'Spill av (mellomrom)'}
        >
          {klokke.spiller ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
        <div className="avspilling-tidslinje">
        <input
          type="range"
          className="avspilling-tid"
          min={klokke.fra}
          max={Math.max(klokke.til, klokke.fra + 1)}
          step={1000}
          value={klokke.t}
          onChange={(e) => {
            if (valg.live) onValg({ ...valg, live: false })
            klokke.sett(Number(e.target.value))
          }}
          aria-label="Tid"
          aria-valuetext={tidstekst}
        />
        {stripa && klokke.til > klokke.fra && (
          <div
            className="avspilling-stripe"
            role="group"
            aria-label={`Strekkene til ${stripa.hvem.navn} på tidslinja`}
          >
            {stripa.deler.map((d) => {
              const andel = (t: number) => ((t - klokke.fra) / (klokke.til - klokke.fra)) * 100
              const nå = klokke.t >= d.fra && klokke.t < d.til
              return (
                <button
                  key={d.i}
                  className={nå ? 'nå' : undefined}
                  style={{ left: `${andel(d.fra)}%`, width: `${andel(d.til) - andel(d.fra)}%` }}
                  onClick={() => tilStrekk(d.i, løyper.find((l) => l.løype === stripa.løype))}
                  title={`${d.navn}: vis bare dette strekket (delt etter ${samle ? 'den siste ved hver post' : stripa.hvem.navn})`}
                  aria-label={`Strekk ${d.i + 1}: ${d.navn}`}
                >
                  <span aria-hidden="true">{d.i + 1}</span>
                </button>
              )
            })}
          </div>
        )}
        </div>
        <span className="avspilling-klokke">
          {tidstekst}
          {klokke.pausenNå && <small>pause</small>}
        </span>
        {onOppdater && (
          <button
            className={oppdaterer ? 'avspilling-ikon laster' : 'avspilling-ikon'}
            onClick={onOppdater}
            disabled={oppdaterer}
            aria-label="Oppdater spor"
            title="Hent nye spor og punkter fra serveren uten å laste kartet på nytt"
          >
            <RefreshCw aria-hidden="true" />
          </button>
        )}
        <button
          className="avspilling-ikon"
          onClick={vekslSammen}
          aria-expanded={!sammen}
          aria-label={sammen ? 'Vis valgene' : 'Skjul valgene'}
          title={sammen ? 'Vis valgene' : 'Skjul valgene, så kartet får plassen'}
        >
          {sammen ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </button>
        {onLukk && !påTv && (
          <button
            className="avspilling-ikon"
            onClick={onLukk}
            aria-label="Avslutt avspillingen"
            title="Avslutt avspillingen (Esc)"
          >
            <X aria-hidden="true" />
          </button>
        )}
      </div>
      {!sammen && (
      <>
      {grafÅpen && !påTv && grafløper && (
        <Fartpulsgraf
          klokke={klokke}
          spor={grafløpere}
          korte={korte}
          løper={grafløper}
          onLøper={(id) => {
            setGrafvalg(id)
            // Følger kartet en løper, bytter det med grafen: de viser den samme.
            if (følges) onValg({ ...valg, følg: id })
          }}
          felles={fellestid}
          strekk={grafstrekk}
          onSøk={valg.live ? () => onValg({ ...valg, live: false }) : undefined}
          kartlag={kartlag}
        />
      )}
      <div className="avspilling-rad avspilling-valg">
        <div className="avspilling-fart" ref={fartRef}>
          <button
            className="avspilling-fartknapp"
            aria-expanded={fartÅpen}
            aria-label={`Fart ${klokke.fart}×`}
            title="Hvor fort tiden går (− og + på tastaturet)"
            onClick={() => setFartÅpen((å) => !å)}
          >
            {klokke.fart}×
          </button>
          {fartÅpen && (
            <div className="avspilling-fartvelger" role="group" aria-label="Fart">
              <input
                type="range"
                min={0}
                max={GLIDER_MAKS}
                step={1}
                value={gliderFraFart(klokke.fart)}
                onChange={(e) => settFart(fartFraGlider(Number(e.target.value)))}
                aria-label="Fart"
                aria-valuetext={`${klokke.fart}×`}
                autoFocus
              />
              <div className="avspilling-fartshakk">
                {FARTSHAKK.map((h) => (
                  <button
                    key={h}
                    className={klokke.fart === h ? 'valgt' : undefined}
                    style={{ left: `${(gliderFraFart(h) / GLIDER_MAKS) * 100}%` }}
                    onClick={() => settFart(h)}
                  >
                    {h}×
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="avspilling-modus avspilling-start" role="group" aria-label="Start">
          <button
            aria-pressed={!valg.live && !valg.felles && !utsnitt && !fraPunktet}
            disabled={utsnitt}
            onClick={() => onValg({ ...valg, felles: false, samle: false, startpunkt: null, live: false })}
            aria-label="Egen start"
            title="Hver løper starter når hen faktisk startet, med klokkeslett"
          >
            Egen
          </button>
          <button
            aria-pressed={!valg.live && !samle && (valg.felles || utsnitt || fraPunktet)}
            disabled={utsnitt}
            aria-label={fraPunktet ? 'Fellesstart fra punktet' : 'Fellesstart'}
            onClick={() => onValg({ ...valg, felles: true, samle: false, startpunkt: null, live: false })}
            title={
              utsnitt
                ? `Et ${drag ? 'drag spilles alltid med felles start' : 'strekk spilles alltid med felles start ved posten'}`
                : fraPunktet
                  ? 'Alle starter samtidig fra punktet du valgte i kartet. Trykk for å ta punktet bort.'
                  : 'Alle starter samtidig, framfor slik de faktisk løp. Høyreklikk eller hold fingeren i kartet (eller Alt og et trykk) for felles start fra et punkt.'
            }
          >
            {fraPunktet ? (
              <>
                Punkt <X aria-hidden="true" />
              </>
            ) : (
              'Felles'
            )}
          </button>
          {samles && (
            <button
              aria-pressed={!valg.live && samle}
              disabled={utsnitt}
              aria-label="Fellesstart fra hver post"
              onClick={() => onValg({ ...valg, felles: true, samle: true, startpunkt: null, live: false })}
              title="Løperne venter på hverandre ved postene, og alle tar fatt på neste strekk samtidig"
            >
              Poster
            </button>
          )}
          {kanLive && (
            <button
              className={valg.live ? 'avspilling-live på' : 'avspilling-live'}
              aria-pressed={Boolean(valg.live)}
              onClick={vekslLive}
              aria-label="Live"
              title={
                valg.live
                  ? 'Sanntid er på (1 min forsinkelse for jevnt spor, 1× fart). Trykk for å slå av.'
                  : 'Følg løpet i sanntid (1 min forsinkelse) med automatisk oppdatering fra serveren'
              }
            >
              <Radio aria-hidden="true" />
              <span className="lang">Live</span>
            </button>
          )}
        </div>
        {løyper.length > 0 && (
          <div className="avspilling-modus" role="group" aria-label="Hva som spilles">
            <button aria-pressed={!utsnitt} onClick={heleLøpet} aria-label="Hele løpet" title="Hele løpet, med alle løperne">
              Hele
            </button>
            {dragløyper.length > 0 && (
              <button
                aria-pressed={drag !== null}
                onClick={() => !drag && tilDrag(0)}
                aria-label="Drag for drag"
                title="Ett drag om gangen, uten pausene, med alle fra start samtidig"
              >
                Drag
              </button>
            )}
            <button
              aria-pressed={strekk !== null}
              onClick={() => !strekk && tilStrekk(0)}
              aria-label="Strekk for strekk"
              title="Ett strekk om gangen, med alle fra posten samtidig"
            >
              Strekk
            </button>
          </div>
        )}
        {!påTv && (
          <button
            className={grafÅpen ? 'avspilling-ikon avspilling-grafknapp valgt' : 'avspilling-ikon avspilling-grafknapp'}
            onClick={vekslGraf}
            aria-pressed={grafÅpen}
            aria-label="Graf med fart og puls"
            title="Graf med fart og puls gjennom løpet, for én løper (G)"
          >
            <Activity aria-hidden="true" />
          </button>
        )}
        {tv && !påTv && (
          <button
            className="avspilling-ikon avspilling-tvknapp"
            onClick={åpneTv}
            aria-label="TV-visning"
            title="TV-visning: kartet alene i fullskjerm, til en skjerm som deles med en TV (T)"
          >
            <Tv aria-hidden="true" />
          </button>
        )}
        <button
          className={visning ? 'avspilling-ikon valgt' : 'avspilling-ikon'}
          onClick={() => setVisning((v) => !v)}
          aria-expanded={visning}
          aria-label="Visning"
          title="Visning: spor bak løperen og farge etter fart"
        >
          <SlidersHorizontal aria-hidden="true" />
        </button>
      </div>
      {visning && (
        <div className="avspilling-rad avspilling-visning">
          <span className="avspilling-visningsnavn" aria-hidden="true">
            Spor bak
          </span>
<Halevelger hale={valg.hale ?? null} strekk={strekk !== null} onHale={(hale) => onValg({ ...valg, hale })} />
          <button
            className="avspilling-bryter"
            aria-pressed={etterFart}
            onClick={() => onValg({ ...valg, farge: etterFart ? undefined : 'fart' })}
            title="Rødt der løperen gikk tregt, grønt der det gikk fort. Kanten av sporet har fargen til løperen."
          >
            Farge etter fart
          </button>
          {!påTv && (
            <button className="avspilling-bryter avspilling-grafvalg" aria-pressed={grafÅpen} onClick={vekslGraf}>
              <Activity aria-hidden="true" /> Graf med fart og puls
            </button>
          )}
          {tv && !påTv && (
            <button className="avspilling-bryter avspilling-tvvalg" onClick={åpneTv}>
              <Tv aria-hidden="true" /> TV-visning
            </button>
          )}
          {onKamera && (
            <label className="avspilling-kameraslag" title="Rolig ser samme vei gjennom et strekk og dreier sjelden og sakte. Levende svinger med løperen, og kan gjøre noen kvalme.">
              Kamera bakfra{' '}
              <select
                value={kamera.slag}
                onChange={(e) => onKamera({ ...kamera, slag: e.target.value === 'levende' ? 'levende' : 'rolig' })}
              >
                <option value="rolig">Rolig</option>
                <option value="levende">Levende</option>
              </select>
            </label>
          )}
          {onKamera && kan3D && (
            <label className="avspilling-kameraslag" title="Hvor mye høydene overdrives når kartet vises i 3D. Huskes på enheten.">
              Høyder i 3D{' '}
              <select value={kamera.høyder} onChange={(e) => onKamera({ ...kamera, høyder: Number(e.target.value) })}>
                {HØYDER_3D.map((h) => (
                  <option key={h} value={h}>
                    {h === 1 ? 'Som de er' : `${String(h).replace('.', ',')} ganger`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {etterFart && (
            <span className="avspilling-fartsskala" aria-label="Fargene for fart">
              <span>Tregt</span>
              {FARTSFARGER.map((f) => (
                <span key={f} className="sporfarge" style={{ background: f }} aria-hidden="true" />
              ))}
              <span>Fort</span>
            </span>
          )}
        </div>
      )}
      <p className="avspilling-taster" aria-hidden="true">
        <kbd>Mellomrom</kbd> spill · <kbd>+</kbd><kbd>−</kbd> fart ·{' '}
        {nav ? (
          <>
            <kbd>←</kbd><kbd>→</kbd> {nav.slag} (⇧ 10 s)
          </>
        ) : (
          <>
            <kbd>←</kbd><kbd>→</kbd> 10 s (⇧ 1 min)
            {løyper.length > 0 && (
              <>
                {' '}
                · <kbd>↑</kbd><kbd>↓</kbd> strekk
              </>
            )}
          </>
        )}
        {' '}
        · <kbd>G</kbd> graf
        {tv && (
          <>
            {' '}
            · <kbd>T</kbd> TV
          </>
        )}
      </p>
      {løyper.length === 0 && utenTider > 0 && (
        <p className="avspilling-tom">
          Fant ingen løype i løypefila som sporene passer i, så strekkene kan ikke vises hver for seg.
        </p>
      )}
      </>
      )}
    </div>
    <div
      className={['avspilling-liste', listeSammen ? 'sammen' : '', panel ? 'stor' : ''].filter(Boolean).join(' ')}
      role="region"
      data-omvisning="avspilling-liste"
      aria-label={panel ? 'Sammenligning av løperne' : strekk ? 'Strekktider' : drag ? 'Dragtider' : 'Løperne'}
    >
      <button
        className="avspilling-listehode"
        onClick={vekslListe}
        aria-expanded={!listeSammen}
        title={listeSammen ? 'Vis løperne' : 'Skjul løperne, så kartet får plassen'}
      >
        <span>
          {panel
            ? `${panel === 'duell' ? 'To og to' : 'Sammenligning'} · ${strekk ? navnet : 'hele løpet'}`
            : utsnitt
            ? `${drag ? 'Dragtider' : 'Strekktider'} · ${tabell.length} ${tabell.length === 1 ? 'løper' : 'løpere'}`
            : `${spor.length} ${spor.length === 1 ? 'løper' : 'løpere'}`}
          {!panel && antallSkjult > 0 && ` · ${antallSkjult} skjult`}
        </span>
        {listeSammen ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
      </button>
      {!listeSammen && (
      <>
      {kanSammenlignes && !drag && !valg.live && (
        <div className="avspilling-modus avspilling-panelvalg" role="group" aria-label="Ruta viser">
          <button aria-pressed={!panel} onClick={() => velgPanel(null)}>
            {strekk ? 'Tider' : 'Løpere'}
          </button>
          <button
            aria-pressed={panel === 'sammenlign'}
            onClick={() => velgPanel('sammenlign')}
            title="Tiden bak og farten langs løypa, alle strekkene, tidstapet og hva som avgjorde"
          >
            Sammenlign
          </button>
          <button
            aria-pressed={panel === 'duell'}
            onClick={() => velgPanel('duell')}
            title="To løpere mot hverandre: hvem som tjente tid hvor, og om det var veien eller farten"
          >
            To og to
          </button>
        </div>
      )}
      {panel && (
        <Sporsammenligning
          spor={alleSpor}
          løype={panelløype}
          valg={valg}
          onValg={onValg}
          onStrekk={(i) => (i === null ? heleLøpet() : tilStrekk(i, løyper.find((l) => l.løype === panelløype)))}
          postplass={postplass}
          kartlag={kartlag}
        />
      )}
      {!panel && (
      <>
      {angreSkjult && (
        <p className="avspilling-angre" role="status">
          <span>{angreSkjult.navn} er skjult for alle.</span>
          <button
            disabled={forvalter?.id === angreSkjult.id && !forvalter.feil}
            onClick={() => void forvalt(angreSkjult.id, () => navngi!.skjul(angreSkjult.id, false))}
          >
            Angre
          </button>
        </p>
      )}
      {/* Fra den første som skjules, så veien tilbake står øverst, og ikke bare i øyet. */}
      {skjultHosDeg.length > 0 && (
        <p className="avspilling-angre skjult-hos-deg">
          <EyeOff aria-hidden="true" />
          <span>
            {skjultHosDeg.length === 1
              ? `${skjultHosDeg[0].navn} er skjult i kartet`
              : `${skjultHosDeg.length} løpere er skjult i kartet`}
          </span>
          <button onClick={() => onValg({ ...valg, skjult: [] })}>
            {skjultHosDeg.length === 1 ? 'Vis igjen' : 'Vis alle igjen'}
          </button>
        </p>
      )}
      {utsnitt && tabell.length > 0 && (
        <div className="avspilling-strekkfarge">
          <div className="avspilling-modus" role="group" aria-label="Farge på sporene">
            <span>Farge</span>
            {strekkfarger.map((f) => (
              <button
                key={f.farge}
                aria-pressed={farge === f.farge}
                onClick={() => onValg({ ...valg, farge: f.farge })}
                title={f.tittel}
              >
                {f.navn}
              </button>
            ))}
          </div>
          {farge === 'plass' && (
            <span className="avspilling-fartsskala" aria-label={`Fargene for tiden på ${drag ? 'draget' : 'strekket'}`}>
              <span>Raskest</span>
              {[0, 0.25, 0.5, 0.75, 1].map((a) => (
                <span key={a} className="sporfarge" style={{ background: plassfarge(a) }} aria-hidden="true" />
              ))}
              <span>Tregest</span>
            </span>
          )}
        </div>
      )}
      {strekk && vegvalg.length > 1 && (
        <>
          <ul className="avspilling-vegvalg" aria-label="Vegvalg på strekket">
            {vegvalg.map((v) => (
              <li key={v.navn}>
                {farge === 'vegvalg' && <span className="sporfarge" style={{ background: v.farge }} aria-hidden="true" />}
                <strong>{v.navn}</strong> {v.ider.length} {v.ider.length === 1 ? 'løper' : 'løpere'}, beste{' '}
                {varighet(v.beste)}
                {v.ider.length > 1 && <small> snitt {varighet(v.snitt)}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
      {utsnitt ? (
        tabell.length === 0 ? (
          <p className="avspilling-tom">
            {drag
              ? 'Ingen av sporene har både starten og slutten på dette draget.'
              : 'Ingen av sporene har tider på begge postene i dette strekket.'}
          </p>
        ) : (
          <div className="avspilling-tabell-rull">
            <table className="avspilling-tabell">
              <thead>
                <tr>
                  <th />
                  <th scope="col">Navn</th>
                  <th scope="col">Tid</th>
                  {vegvalg.length > 1 && (
                    <th scope="col" title="Løperne som tok omtrent samme vei, har samme bokstav">Vegvalg</th>
                  )}
                  <th scope="col" title={`Lengden løperen løp på ${drag ? 'draget' : 'strekket'}`}>Løpt</th>
                  {!drag && <th scope="col" title="Hvor mye lenger enn rett linje mellom postene">Omvei</th>}
                  <th scope="col" title="Minutter per kilometer løpt">Tempo</th>
                </tr>
              </thead>
              <tbody>
                {tabell.map((r) => {
                  const ute = Math.min(klokke.t - klokke.fra, r.tid)
                  return (
                    <tr key={r.id}>
                      <td>{r.plass}.</td>
                      <th scope="row" className={skjulte.has(r.id) ? 'avspilling-skjult' : undefined}>
                        {øye(r.id, r.navn)}
                        <span className="sporfarge" style={{ background: r.farge }} aria-hidden="true" />
                        <span className="avspilling-navn">{r.navn}</span>
                        {skjulte.has(r.id) && (
                          <button className="avspilling-visigjen" onClick={() => skjul(r.id)}>
                            Vis igjen
                          </button>
                        )}
                        {beregnet.has(r.id) && (
                          <small title="Tidene ved postene er regnet av sporet og løypa i løypefila"> regnet</small>
                        )}
                        {brikke.has(r.id) && (
                          <small title="Tidene ved postene er brikketidene fra Eventor"> brikke</small>
                        )}
                      </th>
                      <td>
                        {varighet(r.tid)}
                        {r.bak > 0 && <small>+{varighet(r.bak)}</small>}
                        {/* Står alltid, så raden ikke endrer høyde når løperen kommer fram. */}
                        <small
                          className="avspilling-underveis"
                          style={{ visibility: ute < r.tid ? 'visible' : 'hidden' }}
                        >
                          {varighet(Math.max(0, ute))}
                        </small>
                      </td>
                      {vegvalg.length > 1 && <td>{vegvalgFor.get(r.id)?.navn ?? '–'}</td>}
                      <td>{r.lengde === null ? '–' : `${Math.round(r.lengde)} m`}</td>
                      {!drag && <td>{r.omvei === null ? '–' : `${Math.round(r.omvei * 100)} %`}</td>}
                      <td>{r.tempo === null ? '–' : `${varighet(r.tempo * 1000)}/km`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
      <ul className="avspilling-lopere">
        {spor.map((s) => {
          const ute = løpstid(s.punkter, klokke.t, valg.felles, s.pauser)
          const følges = valg.følg === s.id
          if (navngis?.id === s.id) {
            return (
              <li key={s.id}>
                <form
                  className="avspilling-navngi"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void lagreNavn()
                  }}
                >
                  <input
                    autoFocus
                    value={navngis.navn}
                    maxLength={60}
                    aria-label={`Nytt navn på ${s.navn}`}
                    onChange={(e) => setNavngis({ id: s.id, navn: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation()
                        setNavngis(null)
                      }
                    }}
                  />
                  <button type="submit">Lagre</button>
                  <button type="button" onClick={() => setNavngis(null)}>
                    Avbryt
                  </button>
                  {navngis.feil && <small role="alert">{navngis.feil}</small>}
                  {/* Skjul for alle eller slett: varig, for hele laget og publikum. */}
                  <div className="avspilling-forvalt">
                    {navngis.slette ? (
                      <>
                        <span>Slette sporet for godt?</span>
                        <button
                          type="button"
                          className="fare"
                          disabled={forvalter?.id === s.id && !forvalter.feil}
                          onClick={() => void forvalt(s.id, () => navngi!.slett(s.id))}
                        >
                          Slett
                        </button>
                        <button type="button" onClick={() => setNavngis({ ...navngis, slette: false })}>
                          Nei
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={forvalter?.id === s.id && !forvalter.feil}
                          onClick={() =>
                            void forvalt(s.id, async () => {
                              await navngi!.skjul(s.id, true)
                              setSistSkjult(s.id)
                            })
                          }
                          title="Sporet spilles ikke av for noen. Løperen står nederst i lista, der hen kan vises igjen."
                        >
                          <EyeOff aria-hidden="true" /> Skjul for alle
                        </button>
                        <button type="button" onClick={() => setNavngis({ ...navngis, slette: true })}>
                          <Trash2 aria-hidden="true" /> Slett sporet …
                        </button>
                      </>
                    )}
                  </div>
                  {forvalter?.id === s.id && forvalter.feil && <small role="alert">{forvalter.feil}</small>}
                </form>
              </li>
            )
          }
          return (
            // Ikke klassen `skjult`: den er bare for skjermlesere, og raden ble usynlig.
            <li key={s.id} className={skjulte.has(s.id) ? 'avspilling-skjult' : undefined}>
              {øye(s.id, s.navn)}
              <button
                className={følges ? 'følges' : undefined}
                aria-pressed={skjulte.has(s.id) ? undefined : følges}
                // Er løperen skjult, tar et trykk hvor som helst på raden hen fram igjen.
                onClick={() => (skjulte.has(s.id) ? skjul(s.id) : følg(s.id))}
                title={
                  skjulte.has(s.id) ? 'Vis løperen i kartet igjen' : følges ? 'Slutt å følge løperen' : 'La kartet følge løperen'
                }
              >
                {/* Lappen slik den står ved løperen i kartet, så navnet kan finnes igjen. */}
                <span className="avspilling-lapp i-lista" style={{ '--farge': s.farge } as CSSProperties} aria-hidden="true">
                  {korte.get(s.id)}
                </span>
                <span className="avspilling-navn">{s.navn}</span>
                {følges && <LocateFixed aria-label="følges" />}
                <small>{skjulte.has(s.id) ? 'Vis igjen' : ute === null ? 'ikke startet' : varighet(ute)}</small>
              </button>
              {justertStart && !valg.live && (følges || justeres === s.id || justertStart.ms[s.id]) && (
                <button
                  className={justertStart.ms[s.id] ? 'avspilling-oye endret' : 'avspilling-oye'}
                  onClick={() => setJusteres((j) => (j === s.id ? null : s.id))}
                  aria-expanded={justeres === s.id}
                  aria-label={`Juster starten til ${s.navn}`}
                  title={
                    justertStart.ms[s.id]
                      ? `Starten er flyttet ${sekundtekst(justertStart.ms[s.id])}`
                      : 'Juster starten, når løperen ligger for langt fram eller bak'
                  }
                >
                  <Timer aria-hidden="true" />
                </button>
              )}
              {navngi?.kan(s.id) && (
                <button
                  className="avspilling-oye"
                  onClick={() => setNavngis({ id: s.id, navn: s.navn })}
                  aria-label={`Endre navn, skjul eller slett sporet til ${s.navn}`}
                  title="Nytt navn, skjul for alle eller slett sporet"
                >
                  <Pencil aria-hidden="true" />
                </button>
              )}
              {justertStart && justeres === s.id && (
                <div className="avspilling-juster" role="group" aria-label={`Starten til ${s.navn}`}>
                  <div>
                    {[-10, -1].map((sek) => (
                      <button key={sek} onClick={() => justertStart.sett(s.id, (justertStart.ms[s.id] ?? 0) + sek * 1000)}>
                        −{-sek} s
                      </button>
                    ))}
                    <output aria-label="Starten er flyttet">{sekundtekst(justertStart.ms[s.id] ?? 0)}</output>
                    {[1, 10].map((sek) => (
                      <button key={sek} onClick={() => justertStart.sett(s.id, (justertStart.ms[s.id] ?? 0) + sek * 1000)}>
                        +{sek} s
                      </button>
                    ))}
                  </div>
                  <div>
                    {!samle && !valg.startpunkt && (
                      <button
                        onClick={() => justertStart.herfra(s.id)}
                        title="Spill av til løperen går ut fra start, og trykk her"
                      >
                        Startet der hen er nå
                      </button>
                    )}
                    <button disabled={!justertStart.ms[s.id]} onClick={() => justertStart.sett(s.id, 0)}>
                      Nullstill
                    </button>
                  </div>
                  <small>Pluss flytter løperen fram i sporet. Gjelder bare hos deg.</small>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      )}
      {/* Skjult for alle: alltid framme, også strekk for strekk, så løperen kan finnes og vises igjen. */}
      {navngi && skjultForAlle.length > 0 && (
        <section className="avspilling-skjulte" aria-label="Skjult for alle">
          <h3>Skjult for alle</h3>
          <ul className="avspilling-lopere">
            {skjultForAlle.map((s) => {
              const opptatt = forvalter?.id === s.id && !forvalter.feil
              return (
                <li key={s.id}>
                  <button
                    className="avspilling-vis"
                    disabled={opptatt}
                    onClick={() => void forvalt(s.id, () => navngi.skjul(s.id, false))}
                    aria-label={`Vis ${s.navn} for alle igjen`}
                    title="Vis for alle igjen"
                  >
                    <EyeOff aria-hidden="true" />
                    <span className="avspilling-navn">{s.navn}</span>
                    <small>Vis igjen</small>
                  </button>
                  <button
                    className="avspilling-oye"
                    disabled={opptatt}
                    onClick={() => {
                      if (window.confirm(`Slette sporet til ${s.navn} for godt?`)) {
                        void forvalt(s.id, () => navngi.slett(s.id))
                      }
                    }}
                    aria-label={`Slett sporet til ${s.navn}`}
                    title="Slett sporet for godt"
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                  {forvalter?.id === s.id && forvalter.feil && <small role="alert">{forvalter.feil}</small>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      </>
      )}
      {!panel && handlinger && (
        <div className="avspilling-handlinger">{handlinger}</div>
      )}
      </>
      )}
    </div>
    </div>
    </div>
    {påTv && tv && (
      <Tvvisning
        klokke={klokke}
        tittel={tv.tittel}
        undertittel={tv.undertittel}
        løpere={tvløpere}
        strekk={tvstrekk}
        tid={tidstekst}
        lengde={valg.felles || utsnitt || fraPunktet ? varighet(klokke.til - klokke.fra) : ''}
        onLukk={() => setPåTv(false)}
        onTilpass={tv.onTilpass}
        onSkala={tv.onSkala}
      />
    )}
    </>
  )
}

/**
 * «Spor bak»: «Alt» (hele sporet), eller en lengde ned til sekunder, skrevet
 * inn (`lesHale`, tatt i bruk med Enter eller når feltet forlates) eller
 * stilt med − og +: ett sekund om gangen, ti med Shift, og holdt inne går de
 * av seg selv, fortere etter en stund. Escape og tekst som ikke kan leses,
 * setter tilbake det som gjelder. Strekk for strekk viser alltid hele
 * strekket, og da er velgeren låst på «Alt».
 */
function Halevelger({
  hale,
  strekk,
  onHale,
}: {
  hale: number | null
  strekk: boolean
  onHale: (hale: number | null) => void
}) {
  const [tekst, setTekst] = useState(() => haletekst(hale))
  const [feil, setFeil] = useState(false)
  useEffect(() => {
    setTekst(haletekst(hale))
    setFeil(false)
  }, [hale])
  const bruk = () => {
    const ny = lesHale(tekst)
    if (ny === undefined) {
      setTekst(haletekst(hale))
      setFeil(false)
      return
    }
    setTekst(haletekst(ny))
    if (ny !== hale) onHale(ny)
  }
  // `nå` er lengden som gjelder, også mellom to tegninger mens knappen holdes.
  const nå = useRef(hale)
  nå.current = hale
  const holdt = useRef<ReturnType<typeof setTimeout> | null>(null)
  const steg = (retning: 1 | -1, stort: boolean) => {
    const ny = stegHale(nå.current, retning, stort)
    nå.current = ny
    onHale(ny)
  }
  const slipp = () => {
    if (holdt.current) clearTimeout(holdt.current)
    holdt.current = null
  }
  const hold = (retning: 1 | -1, stort: boolean) => {
    slipp()
    steg(retning, stort)
    const neste = (ganger: number) => {
      holdt.current = setTimeout(
        () => {
          steg(retning, stort)
          neste(ganger + 1)
        },
        ganger === 0 ? 400 : ganger < 10 ? 120 : 40,
      )
    }
    neste(0)
  }
  useEffect(() => slipp, [])
  const alt = strekk || hale === null
  const knapp = (retning: 1 | -1) => (
    <button
      type="button"
      className="avspilling-halesteg"
      disabled={strekk || (retning < 0 && hale !== null && hale <= 1000)}
      aria-label={retning > 0 ? 'Lengre spor bak, ett sekund' : 'Kortere spor bak, ett sekund'}
      title={
        retning > 0
          ? 'Ett sekund lengre, ti med Shift (hold inne for flere)'
          : 'Ett sekund kortere, ti med Shift (hold inne for flere)'
      }
      onPointerDown={(e) => {
        if (e.button !== 0) return
        // Fanget, så knappen slippes også når pekeren går av den.
        e.currentTarget.setPointerCapture?.(e.pointerId)
        hold(retning, e.shiftKey)
      }}
      onPointerUp={slipp}
      onPointerCancel={slipp}
      onLostPointerCapture={slipp}
      // Tastaturet (Enter og mellomrom) gir et trykk uten peker.
      onClick={(e) => {
        if (e.detail === 0) steg(retning, e.shiftKey)
      }}
    >
      {retning > 0 ? <Plus aria-hidden="true" /> : <Minus aria-hidden="true" />}
    </button>
  )
  return (
    <div
      className="avspilling-modus avspilling-hale"
      role="group"
      aria-label="Spor bak"
      title={strekk ? 'Strekk for strekk vises alltid hele strekket bak løperen' : undefined}
    >
      <button
        type="button"
        aria-pressed={alt}
        disabled={strekk}
        onClick={() => onHale(null)}
        aria-label="Hele sporet"
        title="Hele sporet"
      >
        Alt
      </button>
      {knapp(-1)}
      <input
        className={['avspilling-halefelt', alt ? '' : 'på', feil ? 'feil' : ''].filter(Boolean).join(' ')}
        type="text"
        inputMode="numeric"
        value={strekk ? '' : tekst}
        disabled={strekk}
        placeholder="—"
        aria-label="Spor bak, lengde"
        title="Lengden på sporet bak løperen: 45 er sekunder, 1:30 er minutter og sekunder. Tomt er hele sporet."
        onChange={(e) => {
          setTekst(e.target.value)
          setFeil(lesHale(e.target.value) === undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setTekst(haletekst(hale))
            setFeil(false)
            e.currentTarget.blur()
          }
        }}
        onBlur={bruk}
      />
      {knapp(1)}
    </div>
  )
}
