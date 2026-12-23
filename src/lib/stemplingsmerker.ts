/**
 * Stemplingsmerkene i en engangsløype på eget kart (lib/engangsloype.ts):
 * hvor på sporet løperen var da hen stemplet ved hver post, ut fra
 * strekktidene i Eventor. Merkene viser bare hvor løperen var; postene legger
 * løypeleggeren selv.
 *
 * Tiden i brikkesystemet og i GPS-en går ikke alltid likt. Klokkeavviket er
 * sekunder som legges til stemplingene før de settes på sporet, som
 * forskyvningen i kartarkivet.
 *
 * Modulen er ren.
 */
import type { Engangssporpunkt, Stemplinger } from './engangsloype.ts'

export interface Stemplingsmerke {
  lat: number
  lon: number
  /** «S», «M», eller nummeret i rekkefølgen med koden: «3 · 31». */
  navn: string
  /** Tiden fra start, «12:34», når starten er kjent; ellers klokkeslettet i brikkesystemet. */
  tid: string
}

/** Hvor sporet var ved tiden `t` (ms), lineært mellom punktene, eller `null` utenfor sporet. */
export function posisjonVed(spor: readonly Engangssporpunkt[], t: number): { lat: number; lon: number } | null {
  if (spor.length === 0 || t < spor[0]![2] || t > spor[spor.length - 1]![2]) return null
  // Binærsøk etter det siste punktet som ikke er etter t.
  let lo = 0
  let hi = spor.length - 1
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1
    if (spor[m]![2] <= t) lo = m
    else hi = m - 1
  }
  const a = spor[lo]!
  const b = spor[Math.min(lo + 1, spor.length - 1)]!
  const andel = b[2] > a[2] ? (t - a[2]) / (b[2] - a[2]) : 0
  return { lat: a[0] + (b[0] - a[0]) * andel, lon: a[1] + (b[1] - a[1]) * andel }
}

/**
 * Så langt utenfor sporet starten og målet kan være og likevel stå på
 * sporets ende. Løperen stopper ofte klokka på målstreken, så målstemplingen
 * med klokkeavviket havner like etter det siste punktet (og starten like
 * før det første, når klokka ble startet sent).
 */
export const ENDESLAKK_MS = 30_000

/**
 * Hvor sporet var ved stemplingen: som `posisjonVed`, men starten og målet
 * står på sporets første og siste punkt når de er høyst `ENDESLAKK_MS`
 * utenfor.
 */
export function stemplingsposisjon(
  spor: readonly Engangssporpunkt[],
  t: number,
  art: 's' | 'p' | 'm',
): { lat: number; lon: number } | null {
  const her = posisjonVed(spor, t)
  if (her || spor.length === 0) return her
  const først = spor[0]!
  const sist = spor[spor.length - 1]!
  if (art === 'm' && t > sist[2] && t - sist[2] <= ENDESLAKK_MS) return { lat: sist[0], lon: sist[1] }
  if (art === 's' && t < først[2] && først[2] - t <= ENDESLAKK_MS) return { lat: først[0], lon: først[1] }
  return null
}

/** Sekunder som «m:ss» eller «t:mm:ss». */
export function løpstid(sek: number): string {
  const s = Math.max(0, Math.round(sek))
  const t = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return t > 0 ? `${t}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Klokkeslettet `t` (ms) i norsk tid, «12:34:56». */
function klokkeslett(t: number): string {
  return new Date(t).toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour12: false })
}

/**
 * Merkene for stemplingene som havner på sporet med klokkeavviket `avvik`
 * (sekunder). Postene nummereres i rekkefølgen de står i, også dem som
 * havner utenfor sporet, så nummeret er det samme som i resultatlista.
 */
export function stemplingsmerker(
  spor: readonly Engangssporpunkt[],
  stemplinger: Stemplinger,
  avvik: number,
): Stemplingsmerke[] {
  const start = stemplinger.poster.find((p) => p.art === 's')
  const ut: Stemplingsmerke[] = []
  let nr = 0
  for (const p of stemplinger.poster) {
    if (p.art === 'p') nr++
    const her = stemplingsposisjon(spor, p.t + avvik * 1000, p.art)
    if (!her) continue
    const navn = p.art === 's' ? 'S' : p.art === 'm' ? 'M' : p.kode ? `${nr} · ${p.kode}` : `${nr}`
    const tid = start ? løpstid((p.t - start.t) / 1000) : klokkeslett(p.t)
    ut.push({ ...her, navn, tid })
  }
  return ut
}
