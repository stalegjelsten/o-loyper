/**
 * Avspilling av spor over kartet. Se docs/avspilling-av-spor.md.
 *
 * Tiden går i en egen klokke utenfor React: kartet og linja under det lytter
 * på den og tegner seg selv, så resten av appen ikke tegnes på nytt mange
 * ganger i sekundet mens et spor spilles av.
 */
import type { Kameraslag } from './kamera'
import { gaflingId } from './klokkelop'
import { SPOR_HULL_MS } from './loggspor'
import { type Passeringer, sistFør, sporVed, type Tidspunkt } from './lopsspor'

/** Det som tegnes i kartet: hvert spor med tid, i kartkoordinater. */
export interface Avspillingsspor {
  id: string
  navn: string
  farge: string
  punkter: Tidspunkt[]
  /** Når løperen var ved postene, til strekkanalysen. */
  passeringer?: Passeringer | null
  /**
   * Passeringene er regnet i appen av sporet og en løype i løypefila
   * (`finnPasseringer`), ikke stemplet av klokka eller på serveren.
   */
  beregnet?: boolean
  /** Farten (m/s) som gir rødt og grønt med «Farge etter fart», se `fartsskala`. */
  fartsskala?: [number, number] | null
  /**
   * Postene i løypa løperen løp (`passeringer.løype`), som id-er i løypefila:
   * starten, postene og målet, i samme rekkefølge som `passeringer.tider`.
   * Med dem kjennes et strekk igjen i en annen løype som har det samme
   * (`iStrekk`), så klasser som er slått sammen, kan sammenlignes.
   */
  poster?: readonly string[]
  /**
   * Når løperen ventet på de andre ved postene, i sporets tid: bare med felles
   * start fra hver post (`samletVedPostene` i lib/avspillingstid.ts).
   */
  pauser?: readonly (readonly [number, number])[]
}

/** Løypa sporet ble løpt i. Er den gaflet, er hver gafling en løype for seg: strekkene er ulike. */
export const løypaTil = (p: Pick<Passeringer, 'løype' | 'gafling'>): string =>
  p.gafling ? gaflingId(p.løype, p.gafling) : p.løype

/** Et strekk i en løype: fra post `i` (0 er starten) til post `i + 1`. */
export interface Strekkvalg {
  løype: string
  i: number
}

/** Et drag i en intervalløype: løypa i løypefila (også når den er gaflet), og draget fra 0. */
export interface Dragvalg {
  løype: string
  nr: number
}

/** Det resultatsida åpner avspillingen i: strekket eller draget som ble trykket i tabellen, eller ingen av dem. */
export interface Avspillingsstart {
  strekk: Strekkvalg | null
  drag: Dragvalg | null
}

const heltall = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/**
 * Leser strekket og draget fra resultatsida (`server/src/lopsside.ts`): fra
 * meldingen den sender i forhåndsvisningen, `{ strekk: { løype, i } }` eller
 * `{ drag: { løype, nr } }`. Det som ikke kan stemme, er `null`.
 */
export function lesAvspillingsstart(rå: unknown): Avspillingsstart {
  const { strekk, drag } = (rå && typeof rå === 'object' ? rå : {}) as { strekk?: unknown; drag?: unknown }
  const s = (strekk ?? {}) as Partial<Strekkvalg>
  const d = (drag ?? {}) as Partial<Dragvalg>
  return {
    strekk: typeof s.løype === 'string' && heltall(s.i) ? { løype: s.løype, i: s.i } : null,
    drag: typeof d.løype === 'string' && heltall(d.nr) ? { løype: d.løype, nr: d.nr } : null,
  }
}

/** Det samme fra adressen til avspillingen: `?loype=…&strekk=…` eller `?loype=…&drag=…`. */
export function avspillingsstartFraSøk(søk: string): Avspillingsstart {
  const p = new URLSearchParams(søk)
  const løype = p.get('loype') || undefined
  const tall = (navn: string) => (p.get(navn) ? Number(p.get(navn)) : undefined)
  return lesAvspillingsstart({ strekk: { løype, i: tall('strekk') }, drag: { løype, nr: tall('drag') } })
}

export interface Avspillingsvalg {
  /** Alle starter samtidig, framfor slik de faktisk løp. */
  felles: boolean
  /**
   * Felles start fra hver post (sammen med `felles`): løperne venter på
   * hverandre ved postene de har felles, og tar fatt på neste strekk
   * samtidig. Gjelder ikke sammen med et strekk, et drag eller et punkt.
   */
  samle?: boolean
  /** Bare de siste så mange ms av sporet, eller hele. */
  hale: number | null
  /**
   * Bare dette strekket: sporene kuttes til strekket, og alle starter
   * samtidig ved posten. `null` eller borte: hele løpet.
   */
  strekk?: Strekkvalg | null
  /**
   * Bare dette draget: sporene kuttes til det, uten pausene, og alle starter
   * samtidig. Gjelder ikke sammen med et strekk eller et punkt.
   */
  drag?: Dragvalg | null
  /**
   * Hva fargen på linja sier. Uten: løperen i hele løpet, og tiden på
   * strekket (`plass`) strekk for strekk.
   */
  farge?: Sporfarge
  /** Løperen (`Avspillingsspor.id`) kartet holder midt i bildet mens tiden går. */
  følg?: string | null
  /**
   * Om kartet dreies etter planen for løperens strekk (`dreieplan`, kursen
   * opp) når en løper følges. Standard `true` så lenge `følg` er satt.
   */
  følgRetning?: boolean
  /**
   * Hvordan kartet følger løperen. `oversikt` (standard) står stille på de
   * neste strekkene (`følgeutsnitt`), og `bakfra` følger hen hele tiden, med
   * veien videre opp (lib/kamera.ts). `3d` er det samme, skrått ovenfra over
   * terrenget (lib/terreng.ts).
   */
  kamera?: 'oversikt' | 'bakfra' | '3d'
  /** Slaget når kameraet er bak løperen. Standard `rolig`. */
  kameraslag?: Kameraslag
  /**
   * Sanntidsmodus: henter nye punkter fra serveren automatisk og holder
   * avspillingen ved sanntid i 1× fart.
   */
  live?: boolean
  /** Løperne som ikke tegnes i kartet (id-ene), slått av med øyet i lista. */
  skjult?: readonly string[]
  /**
   * Felles start fra et punkt brukeren har pekt ut i kartet: sporene kuttes
   * til der hver løper var nærmest punktet, og alle starter derfra samtidig
   * (`fraPunkt`). Gjelder ikke sammen med et strekk.
   */
  startpunkt?: { x: number; y: number } | null
  /**
   * Sammenligningen i ruta med løperne (`Sporsammenligning`): flere løpere
   * (`valgte`), eller to mot hverandre (`duell`). Kartet viser da bare dem,
   * med hele sporet og hver sin farge. Uten: lista over løperne.
   */
  panel?: 'sammenlign' | 'duell' | null
  valgte?: readonly string[]
  duell?: readonly [string, string]
}

/** Løperne sammenligningen gjelder, eller `null` når ruta viser alle. */
export function iPanelet(valg: Pick<Avspillingsvalg, 'panel' | 'valgte' | 'duell'> | null): readonly string[] | null {
  if (valg?.panel === 'duell') return valg.duell ?? null
  return valg?.panel === 'sammenlign' ? (valg.valgte ?? null) : null
}

/**
 * Hva fargen på sporene sier. `vegvalg` og `plass` (tiden på strekket,
 * grønt for den raskeste og mot rødt) gjelder bare med et strekk valgt, og
 * `plass` også på et drag; uten er det løperen.
 */
export type Sporfarge = 'løper' | 'fart' | 'vegvalg' | 'plass'

/** Fargen som gjelder: det som er valgt, ellers tiden på strekket eller løperen (også på et drag). */
export function gjeldendeFarge(valg: Pick<Avspillingsvalg, 'farge' | 'strekk' | 'drag' | 'panel'>): Sporfarge {
  // I sammenligningen er fargen løperen, som i tabellene og grafen.
  if (valg.panel) return valg.farge === 'fart' ? 'fart' : 'løper'
  const f = valg.farge
  if (valg.strekk) return f ?? 'plass'
  if (valg.drag && f === 'plass') return f
  return f === 'fart' ? 'fart' : 'løper'
}

/**
 * Fargene løperne får i avspillingen: mettede og langt fra hverandre, som i
 * Livelox og 3DRerun, så tolv løpere kan skilles. Ingen lilla (løypa), og
 * ingen gul eller lys grønn, som forsvinner i åpent lende og skog.
 */
export const AVSPILLINGSFARGER = [
  // De fem første skilles i alle par også av den som er rød- eller grønnblind
  // (ΔE minst 12), for så mange er med i sammenligningen til å begynne med.
  '#e6194b',
  '#0072ce',
  '#f57c00',
  '#1a237e',
  '#00a3a3',
  '#1b9e3a',
  '#8b4513',
  '#ff4fa3',
  '#7a8b00',
  '#c2185b',
  '#0097e6',
  '#5d4037',
] as const

/**
 * Fargene til løperne som sammenlignes: sine egne, men aldri to like så lenge
 * det er nok av dem. Med mange løpere går fargene ellers igjen.
 */
export function ulikeFarger(spor: readonly Pick<Avspillingsspor, 'id' | 'farge'>[], ider: readonly string[]): Map<string, string> {
  const ut = new Map<string, string>()
  const brukt = new Set<string>()
  for (const id of ider) {
    const egen = spor.find((s) => s.id === id)?.farge
    if (!egen) continue
    const farge = brukt.has(egen) ? (AVSPILLINGSFARGER.find((f) => !brukt.has(f)) ?? egen) : egen
    brukt.add(farge)
    ut.set(id, farge)
  }
  return ut
}

