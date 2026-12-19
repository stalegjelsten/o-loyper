/**
 * Forslag til klipp i postringene, ut fra det som ligger på kartet.
 *
 * Kartindeksen (`byggKartindeks`) har detaljene i kartet med symbolet tolket
 * og geometrien i kartmillimeter. Her holdes hver ring opp mot dem: der
 * streken i ringen går over en punktdetalj, en liten flate eller et stup,
 * foreslås et klipp — og over stier, bekker og gjerder når det er bedt om.
 * Strekkene holdes opp mot de samme detaljene (`foreslåStrekklipp`): punktene
 * under streken, og linjene som går langs den.
 *
 * Det er forslag, ikke klipp: indeksen kjenner bare midtlinjer og punkter,
 * ikke hvor bredt symbolet tegnes, og hva som er verdt et klipp, er skjønn.
 * Løypeleggeren ser dem i kartet og tar dem i bruk selv.
 */
import { hentNære, type Kartindeks } from './kartgjenkjenning'
import type { Punkt, Ringklipp, Strekklipp } from './types'

/** Halve bredden av et punktsymbol slik det tegnes, i kartmillimeter. */
export const PUNKT_HALVBREDDE_MM = 0.4
/** Halve bredden av en linje (sti, stup, bekk) slik den tegnes. */
export const LINJE_HALVBREDDE_MM = 0.15
/** Lufta på hver side av det som klippes fram. */
export const LUFT_MM = 0.1
/** Et klipp er aldri kortere enn dette, så det synes på arket. */
export const MINSTE_KLIPP_GRADER = 8
/**
 * Dekker ett objekt mer av ringen enn dette, går det langs ringen framfor å
 * krysse den, og et klipp ville tatt bort ringen uten å vise noe fram.
 */
export const LENGSTE_KLIPP_GRADER = 45
/** Så mye av en ring kan forslagene klippe til sammen. */
export const MEST_KLIPT_GRADER = 144
/** En bit ring kortere enn dette mellom to klipp klippes med. */
export const MINSTE_RINGBIT_GRADER = 6
/** Flater større enn dette i utstrekning er bakgrunn, ikke en detalj. */
export const STØRSTE_FLATE_MM = 2
/** Linjer og flater under denne vekta i indeksen gir ikke klipp. */
const MINSTE_PRIORITET = 8
/** Stup (IOF 2.1): linja som alltid er verdt et klipp. */
const STUP = '2.1'

/** Ringen deles i så små biter, i grader. */
const STEG = 0.5
const N = 360 / STEG

export interface Klippvalg {
  /** Bredden på streken i ringen, i kartmillimeter. */
  strek?: number
  /**
   * Ta med stier, veier, bekker, gjerder og andre linjer som krysser ringen.
   * Uten er det bare stup av linjene: de andre leses greit gjennom det lilla,
   * og i et detaljert terreng ville de hakket opp hver ring.
   */
  linjer?: boolean
  /** Klipp ringen alt har; forslagene tar ikke med det som alt er klipt. */
  finnes?: readonly Ringklipp[]
}

interface Bue {
  start: number
  antall: number
  prioritet: number
}

/** Avstanden i annen fra punktet til linjestykket. */
function avstand2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  let t = l2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l2
  if (t < 0) t = 0
  else if (t > 1) t = 1
  return (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2
}

/** De sammenhengende bitene av ringen som er merket, også over 0°. */
function biter(merket: Uint8Array): { start: number; antall: number }[] {
  let første = -1
  for (let i = 0; i < N; i++) {
    if (!merket[i]) {
      første = i
      break
    }
  }
  if (første < 0) return [{ start: 0, antall: N }]
  const ut: { start: number; antall: number }[] = []
  let start = -1
  for (let k = 1; k <= N; k++) {
    const i = (første + k) % N
    if (merket[i]) {
      if (start < 0) start = i
    } else if (start >= 0) {
      ut.push({ start, antall: (i - start + N) % N })
      start = -1
    }
  }
  return ut
}

/**
 * Klippene kartet foreslår for én ring med midten i `midt` og radius `radius`
 * (kartmillimeter, midt i streken). Buene er i grader mot klokka fra kartets
 * øst, som `Ringklipp` ellers.
 */
