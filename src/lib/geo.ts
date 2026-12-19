import proj4 from 'proj4'
import type {
  CalibratedGeoref,
  CalibrationPoint,
  Georef,
  Justering,
  ProjectedGeoref,
} from './types'

/**
 * Koordinatsystemer i appen
 * -------------------------
 * Orienteringskart er sjelden georeferert — Vestheiene-kartet har for eksempel
 * bare et lokalt system. Vi holder derfor kartet i sitt eget rom og kobler det
 * til virkeligheten kun der det trengs (GPS-markør, navigasjon).
 *
 *  1. «mm»    – kartkoordinater i millimeter, slik løypefila oppgir dem.
 *  2. «world» – ocad2geojson sin utgang: meter i kartets lokale system.
 *  3. «synth» – syntetisk lengde-/breddegrad som MapLibre tegner i. Kartet
 *               plasseres på en fast, oppdiktet posisjon; skalaen er valgt så
 *               én world-meter tilsvarer én ekte meter, slik at målestokk og
 *               avstandsmåling i kartet blir riktige.
 *  4. «wgs84» – ekte GPS-posisjon. Kobles til «mm» gjennom Georef.
 *
 * Konsekvensen av (3) er at kartet ikke kan legges oppå et bakgrunnskart som
 * OSM eller flyfoto. Til gjengjeld slipper vi å reprojisere titusenvis av
 * kartobjekter hver gang kalibreringen endres.
 */

/** Ankeret for det syntetiske rommet. Vilkårlig valgt, men fast. */
const SYNTH_LAT0 = 58.15
const SYNTH_LON0 = 8.0

/** Meter per breddegrad, og per lengdegrad ved en gitt bredde. */
const M_PER_DEG_LAT = 110574
const mPerDegLon = (lat: number) =>
  111320 * Math.cos((lat * Math.PI) / 180)

const SYNTH_M_PER_DEG_LON = mPerDegLon(SYNTH_LAT0)

/**
 * Kartets lokale meter -> den syntetiske posisjonen MapLibre tegner i.
 *
 * Kartets referansepunkt trekkes fra først. Uten det ville et georeferert
 * UTM-kart med nordverdi rundt 6,4 millioner meter havnet langt utenfor
 * klodens breddegrader, og kartet ville nektet å åpne seg i det hele tatt.
 */
export function worldToSynth(
  x: number,
  y: number,
  crs: MapCrs,
): [number, number] {
  return [
    SYNTH_LON0 + (x - crs.easting) / SYNTH_M_PER_DEG_LON,
    SYNTH_LAT0 + (y - crs.northing) / M_PER_DEG_LAT,
  ]
}

/** Motsatt vei av worldToSynth. */
export function synthToWorld(
  lon: number,
  lat: number,
  crs: MapCrs,
): [number, number] {
  return [
    (lon - SYNTH_LON0) * SYNTH_M_PER_DEG_LON + crs.easting,
    (lat - SYNTH_LAT0) * M_PER_DEG_LAT + crs.northing,
  ]
}

/**
 * Zoomnivået det syntetiske rommet må stå i for å vise terrenget i samme
 * målestokk som et ekte webmercator-kart viser det i `zoom` på breddegrad
 * `lat`.
 *
 * Webmercator strekker seg mot polene, så det samme zoomnivået dekker mindre
 * terreng lengst nord. Kartutsnittet i kalibreringsdialogen ligger i det
 * syntetiske rommet, altså på en fast breddegrad, og ville ellers stått i en
 * annen målestokk enn flyfotoet ved siden av — og to bilder i ulik målestokk er
 * nettopp det man ikke kan sammenligne former i.
 */
export function synthZoomFor(zoom: number, lat: number): number {
  const trygg = Math.max(-85, Math.min(85, lat))
  const forhold =
    Math.cos((SYNTH_LAT0 * Math.PI) / 180) / Math.cos((trygg * Math.PI) / 180)
  return zoom + Math.log2(forhold)
}

/**
 * Skjermpiksler (CSS) per millimeter på kartet i zoomnivå 0, for et kart i
 * målestokk 1 : `målestokk`. Dobles for hvert zoomnivå.
 *
 * MapLibre legger jorda ut på 512 · 2^zoom piksler rundt ekvator, og i det
 * syntetiske rommet er én lengdegrad `SYNTH_M_PER_DEG_LON` meter.
 */
export function pikslerPerKartmmVedZoom0(målestokk: number): number {
  return ((512 / 360) * (målestokk / 1000)) / SYNTH_M_PER_DEG_LON
}

