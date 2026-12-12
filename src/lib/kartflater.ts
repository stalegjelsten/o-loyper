/**
 * Skravur og mønster i flatene på skjermkartet, tegnet slik OCAD og trykket gjør.
 *
 * ocad2geojson tegner en flate med skravur (myr, dyrket mark, forbudt område)
 * eller mønster (steinet grunn, åpen mark med spredte trær, frukthage) som en
 * jevn, halvgjennomsiktig flate i én av symbolets farger. Strekene og prikkene
 * som skiller symbolene fra hverandre, blir borte.
 *
 * Her legges skravurstrekene og mønsterelementene ut som egen geometri, med
 * samme mål og samme rutenett som `trykk/ocadTegner.ts` bruker. De følger
 * kartet når det zoomes, slik trykket og OCAD gjør, og ikke skjermpikslene slik
 * et MapLibre-mønster ville gjort.
 *
 * Mønstersymbolene tegnes hele der midtpunktet ligger inne i flata. Er
 * symbolet satt til å klippes ved kanten, stikker de derfor litt utenfor.
 */
import type { Feature, FeatureCollection, Position } from 'geojson'
import type { FilterSpecification, LayerSpecification } from 'maplibre-gl'
import type { OcadKoordinat } from './kartsymboler'
import { ocadPolylinjer, rutestøy } from './trykk/bane'
import type { Polylinje } from './trykk/bane'
import { eksp } from './dobbeltlinjer'

/** OCADs objekttype for flater. */
const FLATEOBJEKT = 3
/** OCADs symboltype for flater. */
const FLATESYMBOL = 3

/** Elementtypene i et symbol. */
const LINJEELEMENT = 1
const FLATEELEMENT = 2
const SIRKELELEMENT = 3
const PRIKKELEMENT = 4

export interface KartflateElement {
  /** 1 linje, 2 flate, 3 sirkel, 4 fylt prikk. */
  type: number
  flags?: number
  color: number
  lineWidth: number
  diameter: number
  coords: OcadKoordinat[]
}

export interface KartflateSymbol {
  symNum: number
  type: number
  fillOn?: boolean
  hatchMode?: number
  hatchColor?: number
  hatchLineWidth?: number
  hatchDist?: number
  hatchAngle1?: number
  hatchAngle2?: number
  structMode?: number
  structDraw?: number
  structWidth?: number
  structHeight?: number
  structAngle?: number
  structIrregularVarX?: number
  structIrregularVarY?: number
  elements?: KartflateElement[]
}

export interface KartflateObjekt {
  sym: number
  objType: number
  /** Dreiningen av skravur og mønster, i tidels grader. */
  ang?: number
  coordinates: OcadKoordinat[]
}

export interface KartflateFarge {
  rgb: string
  renderOrder: number
}

type Lag = LayerSpecification & { metadata?: { sort?: number } }

const mm = (v: number | undefined) => (v ?? 0) / 100
const rad = (tidelsGrader: number | undefined) => (((tidelsGrader ?? 0) / 10) * Math.PI) / 180

const harSkravur = (s: KartflateSymbol) => (s.hatchMode ?? 0) > 0 && mm(s.hatchDist) > 0
const harMønster = (s: KartflateSymbol) =>
  (s.structMode ?? 0) > 0 &&
  (s.elements?.length ?? 0) > 0 &&
  mm(s.structWidth) > 0 &&
  mm(s.structHeight) > 0

/** Flatesymbolene med skravur eller mønster, etter symbolnummer. */
function mønstrede(symbols: KartflateSymbol[]): Map<number, KartflateSymbol> {
  const ut = new Map<number, KartflateSymbol>()
  for (const s of symbols) {
    if (s.type === FLATESYMBOL && (harSkravur(s) || harMønster(s))) ut.set(s.symNum, s)
  }
  return ut
}

/**
 * Lagene som tegner skravuren og mønsteret, i stedet for ocad2geojsons
 * halvgjennomsiktige flate. Arbeidet gjøres på plass i `style`.
 *
 * `skala` er ocad2geojsons skalafaktor (kartets målestokk / 15 000).
 */
