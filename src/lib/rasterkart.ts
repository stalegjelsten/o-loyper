import {
  haversineM,
  helmert,
  mmToSynth,
  mmToWgs84,
  wgs84ToMm,
  wgs84TilProjeksjon,
  projDefinition,
  worldToMm,
  type MapCrs,
} from './geo'
import { georefFromMap } from './ocadGeoref'
import type { Kartbilde, OcadMapResult } from './ocadMap'
import type { Georef, Punkt, Rasterplassering, Rasterpunkt } from './types'
import type { Worldtall } from './worldfil'

/**
 * Bildekart: et orienteringskart som PNG eller JPEG framfor en OCAD-fil
 * ---------------------------------------------------------------------
 * Ikke alle har kartet som OCAD-fil. Klubben har kanskje bare en eksport fra
 * kartarkivet, et skolegårdskart tegnet i noe annet, eller et skann. Et slikt
 * bilde kan brukes som bakgrunn for løypelegging, men det mangler alt en
 * OCAD-fil vet om seg selv: hvor i verden det ligger, og hvor stor en
 * millimeter er.
 *
 * Derfor georefereres bildet før det tas i bruk. Brukeren peker ut de samme
 * stedene i bildet og i et flyfoto, og av punktene regnes en ramme av samme
 * slag som en georeferert OCAD-fil har (`MapCrs`): referansepunkt i en
 * UTM-sone, målestokk og dreining. Resten av appen ser da ingen forskjell —
 * postene står i kartmillimeter, og veien til GPS-posisjon går gjennom den
 * samme projeksjonen som for et OCAD-kart.
 *
 * Kartmillimeterne er papirets: origo er bildets nedre venstre hjørne, x går
 * mot høyre og y oppover. Hvor mange millimeter en piksel er, følger av
 * punktene og av målestokken brukeren oppgir — ikke av oppløsningen fila
 * påstår å ha, som like gjerne er 72 dpi i et skann på 600.
 */

export type Rasterformat = 'image/png' | 'image/jpeg'

/** Kjenner igjen PNG og JPEG på de første bytene. Filnavnet er ikke til å stole på. */
export function rasterformat(buffer: ArrayBuffer): Rasterformat | null {
  const b = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return 'image/png'
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return 'image/jpeg'
  }
  return null
}

/**
 * Så mange punkter kreves før georefereringen kan brukes.
 *
 * To er nok til å regne ut flytting, dreining og målestokk. Men to punkter
 * treffer alltid seg selv nøyaktig, også når det ene er pekt ut på feil hus.
 * Det tredje er det som gir et avvik å se på.
 */
export const MIN_PUNKTER = 3

/**
 * Avviket georefereringen bør holde seg under, i meter.
 *
 * Med fingeren i et flyfoto treffer man innenfor noen få meter. Er middelavviket
 * større enn dette, er som regel ett av punktene pekt ut på feil sted.
 */
export const AVVIK_GRENSE_M = 10

/**
 * Så stor del av bildets diagonal bør punktene spenne over.
 *
 * Ligger punktene tett, bestemmer de dreiningen dårlig: to meters feil over
 * hundre meter er en grad, og en grad er 17 meter per kilometer i andre enden
 * av kartet.
 */
export const MIN_SPREDNING = 0.25

/** EPSG-koden for UTM-sona et sted ligger i. ETRS89 der appen kjenner den, ellers WGS84. */
export function utmEpsg(lat: number, lon: number): number {
  const sone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1))
  if (lat >= 0 && sone >= 28 && sone <= 38) return 25800 + sone
  return (lat >= 0 ? 32600 : 32700) + sone
}

export function utmNavn(epsg: number): string {
  if (epsg >= 25828 && epsg <= 25838) return `ETRS89 / UTM sone ${epsg - 25800}N`
  if (epsg >= 32701) return `WGS 84 / UTM sone ${epsg - 32700}S`
  return `WGS 84 / UTM sone ${epsg - 32600}N`
}

/**
 * Georefererer et kartbilde ut fra punkter pekt ut i bildet og i terrenget.
 *
 * Regnestykket er en Helmert-transform fra piksler til UTM-meter: flytting,
 * dreining og én felles skala. Bildet forutsettes altså å være et rett bilde
 * av kartet — et skann som er strukket ulikt i de to retningene, eller et
 * fotografi tatt på skrå, gir et avvik som ikke lar seg peke bort.
 *
 * At det regnes i UTM og ikke i lengde- og breddegrader er det som gjør at
 * resultatet kan skrives som en `MapCrs`: en Helmert-transform i
 * projeksjonsplanet er nøyaktig det referansepunkt, målestokk og grivasjon
 * beskriver.
 */
