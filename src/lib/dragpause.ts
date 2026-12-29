/**
 * Pausene i en intervalløype, lest av et spor: når løperen kom fram til
 * posten et drag slutter ved, og når hen løp ut på det neste.
 *
 * Ringen rundt posten alene er ikke nok. Laget venter ofte like utenfor den,
 * og GPS-en driver mens løperen står, så både «inn i ringen» og «ut av ringen»
 * kan være hvor som helst i pausen. Derfor letes det etter stoppene
 * (`finnStopp`): tidsrommene løperen sto stille.
 *
 * - Draget er slutt når løperen kom fram, og senest da hen stoppet ved posten
 *   (`stansetVed`).
 * - Det neste begynner når løperen løper fra det siste stoppet, eller fra
 *   posten, om hen passerer den etterpå (`gikkFra`).
 *
 * Et stopp innenfor radiusen er alltid pause. Utenfor den må det vare
 * `VENTER_S`, så en som stopper opp for å lese kartet, ikke får draget sitt
 * delt. Klokka gjør det samme underveis (klokke/source/LopDrag.mc). Modulen
 * er ren, og importeres av serveren.
 */
import type { Sporpunkt } from './sporfil.ts'

export const JORDRADIUS = 6_371_000

export interface Sted {
  lat: number
  lon: number
}

/** Et lokalt plan i meter rundt et punkt: nært nok for en orienteringspost. */
export function iMeter(lat0: number, lon0: number) {
  const kx = (Math.PI / 180) * JORDRADIUS * Math.cos((lat0 * Math.PI) / 180)
  const ky = (Math.PI / 180) * JORDRADIUS
  return (lat: number, lon: number): [number, number] => [(lon - lon0) * kx, (lat - lat0) * ky]
}

/** Avstanden i meter mellom to steder nær hverandre. */
export function meterMellom(a: Sted, b: Sted): number {
  const [x, y] = iMeter(b.lat, b.lon)(a.lat, a.lon)
  return Math.hypot(x, y)
}

/** Et stopp: løperen sto stille fra og til (ms). */
export interface Stopp {
  fra: number
  til: number
  /** Meter fra posten da løperen stoppet, og da hen gikk. */
  dInn: number
  dUt: number
}

/** Så lenge (sekunder) må løperen stå utenfor radiusen for at det er pause. Som `STAA_S` på klokka. */
export const VENTER_S = 20
/** Så lenge (sekunder) må løperen stå innenfor radiusen for å være framme før sporet er ved posten. */
const FRAMME_S = 10
/** Så mye (meter) lenger unna enn det nærmeste kan løperen være når hen er framme, eller ennå ikke har gått. */
export const FRAMME_M = 5
/**
 * Løperen står når posisjonene i `VINDU_S` sekunder til hver side sprer seg
 * mindre enn dette (meter, rot av snittet av kvadratene). Jevnt framover er
 * det om lag 1 m/s, saktere enn gange.
 */
const SPREDNING_M = 3
const VINDU_S = 5
/** To stopp så tett (sekunder og meter) er ett: GPS-en hoppet, eller løperen flyttet seg litt. */
const SAMME_STOPP_S = 15
const SAMME_STOPP_M = 15
/** Lengre pauser enn dette (sekunder) leses bare mot slutten. */
const MAKS_S = 6 * 3600

/** Så langt (meter) fra posten en løper kan stå og vente. Som `Lop.unna` på klokka. */
export function ventesone(radius: number): number {
  return Math.max(radius * 2, 50)
}

/** Sporet i meter fra `sted`, ett punkt i sekundet fra `t0` (ms). Hull i sporet er rette streker. */
interface Sekunder {
  t0: number
  x: number[]
  y: number[]
}

/** Den første plassen med tid etter `ms`. */
function etterTid(punkter: readonly Sporpunkt[], ms: number): number {
  let lo = 0
  let hi = punkter.length
  while (lo < hi) {
    const midt = (lo + hi) >> 1
    if (punkter[midt][2] <= ms) lo = midt + 1
    else hi = midt
  }
  return lo
}

function hvertSekund(punkter: readonly Sporpunkt[], sted: Sted, fra: number, til: number): Sekunder {
  const første = punkter[0][2]
  const siste = punkter[punkter.length - 1][2]
  const t0 = Math.max(fra, første)
  const slutt = Math.min(til, siste)
  const m = iMeter(sted.lat, sted.lon)
  const x: number[] = []
  const y: number[] = []
  let i = Math.max(1, etterTid(punkter, t0))
  for (let t = t0; t <= slutt; t += 1000) {
    while (i < punkter.length - 1 && punkter[i][2] < t) i++
    const a = punkter[i - 1]
    const b = punkter[Math.min(i, punkter.length - 1)]
    const s = b[2] > a[2] ? Math.min(1, Math.max(0, (t - a[2]) / (b[2] - a[2]))) : 0
    const [ax, ay] = m(a[0], a[1])
    const [bx, by] = m(b[0], b[1])
    x.push(ax + (bx - ax) * s)
    y.push(ay + (by - ay) * s)
  }
  return { t0, x, y }
}

