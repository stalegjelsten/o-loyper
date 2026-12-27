/// <reference lib="webworker" />
import type { Feature, FeatureCollection } from 'geojson'
import { clipFeatures, klippboksMm, type ClipRect } from './clipGeoJson'
import { mmBoksTilWorld, mmToSynth, worldToSynth, type MapCrs } from './geo'
import { DELING_TERSKEL, forenkleGeometri, serialiserDel, type Kartrute } from './kartdeler'
import { indeksBuffere } from './kartgjenkjenning'
import type { ClipBox, OcadMapResult } from './ocadMap'
import { byggOmapIndeks, byggOmapStil, omapObjekterTilGeoJson } from './omapGeoJson'
import { lesOmapFil, type OmapObjekt } from './omapLes'
import { omapNordlinjegitter, tegnOmap } from './trykk/omapTegner'
import { byggKartgeometri, geometriutstrekning, type Kartgeometri } from './karttrekanter'

const OBJEKTER_PER_RUTE = 1_800
const FORENKLING_MM = 0.035

export interface OmapWorkerRequest {
  buffer: ArrayBuffer
  clip?: ClipBox
  /** Se `OcadWorkerRequest.trekanter`. */
  trekanter?: { kanter: boolean } | null
}

type WorkerReply =
  | { ok: true; result: OcadMapResult }
  | { ok: false; error: string }

