import { describe, expect, it } from 'vitest'
import {
  erInnfelt,
  foreslåttMålestokk,
  iOmriss,
  medMålestokk,
  medRammeform,
  mikroposter,
  områdeboks,
  områdeomriss,
  plassPåArket,
  rammeform,
  rammeomriss,
  type Innfeltramme,
} from './innfelt'
import { kurveIKartet, medFlyttetPunkt, medKurve, medNyttKurvepunkt } from './kurvemaske'
import { boks } from './layoutverktoy'
import type { Kartobjekt } from './types'

/** Ei ramme på 40 × 20 mm i et kart i 1:10 000 skrevet ut i 1:10 000, som viser 20 × 10 mm av det. */
const RAMME: Innfeltramme = {
  id: '1',
  art: 'ramme',
  punkter: [{ x: 100, y: 120 }, { x: 140, y: 100 }],
  innfelt: { midt: { x: 0, y: 0 }, målestokk: 5000 },
}

describe('innfelt kart', () => {
  it('viser området ramma har plass til i sin målestokk', () => {
    expect(områdeboks(RAMME, 10000)).toEqual({ minX: -10, minY: -5, maxX: 10, maxY: 5 })
    // Skrives arket ut i 1:7 500, er den samme ramma i kartet mindre på arket.
    expect(områdeboks(RAMME, 7500).maxX).toBeCloseTo((20 * 5000) / 7500)
  })

  it('har de runde hjørnene til ramma i området også', () => {
    const rund: Innfeltramme = { ...RAMME, linje: { slag: 'single', bredde: 0.5, hjørne: 10 } }
    const omriss = områdeomriss(rund, 10000, 10000)
    expect(iOmriss(omriss, { x: 0, y: 0 })).toBe(true)
    expect(iOmriss(omriss, { x: 9.8, y: 0 })).toBe(true)
    expect(iOmriss(omriss, { x: 9.8, y: 4.8 })).toBe(false)
    expect(iOmriss(områdeomriss(RAMME, 10000, 10000), { x: 9.8, y: 4.8 })).toBe(true)
  })

  it('beholder området når målestokken endres, og gjør ramma større', () => {
    const større = medMålestokk(RAMME, 2500)
    expect(områdeboks(større, 10000)).toEqual(områdeboks(RAMME, 10000))
    expect(større.punkter).toEqual([{ x: 80, y: 130 }, { x: 160, y: 90 }])
  })

  it('er bare rammer med et utsnitt', () => {
    const { innfelt: _, ...ramme } = RAMME
    expect(erInnfelt(RAMME)).toBe(true)
    expect(erInnfelt(ramme as Kartobjekt)).toBe(false)
  })
})