/** Farge nummer `i`, også når det er flere løpere enn farger. */
export function avspillingsfarge(i: number): string {
  return AVSPILLINGSFARGER[i % AVSPILLINGSFARGER.length]
}

/** Fartene − og + på tastaturet går mellom. Glideren gir alt imellom (`fartFraGlider`). */
export const FARTER = [1, 2, 3, 5, 7, 10, 15, 20, 30, 45, 60, 90, 120] as const
/** Hakkene som er merket under fartsglideren, og som glideren drar seg mot. */
export const FARTSHAKK = [1, 5, 10, 20, 30, 50] as const
/**
 * Glideren går fra 0 til `GLIDER_MAKS`. Hakkene står med like stor avstand,
 * og farten går rett fram mellom dem: tett ved de lave fartene, der et hakk
 * merkes mest, og grovere mot 50×. En fart over det største hakket (fra
 * tastaturet eller et langt strekk) står helt til høyre.
 */
export const GLIDER_MAKS = 1000
const BIT = GLIDER_MAKS / (FARTSHAKK.length - 1)

/** Plassen på fartsglideren (0 til `GLIDER_MAKS`) for en fart. */
export function gliderFraFart(fart: number): number {
  if (fart <= FARTSHAKK[0]) return 0
  for (let i = 1; i < FARTSHAKK.length; i++) {
    const [fra, til] = [FARTSHAKK[i - 1], FARTSHAKK[i]]
    if (fart <= til) return Math.round((i - 1 + (fart - fra) / (til - fra)) * BIT)
  }
  return GLIDER_MAKS
}

/** Farten for en plass på glideren: et helt tall, og et merket hakk når glideren står nær det. */
export function fartFraGlider(plass: number): number {
  const p = Math.min(GLIDER_MAKS, Math.max(0, plass))
  const i = Math.min(FARTSHAKK.length - 2, Math.floor(p / BIT))
  const andel = p / BIT - i
  if (andel < 0.06) return FARTSHAKK[i]
  if (andel > 0.94) return FARTSHAKK[i + 1]
  return Math.round(FARTSHAKK[i] + andel * (FARTSHAKK[i + 1] - FARTSHAKK[i]))
}

/** De grove hakkene et strekk velger farten sin blant (`fartForStrekk`). */
const STREKKFARTER = [1, 5, 10, 30, 60, 120] as const

/** Farten ett hakk opp eller ned fra den som står. */
export function nesteFart(fart: number, retning: -1 | 1): number {
  const i = FARTER.findIndex((f) => f >= fart)
  const her = i < 0 ? FARTER.length - 1 : i
  return FARTER[Math.min(FARTER.length - 1, Math.max(0, her + retning))]
}
/** Den lengste halen som kan skrives inn: lenger enn det er hele sporet bedre. */
export const MAKS_HALE_MS = 24 * 3_600_000

/**
 * Halelengden brukeren skriver selv, i ms: «45» og «45 s» er sekunder,
 * «1:30» minutter og sekunder, «1:02:00» timer i tillegg, og «2 min» eller
 * «2m» minutter. Tomt eller «alt» er hele sporet (`null`). `undefined` når
 * teksten ikke kan leses.
 */
export function lesHale(tekst: string): number | null | undefined {
  const t = tekst.trim().toLowerCase().replace(',', '.')
  if (t === '' || t === 'alt') return null
  let sek: number
  const enhet = /^(\d+(?:\.\d+)?)\s*(s|sek|sekund|sekunder|m|min|minutt|minutter|t|h|time|timer)?$/.exec(t)
  if (enhet) {
    const tall = Number(enhet[1])
    const e = enhet[2] ?? 's'
    sek = e.startsWith('m') ? tall * 60 : e === 't' || e === 'h' || e.startsWith('time') ? tall * 3600 : tall
  } else if (/^\d+(:\d{1,2}){1,2}$/.test(t)) {
    const deler = t.split(':').map(Number)
    if (deler.slice(1).some((d) => d >= 60)) return undefined
    sek = deler.reduce((sum, d) => sum * 60 + d, 0)
  } else {
    return undefined
  }
  const ms = Math.round(sek) * 1000
  if (!(ms >= 1000) || ms > MAKS_HALE_MS) return undefined
  return ms
}

/**
 * Halen ett steg lengre (1) eller kortere (−1), mellom ett sekund og
 * `MAKS_HALE_MS`: `HALESTEG_MS`, eller `HALESTEG_STORT_MS` med Shift
 * (`stort`). Fra hele sporet begynner den på `HALE_STANDARD`.
 */
export function stegHale(hale: number | null, retning: 1 | -1, stort = false): number {
  const steg = stort ? HALESTEG_STORT_MS : HALESTEG_MS
  const fra = hale ?? HALE_STANDARD
  const ny = Math.round(fra / HALESTEG_MS) * HALESTEG_MS + retning * steg
  return Math.min(MAKS_HALE_MS, Math.max(HALESTEG_MS, ny))
}
/** Steget − og + ved halefeltet tar. */
export const HALESTEG_MS = 1000
/** Steget − og + tar med Shift. */
export const HALESTEG_STORT_MS = 10_000

