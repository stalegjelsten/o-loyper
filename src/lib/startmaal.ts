/**
 * Start og mål som ligger oppå hverandre.
 *
 * Normene har ikke noe eget symbol for det, og to fulle symboler over
 * hverandre gir strekene i kryss — det ser ut som en feil, ikke som et valg.
 * Derfor tegnes de på en av to måter, etter hvor nær de står:
 *
 * - **Samlet** (`samlet`), når midtene står nesten på samme sted: målets ytre
 *   ring med starttrekanten innskrevet, så hjørnene møter ringen, og trekanten
 *   peker mot første post. Den indre målringen tas bort — den ville krysset
 *   trekantens kanter. Symbolet står der målet står.
 * - **Hver for seg, med klippede ringer**, når de står merkbart fra hverandre
 *   men symbolene går inn i hverandre: trekanten og dobbeltringen tegnes som
 *   vanlig, men ringene klippes der de ville krysset eller kommet for nær
 *   trekanten (`målringklipp`).
 */
import type { Control, Punkt, Ringklipp } from './types'

/**
 * Hvor nær midtene må stå for at start og mål tegnes som ett symbol, i
 * normmillimeter (på papiret). Lenger fra hverandre enn dette ville det
 * samlede symbolet flyttet starten merkbart.
 */
export const SAMLET_GRENSE_MM = 1

export interface StartVedMål {
  startId: string
  målId: string
  /** Tegnes som ett symbol, se fila. Ellers klippes målringene. */
  samlet: boolean
}

/**
 * Startene som ligger så nær et mål at symbolene går inn i hverandre, med
 * målet de ligger ved. Har en start flere mål innenfor `overlapp`, er det
 * nærmeste som gjelder, og hvert mål tar bare én start. Grensene er i samme
 * mål som posisjonene.
 */
export function startVedMål(
  poster: readonly Control[],
  posisjon: (c: Control) => Punkt,
  grenser: { samlet: number; overlapp: number },
): StartVedMål[] {
  const ut: StartVedMål[] = []
  const mål = poster.filter((c) => c.kind === 'finish')
  if (mål.length === 0) return ut
  const tatt = new Set<string>()
  const sett = new Set<string>()
  for (const start of poster) {
    if (start.kind !== 'start' || sett.has(start.id)) continue
    sett.add(start.id)
    const ps = posisjon(start)
    let best: { id: string; d: number } | null = null
    for (const m of mål) {
      if (tatt.has(m.id)) continue
      const pm = posisjon(m)
      const d = Math.hypot(pm.x - ps.x, pm.y - ps.y)
      if (d <= grenser.overlapp && (!best || d < best.d)) best = { id: m.id, d }
    }
    if (best) {
      ut.push({ startId: start.id, målId: best.id, samlet: best.d <= grenser.samlet })
      tatt.add(best.id)
    }
  }
  return ut
}

/**
 * Klippene i målets to ringer, så de ikke krysser eller kommer nærmere
 * starttrekanten enn `avstand` (fra midten av den ene streken til midten av
 * den andre). Vinklene er som i `Ringklipp`: grader mot klokka fra øst, y opp.
 *
 * `retning` er vinkelen trekantens første hjørne peker i, i grader, og
 * `trekantR` avstanden fra trekantens midte til hjørnene.
 */
export function målringklipp(
  mål: Punkt,
  start: Punkt,
  retning: number,
  mm: { ytre: number; indre: number; trekantR: number; avstand: number },
): { ytre: Ringklipp[]; indre: Ringklipp[] } {
  const hjørner = [0, 120, 240].map((a) => {
    const v = ((retning + a) * Math.PI) / 180
    return { x: start.x - mål.x + mm.trekantR * Math.cos(v), y: start.y - mål.y + mm.trekantR * Math.sin(v) }
  })
  return {
    ytre: klippRundtTrekant(mm.ytre, hjørner, mm.avstand),
    indre: klippRundtTrekant(mm.indre, hjørner, mm.avstand),
  }
}

/** Gradsteget ringen prøves i. Klippene blir like nøyaktige som dette. */
const STEG = 0.5

/**
 * Klippene i en ring med radius `r` om origo, der den ligger inni trekanten
 * eller nærmere kantene enn `avstand`.
 */
function klippRundtTrekant(r: number, hjørner: Punkt[], avstand: number): Ringklipp[] {
  const kanter = hjørner.map((a, i) => [a, hjørner[(i + 1) % 3]!] as const)
  // Hjørnene i samme omløpsretning, så «inni» er venstre side av hver kant.
  const omløp = Math.sign(
    (hjørner[1]!.x - hjørner[0]!.x) * (hjørner[2]!.y - hjørner[0]!.y) -
      (hjørner[1]!.y - hjørner[0]!.y) * (hjørner[2]!.x - hjørner[0]!.x),
  )
  const klippes = (p: Punkt) => {
    let inni = true
    for (const [a, b] of kanter) {
      const dx = b.x - a.x
      const dy = b.y - a.y
      if ((dx * (p.y - a.y) - dy * (p.x - a.x)) * omløp < 0) inni = false
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
      if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < avstand) return true
    }
    return inni
  }

  const n = Math.round(360 / STEG)
  const merket = Array.from({ length: n }, (_, i) => {
    const v = (i * STEG * Math.PI) / 180
    return klippes({ x: r * Math.cos(v), y: r * Math.sin(v) })
  })
  const start = merket.indexOf(false)
  if (start < 0) return [{ fra: 0, til: 360 }]
  // Går rundt fra et punkt som står, så ingen bit deles over 0°.
  const ut: Ringklipp[] = []
  let fra: number | null = null
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n
    const vinkel = (start + k) * STEG
    if (merket[i] && fra === null) fra = vinkel - STEG / 2
    if (!merket[i] && fra !== null) {
      const til = vinkel - STEG / 2
      const f = ((fra % 360) + 360) % 360
      ut.push({ fra: f, til: f + (til - fra) })
      fra = null
    }
  }
  return ut
}
