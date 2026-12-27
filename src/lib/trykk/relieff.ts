/**
 * Høyderelieff i «alpenglow»: terrenget skyggelagt med en lav morgensol fra
 * nordvest, varmt i lyset og kaldt blått i skyggen, lagt under kartet til
 * Livelox som en farge som blandes (multiply). Flatt terreng er hvitt, så
 * bare skråningene farger kartet.
 *
 * Terrengmodellen er Kartverkets DTM i 1 m-ruter (åpne data), hentet av
 * nettleseren rett fra WCS-en på geonorge.no, som svarer med en ukomprimert
 * GeoTIFF i den UTM-sonen kartet er georeferert i. Hentingen gjøres på
 * hovedtråden (`hentRelieff`); skyggeleggingen og bildet regnes i
 * utskriftsarbeideren (`relieffbilde`), mens kartet tegnes.
 *
 * Bare Norge, og bare kart georeferert i UTM 32, 33 eller 35.
 */
import type { Affin } from '../worldfil'

export type Relieffstyrke = 'svak' | 'middels' | 'sterk'

/** Hvor mye relieffet farger kartet: 0 er hvitt, 1 er fargene fullt ut. */
export const RELIEFFSTYRKE: Record<Relieffstyrke, number> = { svak: 0.3, middels: 0.5, sterk: 0.75 }

/** Terrengmodellen slik den er hentet, til utskriftsarbeideren (`Sidevalg.relieff`). */
export interface Relieffkilde {
  /** GeoTIFF-fila fra WCS-en. */
  tiff: Uint8Array
  /** Rutene dekker dette rektangelet i UTM. */
  utm: Boks
  /** Meter per rute. */
  celle: number
  /** Kartmillimeter til UTM (`tilProjeksjon`). */
  affin: Affin
  /** Fra 0 til 1, se `RELIEFFSTYRKE`. */
  styrke: number
}

interface Boks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** UTM-sonene Kartverket har terrengmodellen i. WGS 84 / UTM regnes som ETRS89. */
export function relieffEpsg(epsg: number | null | undefined): number | null {
  if (epsg === 25832 || epsg === 25833 || epsg === 25835) return epsg
  if (epsg === 32632 || epsg === 32633 || epsg === 32635) return epsg - 32600 + 25800
  return null
}

/** Flest ruter som hentes; et større kart får grovere ruter. 16 mill. er 64 MB. */
export const MAKS_RUTER = 16_000_000

/** Rektangelet i UTM rundt en boks i kartmillimeter, med `luft` meter rundt. */
export function utmRundt(boks: Boks, affin: Affin, luft = 3): Boks {
  const [a, b, c, d, e, f] = affin
  const hjørner = [
    [boks.minX, boks.minY],
    [boks.maxX, boks.minY],
    [boks.minX, boks.maxY],
    [boks.maxX, boks.maxY],
  ].map(([x, y]) => [a * x! + c * y! + e, b * x! + d * y! + f] as const)
  return {
    minX: Math.floor(Math.min(...hjørner.map((p) => p[0])) - luft),
    minY: Math.floor(Math.min(...hjørner.map((p) => p[1])) - luft),
    maxX: Math.ceil(Math.max(...hjørner.map((p) => p[0])) + luft),
    maxY: Math.ceil(Math.max(...hjørner.map((p) => p[1])) + luft),
  }
}

/** Rutestørrelsen (meter) som holder et rektangel innenfor `maks` ruter. */
export function rutestørrelse(utm: Boks, maks = MAKS_RUTER): number {
  const areal = (utm.maxX - utm.minX) * (utm.maxY - utm.minY)
  return Math.max(1, Math.ceil(Math.sqrt(areal / maks) * 4) / 4)
}

/** Adressen til terrengmodellen i et rektangel, med ruter på `celle` meter. */
export function dtmAdresse(epsg: number, utm: Boks, celle: number): string {
  const sone = relieffEpsg(epsg)
  if (!sone) throw new Error(`Terrengmodellen finnes ikke i EPSG:${epsg}.`)
  const p = new URLSearchParams({
    service: 'WCS',
    request: 'GetCoverage',
    version: '1.0.0',
    coverage: `nhm_dtm_topo_${sone}`,
    crs: `EPSG:${sone}`,
    bbox: `${utm.minX},${utm.minY},${utm.maxX},${utm.maxY}`,
    width: String(Math.round((utm.maxX - utm.minX) / celle)),
    height: String(Math.round((utm.maxY - utm.minY) / celle)),
    format: 'GeoTIFF',
  })
  return `https://wcs.geonorge.no/skwms1/wcs.hoyde-dtm-nhm-${sone}?${p}`
}