export function georefererRaster(
  punkter: Rasterpunkt[],
  størrelse: { bredde: number; høyde: number },
  målestokk: number,
  /**
   * Bildets oppløsning, når den er gitt av en løypefil. Purple Pen legger et
   * bildekart med nedre venstre hjørne i origo og 25,4/dpi millimeter per
   * piksel — samme oppsett som her — og postene står i de millimeterne. Da
   * er skalaen kjent, og punktene bestemmer bare dreining og plass.
   */
  dpi?: number,
): Rasterplassering {
  if (punkter.length < 2) {
    throw new Error('Trenger minst to punkter for å plassere kartet.')
  }
  if (!(målestokk > 0)) throw new Error('Kartet mangler målestokk.')

  const midtLat = punkter.reduce((s, p) => s + p.lat, 0) / punkter.length
  const midtLon = punkter.reduce((s, p) => s + p.lon, 0) / punkter.length
  const epsg = utmEpsg(midtLat, midtLon)

  // Bildets y-akse peker nedover, kartets oppover.
  if (dpi !== undefined && !(dpi > 0)) throw new Error('Kartbildet mangler oppløsning.')
  const { a, b, tx, ty, rmse } = helmert(
    punkter.map((p) => ({ x: p.px, y: størrelse.høyde - p.py })),
    punkter.map((p) => wgs84TilProjeksjon(epsg, p.lat, p.lon)),
    dpi ? (25.4 / dpi) * (målestokk / 1000) : undefined,
  )

  const meterPerPiksel = Math.hypot(a, b)
  const mmPerPiksel = (meterPerPiksel * 1000) / målestokk
  const b_mm = størrelse.bredde * mmPerPiksel
  const h_mm = størrelse.høyde * mmPerPiksel

  return {
    bredde: størrelse.bredde,
    høyde: størrelse.høyde,
    ramme: {
      easting: tx,
      northing: ty,
      scale: målestokk,
      code: epsg,
      name: utmNavn(epsg),
      // Helmert-transformen dreier med positiv vinkel, grivasjonen med negativ.
      // Se `papirDreining` i lib/geo.ts.
      grivation: (-Math.atan2(b, a) * 180) / Math.PI,
    },
    hjørner: [
      { x: 0, y: h_mm },
      { x: b_mm, y: h_mm },
      { x: b_mm, y: 0 },
      { x: 0, y: 0 },
    ],
    punkter,
    avvikM: rmse,
  }
}

/**
 * Georefererer et kartbilde ut fra world-fila som fulgte med det.
 *
 * World-fila fører hver piksel til `epsg`-koordinater, så ingen punkter må
 * pekes ut. Ramma får samme form som `georefererRaster` gir: origo i bildets
 * nedre venstre hjørne, målestokken brukeren oppgir og grivasjonen bildets
 * kolonner står i. Hjørnene regnes gjennom world-fila selv, så et bilde med
 * ulik pikselstørrelse på leddene, eller skjevt, havner også der fila sier —
 * hjørnene er et parallellogram (se `pikselTilMm`).
 *
 * `dpi` er oppløsningen en løypefil har lagt bildet inn med (se
 * `georefererRaster`): da er millimeteren gitt, og målestokken i ramma blir
 * den world-fila og oppløsningen gir sammen.
 */
