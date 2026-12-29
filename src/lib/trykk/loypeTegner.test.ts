import { TESTMERKE } from '../../test/godkjenningsmerke'
import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { Control, Course, EventData, Kartobjekt } from '../types'
import { FLYTT, KURVE, LINJE, LUKK, omriss } from './bane'
import {
  FARGE_ANDRE_GREINER,
  FARGE_ARKHVIT,
  FARGE_ARKSVART,
  FARGE_DEKKHVIT,
  FARGE_LILLA,
  FARGE_LILLA_OVER,
  FARGE_LILLA_OVRE,
  FARGE_NUMMEROMRISS,
  FARGE_SVART,
  lesJpeg,
  sirkelbue,
  tegnLøype,
  type Løypevalg,
} from './loypeTegner'
import type { Bilde, Farge, Fyll, Klipp, Primitiv, Strek, Tekst } from './tegneliste'
import { Tegneliste } from './tegneliste'

// Kart og utskrift i 1:15 000: da er normmålene også målene i kartet, og
// tallene i testene kan leses rett mot kartnormen.
const NORM: Paatrykk = { kartmålestokk: 15000, utskriftsmålestokk: 15000, modus: 'forstørret' }

const post = (id: string, kind: Control['kind'], x: number, y: number, code?: string): Control => ({
  id,
  kind,
  x,
  y,
  code,
  descriptions: [],
})

const POSTER = [
  post('s', 'start', 0, 0),
  post('a', 'normal', 30, 0, '31'),
  post('b', 'normal', 30, 30, '32'),
  post('m', 'finish', 0, 30),
]

const LØYPE: Course = { id: '1', name: 'A', controlIds: ['s', 'a', 'b', 'm'], lengthM: 1350 }

function arrangement(over: Partial<EventData> = {}): EventData {
  return { title: 'Testløp', mapFile: 'kart.ocd', mapScale: 15000, controls: POSTER, courses: [LØYPE], ...over }
}

const SVART: Farge = { nummer: 2, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 0 }
const BRUN: Farge = { nummer: 15, navn: 'Brun', cmyk: [0.25, 0.75, 1, 0], orden: 1 }
const GUL: Farge = { nummer: 32, navn: 'Gul', cmyk: [0, 0.27, 0.79, 0], orden: 2 }

function tegn(
  event: EventData,
  valg: {
    løype?: Course | null
    paatrykk?: Paatrykk
    lilla?: 'under' | 'blandet' | 'over'
    kart?: Tegneliste
    maske?: Løypevalg['maske']
    bilder?: Løypevalg['bilder']
    kartinfo?: Løypevalg['kartinfo']
    nordvinkel?: number
    variant?: string
    andreGreiner?: number
  } = {},
) {
  const liste = valg.kart ?? new Tegneliste()
  const farger: Farge[] = [SVART, BRUN, GUL].map((f) => ({ ...f }))
  const advarsler = tegnLøype(liste, farger, {
    event,
    løype: valg.løype === undefined ? LØYPE : valg.løype,
    paatrykk: valg.paatrykk ?? NORM,
    lilla: valg.lilla,
    bilder: valg.bilder,
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.maske ? { maske: valg.maske } : {}),
    ...(valg.nordvinkel !== undefined ? { nordvinkel: valg.nordvinkel } : {}),
    ...(valg.variant ? { variant: valg.variant } : {}),
    ...(valg.andreGreiner ? { andreGreiner: valg.andreGreiner } : {}),
  })
  const lag = (nummer: number) => liste.lag.get(nummer) ?? []
  // Postnumrene står i øvre lilla, over kartets streker (704 i begge normene).
  return { liste, farger, advarsler, lag, lilla: lag(FARGE_LILLA), numre: lag(FARGE_LILLA_OVRE) }
}

const streker = (lag: Primitiv[]) => lag.filter((p): p is Strek => p.t === 'strek')
const tekster = (lag: Primitiv[]) => lag.filter((p): p is Tekst => p.t === 'tekst')

/** Delbanene i en bane, hver for seg. */
function delbaner(bane: number[]): number[][] {
  const ut: number[][] = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i]!
    if (op === FLYTT) ut.push([])
    const n = op === KURVE ? 7 : op === LUKK ? 1 : 3
    ut[ut.length - 1]!.push(...bane.slice(i, i + n))
    i += n
  }
  return ut
}

describe('tegnLøype: postene', () => {
  it('tegner startrekanten med spissen mot første post', () => {
    const { lilla } = tegn(arrangement())
    const trekant = streker(lilla).find((s) => s.bane.length === 10)!
    // Siden er 6 mm, så spissen ligger 6/√3 fra midten — rett mot øst.
    expect(trekant.bane[1]).toBeCloseTo(6 / Math.sqrt(3))
    expect(trekant.bane[2]).toBeCloseTo(0)
    expect(trekant.bredde).toBeCloseTo(0.35)
  })

  it('peker trekanten mot nord på arket uten løype, også når kartet er dreid for misvisningen', () => {
    const spiss = (nordvinkel?: number) => {
      const { lilla } = tegn(arrangement(), { løype: null, ...(nordvinkel !== undefined ? { nordvinkel } : {}) })
      const t = streker(lilla).find((s) => s.bane.length === 10)!
      return Math.atan2(t.bane[2]!, t.bane[1]!)
    }
    expect(spiss()).toBeCloseTo(Math.PI / 2)
    // Kartet dreies 0,2 rad mot klokka: trekanten står 0,2 rad med klokka i
    // kartet, så den peker rett opp på arket.
    expect(spiss(-0.2)).toBeCloseTo(Math.PI / 2 - 0.2)
  })

  it('lar trekanten i en løype peke mot første post, uansett nord', () => {
    const { lilla } = tegn(arrangement(), { nordvinkel: -0.2 })
    const trekant = streker(lilla).find((s) => s.bane.length === 10)!
    expect(trekant.bane[2]).toBeCloseTo(0)
  })

  it('sikter trekanten mot første knekk når strekket har en', () => {
    const { lilla } = tegn(
      arrangement({ legs: [{ fromId: 's', toId: 'a', bends: [{ x: 0, y: 20 }], merking: 'ingen' }] }),
    )
    const trekant = streker(lilla).find((s) => s.bane.length === 10)!
    expect(trekant.bane[1]).toBeCloseTo(0)
    expect(trekant.bane[2]).toBeCloseTo(6 / Math.sqrt(3))
  })

  it('tegner postringen med 5 mm diameter, og målet som to ringer', () => {
    const { lilla } = tegn(arrangement())
    const ringer = streker(lilla).filter((s) => s.bane.includes(KURVE))
    const bokser = ringer.flatMap((s) => delbaner(s.bane)).map(omriss)
    const bredder = bokser.map((b) => +(b.maxX - b.minX).toFixed(3)).sort()
    expect(bredder).toEqual([4, 5, 5, 6])
  })

  it('lar ringen stå åpen der den er klippet', () => {
    const poster = POSTER.map((c) => (c.id === 'a' ? { ...c, ringklipp: [{ fra: -20, til: 20 }] } : c))
    const { lilla } = tegn(arrangement({ controls: poster }))
    const ring = streker(lilla).find((s) => {
      const b = omriss(s.bane)
      return Math.abs((b.minY + b.maxY) / 2) < 0.01 && b.minX > 20 && !s.bane.includes(LUKK)
    })!
    // Buen begynner 20 grader over øst og går rundt til 20 grader under.
    expect(ring.bane[1]).toBeCloseTo(30 + 2.5 * Math.cos((20 * Math.PI) / 180))
    expect(ring.bane[2]).toBeCloseTo(2.5 * Math.sin((20 * Math.PI) / 180))
    expect(ring.bane.at(-2)!).toBeCloseTo(30 + 2.5 * Math.cos((20 * Math.PI) / 180))
    expect(ring.bane.at(-1)!).toBeCloseTo(-2.5 * Math.sin((20 * Math.PI) / 180))
  })

  it('forstørrer symbolene med utskriftsmålestokken', () => {
    const { lilla } = tegn(arrangement(), {
      paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 7500, modus: 'forstørret' },
    })
    // Ringen dekker 75 m i terrenget uansett, som er 7,5 mm i et 1:10 000-kart.
    const ring = streker(lilla).flatMap((s) => delbaner(s.bane)).map(omriss).find((b) => b.minX > 20 && b.maxY < 10)!
    expect(ring.maxX - ring.minX).toBeCloseTo(7.5)
  })

  it('tegner en post løypa passerer to ganger bare én gang, med begge numrene', () => {
    const løype: Course = { ...LØYPE, controlIds: ['s', 'a', 'b', 'a', 'm'] }
    const { numre } = tegn(arrangement({ courses: [løype] }), { løype })
    expect(tekster(numre).map((t) => t.linjer[0]).sort()).toEqual(['1/3', '2'])
  })
})

