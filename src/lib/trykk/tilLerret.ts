import { bilderI, tegnPåSkjerm, type Tegneflate } from './skjermTegner'
import type { Bilde } from './tegneliste'
import type { Karttegning } from './ocadTegner'
import type { Pdfark, Pdfside } from './pdfSkriver'

export type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/**
 * Tegner en tegneliste på et lerret: `område` i kartmillimeter, `skala`
 * piksler per millimeter. Bildene i lista dekodes først, siden tegningen ikke
 * kan vente på dem.
 */
export async function tilLerret(
  t: Pick<Karttegning, 'liste' | 'farger'>,
  område: Boks,
  skala: number,
  bredde: number,
  høyde: number,
  /** Uten hvit bunn står det som ikke tegnes, gjennomsiktig. */
  hvitBunn = true,
): Promise<OffscreenCanvas> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('Nettleseren kan ikke tegne kartet.')
  }
  const canvas = new OffscreenCanvas(bredde, høyde)
  const flate = canvas.getContext('2d')
  if (!flate) throw new Error('Nettleseren kan ikke tegne kartet.')
  const bilder = new Map<Bilde, ImageBitmap>()
  let gruppeCanvas: OffscreenCanvas | null = null
  let gruppeFlate: Tegneflate | null = null
  try {
    for (const b of bilderI(t.liste)) {
      try {
        const fil = b.png
          ? new Blob([b.png.fil as Uint8Array<ArrayBuffer>], { type: 'image/png' })
          : new Blob([(b.jpeg ?? new Uint8Array()) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
        bilder.set(b, await createImageBitmap(fil))
      } catch {
        // Et bilde nettleseren ikke kan lese (CMYK-JPEG), vises ikke her,
        // men kommer med i PDF-en.
      }
    }
    // Gjenbruk én hjelpeflate for alle farger som blandes framfor å allokere
    // en ny full-størrelse canvas (opptil 64 MB) for hver farge.
    tegnPåSkjerm(flate, t.liste, t.farger, { område, skala }, bilder, () => {
      if (!gruppeCanvas) {
        gruppeCanvas = new OffscreenCanvas(bredde, høyde)
        gruppeFlate = gruppeCanvas.getContext('2d') as Tegneflate | null
      }
      return gruppeFlate
    }, hvitBunn)
    return canvas
  } finally {
    for (const bmp of bilder.values()) bmp.close()
    bilder.clear()
    if (gruppeCanvas) {
      ;(gruppeCanvas as OffscreenCanvas).width = 0
      ;(gruppeCanvas as OffscreenCanvas).height = 0
    }
  }
}

/**
 * Tegner et ark med felt på et lerret, `skala` piksler per millimeter på
 * arket: hvert felt klippet til utsnittet sitt og plassert der PDF-en setter
 * det, på hvitt papir.
 */
export async function arkTilLerret(
  ark: Pdfark,
  skala: number,
  /** Uten hvit bunn står det som ikke tegnes, gjennomsiktig. */
  hvitBunn = true,
): Promise<OffscreenCanvas> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('Nettleseren kan ikke tegne kartet.')
  }
  const bredde = Math.max(1, Math.round(ark.bredde * skala))
  const høyde = Math.max(1, Math.round(ark.høyde * skala))
  const canvas = new OffscreenCanvas(bredde, høyde)
  const flate = canvas.getContext('2d')
  if (!flate) throw new Error('Nettleseren kan ikke tegne kartet.')
  if (hvitBunn) {
    flate.fillStyle = '#fff'
    flate.fillRect(0, 0, bredde, høyde)
  }
  for (const f of ark.felt) {
    const u = f.side.utsnitt
    const { x, y, s, b, h } = feltPåLerret(f, ark.høyde, skala)
    const felt = await tilLerret(f, u, s, b, h, false)
    flate.drawImage(felt, x, y)
    felt.width = 0
    felt.height = 0
  }
  return canvas
}

/**
 * Hvor et felt står på lerretet til `arkTilLerret`: øvre venstre piksel,
 * størrelsen, og `s`, piksler per kartmillimeter.
 */
export function feltPåLerret(
  f: Pdfside,
  arkHøyde: number,
  skala: number,
): { x: number; y: number; s: number; b: number; h: number } {
  const u = f.side.utsnitt
  const s = skala * f.side.forstørrelse
  // Hele piksler på arket, så feltene ikke får glipper mellom seg.
  return {
    x: Math.round(f.side.x * skala),
    y: Math.round((arkHøyde - f.side.y) * skala - (u.maxY - u.minY) * s),
    s,
    b: Math.max(1, Math.round((u.maxX - u.minX) * s)),
    h: Math.max(1, Math.round((u.maxY - u.minY) * s)),
  }
}

/**
 * Kartet bak hele lerretet til et ark med ett felt: der øvre venstre hjørne
 * av bildet ville stått i kartmillimeter, og piksler per kartmillimeter. Det
 * world-fila trenger, se lib/worldfil.ts. Null for et ark med flere felt, der
 * hvert felt viser sin egen bit av kartet.
 */
export function arketIKartet(
  ark: Pdfark,
  skala: number,
): { minX: number; maxY: number; skala: number } | null {
  if (ark.felt.length !== 1) return null
  const f = ark.felt[0]!
  const { x, y, s } = feltPåLerret(f, ark.høyde, skala)
  return { minX: f.side.utsnitt.minX - x / s, maxY: f.side.utsnitt.maxY + y / s, skala: s }
}
