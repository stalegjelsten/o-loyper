import type { StyleSpecification } from 'maplibre-gl'
import { projeksjonTilWgs84, wgs84TilProjeksjon } from './geo'

/**
 * Bakgrunnskart til kalibrering
 * -----------------------------
 * Kalibreringen ute i skogen krever at man faktisk står på punktet man peker
 * på. Den som legger et arrangement inn kvelden før, har hverken skogen eller
 * GPS-en tilgjengelig — men et flyfoto viser de samme veikryssene, myrkantene
 * og husnovene som orienteringskartet gjør. Da kan punktene måles inn hjemme.
 *
 * Kildene er åpne og krever ingen nøkkel. Flyfotoet er standardvalget: det er
 * lettest å kjenne igjen enkeltdetaljer i, og det er detaljer man skal treffe.
 * Norge i bilder ville vært det opplagte norske flyfotoet, men tjenesten krever
 * autentisering, så flyfotoet hentes fra Esri sin verdensdekning.
 */
export type BakgrunnskartId = 'flyfoto' | 'topo' | 'graatone' | 'osm'

export interface Bakgrunnskart {
  id: BakgrunnskartId
  /** Navnet på knappen. */
  navn: string
  /** Én linje om når dette kartet er det rette. */
  hjelp: string
  tiles: string[]
  /** Dypeste zoomnivå kilden har fliser for. */
  maxzoom: number
  /**
   * Spørreparameteren som får kilden til å svare med en feil framfor et
   * plassholderbilde der den ikke har fliser.
   */
  utenPlassholder?: string
  attribution: string
}

const KART: Record<BakgrunnskartId, Bakgrunnskart> = {
  flyfoto: {
    id: 'flyfoto',
    navn: 'Flyfoto',
    hjelp: 'Enkeltdetaljer i terrenget: veikryss, hus, myrkanter.',
    tiles: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
    // Byer har fliser i 19, men mye av skogen bare til 17 eller 18. Uten
    // `blankTile=false` svarer Esri med et «Map data not yet available»-bilde
    // der flisene slutter, ikke med en feil. Kartredigereren ber om feilen, og
    // henter da en grovere flis (components/bakgrunnslag.ts).
    utenPlassholder: 'blankTile=false',
    maxzoom: 19,
    attribution: 'Flyfoto: Esri, Maxar, Earthstar Geographics',
  },
  topo: {
    id: 'topo',
    navn: 'Kartverket',
    hjelp: 'Stier, bekker og høydekurver, som på orienteringskartet.',
    tiles: [
      'https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png',
    ],
    // Kartverkets cache har fliser til og med nivå 18, og svarer 400 over det.
    maxzoom: 18,
    attribution: '© Kartverket',
  },
  graatone: {
    id: 'graatone',
    navn: 'Kartverket grå',
    hjelp: 'Kartverkets kart i gråtoner: forstyrrer minst når man tegner oppå.',
    tiles: [
      'https://cache.kartverket.no/v1/wmts/1.0.0/topograatone/default/webmercator/{z}/{y}/{x}.png',
    ],
    // Kartverkets cache har fliser til og med nivå 18, og svarer 400 over det.
    maxzoom: 18,
    attribution: '© Kartverket',
  },
  osm: {
    id: 'osm',
    navn: 'OpenStreetMap',
    hjelp: 'Dekker også utenfor Norge.',
    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    maxzoom: 19,
    attribution: '© OpenStreetMap-bidragsyterne',
  },
}

export const BAKGRUNNSKART: Bakgrunnskart[] = [KART.flyfoto, KART.topo, KART.graatone, KART.osm]

export const STANDARD_BAKGRUNNSKART: BakgrunnskartId = 'flyfoto'

/** Slår opp et bakgrunnskart, og faller tilbake på standardvalget. */
export function bakgrunnskart(id: string | null | undefined): Bakgrunnskart {
  return KART[id as BakgrunnskartId] ?? KART[STANDARD_BAKGRUNNSKART]
}