/** Kartets koordinatsystem, slik ocad2geojson rapporterer det. */
export interface MapCrs {
  easting: number
  northing: number
  scale: number
  /** EPSG-kode. 0 eller null når kartet ikke er georeferert. */
  code?: number | null
  name?: string | null
  /**
   * Kartets dreining i forhold til rutenettet, i grader, med OCADs fortegn:
   * positivt når kartnord ligger øst for rutenettets nord. Se `papirDreining`.
   *
   * ocad2geojson oppgir den i radianer — bruk `mapCrsFraOcad` i lib/ocadGeoref
   * til å lese den, ikke feltet fra biblioteket direkte.
   */
  grivation?: number | null
}

/**
 * Dreiningen fra kartets papir til rutenettet, i radianer.
 *
 * Et orienteringskart tegnes med kartnord opp, og kartnord er sjelden det
 * samme som rutenettets nord. Grivasjonen er vinkelen mellom dem, så veien fra
 * papir til rutenett er en dreining med *negativ* grivasjon: står grivasjonen
 * på +4°, skal papirets loddrette akse peke 4° øst for rutenettets nord.
 *
 * Fortegnet er ikke noe vi står fritt til å velge. ocad2geojson dreier
 * kartobjektene nøyaktig slik når den projiserer dem (`ocad-reader/crs.js`,
 * `toProjectedCoord`), og bakgrunnskartet i appen er dens utgang. Regner vi
 * løypene om på en annen måte, står de skjevt i forhold til kartbildet, og
 * avviket vokser med avstanden fra referansepunktet: én grad er 17 meter per
 * kilometer, så en post 1,5 km ute på et kart med 4° grivasjon bommer med 100.
 *
 * Kart uten grivasjon i fila gir NaN fra biblioteket, ikke null, så det holder
 * ikke å se etter null og undefined.
 */
function papirDreining(grivation: number | null | undefined): number {
  const grader = Number(grivation)
  return Number.isFinite(grader) ? (-grader * Math.PI) / 180 : 0
}

/** Dreier et punkt om origo. */
function drei(x: number, y: number, t: number): [number, number] {
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  return [x * cos - y * sin, x * sin + y * cos]
}

/**
 * Millimeter på kartet -> kartets lokale meter.
 *
 * Er kartfila georeferert, er «lokale meter» projeksjonens egne meter. Det er
 * derfor denne funksjonen også er veien fra kartmillimeter til UTM lenger nede
 * i fila: postene fra løypefila og strekene i bakgrunnskartet oppgis i det
 * samme papirsystemet, og skal havne på det samme stedet. To regnestykker for
 * den jobben er to regnestykker som kan bli ulike.
 */
export function mmToWorld(
  x: number,
  y: number,
  crs: MapCrs,
): [number, number] {
  const f = crs.scale / 1000
  const [rx, ry] = drei(x, y, papirDreining(crs.grivation))
  return [rx * f + crs.easting, ry * f + crs.northing]
}

/** Kartets lokale meter -> millimeter på kartet. */
export function worldToMm(
  x: number,
  y: number,
  crs: MapCrs,
): [number, number] {
  const f = crs.scale / 1000
  return drei(
    (x - crs.easting) / f,
    (y - crs.northing) / f,
    -papirDreining(crs.grivation),
  )
}

/**
 * Den omsluttende boksen i kartets meter for et rektangel i kartmillimeter.
 *
 * Alle fire hjørnene regnes om, ikke bare to motstående: `mmToWorld` dreier
 * med grivasjonen, og et dreid rektangel stikker ut forbi diagonalen sin. Med
 * bare to hjørner blir boksen for trang i de to andre — på et kart med fire
 * graders grivasjon og et løypeområde på åtte kilometer ble postene der
 * klippet bort sammen med kartet rundt dem.
 */
export function mmBoksTilWorld(
  boks: { minX: number; minY: number; maxX: number; maxY: number },
  crs: MapCrs,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const hjørner = [
    mmToWorld(boks.minX, boks.minY, crs),
    mmToWorld(boks.minX, boks.maxY, crs),
    mmToWorld(boks.maxX, boks.minY, crs),
    mmToWorld(boks.maxX, boks.maxY, crs),
  ]
  const xs = hjørner.map((h) => h[0])
  const ys = hjørner.map((h) => h[1])
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}

/** Snarvei: millimeter rett til den syntetiske posisjonen. */
export function mmToSynth(
  x: number,
  y: number,
  crs: MapCrs,
): [number, number] {
  const [wx, wy] = mmToWorld(x, y, crs)
  return worldToSynth(wx, wy, crs)
}

/**
 * Hvilken vei kartarkets «opp» peker i det syntetiske rommet, i grader med
 * klokka fra rett opp — `bearing` MapLibre skal ha for at kartet står slik det
 * er tegnet og skrives ut, med nordlinjene loddrett.
 *
 * Det syntetiske rommet står etter rutenettet, mens orienteringskartet er
 * tegnet mot magnetisk nord: på et georeferert kart med grivasjon ville kartet
 * ellers stått dreid på skjermen, og arket med det. Måles gjennom `mmToSynth`,
 * så det er den samme dreiningen som plasserer alt annet.
 */
