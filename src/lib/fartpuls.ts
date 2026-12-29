/**
 * Farten og pulsen til én løper gjennom løpet, til grafen under tidslinja i
 * avspillingen (`components/Fartpulsgraf.tsx`).
 *
 * Tiden er avspillingens egen (`Avspillingsklokke.t`), så grafen er en
 * tidslinje til: strekene i den og klokka peker på det samme. Regnestykket
 * følger grafen i kartarkivet utenfor appen (`GraphSVG` der): farten er jevnet
 * over 20 sekunder (`medFart`), aksen for fart går til 98-persentilen, så et
 * hopp i GPS-en ikke flater den ut, og pulsen står mellom hele tiere.
 *
 * Modulen er ren.
 */
import type { Avspillingsspor } from './avspilling'

/** Så mange steg er grafen delt i. */
export const GRAFSTEG = 360

/** Er det lenger mellom to punkter enn dette (ms), er det et hull i linja. */
const HULL_MS = 30_000

/** `null` er et hull: løperen ventet på de andre, eller klokka målte ikke. */
export type Grafverdi = number | null

export interface Fartpuls {
  /** Første og siste tid i avspillingen løperen har punkter for, ms. */
  fra: number
  til: number
  /** Km/t i hvert steg. */
  fart: Grafverdi[]
  /** Toppen av fartsaksen, km/t. */
  fartsmaks: number
  /** Slag i minuttet i hvert steg, eller `null` når sporet ikke har puls. */
  puls: Grafverdi[] | null
  pulsmin: number
  pulsmaks: number
  snitt: {
    /** Km/t i snitt, uten ventingen ved postene. */
    fart: number | null
    puls: number | null
    /** Den høyeste pulsen som er målt. */
    høyest: number | null
  }
}

/** Farten og pulsen til løperen, eller `null` når sporet ikke har farten i seg. */
export function fartpuls(s: Avspillingsspor, felles: boolean, steg = GRAFSTEG): Fartpuls | null {
  const p = s.punkter
  if (p.length < 2) return null
  const nullpunkt = felles ? p[0].t : 0
  const fra = p[0].t
  const til = p[p.length - 1].t
  if (til <= fra || p.every((q) => q.v === undefined)) return null
  const venter = (a: number, b: number) =>
    b - a > HULL_MS || (s.pauser?.some(([kom, gikk]) => a >= kom - 1 && b <= gikk + 1 && b - a > 1) ?? false)

  const rekke = (verdi: (q: (typeof p)[number]) => number | undefined): Grafverdi[] => {
    const sum = new Float64Array(steg)
    const antall = new Uint32Array(steg)
    const i = (t: number) => Math.min(steg - 1, Math.floor(((t - fra) / (til - fra)) * steg))
    for (const q of p) {
      const v = verdi(q)
      if (v === undefined) continue
      sum[i(q.t)] += v
      antall[i(q.t)]++
    }
    const ut: Grafverdi[] = Array.from(sum, (x, k) => (antall[k] ? x / antall[k] : null))
    // Et steg uten punkter ligger mellom to punkter: da er verdien på linja
    // mellom dem, om det ikke er et hull der.
    let j = 0
    const med = p.filter((q) => verdi(q) !== undefined)
    for (let k = 0; k < steg; k++) {
      if (ut[k] !== null) continue
      const t = fra + ((k + 0.5) / steg) * (til - fra)
      while (j + 1 < med.length && med[j + 1].t <= t) j++
      const a = med[j]
      const b = med[j + 1]
      if (!a || !b || a.t > t || b.t <= a.t || venter(a.t, b.t)) continue
      ut[k] = verdi(a)! + ((verdi(b)! - verdi(a)!) * (t - a.t)) / (b.t - a.t)
    }
    return ut
  }

  const fart = rekke((q) => (q.v === undefined ? undefined : q.v * 3.6))
  const sortert = fart.filter((v): v is number => v !== null).sort((a, b) => a - b)
  const topp = sortert[Math.floor(0.98 * (sortert.length - 1))] ?? 0
  const puls = p.some((q) => q.p !== undefined) ? rekke((q) => q.p) : null

  let [meter, tid, slag, pulstid, høyest, lavest] = [0, 0, 0, 0, -Infinity, Infinity]
  for (let k = 0; k < p.length; k++) {
    const b = p[k]
    if (b.p !== undefined) høyest = Math.max(høyest, b.p)
    if (k === 0) continue
    const a = p[k - 1]
    if (venter(a.t, b.t)) continue
    if (a.m !== undefined && b.m !== undefined) {
      meter += b.m - a.m
      tid += b.t - a.t
    }
    if (a.p !== undefined && b.p !== undefined) {
      slag += ((a.p + b.p) / 2) * (b.t - a.t)
      pulstid += b.t - a.t
    }
  }
  let topppuls = -Infinity
  for (const v of puls ?? []) {
    if (v === null) continue
    lavest = Math.min(lavest, v)
    topppuls = Math.max(topppuls, v)
  }
  const pulsmin = Number.isFinite(lavest) ? Math.floor(lavest / 10) * 10 : 0
  return {
    fra: fra - nullpunkt,
    til: til - nullpunkt,
    fart,
    fartsmaks: Math.max(4, Math.ceil(topp / 2) * 2),
    puls,
    pulsmin,
    pulsmaks: Number.isFinite(topppuls) ? Math.max(pulsmin + 10, Math.ceil(topppuls / 10) * 10) : 0,
    snitt: {
      fart: tid > 0 ? (meter / tid) * 3600 : null,
      puls: pulstid > 0 ? slag / pulstid : null,
      høyest: Number.isFinite(høyest) ? høyest : null,
    },
  }
}

/** Steget grafen har ved tiden `t`, eller `null` utenfor løperens spor. */
export function stegVed(g: Pick<Fartpuls, 'fra' | 'til' | 'fart'>, t: number): number | null {
  if (t < g.fra || t > g.til) return null
  return Math.min(g.fart.length - 1, Math.floor(((t - g.fra) / (g.til - g.fra)) * g.fart.length))
}

/** Tempoet i minutter per kilometer, «6:12», eller `null` når løperen i praksis står. */
export function tempotekst(kmt: number | null): string | null {
  // Under 2 km/t (30:00 per kilometer) sier ikke tempoet noe.
  if (kmt === null || kmt <= 2) return null
  const s = Math.round(3600 / kmt)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
