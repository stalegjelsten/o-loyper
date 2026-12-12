import { mmToWorld } from './geo'
import type { Georef } from './types'

/**
 * Kartet som et georeferert bilde: PNG eller JPEG med world-fil.
 *
 * En world-fil (.pgw til PNG, .jgw til JPEG) er seks tall som fører en
 * piksel i bildet til koordinater i kartets projeksjon: QGIS, ArcGIS, GDAL,
 * OCAD og OpenOrienteering Mapper legger da bildet rett på plass. Den sier
 * ikke selv hvilken projeksjon det er; det gjør .prj-fila ved siden av.
 *
 * Fra kartmillimeter til UTM er veien affin for begge slag georeferering —
 * kartfilas eget koordinatsystem er referansepunkt, målestokk og grivasjon,
 * og en kalibrering er en Helmert-transform i UTM-sonen. Bildet tegnes derfor
 * rett fra kartet, uten å vris, og grivasjonen står i world-filas
 * dreiningsledd. Det gir et skarpere bilde enn å tegne det om nord–sør.
 *
 * Modulen er ren: bildet tegnes i utskriftsarbeideren.
 */

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/** Oppløsningene som kan velges, i punkter per tomme på papirkartet. */
export const BILDE_DPI = [150, 300] as const

/**
 * Største bilde i piksler. Safari på iPhone gir opp et lerret over
 * 16,7 megapiksler, og PNG-kodingen trenger en kopi.
 */
export const MAKS_BILDE_PIKSLER = 12_000_000

/** Største side, i piksler. Flere nettlesere tar ikke lerret over 16 384. */
export const MAKS_BILDE_SIDE = 16_000

/**
 * Fra kartmillimeter til projeksjonens meter, `[a, b, c, d, e, f]`:
 * `øst = a·x + c·y + e`, `nord = b·x + d·y + f`.
 */
export type Affin = [number, number, number, number, number, number]

/**
 * Den affine veien fra kartmillimeter til UTM, og EPSG-koden den går til.
 * Null for en gammel kalibrering i lokale meter, som ikke har noen projeksjon
 * å skrive i world-fila.
 */
export function tilProjeksjon(georef: Georef): { epsg: number; affin: Affin } | null {
  if (georef.kind === 'projeksjon') {
    // Gjennom `mmToWorld` selv, så bildet havner der bakgrunnskartet og
    // postene havner. Den er affin, så tre punkter bestemmer den.
    const [e, f] = mmToWorld(0, 0, georef)
    const [ex, fx] = mmToWorld(1, 0, georef)
    const [ey, fy] = mmToWorld(0, 1, georef)
    return { epsg: georef.epsg, affin: [ex - e, fx - f, ey - e, fy - f, e, f] }
  }
  if (georef.epsg === undefined) return null
  // Se `mmToWgs84`: øst = a·x − b·y + tx, nord = b·x + a·y + ty.
  return { epsg: georef.epsg, affin: [georef.a, georef.b, -georef.b, georef.a, georef.tx, georef.ty] }
}

/** Bildets størrelse og piksler per kartmillimeter, for en oppløsning. */
export function bildestørrelse(
  område: Boks,
  dpi: number,
  maks = { piksler: MAKS_BILDE_PIKSLER, side: MAKS_BILDE_SIDE },
): { skala: number; bredde: number; høyde: number; nedskalert: boolean } | null {
  const b = område.maxX - område.minX
  const h = område.maxY - område.minY
  if (!(b > 0) || !(h > 0)) return null
  let skala = dpi / 25.4
  const tak = Math.min(Math.sqrt(maks.piksler / (b * h)), maks.side / b, maks.side / h)
  const nedskalert = skala > tak
  if (nedskalert) skala = tak
  return {
    skala,
    bredde: Math.max(1, Math.floor(b * skala)),
    høyde: Math.max(1, Math.floor(h * skala)),
    nedskalert,
  }
}