export function papirnord(crs: MapCrs): number {
  const [lon0, lat0] = mmToSynth(0, 0, crs)
  const [lon1, lat1] = mmToSynth(0, 1000, crs)
  const øst = (lon1 - lon0) * SYNTH_M_PER_DEG_LON
  const nord = (lat1 - lat0) * M_PER_DEG_LAT
  if (øst === 0 && nord === 0) return 0
  return (Math.atan2(øst, nord) * 180) / Math.PI
}

/** Snarvei: syntetisk posisjon rett til millimeter. */
export function synthToMm(
  lon: number,
  lat: number,
  crs: MapCrs,
): [number, number] {
  const [wx, wy] = synthToWorld(lon, lat, crs)
  return worldToMm(wx, wy, crs)
}

// ---------------------------------------------------------------------------
// Georeferering: kobling mellom kartmillimeter og ekte GPS-posisjon
// ---------------------------------------------------------------------------

/**
 * Transformen er en Helmert-transform (ensartet skala + rotasjon + flytting)
 * fra kartmillimeter til meter øst/nord i UTM-sonen punktene ligger i:
 *
 *   E = a·x − b·y + tx
 *   N = b·x + a·y + ty
 *
 * Fire ukjente, altså to kalibreringspunkter for en entydig løsning. Rotasjonen
 * er viktig i praksis: orienteringskart tegnes mot magnetisk nord, som i Norge
 * ligger noen grader unna geografisk nord.
 *
 * Planet må være målriktig — en meter øst like lang som en meter nord — for en
 * Helmert-transform har én målestokk for begge retninger. UTM er det, og det er
 * også der orienteringskartene er tegnet. Kalibreringer ble før regnet i lokale
 * meter rundt det første punktet, med ekvatorens meter per breddegrad og en
 * kuleformel for lengdegraden. På 58° nord ble nord da 0,7 % for kort og øst
 * 0,25 %, og forskjellen kunne ingen målestokk rette opp: tre hus pekt ut på
 * en halv meter nær fikk fire meters avvik, og kartet ble strukket like mye
 * feil ut mot kantene. Slike kalibreringer har ingen `epsg`, og regnes om fra
 * punktene sine når de leses, se `gjeldendeGeoref`.
 */

/** UTM-sonen (WGS 84) et punkt ligger i, som EPSG-kode. */
export function utmSone(lat: number, lon: number): number {
  const sone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1))
  return (lat >= 0 ? 32600 : 32700) + sone
}

/** Ankeret transformen regnes rundt: det første kalibreringspunktet. */
function anchorOf(points: CalibrationPoint[]) {
  return { lat: points[0].lat, lon: points[0].lon }
}

/** Ekte posisjon -> lokale meter øst/nord rundt ankeret. */
function toEnu(
  lat: number,
  lon: number,
  anchor: { lat: number; lon: number },
): [number, number] {
  return [
    (lon - anchor.lon) * mPerDegLon(anchor.lat),
    (lat - anchor.lat) * M_PER_DEG_LAT,
  ]
}

/** Lokale meter øst/nord -> ekte posisjon. */
function fromEnu(
  e: number,
  n: number,
  anchor: { lat: number; lon: number },
): { lat: number; lon: number } {
  return {
    lat: anchor.lat + n / M_PER_DEG_LAT,
    lon: anchor.lon + e / mPerDegLon(anchor.lat),
  }
}

/**
 * Beregner georefereringen fra kalibreringspunkter med minste kvadraters
 * metode. Med ett punkt finnes det ikke nok informasjon til å utlede
 * rotasjon og skala, så da antas kartets målestokk og at kartnord er
 * geografisk nord — bruk to punkter for et pålitelig resultat.
 */
export function fitGeoref(
  points: CalibrationPoint[],
  mapScale: number,
): CalibratedGeoref {
  if (points.length === 0) {
    throw new Error('Trenger minst ett kalibreringspunkt.')
  }
  const epsg = utmSone(points[0].lat, points[0].lon)
  const plan = points.map((p) => wgs84TilProjeksjon(epsg, p.lat, p.lon))

  if (points.length === 1) {
    // Skala mm -> meter gitt av målestokken, og kartnord i geografisk nord.
    // I UTM peker geografisk nord litt skjevt på rutenettet, så retningen
    // måles der punktet ligger.
    const s = mapScale / 1000
    const p = points[0]
    const [e0, n0] = plan[0]
    const [e1, n1] = wgs84TilProjeksjon(epsg, p.lat + 0.001, p.lon)
    const lengde = Math.hypot(e1 - e0, n1 - n0)
    // Kartnord (0, 1) skal føres til (−b, a), se transformen over.
    const a = (s * (n1 - n0)) / lengde
    const b = (-s * (e1 - e0)) / lengde
    return {
      kind: 'kalibrering',
      epsg,
      points,
      a,
      b,
      tx: e0 - (a * p.x - b * p.y),
      ty: n0 - (b * p.x + a * p.y),
      rmseM: NaN,
    }
  }

  const { a, b, tx, ty, rmse } = helmert(points, plan)
  return { kind: 'kalibrering', epsg, points, a, b, tx, ty, rmseM: rmse }
}