describe('tegnLøype: strekk og numre', () => {
  it('kutter strekkene med luft utenfor symbolene', () => {
    const { lilla } = tegn(arrangement())
    const strekk = streker(lilla).find((s) => s.bane.every((v, i) => i % 3 !== 0 || v !== KURVE) && s.bane.length === 18)!
    const biter = delbaner(strekk.bane)
    expect(biter).toHaveLength(3)
    // Fra trekantens omskrevne sirkel til postringen, med halve streken og
    // 0,3 mm luft utenfor begge.
    const luft = 0.35 / 2 + 0.3
    expect(biter[0]![1]).toBeCloseTo(6 / Math.sqrt(3) + luft)
    expect(biter[0]![4]).toBeCloseTo(30 - 2.5 - luft)
    // Inn mot målet stopper streken utenfor den ytre ringen.
    expect(biter[2]![4]).toBeCloseTo(3 + luft)
  })

  it('stipler et merket strekk med hele streker i begge ender, i øvre lilla', () => {
    const { lag } = tegn(
      arrangement({ legs: [{ fromId: 'b', toId: 'm', bends: [], merking: 'hele' }] }),
    )
    const merket = streker(lag(FARGE_LILLA_OVRE)).find((s) => delbaner(s.bane).length > 5)!
    const biter = delbaner(merket.bane)
    expect(biter[0]![1]).toBeCloseTo(30 - 2.5 - 0.475)
    expect(biter.at(-1)![4]).toBeCloseTo(3 + 0.475)
    const mellomrom = biter[0]![4]! - biter[1]![1]!
    expect(mellomrom).toBeCloseTo(0.5)
  })

  it('setter postnummeret med sifre på 4 mm, midtstilt der det er ledig', () => {
    const { numre, lilla } = tegn(arrangement())
    // Øvre lilla, ikke nedre: normen vil ha nummeret over kartets streker.
    expect(tekster(lilla)).toEqual([])
    const [en, to] = tekster(numre)
    expect(en).toMatchObject({ linjer: ['1'], juster: 'midt', fet: false })
    expect(to!.linjer).toEqual(['2'])
    expect(en!.størrelse * 0.716).toBeCloseTo(4)
    // Løypa kommer inn fra vest og går ut mot nord: yttersvingen er ned til høyre.
    expect(en!.x).toBeGreaterThan(30)
    expect(en!.y).toBeLessThan(0)
  })

  it('setter nummeret der løypeleggeren har flyttet det', () => {
    const løype: Course = { ...LØYPE, nummerplass: { a: { x: -8, y: 0 } } }
    const { numre } = tegn(arrangement({ courses: [løype] }), { løype })
    const en = tekster(numre)[0]!
    expect(en.x).toBeCloseTo(22)
    // Plassen er midten av tallet; teksten står på grunnlinja, to millimeter under.
    expect(en.y).toBeCloseTo(-2)
  })

  it('trykker alle postene med postkode og uten strekk når ingen løype er valgt', () => {
    const { lilla, numre } = tegn(arrangement(), { løype: null })
    expect(tekster(numre).map((t) => t.linjer[0])).toEqual(['31', '32'])
    expect(streker(lilla).some((s) => s.bane.length === 18)).toBe(false)
  })

  it('flytter postnummer bort fra forbindelsesstrek mellom andre poster', () => {
    // Post 1 (a) på (30, 0) har yttersving mot sørøst (x > 30, y < 0), men et
    // senere strekk c -> d krysser rett forbi sørøst-siden av post 1.
    const ev = arrangement({
      controls: [
        post('s', 'start', 0, 0, 'S'),
        post('a', 'normal', 30, 0, '31'),
        post('b', 'normal', 30, 30, '32'),
        post('c', 'normal', 50, 12, '33'),
        post('d', 'normal', 18, -20, '34'),
        post('m', 'finish', 0, -20, 'M'),
      ],
      courses: [{ id: 'k', name: 'A', controlIds: ['s', 'a', 'b', 'c', 'd', 'm'], lengthM: 1500 }],
    })
    const { numre } = tegn(ev, { løype: ev.courses[0]! })
    const en = tekster(numre).find((t) => t.linjer[0] === '1')!
    // Post 1 skal ikke stå ned til høyre over strekket c -> d; den flytter til
    // innersvingen (nordvest for (30, 0)).
    expect(en.x).toBeLessThan(30)
    expect(en.y + 2).toBeGreaterThan(0)
  })
})

describe('tegnLøype: oversikten over alle gaflingene', () => {
  const poster = [
    post('s', 'start', 0, 0),
    post('a', 'normal', 30, 0, '31'),
    post('b', 'normal', 60, -20, '32'),
    post('c', 'normal', 60, 20, '33'),
    post('d', 'normal', 90, 0, '34'),
    post('m', 'finish', 120, 0),
  ]
  const gafling = { type: 'gafling' as const, sluttLedd: 'l5', greiner: ['l2', 'l2b'] }
  const løype: Course = {
    id: '1',
    name: 'A',
    controlIds: ['s', 'a', 'b', 'd', 'm'],
    lengthM: 1800,
    førsteLedd: 'l1',
    ledd: [
      { id: 'l1', postId: 's', neste: 'l2' },
      { id: 'l2', postId: 'a', neste: 'l3', gafling },
      { id: 'l2b', postId: 'a', neste: 'l4', gafling },
      { id: 'l3', postId: 'b', neste: 'l5' },
      { id: 'l4', postId: 'c', neste: 'l5' },
      { id: 'l5', postId: 'd', neste: 'l6' },
      { id: 'l6', postId: 'm' },
    ],
  }
  const event = arrangement({ controls: poster, courses: [løype] })

  it('setter ikke nummer på postene i en grein, bare på dem alle løper', () => {
    const { liste } = tegn(event, { løype })
    const alle = [...liste.lag.values()].flatMap(tekster).map((t) => t.linjer[0])
    expect(alle.sort()).toEqual(['1', '3'])
  })

  it('har en pil på hvert strekk', () => {
    const { liste } = tegn(event, { løype })
    // Pila er en delbane med tre punkter; et rett strekk har to.
    const piler = [...liste.lag.values()]
      .flatMap(streker)
      .flatMap((s) => delbaner(s.bane))
      .filter((d) => d.length === 9 && d[3] === LINJE && d[6] === LINJE)
    expect(piler).toHaveLength(6)
  })
})

