/**
 * Kartbildene til Garmin-klokka, tegnet i utskriftsarbeideren. Se
 * lib/klokkekart.ts for hva bildene er, og klokkebilde.ts på serveren for
 * hvordan de når klokka.
 *
 * Bildene har 1,25 meter per piksel. En myrstrek eller en tynn kote er da
 * under én piksel bred, og når nettleseren kantutjevner den, blir den til to
 * piksler som bare er litt blå eller brune. Skjermen på klokka har 64 farger
 * (fēnix 6) eller fire (klokker med lite minne), og en slik blandingsfarge
 * rundes gjerne av til flaten under: myra i et grønt felt forsvant.
 *
 * Hvert bilde tegnes derfor med dobbel oppløsning og skaleres ned med
 * `nedskalerMedStreker`, der en strek som dekker en av de fire delpikslene får
 * hele pikselen.
 */
import { rasterBitmap, type Kartkilde } from './loypePdf'
import { tegnOcad } from './ocadTegner'
import { tegnOmap } from './omapTegner'
import { tegnRaster } from './rasterTegner'
import { tilLerret, type Boks } from './tilLerret'
import type { Klokkeflate, Klokkeutsnitt } from './utskriftMotor'

/** Så mange delpiksler hver vei bildet tegnes med før det skaleres ned. */
export const OVERSAMPLING = 2

/**
 * Så langt (avstand i RGB) en delpiksel må være fra flaten i ruta for å
 * regnes som en strek. Kantutjevning gir små avvik langs alle kanter; de skal
 * ikke telle.
 */
const STREKAVSTAND = 48

/**
 * En strek er ikke lysere enn flaten den ligger på: koter, stier, myr og
 * steiner er mørkere enn gult, grønt og hvitt. Et lyst hull i en mørk flate
 * skal ikke spise flaten.
 */
const LYSERE_ENN_FLATEN = 8

const lyshet = (p: Uint8ClampedArray, i: number) =>
  0.2126 * p[i]! + 0.7152 * p[i + 1]! + 0.0722 * p[i + 2]!

const avstand = (p: Uint8ClampedArray, i: number, j: number) => {
  const r = p[i]! - p[j]!
  const g = p[i + 1]! - p[j + 1]!
  const b = p[i + 2]! - p[j + 2]!
  return Math.sqrt(r * r + g * g + b * b)
}

/**
 * Skalerer et RGBA-bilde ned med faktoren `f`, slik at tynne streker beholdes.
 *
 * For hver rute på `f × f` delpiksler finnes flaten (delpikselen som ligner
 * mest på de andre) og den delpikselen som skiller seg mest fra den. Er den
 * langt nok unna og ikke lysere, er den en strek, og hele pikselen får dens
 * farge. Ellers blir pikselen snittet av ruta, som en vanlig nedskalering.
 */
export function nedskalerMedStreker(
  inn: Uint8ClampedArray,
  bredde: number,
  høyde: number,
  f = OVERSAMPLING,
): { rgba: Uint8ClampedArray; bredde: number; høyde: number } {
  const w = Math.floor(bredde / f)
  const h = Math.floor(høyde / f)
  const ut = new Uint8ClampedArray(w * h * 4)
  const rute: number[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      rute.length = 0
      for (let dy = 0; dy < f; dy++) {
        for (let dx = 0; dx < f; dx++) rute.push(((y * f + dy) * bredde + x * f + dx) * 4)
      }

      let flate = rute[0]!
      let minst = Infinity
      for (const i of rute) {
        let sum = 0
        for (const j of rute) sum += avstand(inn, i, j)
        if (sum < minst) {
          minst = sum
          flate = i
        }
      }
      let strek = flate
      let lengst = 0
      for (const i of rute) {
        const d = avstand(inn, i, flate)
        if (d > lengst) {
          lengst = d
          strek = i
        }
      }

      const o = (y * w + x) * 4
      if (lengst >= STREKAVSTAND && lyshet(inn, strek) <= lyshet(inn, flate) + LYSERE_ENN_FLATEN) {
        ut[o] = inn[strek]!
        ut[o + 1] = inn[strek + 1]!
        ut[o + 2] = inn[strek + 2]!
        ut[o + 3] = 255
      } else {
        for (let k = 0; k < 3; k++) {
          let sum = 0
          for (const i of rute) sum += inn[i + k]!
          ut[o + k] = Math.round(sum / rute.length)
        }
        ut[o + 3] = 255
      }
    }
  }
  return { rgba: ut, bredde: w, høyde: h }
}

/** Kartmillimeterne bildet med øvre venstre hjørne i `u` dekker. */
export function utsnittsområde(flate: Klokkeflate, u: Pick<Klokkeutsnitt, 'x' | 'y'>): Boks {
  const minX = flate.område.minX + u.x / flate.skala
  const maxY = flate.område.maxY - u.y / flate.skala
  return { minX, maxX: minX + flate.side / flate.skala, minY: maxY - flate.side / flate.skala, maxY }
}

/**
 * Ett kartbilde, uten løypetrykk (klokka tegner posten selv): tegnet med
 * `OVERSAMPLING` ganger oppløsningen på hvitt, og skalert ned med strekene.
 */