export function plasserMedWorldfil(
  world: Worldtall,
  størrelse: { bredde: number; høyde: number },
  målestokk: number,
  epsg: number,
  dpi?: number,
): Rasterplassering {
  if (!projDefinition(epsg)) throw new Error(`Koordinatsystemet EPSG:${epsg} støttes ikke.`)
  if (!(målestokk > 0)) throw new Error('Kartet mangler målestokk.')
  if (dpi !== undefined && !(dpi > 0)) throw new Error('Kartbildet mangler oppløsning.')
  const [A, D, B, E, C, F] = world
  // Bildets rader går nedover og nord oppover: et bilde som ikke er speilet,
  // har negativ determinant.
  if (!(A * E - B * D < 0)) {
    throw new Error('World-fila snur kartbildet speilvendt. Er det riktig fil?')
  }
  const meterPerKolonne = Math.hypot(A, D)
  const meterPerRad = Math.hypot(B, E)
  // Et orienteringskart har fra noen centimeter til noen meter per piksel.
  // En world-fil i lengde- og breddegrader har tusendeler av en grad.
  if (!(meterPerKolonne >= 0.01 && meterPerKolonne <= 100 && meterPerRad >= 0.01 && meterPerRad <= 100)) {
    throw new Error(
      'Pikslene i world-fila er ikke i meter. Bare world-filer i UTM kan brukes; ellers peker du ut kartet i et flyfoto.',
    )
  }
  // Fra et sted i bildet, i piksler fra øvre venstre hjørne (ikke midten av
  // pikselen), til projeksjonens meter.
  const iProjeksjon = (u: number, v: number): [number, number] => [
    A * (u - 0.5) + B * (v - 0.5) + C,
    D * (u - 0.5) + E * (v - 0.5) + F,
  ]
  const [easting, northing] = iProjeksjon(0, størrelse.høyde)
  const ramme = {
    easting,
    northing,
    scale: dpi ? (meterPerKolonne * 1000) / (25.4 / dpi) : målestokk,
    code: epsg,
    name: utmNavn(epsg),
    // Kolonnene peker langs kartets x-akse, og grivasjonen har motsatt
    // fortegn av dreiningen (se `georefererRaster`).
    grivation: (-Math.atan2(D, A) * 180) / Math.PI,
  }
  const mm = (u: number, v: number): Punkt => {
    const [e, n] = iProjeksjon(u, v)
    const [x, y] = worldToMm(e, n, ramme)
    return { x, y }
  }
  const { bredde, høyde } = størrelse
  const plassering: Rasterplassering = {
    bredde,
    høyde,
    ramme,
    hjørner: [mm(0, 0), mm(bredde, 0), mm(bredde, høyde), mm(0, høyde)],
    punkter: [],
    avvikM: 0,
  }
  const midt = pikselTilWgs84(plassering, bredde / 2, høyde / 2)
  if (!midt || !Number.isFinite(midt.lat) || !Number.isFinite(midt.lon) || Math.abs(midt.lat) > 84) {
    throw new Error('World-fila legger kartet utenfor kartet over verden. Er koordinatsystemet riktig?')
  }
  return plassering
}

/**
 * Georefererer et kartbilde ut fra hjørnene i WGS84 (`[lat, lon]`), slik et
 * kartarkiv utenfor appen gir dem med en engangsløype på eget kart
 * (lib/engangsloype.ts). Hjørnene er bildets ytterkanter: øverst til venstre,
 * øverst til høyre og nederst til venstre spenner ut bildet. De regnes om til
 * UTM-sona midt i kartet og blir en world-fil, så resten er som
 * `plasserMedWorldfil`.
 */
export function plasserMedHjørner(
  hjørner: { nw: [number, number]; ne: [number, number]; se: [number, number]; sw: [number, number] },
  størrelse: { bredde: number; høyde: number },
  målestokk: number,
): Rasterplassering {
  const { nw, ne, se, sw } = hjørner
  const epsg = utmEpsg((nw[0] + ne[0] + se[0] + sw[0]) / 4, (nw[1] + ne[1] + se[1] + sw[1]) / 4)
  const [x0, y0] = wgs84TilProjeksjon(epsg, nw[0], nw[1])
  const [xh, yh] = wgs84TilProjeksjon(epsg, ne[0], ne[1])
  const [xv, yv] = wgs84TilProjeksjon(epsg, sw[0], sw[1])
  const A = (xh - x0) / størrelse.bredde
  const D = (yh - y0) / størrelse.bredde
  const B = (xv - x0) / størrelse.høyde
  const E = (yv - y0) / størrelse.høyde
  // World-fila gir midten av pikselen øverst til venstre.
  return plasserMedWorldfil([A, D, B, E, x0 + (A + B) / 2, y0 + (D + E) / 2], størrelse, målestokk, epsg)
}