self.onmessage = async (ev: MessageEvent<OmapWorkerRequest>) => {
  try {
    const kart = lesOmapFil(ev.data.buffer)
    const mapCrs = kart.crs
    const objectCount = kart.objekter.length

    // Filtrer bort skjulte symboler og tekstobjekter (tekst utelates på skjerm).
    kart.objekter = kart.objekter.filter((o) => {
      if (o.type === 4 || o.punkter.length === 0) return false
      const s = kart.symboler.get(o.symbol)
      return Boolean(s && !s.skjult && s.type !== 8)
    })

    // Nordlinjene som rutenett, målt på hele kartet før klippingen.
    const nordlinjer = omapNordlinjegitter(kart)

    // Første klipping: sil ut objekter utenfor løypeområdet i kart-mm.
    const box = ev.data.clip ? clipObjekter(kart.objekter, ev.data.clip, mapCrs) : null

    // Bygg detaljindeks til automatiske postbeskrivelsesforslag.
    const indeks = byggOmapIndeks(kart)

    let geometri: Kartgeometri | null = null
    if (ev.data.trekanter) {
      try {
        const tegnet = tegnOmap(kart)
        const rgb = new Map(kart.farger.map((f) => [f.prioritet, f.rgb]))
        geometri = byggKartgeometri(
          tegnet.liste,
          tegnet.farger,
          (nr) => [...(rgb.get(nr) ?? [0, 0, 0])] as [number, number, number],
          tegnet.utstrekning,
          {
            kanter: ev.data.trekanter.kanter,
            utsnitt: ev.data.clip ? klippboksMm(ev.data.clip, mapCrs) : null,
          },
        )
      } catch (err) {
        // Heller kartet med MapLibres lag enn ikke noe kart.
        console.error('[karttegner]', err)
      }
    }
    if (geometri) {
      const dataBounds = geometriutstrekning(geometri, (x, y) => mmToSynth(x, y, mapCrs))
      const result: OcadMapResult = {
        data: new Blob([]),
        geometri,
        style: [],
        crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
        bounds: box ? clampBounds(dataBounds, box, mapCrs) : dataBounds,
        objectCount,
        keptCount: kart.objekter.length,
        format: 'omap',
        ...(indeks ? { indeks } : {}),
      }
      self.postMessage({ ok: true, result } satisfies WorkerReply, [
        geometri.hjørner,
        geometri.indekser,
        ...(indeks ? indeksBuffere(indeks) : []),
      ])
      return
    }

    const toleranseM = FORENKLING_MM * (mapCrs.scale / 1000)

    if (kart.objekter.length > DELING_TERSKEL) {
      const alle = kart.objekter
      const { fellesIndekser, ruterIndekser } = delIRutenett(alle)
      const brukteFyll = new Set<number>()
      const brukteLinjer = new Set<string>()
      const dataBounds: [number, number, number, number] = [
        Infinity,
        Infinity,
        -Infinity,
        -Infinity,
      ]
      let keptCount = 0

      const konverter = (indekser: number[]) => {
        if (indekser.length === 0) {
          return {
            features: [] as Feature[],
            bounds: [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number],
          }
        }
        const bunt = indekser.map((idx) => alle[idx]!)
        const del = omapObjekterTilGeoJson(kart, bunt, mapCrs)
        for (const c of del.brukteFyll) brukteFyll.add(c)
        for (const l of del.brukteLinjer) brukteLinjer.add(l)
        if (box) clipFeatures(del.geojson, box)
        for (const f of del.geojson.features) {
          if (f.geometry) forenkleGeometri(f.geometry, toleranseM)
        }
        const b = projectInPlace(del.geojson, mapCrs)
        return { features: del.geojson.features, bounds: b }
      }

      const fellesKonv = konverter(fellesIndekser)
      utvidBounds(dataBounds, fellesKonv.bounds)
      keptCount += fellesKonv.features.length
      const felles = await serialiserDel(fellesKonv.features)

      const ruter: Kartrute[] = []
      for (const { id, indekser } of ruterIndekser) {
        const konv = konverter(indekser)
        if (konv.features.length === 0) continue
        utvidBounds(dataBounds, konv.bounds)
        keptCount += konv.features.length
        const del = await serialiserDel(konv.features)
        ruter.push({ id, bounds: konv.bounds, ...del })
      }

      const bounds = box ? clampBounds(dataBounds, box, mapCrs) : dataBounds
      const style = byggOmapStil(kart, brukteFyll, brukteLinjer)
      const result: OcadMapResult = {
        data: new Blob(['{"type":"FeatureCollection","features":[]}'], {
          type: 'application/json',
        }),
        deler: { felles, ruter },
        style,
        crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
        bounds,
        objectCount,
        keptCount,
        format: 'omap',
        ...(indeks ? { indeks } : {}),
      }

      const overfør: Transferable[] = []
      const leggBuffer = (bytes: Uint8Array) => {
        if (bytes.byteLength > 0 && bytes.buffer instanceof ArrayBuffer) {
          overfør.push(bytes.buffer)
        }
      }
      leggBuffer(felles.bytes)
      for (const r of ruter) leggBuffer(r.bytes)
      if (indeks) overfør.push(...indeksBuffere(indeks))

      self.postMessage({ ok: true, result } satisfies WorkerReply, overfør)
      return
    }

    const del = omapObjekterTilGeoJson(kart, kart.objekter, mapCrs)
    if (box) clipFeatures(del.geojson, box)
    for (const f of del.geojson.features) {
      if (f.geometry) forenkleGeometri(f.geometry, toleranseM)
    }
    const dataBounds = projectInPlace(del.geojson, mapCrs)
    const bounds = box ? clampBounds(dataBounds, box, mapCrs) : dataBounds
    const style = byggOmapStil(kart, del.brukteFyll, del.brukteLinjer)
    const keptCount = del.geojson.features.length
    const blob = new Blob([JSON.stringify(del.geojson)], { type: 'application/json' })

    const result: OcadMapResult = {
      data: blob,
      style,
      crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
      bounds,
      objectCount,
      keptCount,
      format: 'omap',
      ...(indeks ? { indeks } : {}),
    }
    self.postMessage(
      { ok: true, result } satisfies WorkerReply,
      indeks ? indeksBuffere(indeks) : [],
    )
  } catch (err) {
    self.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkerReply)
  }
}

function objektBoks(o: OmapObjekt): [number, number, number, number] | null {
  if (o.punkter.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of o.punkter) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return [minX, minY, maxX, maxY]
}

function clipObjekter(objekter: OmapObjekt[], clip: ClipBox, crs: MapCrs): ClipRect {
  const { minX, minY, maxX, maxY } = klippboksMm(clip, crs)

  let skriv = 0
  for (let les = 0; les < objekter.length; les++) {
    const o = objekter[les]!
    const b = objektBoks(o)
    if (b && b[0] <= maxX && b[2] >= minX && b[1] <= maxY && b[3] >= minY) {
      objekter[skriv++] = o
    }
  }
  objekter.length = skriv
  return mmBoksTilWorld({ minX, minY, maxX, maxY }, crs)
}

