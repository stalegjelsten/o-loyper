/**
 * Terrenget under kartet, til avspillingen i 3D: Kartverkets høydemodell hentet
 * for det kartet dekker, og gitt til MapLibre som høydefliser.
 *
 * Kartet tegnes i det syntetiske rommet (lib/geo.ts), der én meter er én ekte
 * meter, så høydene er ekte de også. De regnes fra det laveste stedet i kartet.
 * Utenfor modellen går kanten over i en slette: MapLibre spør om fliser rundt
 * kartet, og uten ville det stått på en klippe.
 *
 * Regnestykkene er rene; bare `hentTerreng` går ut på nettet. Kameraet følger
 * kartarkivet utenfor appen (`terrain3d.js` der).
 */
import { mmToWgs84, synthToMm, wgs84TilProjeksjon, type MapCrs } from './geo'
import { hentDtm, lesDtm, relieffEpsg, utmRundt, type Høyderuter } from './trykk/relieff'
import type { Boks, Georef, Punkt } from './types'
import { tilProjeksjon, type Affin } from './worldfil'

/** Flest ruter langs den lengste siden av kartet. Formene er det samme med flere, og en telefon skal rekke å hente dem. */
const MEST_RUTER = 640
/** Finere ruter enn dette (meter) gir bare grøfter og steiner, som er tegnet i kartet. */
const MINSTE_RUTE_M = 2
/** Luft rundt kartet, i meter. */
const LUFT_M = 60
/** Så langt utenfor modellen er høydene i kanten borte, og terrenget en slette. */
const SLETTE_M = 500

export interface Terreng {
  bredde: number
  høyde: number
  /** Meter over det laveste stedet, rad for rad fra nord. Ingen hull. */
  z: Float32Array
  utm: Boks
  affin: Affin
  /** Meter per rute. */
  celle: number
  /** Høyden på sletta rundt: snittet langs kanten av modellen. */
  slette: number
}

/** UTM-sonen og veien fra kartets millimeter dit, eller `null` der Kartverket ikke har høyder. */
export function terrengprojeksjon(georef: Georef | null, midt: Punkt): { epsg: number; affin: Affin } | null {
  if (!georef) return null
  const egen = tilProjeksjon(georef)
  const { lat, lon } = mmToWgs84(georef, midt.x, midt.y)
  // Fastlandet og kysten. Svalbard og resten av verden har ikke denne modellen.
  if (!(lat > 57.5 && lat < 71.5 && lon > 4 && lon < 31.5)) return null
  const sone = relieffEpsg(egen?.epsg)
  if (egen && sone) return { epsg: sone, affin: egen.affin }
  // Kalibrert uten sone, eller i en annen: tre punkter bestemmer veien dit.
  const epsg = lon < 12 ? 25832 : lon < 21 ? 25833 : 25835
  const steg = 100
  const i = (dx: number, dy: number) => {
    const p = mmToWgs84(georef, midt.x + dx, midt.y + dy)
    return wgs84TilProjeksjon(epsg, p.lat, p.lon)
  }
  const o = i(0, 0)
  const x = i(steg, 0)
  const y = i(0, steg)
  const [a, b] = [(x[0] - o[0]) / steg, (x[1] - o[1]) / steg]
  const [c, d] = [(y[0] - o[0]) / steg, (y[1] - o[1]) / steg]
  return { epsg, affin: [a, b, c, d, o[0] - a * midt.x - c * midt.y, o[1] - b * midt.x - d * midt.y] }
}

/** Kartets utstrekning i millimeter, av grensene i det syntetiske rommet. */
export function kartboks(bounds: readonly [number, number, number, number], crs: MapCrs): Boks {
  const [v, s, ø, n] = bounds
  const hjørner = [synthToMm(v, s, crs), synthToMm(ø, s, crs), synthToMm(v, n, crs), synthToMm(ø, n, crs)]
  return {
    minX: Math.min(...hjørner.map((p) => p[0])),
    minY: Math.min(...hjørner.map((p) => p[1])),
    maxX: Math.max(...hjørner.map((p) => p[0])),
    maxY: Math.max(...hjørner.map((p) => p[1])),
  }
}

/**
 * Om kartet kan vises i 3D: det må være georeferert, og ligge der Kartverket
 * har høydemodellen.
 */
export function kanTerreng(
  kart: { bounds: readonly [number, number, number, number]; crs: MapCrs },
  georef: Georef | null,
): boolean {
  if (!georef) return false
  try {
    const boks = kartboks(kart.bounds, kart.crs)
    return terrengprojeksjon(georef, { x: (boks.minX + boks.maxX) / 2, y: (boks.minY + boks.maxY) / 2 }) !== null
  } catch {
    return false
  }
}