export async function tegnKlokkebilde(
  kart: Kartkilde,
  område: Boks,
  skala: number,
  side: number,
): Promise<{ rgba: Uint8ClampedArray; bredde: number; høyde: number }> {
  const stor = side * OVERSAMPLING
  const t =
    kart.t === 'raster'
      ? // Bildet dekodes én gang og brukes for hvert klokkebilde og hver flis.
        await tegnRaster(
          kart.bilde,
          kart.plassering,
          område,
          await rasterBitmap(kart).catch(() => undefined),
        )
      : kart.t === 'omap'
        ? tegnOmap(kart.omap, område)
        : tegnOcad(kart.ocad, område)
  const lerret = await tilLerret(t, område, skala * OVERSAMPLING, stor, stor)
  try {
    const flate = lerret.getContext('2d')
    if (!flate) throw new Error('Nettleseren kan ikke tegne kartet.')
    // Lerretet er gjennomsiktig der kartet ikke har noe; klokka viser hvitt.
    flate.globalCompositeOperation = 'destination-over'
    flate.fillStyle = '#fff'
    flate.fillRect(0, 0, stor, stor)
    return nedskalerMedStreker(flate.getImageData(0, 0, stor, stor).data, stor, stor)
  } finally {
    lerret.width = 0
    lerret.height = 0
  }
}

/** Kartbildene rundt postene, som PNG. */
export async function tegnKlokkebilder(
  kart: Kartkilde,
  flate: Klokkeflate,
  utsnitt: Klokkeutsnitt[],
): Promise<[string, Uint8Array][]> {
  const bit = new OffscreenCanvas(flate.side, flate.side)
  const bitFlate = bit.getContext('2d')
  if (!bitFlate) throw new Error('Nettleseren kan ikke tegne kartet.')
  const bilder: [string, Uint8Array][] = []
  for (const u of utsnitt) {
    const { rgba, bredde, høyde } = await tegnKlokkebilde(
      kart,
      utsnittsområde(flate, u),
      flate.skala,
      flate.side,
    )
    bitFlate.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, bredde, høyde), 0, 0)
    const blob = await bit.convertToBlob({ type: 'image/png' })
    bilder.push([u.id, new Uint8Array(await blob.arrayBuffer())])
  }
  return bilder
}

/**
 * Så lys må hver piksel i en flis være for at flisa regnes som tom. Tomme
 * fliser sendes ikke; klokka viser hvitt der den ikke får noen.
 */
const HVITT = 248

/** Om RGBA-bildet bare er hvitt (eller nesten). */
export function erHvit(rgba: Uint8ClampedArray): boolean {
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i]! < HVITT || rgba[i + 1]! < HVITT || rgba[i + 2]! < HVITT) return false
  }
  return true
}

/** Flis (a, b) i en blokk på `side` × `side` piksler, som et eget RGBA-bilde. */
export function skjærUt(
  rgba: Uint8ClampedArray,
  side: number,
  flis: number,
  a: number,
  b: number,
): Uint8ClampedArray {
  const ut = new Uint8ClampedArray(flis * flis * 4)
  for (let y = 0; y < flis; y++) {
    const fra = ((b * flis + y) * side + a * flis) * 4
    ut.set(rgba.subarray(fra, fra + flis * 4), y * flis * 4)
  }
  return ut
}

/**
 * Kartflisene, se `FLIS_PIKSLER` i lib/klokkekart.ts. Kartet tegnes i blokker
 * på `flate.side` piksler, som skjæres i fliser på `flis`. Fliser utenfor
 * rutenettet og tomme fliser tas ikke med.
 */
export async function tegnKlokkefliser(
  kart: Kartkilde,
  flate: Klokkeflate,
  blokker: Klokkeutsnitt[],
  flis: number,
  nett: { i0: number; i1: number; j0: number; j1: number },
): Promise<[string, Uint8Array][]> {
  const bit = new OffscreenCanvas(flis, flis)
  const bitFlate = bit.getContext('2d')
  if (!bitFlate) throw new Error('Nettleseren kan ikke tegne kartet.')
  const per = flate.side / flis
  const fliser: [string, Uint8Array][] = []
  for (const blokk of blokker) {
    const { rgba } = await tegnKlokkebilde(kart, utsnittsområde(flate, blokk), flate.skala, flate.side)
    const i0 = Math.round(blokk.x / flis)
    const j0 = Math.round(blokk.y / flis)
    for (let b = 0; b < per; b++) {
      for (let a = 0; a < per; a++) {
        const i = i0 + a
        const j = j0 + b
        if (i < nett.i0 || i > nett.i1 || j < nett.j0 || j > nett.j1) continue
        const del = skjærUt(rgba, flate.side, flis, a, b)
        if (erHvit(del)) continue
        bitFlate.putImageData(new ImageData(del as Uint8ClampedArray<ArrayBuffer>, flis, flis), 0, 0)
        const blob = await bit.convertToBlob({ type: 'image/png' })
        fliser.push([`${i}_${j}`, new Uint8Array(await blob.arrayBuffer())])
      }
    }
  }
  return fliser
}