/**
 * En kalibrering lagret før den ble regnet i UTM, regnet på nytt fra
 * punktene sine — og justeringen lagt oppå igjen, om den har en. Andre
 * georefereringer kommer urørt tilbake.
 */
export function oppgraderKalibrering(georef: Georef, mapScale: number): Georef {
  const rent = utenJustering(georef)
  if (rent.kind !== 'kalibrering' || rent.epsg !== undefined) return georef
  if (rent.points.length === 0) return georef
  const ny = fitGeoref(rent.points, mapScale)
  const ankre = georef.justering?.ankre
  return ankre?.length ? justerGeoref(ny, ankre, mapScale) : ny
}

/**
 * Helmert-transformen som best fører punktene i `fra` over i punktene i `til`,
 * med minste kvadraters metode.
 *
 * Normallikningene har lukket form når begge settene sentreres om sitt eget
 * tyngdepunkt, så det trengs ingen matriseløser. Målpunktene er meter i et
 * plan — enten øst/nord rundt et anker, eller kartprojeksjonens egne
 * koordinater. Hvilket av dem det er, spiller ingen rolle her.
 *
 * Med `fastSkala` er skalaen gitt på forhånd, og bare dreining og flytting
 * tilpasses. Det er for et kart der man vet hvor stor en enhet er — da skal
 * ikke unøyaktig utpekte punkter få strekke det.
 */
export function helmert(
  fra: { x: number; y: number }[],
  til: [number, number][],
  fastSkala?: number,
): { a: number; b: number; tx: number; ty: number; rmse: number } {
  const n = fra.length
  const mx = fra.reduce((s, p) => s + p.x, 0) / n
  const my = fra.reduce((s, p) => s + p.y, 0) / n
  const me = til.reduce((s, v) => s + v[0], 0) / n
  const mn = til.reduce((s, v) => s + v[1], 0) / n

  let num1 = 0 // -> a
  let num2 = 0 // -> b
  let den = 0
  for (let i = 0; i < n; i++) {
    const dx = fra[i].x - mx
    const dy = fra[i].y - my
    const de = til[i][0] - me
    const dn = til[i][1] - mn
    num1 += dx * de + dy * dn
    num2 += dx * dn - dy * de
    den += dx * dx + dy * dy
  }
  if (den === 0) {
    throw new Error(
      'Punktene ligger på samme sted i kartet. Velg punkter med avstand mellom.',
    )
  }
  let a = num1 / den
  let b = num2 / den
  if (fastSkala !== undefined && (a !== 0 || b !== 0)) {
    // Samme dreining som den frie tilpasningen gir, men med skalaen som er gitt.
    const fri = Math.hypot(a, b)
    a = (a / fri) * fastSkala
    b = (b / fri) * fastSkala
  }
  if (a === 0 && b === 0) {
    // Ulike steder i kartet, samme sted i terrenget — typisk to punkter målt
    // inn uten å ha flyttet seg. Transformen ville lagt hele kartet i ett
    // punkt, og GPS-prikken i kartets origo.
    throw new Error(
      'Punktene ligger på samme sted i terrenget. Mål inn punkter med avstand mellom.',
    )
  }
  const tx = me - (a * mx - b * my)
  const ty = mn - (b * mx + a * my)

  // Restavvik som mål på hvor godt transformen sitter.
  let sq = 0
  for (let i = 0; i < n; i++) {
    const e = a * fra[i].x - b * fra[i].y + tx
    const nn = b * fra[i].x + a * fra[i].y + ty
    sq += (e - til[i][0]) ** 2 + (nn - til[i][1]) ** 2
  }

  return { a, b, tx, ty, rmse: Math.sqrt(sq / n) }
}

/**
 * Bygger proj4-transformen for en projisert georeferering.
 * Definisjonene bygges opp av EPSG-koden framfor å listes opp, siden
 * UTM-sonene følger et fast mønster i registeret.
 */