/** Henter terrenget under kartet. Det eneste Kartverket får vite, er rektangelet. */
export async function hentTerreng(
  boks: Boks,
  projeksjon: { epsg: number; affin: Affin },
  hent: typeof fetch = fetch,
): Promise<Terreng> {
  const utm = utmRundt(boks, projeksjon.affin, LUFT_M)
  const lengst = Math.max(utm.maxX - utm.minX, utm.maxY - utm.minY)
  const celle = Math.max(MINSTE_RUTE_M, Math.ceil((lengst / MEST_RUTER) * 2) / 2)
  const svar = await hentDtm(projeksjon.epsg, utm, celle, hent)
  return lagTerreng(lesDtm(svar.tiff), utm, projeksjon.affin, celle)
}

/** Terrenget av rutene fra modellen: uten hull, jevnet litt, og regnet fra det laveste stedet. */
export function lagTerreng(ruter: Høyderuter, utm: Boks, affin: Affin, celle: number): Terreng {
  const { bredde, høyde } = ruter
  const z = jevnet(utenHull(ruter), bredde, høyde)
  let lavest = Infinity
  for (const v of z) if (v < lavest) lavest = v
  for (let i = 0; i < z.length; i++) z[i] -= lavest
  let kant = 0
  for (let x = 0; x < bredde; x++) kant += z[x] + z[(høyde - 1) * bredde + x]
  for (let y = 0; y < høyde; y++) kant += z[y * bredde] + z[y * bredde + bredde - 1]
  return { bredde, høyde, z, utm, affin, celle, slette: kant / (2 * (bredde + høyde)) }
}

/** Hull (sjøen, og utenfor landet) får høyden til den nærmeste ruta i raden, ellers i raden ved siden av. */
function utenHull({ bredde: b, høyde: h, z }: Høyderuter): Float32Array {
  const ut = Float32Array.from(z)
  const tom: boolean[] = []
  for (let y = 0; y < h; y++) {
    let sist = -1
    for (let x = 0; x <= b; x++) {
      const v = x < b ? ut[y * b + x] : 0
      if (x < b && v !== v) continue
      // Hullet mellom `sist` og x: halvparten fra hver side.
      for (let k = sist + 1; k < x; k++) {
        const venstre = sist >= 0 && (x === b || k - sist <= x - k)
        if (sist < 0 && x === b) break
        ut[y * b + k] = venstre ? ut[y * b + sist] : ut[y * b + x]
      }
      sist = x
    }
    const v = ut[y * b]
    tom.push(v !== v)
  }
  for (let y = 0; y < h; y++) {
    if (!tom[y]) continue
    let n = 1
    while (n < h && (tom[y - n] ?? true) && (tom[y + n] ?? true)) n++
    const fra = tom[y - n] === false ? y - n : tom[y + n] === false ? y + n : -1
    for (let x = 0; x < b; x++) ut[y * b + x] = fra >= 0 ? ut[fra * b + x] : 0
  }
  return ut
}

/** Et lett snitt med naboene, så kantene på rutene ikke synes. */
function jevnet(z: Float32Array, b: number, h: number): Float32Array {
  const ut = new Float32Array(z.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      let sum = 0
      let vekt = 0
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(b - 1, x + 1); u++) {
          const k = (u === x ? 2 : 1) * (v === y ? 2 : 1)
          sum += z[v * b + u] * k
          vekt += k
        }
      }
      ut[y * b + x] = sum / vekt
    }
  }
  return ut
}

/** Høyden på et sted i UTM, bilineært. Utenfor modellen går kanten over i sletta. */
function høydeIUtm(t: Terreng, e: number, n: number): number {
  const v = høydeIModellen(t, e, n)
  const { utm } = t
  const ute = Math.hypot(Math.max(0, utm.minX - e, e - utm.maxX), Math.max(0, utm.minY - n, n - utm.maxY)) / SLETTE_M
  if (ute === 0) return v
  const f = Math.min(1, ute)
  return v + (t.slette - v) * f * f * (3 - 2 * f)
}