/** Stoppene mellom `fra` og `til` (ms), i tidsrekkefølge. */
export function finnStopp(punkter: readonly Sporpunkt[], sted: Sted, fra: number, til: number): Stopp[] {
  if (punkter.length < 2) return []
  til = Math.min(til, punkter[punkter.length - 1][2])
  fra = Math.max(fra, punkter[0][2], til - MAKS_S * 1000)
  if (til <= fra) return []
  // Litt til hver side, så farten er kjent også i endene.
  const { t0, x, y } = hvertSekund(punkter, sted, fra - VINDU_S * 1000, til + VINDU_S * 1000)
  const n = x.length
  const sx = [0]
  const sy = [0]
  const s2 = [0]
  for (let i = 0; i < n; i++) {
    sx.push(sx[i] + x[i])
    sy.push(sy[i] + y[i])
    s2.push(s2[i] + x[i] * x[i] + y[i] * y[i])
  }
  const midt = (a: number, b: number): [number, number] => [
    (sx[b + 1] - sx[a]) / (b - a + 1),
    (sy[b + 1] - sy[a]) / (b - a + 1),
  ]
  const står = (i: number) => {
    // Der sporet begynner og slutter, er vinduet like langt, men forskjøvet.
    const a = Math.max(0, Math.min(i - VINDU_S, n - 1 - 2 * VINDU_S))
    const b = Math.min(n - 1, a + 2 * VINDU_S)
    const [mx, my] = midt(a, b)
    return (s2[b + 1] - s2[a]) / (b - a + 1) - mx * mx - my * my <= SPREDNING_M * SPREDNING_M
  }
  const biter: [number, number][] = []
  for (let i = 0; i < n; i++) {
    if (!står(i)) continue
    const sist = biter[biter.length - 1]
    if (sist && sist[1] === i - 1) sist[1] = i
    else biter.push([i, i])
  }
  const samlet: [number, number][] = []
  for (const [a, b] of biter) {
    const sist = samlet[samlet.length - 1]
    if (sist && a - sist[1] <= SAMME_STOPP_S && Math.hypot(x[a] - x[sist[1]], y[a] - y[sist[1]]) <= SAMME_STOPP_M) {
      sist[1] = b
    } else samlet.push([a, b])
  }
  return samlet.flatMap(([a, b]): Stopp[] => {
    // Vinduet gjør stoppet litt kortere enn det var: ut til løperen var på stedet.
    const [ix, iy] = midt(a, Math.min(b, a + 2 * VINDU_S))
    const [ux, uy] = midt(Math.max(a, b - 2 * VINDU_S), b)
    while (a > 0 && Math.hypot(x[a - 1] - ix, y[a - 1] - iy) <= FRAMME_M) a--
    while (b < n - 1 && Math.hypot(x[b + 1] - ux, y[b + 1] - uy) <= FRAMME_M) b++
    const f = Math.max(fra, t0 + a * 1000)
    const t = Math.min(til, t0 + b * 1000)
    return t < f ? [] : [{ fra: f, til: t, dInn: Math.hypot(ix, iy), dUt: Math.hypot(ux, uy) }]
  })
}

/**
 * Når løperen stoppet ved posten, mellom `fra` og `til` (ms): det første
 * stoppet innenfor radiusen, eller et lengre innenfor `slingring` utenfor den.
 * `null` når hen ikke stoppet.
 */
export function stansetVed(
  punkter: readonly Sporpunkt[],
  sted: Sted,
  radius: number,
  slingring: number,
  fra: number,
  til: number,
): number | null {
  const s = finnStopp(punkter, sted, fra, til).find((x) => {
    const varte = (x.til - x.fra) / 1000
    return x.dInn <= radius ? varte >= FRAMME_S : x.dInn <= radius + slingring && varte >= VENTER_S
  })
  return s ? s.fra : null
}

/**
 * Når løperen gikk fra posten på det siste besøket i ringen, som varer fra
 * `inn` til `ut` (ms), med stoppene fram til `til`. Løperen kan ha jogget rundt
 * i pausen: det er det siste stoppet som gjelder, og passerer hen posten etter
 * det, er det da draget begynner.
 */
export function gikkFra(
  punkter: readonly Sporpunkt[],
  sted: Sted,
  radius: number,
  besøk: { inn: number; ut: number },
  kom: number,
  til: number,
): number {
  const sone = ventesone(radius)
  const stopp = finnStopp(punkter, sted, kom, til).filter(
    (s) => s.dUt <= radius || (s.dUt <= sone && s.til - s.fra >= VENTER_S * 1000),
  )
  const passerte = sistNærmest(punkter, sted, Math.max(besøk.inn, kom), Math.min(besøk.ut, til))
  return Math.min(til, Math.max(kom, passerte, stopp.at(-1)?.til ?? 0))
}

/** Når sporet sist var nærmest stedet før `til`: bakover til det igjen er lenger unna. */
function sistNærmest(punkter: readonly Sporpunkt[], sted: Sted, fra: number, til: number): number {
  if (til <= fra) return til
  const { t0, x, y } = hvertSekund(punkter, sted, Math.max(fra, til - MAKS_S * 1000), til)
  let best = x.length - 1
  let minst = Infinity
  for (let i = x.length - 1; i >= 0; i--) {
    const d = Math.hypot(x[i], y[i])
    if (d > minst + FRAMME_M) break
    if (d < minst) {
      minst = d
      best = i
    }
  }
  return best < 0 ? til : t0 + best * 1000
}

/** Om sporet har punkter rundt tidspunktet, så når løperen gikk, er målt og ikke gjettet over et hull. */
export function målt(punkter: readonly Sporpunkt[], ms: number): boolean {
  const i = etterTid(punkter, ms)
  if (i === 0 || i >= punkter.length) return false
  const j = etterTid(punkter, ms + 10_000)
  if (j >= punkter.length) return false
  for (let k = i; k <= j; k++) if (punkter[k][2] - punkter[k - 1][2] > SAMME_STOPP_S * 1000) return false
  return true
}