/** MapLibre-stilen for ett rasterlag. */
export function byggStil(id: BakgrunnskartId): StyleSpecification {
  const kilde = bakgrunnskart(id)
  return {
    version: 8,
    sources: {
      bakgrunn: {
        type: 'raster',
        tiles: kilde.tiles,
        tileSize: 256,
        maxzoom: kilde.maxzoom,
        attribution: kilde.attribution,
      },
    },
    layers: [{ id: 'bakgrunn', type: 'raster', source: 'bakgrunn' }],
  }
}

export interface Kartvisning {
  lat: number
  lon: number
  zoom: number
}

/** Hele Norge, for den som ikke har gitt appen et eneste holdepunkt ennå. */
export const NORGE: Kartvisning = { lat: 64.5, lon: 12.5, zoom: 4 }

/**
 * Zoomnivået et punkt skal pekes ut i.
 *
 * Én piksel er da drøyt to meter, som er i samme størrelsesorden som feilen man
 * uansett gjør med fingeren. Zoomer man tettere for å være nøyaktig, mister man
 * omgivelsene man kjenner punktet igjen på.
 */
export const PUNKTZOOM = 17

/**
 * Zoomnivået for et sted appen bare vet omtrent: hele nabolaget i bildet, så
 * det er noe å kjenne igjen og navigere ut fra.
 */
export const OMTRENTZOOM = 12

/**
 * Hvor bakgrunnskartet skal stå når det åpnes.
 *
 * Vet appen omtrent hvor punktet ligger — fra kartets egen georeferering eller
 * fra punktene som alt er målt inn — er den gjetningen langt bedre enn stedet
 * brukeren så sist. Er den borte, er sist brukte utsnitt likevel nyttig: det
 * andre punktet ligger som regel i samme skog som det første. Til slutt duger
 * enhetens egen posisjon: kartet som skal kalibreres er som regel fra traktene
 * man er i, og det er uansett en bedre start enn hele Norge.
 */
export function velgStartvisning(
  gjetning: { lat: number; lon: number } | null,
  sist: Kartvisning | null,
  egenPosisjon: { lat: number; lon: number } | null = null,
): Kartvisning {
  if (gjetning) return { ...gjetning, zoom: PUNKTZOOM }
  if (sist) return sist
  if (egenPosisjon) return { ...egenPosisjon, zoom: OMTRENTZOOM }
  return NORGE
}

/**
 * Der bakgrunnskartet skal flyttes når enhetens posisjon først kommer etter at
 * det er åpnet, eller `null` når det skal stå.
 *
 * Appen spør om posisjonen først når dialogen åpnes, så kartet rekker å stå på
 * hele Norge imens. Har brukeren flyttet kartet, eller visste appen hvor det
 * skulle stå, blir det der.
 */
export function flyttTilPosisjonen(
  start: Kartvisning,
  nå: Kartvisning,
  egenPosisjon: { lat: number; lon: number } | null,
): Kartvisning | null {
  if (!egenPosisjon || start !== NORGE) return null
  const urørt =
    Math.abs(nå.lat - start.lat) < 1e-3 &&
    Math.abs(nå.lon - start.lon) < 1e-3 &&
    Math.abs(nå.zoom - start.zoom) < 1e-3
  return urørt ? { ...egenPosisjon, zoom: OMTRENTZOOM } : null
}

/** Leser lagret utsnitt, og tåler at det som ligger der er tull. */
export function lesVisning(lagret: unknown): Kartvisning | null {
  if (!lagret || typeof lagret !== 'object') return null
  const v = lagret as Record<string, unknown>
  if (
    typeof v.lat !== 'number' ||
    typeof v.lon !== 'number' ||
    typeof v.zoom !== 'number' ||
    !Number.isFinite(v.lat) ||
    !Number.isFinite(v.lon) ||
    !Number.isFinite(v.zoom) ||
    Math.abs(v.lat) > 90 ||
    Math.abs(v.lon) > 180
  ) {
    return null
  }
  return { lat: v.lat, lon: v.lon, zoom: v.zoom }
}

