import type {
  FeatureCollection,
  Geometry,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson'

/**
 * Klipping av kartgeometri mot et rektangel.
 *
 * Kartobjektene siles først på omsluttende boks — det som er helt utenfor
 * løypeområdet er ikke verdt å bygge om til GeoJSON i det hele tatt. Men et
 * objekt som bare berører området beholdes helt, og en høydekurve eller
 * myrflate kan strekke seg kilometervis videre. Da stikker den utenfor
 * kartkanten, og kartet får en frynsete rand av linjer som ender i ingenting.
 *
 * Her kuttes geometrien ved kanten i stedet. Kartet slutter i en rett linje,
 * og punktene utenfor slipper å bli tegnet, lagret og sendt.
 */

/** Rektangel i samme koordinater som geometrien som skal klippes. */
export interface ClipRect {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Løypeområdet med margen rundt, i kartmillimeter. */
export function klippboksMm(clip: ClipRect & { marginM: number }, crs: { scale: number }): ClipRect {
  const marg = (clip.marginM * 1000) / crs.scale
  return {
    minX: clip.minX - marg,
    minY: clip.minY - marg,
    maxX: clip.maxX + marg,
    maxY: clip.maxY + marg,
  }
}

/**
 * Klipper alle objektene i samlingen mot rektangelet, på plass.
 *
 * Objekter som blir liggende helt utenfor faller bort. Arbeidet gjøres i
 * samme tabell framfor å bygge en ny: et orienteringskart har titusenvis av
 * objekter, og en kopi ville doblet minnebruken der den er knappest.
 *
 * Returnerer hvor mange objekter som falt bort.
 */
export function clipFeatures(
  geojson: FeatureCollection,
  rect: ClipRect,
): number {
  const features = geojson.features
  let write = 0
  for (let read = 0; read < features.length; read++) {
    const feature = features[read]
    const clipped = feature.geometry
      ? clipGeometry(feature.geometry, rect)
      : null
    if (!clipped) continue
    feature.geometry = clipped
    features[write++] = feature
  }
  const dropped = features.length - write
  features.length = write
  return dropped
}

/**
 * Klipper én geometri mot rektangelet. Returnerer null når ingenting er
 * innenfor, og geometrien uendret når alt er innenfor.
 */
export function clipGeometry(
  geometry: Geometry,
  rect: ClipRect,
): Geometry | null {
  // De aller fleste objektene ligger helt innenfor, og skal da slippe unna
  // både klipping og allokering.
  const where = compareBox(geometry, rect)
  if (where === 'inne') return geometry
  if (where === 'ute') return null

  switch (geometry.type) {
    case 'Point':
      // Punktet ville vært fanget av boksprøven over; hit kommer vi ikke.
      return inside(geometry.coordinates, rect) ? geometry : null
    case 'MultiPoint': {
      const points = geometry.coordinates.filter((c) => inside(c, rect))
      if (points.length === 0) return null
      return { type: 'MultiPoint', coordinates: points }
    }
    case 'LineString':
      return fromLines(clipLine(geometry.coordinates, rect))
    case 'MultiLineString': {
      const lines: Position[][] = []
      for (const line of geometry.coordinates) {
        for (const part of clipLine(line, rect)) lines.push(part)
      }
      return fromLines(lines)
    }
    case 'Polygon':
      return fromPolygons(clipRings(geometry.coordinates, rect))
    case 'MultiPolygon': {
      const polygons: Position[][][] = []
      for (const rings of geometry.coordinates) {
        const clipped = clipRings(rings, rect)
        if (clipped) polygons.push(clipped)
      }
      return fromPolygons(...polygons)
    }
    case 'GeometryCollection': {
      const parts: Geometry[] = []
      for (const inner of geometry.geometries) {
        const clipped = clipGeometry(inner, rect)
        if (clipped) parts.push(clipped)
      }
      if (parts.length === 0) return null
      return { type: 'GeometryCollection', geometries: parts }
    }
  }
}

/** Om et punkt ligger innenfor rektangelet, kanten medregnet. */
function inside(c: Position, rect: ClipRect): boolean {
  return (
    c[0] >= rect.minX &&
    c[0] <= rect.maxX &&
    c[1] >= rect.minY &&
    c[1] <= rect.maxY
  )
}

/**
 * Hvor geometrien ligger i forhold til rektangelet, målt på omsluttende boks:
 * helt innenfor, helt utenfor, eller på tvers av kanten.
 */
function compareBox(
  geometry: Geometry,
  rect: ClipRect,
): 'inne' | 'ute' | 'kryss' {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      if (coords[0] < minX) minX = coords[0]
      if (coords[0] > maxX) maxX = coords[0]
      if (coords[1] < minY) minY = coords[1]
      if (coords[1] > maxY) maxY = coords[1]
      return
    }
    for (const inner of coords) walk(inner)
  }

  if (geometry.type === 'GeometryCollection') {
    for (const inner of geometry.geometries) {
      if ('coordinates' in inner) walk(inner.coordinates)
    }
  } else {
    walk(geometry.coordinates)
  }

  // Tom geometri har ingenting å beholde.
  if (minX === Infinity) return 'ute'
  if (
    minX > rect.maxX ||
    maxX < rect.minX ||
    minY > rect.maxY ||
    maxY < rect.minY
  ) {
    return 'ute'
  }
  if (
    minX >= rect.minX &&
    maxX <= rect.maxX &&
    minY >= rect.minY &&
    maxY <= rect.maxY
  ) {
    return 'inne'
  }
  return 'kryss'
}

