/**
 * Sporet slik det tegnes i avspillingen: samme vei og samme tider, uten
 * rykkene. Et GPS-spor hopper i fart fra sekund til sekund, og skjelver der
 * løperen står stille, så en løper som går rett fra punkt til punkt, rykker.
 *
 * Bare tegningen i kartet bruker det (`useSporlag`). Tidene, strekktabellen,
 * vegvalgene og kameraet regnes av sporet slik det ble tatt opp.
 *
 * Fra kartarkivet utenfor appen (`evenTrack` i `playback.js` der).
 */
import { mmPerMeter } from './avspilling'
import type { Tidspunkt } from './lopsspor'

/** Så langt (s) er det mellom punktene i det jevnede sporet: like tett som klokkene tar dem opp. */
const STEG_S = 1

/** Er det lenger mellom to punkter enn dette, er det et hull: sporet jevnes ut på hver side for seg. */
const HULL_MS = 60_000

/** Så mye (meter) av linja støyen kan jevnes ut over, så svingene beholder formen. */
const LINJE_M = 3

/** Linja jevnes høyst ut over så mange sekunder, der løperen nesten står stille. */
const STILLE_S = 4

/**
 * Så mange sekunder jevnes farten ut over (bredden på snittet). Det tar det
 * meste av rykkene fra 1× til 120×: et bredere snitt ved høy fart gir nesten
 * ikke jevnere gang, men flytter løperen lenger unna der hen var.
 */
const FART_S = 2.5

/**
 * Gaussisk snitt av `v`, med bredden `sigma(i)` i punkter. Forbi endene
 * speiles kurven om endepunktet, så endene blir stående nøyaktig der de er.
 */
function snitt(v: Float64Array, sigma: (i: number) => number): Float64Array {
  const n = v.length
  const ut = new Float64Array(n)
  const ved = (i: number) => {
    if (i < 0) return 2 * v[0] - v[Math.min(n - 1, -i)]
    if (i >= n) return 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)]
    return v[i]
  }
  for (let i = 0; i < n; i++) {
    const s = sigma(i)
    if (!(s > 0.1)) {
      ut[i] = v[i]
      continue
    }
    const r = Math.ceil(3 * s)
    let sum = v[i]
    let vekt = 1
    for (let k = 1; k <= r; k++) {
      const g = Math.exp((-k * k) / (2 * s * s))
      sum += g * (ved(i - k) + ved(i + k))
      vekt += 2 * g
    }
    ut[i] = sum / vekt
  }
  return ut
}

/** Ett stykke av sporet uten hull, jevnet ut. Endene og tidene i dem står. */
function jevntStykke(p: readonly Tidspunkt[], mmPerM: number): readonly Tidspunkt[] {
  const t0 = p[0].t
  const varighet = (p[p.length - 1].t - t0) / 1000
  const n = Math.ceil(varighet / STEG_S) + 1
  if (p.length < 2 || n < 4) return p
  const steg = varighet / (n - 1)

  // Punktene med lik avstand i tid. Farten følger tiden, ikke stedet: den er
  // regnet av sporet slik det ble tatt opp (`medFart`).
  let x: Float64Array = new Float64Array(n)
  let y: Float64Array = new Float64Array(n)
  const t = new Float64Array(n)
  const medFart = p.every((q) => q.v !== undefined)
  const v = new Float64Array(n)
  for (let i = 0, j = 0; i < n; i++) {
    t[i] = i === n - 1 ? p[p.length - 1].t : t0 + i * steg * 1000
    while (j < p.length - 2 && p[j + 1].t <= t[i]) j++
    const a = p[j]
    const b = p[j + 1]
    const f = b.t > a.t ? Math.min(1, (t[i] - a.t) / (b.t - a.t)) : 1
    x[i] = a.x + (b.x - a.x) * f
    y[i] = a.y + (b.y - a.y) * f
    if (medFart) v[i] = a.v! + (b.v! - a.v!) * f
  }

  // Først linja, litt: mest der løperen er treg. Farten her er i luftlinje
  // over noen sekunder, på den siden der den er størst, siden en løper som
  // snur i en post, ikke står stille.
  const rekke = Math.max(1, Math.round(4 / steg))
  const langt = (i: number, j: number) =>
    j < 0 || j >= n ? 0 : Math.hypot(x[i] - x[j], y[i] - y[j]) / (rekke * steg * mmPerM)
  const fart = snitt(
    Float64Array.from({ length: n }, (_, i) => Math.max(langt(i, i - rekke), langt(i, i + rekke))),
    () => 2 / steg,
  )
  const bredt = (i: number) => Math.min(STILLE_S, LINJE_M / Math.max(0.1, fart[i])) / steg
  x = snitt(x, bredt)
  y = snitt(y, bredt)

  // Så hvor langt løperen er kommet langs linja, så hen øker og slakker
  // farten mykt og aldri forlater den.
  const løpt = new Float64Array(n)
  for (let i = 1; i < n; i++) løpt[i] = løpt[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
  const jevnt = snitt(løpt, () => FART_S / steg)
  const ut: Tidspunkt[] = []
  for (let i = 0, j = 0; i < n; i++) {
    while (j < n - 2 && løpt[j + 1] < jevnt[i]) j++
    const d = løpt[j + 1] - løpt[j]
    const f = d > 0 ? Math.min(1, Math.max(0, (jevnt[i] - løpt[j]) / d)) : 0
    ut.push({
      x: x[j] + (x[j + 1] - x[j]) * f,
      y: y[j] + (y[j + 1] - y[j]) * f,
      t: t[i],
      ...(medFart ? { v: v[i] } : {}),
    })
  }
  return ut
}

/**
 * Sporet jevnet ut. Første og siste punkt, og punktene på hver side av et
 * hull, står der de er, med de samme tidene. Uten meter (`Tidspunkt.m`) kjennes ikke målestokken, og sporet er
 * som det var.
 */
export function jevntSpor(punkter: readonly Tidspunkt[]): readonly Tidspunkt[] {
  const mmPerM = mmPerMeter([{ punkter }])
  if (mmPerM === null) return punkter
  const ut: Tidspunkt[] = []
  for (let fra = 0, til = 0; fra < punkter.length; fra = til) {
    til = fra + 1
    while (til < punkter.length && punkter[til].t - punkter[til - 1].t <= HULL_MS) til++
    for (const p of jevntStykke(punkter.slice(fra, til), mmPerM)) ut.push(p)
  }
  return ut
}
