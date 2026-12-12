import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { Control, EventData } from '../types'
import {
  beltebredde,
  huskestrekk,
  karthusk,
  karthuskark,
  karthuskmålestokk,
  karthuskrute,
  passerIRuta,
  rensKarthusk,
  STANDARD_KARTHUSK,
} from './karthusk'
import { løypetegning, påSamleark, type Kartkilde, type Sidevalg } from './loypePdf'
import type { Strek, Tekst } from './tegneliste'

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' }
const post = (id: string, kind: Control['kind'], x: number, y: number, code?: string): Control => ({
  id,
  kind,
  x,
  y,
  code,
  descriptions: [],
})
const EVENT: EventData = {
  title: 'Klubbtrening',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [
    post('s', 'start', 0, 0),
    post('a', 'normal', 30, 0, '31'),
    post('x', 'crossing-point', 30, 10),
    post('b', 'normal', 30, 40, '32'),
    post('m', 'finish', 10, 40),
  ],
  courses: [{ id: '1', name: 'A', controlIds: ['s', 'a', 'x', 'b', 'm'], lengthM: 900 }],
  legs: [{ fromId: 's', toId: 'a', bends: [{ x: 15, y: 8 }], merking: 'none' } as never],
  objekter: [
    { id: 't', art: 'tekst', punkter: [{ x: 0, y: 0 }], tekst: 'Tittel' } as never,
    { id: 'k', art: 'korridor', punkter: [{ x: 0, y: 0 }, { x: 30, y: 0 }], bredder: [20, 20] } as never,
  ],
}
const side: Sidevalg = { event: EVENT, løypeId: '1', paatrykk: PAATRYKK, lilla: 'over' }

describe('huskestrekk', () => {
  it('deler løypa i ett strekk per post, med kryssingspunktet på strekket', () => {
    const strekk = huskestrekk(EVENT, '1')
    expect(strekk.map((s) => s.navn)).toEqual(['Start – 1', '1 – 2', '2 – Mål'])
    expect(strekk.map((s) => [s.fra, s.til])).toEqual([[0, 1], [1, 3], [3, 4]])
    // Knekken er med, så utsnittet rommer veien strekket er tegnet.
    expect(strekk[0]!.punkter).toEqual([{ x: 0, y: 0 }, { x: 15, y: 8 }, { x: 30, y: 0 }])
    expect(strekk[1]!.punkter).toHaveLength(3)
  })

  it('er tom uten løype', () => {
    expect(huskestrekk(EVENT, null)).toEqual([])
    expect(huskestrekk(EVENT, 'finnes-ikke')).toEqual([])
  })
})

describe('rutenettet', () => {
  it('holder valgene innenfor grensene', () => {
    expect(rensKarthusk(undefined)).toEqual(STANDARD_KARTHUSK)
    expect(rensKarthusk({ ark: 'a3', liggende: true, kolonner: 99, rader: 0, målestokk: 4000, merke: false })).toEqual({
      ark: 'a3',
      liggende: true,
      kolonner: 6,
      rader: 1,
      målestokk: 4000,
      merke: false,
      kant: true,
      belte: 300,
    })
    expect(rensKarthusk({ belte: null }).belte).toBeNull()
    expect(rensKarthusk({ belte: 5 }).belte).toBe(100)
    expect(rensKarthusk({ perStrekk: { 's>a': 5000, 'a>b': 'x' } }).perStrekk).toEqual({ 's>a': 1500 })
    expect(rensKarthusk({ belte: null, perStrekk: { 's>a': 400 } }).perStrekk).toBeUndefined()
  })

  it('deler arket i like ruter', () => {
    expect(karthuskark(STANDARD_KARTHUSK)).toEqual({ bredde: 210, høyde: 297, kolonner: 3, rader: 4 })
    expect(karthuskrute(STANDARD_KARTHUSK)).toEqual({ bredde: 70, høyde: 74.25 })
    expect(karthuskark({ ...STANDARD_KARTHUSK, liggende: true }).bredde).toBe(297)
  })
})

describe('åpningen rundt strekket', () => {
  it('er minst den valgte bredden, og bredere for et langt strekk', () => {
    const [kort] = huskestrekk(EVENT, '1')
    const lang = { ...kort!, punkter: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }
    expect(kort!.nøkkel).toBe('s>a')
    expect(beltebredde(STANDARD_KARTHUSK, kort!, 10000)).toBe(300)
    // 1000 m langt: 60 % av lengden.
    expect(beltebredde(STANDARD_KARTHUSK, lang, 10000)).toBe(600)
    expect(beltebredde({ ...STANDARD_KARTHUSK, perStrekk: { 's>a': 220 } }, lang, 10000)).toBe(220)
    expect(beltebredde({ ...STANDARD_KARTHUSK, belte: null }, lang, 10000)).toBe(0)
  })
})

describe('målestokken', () => {
  const rute = { bredde: 70, høyde: 74.25 }

  it('blåser ikke opp korte strekk forbi målestokken løypa skrives ut i', () => {
    // Det høyeste strekket er 40 mm i kartet, og det er 54,25 mm plass i høyden.
    expect(karthuskmålestokk(huskestrekk(EVENT, '1'), rute, 10000, 10000)).toBe(10000)
    expect(karthuskmålestokk(huskestrekk(EVENT, '1'), rute, 10000, 4000)).toBe(7500)
  })

  it('forminsker til det lengste strekket får plass, rundet til 500', () => {
    const lang = { fra: 0, til: 1, navn: '1 – 2', nøkkel: 'a>b', punkter: [{ x: 0, y: 0 }, { x: 120, y: 0 }] }
    // 120 mm på 50 mm plass: 1:24 000.
    expect(karthuskmålestokk([lang], rute, 10000, 10000)).toBe(24000)
    expect(passerIRuta(lang, rute, 10000, 24000)).toBe(true)
    expect(passerIRuta(lang, rute, 10000, 20000)).toBe(false)
  })
})

