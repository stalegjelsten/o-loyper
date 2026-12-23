import { type MapCrs, mmToWorld, projDefinition, projeksjonTilWgs84, synthToWorld } from './geo'
import {
  type Arkivnorm,
  lesMålestokk,
  MAKS_OMRISSPUNKTER,
  normFraFil,
  omrissTvil,
  type Omriss,
} from './kartarkiv'
import type { Kartindeks } from './kartgjenkjenning'
import { nivåkurver } from './korridor'
import { loadOcadMap } from './ocadMap'
import { omapFormat } from './omapLes'
import { loadOmapMap } from './omapMap'

/**
 * Omrisset av et kart i kartarkivet, regnet av georefereringen i kartfila.
 * Se `lib/kartarkiv.ts`.
 *
 * Helst følger omrisset selve kartet, slik høydekurvene viser det
 * (`omrissFraKurver`): utstrekningen av fila tar med rammer, tittel og
 * tegnforklaring rundt kartet, og blir bare et rektangel. Uten høydekurver,
 * eller når de ikke gir et rimelig omriss, brukes utstrekningen.
 */

/**
 * Hjørnene av utstrekningen (`OcadMapResult.bounds`, syntetiske grader) i
 * WGS84, eller `null` når kartet ikke har et koordinatsystem appen kjenner.
 */
export function omrissFraUtstrekning(
  bounds: [number, number, number, number],
  crs: MapCrs,
): Omriss | null {
  const epsg = crs.code
  if (!epsg || !projDefinition(epsg)) return null
  const [v, s, ø, n] = bounds
  const hjørner: [number, number][] = [
    [v, s],
    [ø, s],
    [ø, n],
    [v, n],
  ]
  return hjørner.map(([lon, lat]) => {
    const [øst, nord] = synthToWorld(lon, lat, crs)
    const p = projeksjonTilWgs84(epsg, øst, nord)
    return [p.lon, p.lat]
  })
}

export type Omrissvar =
  | {
      omriss: Omriss
      /** Målestokken i fila, eller `null` når den ikke er rimelig. */
      målestokk: number | null
      /** Normen fila trolig følger (`normFraFil`), eller `null`. */
      norm: Arkivnorm | null
    }
  | {
      feil: string
      /**
       * Satt når kartet bare mangler georeferering: det kan da legges inn
       * likevel, og georefereres i kartarkivet (`lib/kartarkivGeoref.ts`).
       */
      ugeoreferert?: { målestokk: number | null; norm: Arkivnorm | null }
    }

/**
 * Leser kartfila og finner omrisset, eller sier hvorfor kartet ikke kan gis
 * til andre i arkivet: ikke georeferert, ukjent koordinatsystem, eller et
 * omriss som ikke kan stemme.
 */
export async function finnOmriss(buffer: ArrayBuffer): Promise<Omrissvar> {
  const kart =
    omapFormat(buffer) === 'xml'
      ? await loadOmapMap(buffer.slice(0))
      : await loadOcadMap(buffer.slice(0))
  if (!kart.crs.code) {
    const målestokk = lesMålestokk(kart.crs.scale)
    return {
      feil: 'Kartet er ikke georeferert.',
      ugeoreferert: { målestokk, norm: normFraFil(målestokk, kart.indeks?.isom2000 ?? false) },
    }
  }
  const rektangel = omrissFraUtstrekning(kart.bounds, kart.crs)
  if (!rektangel) {
    return {
      feil: `Appen kjenner ikke koordinatsystemet i kartet (EPSG:${kart.crs.code}). Bruk EUREF89 UTM (sone 32, 33 eller 35).`,
    }
  }
  const tvil = omrissTvil(rektangel)
  if (tvil) return { feil: tvil }
  const fraKurver = kart.indeks ? omrissFraKurver(kart.indeks, kart.crs) : null
  const målestokk = lesMålestokk(kart.crs.scale)
  return {
    omriss: fraKurver && !omrissTvil(fraKurver) ? fraKurver : rektangel,
    målestokk,
    norm: normFraFil(målestokk, kart.indeks?.isom2000 ?? false),
  }
}

/** Et punkt i kartmillimeter. */
export type Mm = { x: number; y: number }

/**
 * Kurver kortere enn dette (i kartmillimeter) er ikke med: strekene i
 * tegnforklaringen er korte, og de skal ikke dra omrisset ut av kartet. Små
 * kurver inne i kartet (en knaus) ligger uansett innenfor.
 */
export const KORTESTE_KURVE_MM = 12