export function projDefinition(code: number): string | null {
  // ETRS89 / UTM: 25828-25838. På norsk grunn er ETRS89 og WGS84 like nok.
  if (code >= 25828 && code <= 25838) {
    return `+proj=utm +zone=${code - 25800} +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`
  }
  // WGS84 / UTM nord: 32601-32660.
  if (code >= 32601 && code <= 32660) {
    return `+proj=utm +zone=${code - 32600} +datum=WGS84 +units=m +no_defs`
  }
  // WGS84 / UTM sør: 32701-32760.
  if (code >= 32701 && code <= 32760) {
    return `+proj=utm +zone=${code - 32700} +south +datum=WGS84 +units=m +no_defs`
  }
  // Eldre norske systemer som NGO1948 utelates med vilje: de krever
  // datumskift proj4 ikke gjør nøyaktig nok uten egne grid-filer.
  return null
}

/** proj4-konvertere er dyre å bygge, og de samme gjenbrukes hele tiden. */
const converterCache = new Map<number, proj4.Converter>()

function converterFor(epsg: number): proj4.Converter {
  let converter = converterCache.get(epsg)
  if (!converter) {
    const definition = projDefinition(epsg)
    if (!definition) {
      throw new Error(`Koordinatsystemet EPSG:${epsg} støttes ikke.`)
    }
    converter = proj4(definition, proj4.WGS84)
    converterCache.set(epsg, converter)
  }
  return converter
}

/** Ekte GPS-posisjon -> projeksjonens meter (øst, nord). */
export function wgs84TilProjeksjon(
  epsg: number,
  lat: number,
  lon: number,
): [number, number] {
  return converterFor(epsg).inverse([lon, lat]) as [number, number]
}

/** Projeksjonens meter (øst, nord) -> ekte GPS-posisjon. */
export function projeksjonTilWgs84(
  epsg: number,
  øst: number,
  nord: number,
): { lon: number; lat: number } {
  const [lon, lat] = converterFor(epsg).forward([øst, nord]) as [number, number]
  return { lon, lat }
}

/** Kartmillimeter -> ekte GPS-posisjon. */
export function mmToWgs84(
  georef: Georef,
  x: number,
  y: number,
): { lat: number; lon: number } {
  if (georef.kind === 'projeksjon') {
    // `mmToWorld` er veien fra papir til projeksjonens meter — den samme veien
    // bakgrunnskartet går. Se kommentaren der for hvorfor det må være samme
    // funksjon og ikke bare samme formel.
    const [lon, lat] = converterFor(georef.epsg).forward(
      mmToWorld(x, y, georef),
    )
    return { lat, lon }
  }
  const e = georef.a * x - georef.b * y + georef.tx
  const n = georef.b * x + georef.a * y + georef.ty
  if (georef.epsg !== undefined) {
    const [lon, lat] = converterFor(georef.epsg).forward([e, n])
    return { lat, lon }
  }
  return fromEnu(e, n, anchorOf(georef.points))
}

/** Ekte GPS-posisjon -> kartmillimeter. */
export function wgs84ToMm(
  georef: Georef,
  lat: number,
  lon: number,
): [number, number] {
  if (georef.kind === 'projeksjon') {
    const [e, n] = converterFor(georef.epsg).inverse([lon, lat])
    return worldToMm(e, n, georef)
  }
  const [e, n] =
    georef.epsg !== undefined
      ? (converterFor(georef.epsg).inverse([lon, lat]) as [number, number])
      : toEnu(lat, lon, anchorOf(georef.points))
  const { a, b, tx, ty } = georef
  const det = a * a + b * b
  if (det === 0) return [0, 0]
  const de = e - tx
  const dn = n - ty
  return [(a * de + b * dn) / det, (a * dn - b * de) / det]
}

/**
 * Kartets rotasjon i grader, positivt med klokka fra geografisk nord.
 * For projiserte kart måles den lokalt, siden meridiankonvergensen
 * varierer over kartet.
 *
 * For en kalibrering leses den av hvor kartnord havner: (0, 1) i kartet blir
 * (−b, a) i øst/nord, se transformen over. Vinkelen `atan2(b, a)` er den samme
 * dreiningen målt *mot* klokka, og har altså motsatt fortegn — et kart tegnet
 * mot magnetisk nord der misvisningen er østlig, ville stått som «vest for
 * nord».
 */
export function georefRotationDeg(georef: Georef): number {
  if (georef.kind === 'projeksjon') return localFrame(georef).rotationDeg
  if (georef.epsg !== undefined) {
    // Dreiningen mot rutenettet er ikke dreiningen mot geografisk nord: i UTM
    // skiller meridiankonvergensen dem. Måles derfor der punktene ligger.
    const p = georef.points[0]
    return p ? målDreining(georef, p.x, p.y, 100) : 0
  }
  return (Math.atan2(-georef.b, georef.a) * 180) / Math.PI
}

/** Kartnords retning i grader med klokka fra geografisk nord, målt rundt (x, y). */
function målDreining(g: Georef, x: number, y: number, steg: number): number {
  const fra = mmToWgs84(g, x, y)
  const til = mmToWgs84(g, x, y + steg)
  const [e, n] = lokaleMeter(til.lat, til.lon, fra)
  return (Math.atan2(e, n) * 180) / Math.PI
}