/**
 * World-fila til et bilde av `område` med `skala` piksler per kartmillimeter,
 * tegnet med øvre venstre hjørne i (minX, maxY), slik `tilLerret` gjør.
 *
 * Linjene er A, D, B, E, C, F: endringen i øst og nord per kolonne, så per
 * rad, og midten av øvre venstre piksel.
 */
export function worldfil(affin: Affin, område: Pick<Boks, 'minX' | 'maxY'>, skala: number): string {
  const [a, b, c, d, e, f] = affin
  // Piksel (kol, rad) -> kartmm: x = minX + kol/s, y = maxY − rad/s.
  const s = 1 / skala
  const x0 = område.minX + s / 2
  const y0 = område.maxY - s / 2
  const linjer = [
    a * s, // A: øst per kolonne
    b * s, // D: nord per kolonne
    -c * s, // B: øst per rad
    -d * s, // E: nord per rad
    a * x0 + c * y0 + e, // C
    b * x0 + d * y0 + f, // F
  ]
  return linjer.map((v) => formater(v)).join('\r\n') + '\r\n'
}

function formater(v: number): string {
  // Ti desimaler holder for både en piksel på centimeteren og UTM i
  // millioner; -0 skrives som 0.
  return (Object.is(v, -0) ? 0 : v).toFixed(10).replace(/\.?0+$/, '') || '0'
}

/**
 * .prj-fila: koordinatsystemet som WKT, slik ESRI skriver det. Bare
 * UTM-sonene appen kan regne i (se `projDefinition`); null ellers.
 */
export function prjFil(epsg: number): string | null {
  let sone: number
  let etrs = false
  let sør = false
  if (epsg >= 25828 && epsg <= 25838) {
    sone = epsg - 25800
    etrs = true
  } else if (epsg >= 32601 && epsg <= 32660) {
    sone = epsg - 32600
  } else if (epsg >= 32701 && epsg <= 32760) {
    sone = epsg - 32700
    sør = true
  } else {
    return null
  }
  const geo = etrs
    ? 'GEOGCS["GCS_ETRS_1989",DATUM["D_ETRS_1989",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
    : 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
  const navn = `${etrs ? 'ETRS_1989' : 'WGS_1984'}_UTM_Zone_${sone}${sør ? 'S' : 'N'}`
  return (
    `PROJCS["${navn}",${geo},PROJECTION["Transverse_Mercator"],` +
    `PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",${sør ? '10000000.0' : '0.0'}],` +
    `PARAMETER["Central_Meridian",${sone * 6 - 183}.0],PARAMETER["Scale_Factor",0.9996],` +
    `PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]`
  )
}

/** Filnavnet til bildet, uten endelse. */
export function bildeFilnavn(tittel: string): string {
  const navn = tittel.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim()
  return navn || 'o-kart'
}

/** Endelsen til world-fila: .pgw til PNG, .jgw til JPEG. */
export function worldEndelse(format: 'png' | 'jpeg'): string {
  return format === 'png' ? '.pgw' : '.jgw'
}

/** Det utskriften lagres som: PDF, eller et bilde per ark. */
export type Filformat = 'pdf' | 'png' | 'jpeg'

export const FORMATNAVN: Record<Filformat, string> = { pdf: 'PDF', png: 'PNG', jpeg: 'JPEG' }

const FILFORMAT_NØKKEL = 'loypelegging.filformat'

/** Formatet som ble valgt sist på denne enheten, eller PDF. */
export function lesFilformat(): Filformat {
  try {
    const v = localStorage.getItem(FILFORMAT_NØKKEL)
    return v === 'png' || v === 'jpeg' ? v : 'pdf'
  } catch {
    return 'pdf'
  }
}

/** Husker formatet. Går det ikke — privat vindu, full lagring — glemmes det bare. */
export function huskFilformat(f: Filformat): void {
  try {
    localStorage.setItem(FILFORMAT_NØKKEL, f)
  } catch {
    // Valget er en bekvemmelighet.
  }
}

