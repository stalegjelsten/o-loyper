import { describe, expect, it } from 'vitest'
import type { FeatureCollection, MultiLineString } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import { TRINN, leggUtKartstreker, trinngrenser } from './kartstreker'
import { mønstermål } from './trykk/strekmonster'
import type { KartstrekObjekt, KartstrekSymbol } from './kartstreker'
import type { OcadKoordinat } from './kartsymboler'

// Liten sti og et gjerde, med målene fra et ekte ISOM-kart.
const symboler: KartstrekSymbol[] = [
  { symNum: 506000, type: 2, mainLength: 150, endLength: 150, mainGap: 38, minSym: -1 },
  { symNum: 516000, type: 2, mainLength: 300, endLength: 150, mainGap: 0 },
]

const linje = (...punkter: [number, number][]): OcadKoordinat[] =>
  punkter.map(([x, y]) => [x * 100, y * 100])

function oppsett(objekter: KartstrekObjekt[]) {
  const data: FeatureCollection = {
    type: 'FeatureCollection',
    features: objekter.map((o, i) => ({
      type: 'Feature',
      id: i + 1,
      properties: { sym: o.sym },
      geometry: {
        type: 'LineString',
        coordinates: o.coordinates.map((c) => [c[0]! / 100, c[1]! / 100]),
      },
    })),
  }
  const lag = (sym: number): LayerSpecification => ({
    id: `symbol-${sym}`,
    type: 'line',
    source: 'kart',
    paint: { 'line-width': 1, 'line-dasharray': [5, 1] },
  })
  const style = [lag(506000), lag(516000)]
  leggUtKartstreker(objekter, symboler, data, style, (x, y) => [x, y])
  return { data, style }
}

describe('leggUtKartstreker', () => {
  it('deler en kort sti i to streker med mellomrommet midt på', () => {
    const { data } = oppsett([{ sym: 506000, objType: 2, coordinates: linje([0, 0], [2.4, 0]) }])
    const g = data.features[0]!.geometry as MultiLineString
    expect(g.type).toBe('MultiLineString')
    expect(g.coordinates).toHaveLength(2)
    expect(g.coordinates[0]![0]).toEqual([0, 0])
    expect(g.coordinates[1]!.at(-1)![0]).toBeCloseTo(2.4)
    expect(g.coordinates[0]!.at(-1)![0]).toBeCloseTo(1.2 - 0.19)
    expect(g.coordinates[1]![0]![0]).toBeCloseTo(1.2 + 0.19)
  })

  it('følger knekkene i stien inne i en strek', () => {
    const { data } = oppsett([
      { sym: 506000, objType: 2, coordinates: linje([0, 0], [3, 0], [3, 3]) },
    ])
    const g = data.features[0]!.geometry as MultiLineString
    expect(g.coordinates.some((bit) => bit.some(([x, y]) => x === 3 && y === 0))).toBe(true)
  })

  it('tar bort MapLibre-stiplingen fra stien, men lar andre symboler være', () => {
    const { data, style } = oppsett([
      { sym: 516000, objType: 2, coordinates: linje([0, 0], [20, 0]) },
    ])
    expect(style[0]!.paint).not.toHaveProperty('line-dasharray')
    expect(style[1]!.paint).toHaveProperty('line-dasharray')
    expect(data.features[0]!.geometry.type).toBe('LineString')
  })

  it('lar en sti som er for kort til et mellomrom stå hel', () => {
    const { data } = oppsett([{ sym: 506000, objType: 2, coordinates: linje([0, 0], [1, 0]) }])
    expect(data.features[0]!.geometry.type).toBe('LineString')
  })

  it('legger ut grovere stipling i egne trinn for når kartet er zoomet ut', () => {
    const { data } = oppsett([{ sym: 506000, objType: 2, coordinates: linje([0, 0], [40, 0]) }])
    const trinn = data.features.filter((f) => f.properties?.sym === 506000)
    expect(trinn.map((f) => f.properties?.stipl)).toEqual([...TRINN])
    const antall = trinn.map((f) => (f.geometry as MultiLineString).coordinates.length)
    // Jo grovere trinn, desto færre og lengre streker.
    expect(antall[1]).toBeLessThan(antall[0]!)
    expect(antall[2]).toBeLessThan(antall[1]!)
    expect(antall[2]).toBeGreaterThan(1)
  })

  it('deler laget i ett lag per trinn med zoomgrenser', () => {
    const data: FeatureCollection = { type: 'FeatureCollection', features: [] }
    const style: LayerSpecification[] = [
      { id: 'symbol-506000', type: 'line', source: 'kart', paint: { 'line-width': 1 } },
      { id: 'symbol-516000', type: 'line', source: 'kart', paint: { 'line-width': 1 } },
    ]
    leggUtKartstreker([], symboler, data, style, (x, y) => [x, y], 10000)
    expect(style.map((l) => l.id)).toEqual([
      'symbol-506000',
      'symbol-506000-stipl2',
      'symbol-506000-stipl4',
      'symbol-516000',
    ])
    const g = trinngrenser(mønstermål(symboler[0]!), 10000)
    expect(style[0]!.minzoom).toBeCloseTo(g[0]!)
    expect(style[1]!.maxzoom).toBeCloseTo(g[0]!)
    expect(style[1]!.minzoom).toBeCloseTo(g[1]!)
    expect(style[2]!.maxzoom).toBeCloseTo(g[1]!)
    expect(style[2]!.minzoom).toBeUndefined()
    // Mellomrommet på 0,38 mm er 1,25 piksler et sted rundt zoom 14 i 1:10 000.
    expect(g[0]).toBeGreaterThan(13)
    expect(g[0]).toBeLessThan(15)
  })
})
