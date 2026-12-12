import { describe, expect, it } from 'vitest'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import {
  clipFeatures,
  clipGeometry,
  clipLine,
  clipRing,
  clipRings,
  type ClipRect,
} from './clipGeoJson'

/** Et rektangel fra origo, stort nok til at tallene er lette å regne i hodet. */
const rect: ClipRect = { minX: 0, minY: 0, maxX: 10, maxY: 10 }

const feature = (geometry: Geometry): Feature => ({
  type: 'Feature',
  properties: {},
  geometry,
})

const samling = (...geometries: Geometry[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: geometries.map(feature),
})

describe('linjer', () => {
  it('kutter ved kanten', () => {
    // Linja går fra godt utenfor til midt inne i området.
    expect(
      clipLine(
        [
          [-5, 5],
          [5, 5],
        ],
        rect,
      ),
    ).toEqual([
      [
        [0, 5],
        [5, 5],
      ],
    ])
  })

  it('deler en linje som går ut og inn igjen', () => {
    // En sti som svinger utenfor kartkanten og kommer tilbake. Å skjøte de to
    // stykkene sammen ville gitt en strek tvers over det tomme utenfor.
    const parts = clipLine(
      [
        [5, 5],
        [15, 5],
        [15, 8],
        [5, 8],
      ],
      rect,
    )
    expect(parts).toEqual([
      [
        [5, 5],
        [10, 5],
      ],
      [
        [10, 8],
        [5, 8],
      ],
    ])
  })

  it('holder et gjennomgående strekk sammenhengende', () => {
    // Tre punkter innenfor skal bli ett stykke, ikke tre segmenter.
    expect(
      clipLine(
        [
          [1, 1],
          [5, 5],
          [9, 9],
        ],
        rect,
      ),
    ).toEqual([
      [
        [1, 1],
        [5, 5],
        [9, 9],
      ],
    ])
  })

  it('kaster en linje som går forbi utenfor', () => {
    expect(
      clipLine(
        [
          [-5, 20],
          [15, 20],
        ],
        rect,
      ),
    ).toEqual([])
  })

  it('klipper et strekk som krysser hele området', () => {
    expect(
      clipLine(
        [
          [-10, 5],
          [20, 5],
        ],
        rect,
      ),
    ).toEqual([
      [
        [0, 5],
        [10, 5],
      ],
    ])
  })

  it('beholder et enkeltpunkt som ligger inne', () => {
    // Degenererte linjer med ett punkt forekommer i kartfiler.
    expect(clipLine([[5, 5]], rect)).toEqual([[[5, 5]]])
    expect(clipLine([[50, 5]], rect)).toEqual([])
  })
})

describe('flater', () => {
  it('lar ringen følge kanten', () => {
    // Halve flata ligger utenfor; det som blir igjen skal være lukket og
    // følge kartkanten i rett linje.
    const ring = clipRing(
      [
        [5, 5],
        [15, 5],
        [15, 8],
        [5, 8],
        [5, 5],
      ],
      rect,
    )
    expect(ring).not.toBeNull()
    expect(ring![0]).toEqual(ring![ring!.length - 1])
    for (const c of ring!) {
      expect(c[0]).toBeLessThanOrEqual(10)
      expect(c[0]).toBeGreaterThanOrEqual(0)
    }
    expect(ring).toContainEqual([10, 5])
    expect(ring).toContainEqual([10, 8])
  })

  it('kaster en flate som ligger utenfor', () => {
    expect(
      clipRing(
        [
          [20, 20],
          [30, 20],
          [30, 30],
          [20, 20],
        ],
        rect,
      ),
    ).toBeNull()
  })

  it('beholder hull, klippet for seg', () => {
    // Ytterkanten dekker hele området og mer; hullet stikker ut i øst.
    const rings = clipRings(
      [
        [
          [-5, -5],
          [15, -5],
          [15, 15],
          [-5, 15],
          [-5, -5],
        ],
        [
          [5, 4],
          [15, 4],
          [15, 6],
          [5, 6],
          [5, 4],
        ],
      ],
      rect,
    )
    expect(rings).not.toBeNull()
    expect(rings).toHaveLength(2)
    for (const c of rings![1]) expect(c[0]).toBeLessThanOrEqual(10)
  })

  it('mister hullet, men beholder flata, når hullet faller utenfor', () => {
    const rings = clipRings(
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
        [
          [20, 20],
          [25, 20],
          [25, 25],
          [20, 20],
        ],
      ],
      rect,
    )
    expect(rings).toHaveLength(1)
  })

  it('gir ingen flate uten ytterkant', () => {
    expect(clipRings([], rect)).toBeNull()
  })
})

