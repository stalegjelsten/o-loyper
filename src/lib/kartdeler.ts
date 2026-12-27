/**
 * Oppdeling og delvis lasting av store kart for å begrense RAM-avtrykket.
 *
 * Et stort orienteringskart har gjerne 50 000–100 000 objekter. Lastes alt inn
 * som én GeoJSON-kilde i MapLibre samtidig, holder både hovedtråden, workeren
 * og WebGL-buffere hundrevis av megabyte i minnet — også for alt terrenget som
 * ligger kilometervis utenfor skjermen.
 *
 * Her gjøres tre ting:
 * 1. Geometriforenkling og fjerning av ubrukte GeoJSON-egenskaper (ocad2geojson
 *    legger på ~22 felter per objekt, mens stilen bare leser `sym` og `element`).
 * 2. Romlig rutenett: objektene fordeles på geografiske ruter som konverteres
 *    én om gangen i workeren og lagres gzip-komprimert (typisk 1–3 MB totalt).
 *    Store objekter som spenner over flere ruter legges i `felles` slik at
 *    ingenting blir dobbelttegnet eller får skjøter langs rutekantene.
 * 3. Utsnittsstyrt lasting: kartet pakker bare opp rutene som overlapper
 *    synsfeltet (med god marg) og limer de rå JSON-bytene sammen til en Blob
 *    uten `JSON.parse` på hovedtråden.
 *
 * Rutene i synsfeltet lastes alltid i full detalj. Et forenklet oversiktslag
 * uten symbolelementer ble prøvd, men det slo inn på vanlige løypeutsnitt og
 * tok bort steiner, knauser og andre punktsymboler fra kartet.
 */
import type { Feature, Geometry, Position } from 'geojson'
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import type { Kartbilde, OcadMapResult } from './ocadMap'
import { KARTLAG, KARTPLASS, Karttegnelag } from './karttegnelag'
import { girOppRaskTegner } from './karttegner'

/** En komprimert samling GeoJSON-features (bare innholdet inni `features: [...]`). */
export interface KomprimertDel {
  bytes: Uint8Array
  /** Sann når `bytes` er gzip-komprimert; usann for rå UTF-8. */
  komprimert: boolean
  antall: number
}

/** Én geografisk rute i et oppdelt OCAD-kart. */
export interface Kartrute extends KomprimertDel {
  id: string
  /** Utstrekning i syntetiske grader: [vest, sør, øst, nord]. */
  bounds: [number, number, number, number]
}

/** Et oppdelt OCAD-kart klart for utsnittsstyrt lasting. */
export interface Kartdeler {
  /** Store flater og lange linjer som spenner over flere ruter — alltid med. */
  felles: KomprimertDel
  /** Geografiske ruter som bare lastes når de overlapper synsfeltet. */
  ruter: Kartrute[]
}

/** Hvor mange objekter et kart må ha før det deles i ruter. */
export const DELING_TERSKEL = 6_000

/** Marg rundt synsfeltet (andel av bredde/høyde) så små drag ikke laster på nytt. */
const UTSNITT_MARG = 0.25

/** Marg rundt synsfeltet for rasterruter, litt romsligere for myk panorering. */
const RASTER_MARG = 0.35

/** Antall rasterruter før vi laster bare rutene i synsfeltet inn i GPU-minnet. */
export const LAZY_RASTER_TERSKEL = 4

const encoder = new TextEncoder()
const START_BYTES = encoder.encode('{"type":"FeatureCollection","features":[')
const KOMMA_BYTES = encoder.encode(',')
const SLUTT_BYTES = encoder.encode(']}')

/**
 * Stripper en GeoJSON-feature ned til bare det MapLibre-stilen faktisk bruker
 * (`sym` eller `element`), på plass. Fjerner også `id` som ikke trengs.
 */
