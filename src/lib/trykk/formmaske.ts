/**
 * Formmaske til teknikktrening: kartet synes bare inne i et omriss — et
 * juletre, et hjerte, en stjerne eller en egen SVG — og løypa ligger inni.
 * Alt utenfor omrisset er hvitt.
 *
 * Omrisset er lagret normert (`Omriss`): ringer av tall x, y, x, y …, med y
 * oppover som i kartet, midt på null og 1 på den lengste leden. Ved tegning
 * plasseres det rundt løypa av seg selv (`plasserOmriss`): løypa legges der
 * i formen det er mest plass (dypest inne, regnet med et avstandsfelt), og
 * formen gjøres akkurat så stor at hver post og hvert strekk ligger minst
 * `luft` innenfor kanten.
 *
 * En SVG leses med lib/svgVektor.ts og slås sammen til én flate: hver form
 * med sin fyllregel, og alle formene lagt sammen (en hvit bakgrunn hoppes
 * over). Flaten rastreres, og kanten finnes igjen med marching squares
 * (`nivåkurver` i lib/korridor.ts), så overlapp og kryssende streker blir rene
 * ringer.
 */
import { nivåkurver } from '../korridor'
import { lesSvg } from '../svgVektor'
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './bane'

interface Punkt {
  x: number
  y: number
}

/** Ringer med x, y, x, y …, normert: y oppover, midt på null, lengste led 1. */
export type Omriss = number[][]

export type Formnavn = 'juletre' | 'hjerte' | 'stjerne' | 'svg'

const ring = (punkter: [number, number][]): number[] => punkter.flatMap(([x, y]) => [x, y])

function hjerte(): number[] {
  const n = 72
  const p: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const t = (i * 2 * Math.PI) / n
    const x = 16 * Math.sin(t) ** 3
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    p.push([x, y])
  }
  return ring(p)
}

function stjerne(): number[] {
  const p: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const v = Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 === 0 ? 1 : 0.42
    p.push([r * Math.cos(v), r * Math.sin(v)])
  }
  return ring(p)
}

/** Et juletre i tre etasjer, med stamme. */
const JULETRE = ring([
  [0, 0.5],
  [0.19, 0.22],
  [0.1, 0.22],
  [0.3, -0.06],
  [0.17, -0.06],
  [0.4, -0.37],
  [0.07, -0.37],
  [0.07, -0.5],
  [-0.07, -0.5],
  [-0.07, -0.37],
  [-0.4, -0.37],
  [-0.17, -0.06],
  [-0.3, -0.06],
  [-0.1, 0.22],
  [-0.19, 0.22],
])

export const FORMER: { form: Exclude<Formnavn, 'svg'>; navn: string; omriss: Omriss }[] = [
  { form: 'juletre', navn: 'Juletre', omriss: normert([JULETRE]) },
  { form: 'hjerte', navn: 'Hjerte', omriss: normert([hjerte()]) },
  { form: 'stjerne', navn: 'Stjerne', omriss: normert([stjerne()]) },
]

/** Flest punkter et omriss fra en SVG kan ha, så det tåler å lagres. */
const MAKS_PUNKTER = 1500

/** Omrisset flyttet og skalert til midt på null med lengste led 1, avrundet. */
export function normert(ringer: readonly (readonly number[])[]): Omriss {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const r of ringer) {
    for (let i = 0; i + 1 < r.length; i += 2) {
      minX = Math.min(minX, r[i]!)
      maxX = Math.max(maxX, r[i]!)
      minY = Math.min(minY, r[i + 1]!)
      maxY = Math.max(maxY, r[i + 1]!)
    }
  }
  const led = Math.max(maxX - minX, maxY - minY)
  if (!Number.isFinite(led) || led <= 0) return []
  const mx = (minX + maxX) / 2
  const my = (minY + maxY) / 2
  const rund = (v: number) => Math.round(v * 10000) / 10000
  return ringer
    .filter((r) => r.length >= 6)
    .map((r) => r.map((v, i) => rund((v - (i % 2 === 0 ? mx : my)) / led)))
}

/** Omrisset med gyldige tall, eller `undefined`. */
export function rensOmriss(v: unknown): Omriss | undefined {
  if (!Array.isArray(v)) return undefined
  const ringer: number[][] = []
  let antall = 0
  for (const r of v) {
    if (!Array.isArray(r) || r.length < 6 || r.length % 2 !== 0) continue
    if (!r.every((t) => typeof t === 'number' && Number.isFinite(t) && Math.abs(t) <= 1)) continue
    antall += r.length / 2
    if (antall > MAKS_PUNKTER) break
    ringer.push(r as number[])
  }
  return ringer.length > 0 ? ringer : undefined
}