describe('formen på ramma', () => {
  /** Som `RAMME`, lagt ut på et ark i 1:10 000. */
  const lagtUt: Innfeltramme = { ...RAMME, målestokk: 10000, linje: { slag: 'single', bredde: 0.5, hjørne: 3 } }

  it('er en firkant til den blir en oval eller en egen form', () => {
    expect(rammeform(lagtUt)).toBe('firkant')
    const oval: Innfeltramme = { ...lagtUt, ...medRammeform(lagtUt, 'oval') }
    expect(rammeform(oval)).toBe('oval')
    // Ovalen fyller boksen, og hjørnene er utenfor den.
    const omriss = rammeomriss(oval, 1)
    const b = boks(omriss)
    expect([b.minX, b.maxX, b.minY, b.maxY].map((v) => Math.round(v * 100) / 100)).toEqual([100, 140, 100, 120])
    expect(iOmriss(omriss, { x: 102, y: 102 })).toBe(false)
    expect(iOmriss(omriss, { x: 120, y: 101 })).toBe(true)
    // Området i kartet har den samme formen.
    expect(iOmriss(områdeomriss(oval, 10000, 10000), { x: 9, y: 4.5 })).toBe(false)
    // En egen form begynner med den som står.
    expect(rammeform({ ...oval, ...medRammeform(oval, 'egen') })).toBe('egen')
    expect({ ...oval, ...medRammeform(oval, 'egen') }.kurve).toEqual(oval.kurve)
    expect(rammeform({ ...oval, ...medRammeform(oval, 'firkant') })).toBe('firkant')
  })

  it('formes med punkter, og kartet i den står i ro på arket', () => {
    const egen: Innfeltramme = { ...lagtUt, ...medRammeform(lagtUt, 'egen') }
    const punkter = kurveIKartet(egen)!
    expect(punkter.map((p) => [p.x, p.y])).toEqual([[140, 100], [140, 120], [100, 120], [100, 100]])
    // Hjørnet øverst til høyre dras 10 mm ut: ramma vokser bare den veien.
    const dratt = medKurve(egen, medFlyttetPunkt(punkter, 1, { x: 150, y: 120 }))
    expect(boks(dratt.punkter)).toEqual({ minX: 100, maxX: 150, minY: 100, maxY: 120 })
    // Terrenget som sto i (120, 110) på arket, gjør det fortsatt: 10 mm på
    // arket er 5 mm i kartet, og midten av ramma er flyttet 5 mm.
    expect(dratt.innfelt!.midt.x).toBeCloseTo(2.5)
    const igjen = kurveIKartet(dratt)!
    expect(igjen[1]!.x).toBeCloseTo(150)
    expect(igjen[2]!.x).toBeCloseTo(100)
    // Et nytt punkt på toppen, dratt opp, gir en bue der.
    const bue = medKurve(egen, medNyttKurvepunkt(punkter, 1, { x: 120, y: 130 }))
    expect(kurveIKartet(bue)).toHaveLength(5)
    expect(iOmriss(rammeomriss(bue, 1), { x: 120, y: 126 })).toBe(true)
    expect(iOmriss(rammeomriss(egen, 1), { x: 120, y: 126 })).toBe(false)
  })

  it('beholder formen i en annen målestokk', () => {
    const oval: Innfeltramme = { ...lagtUt, ...medRammeform(lagtUt, 'oval') }
    const større = medMålestokk(oval, 2500)
    expect(større.kurve).toEqual(oval.kurve)
    expect(boks(rammeomriss(større, 1)).maxX).toBeCloseTo(160)
  })
})

describe('postene som bare står i det innfelte kartet', () => {
  const post = (id: string, x: number, kind = 'normal') => ({ id, x, y: 0, kind })
  const poster = [post('S', -50, 'start'), post('7', -9), post('8', -4), post('9', 0), post('10', 4), post('11', 9), post('12', 60)]
  const par = poster.slice(1).map((c, i) => ({ fromId: poster[i]!.id, toId: c.id }))
  const område = områdeomriss(RAMME, 10000, 10000)

  it('er de løypa både kommer til og går fra inne i området', () => {
    expect([...mikroposter(poster, par, [område])]).toEqual(['8', '9', '10'])
  })

  it('er ikke en post løypa også er innom utenfra', () => {
    expect([...mikroposter(poster, [...par, { fromId: '12', toId: '9' }], [område])]).toEqual(['8', '10'])
  })

  it('er ingen uten strekk, og heller ikke start og mål', () => {
    expect(mikroposter(poster, [], [område]).size).toBe(0)
    const korte = [post('S', -5, 'start'), post('1', 0), post('F', 5, 'finish')]
    expect([...mikroposter(korte, [{ fromId: 'S', toId: '1' }, { fromId: '1', toId: 'F' }], [område])]).toEqual(['1'])
  })
})

describe('et nytt innfelt kart', () => {
  const a4 = { bredde: 210, høyde: 297 }

  it('blir dobbelt så stort, eller det nærmeste som får plass', () => {
    expect(foreslåttMålestokk({ bredde: 30, høyde: 30 }, a4, 10000, 10000)).toBe(5000)
    expect(foreslåttMålestokk({ bredde: 80, høyde: 30 }, a4, 10000, 10000)).toBe(7500)
    expect(foreslåttMålestokk({ bredde: 20, høyde: 20 }, a4, 4000, 4000)).toBe(2000)
  })

  it('legges i hjørnet der det dekker færrest poster', () => {
    const ark = { minX: 0, minY: 0, maxX: 210, maxY: 297 }
    const område = { minX: 90, minY: 140, maxX: 120, maxY: 160 }
    // Postene står øverst til høyre og til venstre.
    const poster = [{ x: 180, y: 270 }, { x: 30, y: 270 }]
    const [a, b] = plassPåArket(område, 5000, ark, 10000, 10000, poster)
    expect(a).toEqual({ x: 140, y: 50 })
    expect(b).toEqual({ x: 200, y: 10 })
  })
})