/**
 * Henter terrengmodellen under en boks i kartmillimeter. Kaster når kartet
 * ikke er i en sone terrengmodellen finnes i, eller hentingen feiler.
 */
export async function hentRelieff(
  boks: Boks,
  projeksjon: { epsg: number; affin: Affin },
  styrke: number,
  hent: typeof fetch = fetch,
): Promise<Relieffkilde> {
  const epsg = relieffEpsg(projeksjon.epsg)
  if (!epsg) throw new Error('Høyderelieffet krever et kart georeferert i UTM 32, 33 eller 35.')
  const utm = utmRundt(boks, projeksjon.affin)
  return { ...(await hentDtm(epsg, utm, rutestørrelse(utm), hent)), affin: projeksjon.affin, styrke }
}

/**
 * Henter terrengmodellen i et rektangel i UTM, til relieffet og til stigningen
 * i en løype (lib/stigning.ts). Det eneste Kartverket får vite, er rektangelet.
 */
export async function hentDtm(
  epsg: number,
  utm: Boks,
  celle: number,
  hent: typeof fetch = fetch,
): Promise<Pick<Relieffkilde, 'tiff' | 'utm' | 'celle'>> {
  const svar = await hent(dtmAdresse(epsg, utm, celle), { signal: AbortSignal.timeout(120_000) })
  if (!svar.ok) throw new Error(`Kartverket svarte ${svar.status}.`)
  const tiff = new Uint8Array(await svar.arrayBuffer())
  if (tiff.length < 8 || !((tiff[0] === 0x49 && tiff[1] === 0x49) || (tiff[0] === 0x4d && tiff[1] === 0x4d))) {
    throw new Error('Kartverket svarte ikke med en terrengmodell.')
  }
  return { tiff, utm, celle }
}

/** Høydene i ruter, rad for rad fra nord. NaN der modellen ikke har noe. */
export interface Høyderuter {
  bredde: number
  høyde: number
  z: Float32Array
}

/**
 * Leser en ukomprimert GeoTIFF med 32-bits flyttall, i striper eller fliser,
 * slik WCS-en gir den. Verdier utenfor -100–2500 m (det modellen bruker for
 * «ingen data») blir NaN.
 */
export function lesDtm(fil: Uint8Array): Høyderuter {
  const dv = new DataView(fil.buffer, fil.byteOffset, fil.byteLength)
  const le = dv.getUint16(0) === 0x4949
  const u16 = (o: number) => dv.getUint16(o, le)
  const u32 = (o: number) => dv.getUint32(o, le)
  if (u16(2) !== 42) throw new Error('Terrengmodellen er ikke en TIFF.')
  const ifd = u32(4)
  const n = u16(ifd)
  const tag = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12
    const id = u16(e)
    const typ = u16(e + 2)
    const antall = u32(e + 4)
    if (typ !== 3 && typ !== 4) continue
    const str = typ === 3 ? 2 : 4
    const fra = antall * str > 4 ? u32(e + 8) : e + 8
    const v: number[] = new Array(antall)
    for (let k = 0; k < antall; k++) v[k] = typ === 3 ? u16(fra + k * 2) : u32(fra + k * 4)
    tag.set(id, v)
  }
  const første = (id: number, standard?: number) => {
    const v = tag.get(id)?.[0] ?? standard
    if (v === undefined) throw new Error(`Terrengmodellen mangler TIFF-felt ${id}.`)
    return v
  }
  if (første(259, 1) !== 1) throw new Error('Terrengmodellen er komprimert.')
  if (første(258, 32) !== 32 || første(339, 3) !== 3) throw new Error('Terrengmodellen er ikke flyttall.')
  const bredde = første(256)
  const høyde = første(257)
  const z = new Float32Array(bredde * høyde).fill(NaN)
  const les = (o: number) => {
    const v = dv.getFloat32(o, le)
    return v > -100 && v < 2500 ? v : NaN
  }
  const fliser = tag.get(324)
  if (fliser) {
    const fb = første(322)
    const fh = første(323)
    const perRad = Math.ceil(bredde / fb)
    fliser.forEach((start, t) => {
      const ox = (t % perRad) * fb
      const oy = Math.floor(t / perRad) * fh
      for (let y = 0; y < fh && oy + y < høyde; y++) {
        for (let x = 0; x < fb && ox + x < bredde; x++) {
          z[(oy + y) * bredde + ox + x] = les(start + (y * fb + x) * 4)
        }
      }
    })
  } else {
    const striper = tag.get(273) ?? []
    const lengder = tag.get(279) ?? []
    let p = 0
    striper.forEach((start, s) => {
      const ant = (lengder[s] ?? 0) / 4
      for (let k = 0; k < ant && p < z.length; k++) z[p++] = les(start + k * 4)
    })
  }
  return { bredde, høyde, z }
}