/**
 * Meter øst og nord fra `fra` til (lat, lon), med jordellipsoidens lengde på
 * en grad der. Målriktig over noen kilometer, i motsetning til `toEnu`, som
 * bare er beholdt for å lese gamle kalibreringer.
 */
function lokaleMeter(
  lat: number,
  lon: number,
  fra: { lat: number; lon: number },
): [number, number] {
  const φ = (((lat + fra.lat) / 2) * Math.PI) / 180
  // Meridianbuen og parallellsirkelen per grad på GRS80/WGS84.
  const perGradNord = 111132.954 - 559.822 * Math.cos(2 * φ) + 1.175 * Math.cos(4 * φ)
  const perGradØst = 111412.84 * Math.cos(φ) - 93.5 * Math.cos(3 * φ) + 0.118 * Math.cos(5 * φ)
  return [(lon - fra.lon) * perGradØst, (lat - fra.lat) * perGradNord]
}

/**
 * Hvilken vei geografisk nord peker i rommet kartet tegnes i, i grader med
 * klokka fra rett opp — altså verdien MapLibre skal ha som `bearing` for at
 * geografisk nord skal stå opp i et utsnitt av orienteringskartet.
 *
 * Måles numerisk, gjennom de samme funksjonene som plasserer postene, framfor
 * å regnes ut av `georefRotationDeg`. Den sier hvor *papirets* nord peker, og
 * det er ikke det samme som det syntetiske rommets: er kartfila georeferert,
 * er grivasjonen alt lagt inn i kartobjektene, og rommet står etter rutenettet.
 * Da er det bare meridiankonvergensen som skiller «opp» fra geografisk nord —
 * og et utsnitt dreid med hele kartrotasjonen står grivasjonen skjevt.
 */
export function nordISynth(
  georef: Georef,
  crs: MapCrs,
  lat: number,
  lon: number,
): number {
  // Et halvt hundredels grad er vel en halv kilometer: langt nok til at
  // avrundingen ikke synes, kort nok til at konvergensen er den samme.
  const steg = 0.005
  const [x0, y0] = wgs84ToMm(georef, lat, lon)
  const [x1, y1] = wgs84ToMm(georef, lat + steg, lon)
  const [lon0, lat0] = mmToSynth(x0, y0, crs)
  const [lon1, lat1] = mmToSynth(x1, y1, crs)
  const øst = (lon1 - lon0) * SYNTH_M_PER_DEG_LON
  const nord = (lat1 - lat0) * M_PER_DEG_LAT
  if (øst === 0 && nord === 0) return 0
  return (Math.atan2(øst, nord) * 180) / Math.PI
}

/** Kartets utledede målestokk, som kontroll mot den oppgitte. */
export function georefScale(georef: Georef): number {
  if (georef.kind === 'projeksjon') return localFrame(georef).scale * 1000
  return Math.hypot(georef.a, georef.b) * 1000
}

/**
 * Måler rotasjon og skala numerisk rundt kartets referansepunkt, ved å se
 * hvor et kort skritt nordover i kartet havner i virkeligheten.
 */
function localFrame(g: ProjectedGeoref): { rotationDeg: number; scale: number } {
  const step = 1000 / (g.scale / 1000) // omtrent én kilometer i terrenget
  const origin = mmToWgs84(g, 0, 0)
  const north = mmToWgs84(g, 0, step)
  const [e, n] = lokaleMeter(north.lat, north.lon, origin)
  return {
    rotationDeg: (Math.atan2(e, n) * 180) / Math.PI,
    scale: Math.hypot(e, n) / step,
  }
}

// ---------------------------------------------------------------------------
// Manuell justering: poster dratt på plass i et flyfoto
// ---------------------------------------------------------------------------

/**
 * Georefereringen slik den var før den ble justert for hånd.
 *
 * Justeringen bærer basisen sin med seg nettopp for dette: uten den finnes det
 * ingen vei tilbake, for en justert transform ser ikke annerledes ut enn en
 * som var riktig med én gang.
 */
export function utenJustering(georef: Georef): Georef {
  const basis = georef.justering?.basis
  if (!basis) return georef
  // Justeringer skal aldri stables, men data som har vært gjennom flere
  // versjoner av appen fortjener å bli forstått uansett.
  return utenJustering(basis)
}