describe('tegnLøype: én variant med postene i de andre greinene', () => {
  const poster = [
    post('s', 'start', 0, 0),
    post('a', 'normal', 30, 0, '31'),
    post('b', 'normal', 60, -20, '32'),
    post('c', 'normal', 60, 20, '33'),
    post('d', 'normal', 90, 0, '34'),
    post('m', 'finish', 120, 0),
  ]
  const gafling = { type: 'gafling' as const, sluttLedd: 'l5', greiner: ['l2', 'l2b'] }
  const løype: Course = {
    id: '1',
    name: 'A',
    controlIds: ['s', 'a', 'b', 'd', 'm'],
    lengthM: 1800,
    førsteLedd: 'l1',
    ledd: [
      { id: 'l1', postId: 's', neste: 'l2' },
      { id: 'l2', postId: 'a', neste: 'l3', gafling },
      { id: 'l2b', postId: 'a', neste: 'l4', gafling },
      { id: 'l3', postId: 'b', neste: 'l5' },
      { id: 'l4', postId: 'c', neste: 'l5' },
      { id: 'l5', postId: 'd', neste: 'l6' },
      { id: 'l6', postId: 'm' },
    ],
  }
  const event = arrangement({ controls: poster, courses: [løype] })

  it('tegner dem tonet ned i fargen til greina, med bokstaven, og lar løypa stå som den er', () => {
    const uten = tegn(event, { løype, variant: 'A' })
    const med = tegn(event, { løype, variant: 'A', andreGreiner: 0.5 })
    const lag = med.liste.lag.get(FARGE_ANDRE_GREINER)!
    // Bare post c, som bare grein B går: én ring og bokstaven, uten strekk.
    expect(streker(lag)).toHaveLength(1)
    expect(tekster(lag).map((t) => t.linjer)).toEqual([['B']])
    const farge = med.farger.find((f) => f.nummer === FARGE_ANDRE_GREINER)!
    expect(farge.dekning).toBe(0.5)
    expect(farge.cmyk).toEqual([1, 0.85, 0, 0.2])
    expect(farge.orden).toBeGreaterThan(med.farger.find((f) => f.nummer === FARGE_LILLA)!.orden)
    // Løypa selv er tegnet likt.
    for (const nummer of [FARGE_LILLA, FARGE_LILLA_OVRE]) expect(med.liste.lag.get(nummer)).toEqual(uten.liste.lag.get(nummer))
    expect(uten.liste.lag.has(FARGE_ANDRE_GREINER)).toBe(false)
  })

  it('gjelder ikke når alle gaflingene tegnes', () => {
    expect(tegn(event, { løype, andreGreiner: 0.5 }).liste.lag.has(FARGE_ANDRE_GREINER)).toBe(false)
  })
})