/**
 * Et stykke av en kurve som er lengre enn dette (i kartmillimeter), er rett.
 * Ekte høydekurver svinger hele tiden og har nesten ingen så lange stykker.
 */
export const RETT_STYKKE_MM = 10

/**
 * Kurver der mer enn denne delen av lengden er rette stykker, er ikke med:
 * det er rammer, tittelfelt og logoer tegnet med kurvesymbolet, ikke terreng.
 */
export const MAKS_RETT_ANDEL = 0.5

/** Ruter langs den lengste sida av kurvene i rutenettet omrisset regnes i. */
const RUTER = 240

/**
 * Omrisset av kartet slik høydekurvene viser det, i WGS84, eller `null` når
 * kartet ikke har nok kurver eller et koordinatsystem appen kjenner. Se
 * `kurveomrissMm`.
 */
export function omrissFraKurver(indeks: Kartindeks, crs: MapCrs): Omriss | null {
  const epsg = crs.code
  if (!epsg || !projDefinition(epsg)) return null
  const ring = kurveomrissMm(indeks)
  if (!ring) return null
  return ring.map(({ x, y }) => {
    const [øst, nord] = mmToWorld(x, y, crs)
    const p = projeksjonTilWgs84(epsg, øst, nord)
    return [p.lon, p.lat]
  })
}

/**
 * Omrisset av kartet i kartmillimeter, funnet av høydekurvene, som én ring med
 * høyst `MAKS_OMRISSPUNKTER` punkter, eller `null` når kurvene ikke holder.
 *
 * Kurvene og resten av innholdet legges i et rutenett, og flaten de dekker,
 * lukkes (utvidet og så krympet like mye igjen, `radius`), så mellomrommene,
 * og flate partier som et jorde eller et vann, blir med. Hull inni fylles. Av
 * flatene som da står igjen, er det den med flest kurver som er kartet:
 * tegnforklaringen og annet som ligger for seg utenfor, faller bort. Resten av
 * innholdet er med så et parti uten kurver i kanten av kartet (en by, et
 * jorde) ikke faller utenfor omrisset; linjer og flater med lange rette
 * stykker (rammer, tittelfelt) er ikke med.
 */