/**
 * Georefereringen justert etter poster brukeren har dratt på plass.
 *
 * Ankrene er korreksjoner oppå `basis`, ikke en ny kalibrering: er kartfila
 * georeferert, blir resultatet fortsatt en projeksjon — bare med et flyttet
 * referansepunkt, og eventuelt ny dreining og målestokk. Det er verdt å holde
 * fast på, for en projeksjon regnes ut riktig helt ut i kartkantene, mens en
 * affin tilnærming bommer med titalls meter der.
 *
 * Antall ankre bestemmer hva som får lov til å endre seg, og det er hele
 * poenget med å dra én post om gangen:
 *
 *   1 anker  – kartet flyttes. Retning og målestokk står.
 *   2 ankre  – dreining og skala kommer i tillegg, og begge ankrene treffer.
 *   3+ ankre – utjevnes, og avviket forteller hvor godt de er enige.
 */
export function justerGeoref(
  basis: Georef,
  ankre: CalibrationPoint[],
  mapScale: number,
): Georef {
  const rent = utenJustering(basis)
  if (ankre.length === 0) return rent

  if (rent.kind === 'projeksjon') {
    const { georef, avvikM } = justerProjisert(rent, ankre)
    return { ...georef, justering: justeringen(ankre, rent, avvikM) }
  }
  const { georef, avvikM } = justerKalibrert(rent, ankre, mapScale)
  return { ...georef, justering: justeringen(ankre, rent, avvikM) }
}

function justeringen(
  ankre: CalibrationPoint[],
  basis: Georef,
  avvikM: number,
): Justering {
  return { ankre, basis, avvikM }
}

/**
 * Georefereringen et arrangement skal åpnes med.
 *
 * En lagret kalibrering er brukerens egen måling og går foran kartfila — har
 * noen gått ut og målt inn to punkter, skal ikke appen overstyre det.
 *
 * En lagret *projeksjon* er derimot ikke annet enn kartfila regnet om, og da er
 * fila selv fasit. Det er verdt å lese på nytt hver gang, for regnestykket kan
 * ha vært feil da den ble lagret: kart med grivasjon ble en tid lest som om de
 * ikke var dreid i det hele tatt. Postene brukeren har dratt på plass følger
 * med over — de er hans arbeid, ikke filas — og legges oppå den nye
 * utregningen.
 */
export function gjeldendeGeoref(
  lagret: Georef | null,
  fraKart: Georef | null,
  mapScale: number,
): Georef | null {
  if (!lagret) return fraKart
  if (utenJustering(lagret).kind === 'kalibrering') return oppgraderKalibrering(lagret, mapScale)
  if (!fraKart) return lagret
  const ankre = lagret.justering?.ankre
  return ankre?.length ? justerGeoref(fraKart, ankre, mapScale) : fraKart
}

/**
 * Så mye kan en justering endre på en georeferert kartfil før den forteller om
 * noe annet enn et referansepunkt som er satt feil.
 *
 * En halv grad er 9 meter per kilometer, og en halv prosent er 5. Begge deler
 * ligger over det man treffer med fingeren i et flyfoto, og godt under det en
 * lesefeil gir.
 */
const DREINING_GRENSE_GRADER = 0.5
const MÅLESTOKK_GRENSE = 0.005

/**
 * Hva en justering gjør med tallene kartfila selv oppgir.
 *
 * Er kartfila georeferert og koordinatsystemet riktig, er veien fra papir til
 * projeksjonen eksakt. Et referansepunkt som er satt feil gir da en ren
 * forskyvning: det kan ikke gi dreining, og det kan ikke gi feil målestokk.
 * Utleder justeringen slikt likevel, er det sjelden fila som er gal — det er
 * lesingen av den. Og da er et drag feil medisin, for det gjemmer bort feilen
 * i stedet for å rette den.
 *
 * En kalibrering står i en annen stilling: der er dreining og målestokk
 * brukerens egne målinger, og de kan godt være litt skjeve. Derfor sier denne
 * bare fra om projiserte kart.
 */
export interface Justeringsavvik {
  /** Dreining justeringen har lagt til, i grader. */
  dreidGrader: number
  /** Målestokken justeringen har utledet, mot den fila oppgir. */
  målestokk: number
  målestokkIFila: number
  /** Om endringen er større enn en georeferert kartfil kan forklare. */
  mistenkelig: boolean
}

/**
 * Dreiningen med fortegnet skrevet ut, så den er til å lese i farta.
 *
 * Står her framfor i den ene dialogen fordi fortegnet hører til regnestykket:
 * positivt er med klokka, se `papirDreining`. En vinkel som skrives ut feil vei
 * er like villedende som en som regnes feil vei.
 */
export function formaterDreining(deg: number): string {
  const rundet = Math.round(deg * 10) / 10
  if (Math.abs(rundet) < 0.05) return '0°'
  return rundet > 0 ? `${rundet}° med klokka` : `${Math.abs(rundet)}° mot klokka`
}

