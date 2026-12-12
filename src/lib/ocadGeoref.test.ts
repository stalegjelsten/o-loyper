import { describe, expect, it } from 'vitest'
import type { MapCrs } from './geo'
import {
  crsLabel,
  georefFromMap,
  mapCrsFraOcad,
} from './ocadGeoref'
import type { ProjectedGeoref } from './types'

const crs = (over: Partial<MapCrs> = {}): MapCrs => ({
  easting: 450000,
  northing: 6470000,
  scale: 10000,
  code: 25832,
  name: 'ETRS89 / UTM zone 32N',
  ...over,
})

describe('mapCrsFraOcad', () => {
  const fraFila = {
    easting: 436000,
    northing: 6447000,
    scale: 10000,
    code: 25832,
    name: 'ETRS89 / UTM zone 32N',
    // ocad2geojson har alt regnet grivasjonen om til radianer.
    grivation: (4 * Math.PI) / 180,
  }

  it('regner grivasjonen fra radianer til grader', () => {
    expect(mapCrsFraOcad(fraFila).grivation).toBeCloseTo(4, 9)
  })

  it('tar vare på referansepunkt, målestokk og koordinatsystem', () => {
    expect(mapCrsFraOcad(fraFila)).toEqual({
      easting: 436000,
      northing: 6447000,
      scale: 10000,
      code: 25832,
      name: 'ETRS89 / UTM zone 32N',
      grivation: expect.closeTo(4, 9),
    })
  })

  it('regner kart uten grivasjon i fila som udreide', () => {
    // Mangler parameteren, blir `Number(undefined) / 180 * PI` til NaN — og en
    // NaN-dreining ville lagt hele kartet utenfor klodens breddegrader.
    expect(mapCrsFraOcad({ ...fraFila, grivation: Number.NaN }).grivation).toBe(0)
    expect(mapCrsFraOcad({ ...fraFila, grivation: null }).grivation).toBe(0)
    expect(mapCrsFraOcad({ ...fraFila, grivation: undefined }).grivation).toBe(0)
  })

  it('lar kart uten koordinatsystem være uten', () => {
    const lokalt = mapCrsFraOcad({ ...fraFila, code: undefined, name: undefined })
    expect(lokalt.code).toBeNull()
    expect(lokalt.name).toBeNull()
  })
})

describe('georefFromMap', () => {
  it('bygger georefereringen av kartets eget koordinatsystem', () => {
    expect(georefFromMap(crs())).toEqual({
      kind: 'projeksjon',
      epsg: 25832,
      crsName: 'ETRS89 / UTM zone 32N',
      easting: 450000,
      northing: 6470000,
      scale: 10000,
      grivation: 0,
    })
  })

  it('tar med kartets dreining', () => {
    expect(georefFromMap(crs({ grivation: 1.7 }))?.grivation).toBe(1.7)
  })

  it('regner manglende dreining som null', () => {
    expect(georefFromMap(crs({ grivation: null }))?.grivation).toBe(0)
    expect(georefFromMap(crs({ grivation: undefined }))?.grivation).toBe(0)
  })

  it('gir null når kartet ikke kan georeferere seg selv', () => {
    expect(georefFromMap(crs({ code: 0 }))).toBeNull()
    expect(georefFromMap(crs({ code: 27393 }))).toBeNull()
  })
})

describe('crsLabel', () => {
  it('bruker navnet fra kartfila når det finnes', () => {
    expect(crsLabel(crs())).toBe('ETRS89 / UTM zone 32N')
  })

  it('faller tilbake på EPSG-koden', () => {
    expect(crsLabel(crs({ name: null }))).toBe('EPSG:25832')
  })

  it('sier fra når kartet ikke oppgir noe', () => {
    expect(crsLabel(crs({ name: null, code: null }))).toBe('ukjent koordinatsystem')
  })

  it('leser like godt av en ferdig georeferering', () => {
    const g: ProjectedGeoref = {
      kind: 'projeksjon',
      epsg: 25833,
      easting: 0,
      northing: 0,
      scale: 10000,
      grivation: 0,
    }
    expect(crsLabel(g)).toBe('EPSG:25833')
    expect(crsLabel({ ...g, crsName: 'UTM 33' })).toBe('UTM 33')
  })
})