/** Setter sammen klippede linjestykker til den enkleste geometrien som rommer dem. */
function fromLines(lines: Position[][]): Geometry | null {
  if (lines.length === 0) return null
  if (lines.length === 1) return { type: 'LineString', coordinates: lines[0] }
  return { type: 'MultiLineString', coordinates: lines } as MultiLineString
}

/** Samme for flater: én ringsamling blir Polygon, flere blir MultiPolygon. */
function fromPolygons(
  ...polygons: (Position[][] | null)[]
): Geometry | null {
  const kept = polygons.filter((p): p is Position[][] => p !== null)
  if (kept.length === 0) return null
  if (kept.length === 1) {
    return { type: 'Polygon', coordinates: kept[0] } as Polygon
  }
  return { type: 'MultiPolygon', coordinates: kept } as MultiPolygon
}

/**
 * Klipper en linje mot rektangelet, og returnerer de sammenhengende stykkene
 * som ligger innenfor.
 *
 * En linje som går ut og inn igjen — en sti langs kartkanten, en høydekurve som
 * skjærer hjørnet — blir flere stykker. Å skjøte dem sammen ville gitt en
 * strek tvers over det tomme området utenfor.
 */
export function clipLine(coords: Position[], rect: ClipRect): Position[][] {
  if (coords.length === 0) return []
  // Enkeltpunkter forekommer i kartfiler, og har ingen segmenter å klippe.
  if (coords.length === 1) return inside(coords[0], rect) ? [[coords[0]]] : []

  const parts: Position[][] = []
  let current: Position[] | null = null

  for (let i = 0; i + 1 < coords.length; i++) {
    const seg = clipSegment(coords[i], coords[i + 1], rect)
    if (!seg) {
      // Segmentet ligger helt utenfor: det som kommer etter er et nytt stykke.
      current = null
      continue
    }
    const [a, b] = seg
    const last = current?.[current.length - 1]
    if (current && last && same(last, a)) {
      current.push(b)
    } else {
      current = [a, b]
      parts.push(current)
    }
  }

  return parts
}

/** To punkter som er samme sted, innenfor det flyttall klarer å skille. */
function same(a: Position, b: Position): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

/**
 * Klipper ett linjesegment mot rektangelet (Liang–Barsky).
 *
 * Returnerer den delen av segmentet som er innenfor, eller null om ingen del
 * av det er.
 */