describe('tegnLøype: lilla på kartet', () => {
  it('legger lilla under kartets mest brukte svart som standard', () => {
    const kart = new Tegneliste()
    kart.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, 0, 0)
    const { farger } = tegn(arrangement(), { kart })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBeGreaterThan(SVART.orden)
    expect(lilla.orden).toBeLessThan(BRUN.orden)
    expect(lilla.blandes).toBeUndefined()
    expect(lilla.cmyk).toEqual([0.35, 0.85, 0, 0])
  })

  it('legger nedre lilla over kartet, men under øvre lilla, på et bildekart', () => {
    // Et bildekart har ingen farger å legge lilla under.
    const liste = new Tegneliste()
    const farger: Farge[] = [{ nummer: -1000, navn: 'Kartbilde', cmyk: [0, 0, 0, 0], orden: 1e6 }]
    tegnLøype(liste, farger, { event: arrangement(), løype: LØYPE, paatrykk: NORM })
    const orden = (n: number) => farger.find((f) => f.nummer === n)!.orden
    expect(orden(FARGE_LILLA)).toBeLessThan(orden(FARGE_DEKKHVIT))
    expect(orden(FARGE_LILLA_OVRE)).toBeLessThan(orden(FARGE_LILLA))
  })

  it('legger lilla under brune og blå streker i full styrke, men over rastre', () => {
    const kart = new Tegneliste()
    const farger: Farge[] = [
      { ...SVART },
      { ...BRUN },
      { nummer: 17, navn: 'Blå – linjer', cmyk: [1, 0, 0, 0], orden: 1.1 },
      { nummer: 16, navn: 'Brun 50 %', cmyk: [0.1, 0.35, 0.5, 0], orden: 1.2 },
      { ...GUL },
    ]
    for (const f of farger) kart.strek(f.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, 0, 0)
    tegnLøype(kart, farger, { event: arrangement(), løype: LØYPE, paatrykk: NORM })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBeGreaterThan(1.1)
    expect(lilla.orden).toBeLessThan(1.2)
  })

  it('legger lilla over vannflater og veikanter langt nede i fargetabellen', () => {
    // Samme blått og svart kan ligge under rastrene, for innsjøer og for
    // veikanter fyllet skal dekke. Lilla skal ikke under dem.
    const kart = new Tegneliste()
    const farger: Farge[] = [
      { ...SVART },
      { ...BRUN },
      { nummer: 16, navn: 'Brun 50 %', cmyk: [0.1, 0.35, 0.5, 0], orden: 1.2 },
      { nummer: 17, navn: 'Blå – flater', cmyk: [1, 0, 0, 0], orden: 1.4 },
      { nummer: 18, navn: 'Svart – veikant', cmyk: [0, 0, 0, 1], orden: 1.6 },
      { ...GUL },
    ]
    for (const f of farger) kart.fyll(f.nummer, [FLYTT, 0, 0, LINJE, 1, 0, LINJE, 1, 1, LUKK])
    tegnLøype(kart, farger, { event: arrangement(), løype: LØYPE, paatrykk: NORM })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBeGreaterThan(BRUN.orden)
    expect(lilla.orden).toBeLessThan(1.2)
  })

  it('legger lilla rett under svart på et sprintkart med veikanter nederst', () => {
    const kart = new Tegneliste()
    const farger: Farge[] = [
      { ...SVART },
      { nummer: 5, navn: 'Black 50%', cmyk: [0, 0, 0, 0.5], orden: 0.5 },
      { nummer: 8, navn: 'Blue', cmyk: [0.87, 0.18, 0, 0], orden: 0.8 },
      { nummer: 25, navn: 'Road outlines', cmyk: [0, 0, 0, 1], orden: 1.5 },
      { ...GUL },
    ]
    for (const f of farger) kart.strek(f.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, 0, 0)
    const sprint: Paatrykk = { kartmålestokk: 4000, utskriftsmålestokk: 4000, modus: 'forstørret' }
    tegnLøype(kart, farger, { event: arrangement({ mapScale: 4000 }), løype: LØYPE, paatrykk: sprint })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBeGreaterThan(SVART.orden)
    expect(lilla.orden).toBeLessThan(0.5)
  })

  it('legger lilla over brunt og blått, men under svart, på et sprintkart', () => {
    // Sprintnormens fargerekkefølge: bare svart (og grønne punktsymboler)
    // ligger over nedre lilla; blått og brunt i full styrke ligger under.
    const kart = new Tegneliste()
    const farger: Farge[] = [
      { ...SVART },
      { ...BRUN },
      { nummer: 17, navn: 'Blå', cmyk: [1, 0, 0, 0], orden: 1.4 },
      { ...GUL },
    ]
    for (const f of farger) kart.strek(f.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, 0, 0)
    const sprint: Paatrykk = { kartmålestokk: 4000, utskriftsmålestokk: 4000, modus: 'forstørret' }
    tegnLøype(kart, farger, { event: arrangement({ mapScale: 4000 }), løype: LØYPE, paatrykk: sprint })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBeGreaterThan(SVART.orden)
    expect(lilla.orden).toBeLessThan(BRUN.orden)
  })

  it('legger merket rute, forbudte områder og kartutdeling i øvre lilla, over kartet', () => {
    const event = arrangement({
      symboler: [
        { art: 'forbudt-område', punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
        { art: 'forbudt-grense', punkter: [{ x: 0, y: 20 }, { x: 10, y: 20 }] },
      ],
    })
    const { lag, farger } = tegn(event)
    const øvre = farger.find((f) => f.nummer === FARGE_LILLA_OVRE)!
    expect(øvre.orden).toBeLessThan(SVART.orden)
    // Skravuren er 0,2 mm og ligger over kartet; grensa er 0,7 mm og under.
    expect(streker(lag(FARGE_LILLA_OVRE)).map((s) => s.bredde)).toContain(0.2)
    expect(streker(lag(FARGE_LILLA)).map((s) => s.bredde)).toContain(0.7)
    expect(streker(lag(FARGE_LILLA)).map((s) => s.bredde)).not.toContain(0.2)
  })

  it('tegner med egne størrelser', () => {
    const egne: Paatrykk = { ...NORM, størrelser: { ring: 6.42 / 5.35, strek: 2, nummer: 0.5 } }
    const { lilla, numre } = tegn(arrangement(), { paatrykk: egne })
    const ring = streker(lilla).flatMap((s) => delbaner(s.bane)).map(omriss).find((b) => b.minX > 20 && b.maxY < 10)!
    // Ytre diameter 6,42 mm med 0,7 mm strek: 5,72 mm midt i streken.
    expect(ring.maxX - ring.minX).toBeCloseTo(6.42 - 0.7)
    expect(streker(lilla).every((s) => Math.abs(s.bredde - 0.7) < 1e-9)).toBe(true)
    expect(tekster(numre)[0]!.størrelse * 0.716).toBeCloseTo(2)
  })

  it('følger sprintnormen på et sprintkart', () => {
    const sprint: Paatrykk = { kartmålestokk: 4000, utskriftsmålestokk: 4000, modus: 'forstørret' }
    const { lilla, lag, farger } = tegn(arrangement({ mapScale: 4000 }), { paatrykk: sprint })
    const ringer = streker(lilla).filter((s) => s.bane.includes(KURVE))
    const bredder = ringer.flatMap((s) => delbaner(s.bane)).map(omriss).map((b) => +(b.maxX - b.minX).toFixed(3)).sort()
    // Postring 6,0 mm, mål 5,0 og 7,0 mm.
    expect(bredder).toEqual([5, 6, 6, 7])
    const trekant = streker(lilla).find((s) => s.bane.length === 10)!
    expect(trekant.bane[1]).toBeCloseTo(7 / Math.sqrt(3))
    // Postnumrene står i øvre lilla i sprint.
    expect(tekster(lilla)).toHaveLength(0)
    expect(tekster(lag(FARGE_LILLA_OVRE))).toHaveLength(2)
    expect(farger.some((f) => f.nummer === FARGE_LILLA_OVRE)).toBe(true)
  })

  it('bruker plassen og fargen kartet selv har for underliggende lilla', () => {
    const liste = new Tegneliste()
    const farger: Farge[] = [
      SVART,
      BRUN,
      { nummer: 52, navn: 'Underliggende lilla for løypetrykk', cmyk: [0.2, 1, 0, 0], orden: 1.5 },
      GUL,
    ]
    tegnLøype(liste, farger, { event: arrangement(), løype: LØYPE, paatrykk: NORM })
    const lilla = farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(lilla.orden).toBe(1)
    expect(lilla.cmyk).toEqual([0.2, 1, 0, 0])
  })

  it('legger lilla øverst når den skal blandes eller dekke', () => {
    const blandet = tegn(arrangement(), { lilla: 'blandet' }).farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(blandet.orden).toBeLessThan(0)
    expect(blandet.blandes).toBe(true)
    const over = tegn(arrangement(), { lilla: 'over' }).farger.find((f) => f.nummer === FARGE_LILLA)!
    expect(over.orden).toBeLessThan(0)
    expect(over.blandes).toBeUndefined()
  })

  it('følger løypefila når den sier at lilla ikke skal blandes', () => {
    const { farger } = tegn(arrangement({ blandLilla: false }))
    expect(farger.find((f) => f.nummer === FARGE_LILLA)!.orden).toBeLessThan(0)
  })

  it('tegner løypa en gang til oppå et hvitt felt, klippet til feltet', () => {
    const felt: Kartobjekt = {
      id: '1',
      art: 'whiteout',
      punkter: [{ x: 10, y: -5 }, { x: 20, y: -5 }, { x: 20, y: 5 }, { x: 10, y: 5 }],
    }
    const { lag, lilla, farger } = tegn(arrangement({ objekter: [felt] }))
    expect(lag(FARGE_DEKKHVIT)).toHaveLength(1)
    const [klipp] = lag(FARGE_LILLA_OVER) as Klipp[]
    expect(klipp!.klipp).toEqual([FLYTT, 10, -5, LINJE, 20, -5, LINJE, 20, 5, LINJE, 10, 5, LUKK])
    expect(klipp!.innhold).toHaveLength(lilla.length)
    // Rekkefølgen: kartet, det hvite feltet, så lilla oppå feltet.
    const orden = (n: number) => farger.find((f) => f.nummer === n)!.orden
    expect(orden(FARGE_LILLA_OVER)).toBeLessThan(orden(FARGE_DEKKHVIT))
    expect(orden(FARGE_DEKKHVIT)).toBeLessThan(SVART.orden)
  })

  it('tegner hele nordlinjer i et hvitt felt som ber om det, og ikke i andre', () => {
    const ramme = [{ x: 12, y: -5 }, { x: 35, y: -5 }, { x: 35, y: 5 }, { x: 12, y: 5 }]
    const kart = (): Tegneliste => {
      const liste = new Tegneliste()
      liste.nordlinjegitter = {
        retning: { x: 0, y: 1 },
        avstand: 10,
        fase: 0,
        bredde: 0.18,
        farge: SVART.nummer,
        css: 'rgb(0, 0, 0)',
      }
      return liste
    }
    const nordlag = (farger: Farge[]) => farger.filter((f) => f.navn.startsWith('Nordlinjer'))

    const uten = tegn(arrangement({ objekter: [{ id: '1', art: 'whiteout', punkter: ramme }] }), { kart: kart() })
    expect(nordlag(uten.farger)).toHaveLength(0)

    const med = tegn(arrangement({ objekter: [{ id: '1', art: 'whiteout', punkter: ramme, nordlinjer: true }] }), {
      kart: kart(),
    })
    const [farge] = nordlag(med.farger)
    expect(farge!.cmyk).toEqual(SVART.cmyk)
    const [strek] = med.lag(farge!.nummer) as Strek[]
    expect(strek!.bredde).toBeCloseTo(0.18)
    // Linjene ved x = 20 og x = 30, fra kant til kant av feltet.
    expect(delbaner(strek!.bane)).toEqual([
      [FLYTT, 20, -5, LINJE, 20, 5],
      [FLYTT, 30, -5, LINJE, 30, 5],
    ])
    // Over det hvite, under lilla oppå feltet.
    const orden = (n: number) => med.farger.find((f) => f.nummer === n)!.orden
    expect(farge!.orden).toBeLessThan(orden(FARGE_DEKKHVIT))
    expect(farge!.orden).toBeGreaterThan(orden(FARGE_LILLA_OVER))
  })

  it('dekker alt utenfor korridorene med hvitt, som én åpning', () => {
    const korridor = (id: string, punkter: { x: number; y: number }[]): Kartobjekt => ({
      id,
      art: 'korridor',
      punkter,
      bredder: punkter.map(() => 4),
    })
    const { lag } = tegn(
      arrangement({
        objekter: [
          korridor('1', [{ x: -20, y: 0 }, { x: 20, y: 0 }]),
          korridor('2', [{ x: 0, y: -20 }, { x: 0, y: 20 }]),
        ],
      }),
    )
    // Ett hvitt felt: rammen rundt, og krysset av de to korridorene som ett hull.
    const [felt] = lag(FARGE_DEKKHVIT) as Fyll[]
    expect(lag(FARGE_DEKKHVIT)).toHaveLength(1)
    expect(felt!.jevnOdde).toBe(true)
    const ringer = delbaner(felt!.bane)
    expect(ringer).toHaveLength(2)
    // Rammen står langt utenfor arket.
    expect(ringer[0]!.slice(0, 3)).toEqual([FLYTT, expect.closeTo(-2022, 0), expect.closeTo(-2022, 0)])
    // Løypa tegnes en gang til oppå det hvite, som for andre hvite felt.
    expect(lag(FARGE_LILLA_OVER)).toHaveLength(1)
  })

  it('tegner ikke strekene mellom postene når korridoren ber om det', () => {
    const korridor: Kartobjekt = {
      id: '1',
      art: 'korridor',
      punkter: [{ x: -20, y: 0 }, { x: 0, y: 15 }, { x: 20, y: 0 }],
      bredder: [4, 4, 4],
    }
    const strekkbredder = (objekter: Kartobjekt[]) =>
      (tegn(arrangement({ objekter })).lilla as Strek[]).filter((s) => 'bredde' in s).length
    const med = strekkbredder([korridor])
    const uten = strekkbredder([{ ...korridor, utenStrekk: true }])
    expect(uten).toBeLessThan(med)
  })

  it('lar en korridor på ett strekk stå for bare det strekket', () => {
    // Fra den første posten (30, 0) til den andre (30, 30).
    const korridor: Kartobjekt = {
      id: '1',
      art: 'korridor',
      punkter: [{ x: 30, y: 0 }, { x: 30, y: 30 }],
      bredder: [4, 4],
      belte: 4,
      utenStrekk: true,
      linje: { slag: 'single', bredde: 0.35 },
      farge: 'purple',
    }
    const strekk = (objekter: Kartobjekt[]) =>
      streker(tegn(arrangement({ objekter })).lilla)
        .filter((s) => delbaner(s.bane).every((d) => d.length === 6))
        .flatMap((s) => delbaner(s.bane))
    expect(strekk([])).toHaveLength(3)
    expect(strekk([korridor])).toHaveLength(2)
    // Det hvite står bare langs korridoren, uten ramma utenfor arket.
    const [felt] = tegn(arrangement({ objekter: [korridor] })).lag(FARGE_DEKKHVIT) as Fyll[]
    const x = delbaner(felt!.bane).flatMap((d) => (d as number[]).filter((_, i) => i % 3 === 1))
    expect(Math.min(...x)).toBeGreaterThan(23)
    expect(Math.max(...x)).toBeLessThan(37)
  })

  it('har postene med ring og nummer inne i en korridor over flere strekk', () => {
    // Fra starten gjennom begge postene: bare strekket til målet står igjen.
    const korridor: Kartobjekt = {
      id: '1',
      art: 'korridor',
      punkter: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }],
      bredder: [4, 4, 4],
      belte: 4,
      utenStrekk: true,
    }
    const uten = tegn(arrangement())
    const med = tegn(arrangement({ objekter: [korridor] }))
    const strekk = (l: Primitiv[]) => streker(l).flatMap((s) => delbaner(s.bane)).filter((d) => d.length === 6)
    expect(strekk(med.lilla)).toHaveLength(1)
    expect(tekster(med.numre).map((t) => t.linjer[0])).toEqual(tekster(uten.numre).map((t) => t.linjer[0]))
    // Like mange ringer som uten korridor, og ikke noe hvitt inne i dem.
    const ringer = (l: Primitiv[]) => streker(l).flatMap((s) => delbaner(s.bane)).filter((d) => d.includes(KURVE) || d.length > 30).length
    expect(ringer(med.lilla)).toBe(ringer(uten.lilla))
  })

  it('legger golf, smultring og blinde strekk som hvitt over kartet, med løypa oppå', () => {
    for (const maske of [
      { slag: 'golf' as const, radius: 100 },
      { slag: 'smultring' as const, radius: 60 },
      { slag: 'blinde' as const, andel: 0.5, bredde: 100 },
    ]) {
      const { lag } = tegn(arrangement(), { maske })
      const [felt] = lag(FARGE_DEKKHVIT) as Fyll[]
      expect(felt, maske.slag).toBeDefined()
      expect(felt!.jevnOdde).toBe(true)
      // Løypa tegnes en gang til oppå det hvite: strekene går fra vindu til vindu.
      expect(lag(FARGE_LILLA_OVER), maske.slag).toHaveLength(1)
    }
    expect(tegn(arrangement()).lag(FARGE_DEKKHVIT)).toHaveLength(0)
  })

  it('tegner linje-O som én sammenhengende strek, uten postringer og numre', () => {
    // Strekene mellom postene er den eneste streken av bare rette stykker.
    const strekk = (lilla: Primitiv[]) =>
      streker(lilla).filter((s) => delbaner(s.bane).every((d) => d.length === 6 || d.length === 12))
    const vanlig = tegn(arrangement())
    expect(delbaner(strekk(vanlig.lilla)[0]!.bane)).toHaveLength(3)
    expect(tekster(vanlig.numre)).toHaveLength(2)

    const linje = tegn(arrangement(), { maske: { slag: 'linje' } })
    const [strek] = strekk(linje.lilla)
    // Én strek fra starttrekanten, gjennom begge postene, til målet.
    expect(delbaner(strek!.bane)).toHaveLength(1)
    expect(strek!.bane.slice(3, 9)).toEqual([LINJE, 30, 0, LINJE, 30, 30])
    expect(tekster(linje.numre)).toHaveLength(0)
    // To ringer færre: bare trekanten og de to målringene står igjen.
    expect(streker(linje.lilla).length).toBe(streker(vanlig.lilla).length - 2)
    expect(linje.lag(FARGE_DEKKHVIT)).toHaveLength(0)
  })

  it('tegner bare en kort strek ut av golfvinduene, eller ingen', () => {
    const strekk = (maske: Løypevalg['maske']) =>
      streker(tegn(arrangement(), { maske }).lilla).filter((s) => delbaner(s.bane).every((d) => d.length === 6))
    const [ut] = strekk({ slag: 'golf', radius: 100, streker: 'utgang' })
    const biter = delbaner(ut!.bane)
    expect(biter).toHaveLength(3)
    // 100 m i 1:15 000 er 6,67 mm, og streken går 4 mm forbi kanten av vinduet.
    expect(biter[0]![4]).toBeCloseTo(100 / 15 + 4)
    expect(biter[0]![5]).toBeCloseTo(0)
    // Fra den første posten går den nordover, mot den neste.
    expect(biter[1]![4]).toBeCloseTo(30)
    expect(biter[1]![5]).toBeCloseTo(100 / 15 + 4)
    expect(strekk({ slag: 'golf', radius: 100, streker: 'ingen' })).toHaveLength(0)
    // Et vindu forskjøvet mot forrige post: starten står som før, og fra den
    // første posten er kanten nærmere på tvers av strekket inn.
    const [flyttet] = strekk({ slag: 'golf', radius: 100, streker: 'utgang', forskyv: 60 })
    const etter = delbaner(flyttet!.bane)
    const r = 100 / 15
    expect(etter[0]![4]).toBeCloseTo(r + 4)
    expect(etter[1]![5]).toBeCloseTo(Math.sqrt(r * r - (0.6 * r) ** 2) + 4)
  })

  it('tegner kantlinja og nordlinjene langs en korridor som ber om det', () => {
    const liste = new Tegneliste()
    liste.nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 10, fase: 0, bredde: 0.18, farge: SVART.nummer, css: 'rgb(0, 0, 0)' }
    const { lag, farger } = tegn(
      arrangement({
        objekter: [
          {
            id: '1',
            art: 'korridor',
            punkter: [{ x: -20, y: 0 }, { x: 20, y: 0 }],
            bredder: [4, 4],
            nordlinjer: true,
            linje: { slag: 'single', bredde: 0.18 },
            farge: 'black',
          },
        ],
      }),
      { kart: liste },
    )
    const nord = farger.find((f) => f.navn.startsWith('Nordlinjer'))
    expect(nord).toBeDefined()
    const [strek] = lag(nord!.nummer) as Strek[]
    // Linjene står i det hvite, ikke inne i korridoren.
    for (const [, , y0, , , y1] of delbaner(strek!.bane).filter((d) => d[1] === 0)) {
      expect(Math.min(Math.abs(y0 as number), Math.abs(y1 as number))).toBeGreaterThan(1.9)
    }
  })

})

