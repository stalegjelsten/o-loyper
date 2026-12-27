/**
 * Plasseringen inne i selve bildefila, ved siden av world-fila (worldfil.ts).
 *
 * World-fila og .prj er det kartprogrammene leser, men de blir fort borte når
 * bildet sendes videre alene. Derfor får bildet også hjørnene sine med seg,
 * slik de programmene orienteringsfolk bruker, skriver dem:
 *
 * - **PNG:** som bildene Livelox selv laster ned: JSON med
 *   `livelox.cornerCoordinates` i EXIF-feltet UserComment (`eXIf`), åtte tall
 *   i rekkefølgen SV, SØ, NØ, NV, hvert hjørne som bredde og lengde.
 * - **JPEG:** som QuickRoute: `ImageCornerPositions` i et APP0-segment, SV,
 *   NV, NØ, SØ, hvert hjørne som lengde og bredde i 1/3 600 000 grad.
 *
 * Hjørnene er bildets egne, så et kart med grivasjon ligger også riktig.
 * Bildepikslene røres ikke.
 */
import { crc32 } from './garminkart'
import { projeksjonTilWgs84 } from './geo'
import type { Affin } from './worldfil'

/** Et hjørne som `[bredde, lengde]` i grader. */
export type Hjørne = [number, number]

export interface Bildehjørner {
  sv: Hjørne
  sø: Hjørne
  nø: Hjørne
  nv: Hjørne
}

/**
 * Hjørnene til et bilde på `bredde` × `høyde` piksler med øvre venstre hjørne
 * i (minX, maxY) og `skala` piksler per kartmillimeter, som i `worldfil`.
 */
export function bildehjørner(
  georef: { epsg: number; affin: Affin },
  kartet: { minX: number; maxY: number; skala: number },
  bredde: number,
  høyde: number,
): Bildehjørner {
  const [a, b, c, d, e, f] = georef.affin
  const hjørne = (kol: number, rad: number): Hjørne => {
    const x = kartet.minX + kol / kartet.skala
    const y = kartet.maxY - rad / kartet.skala
    const { lat, lon } = projeksjonTilWgs84(georef.epsg, a * x + c * y + e, b * x + d * y + f)
    return [lat, lon]
  }
  return { sv: hjørne(0, høyde), sø: hjørne(bredde, høyde), nø: hjørne(bredde, 0), nv: hjørne(0, 0) }
}

const slåSammen = (deler: Uint8Array[]): Uint8Array => {
  const ut = new Uint8Array(deler.reduce((sum, d) => sum + d.length, 0))
  let pos = 0
  for (const d of deler) {
    ut.set(d, pos)
    pos += d.length
  }
  return ut
}

const ascii = (tekst: string) => Uint8Array.from(tekst, (t) => t.charCodeAt(0))

const PNG_SIGNATUR = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
/** Signaturen og IHDR (13 byte, med lengde, navn og sjekksum): resten kommer etter. */
const ETTER_IHDR = 8 + 25

/** EXIF med bare UserComment: IFD0 peker på EXIF-katalogen, som peker på teksten. */
function exifMedKommentar(tekst: string): Uint8Array {
  const kommentar = slåSammen([ascii('ASCII\0\0\0'), ascii(tekst)])
  const hode = new Uint8Array(44)
  const v = new DataView(hode.buffer)
  hode.set(ascii('MM'), 0)
  v.setUint16(2, 42)
  v.setUint32(4, 8)
  // IFD0 på 8: ett felt, pekeren til EXIF-katalogen (LONG).
  v.setUint16(8, 1)
  v.setUint16(10, 0x8769)
  v.setUint16(12, 4)
  v.setUint32(14, 1)
  v.setUint32(18, 26)
  // EXIF-katalogen på 26: ett felt, UserComment (UNDEFINED).
  v.setUint16(26, 1)
  v.setUint16(28, 0x9286)
  v.setUint16(30, 7)
  v.setUint32(32, kommentar.length)
  v.setUint32(36, 44)
  return slåSammen([hode, kommentar])
}

/** PNG-fila med hjørnene i. Uendret når det ikke er en PNG. */
export function medHjørnerIPng(png: Uint8Array, h: Bildehjørner): Uint8Array {
  if (png.length < ETTER_IHDR || !PNG_SIGNATUR.every((b, i) => png[i] === b)) return png
  const tall = [h.sv, h.sø, h.nø, h.nv].flat().map((v) => Number(v.toFixed(9)))
  const data = exifMedKommentar(JSON.stringify({ livelox: { cornerCoordinates: tall } }))
  const navnOgData = slåSammen([ascii('eXIf'), data])
  const ramme = new Uint8Array(4)
  new DataView(ramme.buffer).setUint32(0, data.length)
  const sjekk = new Uint8Array(4)
  new DataView(sjekk.buffer).setUint32(0, crc32(navnOgData))
  return slåSammen([png.subarray(0, ETTER_IHDR), ramme, navnOgData, sjekk, png.subarray(ETTER_IHDR)])
}

/** JPEG-fila med hjørnene i. Uendret når det ikke er en JPEG. */
export function medHjørnerIJpeg(jpeg: Uint8Array, h: Bildehjørner, bredde: number, høyde: number): Uint8Array {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg
  // Versjonen, hjørnene til kartet og til bildet (de samme: hele bildet er
  // kart), og hvor i bildet kartet står. Hvert felt er merke, lengde, innhold.
  const felt = (merke: number, innhold: Uint8Array) => {
    const hode = new Uint8Array(5)
    hode[0] = merke
    new DataView(hode.buffer).setUint32(1, innhold.length, true)
    return slåSammen([hode, innhold])
  }
  const hjørner = new Uint8Array(32)
  const hv = new DataView(hjørner.buffer)
  ;[h.sv, h.nv, h.nø, h.sø].forEach(([lat, lon], i) => {
    hv.setInt32(i * 8, Math.round(lon * 3_600_000), true)
    hv.setInt32(i * 8 + 4, Math.round(lat * 3_600_000), true)
  })
  const plass = new Uint8Array(8)
  const pv = new DataView(plass.buffer)
  pv.setUint16(4, Math.min(bredde, 0xffff), true)
  pv.setUint16(6, Math.min(høyde, 0xffff), true)
  const innhold = slåSammen([
    ascii('QuickRoute'),
    felt(1, new Uint8Array([1, 0, 0, 0])),
    felt(2, hjørner),
    felt(3, hjørner),
    felt(4, plass),
  ])
  const hode = new Uint8Array([0xff, 0xe0, 0, 0])
  new DataView(hode.buffer).setUint16(2, innhold.length + 2)
  // JFIF-segmentet skal stå først når det er der.
  const jfif = jpeg[2] === 0xff && jpeg[3] === 0xe0 && jpeg.length > 6
  const etter = jfif ? 4 + ((jpeg[4]! << 8) | jpeg[5]!) : 2
  if (etter > jpeg.length) return jpeg
  return slåSammen([jpeg.subarray(0, etter), hode, innhold, jpeg.subarray(etter)])
}