export function flatemønsterlag(
  style: LayerSpecification[],
  symbols: KartflateSymbol[],
  colors: KartflateFarge[],
  skala: number,
): void {
  const flater = mønstrede(symbols)
  if (flater.size === 0) return

  const ut: Lag[] = []
  for (const layer of style as Lag[]) {
    const sym = Number(/^symbol-(\d+)$/.exec(layer.id)?.[1])
    const s = flater.get(sym)
    if (!s || layer.type !== 'fill') {
      ut.push(layer)
      continue
    }
    // Den halvgjennomsiktige flata var bare en etterligning av skravuren. Et
    // jevnt fyll under strekene beholdes.
    if (s.fillOn) ut.push(layer)
    const kilde = { source: layer.source, ...('source-layer' in layer ? { 'source-layer': layer['source-layer'] } : {}) }
    ut.push(...lagFor(s, colors, skala, kilde))
  }

  // Lagene står sortert etter fargenes plass i fargetabellen. Sorteringen er
  // stabil, så resten står som før.
  ut.sort((a, b) => (b.metadata?.sort ?? 0) - (a.metadata?.sort ?? 0))
  style.length = 0
  style.push(...ut)
}

function lagFor(
  s: KartflateSymbol,
  colors: KartflateFarge[],
  skala: number,
  kilde: { source: string; 'source-layer'?: string },
): Lag[] {
  const lag: Lag[] = []
  const bredde = (v: number) => eksp((v / 10) * skala)
  const filter = (element: string): FilterSpecification => ['==', ['get', 'element'], element]

  const hc = colors[s.hatchColor ?? -1]
  if (harSkravur(s) && hc && (s.hatchLineWidth ?? 0) > 0) {
    lag.push({
      id: `symbol-${s.symNum}-skravur`,
      type: 'line',
      ...kilde,
      filter: filter(skravurId(s.symNum)),
      layout: { 'line-cap': 'butt' },
      paint: { 'line-color': hc.rgb, 'line-width': bredde(s.hatchLineWidth!) },
      metadata: { sort: hc.renderOrder },
    } as Lag)
  }

  if (harMønster(s)) {
    s.elements!.forEach((e, i) => {
      const c = colors[e.color]
      if (!c) return
      const id = `symbol-${s.symNum}-monster-${i}`
      const f = filter(mønsterId(s.symNum, i))
      const meta = { sort: c.renderOrder }
      switch (e.type) {
        case PRIKKELEMENT:
          if (e.diameter <= 0) return
          lag.push({
            id,
            type: 'circle',
            ...kilde,
            filter: f,
            paint: {
              'circle-color': c.rgb,
              'circle-radius': bredde(e.diameter / 2),
              'circle-pitch-alignment': 'map',
            },
            metadata: meta,
          } as Lag)
          return
        case SIRKELELEMENT: {
          // Diameteren er ytterkanten av ringen. MapLibre legger streken
          // utenfor radien.
          const r = e.diameter / 2 - e.lineWidth
          if (r <= 0 || e.lineWidth <= 0) return
          lag.push({
            id,
            type: 'circle',
            ...kilde,
            filter: f,
            paint: {
              'circle-opacity': 0,
              'circle-radius': bredde(r),
              'circle-stroke-color': c.rgb,
              'circle-stroke-width': bredde(e.lineWidth),
              'circle-pitch-alignment': 'map',
            },
            metadata: meta,
          } as Lag)
          return
        }
        case LINJEELEMENT: {
          if (e.lineWidth <= 0) return
          const rund = e.flags === 1
          lag.push({
            id,
            type: 'line',
            ...kilde,
            filter: f,
            layout: {
              'line-cap': rund ? 'round' : 'butt',
              'line-join': rund ? 'round' : e.flags === 4 ? 'miter' : 'bevel',
            },
            paint: { 'line-color': c.rgb, 'line-width': bredde(e.lineWidth) },
            metadata: meta,
          } as Lag)
          return
        }
        case FLATEELEMENT:
          lag.push({
            id,
            type: 'fill',
            ...kilde,
            filter: f,
            paint: { 'fill-color': c.rgb },
            metadata: meta,
          } as Lag)
          return
      }
    })
  }
  return lag
}