describe('tegnLøype: annet påtrykk og layout', () => {
  it('tegner spesialsymboler, men bare i løypene de hører til', () => {
    const symboler = [
      { art: 'førstehjelp' as const, punkter: [{ x: 50, y: 50 }] },
      { art: 'drikke' as const, punkter: [{ x: 60, y: 50 }], løyper: ['2'] },
    ]
    const { lilla } = tegn(arrangement({ symboler }))
    const flater = lilla.filter((p): p is Fyll => p.t === 'fyll')
    expect(flater).toHaveLength(1)
    expect(omriss(flater[0]!.bane)).toMatchObject({ minX: 48, maxX: 52 })
    expect(streker(lilla).some((s) => omriss(s.bane).minX > 55)).toBe(false)
  })

  it('måler layout i millimeter på arket, og stipler rammer', () => {
    const ramme: Kartobjekt = {
      id: '1',
      art: 'ramme',
      punkter: [{ x: 0, y: 0 }, { x: 10, y: 5 }],
      farge: 'black',
      linje: { slag: 'dashed', bredde: 0.5, strek: 2, mellomrom: 1 },
    }
    // Kartet i 1:10 000 skrevet ut i 1:5 000: én millimeter på arket er en halv i kartet.
    const { lag } = tegn(arrangement({ objekter: [ramme] }), {
      paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 5000, modus: 'kart' },
    })
    const [strek] = streker(lag(FARGE_SVART))
    expect(strek!.bredde).toBeCloseTo(0.25)
    const biter = delbaner(strek!.bane)
    expect(biter).toHaveLength(20)
    expect(biter[0]!.slice(0, 6)).toEqual([FLYTT, 0, 0, LINJE, 1, 0])
  })

  it('gir layout i en egen CMYK-farge sitt eget lag, over lilla', () => {
    const tekst: Kartobjekt = {
      id: '1',
      art: 'tekst',
      punkter: [{ x: 0, y: 10 }, { x: 40, y: 5 }],
      tekst: '$(EventTitle)\n$(CourseName) $(PrintScale) $(CourseLength) km $(Ukjent)',
      farge: '1.00,0.00,1.00,0.00',
      skrift: { navn: 'Roboto', fet: true, kursiv: false, høyde: 3 },
    }
    const { liste, farger, advarsler } = tegn(arrangement({ objekter: [tekst] }))
    const grønn = farger.find((f) => f.cmyk[0] === 1 && f.cmyk[2] === 1)!
    expect(grønn.orden).toBeLessThan(farger.find((f) => f.nummer === FARGE_DEKKHVIT)!.orden)
    const [t] = liste.lag.get(grønn.nummer) as Tekst[]
    // Tusenskillet i målestokken er et hardt mellomrom, så tallet ikke deles.
    expect(t!.linjer).toEqual(['Testløp', 'A 1:15\u00a0000 1,4 km $(Ukjent)'])
    expect(t).toMatchObject({ fet: true, x: 0, juster: 'venstre' })
    // Høyden er sifferhøyden på arket.
    expect(t!.størrelse).toBeCloseTo(3 / 0.72)
    expect(advarsler).toEqual(['Tekst i skrifta Roboto er satt i Helvetica'])
  })

  it('legger hvit bunn under teksten, så stor som teksten blir', () => {
    const tekst = (t: string): Kartobjekt => ({
      id: '1',
      art: 'tekst',
      punkter: [{ x: 0, y: 10 }, { x: 200, y: 5 }],
      tekst: t,
      farge: 'black',
      skrift: { navn: 'Arial', fet: false, kursiv: false, høyde: 3 },
      hvitBunn: true,
    })
    const bredde = (t: string) => {
      const { lag } = tegn(arrangement({ objekter: [tekst(t)] }))
      const felt = lag(FARGE_DEKKHVIT) as Fyll[]
      return felt.length === 0 ? 0 : omriss(felt[0]!.bane).maxX - omriss(felt[0]!.bane).minX
    }
    const kort = bredde('Kart')
    const lang = bredde('Kart · Utgitt 2019, revidert 2024 · Ekvidistanse 5 m')
    expect(kort).toBeGreaterThan(0)
    expect(lang).toBeGreaterThan(kort * 5)
    // En plassholder som blir tom, gir ikke noe hvitt felt.
    expect(bredde('$(MapInfo)')).toBe(0)
  })

  it('tar med JPEG-bilder, PNG-bilder som er lest, og sier fra om andre', () => {
    // En JPEG på 3 × 2 piksler: bare hodet og rammehodet, som er alt som leses.
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 2, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    const jpeg = btoa(String.fromCharCode(...bytes))
    const bilde = (id: string, data: string, tekst: string): Kartobjekt => ({
      id,
      art: 'bilde',
      punkter: [{ x: 0, y: 10 }, { x: 6, y: 6 }],
      tekst,
      bilde: { format: 'jpeg', data },
    })
    const png = { bredde: 1, høyde: 1, kanaler: 3 as const, farger: new Uint8Array([1, 2, 3]), alfa: new Uint8Array([0]) }
    const { lag, advarsler } = tegn(
      arrangement({
        objekter: [bilde('1', jpeg, 'logo.jpg'), bilde('2', btoa('PNG'), 'pil.png'), bilde('3', btoa('GIF'), 'x.gif')],
      }),
      { bilder: new Map([['2', png]]) },
    )
    const [b, p] = lag(FARGE_SVART) as Bilde[]
    expect(b).toMatchObject({ t: 'bilde', x: 0, y: 6, bredde: 6, høyde: 4 })
    expect(b!.piksler).toEqual({ bredde: 3, høyde: 2, kanaler: 3 })
    expect(p!.piksler).toEqual({ bredde: 1, høyde: 1, kanaler: 3 })
    expect([...p!.png!.fil]).toEqual([...'PNG'].map((c) => c.charCodeAt(0)))
    expect(p!.png).toMatchObject({ farger: png.farger, alfa: png.alfa })
    expect(advarsler).toEqual(['Bildet «x.gif» er verken JPEG eller PNG, og er ikke med i PDF-en'])
  })

  it('tegner en SVG som vektorgrafikk, i fila sin rekkefølge, uten å strekke den', () => {
    // Rød bunn, hvit øvre halvdel oppå, og en grønn strek: tre lag, hvitt over rødt.
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' +
      '<rect width="10" height="10" fill="#ff0000"/><rect width="10" height="5" fill="#fff"/>' +
      '<path d="M0,10L10,10" stroke="#008000" stroke-width="1" fill="none"/><text>X</text></svg>'
    const logo: Kartobjekt = {
      id: '1',
      art: 'bilde',
      punkter: [{ x: 0, y: 10 }, { x: 6, y: 6 }],
      tekst: 'logo.svg',
      bilde: { format: 'svg', data: btoa(svg) },
    }
    const { liste, farger, advarsler } = tegn(arrangement({ objekter: [logo] }))
    const egne = farger.filter((f) => f.navn.startsWith('Layoutbilde'))
    expect(egne.map((f) => f.navn)).toEqual(['Layoutbilde #ff0000', 'Layoutbilde #ffffff', 'Layoutbilde #008000'])
    // Det som står senere i fila, ligger øverst: lavere orden. Alt under svart layout.
    const [rød, hvit, grønn] = egne
    expect(hvit!.orden).toBeLessThan(rød!.orden)
    expect(grønn!.orden).toBeLessThan(hvit!.orden)
    expect(grønn!.orden).toBeGreaterThan(farger.find((f) => f.nummer === FARGE_SVART)!.orden)
    expect(hvit!.cmyk).toEqual([0, 0, 0, 0])
    // Feltet er 6 × 4 mm og bildet kvadratisk: 4 × 4 mm midt i, med y oppover.
    const bunn = liste.lag.get(rød!.nummer)![0] as Fyll
    expect(omriss(bunn.bane)).toEqual({ minX: 1, minY: 6, maxX: 5, maxY: 10 })
    const topp = liste.lag.get(hvit!.nummer)![0] as Fyll
    expect(omriss(topp.bane)).toEqual({ minX: 1, minY: 8, maxX: 5, maxY: 10 })
    const strek = liste.lag.get(grønn!.nummer)![0] as Strek
    expect(strek.bredde).toBeCloseTo(0.4)
    expect(strek.bane).toEqual([FLYTT, 1, 6, LINJE, 5, 6])
    expect(advarsler).toEqual([
      'Bildet «logo.svg» har text, som ikke kommer med — gjør tekst om til stier i tegneprogrammet',
    ])
  })

  it('tegner postbeskrivelsen i svart på hvit bunn, i rutestørrelsen objektet har', () => {
    const ark: Kartobjekt = {
      id: '1',
      art: 'beskrivelse',
      punkter: [{ x: 100, y: 50 }, { x: 105, y: 50 }],
      kolonner: 2,
    }
    const { lag } = tegn(arrangement({ objekter: [ark] }))
    const bunn = lag(FARGE_ARKHVIT) as Fyll[]
    // Seks rader delt på to spalter, hver åtte ruter bred og tre høy.
    expect(bunn.map((f) => omriss(f.bane))).toEqual([
      { minX: 100, minY: 35, maxX: 140, maxY: 50 },
      { minX: 142.5, minY: 35, maxX: 182.5, maxY: 50 },
    ])
    const tekst = tekster(lag(FARGE_ARKSVART)).map((t) => t.linjer[0])
    expect(tekst).toEqual(expect.arrayContaining(['Testløp', 'A', '1,4 km', '1', '31', '2', '32']))
  })

  it('tegner doble linjer som to parallelle streker uten advarsel', () => {
    const linje: Kartobjekt = {
      id: '1',
      art: 'linje',
      punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      linje: { slag: 'double', bredde: 0.35, mellomrom: 0.5 },
    }
    const { lag, advarsler } = tegn(arrangement({ objekter: [linje] }))
    // Layout uten egen farge er Purple Pens «purple», som er øvre lilla.
    const linjer = streker(lag(FARGE_LILLA_OVRE)).filter((s) => s.bane.length === 6 && s.bane[4] === 10)
    expect(linjer).toHaveLength(2)
    expect(linjer[0]!.bane[2]).toBeGreaterThan(0)
    expect(linjer[1]!.bane[2]).toBeLessThan(0)
    expect(advarsler).toEqual([])
  })

  it('tegner rammer med avrundede hjørner og doble ellipser', () => {
    const ramme: Kartobjekt = {
      id: '1',
      art: 'ramme',
      punkter: [{ x: 0, y: 0 }, { x: 20, y: 10 }],
      farge: 'black',
      linje: { slag: 'single', bredde: 0.5, hjørne: 2 },
    }
    const ellipseObj: Kartobjekt = {
      id: '2',
      art: 'ellipse',
      punkter: [{ x: 30, y: 0 }, { x: 50, y: 10 }],
      farge: 'black',
      linje: { slag: 'double', bredde: 0.35, mellomrom: 0.5 },
    }
    const { lag, advarsler } = tegn(arrangement({ objekter: [ramme, ellipseObj] }))
    const svarte = streker(lag(FARGE_SVART))
    // 1 avrundet ramme + 2 parallelle ellipser = 3 streker
    expect(svarte).toHaveLength(3)
    // Avrundet ramme inneholder kurvekommandoer (KURVE = 2)
    expect(svarte[0]!.bane).toContain(2)
    expect(advarsler).toEqual([])
  })
})