/** Høyden bilineært, med kanten lånt utover. */
function høydeIModellen(t: Terreng, e: number, n: number): number {
  const { bredde: b, høyde: h, z, utm } = t
  const fx = Math.min(b - 1, Math.max(0, ((e - utm.minX) / (utm.maxX - utm.minX)) * b - 0.5))
  const fy = Math.min(h - 1, Math.max(0, ((utm.maxY - n) / (utm.maxY - utm.minY)) * h - 0.5))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(b - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  return (
    (z[y0 * b + x0] * (1 - tx) + z[y0 * b + x1] * tx) * (1 - ty) +
    (z[y1 * b + x0] * (1 - tx) + z[y1 * b + x1] * tx) * ty
  )
}

/** Høyden på et sted i kartet (millimeter), i meter over det laveste. */
export function terrenghøyde(t: Terreng, x: number, y: number): number {
  const [a, b, c, d, e, f] = t.affin
  return høydeIUtm(t, a * x + c * y + e, b * x + d * y + f)
}

/** Meter per piksel i en flis på 256 piksler i zoom 0, der det syntetiske rommet ligger. */
const M_PER_PIKSEL_Z0 = 82_600

/** Det dypeste zoomnivået det er noe å hente på: der en piksel i flisa er en rute i modellen. */
export function flisdybde(t: Pick<Terreng, 'celle'>): number {
  return Math.min(16, Math.max(9, Math.ceil(Math.log2(M_PER_PIKSEL_Z0 / t.celle))))
}

/** Løfter null opp, så høydene alltid er positive i flisene («terrarium»). */
const NULL = 32_768

/** Ei høydeflis (z/x/y i webmercator) som RGBA, kodet som «terrarium». */
export function terrengflis(
  t: Terreng,
  crs: MapCrs,
  flis: { z: number; x: number; y: number },
  piksler = 256,
): Uint8ClampedArray<ArrayBuffer> {
  const n = 2 ** flis.z
  const lon = (x: number) => (x / n) * 360 - 180
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
  const [a, b, c, d, e, f] = t.affin
  const ut = new Uint8ClampedArray(piksler * piksler * 4)
  let o = 0
  for (let j = 0; j < piksler; j++) {
    // Langs en rad er veien fra flisa til UTM rett, så endene holder.
    const bredde = lat(flis.y + (j + 0.5) / piksler)
    const [x0, y0] = synthToMm(lon(flis.x), bredde, crs)
    const [x1, y1] = synthToMm(lon(flis.x + 1), bredde, crs)
    const e0 = a * x0 + c * y0 + e
    const n0 = b * x0 + d * y0 + f
    const de = a * x1 + c * y1 + e - e0
    const dn = b * x1 + d * y1 + f - n0
    for (let i = 0; i < piksler; i++) {
      const k = (i + 0.5) / piksler
      const v = høydeIUtm(t, e0 + de * k, n0 + dn * k) + NULL
      const hel = Math.floor(v)
      ut[o++] = hel >> 8
      ut[o++] = hel & 255
      ut[o++] = Math.floor((v - hel) * 256)
      ut[o++] = 255
    }
  }
  return ut
}

/** Hvor bratt (radianer) kameraet ser ned i 3D, og hvor bratt på det meste, der terrenget faller bort. */
export const SKRÅ = (40 * Math.PI) / 180
export const SKRÅ_MEST = (64 * Math.PI) / 180

/**
 * Hvor bratt kameraet må se ned for at stedene i `steder` skal synes, løperen
 * først: bakken skal ikke ses fra siden, og ingenting skal stå i veien. `bak` er
 * retningen i kartet mot kameraet, `avstand` hvor langt unna det er, og `mPerMm`
 * meter per millimeter. Høydene er meter, som de tegnes.
 */
export function friSikt(
  høydeVed: (x: number, y: number) => number,
  steder: readonly Punkt[],
  bak: readonly [number, number],
  avstand: number,
  mPerMm: number,
): number {
  const løper = steder[0]
  const bunn = høydeVed(løper.x, løper.y)
  const krav = steder.map((p) => {
    const z = høydeVed(p.x, p.y)
    let minst = 0
    // Hellingen over en god avstand, så humper og slake bakker ikke flytter
    // kameraet; lenger unna holder det at det er fritt.
    for (const [m, luft] of [
      [60, 0.24],
      [100, 0.2],
      [160, 0.1],
      [250, 0.07],
    ]) {
      if (m > avstand) break
      const mm = m / mPerMm
      minst = Math.max(minst, Math.atan2(høydeVed(p.x + bak[0] * mm, p.y + bak[1] * mm) - z, m) + luft)
    }
    return { fram: ((løper.x - p.x) * bak[0] + (løper.y - p.y) * bak[1]) * mPerMm, z: z - bunn, minst }
  })
  for (let a = SKRÅ; a < SKRÅ_MEST; a += 0.02) {
    const ut = Math.cos(a) * avstand
    const opp = Math.sin(a) * avstand
    if (krav.every((k) => Math.atan2(opp - k.z, Math.max(1, ut + k.fram)) >= k.minst)) return a
  }
  return SKRÅ_MEST
}
