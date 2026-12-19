import { describe, expect, it } from 'vitest'
import {
  ARKIVKART_FINESTE_MPP,
  ARKIVKART_MAKS_SIDE,
  ARKIVKART_MARG_M,
  ARKIVKART_RUTE_M,
  arkivkartstørrelse,
  arkivområde,
  erJpeg,
  jpegMål,
  lesArkivhjørner,
  lesMmboks,
  mmTilWgs84,
  somArkivhjørner,
} from './arkivkart'
import { lagJpeg } from '../test/jpeg'

describe('arkivkartstørrelse', () => {
  it('tegner et lite kart med den fineste oppløsningen', () => {
    expect(arkivkartstørrelse(1000, 600)).toEqual({ mpp: ARKIVKART_FINESTE_MPP, bredde: 1600, høyde: 960 })
  })

  it('går ned i oppløsning så den lengste siden ikke blir over taket', () => {
    const s = arkivkartstørrelse(5000, 2500)!
    expect(s.bredde).toBe(ARKIVKART_MAKS_SIDE)
    expect(s.høyde).toBe(ARKIVKART_MAKS_SIDE / 2)
    expect(s.mpp).toBeCloseTo(5000 / ARKIVKART_MAKS_SIDE)
    // Høyt og smalt likeså.
    expect(arkivkartstørrelse(1000, 8192)).toMatchObject({ mpp: 2, bredde: 500, høyde: ARKIVKART_MAKS_SIDE })
  })

  it('sier nei til et område uten størrelse', () => {
    expect(arkivkartstørrelse(0, 100)).toBeNull()
    expect(arkivkartstørrelse(100, Number.NaN)).toBeNull()
  })
})

describe('arkivområde', () => {
  // 1:10 000: 10 meter per kartmillimeter. Margen er 30 mm, rutene 16 mm.
  const mpm = 10

  it('dekker postene med margen, rundet ut til rutenettet', () => {
    const o = arkivområde([{ x: 100, y: 50 }, { x: 180, y: 90 }], mpm)!
    const marg = ARKIVKART_MARG_M / mpm
    const rute = ARKIVKART_RUTE_M / mpm
    expect(o).toEqual({
      minX: Math.floor((100 - marg) / rute) * rute,
      minY: Math.floor((50 - marg) / rute) * rute,
      maxX: Math.ceil((180 + marg) / rute) * rute,
      maxY: Math.ceil((90 + marg) / rute) * rute,
    })
    expect(o.minX).toBeLessThanOrEqual(100 - marg)
    expect(o.maxY).toBeGreaterThanOrEqual(90 + marg)
  })

  it('endres ikke når en post flyttes litt innenfor ruta', () => {
    expect(arkivområde([{ x: 100.5, y: 50 }, { x: 180, y: 89.6 }], mpm)).toEqual(
      arkivområde([{ x: 100, y: 50 }, { x: 180, y: 90 }], mpm),
    )
  })

  it('gir ingenting uten poster (da tegnes hele kartet)', () => {
    expect(arkivområde([], mpm)).toBeNull()
    expect(arkivområde([{ x: 1, y: 1 }], 0)).toBeNull()
  })
})

describe('hjørnene', () => {
  const hjørner = { nw: [59.91, 10.69], ne: [59.91, 10.71], se: [59.89, 10.71], sw: [59.89, 10.69] } as const

  it('snur [lon, lat] fra overleggHjørner til [lat, lon]', () => {
    expect(
      somArkivhjørner([
        [10.69, 59.91],
        [10.71, 59.91],
        [10.71, 59.89],
        [10.69, 59.89],
      ]),
    ).toEqual(hjørner)
  })

  it('leser gyldige hjørner og avviser det som ikke kan være et kart', () => {
    expect(lesArkivhjørner(hjørner)).toEqual(hjørner)
    expect(lesArkivhjørner({ ...hjørner, se: [59.89] })).toBeNull()
    expect(lesArkivhjørner({ ...hjørner, se: [10, 10] })).toBeNull()
    expect(lesArkivhjørner({ ...hjørner, ne: [95, 10.71] })).toBeNull()
    expect(lesArkivhjørner(null)).toBeNull()
  })

  it('regner kartmillimeter om til WGS84 mellom hjørnene', () => {
    const kart = {
      område: { minX: 0, minY: 0, maxX: 200, maxY: 100 },
      hjørner: { nw: [59.91, 10.69], ne: [59.91, 10.71], se: [59.89, 10.71], sw: [59.89, 10.69] } as never,
    }
    expect(mmTilWgs84(kart, 0, 100)).toEqual({ lat: 59.91, lon: 10.69 })
    const midt = mmTilWgs84(kart, 100, 50)
    expect(midt.lat).toBeCloseTo(59.9)
    expect(midt.lon).toBeCloseTo(10.7)
    const se = mmTilWgs84(kart, 200, 0)
    expect(se.lat).toBeCloseTo(59.89)
    expect(se.lon).toBeCloseTo(10.71)
  })
})

it('leser et område i kartmillimeter', () => {
  expect(lesMmboks({ minX: 0, minY: 0, maxX: 2, maxY: 1 })).toEqual({ minX: 0, minY: 0, maxX: 2, maxY: 1 })
  expect(lesMmboks({ minX: 2, minY: 0, maxX: 1, maxY: 1 })).toBeNull()
  expect(lesMmboks({ minX: 0, minY: 0, maxX: '2', maxY: 1 })).toBeNull()
})

it('kjenner en JPEG på de første bytene', () => {
  expect(erJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true)
  expect(erJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false)
})

it('leser bredden og høyden av JPEG-hodet', () => {
  expect(jpegMål(lagJpeg(3000, 2000))).toEqual({ bredde: 3000, høyde: 2000 })
  // Progressiv JPEG har et annet merke for rammehodet.
  expect(jpegMål(lagJpeg(8192, 1, 0xc2))).toEqual({ bredde: 8192, høyde: 1 })
  // Fyllbyte foran et merke.
  const j = lagJpeg(10, 20)
  const fylt = new Uint8Array([...j.subarray(0, 20), 0xff, ...j.subarray(20)])
  expect(jpegMål(fylt)).toEqual({ bredde: 10, høyde: 20 })
  // Uten rammehode, avkuttet, eller ikke et JPEG.
  expect(jpegMål(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull()
  expect(jpegMål(lagJpeg(10, 20).subarray(0, 26))).toBeNull()
  expect(jpegMål(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
  // DHT (C4) er ikke et rammehode.
  expect(jpegMål(lagJpeg(10, 20, 0xc4))).toBeNull()
})