describe('lesJpeg og sirkelbue', () => {
  it('avviser det som ikke er JPEG', () => {
    expect(lesJpeg(btoa('ikke et bilde'))).toBeNull()
    expect(lesJpeg('ikke base64 !!')).toBeNull()
  })

  it('tegner en bue som holder radien og ender der den skal', () => {
    const bane: number[] = []
    sirkelbue(0, 0, 2, 0, 270, bane)
    expect(bane.slice(0, 3)).toEqual([FLYTT, 2, 0])
    expect(bane.filter((v, i) => v === KURVE && i % 7 === 3)).toHaveLength(3)
    expect(bane.at(-2)!).toBeCloseTo(0)
    expect(bane.at(-1)!).toBeCloseTo(-2)
  })
})

describe('tegnLøype: rundt kart og dreide postnumre', () => {
  it('dreier hvert postnummer for seg etter frøet, om sitt eget midtpunkt', () => {
    const tegnMed = (nummerfrø?: string) => {
      const liste = new Tegneliste()
      tegnLøype(liste, [SVART].map((f) => ({ ...f })), { event: arrangement(), løype: LØYPE, paatrykk: NORM, ...(nummerfrø ? { nummerfrø } : {}) })
      return (liste.lag.get(FARGE_LILLA_OVRE) ?? []).filter((p): p is Tekst => p.t === 'tekst')
    }
    const rett = tegnMed()
    const dreid = tegnMed('frø')
    expect(dreid).toHaveLength(rett.length)
    expect(rett.every((t) => t.vinkel === 0)).toBe(true)
    expect(new Set(dreid.map((t) => t.vinkel.toFixed(3))).size).toBe(dreid.length)
    // Midten av tallet står der den stod.
    dreid.forEach((t, i) => {
      const r = rett[i]!
      const halv = Math.hypot(t.x - r.x, t.y - r.y)
      expect(halv).toBeLessThan(r.størrelse)
    })
    // Samme frø gir samme vinkler; et annet frø gir andre.
    expect(tegnMed('frø').map((t) => t.vinkel)).toEqual(dreid.map((t) => t.vinkel))
    expect(tegnMed('annet').map((t) => t.vinkel)).not.toEqual(dreid.map((t) => t.vinkel))
  })

  it('dekker alt utenfor sirkelen med hvitt', () => {
    const liste = new Tegneliste()
    tegnLøype(liste, [SVART].map((f) => ({ ...f })), {
      event: arrangement(),
      løype: LØYPE,
      paatrykk: NORM,
      sirkel: { midt: { x: 0, y: 0 }, radius: 50, kant: true },
    })
    const [felt] = (liste.lag.get(FARGE_DEKKHVIT) ?? []) as Fyll[]
    expect(felt!.jevnOdde).toBe(true)
    const ringer = delbaner(felt!.bane)
    expect(ringer).toHaveLength(2)
    expect(ringer[1]!.slice(0, 3)).toEqual([FLYTT, 50, 0])
  })

  it('tegner kanten rundt sirkelen hel eller stiplet', () => {
    const kant = (stiplet: boolean) => {
      const liste = new Tegneliste()
      tegnLøype(liste, [SVART].map((f) => ({ ...f })), {
        event: arrangement({ controls: [], courses: [] }),
        løype: null,
        paatrykk: NORM,
        sirkel: { midt: { x: 0, y: 0 }, radius: 50, kant: true, stiplet },
      })
      const streker = [...liste.lag.values()].flat().filter((p): p is Strek => p.t === 'strek')
      expect(streker).toHaveLength(1)
      return delbaner(streker[0]!.bane)
    }
    expect(kant(false)).toHaveLength(1)
    // Omkretsen er 314 mm, og en strek med mellomrom er 3 mm: 105 like streker.
    const biter = kant(true)
    expect(biter).toHaveLength(105)
    const lengde = (b: number[]) => {
      let sum = 0
      for (let i = 3; i < b.length; i += 3) sum += Math.hypot(b[i + 1]! - b[i - 2]!, b[i + 2]! - b[i - 1]!)
      return sum
    }
    expect(lengde(biter[0]!)).toBeCloseTo(2, 1)
    expect(lengde(biter[104]!)).toBeCloseTo(2, 1)
  })
})