export function slankFeature(feature: Feature): Feature {
  delete feature.id
  const props = feature.properties
  if (props) {
    if ('element' in props && props.element !== undefined) {
      feature.properties = { element: props.element }
    } else if ('sym' in props && props.sym !== undefined) {
      feature.properties = { sym: props.sym }
    } else {
      feature.properties = {}
    }
    // Objektnøkkelen, når kartet er lest inn for redigering. Se kartobjekt.ts.
    if (typeof props.o === 'number') feature.properties!.o = props.o
    // Stiplingstrinnet, se kartstreker.ts.
    if (typeof props.stipl === 'number') feature.properties!.stipl = props.stipl
  }
  return feature
}

/**
 * Forenkler linjer og polygonringer med Ramer–Douglas–Peucker, på plass.
 *
 * `ocad2geojson` tessellerer Bézier-kurver ekstremt tett (hver 0,02 mm på papir).
 * En liten toleranse (~0,035 mm på papir) fjerner 60–80 % av punktene uten
 * synlig forskjell på skjerm.
 */
export function forenkleGeometri(geometry: Geometry, toleranse: number): void {
  if (!(toleranse > 0)) return
  const tolSq = toleranse * toleranse
  switch (geometry.type) {
    case 'LineString':
      if (geometry.coordinates.length > 2) {
        geometry.coordinates = rdp(geometry.coordinates, tolSq)
      }
      return
    case 'MultiLineString':
      for (let i = 0; i < geometry.coordinates.length; i++) {
        const line = geometry.coordinates[i]!
        if (line.length > 2) geometry.coordinates[i] = rdp(line, tolSq)
      }
      return
    case 'Polygon':
      for (let i = 0; i < geometry.coordinates.length; i++) {
        geometry.coordinates[i] = forenkleRing(geometry.coordinates[i]!, tolSq)
      }
      return
    case 'MultiPolygon':
      for (const poly of geometry.coordinates) {
        for (let i = 0; i < poly.length; i++) {
          poly[i] = forenkleRing(poly[i]!, tolSq)
        }
      }
      return
    case 'GeometryCollection':
      for (const inner of geometry.geometries) forenkleGeometri(inner, toleranse)
      return
  }
}

function forenkleRing(ring: Position[], tolSq: number): Position[] {
  if (ring.length <= 4) return ring
  const lukket =
    ring[0]![0] === ring[ring.length - 1]![0] &&
    ring[0]![1] === ring[ring.length - 1]![1]
  const åpen = lukket ? ring.slice(0, -1) : ring
  if (åpen.length <= 3) return ring
  const forenklet = rdp(åpen, tolSq)
  if (forenklet.length < 3) return ring
  if (lukket) forenklet.push([forenklet[0]![0], forenklet[0]![1]])
  return forenklet
}

/** Iterativ Ramer–Douglas–Peucker (unngår rekursjonsdybde på lange kurver). */
function rdp(pts: Position[], tolSq: number): Position[] {
  const n = pts.length
  if (n <= 2) return pts
  const behold = new Uint8Array(n)
  behold[0] = 1
  behold[n - 1] = 1

  const stakk: number[] = [0, n - 1]
  while (stakk.length > 0) {
    const slutt = stakk.pop()!
    const start = stakk.pop()!
    const a = pts[start]!
    const b = pts[slutt]!
    const dx = b[0]! - a[0]!
    const dy = b[1]! - a[1]!
    const lenSq = dx * dx + dy * dy

    let maksAvstandSq = -1
    let maksIdx = -1
    for (let i = start + 1; i < slutt; i++) {
      const p = pts[i]!
      let distSq: number
      if (lenSq === 0) {
        const px = p[0]! - a[0]!
        const py = p[1]! - a[1]!
        distSq = px * px + py * py
      } else {
        let t = ((p[0]! - a[0]!) * dx + (p[1]! - a[1]!) * dy) / lenSq
        if (t < 0) t = 0
        else if (t > 1) t = 1
        const px = p[0]! - (a[0]! + t * dx)
        const py = p[1]! - (a[1]! + t * dy)
        distSq = px * px + py * py
      }
      if (distSq > maksAvstandSq) {
        maksAvstandSq = distSq
        maksIdx = i
      }
    }

    if (maksAvstandSq > tolSq && maksIdx > start) {
      behold[maksIdx] = 1
      if (maksIdx - start > 1) stakk.push(start, maksIdx)
      if (slutt - maksIdx > 1) stakk.push(maksIdx, slutt)
    }
  }

  const ut: Position[] = []
  for (let i = 0; i < n; i++) {
    if (behold[i]) ut.push(pts[i]!)
  }
  return ut
}