/**
 * Legger et kartbilde inn i en kartramme som alt finnes.
 *
 * Dette er kartbyttet: arrangementet har poster, og de står i kartmillimeter i
 * ramma til kartet som er i bruk. Et nytt bilde — en rettet utgave, et annet
 * utsnitt, en annen oppløsning — skal da ikke få sin egen ramme, for det ville
 * flyttet alle postene. I stedet regnes det ut hvor i den gamle ramma bildet
 * ligger, og postene blir stående der de sto i terrenget.
 *
 * `georef` er georefereringen som gjelder nå, med den justeringen den måtte
 * ha: det er den som sier hvor postene ligger i terrenget, og bildet skal
 * stemme med dem. `ramme` er kartramma uten justering, den kartet leses med.
 */
export function plasserIRamme(
  punkter: Rasterpunkt[],
  størrelse: { bredde: number; høyde: number },
  georef: Georef,
  ramme: MapCrs,
): Rasterplassering {
  if (punkter.length < 2) {
    throw new Error('Trenger minst to punkter for å plassere kartet.')
  }
  const { a, b, tx, ty, rmse } = helmert(
    punkter.map((p) => ({ x: p.px, y: størrelse.høyde - p.py })),
    punkter.map((p) => wgs84ToMm(georef, p.lat, p.lon)),
  )
  const mm = (u: number, v: number): Punkt => ({
    x: a * u - b * v + tx,
    y: b * u + a * v + ty,
  })
  return {
    bredde: størrelse.bredde,
    høyde: størrelse.høyde,
    ramme: {
      easting: ramme.easting,
      northing: ramme.northing,
      scale: ramme.scale,
      code: ramme.code ?? 0,
      name: ramme.name ?? '',
      grivation: Number.isFinite(Number(ramme.grivation)) ? Number(ramme.grivation) : 0,
    },
    hjørner: [
      mm(0, størrelse.høyde),
      mm(størrelse.bredde, størrelse.høyde),
      mm(størrelse.bredde, 0),
      mm(0, 0),
    ],
    punkter,
    // Avviket kommer ut i kartmillimeter, og en millimeter er målestokken i meter.
    avvikM: (rmse * ramme.scale) / 1000,
  }
}

/**
 * En plassering til bruk før bildet er georeferert: én piksel er én meter, på
 * et sted som ikke finnes. Den er bare til for å kunne vise bildet mens
 * punktene pekes ut, og skal aldri lagres.
 */
export function foreløpigPlassering(størrelse: {
  bredde: number
  høyde: number
}): Rasterplassering {
  return {
    ...størrelse,
    ramme: { easting: 0, northing: 0, scale: 1000, code: 0, name: '', grivation: 0 },
    hjørner: [
      { x: 0, y: størrelse.høyde },
      { x: størrelse.bredde, y: størrelse.høyde },
      { x: størrelse.bredde, y: 0 },
      { x: 0, y: 0 },
    ],
    punkter: [],
    avvikM: 0,
  }
}

/** Et sted i bildet, i piksler fra øvre venstre hjørne, som kartmillimeter. */
export function pikselTilMm(pl: Rasterplassering, px: number, py: number): Punkt {
  const [vt, ht, , vb] = pl.hjørner
  const u = px / pl.bredde
  const v = py / pl.høyde
  return {
    x: vt.x + (ht.x - vt.x) * u + (vb.x - vt.x) * v,
    y: vt.y + (ht.y - vt.y) * u + (vb.y - vt.y) * v,
  }
}

/** Motsatt vei av `pikselTilMm`. */
export function mmTilPiksel(pl: Rasterplassering, x: number, y: number): { px: number; py: number } {
  const [vt, ht, , vb] = pl.hjørner
  // Hjørnene spenner ut et parallellogram, og et punkt i det er en sum av de
  // to sidekantene. To likninger med to ukjente.
  const ux = ht.x - vt.x
  const uy = ht.y - vt.y
  const vx = vb.x - vt.x
  const vy = vb.y - vt.y
  const det = ux * vy - uy * vx
  if (det === 0) return { px: 0, py: 0 }
  const dx = x - vt.x
  const dy = y - vt.y
  return {
    px: ((dx * vy - dy * vx) / det) * pl.bredde,
    py: ((ux * dy - uy * dx) / det) * pl.høyde,
  }
}

/** Oppløsningen bildet får med denne plasseringen, i piksler per tomme på papiret. */
export function rasterDpi(pl: Rasterplassering): number {
  const [vt, ht] = pl.hjørner
  const breddeMm = Math.hypot(ht.x - vt.x, ht.y - vt.y)
  return breddeMm > 0 ? (pl.bredde / breddeMm) * 25.4 : 0
}

