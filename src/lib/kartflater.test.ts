import { describe, expect, it } from 'vitest'
import type { FeatureCollection, MultiLineString, MultiPoint } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import { flatemønsterlag, leggUtFlatemønstre } from './kartflater'
import type { KartflateObjekt, KartflateSymbol } from './kartflater'
import type { OcadKoordinat } from './kartsymboler'

const farger = [
  { rgb: '#000000', renderOrder: 0 },
  { rgb: '#00ff00', renderOrder: 5 },
  { rgb: '#ffff00', renderOrder: 9 },
]

// Skravur uten fyll: vannrette streker hver millimeter, 0,1 mm brede.
const skravert: KartflateSymbol = {
  symNum: 407000,
  type: 3,
  fillOn: false,
  hatchMode: 1,
  hatchColor: 1,
  hatchLineWidth: 10,
  hatchDist: 100,
  hatchAngle1: 0,
}

// Gult fyll med svarte prikker i et 2 × 2 mm rutenett.
const prikket: KartflateSymbol = {
  symNum: 401000,
  type: 3,
  fillOn: true,
  fillColor: 2,
  structMode: 1,
  structWidth: 200,
  structHeight: 200,
  structAngle: 0,
  elements: [{ type: 4, color: 0, lineWidth: 0, diameter: 30, coords: [[0, 0]] }],
} as KartflateSymbol

const flate = (...punkter: [number, number][]): OcadKoordinat[] =>
  punkter.map(([x, y]) => [x * 100, y * 100])

function legg(objekter: KartflateObjekt[]): FeatureCollection {
  const data: FeatureCollection = { type: 'FeatureCollection', features: [] }
  leggUtFlatemønstre(objekter, [skravert, prikket], data, (x, y) => [x, y])
  return data
}

describe('leggUtFlatemønstre', () => {
  it('klipper skravurstrekene mot flata', () => {
    const data = legg([
      { sym: 407000, objType: 3, coordinates: flate([0.5, 0.5], [3.5, 0.5], [3.5, 2.5], [0.5, 2.5]) },
    ])
    expect(data.features).toHaveLength(1)
    expect(data.features[0]!.properties).toEqual({ element: '407000-skravur' })
    const g = data.features[0]!.geometry as MultiLineString
    // Strekene ligger på y = 1 og y = 2, i rutenettet gjennom origo.
    expect(g.coordinates).toHaveLength(2)
    expect(g.coordinates.map((s) => s[0]![1])).toEqual([1, 2])
    expect(g.coordinates[0]![0]![0]).toBeCloseTo(0.5)
    expect(g.coordinates[0]![1]![0]).toBeCloseTo(3.5)
  })

  it('lar hull i flata stå uten streker', () => {
    const ytre = flate([0, 0.5], [6, 0.5], [6, 1.5], [0, 1.5])
    const hull = flate([2, 0.8], [4, 0.8], [4, 1.2], [2, 1.2])
    hull[0]!.yFlags = 2
    const data = legg([{ sym: 407000, objType: 3, coordinates: [...ytre, ...hull] }])
    const g = data.features[0]!.geometry as MultiLineString
    expect(g.coordinates).toHaveLength(2)
    expect(g.coordinates[0]![1]![0]).toBeCloseTo(2)
    expect(g.coordinates[1]![0]![0]).toBeCloseTo(4)
  })

  it('legger mønsterprikkene i rutenettet inne i flata', () => {
    const data = legg([
      { sym: 401000, objType: 3, coordinates: flate([1, 1], [7, 1], [7, 5], [1, 5]) },
    ])
    expect(data.features).toHaveLength(1)
    expect(data.features[0]!.properties).toEqual({ element: '401000-monster-0' })
    const g = data.features[0]!.geometry as MultiPoint
    expect(g.coordinates).toHaveLength(3 * 2)
    expect(g.coordinates).toContainEqual([2, 2])
    expect(g.coordinates).toContainEqual([6, 4])
  })

  it('rører ikke flater uten skravur eller mønster', () => {
    const data = legg([{ sym: 999, objType: 3, coordinates: flate([0, 0], [5, 0], [5, 5]) }])
    expect(data.features).toHaveLength(0)
  })
})

describe('flatemønsterlag', () => {
  const fyll = (sym: number, sort: number): LayerSpecification =>
    ({
      id: `symbol-${sym}`,
      type: 'fill',
      source: 'kart',
      filter: ['==', ['get', 'sym'], sym],
      paint: { 'fill-color': '#00ff00', 'fill-opacity': 0.1 },
      metadata: { sort },
    }) as LayerSpecification

  it('bytter den halvgjennomsiktige flata ut med skravurstreker', () => {
    const style = [fyll(407000, 5)]
    flatemønsterlag(style, [skravert], farger, 1)
    expect(style.map((l) => l.id)).toEqual(['symbol-407000-skravur'])
    expect(style[0]!.type).toBe('line')
    expect(style[0]).toHaveProperty('filter', ['==', ['get', 'element'], '407000-skravur'])
  })

  it('beholder fyllet og legger prikkene over i sin egen farges rekkefølge', () => {
    const style = [fyll(401000, 9)]
    flatemønsterlag(style, [prikket], farger, 1)
    expect(style.map((l) => l.id)).toEqual(['symbol-401000', 'symbol-401000-monster-0'])
    expect(style[1]!.type).toBe('circle')
  })
})