/** Halelengden som tekst i feltet: «45 s», «1:30», «1:02:00», eller tomt for hele sporet. */
export function haletekst(ms: number | null): string {
  if (ms === null) return ''
  const sek = Math.round(ms / 1000)
  if (sek < 60) return `${sek} s`
  const t = Math.floor(sek / 3600)
  const m = Math.floor((sek % 3600) / 60)
  const s = String(sek % 60).padStart(2, '0')
  return t > 0 ? `${t}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
/** Hvor mye sporet bak løperen viser når avspillingen åpnes: hele sporet gjør kartet fort uleselig. */
export const HALE_STANDARD = 60_000

/**
 * Farten et strekk spilles i: den største i `STREKKFARTER` som lar det lengste
 * strekket ta minst et halvt minutt, så man rekker å se hva som skjer.
 * 10× ville spilt et strekk på ett minutt ferdig på seks sekunder.
 */
export function fartForStrekk(lengsteMs: number): number {
  const passe = lengsteMs / 30_000
  let fart: number = STREKKFARTER[0]
  for (const f of STREKKFARTER) if (f <= passe) fart = f
  return fart
}

/** En lapp i kartet: der den står (skjermpiksler, venstre midt) og hvor stor den er. */
export interface Lappboks {
  id: string
  x: number
  y: number
  bredde: number
  høyde: number
}

/**
 * Hvor langt ned (piksler) hver lapp må flyttes så ingen ligger oppå en
 * annen, når løperne står samlet (som ved felles start fra en post). Lappene
 * legges ut ovenfra, og en lapp som treffer en som alt er lagt, skyves ned
 * under den, til den står fritt.
 *
 * `forrige` er rekkefølgen lappene ble lagt ut i sist (nøklene i svaret fra
 * forrige kall, som står i den rekkefølgen). To løpere bytter plass i
 * stabelen bare når den ene er kommet en hel lapp over den andre: ellers
 * ville løpere som står samlet, bytte plass for hvert bilde etter støyen i
 * sporene, og navnene blaffe.
 */
export function stablLapper(bokser: readonly Lappboks[], forrige: readonly string[] = []): Map<string, number> {
  const ut = new Map<string, number>()
  const lagt: { x: number; y: number; bredde: number; høyde: number }[] = []
  const plass = new Map(forrige.map((id, i) => [id, i]))
  const sortert = [...bokser].sort(
    (a, b) =>
      (plass.get(a.id) ?? Infinity) - (plass.get(b.id) ?? Infinity) ||
      a.y - b.y ||
      a.x - b.x ||
      a.id.localeCompare(b.id),
  )
  // Rekkefølgen fra sist rettes der den er tydelig gal: en lapp går foran
  // den over seg bare når den står mer enn en lapphøyde høyere.
  for (let byttet = true; byttet; ) {
    byttet = false
    for (let i = 1; i < sortert.length; i++) {
      const [a, b] = [sortert[i - 1], sortert[i]]
      if (b.y < a.y - Math.min(a.høyde, b.høyde)) {
        sortert[i - 1] = b
        sortert[i] = a
        byttet = true
      }
    }
  }
  for (const b of sortert) {
    let y = b.y
    for (let forsøk = 0; forsøk < bokser.length + 1; forsøk++) {
      const treff = lagt.find(
        (l) => b.x < l.x + l.bredde && l.x < b.x + b.bredde && Math.abs(y - l.y) < (b.høyde + l.høyde) / 2,
      )
      if (!treff) break
      y = treff.y + (treff.høyde + b.høyde) / 2
    }
    lagt.push({ x: b.x, y, bredde: b.bredde, høyde: b.høyde })
    ut.set(b.id, y - b.y)
  }
  return ut
}

/**
 * Hvor tidslinja går fra og til. Med felles start er tiden ms fra hver
 * løpers første punkt; ellers er den klokketid.
 */
export function tidslinje(spor: readonly Avspillingsspor[], felles: boolean): { fra: number; til: number } {
  const med = spor.filter((s) => s.punkter.length > 0)
  if (med.length === 0) return { fra: 0, til: 0 }
  if (felles) {
    return {
      fra: 0,
      til: Math.max(...med.map((s) => s.punkter[s.punkter.length - 1].t - s.punkter[0].t)),
    }
  }
  return {
    fra: Math.min(...med.map((s) => s.punkter[0].t)),
    til: Math.max(...med.map((s) => s.punkter[s.punkter.length - 1].t)),
  }
}

/** Sporet slik det står ved tiden på tidslinja. */
export function sporetVed(punkter: readonly Tidspunkt[], t: number, valg: Avspillingsvalg): Tidspunkt[] {
  if (punkter.length === 0) return []
  return sporVed(punkter, valg.felles ? punkter[0].t + t : t, valg.hale)
}

/** Deler punktene der det er et hull i tid, som loggsporene. */
export function iSegmenter(punkter: readonly Tidspunkt[]): { x: number; y: number }[][] {
  const segmenter: { x: number; y: number }[][] = []
  let nå: { x: number; y: number }[] = []
  for (let i = 0; i < punkter.length; i++) {
    if (i > 0 && punkter[i].t - punkter[i - 1].t > SPOR_HULL_MS) {
      segmenter.push(nå)
      nå = []
    }
    nå.push({ x: punkter[i].x, y: punkter[i].y })
  }
  segmenter.push(nå)
  return segmenter.filter((s) => s.length > 0)
}

/** Så mange meter bak og foran løperen regnes retningen over, så GPS-støyen ikke vrir pila. */
const RETNING_M = 6
/** Så mange punkter bak og foran letes det høyst i, når løperen står stille. */
const RETNING_PUNKTER = 90

/**
 * Retningen løperen har ved tiden `t` (kartets mm, ikke normert): fra der
 * sporet var `RETNING_M` bak, til der det er like langt foran. `null` når sporet
 * ikke rører seg der.
 */
export function retningVed(
  punkter: readonly Tidspunkt[],
  t: number,
  mmPerM: number,
): { dx: number; dy: number } | null {
  const i = sistFør(punkter, t)
  if (i < 0) return null
  const her = posisjonVedTid(punkter, t)
  const r = RETNING_M * mmPerM
  const langs = (fra: number, steg: 1 | -1) => {
    let forrige: { x: number; y: number } = her
    for (let k = fra, n = 0; k >= 0 && k < punkter.length && n < RETNING_PUNKTER; k += steg, n++) {
      const p = punkter[k]
      const d = Math.hypot(p.x - her.x, p.y - her.y)
      if (d >= r) {
        const d0 = Math.hypot(forrige.x - her.x, forrige.y - her.y)
        const f = d > d0 ? (r - d0) / (d - d0) : 1
        return { x: forrige.x + (p.x - forrige.x) * f, y: forrige.y + (p.y - forrige.y) * f }
      }
      forrige = p
    }
    return forrige
  }
  const bak = langs(i, -1)
  const foran = langs(i + 1, 1)
  const dx = foran.x - bak.x
  const dy = foran.y - bak.y
  return Math.hypot(dx, dy) > 1e-6 ? { dx, dy } : null
}

/** Hvor lenge løperen har vært ute ved tiden, når sporet har begynt. Ventingen ved postene (`pauser`) teller ikke. */
export function løpstid(
  punkter: readonly Tidspunkt[],
  t: number,
  felles: boolean,
  pauser: Avspillingsspor['pauser'] = [],
): number | null {
  if (punkter.length === 0) return null
  const absolutt = felles ? punkter[0].t + t : t
  if (sistFør(punkter, absolutt) < 0) return null
  const nå = Math.min(absolutt, punkter[punkter.length - 1].t)
  const ventet = pauser.reduce((sum, [fra, til]) => sum + Math.max(0, Math.min(nå, til) - fra), 0)
  return nå - punkter[0].t - ventet
}

/** «1:05:09» eller «5:09». */
export function varighet(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const t = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sek = String(s % 60).padStart(2, '0')
  return t > 0 ? `${t}:${String(m).padStart(2, '0')}:${sek}` : `${m}:${sek}`
}

// --- Strekkanalysen -----------------------------------------------------------

/** Et strekk slik velgeren viser det. */
export interface Strekk {
  i: number
  navn: string
}

/**
 * Løypene sporene ble løpt i, med strekkene, i den rekkefølgen sporene står.
 * Løyper med de samme postene (`poster`) står én gang, med navnene etter
 * hverandre. Når flere løyper er med, står antallet som løp strekket bak,
 * også fra de andre løypene som har det.
 */
export function løypestrekk(spor: readonly Avspillingsspor[]): { løype: string; navn: string; strekk: Strekk[] }[] {
  const ut: { løype: string; navn: string; strekk: Strekk[]; nøkkel: string | null; poster?: readonly string[] }[] = []
  const løyper = new Set<string>()
  for (const s of spor) {
    const p = s.passeringer
    if (!p || løyper.has(løypaTil(p))) continue
    løyper.add(løypaTil(p))
    const nøkkel = s.poster ? s.poster.join('|') : null
    const lik = nøkkel ? ut.find((l) => l.nøkkel === nøkkel) : undefined
    if (lik) {
      lik.navn = `${lik.navn} / ${p.løypenavn}`
      continue
    }
    const navn = ['Start', ...p.koder]
    ut.push({
      løype: løypaTil(p),
      navn: p.løypenavn,
      nøkkel,
      poster: s.poster,
      strekk: p.koder.map((_, i) => ({ i, navn: `${navn[i]} → ${navn[i + 1]}` })),
    })
  }
  if (løyper.size > 1) {
    const par = spor.map((s) => (s.poster ? strekkene(s.poster) : null))
    for (const l of ut) {
      if (!l.poster) continue
      for (const st of l.strekk) {
        const k = `${l.poster[st.i]}>${l.poster[st.i + 1]}`
        const n = spor.filter((s, j) => (s.passeringer && løypaTil(s.passeringer) === l.løype) || par[j]?.has(k)).length
        st.navn = `${st.navn} (${n})`
      }
    }
  }
  return ut.map(({ løype, navn, strekk }) => ({ løype, navn, strekk }))
}

/** Punktene mellom to tider, med et punkt lagt inn i hver ende. */
export function utsnitt(punkter: readonly Tidspunkt[], fra: number, til: number): Tidspunkt[] {
  if (punkter.length === 0 || til <= fra) return []
  const ved = (t: number): Tidspunkt | null => {
    const i = sistFør(punkter, t)
    if (i < 0) return null
    const a = punkter[i]
    const b = punkter[i + 1]
    if (!b || b.t <= a.t) return { ...a, t }
    const andel = (t - a.t) / (b.t - a.t)
    return {
      x: a.x + (b.x - a.x) * andel,
      y: a.y + (b.y - a.y) * andel,
      t,
      ...(a.m !== undefined && b.m !== undefined ? { m: a.m + (b.m - a.m) * andel } : {}),
      ...(b.v !== undefined ? { v: b.v } : {}),
      ...(b.p !== undefined ? { p: b.p } : {}),
    }
  }
  const først = ved(fra)
  const sist = ved(til)
  if (!først || !sist) return []
  return [først, ...punkter.filter((p) => p.t > fra && p.t < til), sist]
}

/**
 * Som `utsnitt`, men et spor som begynner etter `fra`, er med: løperen står på
 * det første punktet til GPS-en kom i gang, så tiden stemmer.
 */
export function utsnittMedEnder(punkter: readonly Tidspunkt[], fra: number, til: number): Tidspunkt[] {
  if (punkter.length === 0 || til <= fra) return []
  const først = punkter[0]
  if (fra >= først.t) return utsnitt(punkter, fra, til)
  const stå = { ...først, t: fra }
  return til <= først.t ? [stå, { ...først, t: til }] : [stå, ...utsnitt(punkter, først.t, til)]
}

/**
 * Tidene for strekket i et spor, eller `null` når en av postene ikke er
 * stemplet. `par` er postene i strekket (fra og til): et spor i en annen
 * løype som har de samme to postene etter hverandre, har løpt det samme.
 */
export function strekktid(s: Avspillingsspor, strekk: Strekkvalg, par: [string, string] | null): [number, number] | null {
  const p = s.passeringer
  if (!p) return null
  let i = strekk.i
  if (løypaTil(p) !== strekk.løype) {
    if (!par || !s.poster) return null
    i = s.poster.findIndex((id, j) => id === par[0] && s.poster![j + 1] === par[1])
    if (i < 0) return null
  }
  // Fra en post der et nytt drag begynner, løper hen når pausen er over.
  const etterPause = p.drag?.find(([plass]) => plass === i)
  // Ventet hen på de andre ved posten (`samletVedPostene`), også da.
  const ventet = s.pauser?.find(([kom]) => kom === p.tider[i])
  const fra = etterPause ? etterPause[1] : ventet ? ventet[1] : p.tider[i]
  const til = p.tider[i + 1]
  if (fra === null || til === null || til === undefined || fra === undefined || til <= fra) return null
  // Tok løperen andre poster imellom (fri rekkefølge), er det ikke strekket.
  if (p.tider.some((t) => t !== null && t > fra && t < til)) return null
  return [fra, til]
}

/** Postene i strekket, fra et spor i løypa som kjenner dem (`poster`). */
export function strekkpar(spor: readonly Avspillingsspor[], strekk: Strekkvalg): [string, string] | null {
  const kjent = spor.find((s) => s.passeringer && løypaTil(s.passeringer) === strekk.løype && s.poster)
  const fra = kjent?.poster?.[strekk.i]
  const til = kjent?.poster?.[strekk.i + 1]
  return fra && til ? [fra, til] : null
}

/**
 * Så lenge (ms) et spor kan begynne etter tiden ved posten, og likevel være
 * med på strekket. Starttiden (fra brikka, eller klokka i det løperen
 * forlater starttrekanten) ligger ofte litt før det første punktet i sporet.
 */
const SPORSLINGRING_MS = 2 * 60_000

/**
 * Sporene som har løpt strekket, kuttet til det: i løypa strekket er valgt
 * i, og i andre løyper som har de samme to postene etter hverandre. Et spor
 * som begynner litt innenfor strekket (`SPORSLINGRING_MS`),
 * er med: løperen står på det første punktet til da, så tiden på strekket stemmer.
 */
export function iStrekk(spor: readonly Avspillingsspor[], strekk: Strekkvalg): Avspillingsspor[] {
  const par = strekkpar(spor, strekk)
  return spor.flatMap((s) => {
    const tider = strekktid(s, strekk, par)
    return tider ? kuttet(s, tider) : []
  })
}

/** Sporet mellom to tider, eller ingenting når det ikke har punkter der. */
function kuttet(s: Avspillingsspor, tider: [number, number]): Avspillingsspor[] {
  if (s.punkter.length === 0 || s.punkter[0].t - tider[0] > SPORSLINGRING_MS) return []
  const punkter = utsnittMedEnder(s.punkter, tider[0], tider[1])
  return punkter.length > 1 ? [{ ...s, punkter }] : []
}

// --- Drag for drag -------------------------------------------------------------

/** En intervalløype sporene er løpt i, med dragene. */
export interface Dragløype {
  /** Løypa i løypefila: gaflingene av den er samme løype, for drag `n` er like langt i alle. */
  løype: string
  navn: string
  /** Postene hvert drag går mellom, som «31 → 50». */
  drag: string[]
}

/** Intervalløypene blant sporene, i den rekkefølgen de står. */
export function løypedrag(spor: readonly Avspillingsspor[]): Dragløype[] {
  const ut = new Map<string, Dragløype>()
  for (const { passeringer: p } of spor) {
    if (!p?.drag?.length || ut.has(p.løype)) continue
    const navn = ['Start', ...p.koder]
    const deler = [0, ...p.drag.map(([plass]) => plass), navn.length - 1]
    const kode = p.gafling ? ` ${p.gafling}` : ''
    ut.set(p.løype, {
      løype: p.løype,
      navn: kode && p.løypenavn.endsWith(kode) ? p.løypenavn.slice(0, -kode.length) : p.løypenavn,
      drag: deler.slice(1).map((til, i) => `${navn[deler[i]]} → ${navn[til]}`),
    })
  }
  return [...ut.values()]
}

/**
 * Sporene som har løpt draget, kuttet til det: fra løperen gikk ut på det,
 * til hen var ved posten det slutter ved, så pausene er borte. Løpere der en
 * av tidene ikke er kjent, er ikke med.
 */
export function iDrag(spor: readonly Avspillingsspor[], drag: Dragvalg): Avspillingsspor[] {
  return spor.flatMap((s) => {
    const p = s.passeringer
    if (!p?.drag?.length || p.løype !== drag.løype || drag.nr > p.drag.length) return []
    const fra = drag.nr === 0 ? p.tider[0] : p.drag[drag.nr - 1][1]
    const til = drag.nr === p.drag.length ? p.tider[p.tider.length - 1] : p.tider[p.drag[drag.nr][0]]
    return fra != null && til != null && til > fra ? kuttet(s, [fra, til]) : []
  })
}

/** Så nær punktet (meter) må en løper ha vært for å være med i en felles start derfra. */
const STARTPUNKT_RADIUS_M = 40

/** Kartets millimeter per meter, av meterne løpt der sporene har dem. */
export function mmPerMeter(spor: readonly { punkter: readonly Tidspunkt[] }[]): number | null {
  let mm = 0
  let meter = 0
  for (const s of spor) {
    const a = s.punkter[0]
    const b = s.punkter[s.punkter.length - 1]
    if (!a || a.m === undefined || b.m === undefined) continue
    for (let i = 1; i < s.punkter.length; i++) {
      mm += Math.hypot(s.punkter[i].x - s.punkter[i - 1].x, s.punkter[i].y - s.punkter[i - 1].y)
    }
    meter += b.m - a.m
  }
  return meter > 0 && mm > 0 ? mm / meter : null
}

/**
 * Sporene fra der hver løper var nærmest punktet, til felles start derfra.
 * Bare løperne som var innom (`STARTPUNKT_RADIUS_M`) er med; var ingen det,
 * er alle med fra der de var nærmest, så et trykk litt til side for stien
 * også gir noe å se på.
 */
export function fraPunkt(spor: readonly Avspillingsspor[], punkt: { x: number; y: number }): Avspillingsspor[] {
  const skala = mmPerMeter(spor)
  const nærmest = spor.flatMap((s) => {
    let best = -1
    let avstand = Infinity
    for (let i = 0; i < s.punkter.length; i++) {
      const d = Math.hypot(s.punkter[i].x - punkt.x, s.punkter[i].y - punkt.y)
      if (d < avstand) {
        avstand = d
        best = i
      }
    }
    const punkter = best < 0 ? [] : s.punkter.slice(best)
    return punkter.length > 1 ? [{ spor: { ...s, punkter }, avstand }] : []
  })
  const innom = skala === null ? nærmest : nærmest.filter((n) => n.avstand <= STARTPUNKT_RADIUS_M * skala)
  return (innom.length > 0 ? innom : nærmest).map((n) => n.spor)
}

/** Én løper på et strekk. */
export interface Strekkrad {
  id: string
  navn: string
  farge: string
  /** Ms. */
  tid: number
  plass: number
  /** Ms bak den beste. */
  bak: number
  /** Meter løpt, når sporet har meter (`Tidspunkt.m`). */
  lengde: number | null
  /** Hvor mye lenger enn rett linje mellom postene: 0,15 er 15 %. */
  omvei: number | null
  /** Sekunder per kilometer. */
  tempo: number | null
}

/** Strekktabellen for spor kuttet til et strekk (`iStrekk`), raskest først. */
export function strekktabell(spor: readonly Avspillingsspor[]): Strekkrad[] {
  const rader = spor
    .filter((s) => s.punkter.length > 1)
    .map((s) => {
      const a = s.punkter[0]
      const b = s.punkter[s.punkter.length - 1]
      const tid = b.t - a.t
      let bane = 0
      for (let i = 1; i < s.punkter.length; i++) {
        bane += Math.hypot(s.punkter[i].x - s.punkter[i - 1].x, s.punkter[i].y - s.punkter[i - 1].y)
      }
      const rett = Math.hypot(b.x - a.x, b.y - a.y)
      const lengde = a.m !== undefined && b.m !== undefined ? b.m - a.m : null
      return {
        id: s.id,
        navn: s.navn,
        farge: s.farge,
        tid,
        plass: 0,
        bak: 0,
        lengde,
        omvei: rett > 0 ? bane / rett - 1 : null,
        tempo: lengde && lengde > 0 ? tid / lengde : null,
      }
    })
    .sort((x, y) => x.tid - y.tid)
  const beste = rader[0]?.tid ?? 0
  let plass = 0
  rader.forEach((r, n) => {
    plass = n > 0 && r.tid === rader[n - 1].tid ? plass : n + 1
    r.plass = plass
    r.bak = r.tid - beste
  })
  return rader
}

// --- Farge etter fart ----------------------------------------------------------

/** Hvor langt fram og tilbake farten jevnes ut, så GPS-støyen ikke farger sporet. */
const FARTSVINDU_MS = 10_000

/**
 * Fargene for farten, fra tregest (rødt) til raskest (grønt), som i Livelox.
 * Mørkere i endene og uten den lyseste gulfargen, så de synes på kartet.
 */
// Klare, mettede farger: sporet ligger oppå et kart i oransje, grønt og
// gult, og skal skille seg ut fra det (med en mørk kant rundt, se `spor-kant`
// i MapView).
export const FARTSFARGER = ['#e3001b', '#ff6d00', '#ffc400', '#9be000', '#2fd14a', '#00a844', '#007a33'] as const

/**
 * Punktene med farten (`v`, m/s) i hvert punkt: meterne løpt i et vindu på
 * ±10 sekunder, delt på tiden. Uten meter (`m`) er punktene som de var.
 */
export function medFart(punkter: readonly Tidspunkt[]): Tidspunkt[] {
  if (punkter.length < 2 || punkter.some((p) => p.m === undefined)) return [...punkter]
  let lo = 0
  let hi = 0
  return punkter.map((p) => {
    while (punkter[lo].t < p.t - FARTSVINDU_MS) lo++
    while (hi + 1 < punkter.length && punkter[hi + 1].t <= p.t + FARTSVINDU_MS) hi++
    const a = punkter[lo]
    const b = punkter[hi]
    const dt = (b.t - a.t) / 1000
    return { ...p, v: dt > 0 ? (b.m! - a.m!) / dt : 0 }
  })
}

/**
 * Farten som gir rødest og grønnest for en løper: den tiende og den
 * nittiende persentilen av farten hen holdt. Hver løper måles mot seg selv,
 * så sporet viser hvor det gikk tregt for hen, ikke hvem som er raskest.
 */
export function fartsskala(punkter: readonly Tidspunkt[]): [number, number] | null {
  const farter = punkter.flatMap((p) => (p.v === undefined ? [] : [p.v])).sort((a, b) => a - b)
  if (farter.length < 2) return null
  const lo = farter[Math.floor((farter.length - 1) * 0.1)]
  const hi = farter[Math.floor((farter.length - 1) * 0.9)]
  return hi > lo ? [lo, hi] : null
}

/** Fargen for en fart på skalaen. */
export function fartsfarge(v: number, skala: [number, number]): string {
  const andel = (v - skala[0]) / (skala[1] - skala[0])
  const i = Math.round(Math.min(1, Math.max(0, andel)) * (FARTSFARGER.length - 1))
  return FARTSFARGER[i]
}

/**
 * Sporet delt i biter med én farge hver, etter farten: punktene som ligger
 * etter hverandre med samme farge, blir én linje, så kartet får få linjer å
 * tegne. Delt også der det er hull i tid, som `iSegmenter`.
 */
export function fartsbiter(
  punkter: readonly Tidspunkt[],
  skala: [number, number],
): { farge: string; punkter: { x: number; y: number }[] }[] {
  const biter: { farge: string; punkter: { x: number; y: number }[] }[] = []
  let nå: { farge: string; punkter: { x: number; y: number }[] } | null = null
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    if (b.t - a.t > SPOR_HULL_MS) {
      nå = null
      continue
    }
    const farge = fartsfarge(b.v ?? 0, skala)
    if (nå && nå.farge === farge) {
      nå.punkter.push({ x: b.x, y: b.y })
    } else {
      // Biten begynner der den forrige sluttet, så linja henger sammen.
      nå = { farge, punkter: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }] }
      biter.push(nå)
    }
  }
  return biter
}

// --- Farge etter tiden på strekket ---------------------------------------------

/** Fargen mellom to hex-farger, `andel` fra 0 (den første) til 1. */
function blandHex(a: string, b: string, andel: number): string {
  const tall = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const x = tall(a)
  const y = tall(b)
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * andel).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Fargen for plassen på et strekk: `andel` 0 er den raskeste (grønt), 1 den
 * tregeste (rødt), med de samme fargene som «Farge etter fart» og glidende
 * overganger mellom dem, så tolv løpere får hver sin nyanse.
 */
export function plassfarge(andel: number): string {
  const n = FARTSFARGER.length - 1
  const pos = (1 - Math.min(1, Math.max(0, andel))) * n
  const i = Math.min(n - 1, Math.floor(pos))
  return blandHex(FARTSFARGER[i], FARTSFARGER[i + 1], pos - i)
}

/**
 * Fargen hver løper får etter tiden på strekket (`iStrekk`): den raskeste
 * grønn, den tregeste rød, og de andre etter plassen. Like tider gir lik farge.
 */
export function plassfarger(spor: readonly Avspillingsspor[]): Map<string, string> {
  const rader = strekktabell(spor)
  const sist = rader.at(-1)?.plass ?? 1
  return new Map(rader.map((r) => [r.id, plassfarge(sist > 1 ? (r.plass - 1) / (sist - 1) : 0)]))
}

// --- Vegvalg -------------------------------------------------------------------

/** Så mange punkter hvert spor legges ut med langs banen når vegvalgene sammenlignes. */
const VEGVALGPUNKTER = 40

/** `n` punkter med lik avstand langs banen. */
function langsBanen(punkter: readonly { x: number; y: number }[], n: number): { x: number; y: number }[] {
  const kum = [0]
  for (let i = 1; i < punkter.length; i++) {
    kum.push(kum[i - 1] + Math.hypot(punkter[i].x - punkter[i - 1].x, punkter[i].y - punkter[i - 1].y))
  }
  const total = kum[kum.length - 1]
  if (total === 0) return Array.from({ length: n }, () => ({ x: punkter[0].x, y: punkter[0].y }))
  const ut: { x: number; y: number }[] = []
  let j = 1
  for (let k = 0; k < n; k++) {
    const d = (total * k) / (n - 1)
    while (j < punkter.length - 1 && kum[j] < d) j++
    const a = punkter[j - 1]
    const b = punkter[j]
    const del = kum[j] - kum[j - 1]
    const andel = del > 0 ? (d - kum[j - 1]) / del : 0
    ut.push({ x: a.x + (b.x - a.x) * andel, y: a.y + (b.y - a.y) * andel })
  }
  return ut
}

/** Avstanden fra et punkt til en linje gjennom punktene. */
function tilLinja(p: { x: number; y: number }, linje: readonly { x: number; y: number }[]): number {
  let best = Infinity
  for (let i = 1; i < linje.length; i++) {
    const a = linje[i - 1]
    const b = linje[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy
    const s = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
    const ex = p.x - (a.x + s * dx)
    const ey = p.y - (a.y + s * dy)
    best = Math.min(best, ex * ex + ey * ey)
  }
  return Math.sqrt(best)
}

/**
 * Hvor ulike to veier er: snittavstanden fra den enes punkter til den andre,
 * den største av de to retningene, så en vei som går langs en del av en
 * annen og så et helt annet sted, ikke regnes som lik.
 */
function veiavstand(a: readonly { x: number; y: number }[], b: readonly { x: number; y: number }[]): number {
  const snitt = (fra: typeof a, til: typeof b) => fra.reduce((sum, p) => sum + tilLinja(p, til), 0) / fra.length
  return Math.max(snitt(a, b), snitt(b, a))
}

/** Et vegvalg på et strekk: løperne som tok omtrent samme vei. */
export interface Vegvalg {
  /** «A», «B» …: A har den raskeste løperen. */
  navn: string
  farge: string
  /** Sporene, raskest først. */
  ider: string[]
  /** Beste tid og snittet, ms. */
  beste: number
  snitt: number
}

/**
 * Grupperer sporene på et strekk (kuttet med `iStrekk`) etter veien de tok.
 *
 * Hvert spor legges ut med like mange punkter langs banen, og to spor er
 * like når snittavstanden mellom dem er under terskelen: en tidel av den
 * rette linja mellom postene, men minst 20 og høyst 150 meter, så støyen i
 * GPS-en ikke deler et kort strekk og to veier på hver sin side av et vann
 * ikke slås sammen på et langt. Gruppene slås sammen med snittavstanden
 * mellom alle parene (average linkage) så lenge den er under terskelen.
 */
export function vegvalg(spor: readonly Avspillingsspor[]): Vegvalg[] {
  const med = spor.filter((s) => s.punkter.length > 1)
  if (med.length === 0) return []
  const baner = med.map((s) => langsBanen(s.punkter, VEGVALGPUNKTER))
  // Kartets millimeter per meter, av meterne løpt der sporene har dem.
  let mm = 0
  let meter = 0
  for (const s of med) {
    const a = s.punkter[0]
    const b = s.punkter[s.punkter.length - 1]
    if (a.m === undefined || b.m === undefined) continue
    for (let i = 1; i < s.punkter.length; i++) {
      mm += Math.hypot(s.punkter[i].x - s.punkter[i - 1].x, s.punkter[i].y - s.punkter[i - 1].y)
    }
    meter += b.m - a.m
  }
  const mmPerMeter = meter > 0 && mm > 0 ? mm / meter : null
  const a = med[0].punkter[0]
  const b = med[0].punkter[med[0].punkter.length - 1]
  const rett = Math.hypot(b.x - a.x, b.y - a.y)
  const terskel = mmPerMeter
    ? Math.min(150, Math.max(20, (rett / mmPerMeter) * 0.1)) * mmPerMeter
    : rett * 0.1

  const n = med.length
  const d: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      d[i][j] = d[j][i] = veiavstand(baner[i], baner[j])
    }
  }
  let grupper: number[][] = med.map((_, i) => [i])
  for (;;) {
    let best: [number, number] | null = null
    let bestD = terskel
    for (let x = 0; x < grupper.length; x++) {
      for (let y = x + 1; y < grupper.length; y++) {
        let sum = 0
        for (const i of grupper[x]) for (const j of grupper[y]) sum += d[i][j]
        const snitt = sum / (grupper[x].length * grupper[y].length)
        if (snitt <= bestD) {
          bestD = snitt
          best = [x, y]
        }
      }
    }
    if (!best) break
    const [x, y] = best
    grupper = [...grupper.filter((_, k) => k !== x && k !== y), [...grupper[x], ...grupper[y]]]
  }

  const tid = (s: Avspillingsspor) => s.punkter[s.punkter.length - 1].t - s.punkter[0].t
  return grupper
    .map((g) => g.map((i) => med[i]).sort((p, q) => tid(p) - tid(q)))
    .sort((p, q) => tid(p[0]) - tid(q[0]))
    .map((g, k) => ({
      navn: vegvalgnavn(k),
      farge: avspillingsfarge(k),
      ider: g.map((s) => s.id),
      beste: tid(g[0]),
      snitt: g.reduce((sum, s) => sum + tid(s), 0) / g.length,
    }))
}

/** «A», «B» … «Z», «AA» … */
function vegvalgnavn(k: number): string {
  return k < 26 ? String.fromCharCode(65 + k) : vegvalgnavn(Math.floor(k / 26) - 1) + vegvalgnavn(k % 26)
}

/** Interpolert posisjon ved absolutt tid `t`, klemt til endene av sporet. */
export function posisjonVedTid(punkter: readonly Tidspunkt[], t: number): Tidspunkt {
  if (t <= punkter[0].t) return punkter[0]
  const sist = punkter[punkter.length - 1]
  if (t >= sist.t) return sist
  const i = sistFør(punkter, t)
  if (i < 0) return punkter[0]
  const a = punkter[i]
  const b = punkter[i + 1]
  if (!b || b.t <= a.t) return a
  const andel = (t - a.t) / (b.t - a.t)
  return {
    x: a.x + (b.x - a.x) * andel,
    y: a.y + (b.y - a.y) * andel,
    t,
    ...(a.m !== undefined && b.m !== undefined ? { m: a.m + (b.m - a.m) * andel } : {}),
  }
}

/**
 * Én retning kartet holder en stund mens en løper følges: fra `fra` (absolutt
 * tid i ms) og til neste, med `dx`/`dy` (kartets mm, y nordover) opp på skjermen.
 */
export interface Dreiesteg {
  fra: number
  dx: number
  dy: number
}

/** Et stykke av sporet: fra et sted til et annet, mellom to tider. */
interface Sporbit {
  fra: number
  til: number
  dx: number
  dy: number
}

/** Lengden på stykkene sporet deles i når løperen ikke har passeringer. */
const DREIEBIT_MS = 60_000
/** Avvik fra retningen opp som ikke koster noe: strekket går greit oppover. */
const FRITT_AVVIK = 35
/** Hva et bytte av retning koster, i andeler av hele løpet som løpes på skrå. */
const BYTTEKOSTNAD = 0.25

/** Vinkelen (grader, 0–180) mellom to retninger. */
function vinkelMellom(ax: number, ay: number, bx: number, by: number): number {
  const la = Math.hypot(ax, ay)
  const lb = Math.hypot(bx, by)
  if (la < 1e-9 || lb < 1e-9) return 0
  const c = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))
  return (Math.acos(c) * 180) / Math.PI
}

/**
 * Stykkene sporet deles i: strekkene fra post til post når løperen har
 * passeringer, ellers biter på et minutt. Hvert stykke er rett linje fra der
 * løperen var ved starten av det, til der hen var ved slutten.
 */
function sporbiter(spor: Pick<Avspillingsspor, 'punkter' | 'passeringer'>): Sporbit[] {
  const { punkter } = spor
  if (punkter.length < 2) return []
  const start = punkter[0].t
  const slutt = punkter[punkter.length - 1].t
  const tider = (spor.passeringer?.tider ?? []).filter(
    (t): t is number => t !== null && t > start && t < slutt,
  )
  const grenser = [start]
  if (tider.length > 0) {
    for (const t of [...tider].sort((a, b) => a - b)) if (t > grenser[grenser.length - 1]) grenser.push(t)
  } else {
    for (let t = start + DREIEBIT_MS; t < slutt; t += DREIEBIT_MS) grenser.push(t)
  }
  grenser.push(slutt)
  const biter: Sporbit[] = []
  for (let i = 0; i + 1 < grenser.length; i++) {
    const a = posisjonVedTid(punkter, grenser[i])
    const b = posisjonVedTid(punkter, grenser[i + 1])
    biter.push({ fra: grenser[i], til: grenser[i + 1], dx: b.x - a.x, dy: b.y - a.y })
  }
  return biter
}

/**
 * Planen for hvordan kartet dreies mens løperen følges. Kartet skal ikke
 * snurre etter hvert skritt: strekkene (eller minuttene) slås sammen til
 * rekker der én retning opp passer for alle, og kartet dreies bare mellom
 * rekkene. Hvilke som slås sammen, avgjøres for hele sporet på én gang
 * (dynamisk programmering): det koster å bytte retning, og det koster å løpe
 * på skrå mot retningen opp — lite ut til `FRITT_AVVIK`, mye nedover. Et kort
 * strekk på tvers gir derfor ingen dreining, mens et langt strekk motsatt vei gjør det.
 */
export function dreieplan(spor: Pick<Avspillingsspor, 'punkter' | 'passeringer'>): Dreiesteg[] {
  const biter = sporbiter(spor)
  if (biter.length === 0) return []
  const lengder = biter.map((b) => Math.hypot(b.dx, b.dy))
  const total = lengder.reduce((a, b) => a + b, 0)
  if (total < 1e-6) return []
  const n = biter.length
  // Kostnaden for å holde én retning over bitene i..j (begge med).
  const rekke = (i: number, j: number): { kost: number; dx: number; dy: number } => {
    let dx = 0
    let dy = 0
    for (let k = i; k <= j; k++) {
      dx += biter[k].dx
      dy += biter[k].dy
    }
    if (Math.hypot(dx, dy) < 1e-6) {
      // Rundt og tilbake: retningen av det lengste stykket.
      let lengst = i
      for (let k = i; k <= j; k++) if (lengder[k] > lengder[lengst]) lengst = k
      dx = biter[lengst].dx
      dy = biter[lengst].dy
    }
    let kost = 0
    for (let k = i; k <= j; k++) {
      const avvik = Math.max(0, vinkelMellom(biter[k].dx, biter[k].dy, dx, dy) - FRITT_AVVIK)
      kost += (lengder[k] / total) * (avvik / (90 - FRITT_AVVIK)) ** 2
    }
    return { kost, dx, dy }
  }
  const best = new Array<number>(n + 1).fill(Infinity)
  const fra = new Array<number>(n + 1).fill(0)
  best[0] = 0
  for (let j = 1; j <= n; j++) {
    for (let i = 0; i < j; i++) {
      const k = best[i] + rekke(i, j - 1).kost + (i > 0 ? BYTTEKOSTNAD : 0)
      if (k < best[j]) {
        best[j] = k
        fra[j] = i
      }
    }
  }
  const steg: Dreiesteg[] = []
  for (let j = n; j > 0; j = fra[j]) {
    const i = fra[j]
    const { dx, dy } = rekke(i, j - 1)
    steg.unshift({ fra: biter[i].fra, dx, dy })
  }
  return steg
}

/** Retningen i planen ved tiden `t` (absolutt), med indeksen, eller `null` uten plan. */
export function dreiningVed(plan: readonly Dreiesteg[], t: number): { i: number; steg: Dreiesteg } | null {
  if (plan.length === 0) return null
  let i = 0
  while (i + 1 < plan.length && plan[i + 1].fra <= t) i++
  return { i, steg: plan[i] }
}

/**
 * Et utsnitt kartet står stille på mens en løper følges: fra `fra` til `til`
 * (absolutt tid; `Infinity` når det går til slutten av sporet), med `midt`
 * (kartets mm) midt i det avspillingen ikke dekker, og zoomen som
 * `pxPerMm` (skjermpiksler per mm på kartet).
 */
export interface Følgeutsnitt {
  fra: number
  til: number
  midt: { x: number; y: number }
  pxPerMm: number
}

export interface Følgeoppsett {
  /** Luften rundt strekkene, som andel av bredden og høyden på hver side. */
  marg?: number
  /** Kartet zoomes ikke så langt inn at det viser mindre enn så mange mm i høyden. */
  minHøydeMm?: number
  /**
   * Et strekk til tas med når utsnittet ikke må zoomes ut mer enn til denne
   * andelen av zoomen det første strekket (det løperen er på) ville fått alene.
   */
  zoomutAndel?: number
  /** Hvor løperen står (andel av høyden fra bunnen) når strekkene ikke fyller utsnittet. */
  nede?: number
}

/**
 * Utsnittet for de neste strekkene, med zoomen og midten kartet skal stå på
 * mens løperen løper dem. Det begynner der løperen er (`t`) og tar med resten
 * av strekket, uansett hvor langt det er: kartet zoomes ut så hele står i
 * bildet. Så tas de neste strekkene med så lenge de står i samme område, det
 * vil si at utsnittet ikke må zoomes mye mer ut enn for det første
 * (`zoomutAndel`), men
 * aldri forbi `stopp`, der kartet dreies. `opp` (enhetsvektor i mm) er
 * retningen opp på skjermen, og `bredde` × `høyde` piksler det kartet har.
 */
export function følgeutsnitt(
  spor: Pick<Avspillingsspor, 'punkter' | 'passeringer'>,
  t: number,
  stopp: number,
  opp: { x: number; y: number },
  bredde: number,
  høyde: number,
  oppsett: Følgeoppsett = {},
): Følgeutsnitt {
  const marg = oppsett.marg ?? 0.1
  const minHøydeMm = oppsett.minHøydeMm ?? 40
  const zoomutAndel = oppsett.zoomutAndel ?? 0.5
  const nede = oppsett.nede ?? 0.25
  const { punkter } = spor
  const høyre = { x: opp.y, y: -opp.x }
  const slutt = punkter.length > 0 ? punkter[punkter.length - 1].t : t
  const grense = Math.min(stopp, slutt)
  type Boks = { u0: number; u1: number; v0: number; v1: number }
  const boks = (fra: number, til: number): Boks => {
    const b = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity }
    const med = (p: { x: number; y: number }) => {
      const u = p.x * høyre.x + p.y * høyre.y
      const v = p.x * opp.x + p.y * opp.y
      b.u0 = Math.min(b.u0, u)
      b.u1 = Math.max(b.u1, u)
      b.v0 = Math.min(b.v0, v)
      b.v1 = Math.max(b.v1, v)
    }
    if (punkter.length > 0) med(posisjonVedTid(punkter, fra))
    for (const p of utsnitt(punkter, fra, til)) med(p)
    return b
  }
  const slå = (a: Boks, b: Boks): Boks => ({
    u0: Math.min(a.u0, b.u0),
    u1: Math.max(a.u1, b.u1),
    v0: Math.min(a.v0, b.v0),
    v1: Math.max(a.v1, b.v1),
  })
  const bruk = 1 - 2 * marg
  const maksPx = (høyde * bruk) / minHøydeMm
  // Zoomen (px per mm) som får boksen inn, høyst `maksPx`.
  const zoom = (b: Boks) =>
    Math.min(maksPx, (bredde * bruk) / Math.max(1e-6, b.u1 - b.u0), (høyde * bruk) / Math.max(1e-6, b.v1 - b.v0))
  const ender = [
    ...sporbiter(spor)
      .map((b) => b.til)
      .filter((e) => e > t && e < grense),
    grense,
  ]
  let til = Math.max(t, ender[0])
  let b = boks(t, til)
  let px = zoom(b)
  const første = px
  for (let k = 1; k < ender.length; k++) {
    const sammen = slå(b, boks(ender[k - 1], ender[k]))
    const nyPx = zoom(sammen)
    if (nyPx < zoomutAndel * første - 1e-9) break
    b = sammen
    px = nyPx
    til = ender[k]
  }
  const hMm = (høyde * bruk) / px
  const uc = (b.u0 + b.u1) / 2
  const vc = Math.min(b.v0 + hMm / 2, Math.max(b.v0 + (0.5 - nede) * hMm, b.v1 - hMm / 2))
  return {
    fra: t,
    til: til >= slutt ? Infinity : til,
    midt: { x: høyre.x * uc + opp.x * vc, y: høyre.y * uc + opp.y * vc },
    pxPerMm: px,
  }
}

/** Korteste vei (grader, −180–180) fra vinkelen `fra` til `til`. */
export function vinkelsteg(fra: number, til: number): number {
  return ((((til - fra) % 360) + 540) % 360) - 180
}

/** Hvor ofte kartet tegnes på nytt mens tiden går. */
const TEGN_MS = 80

/**
 * Forsinkelse i sanntidsmodus: 1 minutt bak sanntid gir Garmin Connect tid
 * til å levere pakkene fra klokka, så sporet flyter jevnt uten stopp.
 */
export const LIVE_FORSINKELSE_MS = 60_000

/** Så lenge (ms, veggtid) varer en pause der ingen løper, uansett hvor lang den var. */
export const PAUSE_VARER_MS = 3_000

/**
 * Tiden i avspillingen. `abonner` gir beskjed når tiden eller tilstanden
 * endres, høyst hvert `TEGN_MS` mens den går.
 */
export class Avspillingsklokke {
  fra = 0
  til = 0
  t = 0
  spiller = false
  live = false
  fart: number = 10
  /** Tidene der ingen løper (`fellespauser`): dem går klokka fort gjennom. */
  pauser: readonly (readonly [number, number])[] = []
  #lyttere = new Set<() => void>()
  #ramme: number | null = null
  #sist = 0
  #sistMeldt = 0
  /** Øker for hver endring, så `useSyncExternalStore` ser den. */
  versjon = 0

  abonner = (lytter: () => void) => {
    this.#lyttere.add(lytter)
    return () => {
      this.#lyttere.delete(lytter)
    }
  }

  øyeblikk = () => this.versjon

  #meld() {
    this.versjon++
    for (const l of this.#lyttere) l()
  }

  settGrenser(fra: number, til: number) {
    const forrigeTil = this.til
    this.fra = fra
    this.til = til
    if (this.live && til > forrigeTil) {
      // I sanntid: hvis klokka lå veldig langt bak eller ikke var startet, hopp
      // fram til 1 minutt bak sanntidskanten så løperne beveger seg jevnt.
      if (this.t < fra || til - this.t > LIVE_FORSINKELSE_MS * 3) {
        this.t = Math.max(fra, til - LIVE_FORSINKELSE_MS)
      }
    } else {
      this.t = Math.min(Math.max(this.t, fra), til)
    }
    this.#meld()
  }

  /** Pausen tiden står i nå, eller `null` når noen løper. */
  get pausenNå(): readonly [number, number] | null {
    return this.live ? null : (this.pauser.find(([fra, til]) => this.t >= fra && this.t < til) ?? null)
  }

  settLive(på: boolean) {
    if (this.live === på) return
    this.live = på
    if (på) {
      this.fart = 1
      this.t = Math.max(this.fra, this.til - LIVE_FORSINKELSE_MS)
      if (!this.spiller) {
        this.spiller = true
        this.#sist = performance.now()
        this.#sistMeldt = 0
        this.#ramme = requestAnimationFrame(this.#tikk)
      }
    }
    this.#meld()
  }

  sett(t: number) {
    this.t = Math.min(Math.max(t, this.fra), this.til)
    this.#meld()
  }

  settFart(fart: number) {
    this.fart = fart
    this.#meld()
  }

  spill() {
    if (this.spiller) return
    // Står den på slutten, begynner den på nytt (unntatt i sanntid).
    if (!this.live && this.t >= this.til) this.t = this.fra
    this.spiller = true
    this.#sist = performance.now()
    this.#sistMeldt = 0
    this.#ramme = requestAnimationFrame(this.#tikk)
    this.#meld()
  }

  pause() {
    if (!this.spiller) return
    this.spiller = false
    if (this.#ramme !== null) cancelAnimationFrame(this.#ramme)
    this.#ramme = null
    this.#meld()
  }

  veksle() {
    if (this.spiller) this.pause()
    else this.spill()
  }

  stopp() {
    this.live = false
    this.pause()
    this.#lyttere.clear()
  }

  #tikk = (nå: number) => {
    const dt = nå - this.#sist
    this.#sist = nå
    const forrigeT = this.t
    // I sanntid holdes avspillingen minst 1 minutt bak veggklokka (når sporet
    // faktisk pågår nå), så pakkene fra Garmin Connect rekker fram i tide.
    const grense = this.live ? Math.max(this.fra, Math.min(this.til, Date.now() - LIVE_FORSINKELSE_MS)) : this.til
    const pause = this.pausenNå
    this.t = pause
      ? Math.min(pause[1], this.t + dt * Math.max(this.fart, (pause[1] - pause[0]) / PAUSE_VARER_MS))
      : Math.min(grense, this.t + dt * this.fart)
    if (this.t >= this.til && !this.live) {
      this.spiller = false
      this.#ramme = null
      this.#meld()
      return
    }
    if (nå - this.#sistMeldt >= TEGN_MS && (this.t !== forrigeT || !this.live)) {
      this.#sistMeldt = nå
      this.#meld()
    }
    this.#ramme = requestAnimationFrame(this.#tikk)
  }
}

/** De første `n` bokstavene i et ord, med stor forbokstav. */
function begynnelse(ord: string, n: number): string {
  const tegn = Array.from(ord.replace(/[^\p{L}\p{N}]/gu, ''))
  const ut = tegn.slice(0, n).join('')
  return ut.charAt(0).toLocaleUpperCase('nb') + ut.slice(1).toLocaleLowerCase('nb')
}

/**
 * Det korte navnet på lappen ved løperen, som i Livelox og andre: de to første
 * bokstavene i fornavnet og de to første i etternavnet («Ola Nordmann» gir
 * «OlNo»). Fornavnet er det første ordet og etternavnet det siste, så et
 * mellomnavn faller bort. Ett ord gir de tre første bokstavene.
 */
export function kortnavn(navn: string): string {
  const ord = navn.trim().split(/\s+/).filter((o) => begynnelse(o, 1))
  if (ord.length === 0) return '?'
  if (ord.length === 1) return begynnelse(ord[0], 3)
  return begynnelse(ord[0], 2) + begynnelse(ord[ord.length - 1], 2)
}

/**
 * De korte navnene til alle løperne, nøklet på id. Får to det samme, får de
 * et tall bak i rekkefølgen de står («OlNo1», «OlNo2»), så lappene skilles.
 */
export function kortnavnene(spor: readonly { id: string; navn: string }[]): Map<string, string> {
  const korte = spor.map((s) => kortnavn(s.navn))
  const antall = new Map<string, number>()
  for (const k of korte) antall.set(k, (antall.get(k) ?? 0) + 1)
  const sett = new Map<string, number>()
  const ut = new Map<string, string>()
  spor.forEach((s, i) => {
    const k = korte[i]
    if ((antall.get(k) ?? 0) < 2) {
      ut.set(s.id, k)
      return
    }
    const nr = (sett.get(k) ?? 0) + 1
    sett.set(k, nr)
    ut.set(s.id, `${k}${nr}`)
  })
  return ut
}

// --- Klasser som slås sammen ---------------------------------------------------

/**
 * Hvilke løpere avspillingen viser ved siden av klassen som er valgt:
 * bare klassen, også klassene med samme løype (de samme postene i samme
 * rekkefølge), også klassene som har minst ett strekk felles med den, eller
 * alle sporene.
 */
export type Klasseutvalg = 'klasse' | 'lik' | 'felles' | 'alle'

/** Strekkene i en løype, som «fra>til». */
function strekkene(poster: readonly string[]): Set<string> {
  const ut = new Set<string>()
  for (let i = 0; i + 1 < poster.length; i++) ut.add(`${poster[i]}>${poster[i + 1]}`)
  return ut
}

/** Antall strekk to løyper har felles. */
export function fellesstrekk(a: readonly string[], b: readonly string[]): number {
  const iA = strekkene(a)
  let n = 0
  for (const k of strekkene(b)) if (iA.has(k)) n++
  return n
}

/**
 * Løypene (id-er) som hører med når `valgt` er klassen og `utvalg` sier
 * hvor mye som slås sammen. `løyper` er postene i hver løype. `null`: alle.
 */
export function klassegruppe(
  løyper: ReadonlyMap<string, readonly string[]>,
  valgt: string,
  utvalg: Klasseutvalg,
): Set<string> | null {
  if (utvalg === 'alle') return null
  const egne = løyper.get(valgt)
  const ut = new Set([valgt])
  if (utvalg === 'klasse' || !egne) return ut
  const nøkkel = egne.join('|')
  for (const [id, poster] of løyper) {
    if (id === valgt) continue
    if (utvalg === 'lik' ? poster.join('|') === nøkkel : fellesstrekk(egne, poster) > 0) ut.add(id)
  }
  return ut
}

/** Normalisert navn til å kjenne igjen en løper: små bokstaver, ett mellomrom. */
function likNavn(navn: string): string {
  return navn.toLocaleLowerCase('nb').replace(/\s+/g, ' ').trim()
}

/**
 * En klasse i velgeren: klassene fra løypefila (`Course.klasser`), og en
 * løype uten flere klasser som én. Resultatene og sporene fordeles på dem.
 */
export interface Avspillingsklasse {
  /** `løype|klasse`, eller bare løypa når den ikke har flere klasser. */
  nøkkel: string
  løype: string
  /** `null`: hele løypa. */
  klasse: string | null
  navn: string
}

/** Klassene i løpet, løype for løype, slik velgeren viser dem. */
export function avspillingsklasser(
  løyper: readonly { id: string; name: string; klasser?: readonly string[] }[],
): Avspillingsklasse[] {
  return løyper.flatMap((l): Avspillingsklasse[] => {
    const klasser = [...new Set((l.klasser ?? []).map((k) => k.trim()).filter(Boolean))]
    if (klasser.length > 1) {
      return klasser.map((k) => ({ nøkkel: `${l.id}|${k}`, løype: l.id, klasse: k, navn: k === l.name ? k : `${k} (${l.name})` }))
    }
    const navn = klasser[0] && klasser[0] !== l.name ? `${klasser[0]} (${l.name})` : l.name
    return [{ nøkkel: l.id, løype: l.id, klasse: null, navn }]
  })
}

/** Om sporet hører til klassen: løypa, og klassen når klassen er en av flere. */
export function iKlassen(s: Avspillingsspor, k: Avspillingsklasse): boolean {
  const p = s.passeringer
  return Boolean(p && p.løype === k.løype && (k.klasse === null || p.klasse === k.klasse))
}

/**
 * Sporene som spilles når klassen `k` er valgt med `utvalg`: bare klassen,
 * eller løypene `klassegruppe` gir (med alle klassene i dem). `k === null`:
 * alle.
 */
export function sporIUtvalget(
  spor: readonly Avspillingsspor[],
  k: Avspillingsklasse | null,
  løyper: ReadonlyMap<string, readonly string[]>,
  utvalg: Klasseutvalg,
): Avspillingsspor[] {
  if (!k) return [...spor]
  if (utvalg === 'klasse') return spor.filter((s) => iKlassen(s, k))
  const gruppe = klassegruppe(løyper, k.løype, utvalg)
  return gruppe ? spor.filter((s) => s.passeringer && gruppe.has(s.passeringer.løype)) : [...spor]
}

/** Hvor mange klasser utvalget rundt `k` gir, til velgeren. */
export function klasserIUtvalget(
  klasser: readonly Avspillingsklasse[],
  k: Avspillingsklasse,
  løyper: ReadonlyMap<string, readonly string[]>,
  utvalg: Klasseutvalg,
): number {
  if (utvalg === 'klasse') return 1
  const gruppe = klassegruppe(løyper, k.løype, utvalg)
  return gruppe ? klasser.filter((x) => gruppe.has(x.løype)).length : klasser.length
}

/**
 * Klassen den innloggede løp, når et av sporene har navnet hens: helt likt,
 * eller med det samme fornavnet og etternavnet (første og siste ord).
 */
export function egenKlasse(
  spor: readonly Avspillingsspor[],
  navn: string | null | undefined,
  klasser: readonly Avspillingsklasse[],
): Avspillingsklasse | null {
  const p = egenLøpsinfo(spor, navn)
  if (!p) return null
  return (
    klasser.find((k) => k.løype === p.løype && k.klasse !== null && k.klasse === p.klasse) ??
    klasser.find((k) => k.løype === p.løype && k.klasse === null) ??
    null
  )
}

/**
 * Løypa (id-en i løypefila) kartet viser i avspillingen, i Spor og for
 * publikum: den strekket eller draget som er valgt, hører til, så den løperen
 * som følges, løp, så den de som sammenlignes, har felles, så klassens, og
 * uten klasse den alle løp. `null` når løperne løp ulike løyper: da står alle
 * postene, til en klasse eller en løper velges.
 *
 * Av `spor` brukes bare id-en og passeringene, så lista fra serveren holder
 * før punktene er hentet.
 */
export function løypaIAvspillingen(
  løyper: readonly { id: string }[],
  valg: Pick<Avspillingsvalg, 'strekk' | 'drag' | 'følg' | 'panel' | 'valgte' | 'duell'> | null,
  klasse: Pick<Avspillingsklasse, 'løype'> | null,
  spor: readonly Pick<Avspillingsspor, 'id' | 'passeringer'>[],
): string | null {
  const finnes = (id: string | null | undefined): string | null => (id && løyper.some((l) => l.id === id) ? id : null)
  const felles = (ider: readonly string[] | null): string | null => {
    const løpt = new Set(
      spor.flatMap((s) => (s.passeringer && (!ider || ider.includes(s.id)) ? [s.passeringer.løype] : [])),
    )
    return løpt.size === 1 ? finnes([...løpt][0]) : null
  }
  // Et strekk i en gaflet løype har id-en til gaflingen (`løypaTil`).
  const strekk = valg?.strekk?.løype
  const iStrekket = strekk ? spor.find((s) => s.passeringer && løypaTil(s.passeringer) === strekk) : undefined
  const fulgt = valg?.følg ? spor.find((s) => s.id === valg.følg) : undefined
  const sammenlignes = iPanelet(valg)
  return (
    finnes(iStrekket?.passeringer?.løype ?? strekk) ??
    finnes(valg?.drag?.løype) ??
    finnes(fulgt?.passeringer?.løype) ??
    (sammenlignes ? felles(sammenlignes) : null) ??
    finnes(klasse?.løype) ??
    felles(null) ??
    (løyper.length === 1 ? løyper[0]!.id : null)
  )
}

function egenLøpsinfo(spor: readonly Avspillingsspor[], navn: string | null | undefined): Passeringer | null {
  if (!navn?.trim()) return null
  const mitt = likNavn(navn)
  const ender = (n: string) => {
    const ord = n.split(' ')
    return `${ord[0]} ${ord[ord.length - 1]}`
  }
  const treff =
    spor.find((s) => s.passeringer && likNavn(s.navn) === mitt) ??
    spor.find((s) => s.passeringer && ender(likNavn(s.navn)) === ender(mitt))
  return treff?.passeringer ?? null
}

// --- Tidsmerker ----------------------------------------------------------------

/** Så ofte (ms) det står en tverrstrek langs sporet i avspillingen, så farten kan leses av avstanden. */
export const TIDSMERKE_MS = 15_000

/** Retningen ved et tidsmerke regnes over så lang tid (ms) hver vei, så GPS-støy ikke vrir streken. */
const TIDSMERKE_RETNING_MS = 5_000

/** Et tidsmerke: stedet, og retningen sporet går der (`dx`, `dy` i kartets millimeter, ikke normert). */
export interface Tidsmerke {
  /** Tiden (ms) løperen var der. */
  t: number
  x: number
  y: number
  dx: number
  dy: number
}

/**
 * Stedene der løperen var hvert `steg` ms, regnet fra `anker` (starten av
 * sporet, så merkene står fast mens det spilles), mellom `fra` og `til`.
 * Ikke over et hull i sporet (mer enn et minutt mellom punktene). Retningen
 * er fra der løperen var litt før til litt etter (`TIDSMERKE_RETNING_MS`),
 * så streken på tvers står vinkelrett på sporet. Står løperen stille, er
 * den 0, 0.
 */
export function tidsmerker(
  punkter: readonly Tidspunkt[],
  anker: number,
  fra: number,
  til: number,
  steg = TIDSMERKE_MS,
): Tidsmerke[] {
  if (punkter.length < 2 || til < fra) return []
  const ut: Tidsmerke[] = []
  let j = 1
  for (let t = anker + Math.max(1, Math.ceil((fra - anker) / steg)) * steg; t <= til; t += steg) {
    while (j < punkter.length && punkter[j].t < t) j++
    if (j >= punkter.length) break
    const a = punkter[j - 1]
    const b = punkter[j]
    if (a.t > t || b.t - a.t > 60_000) continue
    const andel = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0
    // Punktene litt før og litt etter, uten å gå over et hull.
    let i0 = j - 1
    while (i0 > 0 && punkter[i0].t > t - TIDSMERKE_RETNING_MS && punkter[i0].t - punkter[i0 - 1].t <= 60_000) i0--
    let i1 = j
    while (
      i1 < punkter.length - 1 &&
      punkter[i1].t < t + TIDSMERKE_RETNING_MS &&
      punkter[i1 + 1].t - punkter[i1].t <= 60_000
    ) {
      i1++
    }
    ut.push({
      t,
      x: a.x + (b.x - a.x) * andel,
      y: a.y + (b.y - a.y) * andel,
      dx: punkter[i1].x - punkter[i0].x,
      dy: punkter[i1].y - punkter[i0].y,
    })
  }
  return ut
}