/** Komprimerer en UTF-8-streng med gzip hvis nettleseren støtter CompressionStream. */
export async function komprimerTekst(
  tekst: string,
): Promise<{ bytes: Uint8Array; komprimert: boolean }> {
  const rå = encoder.encode(tekst)
  if (rå.byteLength < 512 || typeof CompressionStream === 'undefined') {
    return { bytes: rå, komprimert: false }
  }
  try {
    const cs = new CompressionStream('gzip')
    const writer = cs.writable.getWriter()
    void writer.write(rå)
    void writer.close()
    const buf = await new Response(cs.readable).arrayBuffer()
    const pakket = new Uint8Array(buf)
    if (pakket.byteLength < rå.byteLength) {
      return { bytes: pakket, komprimert: true }
    }
    return { bytes: rå, komprimert: false }
  } catch {
    return { bytes: rå, komprimert: false }
  }
}

/** Pakker opp en komprimert del til rå UTF-8-bytes. */
export async function dekomprimerDel(del: KomprimertDel): Promise<Uint8Array> {
  if (del.bytes.byteLength === 0 || !del.komprimert) return del.bytes
  const ds = new DecompressionStream('gzip')
  const writer = ds.writable.getWriter()
  void writer.write(del.bytes as Uint8Array<ArrayBuffer>)
  void writer.close()
  const buf = await new Response(ds.readable).arrayBuffer()
  return new Uint8Array(buf)
}

/** Serialiserer en liste features som komprimert JSON-fragment (uten `[` og `]`). */
export async function serialiserDel(features: Feature[]): Promise<KomprimertDel> {
  if (features.length === 0) {
    return { bytes: new Uint8Array(0), komprimert: false, antall: 0 }
  }
  const tekst = JSON.stringify(features).slice(1, -1)
  const { bytes, komprimert } = await komprimerTekst(tekst)
  return { bytes, komprimert, antall: features.length }
}

/**
 * Velger hvilke deler som skal være lastet for et gitt utsnitt i syntetiske grader.
 */
export function velgDelerForUtsnitt(
  deler: Kartdeler,
  utsnitt: [number, number, number, number],
): { nøkkel: string; deler: KomprimertDel[] } {
  const [v, s, ø, n] = utsnitt
  const margX = Math.max(0.0002, (ø - v) * UTSNITT_MARG)
  const margY = Math.max(0.0002, (n - s) * UTSNITT_MARG)
  const minX = v - margX
  const minY = s - margY
  const maxX = ø + margX
  const maxY = n + margY

  const treff: Kartrute[] = []
  for (const r of deler.ruter) {
    const [rv, rs, rø, rn] = r.bounds
    if (rv <= maxX && rø >= minX && rs <= maxY && rn >= minY) treff.push(r)
  }

  const valgte: KomprimertDel[] = []
  if (deler.felles.antall > 0) valgte.push(deler.felles)
  for (const r of treff) {
    if (r.antall > 0) valgte.push(r)
  }
  return {
    nøkkel: `detalj:${treff.map((r) => r.id).join(',')}`,
    deler: valgte,
  }
}

/**
 * Bygger en ferdig GeoJSON-Blob fra utvalgte deler uten å parse JSON på
 * hovedtråden.
 */
