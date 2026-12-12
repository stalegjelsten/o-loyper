/**
 * Et bildekart på arket: kartbildet som bakgrunn for løypepåtrykket.
 *
 * Et OCAD-kart tegnes symbol for symbol, i kartets egne trykkfarger. Et bilde
 * har ingen symboler — det er piksler, og legges inn som ett bilde nederst på
 * arket. Lilla kan da ikke legges under kartets streker slik kartnormen vil,
 * for strekene finnes ikke som streker. Den legges over, eller blandes med
 * bildet slik trykkfarge blandes med det som er trykt under.
 *
 * Bare den delen av bildet som havner på arket tas med. Et kart skannet i høy
 * oppløsning er fort femti megabyte piksler, og en løype dekker gjerne en
 * firedel av det.
 */
import { mmTilPiksel, pikselTilMm, rasterformat } from '../rasterkart'
import type { Rasterplassering } from '../types'
import type { Karttegning } from './ocadTegner'
import { Tegneliste } from './tegneliste'

/** Kartbildets plass i fargerekkefølgen: under alt annet. */
export const FARGE_KARTBILDE = -1

/** Luft rundt utsnittet, i piksler, så kanten ikke blir stående halvtegnet. */
const MARG_PIKSLER = 4

/**
 * Så mange piksler tas med i PDF-en. Et A3-ark i 600 dpi er 70 millioner, og
 * det er mer enn noen skriver har bruk for; dette er A3 i vel 400.
 */
const MAKS_PIKSLER = 36e6

type Utsnitt = { minX: number; minY: number; maxX: number; maxY: number }

/** Utsnittet i bildets piksler: hele piksler, innenfor bildet. Null når det ligger utenfor. */
export function pikselutsnitt(
  pl: Rasterplassering,
  utsnitt: Utsnitt,
): { x: number; y: number; b: number; h: number } | null {
  const hjørner = [
    mmTilPiksel(pl, utsnitt.minX, utsnitt.minY),
    mmTilPiksel(pl, utsnitt.minX, utsnitt.maxY),
    mmTilPiksel(pl, utsnitt.maxX, utsnitt.minY),
    mmTilPiksel(pl, utsnitt.maxX, utsnitt.maxY),
  ]
  const x0 = Math.max(0, Math.floor(Math.min(...hjørner.map((p) => p.px))) - MARG_PIKSLER)
  const y0 = Math.max(0, Math.floor(Math.min(...hjørner.map((p) => p.py))) - MARG_PIKSLER)
  const x1 = Math.min(pl.bredde, Math.ceil(Math.max(...hjørner.map((p) => p.px))) + MARG_PIKSLER)
  const y1 = Math.min(pl.høyde, Math.ceil(Math.max(...hjørner.map((p) => p.py))) + MARG_PIKSLER)
  if (x1 <= x0 || y1 <= y0) return null
  return { x: x0, y: y0, b: x1 - x0, h: y1 - y0 }
}

/**
 * Matrisa som legger et bilde på plass i kartmillimeter.
 *
 * PDF tegner et bilde i enhetskvadratet, med nedre venstre hjørne i origo.
 * Matrisa strekker det ut til parallellogrammet rektangelet i bildet dekker —
 * et bilde lagt inn i en ramme som alt fantes, står som regel litt på skrå.
 */
export function bildematrise(
  pl: Rasterplassering,
  r: { x: number; y: number; b: number; h: number },
): [number, number, number, number, number, number] {
  const nedreVenstre = pikselTilMm(pl, r.x, r.y + r.h)
  const nedreHøyre = pikselTilMm(pl, r.x + r.b, r.y + r.h)
  const øvreVenstre = pikselTilMm(pl, r.x, r.y)
  return [
    nedreHøyre.x - nedreVenstre.x,
    nedreHøyre.y - nedreVenstre.y,
    øvreVenstre.x - nedreVenstre.x,
    øvreVenstre.y - nedreVenstre.y,
    nedreVenstre.x,
    nedreVenstre.y,
  ]
}

/** Bredde, høyde og antall fargekanaler, lest fra en JPEGs rammehode. */
export function jpegMål(
  jpeg: Uint8Array,
): { bredde: number; høyde: number; kanaler: number } | null {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < jpeg.length) {
    if (jpeg[i] !== 0xff) return null
    const merke = jpeg[i + 1]!
    // Fyllbyte og merker uten lengde hoppes over.
    if (merke === 0xff) {
      i++
      continue
    }
    if (merke === 0x01 || (merke >= 0xd0 && merke <= 0xd8)) {
      i += 2
      continue
    }
    const lengde = (jpeg[i + 2]! << 8) | jpeg[i + 3]!
    // SOF0 til SOF15, utenom tabellene som deler nummerrekke med dem.
    if (merke >= 0xc0 && merke <= 0xcf && merke !== 0xc4 && merke !== 0xc8 && merke !== 0xcc) {
      return {
        høyde: (jpeg[i + 5]! << 8) | jpeg[i + 6]!,
        bredde: (jpeg[i + 7]! << 8) | jpeg[i + 8]!,
        kanaler: jpeg[i + 9]!,
      }
    }
    i += 2 + lengde
  }
  return null
}

