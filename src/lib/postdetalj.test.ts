import { describe, expect, it } from 'vitest'
import { byggKartindeks, type IndeksSymbol } from './kartgjenkjenning'
import type { OcadKoordinat } from './kartsymboler'
import { finnDetaljen } from './postdetalj'

const SYMBOLER: IndeksSymbol[] = [
  { symNum: 109000, type: 1, description: 'Liten kolle' },
  { symNum: 204000, type: 1, description: 'Stein' },
  { symNum: 201000, type: 2, description: 'Stup' },
]

const punkt = (sym: number, x: number, y: number) => ({
  sym,
  objType: 1,
  coordinates: [[Math.round(x * 100), Math.round(y * 100)]] as OcadKoordinat[],
})

const linje = (sym: number, ...p: [number, number][]) => ({
  sym,
  objType: 2,
  coordinates: p.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]) as OcadKoordinat[],
})

const stein = [{ box: 'D' as const, ref: '2.4' }]
const høydepunkt = [
  { box: 'D' as const, ref: '1.10' },
  { box: 'G' as const, ref: '12.12S' },
]
const valg = { målestokk: 10_000, ringRadius: 2.5 }

describe('finnDetaljen', () => {
  it('flytter posten til steinen beskrivelsen sier, noen meter unna', () => {
    const indeks = byggKartindeks([punkt(204000, 50, 50)], SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 51, y: 50.6 }], stein, valg)!
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeLessThan(0.2)
  })

  it('velger detaljen i kolonne D, ikke en annen like ved', () => {
    const indeks = byggKartindeks([punkt(204000, 50, 50), punkt(109000, 52, 50)], SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 51, y: 50 }], høydepunkt, valg)!
    expect(Math.hypot(p.x - 52, p.y - 50)).toBeLessThan(0.2)
  })

  it('lar posten stå når to like detaljer står omtrent like nær', () => {
    const indeks = byggKartindeks([punkt(204000, 48, 50), punkt(204000, 54, 50)], SYMBOLER)
    expect(finnDetaljen(indeks, [{ x: 51, y: 50 }], stein, valg)).toBeNull()
  })

  it('tar den nærmeste når den andre står klart lenger unna', () => {
    const indeks = byggKartindeks([punkt(204000, 50, 50), punkt(204000, 54, 50)], SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 50.8, y: 50 }], stein, valg)!
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeLessThan(0.2)
  })

  it('leter også fra merkene, og velger detaljen nærmest et av dem', () => {
    // Forslaget (roligste punkt) står nærmest steinen i sør, merket ved steinen i nord.
    const indeks = byggKartindeks([punkt(204000, 50, 47.5), punkt(204000, 50, 53)], SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 50, y: 49 }, { x: 50, y: 53.1 }], stein, valg)!
    expect(Math.hypot(p.x - 50, p.y - 53)).toBeLessThan(0.2)
  })

  it('holder posten på delen av detaljene som er nærmest når de henger sammen', () => {
    // Steiner tett i en rekke: treffene henger sammen, men posten blir ved den nærmeste.
    const rekke = [0, 1, 2, 3, 4, 5].map((k) => punkt(204000, 50 + k * 1.5, 50))
    const indeks = byggKartindeks(rekke, SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 49.2, y: 50.3 }], stein, valg)!
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeLessThan(0.3)
  })

  it('lar posten stå uten detaljen i nærheten', () => {
    const indeks = byggKartindeks([punkt(204000, 50, 50)], SYMBOLER)
    expect(finnDetaljen(indeks, [{ x: 51, y: 50 }], høydepunkt, valg)).toBeNull()
    // 35 m er 3,5 mm i 1:10 000; steinen står 7 mm unna.
    expect(finnDetaljen(indeks, [{ x: 57, y: 50 }], stein, valg)).toBeNull()
    expect(finnDetaljen(undefined, [{ x: 51, y: 50 }], stein, valg)).toBeNull()
  })

  it('setter posten midt på stupet, ikke der løperen var langs det', () => {
    // Stupet går 1,6 mm (16 m) øst–vest; merket står ved den østre enden.
    const indeks = byggKartindeks([linje(201000, [50, 50], [51.6, 50])], SYMBOLER)
    const p = finnDetaljen(indeks, [{ x: 51.5, y: 49.6 }], [{ box: 'D', ref: '2.1' }, { box: 'G', ref: '12.11' }], valg)!
    expect(Math.hypot(p.x - 50.8, p.y - 50)).toBeLessThan(0.2)
  })

  it('velger den vestre av to like detaljer når kolonne C sier det', () => {
    const indeks = byggKartindeks([punkt(204000, 48, 50), punkt(204000, 54, 50)], SYMBOLER)
    const vestre = [{ box: 'C' as const, ref: '0.1W' }, ...stein]
    const p = finnDetaljen(indeks, [{ x: 51, y: 50 }], vestre, valg)!
    expect(Math.hypot(p.x - 48, p.y - 50)).toBeLessThan(0.2)
  })

  it('flytter posten litt mot delen kolonne G nevner, men ikke mot foten', () => {
    const indeks = byggKartindeks([punkt(109000, 50, 50)], SYMBOLER)
    const søndreDel = finnDetaljen(indeks, [{ x: 50.5, y: 49.5 }], [{ box: 'D', ref: '1.10' }, { box: 'G', ref: '12.3S' }], valg)!
    expect(søndreDel.x).toBeCloseTo(50, 1)
    expect(søndreDel.y).toBeCloseTo(49.7, 1)
    const søndreFot = finnDetaljen(indeks, [{ x: 50.5, y: 49.5 }], høydepunkt, valg)!
    expect(Math.hypot(søndreFot.x - 50, søndreFot.y - 50)).toBeLessThan(0.05)
  })
})