describe('hvitt omriss på postnumrene', () => {
  it('har ikke omriss uten at det er slått på', () => {
    const { lag, farger } = tegn(arrangement())
    expect(lag(FARGE_NUMMEROMRISS)).toHaveLength(0)
    expect(farger.some((f) => f.nummer === FARGE_NUMMEROMRISS)).toBe(false)
  })

  it('legger tallene som hvit kant i et lag rett under tallene', () => {
    const { lag, numre, farger } = tegn(arrangement(), { paatrykk: { ...NORM, nummeromriss: 0.25 } })
    const kanter = tekster(lag(FARGE_NUMMEROMRISS))
    const tall = tekster(numre)
    expect(kanter.map((t) => t.linjer[0])).toEqual(tall.map((t) => t.linjer[0]))
    // Omrisset når 0,25 mm ut fra sifrene: streken er dobbelt så bred.
    expect(kanter[0]!.omriss).toBeCloseTo(0.5)
    expect(kanter[0]!.x).toBeCloseTo(tall[0]!.x)
    const orden = (n: number) => farger.find((f) => f.nummer === n)!.orden
    const hvit = farger.find((f) => f.nummer === FARGE_NUMMEROMRISS)!
    expect(hvit.cmyk).toEqual([0, 0, 0, 0])
    // Lavere orden ligger øverst: tallene over omrisset, omrisset over løypa.
    expect(orden(FARGE_LILLA_OVRE)).toBeLessThan(orden(FARGE_NUMMEROMRISS))
    expect(orden(FARGE_NUMMEROMRISS)).toBeLessThan(orden(FARGE_LILLA))
  })

  it('følger det en løype har for seg selv', () => {
    const { lag } = tegn(arrangement(), {
      paatrykk: { ...NORM, nummeromriss: 0.25, perLøype: { '1': { nummeromriss: 0 } } },
    })
    expect(lag(FARGE_NUMMEROMRISS)).toHaveLength(0)
  })
})