const skravurId = (sym: number) => `${sym}-skravur`
const mønsterId = (sym: number, i: number) => `${sym}-monster-${i}`

/**
 * Legger skravurstrekene og mønsterelementene til flatene i `objects` ut som
 * nye objekter i `features`.
 *
 * `tilKart` regner et punkt i kart-millimeter om til koordinatene
 * GeoJSON-dataene står i.
 */
export function leggUtFlatemønstre(
  objects: KartflateObjekt[],
  symbols: KartflateSymbol[],
  features: FeatureCollection,
  tilKart: (x: number, y: number) => Position,
  /** Kalles for hvert objekt som fikk mønster, med plassen det første står på. */
  lagtUt?: (objekt: number, fra: number) => void,
): void {
  const flater = mønstrede(symbols)
  if (flater.size === 0) return

  for (let nr = 0; nr < objects.length; nr++) {
    const o = objects[nr]!
    const fra = features.features.length
    if (o.objType !== FLATEOBJEKT) continue
    const s = flater.get(o.sym)
    if (!s) continue
    const ringer = ocadPolylinjer(o.coordinates, true)
    if (ringer.length === 0) continue
    const dreining = rad(o.ang)

    if (harSkravur(s)) {
      const streker: Position[][] = []
      const vinkler = [rad(s.hatchAngle1) + dreining]
      if (s.hatchMode === 2) vinkler.push(rad(s.hatchAngle2) + dreining)
      for (const v of vinkler) skravur(ringer, v, mm(s.hatchDist), streker, tilKart)
      if (streker.length > 0) {
        features.features.push(nytt(skravurId(s.symNum), { type: 'MultiLineString', coordinates: streker }))
      }
    }

    if (harMønster(s)) {
      for (const f of mønster(s, ringer, dreining, tilKart)) features.features.push(f)
    }
    if (lagtUt && features.features.length > fra) lagtUt(nr, fra)
  }
}

function nytt(element: string, geometry: Feature['geometry']): Feature {
  return { type: 'Feature', properties: { element }, geometry }
}

/** Ringene sett i et dreid system: u langs radene, v på tvers. */
interface Dreid {
  cos: number
  sin: number
  u: Float64Array[]
  v: Float64Array[]
  minU: number
  maxU: number
  minV: number
  maxV: number
}

function drei(ringer: Polylinje[], vinkel: number): Dreid {
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  const d: Dreid = { cos, sin, u: [], v: [], minU: Infinity, maxU: -Infinity, minV: Infinity, maxV: -Infinity }
  for (const r of ringer) {
    const u = new Float64Array(r.x.length)
    const v = new Float64Array(r.x.length)
    for (let i = 0; i < r.x.length; i++) {
      const x = r.x[i]!
      const y = r.y[i]!
      u[i] = x * cos + y * sin
      v[i] = -x * sin + y * cos
      if (u[i]! < d.minU) d.minU = u[i]!
      if (u[i]! > d.maxU) d.maxU = u[i]!
      if (v[i]! < d.minV) d.minV = v[i]!
      if (v[i]! > d.maxV) d.maxV = v[i]!
    }
    d.u.push(u)
    d.v.push(v)
  }
  return d
}

/**
 * Hvor linja v = konstant krysser kanten, sortert langs u. Annethvert stykke
 * mellom kryssene ligger inne i flata; hull regnes som utenfor.
 */
function kryss(d: Dreid, v: number): number[] {
  const ut: number[] = []
  for (let r = 0; r < d.u.length; r++) {
    const us = d.u[r]!
    const vs = d.v[r]!
    for (let i = 0, j = us.length - 1; i < us.length; j = i++) {
      const vi = vs[i]!
      const vj = vs[j]!
      if (vi > v !== vj > v) ut.push(us[i]! + ((v - vi) * (us[j]! - us[i]!)) / (vj - vi))
    }
  }
  return ut.sort((a, b) => a - b)
}

/**
 * Parallelle streker klippet mot flata.
 *
 * Strekene ligger i et fast rutenett som går gjennom kartets origo, ikke
 * gjennom hjørnet av flata, slik at to flater inntil hverandre får strekene på
 * samme høyde — som i trykket.
 */