// ---------------------------------------------------------------------------
// Fliser lagt under orienteringskartet
// ---------------------------------------------------------------------------

/**
 * Kartredigereren tegner i kartets eget, syntetiske rom (se `mmToSynth` i
 * lib/geo.ts), ikke i ekte lengde- og breddegrad. Et vanlig rasterlag ville
 * derfor havnet et helt annet sted. I stedet regnes hver flis for seg gjennom
 * georefereringen: de fire hjørnene går fra ekte posisjon til kartmillimeter
 * og videre til det syntetiske rommet, og flisen legges ut som et bilde med de
 * hjørnene. Over en flis er avbildningen så godt som lineær, så bildet treffer.
 */
export interface Flis {
  z: number
  x: number
  y: number
}

/** Jordas omkrets ved ekvator delt på 256: meter per piksel i zoom 0. */
const METER_PER_PIKSEL_Z0 = 156543.03392

/** Adressen til én flis. */
export function flisUrl(kilde: Bakgrunnskart, f: Flis): string {
  const url = kilde.tiles[0]!
    .replace('{z}', String(f.z))
    .replace('{x}', String(f.x))
    .replace('{y}', String(f.y))
  if (!kilde.utenPlassholder) return url
  return `${url}${url.includes('?') ? '&' : '?'}${kilde.utenPlassholder}`
}

/** Flisa ett nivå opp som dekker `f`, eller `null` over nivå 0. */
export function forelder(f: Flis): Flis | null {
  if (f.z <= 0) return null
  return { z: f.z - 1, x: Math.floor(f.x / 2), y: Math.floor(f.y / 2) }
}

function lonTilX(lon: number, z: number): number {
  return ((lon + 180) / 360) * 2 ** z
}

function latTilY(lat: number, z: number): number {
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z
}

function xTilLon(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180
}

function yTilLat(y: number, z: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI
}

/**
 * Hjørnene til en flis som [lengde, bredde], i rekkefølgen MapLibre vil ha dem
 * for et bilde: øverst til venstre, øverst til høyre, nederst til høyre,
 * nederst til venstre.
 */
export function flishjørner(f: Flis): [number, number][] {
  const v = xTilLon(f.x, f.z)
  const ø = xTilLon(f.x + 1, f.z)
  const n = yTilLat(f.y, f.z)
  const s = yTilLat(f.y + 1, f.z)
  return [
    [v, n],
    [ø, n],
    [ø, s],
    [v, s],
  ]
}

/** Flisene i zoom `z` som dekker et område i ekte lengde- og breddegrad. */
export function fliserSomDekker(
  boks: { vest: number; sør: number; øst: number; nord: number },
  z: number,
): Flis[] {
  const n = 2 ** z
  const x0 = Math.max(0, Math.floor(lonTilX(boks.vest, z)))
  const x1 = Math.min(n - 1, Math.floor(lonTilX(boks.øst, z)))
  const y0 = Math.max(0, Math.floor(latTilY(boks.nord, z)))
  const y1 = Math.min(n - 1, Math.floor(latTilY(boks.sør, z)))
  const fliser: Flis[] = []
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) fliser.push({ z, x, y })
  }
  return fliser
}

/**
 * Zoomnivået flisene skal hentes i, når skjermen viser `meterPerPiksel` på
 * breddegrad `lat`: det nivået der én flispiksel er omtrent én skjermpiksel.
 * Grovere gir et uskarpt bilde, finere henter fire ganger så mange fliser for
 * hvert nivå uten at man ser forskjell.
 */
export function flisZoom(
  meterPerPiksel: number,
  lat: number,
  maxzoom: number,
  pikselforhold = 1,
): number {
  if (!(meterPerPiksel > 0)) return 0
  const z = Math.log2(
    (METER_PER_PIKSEL_Z0 * Math.cos((lat * Math.PI) / 180) * pikselforhold) / meterPerPiksel,
  )
  return Math.max(0, Math.min(maxzoom, Math.round(z)))
}

