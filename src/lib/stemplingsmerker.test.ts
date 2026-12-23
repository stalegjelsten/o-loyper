import { describe, expect, it } from 'vitest'
import {
  lesEgetKart,
  lesEngangsspor,
  lesKlokkeavvik,
  lesStemplinger,
  mapantUtsnitt,
  type Engangssporpunkt,
} from './engangsloype'
import { løpstid, posisjonVed, stemplingsmerker } from './stemplingsmerker'
import { pikselTilWgs84, plasserMedHjørner } from './rasterkart'

const T0 = Date.UTC(2019, 5, 1, 10, 0, 0)
// Rett nordover, ti meter (omtrent) i sekundet i ti minutter.
const SPOR: Engangssporpunkt[] = Array.from({ length: 601 }, (_, i) => [60 + i * 0.00009, 10, T0 + i * 1000])

describe('engangsløype på eget kart', () => {
  it('leser kartet: et bilde med hjørner og målestokk, en OCAD-fil eller MapAnt', () => {
    const hjorner = { nw: [60.01, 10], ne: [60.01, 10.02], se: [60, 10.02], sw: [60, 10] }
    expect(lesEgetKart({ format: 'bilde', hjorner, malestokk: 10000.4 })).toEqual({
      format: 'bilde',
      hjorner,
      malestokk: 10000,
    })
    expect(lesEgetKart({ format: 'ocad' })).toEqual({ format: 'ocad' })
    expect(lesEgetKart({ format: 'mapant', malestokk: 7500 })).toEqual({ format: 'mapant', malestokk: 7500 })
    expect(lesEgetKart({ format: 'bilde', hjorner })).toBeNull()
    expect(lesEgetKart({ format: 'bilde', hjorner, malestokk: 10 })).toBeNull()
    expect(lesEgetKart({ format: 'mapant' })).toBeNull()
    expect(lesEgetKart({ format: 'pdf' })).toBeNull()
    expect(lesEgetKart(null)).toBeNull()
  })

  it('leser sporet bare i tidsrekkefølge', () => {
    expect(lesEngangsspor(SPOR.slice(0, 3))).toEqual(SPOR.slice(0, 3))
    expect(lesEngangsspor([SPOR[1], SPOR[0]])).toBeNull()
    expect(lesEngangsspor([SPOR[0]])).toBeNull()
    expect(lesEngangsspor([[60, 10, 1000], [60, 10, 2000]])).toBeNull()
    expect(lesEngangsspor([[95, 10, T0], [60, 10, T0 + 1]])).toBeNull()
  })

  it('leser stemplingene og klokkeavviket', () => {
    const poster = [
      { kode: '', art: 's', t: T0 },
      { kode: ' 31', art: 'p', t: T0 + 60_000 },
      { kode: '', art: 'm', t: T0 + 500_000 },
    ]
    expect(lesStemplinger({ poster, klokkeavvik: 12.4 })).toEqual({
      poster: [poster[0], { ...poster[1], kode: '31' }, poster[2]],
      klokkeavvik: 12,
    })
    expect(lesStemplinger({ poster })?.klokkeavvik).toBe(0)
    expect(lesStemplinger({ poster: [] })).toBeNull()
    expect(lesStemplinger({ poster: [{ kode: '31', art: 'x', t: T0 }] })).toBeNull()
    expect(lesStemplinger({ poster, klokkeavvik: 7 * 3600 })).toBeNull()
    expect(lesKlokkeavvik(-21600)).toBe(-21600)
    expect(lesKlokkeavvik('5')).toBeNull()
  })

  it('setter MapAnt-utsnittet rundt sporet med margen', () => {
    const u = mapantUtsnitt(SPOR)!
    expect(u.sør).toBeCloseTo(60 - 300 / 111_320, 6)
    expect(u.nord).toBeCloseTo(60.054 + 300 / 111_320, 6)
    expect(u.øst - 10).toBeCloseTo(10 - u.vest, 9)
    expect(mapantUtsnitt([])).toBeNull()
  })
})

describe('stemplingsmerkene', () => {
  it('finner stedet på sporet ved en tid', () => {
    expect(posisjonVed(SPOR, T0 + 1500)).toEqual({ lat: 60 + 1.5 * 0.00009, lon: 10 })
    expect(posisjonVed(SPOR, T0 - 1)).toBeNull()
    expect(posisjonVed(SPOR, T0 + 601_000)).toBeNull()
  })

  it('setter stemplingene på sporet med klokkeavviket, og nummererer postene', () => {
    const stemplinger = {
      poster: [
        { kode: '', art: 's' as const, t: T0 + 10_000 },
        { kode: '31', art: 'p' as const, t: T0 + 70_000 },
        { kode: '', art: 'p' as const, t: T0 + 700_000 },
        { kode: '45', art: 'p' as const, t: T0 + 200_000 },
        { kode: '', art: 'm' as const, t: T0 + 300_000 },
      ],
      klokkeavvik: 0,
    }
    const merker = stemplingsmerker(SPOR, stemplinger, -10)
    expect(merker.map((m) => [m.navn, m.tid])).toEqual([
      ['S', '0:00'],
      ['1 · 31', '1:00'],
      // Post 2 er etter sporet, men tar nummeret sitt med seg.
      ['3 · 45', '3:10'],
      ['M', '4:50'],
    ])
    expect(merker[0]!.lat).toBeCloseTo(60, 9)
    expect(merker[1]!.lat).toBeCloseTo(60 + 60 * 0.00009, 9)
  })

  it('viser klokkeslettet når starten ikke er kjent', () => {
    const merker = stemplingsmerker(SPOR, { poster: [{ kode: '31', art: 'p', t: T0 + 60_000 }], klokkeavvik: 0 }, 0)
    expect(merker[0]!.tid).toBe('12:01:00')
  })

  it('skriver løpstiden', () => {
    expect(løpstid(65)).toBe('1:05')
    expect(løpstid(3725)).toBe('1:02:05')
  })
})

describe('plasserMedHjørner', () => {
  it('legger et bilde der hjørnene sier', () => {
    const hjørner = {
      nw: [60.01, 10] as [number, number],
      ne: [60.01, 10.02] as [number, number],
      se: [60, 10.02] as [number, number],
      sw: [60, 10] as [number, number],
    }
    const pl = plasserMedHjørner(hjørner, { bredde: 2000, høyde: 1000 }, 10000)
    expect(pl.ramme.scale).toBe(10000)
    for (const [px, py, [lat, lon]] of [
      [0, 0, hjørner.nw],
      [2000, 0, hjørner.ne],
      [0, 1000, hjørner.sw],
    ] as const) {
      const p = pikselTilWgs84(pl, px, py)!
      expect(p.lat).toBeCloseTo(lat, 6)
      expect(p.lon).toBeCloseTo(lon, 6)
    }
    // Det fjerde hjørnet følger av de tre: bildet er et parallellogram.
    const se = pikselTilWgs84(pl, 2000, 1000)!
    expect(se.lat).toBeCloseTo(60, 4)
    expect(se.lon).toBeCloseTo(10.02, 4)
  })
})