// --- Rastrering og avstandsfelt ----------------------------------------------

interface Kant {
  ax: number
  ay: number
  bx: number
  by: number
}

/** Kantene i ringene (lukket). */
function kanterAv(ringer: readonly (readonly Punkt[])[]): Kant[] {
  const kanter: Kant[] = []
  for (const r of ringer) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!
      const b = r[(i + 1) % r.length]!
      if (a.y !== b.y) kanter.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y })
    }
  }
  return kanter
}

/**
 * Fyller `inne` (B × H, rad for rad fra x0, y0 med rutestørrelse h) der
 * ringene dekker midten av ruta, med partall-ulik eller ikke-null.
 */
function rastrer(
  inne: Uint8Array,
  B: number,
  H: number,
  x0: number,
  y0: number,
  h: number,
  ringer: readonly (readonly Punkt[])[],
  jevnOdde: boolean,
): void {
  const kanter = kanterAv(ringer)
  const kryss: { x: number; retning: number }[] = []
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * h
    kryss.length = 0
    for (const k of kanter) {
      if (k.ay > y !== k.by > y) {
        kryss.push({ x: k.ax + ((y - k.ay) * (k.bx - k.ax)) / (k.by - k.ay), retning: k.by > k.ay ? 1 : -1 })
      }
    }
    if (kryss.length < 2) continue
    kryss.sort((a, b) => a.x - b.x)
    let vikling = 0
    for (let n = 0; n < kryss.length - 1; n++) {
      vikling = jevnOdde ? vikling ^ 1 : vikling + kryss[n]!.retning
      if (vikling === 0) continue
      const i0 = Math.max(0, Math.ceil((kryss[n]!.x - x0) / h - 0.5))
      const i1 = Math.min(B - 1, Math.floor((kryss[n + 1]!.x - x0) / h - 0.5))
      for (let i = i0; i <= i1; i++) inne[j * B + i] = 1
    }
  }
}

/** Kvadrert avstand til nærmeste mål langs én rekke (Felzenszwalb og Huttenlocher). */
function avstand1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    while (s <= z[k]!) {
      k--
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!)
    }
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++
    d[q] = (q - v[k]!) ** 2 + f[v[k]!]!
  }
}

/** Avstanden i ruter fra hver rute til nærmeste rute der `mål` er sant. */
function avstandTil(mål: (k: number) => boolean, B: number, H: number): Float64Array {
  const STOR = 1e12
  const ut = new Float64Array(B * H)
  for (let k = 0; k < B * H; k++) ut[k] = mål(k) ? 0 : STOR
  const n = Math.max(B, H)
  const f = new Float64Array(n)
  const d = new Float64Array(n)
  const v = new Int32Array(n)
  const z = new Float64Array(n + 1)
  for (let i = 0; i < B; i++) {
    for (let j = 0; j < H; j++) f[j] = ut[j * B + i]!
    avstand1d(f, H, d, v, z)
    for (let j = 0; j < H; j++) ut[j * B + i] = d[j]!
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < B; i++) f[i] = ut[j * B + i]!
    avstand1d(f, B, d, v, z)
    for (let i = 0; i < B; i++) ut[j * B + i] = Math.sqrt(d[i]!)
  }
  return ut
}

/** Avstanden med fortegn til kanten, negativ inne, i samme enhet som `h`. */
function fortegnsfelt(inne: Uint8Array, B: number, H: number, h: number): Float32Array {
  const tilInne = avstandTil((k) => inne[k] === 1, B, H)
  const tilUte = avstandTil((k) => inne[k] === 0, B, H)
  const felt = new Float32Array(B * H)
  for (let k = 0; k < B * H; k++) {
    felt[k] = inne[k] ? -(tilUte[k]! - 0.5) * h : (tilInne[k]! - 0.5) * h
  }
  return felt
}

/** Et avstandsfelt over et omriss: rutenett og verdier. */
interface Formfelt {
  felt: Float32Array
  B: number
  H: number
  x0: number
  y0: number
  h: number
}

const RUTER = 200
const feltlager = new Map<string, Formfelt>()

function ringerAv(omriss: Omriss): Punkt[][] {
  return omriss.map((r) => {
    const p: Punkt[] = []
    for (let i = 0; i + 1 < r.length; i += 2) p.push({ x: r[i]!, y: r[i + 1]! })
    return p
  })
}