export async function byggGeoJsonBlob(deler: KomprimertDel[]): Promise<Blob> {
  const biter = await Promise.all(deler.map(dekomprimerDel))
  const ut: BlobPart[] = [START_BYTES]
  let første = true
  for (const bit of biter) {
    if (bit.byteLength === 0) continue
    if (!første) ut.push(KOMMA_BYTES)
    ut.push(bit as Uint8Array<ArrayBuffer>)
    første = false
  }
  ut.push(SLUTT_BYTES)
  return new Blob(ut, { type: 'application/json' })
}

/** Utstrekningen til en rasterrute i syntetiske grader. */
export function bildeBounds(bilde: Kartbilde): [number, number, number, number] {
  const h = bilde.hjørner
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [lon, lat] of h) {
    if (lon < minX) minX = lon
    if (lon > maxX) maxX = lon
    if (lat < minY) minY = lat
    if (lat > maxY) maxY = lat
  }
  return [minX, minY, maxX, maxY]
}

/**
 * Kaller `f` så snart stilen er lest og kildene finnes, ikke først ved `load`.
 *
 * `load` fyrer først når hver eneste kilde er ferdig tegnet. Avspillingen
 * legger nye data i kilden ved løperne for hvert bilde, så mens den går, kan
 * `load` drøye lenge — på en telefon i det uendelige — og da kom kartet
 * aldri. `f` må tåle å bli kalt mer enn én gang. Gir en funksjon som tar
 * lytterne ned.
 */
function vedStilenLest(map: MapLibreMap, f: () => void): () => void {
  // `style.load` kan alt ha fyrt; da er `_loaded` satt på stilen.
  const lest = (map as unknown as { style?: { _loaded?: boolean } }).style?._loaded === true
  if (lest) {
    f()
    return () => {}
  }
  map.once('style.load', f)
  // Til sikkerhet, om `style.load` skulle ha gått forbi mellom sjekken og lytteren.
  map.once('load', f)
  return () => {
    map.off('style.load', f)
    map.off('load', f)
  }
}

/**
 * Kobler utsnittsstyrt delvis lasting på et MapLibre-kart, både for oppdelte
 * OCAD-kart og for store oppdelte bildekart.
 *
 * Returnerer en oppryddingsfunksjon som kalles når kartet rives ned.
 */
export function kobleKartdeler(map: MapLibreMap, mapData: OcadMapResult): () => void {
  const rydde: (() => void)[] = []

  if (mapData.deler) {
    rydde.push(kobleOcadDeler(map, mapData.deler))
  }
  if (mapData.geometri) {
    const { geometri, crs } = mapData
    rydde.push(
      vedStilenLest(map, () => {
        if (map.getLayer(KARTLAG) || !map.getLayer(KARTPLASS)) return
        try {
          map.addLayer(new Karttegnelag(geometri, crs), KARTPLASS)
        } catch (feil) {
          girOppRaskTegner(feil)
        }
      }),
    )
  }
  if (mapData.bilder && mapData.bilder.length > LAZY_RASTER_TERSKEL) {
    rydde.push(kobleRasterDeler(map, mapData.bilder))
  }

  return () => {
    for (const f of rydde) f()
  }
}