// ---------------------------------------------------------------------------
// Underlag i kartredigereren: også MapAnt, som ikke er i web-mercator
// ---------------------------------------------------------------------------

/**
 * Hvordan flisene i en kilde er lagt ut: adressen, hjørnene i ekte posisjon,
 * hvilke fliser som dekker et område, og zoomnivået for en skjermoppløsning.
 * Flisene deler seg i fire for hvert nivå, så `forelder` gjelder alle.
 */
export interface Flisnett {
  /** Dypeste zoomnivå kilden har fliser for. */
  maxzoom: number
  /** Sida av en flis i piksler. */
  piksler: number
  /** Meter per piksel i en flis på nivå `z`, ved breddegraden `lat`. */
  oppløsning: (z: number, lat: number) => number
  /**
   * Når flisene står rett i et UTM-rutenett: koordinatsystemet og hjørnet
   * flisene telles fra. Da kan et bilde i det systemet settes sammen av
   * flisene uten omregning.
   */
  utm?: { epsg: number; øst0: number; nord0: number }
  url: (f: Flis) => string
  /** Som `flishjørner`: [lengde, bredde], med klokka fra øverst til venstre. */
  hjørner: (f: Flis) => [number, number][]
  dekker: (boks: { vest: number; sør: number; øst: number; nord: number }, z: number) => Flis[]
  zoom: (meterPerPiksel: number, lat: number, pikselforhold?: number) => number
}

/** Et kart som kan ligge under orienteringskartet i kartredigereren. */
export interface Underlag {
  id: UnderlagId
  navn: string
  hjelp: string
  attribution: string
  nett: Flisnett
}

export type UnderlagId = BakgrunnskartId | 'mapant'

function webmercator(kilde: Bakgrunnskart): Flisnett {
  return {
    maxzoom: kilde.maxzoom,
    piksler: 256,
    oppløsning: (z, lat) => (METER_PER_PIKSEL_Z0 * Math.cos((lat * Math.PI) / 180)) / 2 ** z,
    url: (f) => flisUrl(kilde, f),
    hjørner: flishjørner,
    dekker: fliserSomDekker,
    zoom: (mpp, lat, pf = 1) => flisZoom(mpp, lat, kilde.maxzoom, pf),
  }
}

/**
 * MapAnt Norge (mapant.no, Norsk Orientering): et orienteringskart laget av
 * laserdata og FKB for hele landet, med Karttapullautin.
 *
 * Flisene er ikke i web-mercator, men i WGS84 / UTM 33 (EPSG:32633) for hele
 * landet, slik Leaflet-oppsettet på mapant.no definerer dem: 1024 piksler, et
 * fast origo nordvest for Norge, og 1000 / 2^z meter per piksel (nivå 10 er
 * det dypeste, knapt én meter per piksel). Adressen er
 * `tiles/{z}/{rad}/{kolonne}.png`, rad talt sørover fra origo. Tjenesten
 * svarer med `Access-Control-Allow-Origin: *`, så flisene kan hentes fra
 * appen.
 *
 * Lisensen er ikke endelig, men tillater kart til ikke-kommersiell
 * orientering og skal krediteres, se «Om» på mapant.no.
 */
export const MAPANT = {
  epsg: 32633,
  origoØst: -150000,
  origoNord: 10000000,
  /** Området flisene finnes i, i UTM 33. */
  grenser: { vest: -100000, øst: 1280252, sør: 6400000, nord: 8000000 },
  flispiksler: 1024,
  maxzoom: 10,
  url: 'https://mapant.no/tiles/{z}/{y}/{x}.png',
} as const

/** Sida av en MapAnt-flis i meter, i nivå `z`. */
export function mapantFlislengde(z: number): number {
  return (1000 / 2 ** z) * MAPANT.flispiksler
}