/** Sola: fra nordvest, lavt over horisonten. */
const SOL_AZIMUT = (315 * Math.PI) / 180
const SOL_HØYDE = (30 * Math.PI) / 180
/** Hvor mye mørkere det laveste terrenget blir enn det høyeste. */
const DALMØRKE = 0.06
/** Skyggesida: kaldt blåfiolett. */
const SKYGGE: readonly [number, number, number] = [92, 104, 168]
/** Solsida: varmt rosa-oransje. */
const GLØD: readonly [number, number, number] = [255, 196, 160]

/**
 * Alpenglow-fargene for hver rute, RGB, hvitt der modellen mangler.
 * `styrke` blander dem med hvitt. Gradienten er Horns (3 × 3 ruter).
 */
export function alpenglow(r: Høyderuter, celle: number, styrke: number): Uint8ClampedArray {
  const { bredde: w, høyde: h, z } = r
  const sx = Math.sin(SOL_AZIMUT) * Math.cos(SOL_HØYDE)
  const sy = Math.cos(SOL_AZIMUT) * Math.cos(SOL_HØYDE)
  const sz = Math.sin(SOL_HØYDE)
  // Dalbunnene litt mørkere: høyden mellom 2. og 98. persentil.
  const utvalg: number[] = []
  for (let i = 0; i < z.length; i += 97) if (z[i] === z[i]) utvalg.push(z[i]!)
  utvalg.sort((a, b) => a - b)
  const zmin = utvalg[Math.floor(utvalg.length * 0.02)] ?? 0
  const zmax = utvalg[Math.floor(utvalg.length * 0.98)] ?? 1
  // Uten høydeforskjell er det ingen dal å gjøre mørkere.
  const spenn = zmax - zmin
  const dalandel = spenn >= 1 ? DALMØRKE : 0
  const ut = new Uint8ClampedArray(w * h * 3).fill(255)
  // Kanten og hull lånes fra rutene ved siden av.
  const Z = (x: number, y: number, ellers: number) => {
    const v = z[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)]!
    return v === v ? v : ellers
  }
  const k8 = 8 * celle
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const m = z[y * w + x]!
      if (m !== m) continue
      const a = Z(x - 1, y - 1, m), b = Z(x, y - 1, m), c = Z(x + 1, y - 1, m)
      const d = Z(x - 1, y, m), f = Z(x + 1, y, m)
      const g = Z(x - 1, y + 1, m), hh = Z(x, y + 1, m), i = Z(x + 1, y + 1, m)
      const nx = -((c + 2 * f + i) - (a + 2 * d + g)) / k8
      const ny = -((a + 2 * b + c) - (g + 2 * hh + i)) / k8 // nord er opp i rutene
      const lys = Math.max(0, (nx * sx + ny * sy + sz) / Math.hypot(nx, ny, 1))
      // 1 er flatt terreng. Under: skygge, over: glød.
      const t = lys / sz
      const skygge = t < 1 ? 1 - t : 0
      const glød = t > 1 ? Math.min(1, (t - 1) / (1 / sz - 1)) : 0
      const dal = 1 - dalandel * (1 - Math.min(1, Math.max(0, (m - zmin) / (spenn || 1))))
      const o = (y * w + x) * 3
      for (let j = 0; j < 3; j++) {
        let v = 255 + (SKYGGE[j]! - 255) * skygge
        v += (GLØD[j]! - v) * glød
        v *= dal
        ut[o + j] = 255 + (v - 255) * styrke
      }
    }
  }
  return ut
}

/** Relieffet som bilde over en boks i kartmillimeter, klart til tegnelista. */
export interface Relieffpiksler {
  /** RGBA, rad for rad fra toppen (største y). */
  rgba: Uint8ClampedArray
  bredde: number
  høyde: number
  boks: Boks
}