export function kurveomrissMm(indeks: Kartindeks): Mm[] | null {
  const kurver = kurvelinjer(indeks).filter(
    (l) => lengde(l) >= KORTESTE_KURVE_MM && rettAndel(l) <= MAKS_RETT_ANDEL,
  )
  if (kurver.length < 5) return null

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const l of kurver) {
    for (const p of l) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
  }
  const spenn = Math.max(maxX - minX, maxY - minY)
  if (!(spenn > 20)) return null
  const h = spenn / RUTER
  // Kurvene ligger sjelden mer enn en centimeter fra hverandre; et stort kart
  // får litt mer, så et flatt parti ikke blir et hakk i kanten.
  const radius = Math.max(8, spenn * 0.04)

  // Resten av innholdet, så langt det ligger nær kurvene: det som ligger
  // lenger unna, er ikke kartet, og skal ikke gjøre rutenettet stort.
  const nær = spenn / 2
  const innhold = andreLinjer(indeks).filter(
    (l) =>
      rettAndel(l) <= MAKS_RETT_ANDEL &&
      l.every((p) => p.x > minX - nær && p.x < maxX + nær && p.y > minY - nær && p.y < maxY + nær),
  )
  for (const l of innhold) {
    for (const p of l) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
  }
  const kant = Math.ceil(radius / h) + 3
  const B = Math.ceil((maxX - minX) / h) + 1 + 2 * kant
  const H = Math.ceil((maxY - minY) / h) + 1 + 2 * kant
  const x0 = minX - kant * h
  const y0 = minY - kant * h

  // 1. Rutene kurvene går gjennom, og rutene alt innholdet går gjennom.
  const kurve = new Uint8Array(B * H)
  const merket = new Uint8Array(B * H)
  const merk = (rutenett: Uint8Array, l: Mm[]) => {
    const sett = (x: number, y: number) => {
      const i = Math.round((x - x0) / h)
      const j = Math.round((y - y0) / h)
      rutenett[j * B + i] = 1
      merket[j * B + i] = 1
    }
    sett(l[0]!.x, l[0]!.y)
    for (let k = 1; k < l.length; k++) {
      const a = l[k - 1]!
      const b = l[k]!
      const steg = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (h / 2)))
      for (let t = 0; t <= steg; t++) sett(a.x + ((b.x - a.x) * t) / steg, a.y + ((b.y - a.y) * t) / steg)
    }
  }
  for (const l of kurver) merk(kurve, l)
  for (const l of innhold) merk(merket, l)

  // 2. Utvidet med radiusen, og hullene fylt: alt utenfor nås fra kanten.
  const tilKurve = avstand(merket, B, H, h)
  const utenfor = new Uint8Array(B * H)
  const kø: number[] = []
  for (let i = 0; i < B; i++) kø.push(i, (H - 1) * B + i)
  for (let j = 0; j < H; j++) kø.push(j * B, j * B + B - 1)
  for (const c of kø) utenfor[c] = 1
  while (kø.length > 0) {
    const c = kø.pop()!
    const i = c % B
    const j = (c - i) / B
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ni = i + di
      const nj = j + dj
      if (ni < 0 || nj < 0 || ni >= B || nj >= H) continue
      const n = nj * B + ni
      if (utenfor[n] || tilKurve[n]! <= radius) continue
      utenfor[n] = 1
      kø.push(n)
    }
  }

  // 3. Krympet like mye igjen: innenfor er det som ligger lenger enn
  // radiusen fra alt utenfor.
  const tilUtenfor = avstand(utenfor, B, H, h)
  const inne = new Uint8Array(B * H)
  for (let c = 0; c < B * H; c++) inne[c] = tilUtenfor[c]! > radius ? 1 : 0

  // 4. Bare flaten med flest kurver, og bare når den har de fleste: ellers
  // henger kartet ikke sammen (et sprintkart med få kurver), og da kunne
  // tegnforklaringen ha blitt tatt for kartet.
  const flate = flatenMedFlestKurver(inne, kurve, B, H)
  if (!flate) return null
  // Resten av kartet (stier, bygninger, vann …) skal også ligge innenfor: et
  // kart med få kurver, eller med rammer tegnet med kurvesymbolet, kan ellers
  // få et omriss som bare dekker en del av det.
  let resten = 0
  let restenInne = 0
  for (const p of andrePunkter(indeks)) {
    resten++
    const i = Math.round((p.x - x0) / h)
    const j = Math.round((p.y - y0) / h)
    if (i >= 0 && j >= 0 && i < B && j < H && flate[j * B + i]) restenInne++
  }
  if (resten > 0 && restenInne < resten * MINSTE_INNHOLDSANDEL) return null

  // 5. Kanten der avstanden til utenfor er lik radiusen, så den går mykt.
  const felt = new Float32Array(B * H)
  for (let c = 0; c < B * H; c++) felt[c] = flate[c] ? radius - tilUtenfor[c]! : h
  let toleranse = h / 2
  for (let forsøk = 0; forsøk < 12; forsøk++) {
    const ringer = nivåkurver(felt, B, H, x0, y0, h, toleranse)
    const ring = ringer.reduce<Mm[] | null>(
      (best, r) => (!best || Math.abs(areal(r)) > Math.abs(areal(best)) ? r : best),
      null,
    )
    if (!ring || ring.length < 3) return null
    if (ring.length <= MAKS_OMRISSPUNKTER) return ring
    toleranse *= 1.6
  }
  return null
}

/**
 * Hvor stor del av punktene i resten av kartet omrisset må ha innenfor.
 * Tegnforklaringen og det som står i margen, er en liten del.
 */
export const MINSTE_INNHOLDSANDEL = 0.85

/** Punktene i objektene i indeksen som ikke er høydekurver. */
function* andrePunkter(indeks: Kartindeks): Generator<Mm> {
  for (const l of andreLinjer(indeks)) yield* l
}

const erKurve = (indeks: Kartindeks, n: number) => {
  const rolle = indeks.symboler[indeks.symIdx[n]!]?.rolle
  return rolle === 'kurve' || rolle === 'senkningkurve'
}

function punkterI(indeks: Kartindeks, n: number): Mm[] {
  const start = indeks.start[n]!
  const linje: Mm[] = []
  for (let k = 0; k < indeks.antall[n]!; k++) {
    linje.push({ x: indeks.koord[start + 2 * k]!, y: indeks.koord[start + 2 * k + 1]! })
  }
  return linje
}

/** Linjene til objektene i indeksen med et høydekurvesymbol. */
function kurvelinjer(indeks: Kartindeks): Mm[][] {
  const ut: Mm[][] = []
  for (let n = 0; n < indeks.start.length; n++) {
    if (!erKurve(indeks, n)) continue
    const linje = punkterI(indeks, n)
    if (linje.length >= 2) ut.push(linje)
  }
  return ut
}