const mapantNett: Flisnett = {
  maxzoom: MAPANT.maxzoom,
  piksler: MAPANT.flispiksler,
  oppløsning: (z) => 1000 / 2 ** z,
  // EUREF89 og WGS84 er det samme her (se `projDefinition`), og EUREF89 er
  // det norske kart bruker.
  utm: { epsg: 25833, øst0: MAPANT.origoØst, nord0: MAPANT.origoNord },
  url: (f) =>
    MAPANT.url.replace('{z}', String(f.z)).replace('{x}', String(f.x)).replace('{y}', String(f.y)),
  hjørner: (f) => {
    const l = mapantFlislengde(f.z)
    const v = MAPANT.origoØst + f.x * l
    const n = MAPANT.origoNord - f.y * l
    return [
      [v, n],
      [v + l, n],
      [v + l, n - l],
      [v, n - l],
    ].map(([ø, no]) => {
      const p = projeksjonTilWgs84(MAPANT.epsg, ø!, no!)
      return [p.lon, p.lat] as [number, number]
    })
  },
  dekker: (boks, z) => {
    // Et rektangel i lengde og bredde er ikke et rektangel i UTM: hjørnene og
    // midten av kantene tas med, så flisene dekker kantene som buer ut.
    const midtLon = (boks.vest + boks.øst) / 2
    const midtLat = (boks.sør + boks.nord) / 2
    const punkter = [
      [boks.vest, boks.nord],
      [midtLon, boks.nord],
      [boks.øst, boks.nord],
      [boks.øst, midtLat],
      [boks.øst, boks.sør],
      [midtLon, boks.sør],
      [boks.vest, boks.sør],
      [boks.vest, midtLat],
    ].map(([lon, lat]) => wgs84TilProjeksjon(MAPANT.epsg, lat!, lon!))
    const g = MAPANT.grenser
    const vest = Math.max(g.vest, Math.min(...punkter.map((p) => p[0])))
    const øst = Math.min(g.øst, Math.max(...punkter.map((p) => p[0])))
    const sør = Math.max(g.sør, Math.min(...punkter.map((p) => p[1])))
    const nord = Math.min(g.nord, Math.max(...punkter.map((p) => p[1])))
    if (!(vest <= øst && sør <= nord)) return []
    const l = mapantFlislengde(z)
    const x0 = Math.floor((vest - MAPANT.origoØst) / l)
    const x1 = Math.floor((øst - MAPANT.origoØst) / l)
    const y0 = Math.floor((MAPANT.origoNord - nord) / l)
    const y1 = Math.floor((MAPANT.origoNord - sør) / l)
    const fliser: Flis[] = []
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) fliser.push({ z, x, y })
    }
    return fliser
  },
  // UTM-meter er så godt som ekte meter i Norge, så breddegraden spiller
  // ingen rolle her.
  zoom: (mpp, _lat, pf = 1) => {
    if (!(mpp > 0)) return 0
    const z = Math.round(Math.log2((1000 * pf) / mpp))
    return Math.max(0, Math.min(MAPANT.maxzoom, z))
  },
}

const MAPANT_UNDERLAG: Underlag = {
  id: 'mapant',
  navn: 'MapAnt',
  hjelp: 'Orienteringskart laget av laserdata, for det meste av Norge.',
  attribution: 'MapAnt Norge, Norsk Orientering. FKB og laserdata © Kartverket, Geovekst og kommunene',
  nett: mapantNett,
}

/** Kartene kartredigereren kan legge under: bakgrunnskartene og MapAnt. */
export const UNDERLAG: Underlag[] = [
  ...BAKGRUNNSKART.map(
    (k): Underlag => ({
      id: k.id,
      navn: k.navn,
      hjelp: k.hjelp,
      attribution: k.attribution,
      nett: webmercator(k),
    }),
  ),
  MAPANT_UNDERLAG,
]

/** Slår opp et underlag, og faller tilbake på standardvalget. */
export function underlag(id: string | null | undefined): Underlag {
  return UNDERLAG.find((u) => u.id === id) ?? UNDERLAG.find((u) => u.id === STANDARD_BAKGRUNNSKART)!
}