describe('geometri', () => {
  it('lar det som er helt innenfor stå urørt', () => {
    // Kartet har titusenvis av objekter, og de aller fleste ligger godt inne.
    // De skal ikke kopieres — minnet er knappest der.
    const geometry: Geometry = {
      type: 'LineString',
      coordinates: [
        [1, 1],
        [2, 2],
      ],
    }
    expect(clipGeometry(geometry, rect)).toBe(geometry)
  })

  it('kaster det som er helt utenfor', () => {
    expect(
      clipGeometry(
        { type: 'Point', coordinates: [50, 50] },
        rect,
      ),
    ).toBeNull()
  })

  it('gir MultiLineString når linja blir flere stykker', () => {
    const clipped = clipGeometry(
      {
        type: 'LineString',
        coordinates: [
          [5, 5],
          [15, 5],
          [15, 8],
          [5, 8],
        ],
      },
      rect,
    )
    expect(clipped?.type).toBe('MultiLineString')
  })

  it('klipper delene i en MultiPolygon hver for seg', () => {
    const clipped = clipGeometry(
      {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [1, 1],
              [3, 1],
              [3, 3],
              [1, 1],
            ],
          ],
          [
            [
              [40, 40],
              [45, 40],
              [45, 45],
              [40, 40],
            ],
          ],
        ],
      },
      rect,
    )
    // Bare den ene delen er innenfor, og da er Polygon den enkleste formen.
    expect(clipped?.type).toBe('Polygon')
  })

  it('siler punktene i en MultiPoint', () => {
    const clipped = clipGeometry(
      {
        type: 'MultiPoint',
        coordinates: [
          [5, 5],
          [50, 5],
        ],
      },
      rect,
    )
    expect(clipped).toEqual({ type: 'MultiPoint', coordinates: [[5, 5]] })
  })
})

describe('samlingen', () => {
  it('fjerner objektene som faller utenfor, og teller dem', () => {
    const fc = samling(
      { type: 'Point', coordinates: [5, 5] },
      { type: 'Point', coordinates: [50, 50] },
      {
        type: 'LineString',
        coordinates: [
          [-5, 5],
          [5, 5],
        ],
      },
    )
    expect(clipFeatures(fc, rect)).toBe(1)
    expect(fc.features).toHaveLength(2)
    expect(fc.features[1].geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [0, 5],
        [5, 5],
      ],
    })
  })

  it('holder ingen koordinat utenfor rektangelet etter klipping', () => {
    const fc = samling(
      {
        type: 'LineString',
        coordinates: [
          [-20, 5],
          [30, 5],
        ],
      },
      {
        type: 'Polygon',
        coordinates: [
          [
            [-5, -5],
            [15, -5],
            [15, 15],
            [-5, 15],
            [-5, -5],
          ],
        ],
      },
    )
    clipFeatures(fc, rect)

    const walk = (coords: unknown): void => {
      if (!Array.isArray(coords)) return
      if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
        expect(coords[0]).toBeGreaterThanOrEqual(rect.minX)
        expect(coords[0]).toBeLessThanOrEqual(rect.maxX)
        expect(coords[1]).toBeGreaterThanOrEqual(rect.minY)
        expect(coords[1]).toBeLessThanOrEqual(rect.maxY)
        return
      }
      for (const inner of coords) walk(inner)
    }
    for (const f of fc.features) {
      if (f.geometry && 'coordinates' in f.geometry) walk(f.geometry.coordinates)
    }
  })
})