describe('karthusk', () => {
  it('lager én side per strekk, midt i ei rute, uten layouten på arket', () => {
    const h = karthusk(side, STANDARD_KARTHUSK)
    expect(h.målestokk).toBe(10000)
    expect(h.sider).toHaveLength(3)
    expect(h.forLange).toEqual([])
    const [første, andre] = h.sider
    expect(første!.papir).toEqual({ bredde: 70, høyde: 74.25 })
    // Midt mellom start og post 1, med knekken: x fra 0 til 30, y fra 0 til 8.
    expect(første!.utsnitt).toEqual({ minX: -20, minY: 4 - 37.125, maxX: 50, maxY: 4 + 37.125 })
    expect(første!.strekk).toEqual({ fra: 0, til: 1 })
    expect(første!.rute).toEqual({ merke: 'Start – 1', kant: true })
    expect(andre!.strekk).toEqual({ fra: 1, til: 3 })
    // Korridoren ligger på kartet og er med; tittelen står på det vanlige arket.
    // Åpningen rundt strekket er selv en korridor, bredest på midten: 300 m
    // er 30 mm i 1:10 000, og 60 % av det ved postene.
    expect(første!.event.objekter!.map((o) => o.id)).toEqual(['k', 'karthusk-belte'])
    const åpning = første!.event.objekter![1]!
    expect(åpning.art).toBe('korridor')
    expect(åpning.punkter).toHaveLength(17)
    expect(åpning.punkter[0]).toEqual({ x: 0, y: 0 })
    expect(åpning.punkter[8]!.x).toBeCloseTo(15)
    expect(åpning.punkter[8]!.y).toBeCloseTo(8)
    expect(åpning.punkter[16]!.x).toBeCloseTo(30)
    expect(åpning.bredder![0]).toBeCloseTo(18)
    expect(åpning.bredder![8]).toBeCloseTo(30)
    expect(åpning.bredder![16]).toBeCloseTo(18)
    // Et strekk kan ha sin egen bredde.
    const egen = karthusk(side, { ...STANDARD_KARTHUSK, perStrekk: { 's>a': 500 } })
    expect(egen.sider[0]!.event.objekter![1]!.bredder![8]).toBeCloseTo(50)
    expect(egen.sider[1]!.event.objekter![1]!.bredder![8]).toBeCloseTo(30)
    // Påtrykk utenfor beltet er ikke med i biten.
    const medSymboler = {
      ...side,
      event: {
        ...EVENT,
        symboler: [
          { id: 'nær', art: 'drikke', punkter: [{ x: 10, y: 2 }] },
          { id: 'fjern', art: 'drikke', punkter: [{ x: 10, y: 30 }] },
        ] as never,
      },
    }
    const iBelte = karthusk(medSymboler, STANDARD_KARTHUSK)
    expect(iBelte.sider[0]!.event.symboler!.map((y) => y.id)).toEqual(['nær'])
    expect(karthusk(medSymboler, { ...STANDARD_KARTHUSK, belte: null }).sider[0]!.event.symboler).toHaveLength(2)
    const hele = karthusk(side, { ...STANDARD_KARTHUSK, belte: null })
    expect(hele.sider[0]!.event.objekter!.map((o) => o.id)).toEqual(['k'])
  })

  it('sier fra om strekk som er for lange for ruta i en valgt målestokk', () => {
    const h = karthusk(side, { ...STANDARD_KARTHUSK, målestokk: 4000, merke: false, kant: false })
    expect(h.målestokk).toBe(4000)
    // 30 mm i kartet er 75 mm i 1:4000, og ruta er 70 mm bred.
    expect(h.forLange).toEqual(['Start – 1', '1 – 2'])
    expect(h.sider[0]!.rute).toEqual({})
  })

  it('tegner bare postene på strekket, med numrene fra hele løypa, og merket i hjørnet', async () => {
    const kilde = { t: 'raster', bilde: new ArrayBuffer(0), plassering: {} } as unknown as Kartkilde
    const h = karthusk(side, STANDARD_KARTHUSK)
    const tegnet = []
    for (const s of h.sider) tegnet.push(await løypetegning(kilde, { ...s, utenKart: true }))
    const tekster = tegnet.map((t) =>
      [...t.liste.lag.values()].flat().filter((p): p is Tekst => p.t === 'tekst').flatMap((p) => p.linjer),
    )
    expect(tekster[0]!.sort()).toEqual(['1', 'Start – 1'])
    expect(tekster[1]!.sort()).toEqual(['1', '1 – 2', '2'])
    expect(tekster[2]!.sort()).toEqual(['2', '2 – Mål'])
    // Starttrekanten står bare i den første ruta.
    const trekanter = tegnet.map(
      (t) => [...t.liste.lag.values()].flat().filter((p): p is Strek => p.t === 'strek' && p.bane.length === 10).length,
    )
    expect(trekanter).toEqual([1, 0, 0])
    // Rutene fyller arket fra øverst til venstre.
    const [ark] = påSamleark(tegnet, h.ark)
    expect(ark!.felt.map((f) => [f.side.x, f.side.y])).toEqual([[0, 222.75], [70, 222.75], [140, 222.75]])
  })
})
