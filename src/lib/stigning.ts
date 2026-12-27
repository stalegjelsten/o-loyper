/**
 * Stigningen i en løype, regnet av Kartverkets høydemodell.
 *
 * Høydene leses langs veien løperne tar (`stigningsbane` i veivalg.ts), ett
 * punkt per meter eller så, og stigningen summeres over hele løypa i den
 * rekkefølgen den løpes. En stigning teller først når den er over
 * `TERSKEL_M`: høydemodellen er ujevn på desimeteren, og uten terskelen ville
 * alle småhumpene blitt med og gitt langt for mye. Tellingen går over postene, så
 * en slak bakke ikke blir borte fordi den er delt i to strekk, og fordeles
 * på strekkene etterpå (`fordelStigning`).
 *
 * Modulen er ren. Hentingen og avlesingen gjøres i veivalgsarbeideren.
 */
import type { Høyderuter } from './trykk/relieff'
import type { Affin } from './worldfil'
import type { Boks, Punkt } from './types'

/** Minste stigning og fall som regnes med, i meter. */
export const TERSKEL_M = 1

/** Stigning og fall på ett strekk, i meter. */
export interface Strekkstigning {
  opp: number
  ned: number
}

/**
 * Fordeler stigningen i løypa på strekkene. `profiler` er høydene langs hvert
 * strekk, i løypas rekkefølge, der det siste punktet i ett er det første i det
 * neste. Summen av strekkene er stigningen i løypa. Punkter uten høyde (NaN)
 * hoppes over.
 *
 * Løypa deles i oppover- og nedoverbakker ved de høyeste og laveste punktene
 * som skiller seg fra det forrige med mer enn terskelen. Et strekk får den delen
 * av hver bakke som løpes på det, målt på det høyeste (eller laveste) punktet
 * så langt, så ujevnheter inne i bakken verken legges til eller trekkes fra.
 */
export function fordelStigning(profiler: readonly ArrayLike<number>[], terskel = TERSKEL_M): Strekkstigning[] {
  const ut = profiler.map(() => ({ opp: 0, ned: 0 }))
  const z: number[] = []
  const strekk: number[] = []
  profiler.forEach((p, s) => {
    for (let i = 0; i < p.length; i++) {
      const v = p[i]!
      if (v !== v) continue
      z.push(v)
      strekk.push(s)
    }
  })
  if (z.length < 2) return ut

  /** Vendepunktene: der en bakke som er høy nok, slutter og den neste begynner. */
  const vend: number[] = [0]
  let lavest = 0
  let høyest = 0
  /** 1 oppover, -1 nedover, 0 til den første bakken er høy nok. */
  let retning = 0
  for (let i = 1; i < z.length; i++) {
    if (retning <= 0) {
      if (z[i]! <= z[lavest]!) lavest = i
      else if (z[i]! - z[lavest]! >= terskel) {
        if (retning < 0 || lavest > 0) vend.push(lavest)
        retning = 1
        høyest = i
        lavest = i
        continue
      }
    }
    if (retning >= 0) {
      if (z[i]! >= z[høyest]!) høyest = i
      else if (z[høyest]! - z[i]! >= terskel) {
        if (retning > 0 || høyest > 0) vend.push(høyest)
        retning = -1
        lavest = i
        høyest = i
      }
    }
  }
  if (retning > 0) vend.push(høyest)
  else if (retning < 0) vend.push(lavest)

  for (let k = 1; k < vend.length; k++) {
    const fra = vend[k - 1]!
    const til = vend[k]!
    const opp = z[til]! > z[fra]!
    if (Math.abs(z[til]! - z[fra]!) < terskel) continue
    let nådd = z[fra]!
    for (let i = fra + 1; i <= til; i++) {
      if (opp ? z[i]! <= nådd : z[i]! >= nådd) continue
      ut[strekk[i]!]![opp ? 'opp' : 'ned'] += Math.abs(z[i]! - nådd)
      nådd = z[i]!
    }
  }
  return ut
}

/** Stigningen i hele løypa, i meter. */
export function samletStigning(strekk: readonly Strekkstigning[]): number {
  return strekk.reduce((sum, s) => sum + s.opp, 0)
}

/** Høydemodellen slik den er hentet, med veien fra kartet til rutene. */
export interface Høydemodell {
  ruter: Høyderuter
  utm: Boks
  affin: Affin
}

/** Høyden i et punkt i kartet, i meter, eller NaN der modellen ikke har noen. */
export function høydeI(m: Høydemodell, p: Punkt): number {
  const [a, b, c, d, e, f] = m.affin
  const { bredde: w, høyde: h, z } = m.ruter
  const celleX = (m.utm.maxX - m.utm.minX) / w
  const celleY = (m.utm.maxY - m.utm.minY) / h
  const fx = (a * p.x + c * p.y + e - m.utm.minX) / celleX - 0.5
  const fy = (m.utm.maxY - (b * p.x + d * p.y + f)) / celleY - 0.5
  if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) return NaN
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = Math.max(0, Math.min(1, fx - x0))
  const ty = Math.max(0, Math.min(1, fy - y0))
  return (
    (z[y0 * w + x0]! * (1 - tx) + z[y0 * w + x1]! * tx) * (1 - ty) +
    (z[y1 * w + x0]! * (1 - tx) + z[y1 * w + x1]! * tx) * ty
  )
}

/** Høydene langs en bane, med høyst `steg` meter mellom punktene. */
export function høydeprofil(m: Høydemodell, bane: readonly Punkt[], steg = 1): Float32Array {
  const [a, b] = m.affin
  const meterPerMm = Math.hypot(a, b)
  const ut: number[] = []
  bane.forEach((p, i) => {
    if (i === 0) {
      ut.push(høydeI(m, p))
      return
    }
    const fra = bane[i - 1]!
    const n = Math.max(1, Math.ceil((Math.hypot(p.x - fra.x, p.y - fra.y) * meterPerMm) / steg))
    for (let k = 1; k <= n; k++) {
      ut.push(høydeI(m, { x: fra.x + ((p.x - fra.x) * k) / n, y: fra.y + ((p.y - fra.y) * k) / n }))
    }
  })
  return Float32Array.from(ut)
}

/** Hvorfor stigningen ikke kan regnes, i ord til brukeren. */
export function stigningsfeil(profiler: readonly ArrayLike<number>[]): string | null {
  let alle = 0
  let mangler = 0
  for (const p of profiler) {
    for (let i = 0; i < p.length; i++) {
      alle++
      if (p[i] !== p[i]) mangler++
    }
  }
  if (alle === 0) return 'Løypa har ingen strekk å regne på.'
  if (mangler === alle) return 'Kartverket har ingen høyder her. Høydemodellen dekker bare Norge.'
  if (mangler / alle > 0.02) return `Kartverket mangler høyder på ${Math.round((mangler / alle) * 100)} % av løypa.`
  return null
}