export function justeringsavvik(georef: Georef): Justeringsavvik | null {
  const basis = georef.justering?.basis
  if (!basis || basis.kind !== 'projeksjon' || georef.kind !== 'projeksjon') {
    return null
  }
  // Grivasjonen kan mangle i en projeksjon lagret av en eldre utgave av appen,
  // og leses da som null — slik `papirDreining` gjør når den regner med den.
  const grader = (verdi: number) => (Number.isFinite(verdi) ? verdi : 0)
  const dreidGrader = grader(georef.grivation) - grader(basis.grivation)
  const målestokkAvvik = Math.abs(georef.scale - basis.scale) / basis.scale
  return {
    dreidGrader,
    målestokk: georef.scale,
    målestokkIFila: basis.scale,
    mistenkelig:
      Math.abs(dreidGrader) > DREINING_GRENSE_GRADER ||
      målestokkAvvik > MÅLESTOKK_GRENSE,
  }
}

/**
 * Justering av et georeferert kart: referansepunktet, og med to ankre også
 * dreining og målestokk, regnes om i projeksjonens eget plan.
 *
 * At regnestykket gjøres der og ikke i lengde-/breddegrader er ikke en detalj:
 * projeksjonen er den som holder kartkantene på plass, og en Helmert-transform
 * i projeksjonsplanet er nettopp det ProjectedGeoref allerede beskriver.
 */
function justerProjisert(
  g: ProjectedGeoref,
  ankre: CalibrationPoint[],
): { georef: ProjectedGeoref; avvikM: number } {
  const konverter = converterFor(g.epsg)
  const mål = ankre.map(
    (p) => konverter.inverse([p.lon, p.lat]) as [number, number],
  )

  if (ankre.length === 1) {
    // Kartet flyttes så det ene ankeret treffer. Dreining og målestokk er
    // fortsatt kartfilas egne — ett punkt sier ingenting om dem. Ankeret måles
    // fra et nullstilt referansepunkt, så det som blir igjen er nettopp det
    // referansepunktet må flyttes til.
    const [dx, dy] = mmToWorld(ankre[0].x, ankre[0].y, {
      ...g,
      easting: 0,
      northing: 0,
    })
    return {
      georef: { ...g, easting: mål[0][0] - dx, northing: mål[0][1] - dy },
      avvikM: 0,
    }
  }

  const { a, b, tx, ty, rmse } = helmert(ankre, mål)
  return {
    georef: {
      ...g,
      easting: tx,
      northing: ty,
      scale: Math.hypot(a, b) * 1000,
      // Helmert-transformen dreier med positiv vinkel, grivasjonen med negativ.
      // Se `papirDreining`.
      grivation: (-Math.atan2(b, a) * 180) / Math.PI,
    },
    avvikM: rmse,
  }
}

/** Justering av et kart som er kalibrert for hånd. */
function justerKalibrert(
  g: CalibratedGeoref,
  ankre: CalibrationPoint[],
  mapScale: number,
): { georef: CalibratedGeoref; avvikM: number } {
  if (ankre.length === 1) {
    // Samme regel som over: bare flytting. Kalibreringens a og b bærer både
    // dreining og skala, og de blir stående urørt.
    const { a, b } = g
    const p = ankre[0]
    if (g.epsg !== undefined) {
      const [e, n] = wgs84TilProjeksjon(g.epsg, p.lat, p.lon)
      return {
        georef: {
          kind: 'kalibrering',
          epsg: g.epsg,
          points: [p],
          a,
          b,
          tx: e - (a * p.x - b * p.y),
          ty: n - (b * p.x + a * p.y),
          rmseM: NaN,
        },
        avvikM: 0,
      }
    }
    return {
      georef: {
        kind: 'kalibrering',
        points: [p],
        a,
        b,
        // Ankeret er sitt eget øst/nord-nullpunkt, så transformen skal føre
        // det til (0, 0).
        tx: -(a * p.x - b * p.y),
        ty: -(b * p.x + a * p.y),
        rmseM: NaN,
      },
      avvikM: 0,
    }
  }
  const fit = fitGeoref(ankre, mapScale)
  return { georef: fit, avvikM: fit.rmseM }
}

/**
 * Hvor langt et punkt i kartet flytter seg mellom to georefereringer, i meter.
 * Målt i terrenget, som er den eneste enheten som betyr noe for den som skal
 * finne posten igjen.
 */
export function forskyvningM(
  fra: Georef,
  til: Georef,
  x: number,
  y: number,
): number {
  const a = mmToWgs84(fra, x, y)
  const b = mmToWgs84(til, x, y)
  return haversineM(a.lat, a.lon, b.lat, b.lon)
}

/** Avstand i meter mellom to GPS-posisjoner. */
export function haversineM(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  const R = 6371008.8
  const dLat = ((bLat - aLat) * Math.PI) / 180
  const dLon = ((bLon - aLon) * Math.PI) / 180
  const la1 = (aLat * Math.PI) / 180
  const la2 = (bLat * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)))
}