export function foreslåRingklipp(
  indeks: Kartindeks,
  midt: Punkt,
  radius: number,
  valg: Klippvalg = {},
): Ringklipp[] {
  if (!(radius > 0)) return []
  const halvStrek = (valg.strek ?? 0.35) / 2

  const sx = new Float64Array(N)
  const sy = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    const v = (i * STEG * Math.PI) / 180
    sx[i] = midt.x + radius * Math.cos(v)
    sy[i] = midt.y + radius * Math.sin(v)
  }

  const buer: Bue[] = []
  const dekket = new Uint8Array(N)
  for (const o of hentNære(indeks, midt.x, midt.y, radius + 1)) {
    const info = indeks.symboler[indeks.symIdx[o]!]
    if (!info) continue
    const start = indeks.start[o]!
    const antall = indeks.antall[o]!
    const k = indeks.koord
    dekket.fill(0)

    if (info.rolle === 'punkt') {
      const r2 = (PUNKT_HALVBREDDE_MM + halvStrek) ** 2
      const px = k[start]!
      const py = k[start + 1]!
      for (let i = 0; i < N; i++) {
        if ((sx[i]! - px) ** 2 + (sy[i]! - py) ** 2 <= r2) dekket[i] = 1
      }
    } else if (info.rolle === 'linje') {
      if (info.prioritet < MINSTE_PRIORITET || antall < 2) continue
      if (!valg.linjer && info.iof !== STUP) continue
      const r2 = (LINJE_HALVBREDDE_MM + halvStrek) ** 2
      for (let j = 0; j < antall - 1; j++) {
        const ax = k[start + 2 * j]!
        const ay = k[start + 2 * j + 1]!
        const bx = k[start + 2 * j + 2]!
        const by = k[start + 2 * j + 3]!
        for (let i = 0; i < N; i++) {
          if (!dekket[i] && avstand2(sx[i]!, sy[i]!, ax, ay, bx, by) <= r2) dekket[i] = 1
        }
      }
    } else if (info.rolle === 'flate') {
      if (info.prioritet < MINSTE_PRIORITET || antall < 3) continue
      const b = o * 4
      const størst = Math.max(
        indeks.bbox[b + 2]! - indeks.bbox[b]!,
        indeks.bbox[b + 3]! - indeks.bbox[b + 1]!,
      )
      if (størst > STØRSTE_FLATE_MM) continue
      const r2 = halvStrek ** 2
      for (let i = 0; i < N; i++) {
        const px = sx[i]!
        const py = sy[i]!
        let inne = false
        let nær = false
        for (let j = 0, f = antall - 1; j < antall; f = j++) {
          const ax = k[start + 2 * j]!
          const ay = k[start + 2 * j + 1]!
          const bx = k[start + 2 * f]!
          const by = k[start + 2 * f + 1]!
          if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inne = !inne
          if (!nær && avstand2(px, py, ax, ay, bx, by) <= r2) nær = true
        }
        if (inne || nær) dekket[i] = 1
      }
    } else {
      // Høydekurver og skråningstagger: for vanlige til å gi klipp av seg selv.
      continue
    }

    for (const bit of biter(dekket)) {
      if (bit.antall * STEG > LENGSTE_KLIPP_GRADER) continue
      buer.push({ ...bit, prioritet: info.prioritet })
    }
  }
  if (buer.length === 0) return []

  // Det viktigste først, og det korteste av to like viktige, til ringen ikke
  // tåler mer.
  buer.sort((a, b) => b.prioritet - a.prioritet || a.antall - b.antall)
  const luft = Math.ceil((LUFT_MM / radius) * (180 / Math.PI) / STEG)
  const minst = Math.ceil(MINSTE_KLIPP_GRADER / STEG)
  const tak = MEST_KLIPT_GRADER / STEG
  const klipt = new Uint8Array(N)
  let sum = 0
  for (const bue of buer) {
    let fra = bue.start - luft
    let lengde = bue.antall + 2 * luft
    if (lengde < minst) {
      fra -= Math.floor((minst - lengde) / 2)
      lengde = minst
    }
    let nye = 0
    for (let j = 0; j < lengde; j++) if (!klipt[(((fra + j) % N) + N) % N]) nye++
    if (sum + nye > tak) continue
    for (let j = 0; j < lengde; j++) klipt[(((fra + j) % N) + N) % N] = 1
    sum += nye
  }

  // En stubb av ringen mellom to klipp er bare støy.
  const ring = new Uint8Array(N)
  for (let i = 0; i < N; i++) ring[i] = klipt[i] ? 0 : 1
  if (sum > 0 && sum < N) {
    for (const bit of biter(ring)) {
      if (bit.antall * STEG >= MINSTE_RINGBIT_GRADER) continue
      for (let j = 0; j < bit.antall; j++) klipt[(bit.start + j) % N] = 1
    }
  }

  // Det ringen alt har klipt, foreslås ikke en gang til.
  for (const f of valg.finnes ?? []) {
    if (f.til - f.fra >= 360) return []
    for (let i = 0; i < N; i++) {
      const v = (((i * STEG - f.fra) % 360) + 360) % 360
      if (v <= f.til - f.fra) klipt[i] = 0
    }
  }

  return biter(klipt)
    .filter((b) => b.antall * STEG >= 2)
    .map((b) => {
      const fra = (((b.start - 0.5) * STEG) % 360 + 360) % 360
      return { fra, til: fra + b.antall * STEG }
    })
    .sort((a, b) => a.fra - b.fra)
}