function rutenett(minX: number, minY: number, maxX: number, maxY: number, ruter: number) {
  const h = Math.max(maxX - minX, maxY - minY) / ruter
  const x0 = minX - 4 * h
  const y0 = minY - 4 * h
  const B = Math.ceil((maxX - minX) / h) + 9
  const H = Math.ceil((maxY - minY) / h) + 9
  return { h, x0, y0, B, H }
}

function formfelt(omriss: Omriss): Formfelt {
  const nøkkel = JSON.stringify(omriss)
  const husket = feltlager.get(nøkkel)
  if (husket) return husket
  const ringer = ringerAv(omriss)
  const { h, x0, y0, B, H } = rutenett(-0.5, -0.5, 0.5, 0.5, RUTER)
  const inne = new Uint8Array(B * H)
  rastrer(inne, B, H, x0, y0, h, ringer, true)
  const ff: Formfelt = { felt: fortegnsfelt(inne, B, H, h), B, H, x0, y0, h }
  if (feltlager.size >= 8) feltlager.delete(feltlager.keys().next().value!)
  feltlager.set(nøkkel, ff)
  return ff
}

/** Feltet i et punkt, lineært mellom rutene. Langt ute utenfor rutenettet. */
function feltI(ff: Formfelt, x: number, y: number): number {
  const fi = (x - ff.x0) / ff.h - 0.5
  const fj = (y - ff.y0) / ff.h - 0.5
  if (fi < 0 || fj < 0 || fi > ff.B - 1 || fj > ff.H - 1) return 1
  const i = Math.min(ff.B - 2, Math.floor(fi))
  const j = Math.min(ff.H - 2, Math.floor(fj))
  const u = fi - i
  const w = fj - j
  const f = ff.felt
  const a = f[j * ff.B + i]! * (1 - u) + f[j * ff.B + i + 1]! * u
  const b = f[(j + 1) * ff.B + i]! * (1 - u) + f[(j + 1) * ff.B + i + 1]! * u
  return a * (1 - w) + b * w
}

// --- Plassering rundt løypa --------------------------------------------------

export interface Plassering {
  /** Punktet i formen (normert) som ligger på `midt`. */
  q: Punkt
  /** Midten av løypa, i kartets millimeter. */
  midt: Punkt
  /** Kartets millimeter per enhet i formen. */
  skala: number
}

const plasslager = new Map<string, Plassering | null>()

/**
 * Hvor formen skal stå for at alle `punkter` (i kartets millimeter) ligger
 * minst `luft` millimeter innenfor kanten, så liten som mulig. `null` uten
 * punkter eller når formen ikke har noe innside.
 */
export function plasserOmriss(omriss: Omriss, punkter: readonly Punkt[], luft: number): Plassering | null {
  if (omriss.length === 0 || punkter.length === 0) return null
  const nøkkel = JSON.stringify([omriss, punkter, luft])
  if (plasslager.has(nøkkel)) return plasslager.get(nøkkel)!
  const ff = formfelt(omriss)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of punkter) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const midt = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
  const rel = punkter.map((p) => ({ x: p.x - midt.x, y: p.y - midt.y }))
  const utstrekning = Math.max(1e-3, luft, ...rel.map((r) => Math.hypot(r.x, r.y)))
  const passer = (q: Punkt, s: number) => rel.every((r) => feltI(ff, q.x + r.x / s, q.y + r.y / s) <= -luft / s)

  // Kandidatene er punkter inne i formen, de dypeste først.
  const kandidater: { q: Punkt; d: number }[] = []
  const N = 15
  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      const q = { x: -0.5 + (a + 0.5) / N, y: -0.5 + (b + 0.5) / N }
      const d = feltI(ff, q.x, q.y)
      if (d < 0) kandidater.push({ q, d })
    }
  }
  kandidater.sort((a, b) => a.d - b.d)

  let best: Plassering | null = null
  for (const { q } of kandidater) {
    let lo: number
    let hi: number
    if (!best) {
      hi = utstrekning * 2
      let n = 0
      while (!passer(q, hi) && n++ < 24) hi *= 2
      if (n > 24 || !passer(q, hi)) continue
      lo = hi / 2
      // Kanskje passer den allerede mindre enn første forsøk.
      if (n === 0) lo = 0
    } else {
      hi = best.skala * 0.98
      if (!passer(q, hi)) continue
      lo = 0
    }
    for (let n = 0; n < 24 && hi - lo > hi * 0.002; n++) {
      const m = (lo + hi) / 2
      if (m > 0 && passer(q, m)) hi = m
      else lo = m
    }
    best = { q, midt, skala: hi }
  }

  if (plasslager.size >= 16) plasslager.delete(plasslager.keys().next().value!)
  plasslager.set(nøkkel, best)
  return best
}

