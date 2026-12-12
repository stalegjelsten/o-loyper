import { describe, expect, it } from 'vitest'
import type { Feature, LineString, Polygon } from 'geojson'
import {
  bildeBounds,
  byggGeoJsonBlob,
  dekomprimerDel,
  forenkleGeometri,
  serialiserDel,
  slankFeature,
  velgDelerForUtsnitt,
  type Kartdeler,
  type Kartrute,
} from './kartdeler'

describe('slankFeature', () => {
  it('beholder bare sym og fjerner overflødige egenskaper og id', () => {
    const f: Feature = {
      type: 'Feature',
      id: 42,
      properties: {
        sym: 101000,
        otp: 2,
        unicode: false,
        ang: 0,
        col: 5,
        lineWidth: 14,
        creationDate: 12345,
        modificationDate: 67890,
        objectString: 'støy',
        databaseString: 'mer støy',
      },
      geometry: { type: 'Point', coordinates: [8.0, 58.15] },
    }
    slankFeature(f)
    expect(f.id).toBeUndefined()
    expect(f.properties).toEqual({ sym: 101000 })
  })

  it('beholder bare element på symbolelementer', () => {
    const f: Feature = {
      type: 'Feature',
      id: 99,
      properties: { element: '501000-element-0', parentId: 12, extra: true },
      geometry: { type: 'Point', coordinates: [8.0, 58.15] },
    }
    slankFeature(f)
    expect(f.id).toBeUndefined()
    expect(f.properties).toEqual({ element: '501000-element-0' })
  })
})

describe('forenkleGeometri', () => {
  it('fjerner kollineære mellomliggende punkter i en linje, men beholder knekk', () => {
    const linje: LineString = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [1, 0.01],
        [2, -0.01],
        [3, 0],
        [5, 0],
        [5, 4],
      ],
    }
    forenkleGeometri(linje, 0.05)
    expect(linje.coordinates).toEqual([
      [0, 0],
      [5, 0],
      [5, 4],
    ])
  })

  it('holder polygonringer lukket og med minst 4 punkter', () => {
    const flate: Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [5, 0.01],
          [10, 0],
          [10, 5],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    }
    forenkleGeometri(flate, 0.05)
    const ring = flate.coordinates[0]!
    expect(ring.length).toBe(5)
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })
})

describe('serialiserDel og byggGeoJsonBlob', () => {
  it('komprimerer, pakker opp og syr sammen flere deler til gyldig GeoJSON', async () => {
    const lagPunkter = (start: number, n: number): Feature[] =>
      Array.from({ length: n }, (_, i) => ({
        type: 'Feature',
        properties: { sym: start + i },
        geometry: { type: 'Point', coordinates: [8 + i * 0.0001, 58.15] },
      }))

    const delA = await serialiserDel(lagPunkter(100, 30))
    const delB = await serialiserDel(lagPunkter(200, 20))
    const tom = await serialiserDel([])

    expect(delA.antall).toBe(30)
    expect(delB.antall).toBe(20)
    expect(tom.antall).toBe(0)

    const utpakketA = await dekomprimerDel(delA)
    expect(utpakketA.byteLength).toBeGreaterThan(0)

    const blob = await byggGeoJsonBlob([delA, tom, delB])
    const tekst = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(r.error)
      r.readAsText(blob)
    })
    const fc = JSON.parse(tekst) as { type: string; features: Feature[] }
    expect(fc.type).toBe('FeatureCollection')
    expect(fc.features).toHaveLength(50)
    expect(fc.features[0]?.properties).toEqual({ sym: 100 })
    expect(fc.features[49]?.properties).toEqual({ sym: 219 })
  })
})

describe('velgDelerForUtsnitt', () => {
  const lagRute = (id: string, x: number, y: number, antall = 100): Kartrute => ({
    id,
    bounds: [x, y, x + 0.01, y + 0.01],
    bytes: new TextEncoder().encode('{"type":"Feature","properties":{},"geometry":null}'),
    komprimert: false,
    antall,
  })

  const deler: Kartdeler = {
    felles: {
      bytes: new TextEncoder().encode('{"type":"Feature","properties":{},"geometry":null}'),
      komprimert: false,
      antall: 5,
    },
    ruter: [
      lagRute('0_0', 8.0, 58.0),
      lagRute('1_0', 8.01, 58.0),
      lagRute('2_0', 8.02, 58.0),
      lagRute('0_1', 8.0, 58.01),
      lagRute('1_1', 8.01, 58.01),
      lagRute('2_1', 8.02, 58.01),
    ],
  }

  it('velger bare felles + ruter som overlapper synsfeltet', () => {
    const valg = velgDelerForUtsnitt(deler, [8.001, 58.001, 8.005, 58.005])
    expect(valg.nøkkel).toBe('detalj:0_0')
    expect(valg.deler).toHaveLength(2) // felles + 0_0
  })

  it('laster alle synlige ruter i full detalj, også når hele kartet vises', () => {
    const valg = velgDelerForUtsnitt(deler, [7.99, 57.99, 8.05, 58.05])
    expect(valg.nøkkel).toBe('detalj:0_0,1_0,2_0,0_1,1_1,2_1')
    expect(valg.deler).toHaveLength(7) // felles + alle seks rutene
  })
})

describe('bildeBounds', () => {
  it('regner ut omsluttende rektangel også når bildet står på skrå', () => {
    const bounds = bildeBounds({
      blob: new Blob(),
      hjørner: [
        [8.01, 58.16],
        [8.03, 58.155],
        [8.025, 58.14],
        [8.005, 58.145],
      ],
    })
    expect(bounds).toEqual([8.005, 58.14, 8.03, 58.16])
  })
})