/** Forslaget i `liste` som dekker retningen `grader`, eller -1. */
export function forslagVed(liste: readonly Ringklipp[], grader: number): number {
  return liste.findIndex((k) => (((grader - k.fra) % 360) + 360) % 360 <= k.til - k.fra)
}

// --- Strekk ----------------------------------------------------------------

/** Et klipp i et strekk er aldri kortere enn dette, i kartmillimeter. */
export const MINSTE_STREKKLIPP_MM = 0.8
/** En linje må følge strekket minst så langt før den regnes som dekket. */
export const MINSTE_LANGS_MM = 1.5
/** Så mye kan linja og strekket sprike og fortsatt gå «langs» hverandre. */
export const MEST_SPRIK_GRADER = 25
/** Et hull kortere enn dette i en linje som følger strekket, hører med. */
const HULL_LANGS_MM = 0.6
/** En stubb av strekket kortere enn dette mellom to klipp klippes med. */
export const MINSTE_STREKKBIT_MM = 1
/** Så stor del av et strekk kan forslagene klippe til sammen. */
export const MEST_KLIPT_ANDEL = 0.5
/** Strekket deles i så små biter, i kartmillimeter. */
const STEG_MM = 0.1

export interface Strekkvalg {
  /** Bredden på streken, i kartmillimeter. */
  strek?: number
  /** Så langt fra hver ende tegnes ikke strekket (det ligger inni ringen). */
  fraKutt?: number
  tilKutt?: number
  /** Klipp strekket alt har. */
  finnes?: readonly Strekklipp[]
}

/** Sammenhengende merkede biter av en rekke, som [start, antall]. */
function rekker(merket: Uint8Array): [number, number][] {
  const ut: [number, number][] = []
  let start = -1
  for (let i = 0; i <= merket.length; i++) {
    if (i < merket.length && merket[i]) {
      if (start < 0) start = i
    } else if (start >= 0) {
      ut.push([start, i - start])
      start = -1
    }
  }
  return ut
}

/**
 * Klippene kartet foreslår for et strekk langs `bane` (fra midten av den ene
 * posten til midten av den andre, med knekkene). Under streken er det først
 * og fremst punktdetaljene som blir borte; en linje som krysser, leses greit
 * på hver side, men en sti, bekk eller et stup som går langs streken, ligger
 * skjult hele veien. Klippene måles i kartmillimeter langs banen, som
 * `Strekklipp`.
 */