/*
 * Inn i appen: et kartbilde med world-fil
 * ---------------------------------------
 * Har kartbildet world-fil (og helst .prj) ved siden av seg, vet appen hvor
 * det ligger uten at noen peker ut steder i et flyfoto. Se
 * `plasserMedWorldfil` i lib/rasterkart.ts.
 */

/**
 * World-filas seks tall i rekkefølgen de står: A, D, B, E, C, F. Fra en
 * piksel (kol, rad), regnet til midten av pikselen:
 * `øst = A·kol + B·rad + C`, `nord = D·kol + E·rad + F`.
 */
export type Worldtall = [number, number, number, number, number, number]

/** Endelsene en world-fil kan ha: .pgw, .jgw, .wld, og de lange .pngw/.jpgw. */
export function erWorldfilnavn(navn: string): boolean {
  return /\.(pgw|pngw|jgw|jpgw|jpegw|wld)$/i.test(navn)
}

export function erPrjnavn(navn: string): boolean {
  return /\.prj$/i.test(navn)
}

/**
 * Filnavnet uten endelse, og uten bildets endelse når den er tatt med
 * («kart.png.wld» → «kart»), i små bokstaver. To filer hører sammen når
 * stammen er den samme.
 */
export function filstamme(navn: string): string {
  const uten = navn.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '')
  return uten.replace(/\.(png|jpe?g)$/i, '').toLowerCase()
}

/**
 * Leser world-fila: seks tall, ett per linje. Null når det ikke er det, eller
 * når den ikke kan føre bildet noe sted (ingen utstrekning, eller tallene
 * ligger på en linje).
 */
export function lesWorldfil(tekst: string): Worldtall | null {
  const ord = tekst.trim().split(/\s+/)
  if (ord.length !== 6) return null
  // Desimalkomma forekommer fra programmer med norsk tallformat.
  const tall = ord.map((o) => Number(o.replace(',', '.')))
  if (!tall.every(Number.isFinite)) return null
  const [A, D, B, E] = tall
  if (A * E - B * D === 0) return null
  return tall as Worldtall
}

/**
 * EPSG-koden til koordinatsystemet i en .prj-fil, når det er en UTM-sone appen
 * kan regne i (se `prjFil`). Null for alt annet — NTM, NGO1948, lengde og
 * bredde — og for en fil som ikke er WKT.
 */
export function epsgFraPrj(tekst: string): number | null {
  const wkt = tekst.trim()
  if (!/^(PROJCS|PROJCRS)\s*\[/i.test(wkt)) return null
  // Koden til selve projeksjonen står sist: datum og ellipsoide har sine
  // egne AUTHORITY-ledd lenger inne.
  const koder = [...wkt.matchAll(/(?:AUTHORITY|ID)\s*\[\s*"EPSG"\s*,\s*"?(\d+)"?\s*\]/gi)]
  const sist = koder.at(-1)
  if (sist) {
    const kode = Number(sist[1])
    if (prjFil(kode)) return kode
  }
  const navn = /^PROJ(?:CS|CRS)\s*\[\s*"([^"]*)"/i.exec(wkt)?.[1] ?? ''
  const sone = /UTM[\s_]*(?:zone|sone)?[\s_]*(\d{1,2})\s*([NS])?\b/i.exec(navn)
  if (!sone) return null
  const nr = Number(sone[1])
  if (nr < 1 || nr > 60) return null
  const sør = sone[2]?.toUpperCase() === 'S' || /south/i.test(navn)
  const etrs = /ETRS|EUREF/i.test(wkt)
  if (etrs && !sør && nr >= 28 && nr <= 38) return 25800 + nr
  if (/WGS[\s_]*(?:19)?84/i.test(wkt) || etrs) return (sør ? 32700 : 32600) + nr
  return null
}