function delIRutenett(objekter: OmapObjekt[]): {
  fellesIndekser: number[]
  ruterIndekser: { id: string; indekser: number[] }[]
} {
  const n = objekter.length
  const bokser = new Float64Array(n * 4)
  let extMinX = Infinity
  let extMinY = Infinity
  let extMaxX = -Infinity
  let extMaxY = -Infinity

  for (let i = 0; i < n; i++) {
    const b = objektBoks(objekter[i]!)
    const off = i * 4
    if (!b) {
      bokser[off] = NaN
      continue
    }
    bokser[off] = b[0]
    bokser[off + 1] = b[1]
    bokser[off + 2] = b[2]
    bokser[off + 3] = b[3]
    if (b[0] < extMinX) extMinX = b[0]
    if (b[1] < extMinY) extMinY = b[1]
    if (b[2] > extMaxX) extMaxX = b[2]
    if (b[3] > extMaxY) extMaxY = b[3]
  }

  const bredde = Math.max(1, extMaxX - extMinX)
  const høyde = Math.max(1, extMaxY - extMinY)
  const målCeller = Math.max(4, Math.min(64, Math.ceil(n / OBJEKTER_PER_RUTE)))
  const forhold = bredde / høyde
  const kolonner = Math.max(2, Math.min(10, Math.round(Math.sqrt(målCeller * forhold))))
  const rader = Math.max(2, Math.min(10, Math.round(målCeller / kolonner)))
  const celleB = bredde / kolonner
  const celleH = høyde / rader

  const fellesIndekser: number[] = []
  const ruter: number[][] = Array.from({ length: kolonner * rader }, () => [])

  for (let i = 0; i < n; i++) {
    const off = i * 4
    const minX = bokser[off]!
    if (!Number.isFinite(minX)) continue
    const minY = bokser[off + 1]!
    const maxX = bokser[off + 2]!
    const maxY = bokser[off + 3]!
    if (maxX - minX > celleB || maxY - minY > celleH) {
      fellesIndekser.push(i)
      continue
    }
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const gx = Math.min(kolonner - 1, Math.max(0, Math.floor((cx - extMinX) / celleB)))
    const gy = Math.min(rader - 1, Math.max(0, Math.floor((cy - extMinY) / celleH)))
    ruter[gy * kolonner + gx]!.push(i)
  }

  const ruterIndekser: { id: string; indekser: number[] }[] = []
  for (let gy = 0; gy < rader; gy++) {
    for (let gx = 0; gx < kolonner; gx++) {
      const indekser = ruter[gy * kolonner + gx]!
      if (indekser.length > 0) ruterIndekser.push({ id: `${gx}_${gy}`, indekser })
    }
  }
  return { fellesIndekser, ruterIndekser }
}

function utvidBounds(
  mål: [number, number, number, number],
  b: [number, number, number, number],
): void {
  if (!Number.isFinite(b[0])) return
  if (b[0] < mål[0]) mål[0] = b[0]
  if (b[1] < mål[1]) mål[1] = b[1]
  if (b[2] > mål[2]) mål[2] = b[2]
  if (b[3] > mål[3]) mål[3] = b[3]
}

function clampBounds(
  data: [number, number, number, number],
  box: ClipRect,
  crs: MapCrs,
): [number, number, number, number] {
  const [west, south] = worldToSynth(box.minX, box.minY, crs)
  const [east, north] = worldToSynth(box.maxX, box.maxY, crs)
  if (!Number.isFinite(data[0])) return [west, south, east, north]
  return [
    Math.max(data[0], west),
    Math.max(data[1], south),
    Math.min(data[2], east),
    Math.min(data[3], north),
  ]
}

function projectInPlace(
  geojson: FeatureCollection,
  crs: MapCrs,
): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [råLon, råLat] = worldToSynth(coords[0], coords[1], crs)
      const lon = Math.round(råLon * 1e6) / 1e6
      const lat = Math.round(råLat * 1e6) / 1e6
      coords[0] = lon
      coords[1] = lat
      if (lon < minX) minX = lon
      if (lat < minY) minY = lat
      if (lon > maxX) maxX = lon
      if (lat > maxY) maxY = lat
      return
    }
    for (const c of coords) walk(c)
  }

  for (const f of geojson.features) {
    const geometry = f.geometry
    if (!geometry) continue
    if (geometry.type === 'GeometryCollection') {
      for (const inner of geometry.geometries) {
        if ('coordinates' in inner) walk(inner.coordinates)
      }
    } else {
      walk(geometry.coordinates)
    }
  }
  return [minX, minY, maxX, maxY]
}