/** Omrisset plassert i kartet, i kartets millimeter, `større` ganger plasseringen. */
export function omrissIKartet(omriss: Omriss, plass: Plassering, større = 1): Punkt[][] {
  const s = plass.skala * større
  return ringerAv(omriss).map((r) =>
    r.map((p) => ({ x: plass.midt.x + s * (p.x - plass.q.x), y: plass.midt.y + s * (p.y - plass.q.y) })),
  )
}

// --- SVG ---------------------------------------------------------------------

/** Delbanene i en bane som punktlister, med kurvene delt i rette stykker. */
export function delbaner(bane: Bane): Punkt[][] {
  const ut: Punkt[][] = []
  let nå: Punkt[] = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i]!
    if (op === FLYTT) {
      if (nå.length >= 2) ut.push(nå)
      nå = [{ x: bane[i + 1]!, y: bane[i + 2]! }]
      i += 3
    } else if (op === LINJE) {
      nå.push({ x: bane[i + 1]!, y: bane[i + 2]! })
      i += 3
    } else if (op === KURVE) {
      const p0 = nå[nå.length - 1] ?? { x: bane[i + 5]!, y: bane[i + 6]! }
      const [x1, y1, x2, y2, x3, y3] = bane.slice(i + 1, i + 7) as [number, number, number, number, number, number]
      for (let k = 1; k <= 12; k++) {
        const t = k / 12
        const u = 1 - t
        nå.push({
          x: u * u * u * p0.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          y: u * u * u * p0.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        })
      }
      i += 7
    } else if (op === LUKK) {
      if (nå.length >= 2) ut.push(nå)
      const start = nå[0]
      nå = start ? [start] : []
      i += 1
    } else {
      break
    }
  }
  if (nå.length >= 2) ut.push(nå)
  return ut.filter((r) => r.length >= 3)
}

const erHvit = (farge: string | undefined) => farge !== undefined && /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(farge)

/**
 * Omrisset i en SVG: alle formene lagt sammen til én flate, normert. Kaster
 * en feil med en forklaring når fila ikke har noe å bruke.
 */
export function omrissFraSvg(tekst: string): Omriss {
  const bilde = lesSvg(tekst)
  const flater: { ringer: Punkt[][]; jevnOdde: boolean }[] = []
  for (const f of bilde.former) {
    // En hvit bakgrunn uten strek er ikke en del av formen.
    if (erHvit(f.fyll) && !f.strek) continue
    const ringer = delbaner(f.bane)
    // Bare strek: de lukkede delbanene er omrisset.
    if (ringer.length > 0) flater.push({ ringer, jevnOdde: f.fyll ? f.jevnOdde : true })
  }
  if (flater.length === 0) throw new Error('Fant ingen flater eller streker i SVG-fila.')

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const f of flater) {
    for (const r of f.ringer) {
      for (const p of r) {
        minX = Math.min(minX, p.x)
        maxX = Math.max(maxX, p.x)
        minY = Math.min(minY, p.y)
        maxY = Math.max(maxY, p.y)
      }
    }
  }
  if (!(maxX - minX > 0 && maxY - minY > 0)) throw new Error('Formen i SVG-fila har ingen utstrekning.')

  const { h, x0, y0, B, H } = rutenett(minX, minY, maxX, maxY, 400)
  const inne = new Uint8Array(B * H)
  for (const f of flater) rastrer(inne, B, H, x0, y0, h, f.ringer, f.jevnOdde)
  // Kurvene i feltet ligger midt i rutene, så rutenettet forskyves en halv rute.
  const felt = fortegnsfelt(inne, B, H, h)
  const ringer = nivåkurver(felt, B, H, x0 + h / 2, y0 + h / 2, h, h * 0.4)
    .filter((r) => r.length >= 3)
    // SVG har y nedover; kartet har den oppover.
    .map((r) => r.flatMap((p) => [p.x, -p.y]))
  const omriss = normert(ringer)
  if (omriss.length === 0) throw new Error('Fant ingen lukket form i SVG-fila.')
  const antall = omriss.reduce((sum, r) => sum + r.length / 2, 0)
  if (antall > MAKS_PUNKTER) throw new Error('Formen i SVG-fila er for detaljert. Forenkle den i tegneprogrammet.')
  return omriss
}