function skravur(
  ringer: Polylinje[],
  vinkel: number,
  avstand: number,
  ut: Position[][],
  tilKart: (x: number, y: number) => Position,
): void {
  const d = drei(ringer, vinkel)
  const { cos, sin } = d
  const punkt = (u: number, v: number) => tilKart(u * cos - v * sin, u * sin + v * cos)
  for (let j = Math.ceil(d.minV / avstand); j * avstand <= d.maxV; j++) {
    const v = j * avstand
    const k = kryss(d, v)
    for (let i = 0; i + 1 < k.length; i += 2) {
      if (k[i + 1]! - k[i]! <= 0) continue
      ut.push([punkt(k[i]!, v), punkt(k[i + 1]!, v)])
    }
  }
}

/** Mønsterelementene i flata, ett objekt per element i symbolet. */
function mønster(
  s: KartflateSymbol,
  ringer: Polylinje[],
  dreining: number,
  tilKart: (x: number, y: number) => Position,
): Feature[] {
  const bredde = mm(s.structWidth)
  const høyde = mm(s.structHeight)
  const vinkel = rad(s.structAngle) + dreining
  const variasjonX = ((s.structIrregularVarX ?? 0) / 100) * bredde
  const variasjonY = ((s.structIrregularVarY ?? 0) / 100) * høyde
  const d = drei(ringer, vinkel)
  const { cos, sin } = d

  // Midtpunktene i rutenettet som ligger inne i flata, i kart-millimeter.
  const sentre: [number, number][] = []
  for (let j = Math.ceil(d.minV / høyde); j * høyde <= d.maxV; j++) {
    const k = kryss(d, j * høyde)
    if (k.length < 2) continue
    // Modus 2 forskyver annenhver rad en halv rute.
    const skift = s.structMode === 2 && j % 2 !== 0 ? bredde / 2 : 0
    let stykke = 0
    for (let i = Math.ceil((k[0]! - skift) / bredde); i * bredde + skift <= k[k.length - 1]!; i++) {
      const u0 = i * bredde + skift
      while (stykke < k.length && k[stykke]! <= u0) stykke++
      // Inne når et odde antall kryss ligger før punktet.
      if (stykke % 2 === 0) continue
      const u = u0 + (variasjonX > 0 ? rutestøy(i, j, 1) * variasjonX : 0)
      const v = j * høyde + (variasjonY > 0 ? rutestøy(i, j, 2) * variasjonY : 0)
      sentre.push([u * cos - v * sin, u * sin + v * cos])
    }
  }
  if (sentre.length === 0) return []

  const ut: Feature[] = []
  s.elements!.forEach((e, i) => {
    const element = mønsterId(s.symNum, i)
    // Et punkt i elementet, dreid med mønsteret og flyttet til et midtpunkt.
    const plasser = (x: number, y: number, [cx, cy]: [number, number]) =>
      tilKart(cx + x * cos - y * sin, cy + x * sin + y * cos)

    if (e.type === PRIKKELEMENT || e.type === SIRKELELEMENT) {
      const c = e.coords[0] ?? [0, 0]
      const x = mm(c[0])
      const y = mm(c[1])
      ut.push(nytt(element, { type: 'MultiPoint', coordinates: sentre.map((m) => plasser(x, y, m)) }))
      return
    }
    const deler = ocadPolylinjer(e.coords, e.type === FLATEELEMENT)
    if (deler.length === 0) return
    const flytt = (p: Polylinje, m: [number, number]) => p.x.map((x, n) => plasser(x, p.y[n]!, m))
    if (e.type === LINJEELEMENT) {
      const linjer: Position[][] = []
      for (const m of sentre) for (const p of deler) linjer.push(flytt(p, m))
      ut.push(nytt(element, { type: 'MultiLineString', coordinates: linjer }))
    } else if (e.type === FLATEELEMENT) {
      const flater: Position[][][] = []
      for (const m of sentre) flater.push(deler.map((p) => flytt(p, m)))
      ut.push(nytt(element, { type: 'MultiPolygon', coordinates: flater }))
    }
  })
  return ut
}