/** Punktene til hvert av de andre objektene i indeksen (ikke høydekurver). */
function andreLinjer(indeks: Kartindeks): Mm[][] {
  const ut: Mm[][] = []
  for (let n = 0; n < indeks.start.length; n++) {
    if (erKurve(indeks, n)) continue
    const linje = punkterI(indeks, n)
    if (linje.length >= 1) ut.push(linje)
  }
  return ut
}

function lengde(l: Mm[]): number {
  let sum = 0
  for (let k = 1; k < l.length; k++) sum += Math.hypot(l[k]!.x - l[k - 1]!.x, l[k]!.y - l[k - 1]!.y)
  return sum
}

/** Hvor stor del av lengden til linja som er rette stykker (`RETT_STYKKE_MM`). */
function rettAndel(l: Mm[]): number {
  let sum = 0
  let rett = 0
  for (let k = 1; k < l.length; k++) {
    const d = Math.hypot(l[k]!.x - l[k - 1]!.x, l[k]!.y - l[k - 1]!.y)
    sum += d
    if (d > RETT_STYKKE_MM) rett += d
  }
  return sum > 0 ? rett / sum : 0
}

function areal(r: Mm[]): number {
  let sum = 0
  for (let k = 0; k < r.length; k++) {
    const a = r[k]!
    const b = r[(k + 1) % r.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

/**
 * Omtrentlig avstand (3-4-avfasing, i millimeter) fra hver rute til den
 * nærmeste ruta som er merket i `merket`.
 */
function avstand(merket: Uint8Array, B: number, H: number, h: number): Float32Array {
  const d = new Float32Array(B * H)
  for (let c = 0; c < B * H; c++) d[c] = merket[c] ? 0 : Infinity
  const rett = h
  const skrå = h * 1.4
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < B; i++) {
      const c = j * B + i
      let v = d[c]!
      if (i > 0) v = Math.min(v, d[c - 1]! + rett)
      if (j > 0) {
        v = Math.min(v, d[c - B]! + rett)
        if (i > 0) v = Math.min(v, d[c - B - 1]! + skrå)
        if (i < B - 1) v = Math.min(v, d[c - B + 1]! + skrå)
      }
      d[c] = v
    }
  }
  for (let j = H - 1; j >= 0; j--) {
    for (let i = B - 1; i >= 0; i--) {
      const c = j * B + i
      let v = d[c]!
      if (i < B - 1) v = Math.min(v, d[c + 1]! + rett)
      if (j < H - 1) {
        v = Math.min(v, d[c + B]! + rett)
        if (i < B - 1) v = Math.min(v, d[c + B + 1]! + skrå)
        if (i > 0) v = Math.min(v, d[c + B - 1]! + skrå)
      }
      d[c] = v
    }
  }
  return d
}

/** Hvor stor del av kurverutene flaten som blir omrisset, må ha. */
export const MINSTE_KURVEANDEL = 0.75

/**
 * Rutene i den sammenhengende flaten av `inne` som har flest kurveruter, eller
 * `null` når ingen flate har `MINSTE_KURVEANDEL` av dem.
 */
function flatenMedFlestKurver(
  inne: Uint8Array,
  kurve: Uint8Array,
  B: number,
  H: number,
): Uint8Array | null {
  const merke = new Int32Array(B * H)
  let beste = 0
  let besteStørrelse = 0
  let alleKurver = 0
  for (let c = 0; c < B * H; c++) alleKurver += kurve[c]!
  let neste = 1
  for (let start = 0; start < B * H; start++) {
    if (!inne[start] || merke[start]) continue
    const id = neste++
    let størrelse = 0
    const kø = [start]
    merke[start] = id
    while (kø.length > 0) {
      const c = kø.pop()!
      størrelse += kurve[c]!
      const i = c % B
      if (i > 0 && inne[c - 1] && !merke[c - 1]) (merke[c - 1] = id), kø.push(c - 1)
      if (i < B - 1 && inne[c + 1] && !merke[c + 1]) (merke[c + 1] = id), kø.push(c + 1)
      if (c >= B && inne[c - B] && !merke[c - B]) (merke[c - B] = id), kø.push(c - B)
      if (c + B < B * H && inne[c + B] && !merke[c + B]) (merke[c + B] = id), kø.push(c + B)
    }
    if (størrelse > besteStørrelse) {
      besteStørrelse = størrelse
      beste = id
    }
  }
  if (!beste || besteStørrelse < alleKurver * MINSTE_KURVEANDEL) return null
  const ut = new Uint8Array(B * H)
  for (let c = 0; c < B * H; c++) ut[c] = merke[c] === beste ? 1 : 0
  return ut
}
