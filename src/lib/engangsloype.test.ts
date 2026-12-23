import { describe, expect, it } from 'vitest'
import {
  ENGANGSBILDE_MAKS_PIKSLER,
  ENGANGSBILDE_MAKS_SIDE,
  ENGANGSLØYPE_LEVETID_MS,
  arkbildeskala,
  engangsbildestørrelse,
  engangsområde,
  engangsIdFraSti,
  engangsløypeUtløpt,
  engangsløyper,
  lesEngangsløyper,
  lesTilbake,
} from './engangsloype'
import type { Control, Course } from './types'

describe('engangsløyper', () => {
  it('finner id-en i stien appen åpnes på', () => {
    expect(engangsIdFraSti('/engangsloype/abcdefghijklmnopqrstuv')).toBe('abcdefghijklmnopqrstuv')
    expect(engangsIdFraSti('/engangsloype/abcdefghijklmnopqrst_-/')).toBe('abcdefghijklmnopqrst_-')
    expect(engangsIdFraSti('/engangsloype/abcdefghijklmnopqrst_-x')).toBeNull()
    expect(engangsIdFraSti('/engangsloype/kort')).toBeNull()
    expect(engangsIdFraSti('/')).toBeNull()
  })

  it('godtar bare en hel http(s)-adresse å gå tilbake til', () => {
    expect(lesTilbake('https://kart.example.org/a?b=1')).toBe('https://kart.example.org/a?b=1')
    expect(lesTilbake('http://localhost:8080/')).toBe('http://localhost:8080/')
    expect(lesTilbake('javascript:alert(1)')).toBeNull()
    expect(lesTilbake('/relativ')).toBeNull()
    expect(lesTilbake(42)).toBeNull()
  })

  it('regner løypene om til WGS84 i formen kartarkivet får', () => {
    const controls = [
      { id: 's', kind: 'start', code: 'S1', x: 0, y: 0 },
      { id: 'a', kind: 'normal', code: '31', x: 10, y: 0 },
      { id: 'f', kind: 'finish', code: 'F1', x: 10, y: 10 },
    ] as unknown as Control[]
    const courses = [
      { id: '1', name: 'Kort', controlIds: ['s', 'a', 'f'], lengthM: 1234.4 },
      { id: '2', name: 'Tom', controlIds: [] },
    ] as unknown as Course[]
    const ut = engangsløyper(courses, controls, (x, y) => ({ lat: 60 + y / 1000, lon: 10 + x / 1000 }))
    expect(ut).toEqual([
      {
        id: '1',
        navn: 'Kort',
        lengde: 1234,
        poengloep: false,
        poster: [
          ['S1', 60, 10, 's'],
          ['31', 60, 10.01, 'p'],
          ['F1', 60.01, 10.01, 'm'],
        ],
      },
    ])
    const bilde = {
      bredde: 3000,
      hoyde: 2000,
      hjorner: { nw: [60.01, 10], ne: [60.01, 10.02], se: [60, 10.02], sw: [60, 10] },
    }
    const sendt = ut.map((l) => ({ ...l, bilde }))
    expect(lesEngangsløyper(sendt)).toEqual(sendt)
    expect(lesEngangsløyper([{ ...sendt[0], poster: [['31', 60, 10, 'q']] }])).toBeNull()
    // Hver løype må ha et bilde, med hjørner som kan være et kart.
    expect(lesEngangsløyper(ut)).toBeNull()
    expect(lesEngangsløyper([{ ...sendt[0], bilde: { ...bilde, bredde: 0 } }])).toBeNull()
    expect(lesEngangsløyper([{ ...sendt[0], bilde: { ...bilde, bredde: 8193 } }])).toBeNull()
    const vidt = { ...bilde.hjorner, ne: [60.01, 11] }
    expect(lesEngangsløyper([{ ...sendt[0], bilde: { ...bilde, hjorner: vidt } }])).toBeNull()
    // Id-en står i adressen til bildet, og kan bare stå der én gang.
    expect(lesEngangsløyper([{ ...sendt[0], id: 'a/b' }])).toBeNull()
    expect(lesEngangsløyper([{ ...sendt[0], id: 'x'.repeat(65) }])).toBeNull()
    expect(lesEngangsløyper([sendt[0], sendt[0]])).toBeNull()
  })

  it('tegner det beskårne kartet når arbeidsområdet er satt, ellers det som er ønsket', () => {
    const felt = { minX: 10, minY: 20, maxX: 210, maxY: 160 }
    expect(engangsområde(felt, null)).toEqual(felt)
    expect(engangsområde(felt, undefined)).toEqual(felt)
    // Beskåret: arbeidsområdet, også når løypas felt er større eller mindre.
    const kropp = { minX: 50, minY: 40, maxX: 120, maxY: 300 }
    expect(engangsområde(felt, kropp)).toEqual(kropp)
    expect(engangsområde({ ...felt, minX: -500 }, { ...kropp, utenOm: 1 } as typeof kropp)).toEqual(kropp)
  })

  it('tegner bildene med ti piksler per kartmillimeter, så langt de får plass', () => {
    expect(engangsbildestørrelse(300, 200)).toEqual({ skala: 10, bredde: 3000, høyde: 2000 })
    // Lang og smal: den lengste siden setter grensen.
    const smal = engangsbildestørrelse(1000, 100)!
    expect(smal.bredde).toBeLessThanOrEqual(ENGANGSBILDE_MAKS_SIDE)
    expect(smal.skala).toBeCloseTo(8.192)
    // Stor: pikslene setter grensen.
    const stor = engangsbildestørrelse(800, 800)!
    expect(stor.bredde * stor.høyde).toBeLessThanOrEqual(ENGANGSBILDE_MAKS_PIKSLER)
    expect(stor.bredde).toBeGreaterThan(6300)
    const tynn = engangsbildestørrelse(800, 800, 16_000_000)!
    expect(tynn.bredde * tynn.høyde).toBeLessThanOrEqual(16_000_000)
    expect(engangsbildestørrelse(0, 100)).toBeNull()
  })

  it('vet når bestillingen er gått ut', () => {
    const nå = Date.parse('2026-12-19T12:00:00Z')
    expect(engangsløypeUtløpt(undefined, nå)).toBe(false)
    expect(engangsløypeUtløpt({ laget: new Date(nå - 1000).toISOString() }, nå)).toBe(false)
    expect(engangsløypeUtløpt({ laget: new Date(nå - ENGANGSLØYPE_LEVETID_MS - 1).toISOString() }, nå)).toBe(true)
    expect(engangsløypeUtløpt({ laget: 'tull' }, nå)).toBe(true)
  })
})

describe('arkbildeskala', () => {
  it('tegner et A4- og et A3-ark i 300 dpi', () => {
    expect(arkbildeskala(210, 297)! * 25.4).toBeCloseTo(300)
    expect(arkbildeskala(297, 420, 18_000_000)! * 25.4).toBeCloseTo(300)
  })

  it('går ned når bildet ellers får for mange piksler', () => {
    const s = arkbildeskala(297, 420, 6_000_000)!
    expect(297 * s * 420 * s).toBeCloseTo(6_000_000, -1)
    expect(arkbildeskala(0, 297)).toBeNull()
  })
})