/** Tegner kartbildet i en tegneliste, klar for løypepåtrykket. */
export async function tegnRaster(
  buffer: ArrayBuffer,
  pl: Rasterplassering,
  utsnitt: Utsnitt,
  kildeBitmap?: ImageBitmap,
  /** Kartbildet i gråtoner, se kartfilter.ts. Trenger et lerret å tegne på. */
  gråtoner = false,
): Promise<Karttegning> {
  const format = rasterformat(buffer)
  if (!format) throw new Error('Kartet er hverken PNG eller JPEG.')
  const liste = new Tegneliste()
  const advarsler: string[] = []
  const farger = [
    { nummer: FARGE_KARTBILDE, navn: 'Kartbilde', cmyk: [0, 0, 0, 0] as [number, number, number, number], orden: 1e6 },
  ]

  const rute = pikselutsnitt(pl, utsnitt)
  if (!rute) {
    advarsler.push('Utsnittet ligger utenfor kartbildet, så arket har ikke noe kart')
    return { liste, farger, advarsler, utstrekning: utsnitt }
  }

  let jpeg: Uint8Array
  let brukt = rute
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    jpeg = await klipp(buffer, format, rute, kildeBitmap, gråtoner)
  } else if (format === 'image/jpeg') {
    // Uten lerret å klippe på tas hele bildet med som det er.
    jpeg = new Uint8Array(buffer)
    brukt = { x: 0, y: 0, b: pl.bredde, h: pl.høyde }
    if (gråtoner) advarsler.push('Nettleseren kan ikke gjøre kartbildet om til gråtoner')
  } else {
    throw new Error('Nettleseren kan ikke gjøre om kartbildet til PDF. Prøv en nyere nettleser.')
  }

  const piksler = jpegMål(jpeg)
  if (!piksler) throw new Error('Klarte ikke å lese kartbildet til PDF-en.')
  liste.bilde(FARGE_KARTBILDE, {
    x: 0,
    y: 0,
    bredde: 0,
    høyde: 0,
    matrise: bildematrise(pl, brukt),
    jpeg,
    piksler,
  })

  const hjørner = [0, 1, 2, 3].map((i) => pl.hjørner[i]!)
  return {
    liste,
    farger,
    advarsler,
    utstrekning: {
      minX: Math.min(...hjørner.map((h) => h.x)),
      minY: Math.min(...hjørner.map((h) => h.y)),
      maxX: Math.max(...hjørner.map((h) => h.x)),
      maxY: Math.max(...hjørner.map((h) => h.y)),
    },
  }
}

/** Klipper ut en rute av bildet og pakker den som JPEG. */
async function klipp(
  buffer: ArrayBuffer,
  format: string,
  r: { x: number; y: number; b: number; h: number },
  ferdigBitmap?: ImageBitmap,
  gråtoner = false,
): Promise<Uint8Array> {
  let kilde: ImageBitmap
  const eierKilde = !ferdigBitmap
  if (ferdigBitmap) {
    kilde = ferdigBitmap
  } else {
    try {
      kilde = await createImageBitmap(new Blob([buffer], { type: format }))
    } catch {
      throw new Error('Klarte ikke å lese kartbildet. Det kan være for stort for enheten.')
    }
  }
  try {
    const skala = Math.min(1, Math.sqrt(MAKS_PIKSLER / (r.b * r.h)))
    const b = Math.max(1, Math.round(r.b * skala))
    const h = Math.max(1, Math.round(r.h * skala))
    const lerret = new OffscreenCanvas(b, h)
    const ctx = lerret.getContext('2d')
    if (!ctx) throw new Error('Klarte ikke å tegne kartbildet.')
    // JPEG har ingen gjennomsiktighet; det som er gjennomsiktig i en PNG skal
    // bli papirhvitt, ikke svart.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, b, h)
    ctx.drawImage(kilde, r.x, r.y, r.b, r.h, 0, 0, b, h)
    if (gråtoner) {
      // Fargetonen og metningen fra en grå flate, lysheten fra bildet: det
      // samme bildet i gråtoner, uten å gå gjennom pikslene én og én.
      ctx.globalCompositeOperation = 'color'
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, b, h)
      ctx.globalCompositeOperation = 'source-over'
    }
    const blob = await lerret.convertToBlob({ type: 'image/jpeg', quality: 0.93 })
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    if (eierKilde) kilde.close()
  }
}