function kobleOcadDeler(map: MapLibreMap, deler: Kartdeler): () => void {
  let forrigeNøkkel = ''
  let aktivUrl: string | null = null
  const ventendeFrigi = new Set<string>()
  let generasjon = 0
  let avbrutt = false

  const frigiVentende = () => {
    for (const url of ventendeFrigi) URL.revokeObjectURL(url)
    ventendeFrigi.clear()
  }

  const oppdater = () => {
    if (avbrutt) return
    const src = map.getSource('kart') as GeoJSONSource | undefined
    if (!src) return
    const b = map.getBounds()
    const valg = velgDelerForUtsnitt(deler, [
      b.getWest(),
      b.getSouth(),
      b.getEast(),
      b.getNorth(),
    ])
    if (valg.nøkkel === forrigeNøkkel) return
    forrigeNøkkel = valg.nøkkel
    const minGen = ++generasjon

    void byggGeoJsonBlob(valg.deler).then((blob) => {
      if (avbrutt || minGen !== generasjon) return
      const kilde = map.getSource('kart') as GeoJSONSource | undefined
      if (!kilde) return
      const nyUrl = URL.createObjectURL(blob)
      if (aktivUrl) ventendeFrigi.add(aktivUrl)
      aktivUrl = nyUrl
      kilde.setData(nyUrl)
    })
  }

  const vedKildeLastet = (ev: { sourceId?: string; isSourceLoaded?: boolean }) => {
    if (ev.sourceId === 'kart' && ev.isSourceLoaded) frigiVentende()
  }

  map.on('moveend', oppdater)
  map.on('sourcedata', vedKildeLastet)
  const avStart = vedStilenLest(map, oppdater)

  return () => {
    avbrutt = true
    generasjon++
    map.off('moveend', oppdater)
    avStart()
    map.off('sourcedata', vedKildeLastet)
    frigiVentende()
    if (aktivUrl) {
      URL.revokeObjectURL(aktivUrl)
      aktivUrl = null
    }
  }
}

/**
 * Monterer bare rasterrutene som er synlige (med marg) som MapLibre image-kilder,
 * og fjerner ruter utenfor skjermen slik at GPU-teksturminnet holdes lavt.
 */
function kobleRasterDeler(map: MapLibreMap, bilder: Kartbilde[]): () => void {
  const rammer = bilder.map(bildeBounds)
  const monterte = new Map<number, string>() // indeks -> blobUrl

  const oppdater = () => {
    if (!map.getStyle()) return
    const b = map.getBounds()
    const v = b.getWest()
    const s = b.getSouth()
    const ø = b.getEast()
    const n = b.getNorth()
    const margX = Math.max(0.0002, (ø - v) * RASTER_MARG)
    const margY = Math.max(0.0002, (n - s) * RASTER_MARG)
    const minX = v - margX
    const minY = s - margY
    const maxX = ø + margX
    const maxY = n + margY

    const synlige = new Set<number>()
    for (let i = 0; i < rammer.length; i++) {
      const [rv, rs, rø, rn] = rammer[i]!
      if (rv <= maxX && rø >= minX && rs <= maxY && rn >= minY) {
        synlige.add(i)
      }
    }

    // Fjern ruter som har glidd ut av synsfeltet for å frigi WebGL-teksturer.
    for (const [i, url] of monterte) {
      if (synlige.has(i)) continue
      const id = `kartbilde-${i}`
      if (map.getLayer(id)) map.removeLayer(id)
      if (map.getSource(id)) map.removeSource(id)
      URL.revokeObjectURL(url)
      monterte.delete(i)
    }

    // Legg til nye synlige ruter rett over bakgrunnen (under løypepåtrykk).
    const lag = map.getStyle().layers ?? []
    // Flisene fra et bakgrunnskart (components/bakgrunnslag.ts) skal ligge
    // under kartet, så rutene legges over dem.
    const bakgrunnIdx = lag.findIndex((l) => l.id === 'bakgrunn')
    const førLag =
      bakgrunnIdx >= 0
        ? lag.slice(bakgrunnIdx + 1).find((l) => !l.id.startsWith('bakgrunnsflis-'))?.id
        : undefined

    for (const i of synlige) {
      if (monterte.has(i)) continue
      const bilde = bilder[i]!
      const id = `kartbilde-${i}`
      const url = URL.createObjectURL(bilde.blob)
      map.addSource(id, {
        type: 'image',
        url,
        coordinates: bilde.hjørner,
      })
      map.addLayer(
        {
          id,
          type: 'raster',
          source: id,
          paint: { 'raster-fade-duration': 0 },
        },
        førLag,
      )
      monterte.set(i, url)
    }
  }

  map.on('moveend', oppdater)
  const avStart = vedStilenLest(map, oppdater)

  return () => {
    map.off('moveend', oppdater)
    avStart()
    for (const url of monterte.values()) URL.revokeObjectURL(url)
    monterte.clear()
  }
}