export function foreslåStrekklipp(
  indeks: Kartindeks,
  bane: readonly Punkt[],
  valg: Strekkvalg = {},
): Strekklipp[] {
  if (bane.length < 2) return []
  const halvStrek = (valg.strek ?? 0.35) / 2

  // Prøvepunktene langs banen, med retningen strekket har der.
  const px: number[] = []
  const py: number[] = []
  const rx: number[] = []
  const ry: number[] = []
  let lengde = 0
  let rest = 0
  for (let j = 0; j < bane.length - 1; j++) {
    const a = bane[j]!
    const b = bane[j + 1]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l === 0) continue
    const ux = (b.x - a.x) / l
    const uy = (b.y - a.y) / l
    let t = rest
    for (; t <= l; t += STEG_MM) {
      px.push(a.x + ux * t)
      py.push(a.y + uy * t)
      rx.push(ux)
      ry.push(uy)
    }
    rest = t - l
    lengde += l
  }
  const n = px.length
  const første = Math.max(0, Math.ceil((valg.fraKutt ?? 0) / STEG_MM))
  const siste = Math.min(n - 1, Math.floor((lengde - (valg.tilKutt ?? 0)) / STEG_MM))
  if (siste - første < 2) return []

  const nære = new Set<number>()
  for (let j = 0; j < bane.length - 1; j++) {
    const a = bane[j]!
    const b = bane[j + 1]!
    const r = Math.hypot(b.x - a.x, b.y - a.y) / 2 + 1
    for (const o of hentNære(indeks, (a.x + b.x) / 2, (a.y + b.y) / 2, r)) nære.add(o)
  }

  const buer: Bue[] = []
  const dekket = new Uint8Array(n)
  const minstCos = Math.cos((MEST_SPRIK_GRADER * Math.PI) / 180)
  for (const o of nære) {
    const info = indeks.symboler[indeks.symIdx[o]!]
    if (!info) continue
    const start = indeks.start[o]!
    const antall = indeks.antall[o]!
    const k = indeks.koord
    dekket.fill(0)

    if (info.rolle === 'punkt') {
      const r2 = (PUNKT_HALVBREDDE_MM + halvStrek) ** 2
      const x = k[start]!
      const y = k[start + 1]!
      for (let i = første; i <= siste; i++) {
        if ((px[i]! - x) ** 2 + (py[i]! - y) ** 2 <= r2) dekket[i] = 1
      }
    } else if (info.rolle === 'linje') {
      if (info.prioritet < MINSTE_PRIORITET || antall < 2) continue
      const r2 = (LINJE_HALVBREDDE_MM + halvStrek) ** 2
      for (let j = 0; j < antall - 1; j++) {
        const ax = k[start + 2 * j]!
        const ay = k[start + 2 * j + 1]!
        const bx = k[start + 2 * j + 2]!
        const by = k[start + 2 * j + 3]!
        const l = Math.hypot(bx - ax, by - ay)
        if (l === 0) continue
        const lx = (bx - ax) / l
        const ly = (by - ay) / l
        for (let i = første; i <= siste; i++) {
          if (dekket[i]) continue
          // Bare der linja går samme vei som strekket: en kryssing leses greit.
          if (Math.abs(lx * rx[i]! + ly * ry[i]!) < minstCos) continue
          if (avstand2(px[i]!, py[i]!, ax, ay, bx, by) <= r2) dekket[i] = 1
        }
      }
      // Linja svinger litt ut og inn under streken; små hull hører med.
      const hull = Math.round(HULL_LANGS_MM / STEG_MM)
      const biter = rekker(dekket)
      for (let b = 1; b < biter.length; b++) {
        const slutt = biter[b - 1]![0] + biter[b - 1]![1]
        if (biter[b]![0] - slutt <= hull) for (let i = slutt; i < biter[b]![0]; i++) dekket[i] = 1
      }
      for (const [s, a] of rekker(dekket)) {
        if (a * STEG_MM < MINSTE_LANGS_MM) for (let i = s; i < s + a; i++) dekket[i] = 0
      }
    } else if (info.rolle === 'flate') {
      if (info.prioritet < MINSTE_PRIORITET || antall < 3) continue
      const b = o * 4
      const størst = Math.max(
        indeks.bbox[b + 2]! - indeks.bbox[b]!,
        indeks.bbox[b + 3]! - indeks.bbox[b + 1]!,
      )
      if (størst > STØRSTE_FLATE_MM) continue
      const r2 = halvStrek ** 2
      for (let i = første; i <= siste; i++) {
        let inne = false
        let nær = false
        for (let j = 0, f = antall - 1; j < antall; f = j++) {
          const ax = k[start + 2 * j]!
          const ay = k[start + 2 * j + 1]!
          const bx = k[start + 2 * f]!
          const by = k[start + 2 * f + 1]!
          if (ay > py[i]! !== by > py[i]! && px[i]! < ((bx - ax) * (py[i]! - ay)) / (by - ay) + ax) inne = !inne
          if (!nær && avstand2(px[i]!, py[i]!, ax, ay, bx, by) <= r2) nær = true
        }
        if (inne || nær) dekket[i] = 1
      }
    } else {
      continue
    }
    for (const [s, a] of rekker(dekket)) buer.push({ start: s, antall: a, prioritet: info.prioritet })
  }
  if (buer.length === 0) return []

  buer.sort((a, b) => b.prioritet - a.prioritet || a.antall - b.antall)
  const luft = Math.ceil(LUFT_MM / STEG_MM)
  const minst = Math.ceil(MINSTE_STREKKLIPP_MM / STEG_MM)
  const tak = (siste - første) * MEST_KLIPT_ANDEL
  const klipt = new Uint8Array(n)
  let sum = 0
  for (const bue of buer) {
    let fra = bue.start - luft
    let antall = bue.antall + 2 * luft
    if (antall < minst) {
      fra -= Math.floor((minst - antall) / 2)
      antall = minst
    }
    const a = Math.max(første, fra)
    const b = Math.min(siste, fra + antall - 1)
    let nye = 0
    for (let i = a; i <= b; i++) if (!klipt[i]) nye++
    if (sum + nye > tak) continue
    for (let i = a; i <= b; i++) klipt[i] = 1
    sum += nye
  }

  // En stubb av strekket mellom to klipp er bare støy.
  const stubb = Math.round(MINSTE_STREKKBIT_MM / STEG_MM)
  const biter = rekker(klipt)
  for (let b = 1; b < biter.length; b++) {
    const slutt = biter[b - 1]![0] + biter[b - 1]![1]
    if (biter[b]![0] - slutt < stubb) for (let i = slutt; i < biter[b]![0]; i++) klipt[i] = 1
  }

  for (const f of valg.finnes ?? []) {
    const a = Math.max(0, Math.floor(f.fra / STEG_MM))
    const b = Math.min(n - 1, Math.ceil((f.fra + f.lengde) / STEG_MM))
    for (let i = a; i <= b; i++) klipt[i] = 0
  }

  return rekker(klipt)
    .filter(([, a]) => a * STEG_MM >= MINSTE_STREKKLIPP_MM / 2)
    .map(([s, a]) => ({ fra: Math.max(0, (s - 0.5) * STEG_MM), lengde: a * STEG_MM }))
}