/**
 * Fargene i UTM-rutene lagt over i kartmillimeter: én piksel per rute (målt
 * langs kartet), bilineært. Utenfor rutene er det hvitt, som ikke endrer
 * noe når det blandes.
 */
export function iKartet(
  rgb: Uint8ClampedArray,
  r: { bredde: number; høyde: number },
  kilde: Pick<Relieffkilde, 'utm' | 'celle' | 'affin'>,
  boks: Boks,
  maksPiksler = MAKS_RUTER,
): Relieffpiksler | null {
  const [a, b, c, d, e, f] = kilde.affin
  const meterPerMm = Math.sqrt(Math.abs(a * d - b * c))
  let pxPerMm = meterPerMm / kilde.celle
  const bmm = boks.maxX - boks.minX
  const hmm = boks.maxY - boks.minY
  if (!(bmm > 0 && hmm > 0 && pxPerMm > 0)) return null
  if (bmm * hmm * pxPerMm * pxPerMm > maksPiksler) pxPerMm = Math.sqrt(maksPiksler / (bmm * hmm))
  const bredde = Math.max(1, Math.round(bmm * pxPerMm))
  const høyde = Math.max(1, Math.round(hmm * pxPerMm))
  const rgba = new Uint8ClampedArray(bredde * høyde * 4).fill(255)
  const { utm } = kilde
  const w = r.bredde
  const h = r.høyde
  // Rutene fila faktisk har, som kan avvike litt fra `celle` etter avrunding.
  const celleX = (utm.maxX - utm.minX) / w
  const celleY = (utm.maxY - utm.minY) / h
  for (let py = 0; py < høyde; py++) {
    const my = boks.maxY - ((py + 0.5) / høyde) * hmm
    for (let px = 0; px < bredde; px++) {
      const mx = boks.minX + ((px + 0.5) / bredde) * bmm
      // Midten av rute (i, j) ligger en halv rute inn fra hjørnet.
      const fx = (a * mx + c * my + e - utm.minX) / celleX - 0.5
      const fy = (utm.maxY - (b * mx + d * my + f)) / celleY - 0.5
      if (fx < -0.5 || fy < -0.5 || fx > w - 0.5 || fy > h - 0.5) continue
      const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
      const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
      const x1 = Math.min(w - 1, x0 + 1)
      const y1 = Math.min(h - 1, y0 + 1)
      const tx = Math.max(0, Math.min(1, fx - x0))
      const ty = Math.max(0, Math.min(1, fy - y0))
      const i00 = (y0 * w + x0) * 3, i01 = (y0 * w + x1) * 3, i10 = (y1 * w + x0) * 3, i11 = (y1 * w + x1) * 3
      const o = (py * bredde + px) * 4
      for (let j = 0; j < 3; j++) {
        rgba[o + j] =
          (rgb[i00 + j]! * (1 - tx) + rgb[i01 + j]! * tx) * (1 - ty) + (rgb[i10 + j]! * (1 - tx) + rgb[i11 + j]! * tx) * ty
      }
    }
  }
  return { rgba, bredde, høyde, boks }
}

/** Hele veien fra fila til pikslene over boksen. */
export function relieffpiksler(kilde: Relieffkilde, boks: Boks): Relieffpiksler | null {
  const r = lesDtm(kilde.tiff)
  const rgb = alpenglow(r, kilde.celle, kilde.styrke)
  return iKartet(rgb, r, kilde, boks)
}

/** Fargenummeret relieffet ligger i: over kartets farger, under alt påtrykk. */
export const FARGE_RELIEFF = -90

/**
 * Relieffet som JPEG, tegnet av arbeideren (OffscreenCanvas). Null der
 * nettleseren ikke kan lage bildet.
 */
export async function relieffJpeg(p: Relieffpiksler): Promise<Uint8Array | null> {
  if (typeof OffscreenCanvas === 'undefined' || typeof ImageData === 'undefined') return null
  const lerret = new OffscreenCanvas(p.bredde, p.høyde)
  try {
    const flate = lerret.getContext('2d')
    if (!flate) return null
    flate.putImageData(new ImageData(p.rgba as Uint8ClampedArray<ArrayBuffer>, p.bredde, p.høyde), 0, 0)
    const blob = await lerret.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    lerret.width = 0
    lerret.height = 0
  }
}