/**
 * Hvor langt hvert punkt havner fra der det ble pekt ut i terrenget, i meter.
 *
 * `gjeldende` er georefereringen bildet er lagt inn etter, når det er lagt inn
 * i en ramme som alt fantes. Ellers er det bildets egen ramme som gjelder.
 */
export function punktavvikM(pl: Rasterplassering, gjeldende?: Georef | null): number[] {
  const georef = gjeldende ?? georefFromMap(pl.ramme)
  if (!georef) return pl.punkter.map(() => NaN)
  return pl.punkter.map((p) => {
    const mm = pikselTilMm(pl, p.px, p.py)
    const der = mmToWgs84(georef, mm.x, mm.y)
    return haversineM(der.lat, der.lon, p.lat, p.lon)
  })
}

/** Hvor i terrenget et sted i bildet ligger. */
export function pikselTilWgs84(
  pl: Rasterplassering,
  px: number,
  py: number,
  gjeldende?: Georef | null,
): { lat: number; lon: number } | null {
  const georef = gjeldende ?? georefFromMap(pl.ramme)
  if (!georef) return null
  const mm = pikselTilMm(pl, px, py)
  return mmToWgs84(georef, mm.x, mm.y)
}

/** Meter i terrenget per piksel i bildet. */
export function meterPerPiksel(pl: Rasterplassering): number {
  return (25.4 / rasterDpi(pl)) * (pl.ramme.scale / 1000)
}

/**
 * Hvor stor del av bildets diagonal punktene spenner over, fra 0 til 1.
 * Se `MIN_SPREDNING`.
 */
export function punktspredning(
  punkter: Rasterpunkt[],
  størrelse: { bredde: number; høyde: number },
): number {
  let størst = 0
  for (let i = 0; i < punkter.length; i++) {
    for (let j = i + 1; j < punkter.length; j++) {
      størst = Math.max(
        størst,
        Math.hypot(punkter[i].px - punkter[j].px, punkter[i].py - punkter[j].py),
      )
    }
  }
  return størst / Math.hypot(størrelse.bredde, størrelse.høyde)
}

// ---------------------------------------------------------------------------
// Lesing av bildet til noe kartet kan tegne
// ---------------------------------------------------------------------------

/**
 * Den største siden et bilde kan ha før det deles opp.
 *
 * Å dele opp allerede over 2048 px gjør at store bildekart kan lastes inn
 * stykkevis etter synsfeltet (`kobleKartdeler`), slik at bare rutene på skjermen
 * opptar GPU-minne.
 */
const MAKS_SIDE = 2048

/** Siden på rutene et stort bilde deles i. */
const RUTE = 1536

/**
 * Så mange piksler holder appen på i alt.
 *
 * Hver piksel er fire byte i grafikkminnet, så dette er vel hundre megabyte.
 * Mer enn det, og en telefon tar fra fanen grafikkminnet. Et større bilde
 * skaleres ned — på skjerm er det uansett ingen som ser forskjell.
 */
const MAKS_PIKSLER = 28e6

/** Bildets størrelse i piksler. */
export async function bildestørrelse(
  buffer: ArrayBuffer,
  format: Rasterformat,
): Promise<{ bredde: number; høyde: number }> {
  let bilde: ImageBitmap
  try {
    bilde = await createImageBitmap(new Blob([buffer], { type: format }))
  } catch {
    throw new Error('Klarte ikke å lese bildet. Er fila skadet, eller for stor for enheten?')
  }
  const størrelse = { bredde: bilde.width, høyde: bilde.height }
  bilde.close()
  return størrelse
}

/** Rutene et bilde deles i: utsnittet i bildet, og størrelsen ruta tegnes i. */
export function ruteinndeling(
  bredde: number,
  høyde: number,
): { sx: number; sy: number; sb: number; sh: number; b: number; h: number }[] {
  const skala = Math.min(1, Math.sqrt(MAKS_PIKSLER / (bredde * høyde)))
  // Rutene måles i bildets egne piksler, så store at de blir `RUTE` etter
  // nedskalering.
  const side = Math.floor(RUTE / skala)
  const ruter = []
  for (let sy = 0; sy < høyde; sy += side) {
    for (let sx = 0; sx < bredde; sx += side) {
      const sb = Math.min(side, bredde - sx)
      const sh = Math.min(side, høyde - sy)
      ruter.push({
        sx,
        sy,
        sb,
        sh,
        b: Math.max(1, Math.round(sb * skala)),
        h: Math.max(1, Math.round(sh * skala)),
      })
    }
  }
  return ruter
}