describe('kutting', () => {
  it('tegner kuttet i sin egen farge, stoppet ved ringene', () => {
    const { liste, farger, lilla } = tegn(
      arrangement({
        symboler: [{ id: '90', art: 'kutt', punkter: [{ x: 0, y: 0 }, { x: 30, y: 30 }], løyper: ['1'] }],
      }),
    )
    const blå = farger.find((f) => f.navn === 'Kutting 1,0.5,0,0')!
    expect(blå.cmyk).toEqual([1, 0.5, 0, 0])
    const [kutt] = streker(liste.lag.get(blå.nummer) ?? [])
    expect(kutt).toBeDefined()
    // Starten og posten har hver sin ring; linja går ikke inn i dem.
    expect(kutt!.bane[1]).toBeGreaterThan(1)
    expect(kutt!.bane[4]).toBeLessThan(29)
    // Den lilla løypa er tegnet som før.
    expect(streker(lilla).length).toBeGreaterThan(0)
  })

  it('trykker kuttet som løypetrykket: under strekene, blandet eller over', () => {
    const event = arrangement({
      symboler: [{ id: '90', art: 'kutt', punkter: [{ x: 0, y: 0 }, { x: 30, y: 30 }], løyper: ['1'] }],
    })
    for (const lilla of ['under', 'blandet', 'over'] as const) {
      const { farger } = tegn(event, { lilla })
      const kutt = farger.find((f) => f.navn === 'Kutting 1,0.5,0,0')!
      const lillaFarge = farger.find((f) => f.nummer === FARGE_LILLA)!
      // Rett over den lilla, så de ligger likt mot kartet.
      expect(kutt.orden, lilla).toBeLessThan(lillaFarge.orden)
      expect(kutt.orden, lilla).toBeGreaterThan(lillaFarge.orden - 0.01)
      expect(kutt.blandes, lilla).toBe(lillaFarge.blandes)
    }
  })

  it('tegner kuttet en gang til oppå et hvitt felt, når lilla ligger under strekene', () => {
    const felt: Kartobjekt = {
      id: '1',
      art: 'whiteout',
      punkter: [{ x: 10, y: 5 }, { x: 20, y: 5 }, { x: 20, y: 25 }, { x: 10, y: 25 }],
    }
    const { farger, lag } = tegn(
      arrangement({
        objekter: [felt],
        symboler: [{ id: '90', art: 'kutt', punkter: [{ x: 0, y: 0 }, { x: 30, y: 30 }], løyper: ['1'] }],
      }),
    )
    const over = farger.find((f) => f.navn === 'Kutting 1,0.5,0,0 over hvite felt')!
    expect(over.orden).toBeLessThan(farger.find((f) => f.nummer === FARGE_DEKKHVIT)!.orden)
    expect(lag(over.nummer)).toHaveLength(1)
  })

  it('tegner ikke kuttet i løyper det ikke hører til', () => {
    const { farger } = tegn(
      arrangement({
        symboler: [{ id: '90', art: 'kutt', punkter: [{ x: 0, y: 0 }, { x: 30, y: 30 }], løyper: ['2'] }],
      }),
    )
    expect(farger.some((f) => f.navn.startsWith('Kutting'))).toBe(false)
  })
})

it('tegner ikke kuttingen når alle postene skrives ut', () => {
  const { farger } = tegn(
    arrangement({
      symboler: [{ id: '90', art: 'kutt', punkter: [{ x: 0, y: 0 }, { x: 30, y: 30 }], løyper: ['1'] }],
    }),
    { løype: null },
  )
  expect(farger.some((f) => f.navn.startsWith('Kutting'))).toBe(false)
})

describe('tegnLøype: godkjenningsmerket', () => {
  const merke: Kartobjekt = {
    id: 'g',
    art: 'bilde',
    punkter: [{ x: 0, y: 20 }, { x: 13.1, y: 4.2 }],
    tekst: 'Godkjent av Heimby o-krets',
    bilde: { format: 'svg', data: TESTMERKE },
    godkjenningsmerke: 'Heimby o-krets',
    farge: '1,0,0,0',
  }
  const tekster = (liste: Tegneliste) =>
    [...liste.lag.values()].flat().filter((p): p is Tekst => p.t === 'tekst' && !/^\d+$/.test(p.linjer[0] ?? ''))

  it('tegnes med året fra kartopplysningene når kartet er godkjent', () => {
    const { liste, farger, advarsler } = tegn(arrangement({ objekter: [merke] }), {
      kartinfo: { godkjent: true, godkjentÅr: '04/11' },
    })
    expect(tekster(liste).map((t) => t.linjer)).toEqual([['Godkjent'], ['Heimby'], ['o-krets 04/11']])
    // Alt i trykkfargen til merket, ikke i RGB-fargen i SVG-en.
    expect(farger.filter((f) => f.navn.startsWith('Layoutbilde')).map((f) => f.cmyk)).toEqual([[1, 0, 0, 0]])
    expect(advarsler).toEqual([])
  })

  it('faller bort med en advarsel når kartet ikke er merket som godkjent', () => {
    const { liste, advarsler } = tegn(arrangement({ objekter: [merke] }), {
      kartinfo: { godkjentÅr: '2020' },
    })
    expect(tekster(liste)).toHaveLength(0)
    expect(advarsler[0]).toMatch(/ikke merket som godkjent/)
  })
})