function clipSegment(
  p0: Position,
  p1: Position,
  rect: ClipRect,
): [Position, Position] | null {
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  let t0 = 0
  let t1 = 1

  // Hver kant gir en ulikhet p·t <= q. Er p null, går segmentet parallelt med
  // kanten, og da avgjør q alene om det ligger på riktig side.
  const trim = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }

  if (!trim(-dx, p0[0] - rect.minX)) return null
  if (!trim(dx, rect.maxX - p0[0])) return null
  if (!trim(-dy, p0[1] - rect.minY)) return null
  if (!trim(dy, rect.maxY - p0[1])) return null

  // Endene som ikke ble kuttet, gis tilbake uendret. Regnet ut som
  // `p0 + 1 · d` ville sluttpunktet landet noen flyttallsbit fra p1, og da
  // ville neste segment ikke kjent seg igjen i det: en strek som ligger godt
  // innenfor ville blitt delt i to stykker, med en glipe i skjøten.
  return [
    t0 === 0 ? p0 : [p0[0] + t0 * dx, p0[1] + t0 * dy],
    t1 === 1 ? p1 : [p0[0] + t1 * dx, p0[1] + t1 * dy],
  ]
}

/**
 * Klipper ringene i en flate mot rektangelet.
 *
 * Ytre ring og hull klippes hver for seg. Det holder: snittet av flata med
 * rektangelet er snittet av ytterkanten minus snittet av hullene, og
 * rekkefølgen på ringene er det MapLibre leser hull ut av.
 */
export function clipRings(
  rings: Position[][],
  rect: ClipRect,
): Position[][] | null {
  const outer = clipRing(rings[0] ?? [], rect)
  // Uten ytterkant er det ingen flate igjen, og hullene betyr ingenting.
  if (!outer) return null

  const kept = [outer]
  for (let i = 1; i < rings.length; i++) {
    const hole = clipRing(rings[i], rect)
    if (hole) kept.push(hole)
  }
  return kept
}

/**
 * Klipper én ring mot rektangelet (Sutherland–Hodgman, én kant om gangen).
 *
 * Rektangelet er konvekst, og det er hele forutsetningen algoritmen trenger.
 * En flate som stikker ut og inn igjen blir hengende sammen langs kanten
 * framfor å bli delt i to — for et kartbilde er det nettopp det man vil.
 */
export function clipRing(
  ring: Position[],
  rect: ClipRect,
): Position[] | null {
  // GeoJSON gjentar første punkt til slutt. Algoritmen jobber på en åpen
  // ring, og lukker den igjen på veien ut.
  let out = ring
  if (out.length > 1 && same(out[0], out[out.length - 1])) {
    out = out.slice(0, -1)
  }
  if (out.length < 3) return null

  for (let edge = 0; edge < 4; edge++) {
    out = clipRingEdge(out, edge, rect)
    if (out.length === 0) return null
  }
  if (out.length < 3) return null

  return [...out, [out[0][0], out[0][1]]]
}

/**
 * Ett steg av Sutherland–Hodgman: beholder det som ligger innenfor én kant,
 * og setter inn skjæringspunktet der ringen krysser den.
 *
 * Kantene er 0 = vest, 1 = øst, 2 = sør, 3 = nord.
 */
function clipRingEdge(
  ring: Position[],
  edge: number,
  rect: ClipRect,
): Position[] {
  const keep = (c: Position): boolean => {
    switch (edge) {
      case 0:
        return c[0] >= rect.minX
      case 1:
        return c[0] <= rect.maxX
      case 2:
        return c[1] >= rect.minY
      default:
        return c[1] <= rect.maxY
    }
  }

  const cross = (a: Position, b: Position): Position => {
    switch (edge) {
      case 0:
        return [rect.minX, lerpY(a, b, rect.minX)]
      case 1:
        return [rect.maxX, lerpY(a, b, rect.maxX)]
      case 2:
        return [lerpX(a, b, rect.minY), rect.minY]
      default:
        return [lerpX(a, b, rect.maxY), rect.maxY]
    }
  }

  const out: Position[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    const aIn = keep(a)
    const bIn = keep(b)
    if (aIn) out.push(a)
    if (aIn !== bIn) out.push(cross(a, b))
  }
  return out
}

/** Y-verdien der linja gjennom a og b krysser en gitt x. */
function lerpY(a: Position, b: Position, x: number): number {
  const dx = b[0] - a[0]
  if (dx === 0) return a[1]
  return a[1] + ((x - a[0]) / dx) * (b[1] - a[1])
}

/** X-verdien der linja gjennom a og b krysser en gitt y. */
function lerpX(a: Position, b: Position, y: number): number {
  const dy = b[1] - a[1]
  if (dy === 0) return a[0]
  return a[0] + ((y - a[1]) / dy) * (b[0] - a[0])
}