/** Forslaget i `liste` som dekker stedet `langs` millimeter ut i strekket, eller -1. */
export function strekkforslagVed(liste: readonly Strekklipp[], langs: number): number {
  return liste.findIndex((k) => langs >= k.fra && langs <= k.fra + k.lengde)
}

/** Biten av banen mellom `a` og `b` millimeter ut i den, med knekkene imellom. */
export function baneutsnitt(bane: readonly Punkt[], a: number, b: number): Punkt[] {
  const ut: Punkt[] = []
  let gått = 0
  for (let j = 0; j < bane.length - 1; j++) {
    const p = bane[j]!
    const q = bane[j + 1]!
    const l = Math.hypot(q.x - p.x, q.y - p.y)
    if (l === 0) continue
    const ved = (t: number) => ({ x: p.x + ((q.x - p.x) * t) / l, y: p.y + ((q.y - p.y) * t) / l })
    if (ut.length === 0 && a <= gått + l) ut.push(ved(Math.max(0, a - gått)))
    if (ut.length > 0) {
      if (b <= gått + l) {
        ut.push(ved(b - gått))
        return ut
      }
      ut.push({ x: q.x, y: q.y })
    }
    gått += l
  }
  return ut
}

/** Linja flyttet `d` millimeter til venstre for retningen den går. */
export function sideforskjøvet(punkter: readonly Punkt[], d: number): Punkt[] {
  return punkter.map((p, i) => {
    const før = punkter[Math.max(0, i - 1)]!
    const etter = punkter[Math.min(punkter.length - 1, i + 1)]!
    const l = Math.hypot(etter.x - før.x, etter.y - før.y) || 1
    return { x: p.x - ((etter.y - før.y) / l) * d, y: p.y + ((etter.x - før.x) / l) * d }
  })
}
