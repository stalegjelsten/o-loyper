import { mmToWorld, synthToWorld, type MapCrs } from './geo'
import type { Point } from './annotations'

/**
 * Avstander i kartet: målestokken og måleverktøyet
 * -----------------------------------------------
 * MapLibre tegner kartet i syntetiske lengde- og breddegrader (se lib/geo.ts),
 * og dens egne avstander — `ScaleControl`, `LngLat.distanceTo` — regner dem som
 * ekte grader på en kule. Det treffer bare omtrent: det syntetiske rommet bruker
 * faste meter per grad, mens kula har en annen radius, og forskjellen er en
 * halv prosent på tvers av breddegradene. Avstandene her regnes derfor om til
 * kartets egne meter først («world», via `synthToWorld` og `mmToWorld`), og
 * måles rett i planet der.
 *
 * Kartets meter er terrengmeter så sant målestokken i kartfila stemmer:
 * millimeterne på papiret ganges med målestokken. Det gjelder et OCAD-kart uten
 * georeferanse like godt som et med, og et bildekart får sin målestokk når det
 * georefereres. For et georeferert kart er meterne projeksjonens (UTM), som
 * avviker fra bakken med under en promille — langt under det en finger treffer.
 *
 * Mangler målestokken, finnes det ingen meter å regne i. Da gir funksjonene
 * `NaN`, og målestokken og måleverktøyet sier fra framfor å vise et tall.
 */

/** Om kartet har en målestokk det går an å regne meter av. */
export function harMålestokk(crs: MapCrs): boolean {
  return Number.isFinite(crs.scale) && crs.scale > 0
}

/** Avstanden i meter mellom to steder oppgitt i kartets millimeter. */
export function avstandMm(a: Point, b: Point, crs: MapCrs): number {
  if (!harMålestokk(crs)) return NaN
  const [ax, ay] = mmToWorld(a.x, a.y, crs)
  const [bx, by] = mmToWorld(b.x, b.y, crs)
  return Math.hypot(bx - ax, by - ay)
}

/** Avstanden i meter mellom to steder oppgitt i MapLibres syntetiske lengde/bredde. */
export function avstandSynth(
  a: [number, number],
  b: [number, number],
  crs: MapCrs,
): number {
  if (!harMålestokk(crs)) return NaN
  const [ax, ay] = synthToWorld(a[0], a[1], crs)
  const [bx, by] = synthToWorld(b[0], b[1], crs)
  return Math.hypot(bx - ax, by - ay)
}

/** Lengden på hver etappe mellom punktene, og summen av dem. */
export function måling(
  punkter: readonly Point[],
  crs: MapCrs,
): { etapper: number[]; sum: number } {
  const etapper: number[] = []
  for (let i = 1; i < punkter.length; i++) {
    etapper.push(avstandMm(punkter[i - 1], punkter[i], crs))
  }
  return { etapper, sum: etapper.reduce((s, m) => s + m, 0) }
}

/**
 * Meter som tekst: «48 m», «1 250 m». Alltid i meter, som orienteringsfolk
 * oppgir strekklengder i, med hele meter — en finger på en skjerm treffer ikke
 * bedre enn det uansett.
 */
export function formaterMeter(m: number): string {
  if (!Number.isFinite(m)) return '–\u00a0m'
  const hele = String(Math.round(m))
  // Tusenskille med hardt mellomrom, slik at «1 250 m» ikke brytes over to linjer.
  return `${hele.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} m`
}

/**
 * Den lengste runde avstanden — 1, 2 eller 5 ganget med en tierpotens — som får
 * plass på `maksPiksler` når én piksel er `meterPerPiksel` meter. Gir `null`
 * når det ikke finnes noen meter å vise.
 */
export function målestokkLinje(
  meterPerPiksel: number,
  maksPiksler: number,
): { meter: number; piksler: number } | null {
  if (!(meterPerPiksel > 0) || !Number.isFinite(meterPerPiksel) || !(maksPiksler > 0)) {
    return null
  }
  const maksMeter = meterPerPiksel * maksPiksler
  const potens = 10 ** Math.floor(Math.log10(maksMeter))
  const første = maksMeter / potens
  const rund = første >= 5 ? 5 : første >= 2 ? 2 : 1
  const meter = rund * potens
  return { meter, piksler: meter / meterPerPiksel }
}

/** Lengden i målestokken som tekst: «500 m», «2 km», «0,5 m». */
export function linjeTekst(meter: number): string {
  if (meter >= 1000) return `${String(meter / 1000).replace('.', ',')} km`
  return `${String(meter).replace('.', ',')} m`
}

/**
 * Arealet i kvadratmeter av en mangekant oppgitt i kartets millimeter.
 * Bruker skoreimformelen (Gauss) i kartets egne meter. Gir 0 for færre enn
 * tre punkter, og `NaN` når kartet mangler målestokk.
 */
export function arealMm(punkter: readonly Point[], crs: MapCrs): number {
  if (!harMålestokk(crs)) return NaN
  if (punkter.length < 3) return 0
  const verden = punkter.map((p) => mmToWorld(p.x, p.y, crs))
  let sum = 0
  for (let i = 0; i < verden.length; i++) {
    const [ax, ay] = verden[i]!
    const [bx, by] = verden[(i + 1) % verden.length]!
    sum += ax * by - bx * ay
  }
  return Math.abs(sum) / 2
}

/** Omkretsen i meter av en lukket mangekant oppgitt i kartets millimeter. */
export function omkretsMm(punkter: readonly Point[], crs: MapCrs): number {
  if (!harMålestokk(crs)) return NaN
  if (punkter.length < 2) return 0
  let sum = 0
  for (let i = 0; i < punkter.length; i++) {
    const a = punkter[i]!
    const b = punkter[(i + 1) % punkter.length]!
    if (punkter.length === 2 && i === 1) break
    sum += avstandMm(a, b, crs)
  }
  return sum
}

/** Tyngdepunktet til en mangekant i kartets millimeter, for plassering av etikett. */
export function arealMidtpunkt(punkter: readonly Point[]): Point | null {
  if (punkter.length === 0) return null
  if (punkter.length < 3) {
    const x = punkter.reduce((s, p) => s + p.x, 0) / punkter.length
    const y = punkter.reduce((s, p) => s + p.y, 0) / punkter.length
    return { x, y }
  }
  let a2 = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < punkter.length; i++) {
    const a = punkter[i]!
    const b = punkter[(i + 1) % punkter.length]!
    const kryss = a.x * b.y - b.x * a.y
    a2 += kryss
    cx += (a.x + b.x) * kryss
    cy += (a.y + b.y) * kryss
  }
  if (Math.abs(a2) < 1e-9) {
    const x = punkter.reduce((s, p) => s + p.x, 0) / punkter.length
    const y = punkter.reduce((s, p) => s + p.y, 0) / punkter.length
    return { x, y }
  }
  return { x: cx / (3 * a2), y: cy / (3 * a2) }
}

/**
 * Areal som tekst: «450 m²», «3 250 m²», «2,45 ha», «1,35 km²».
 * Bruker hardt mellomrom slik at tallet og enheten ikke brytes over to linjer.
 */
export function formaterAreal(m2: number): string {
  if (!Number.isFinite(m2)) return '–\u00a0m²'
  if (m2 >= 1_000_000) {
    return `${(m2 / 1_000_000).toFixed(2).replace('.', ',')}\u00a0km²`
  }
  if (m2 >= 10_000) {
    return `${(m2 / 10_000).toFixed(2).replace('.', ',')}\u00a0ha`
  }
  const hele = String(Math.round(m2))
  return `${hele.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0m²`
}
