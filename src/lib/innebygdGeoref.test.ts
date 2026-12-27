import { describe, expect, it } from 'vitest'
import { crc32 } from './garminkart'
import { wgs84TilProjeksjon } from './geo'
import { bildehjørner, medHjørnerIJpeg, medHjørnerIPng } from './innebygdGeoref'
import type { Affin } from './worldfil'

const tekst = (b: Uint8Array) => Array.from(b, (v) => String.fromCharCode(v)).join('')

/** 1:10 000 med 3° grivasjon: 10 meter per kartmillimeter. */
const v = (3 * Math.PI) / 180
const AFFIN: Affin = [10 * Math.cos(v), 10 * Math.sin(v), -10 * Math.sin(v), 10 * Math.cos(v), 440000, 6440000]
const GEOREF = { epsg: 25832, affin: AFFIN }
const KART = { minX: -50, maxY: 80, skala: 10 }
const HJØRNER = bildehjørner(GEOREF, KART, 1000, 500)

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ...[0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], ...new Array<number>(17).fill(1),
  9, 9, 9,
])

describe('plasseringen inne i bildefila', () => {
  it('finner hjørnene til hele bildet, også når kartet står på skrå', () => {
    // Øvre venstre hjørne er kartmillimeter (-50, 80).
    const [øst, nord] = wgs84TilProjeksjon(25832, ...HJØRNER.nv)
    expect(øst).toBeCloseTo(440000 + AFFIN[0] * -50 + AFFIN[2] * 80, 2)
    expect(nord).toBeCloseTo(6440000 + AFFIN[1] * -50 + AFFIN[3] * 80, 2)
    const [øst2, nord2] = wgs84TilProjeksjon(25832, ...HJØRNER.sø)
    expect(øst2).toBeCloseTo(440000 + AFFIN[0] * 50 + AFFIN[2] * 30, 2)
    expect(nord2).toBeCloseTo(6440000 + AFFIN[1] * 50 + AFFIN[3] * 30, 2)
  })

  it('legger hjørnene i PNG-en som Livelox, rett etter hodet', () => {
    const ut = medHjørnerIPng(PNG, HJØRNER)
    expect(ut.subarray(0, 33)).toEqual(PNG.subarray(0, 33))
    expect(ut.subarray(-3)).toEqual(PNG.subarray(-3))
    const lengde = new DataView(ut.buffer).getUint32(33)
    expect(ut.length).toBe(PNG.length + 12 + lengde)
    expect(tekst(ut.subarray(37, 41))).toBe('eXIf')
    expect(new DataView(ut.buffer).getUint32(41 + lengde)).toBe(crc32(ut.subarray(37, 41 + lengde)))
    const json = tekst(ut.subarray(41, 41 + lengde))
    const { livelox } = JSON.parse(json.slice(json.indexOf('{'))) as { livelox: { cornerCoordinates: number[] } }
    const forventet = [HJØRNER.sv, HJØRNER.sø, HJØRNER.nø, HJØRNER.nv].flat()
    expect(livelox.cornerCoordinates).toHaveLength(8)
    livelox.cornerCoordinates.forEach((t, i) => expect(t).toBeCloseTo(forventet[i]!, 8))
  })

  it('legger hjørnene i JPEG-en som QuickRoute, etter JFIF', () => {
    const jfif = [0xff, 0xe0, 0, 16, ...new Array<number>(14).fill(0)]
    const jpeg = new Uint8Array([0xff, 0xd8, ...jfif, 0xff, 0xda, 1, 2])
    const ut = medHjørnerIJpeg(jpeg, HJØRNER, 1000, 500)
    expect(ut.subarray(0, 20)).toEqual(jpeg.subarray(0, 20))
    expect([...ut.subarray(20, 22)]).toEqual([0xff, 0xe0])
    expect(tekst(ut.subarray(24, 34))).toBe('QuickRoute')
    const segment = new DataView(ut.buffer).getUint16(22)
    expect([...ut.subarray(22 + segment)]).toEqual([0xff, 0xda, 1, 2])
    // Felt 3 er hjørnene til bildet: SV først, lengden før bredden.
    const felt3 = 34 + 9 + 37
    expect(ut[felt3]).toBe(3)
    const les = new DataView(ut.buffer, felt3 + 5)
    expect(les.getInt32(0, true) / 3_600_000).toBeCloseTo(HJØRNER.sv[1], 6)
    expect(les.getInt32(4, true) / 3_600_000).toBeCloseTo(HJØRNER.sv[0], 6)
  })

  it('lar en fil den ikke kjenner, stå', () => {
    const annet = new Uint8Array([1, 2, 3])
    expect(medHjørnerIPng(annet, HJØRNER)).toBe(annet)
    expect(medHjørnerIJpeg(annet, HJØRNER, 1, 1)).toBe(annet)
  })
})