/**
 * Leser et kartbilde til samme form som et OCAD-kart leses til.
 *
 * Et bilde som er lite nok, vises som det er. Et stort deles i ruter som hver
 * for seg får plass i en tekstur, og skaleres ned om det i alt er for mange
 * piksler.
 */
export async function lastRasterkart(
  buffer: ArrayBuffer,
  plassering: Rasterplassering,
): Promise<OcadMapResult> {
  const format = rasterformat(buffer)
  if (!format) throw new Error('Kartet er hverken PNG eller JPEG.')
  const crs: MapCrs = plassering.ramme
  const original = new Blob([buffer], { type: format })
  const { bredde, høyde } = plassering

  const hjørne = (px: number, py: number): [number, number] => {
    const mm = pikselTilMm(plassering, px, py)
    return mmToSynth(mm.x, mm.y, crs)
  }
  const hjørnene = (sx: number, sy: number, sb: number, sh: number): Kartbilde['hjørner'] => [
    hjørne(sx, sy),
    hjørne(sx + sb, sy),
    hjørne(sx + sb, sy + sh),
    hjørne(sx, sy + sh),
  ]

  let bilder: Kartbilde[]
  if (bredde <= MAKS_SIDE && høyde <= MAKS_SIDE) {
    bilder = [{ blob: original, hjørner: hjørnene(0, 0, bredde, høyde) }]
  } else {
    let kilde: ImageBitmap
    try {
      kilde = await createImageBitmap(original)
    } catch {
      throw new Error('Klarte ikke å lese kartbildet. Det kan være for stort for enheten.')
    }
    bilder = []
    try {
      for (const r of ruteinndeling(bredde, høyde)) {
        bilder.push({
          blob: await tegnRute(kilde, r, format),
          hjørner: hjørnene(r.sx, r.sy, r.sb, r.sh),
        })
      }
    } finally {
      kilde.close()
    }
  }

  const alle = hjørnene(0, 0, bredde, høyde)
  const lengder = alle.map((h) => h[0])
  const bredder = alle.map((h) => h[1])
  return {
    data: new Blob(['{"type":"FeatureCollection","features":[]}'], {
      type: 'application/json',
    }),
    style: [],
    crs,
    bounds: [
      Math.min(...lengder),
      Math.min(...bredder),
      Math.max(...lengder),
      Math.max(...bredder),
    ],
    objectCount: 0,
    keptCount: 0,
    bilder,
  }
}

async function tegnRute(
  kilde: ImageBitmap,
  r: { sx: number; sy: number; sb: number; sh: number; b: number; h: number },
  format: Rasterformat,
): Promise<Blob> {
  // Bevar JPEG for JPEG-kart: å omkode til PNG blåser opp ruter 5–10× i RAM.
  const kvalitet = format === 'image/jpeg' ? 0.92 : undefined
  if (typeof OffscreenCanvas !== 'undefined') {
    const lerret = new OffscreenCanvas(r.b, r.h)
    const ctx = lerret.getContext('2d')
    if (!ctx) throw new Error('Klarte ikke å tegne kartbildet.')
    ctx.drawImage(kilde, r.sx, r.sy, r.sb, r.sh, 0, 0, r.b, r.h)
    try {
      return await lerret.convertToBlob({ type: format, quality: kvalitet })
    } finally {
      // Frigi bakgrunnsbufferet med en gang (særlig viktig på Safari/WebKit).
      lerret.width = 0
      lerret.height = 0
    }
  }
  const lerret = document.createElement('canvas')
  lerret.width = r.b
  lerret.height = r.h
  const ctx = lerret.getContext('2d')
  if (!ctx) throw new Error('Klarte ikke å tegne kartbildet.')
  ctx.drawImage(kilde, r.sx, r.sy, r.sb, r.sh, 0, 0, r.b, r.h)
  try {
    return await new Promise<Blob>((resolve, reject) =>
      lerret.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Klarte ikke å tegne kartbildet.'))),
        format,
        kvalitet,
      ),
    )
  } finally {
    lerret.width = 0
    lerret.height = 0
  }
}
