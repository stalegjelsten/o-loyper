import { describe, expect, it } from 'vitest'
import { iKorridor } from './korridor'
import { startUtkast } from './loypelegging'
import { forenkletBane, penselpunkter, tettereBane, viskStrøk, viskUt } from './pensel'
import type { EventData, Kartobjekt } from './types'

const strøk = (id: string, punkter: { x: number; y: number }[], bredde = 4): Kartobjekt => ({
  id,
  art: 'korridor',
  pensel: true,
  kantet: true,
  punkter,
  bredder: punkter.map(() => bredde),
  løyper: ['1'],
})

function utkastMed(objekter: Kartobjekt[]) {
  const event = { courses: [], controls: [], objekter } as unknown as EventData
  return startUtkast(event)
}

describe('skrapepenselen', () => {
  it('forenkler et rett drag til endepunktene', () => {
    const bane = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0.001 * (i % 2) }))
    expect(forenkletBane(bane, 0.1)).toEqual([bane[0], bane[19]])
  })

  it('beholder knekken i et drag som svinger', () => {
    const bane = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 10, y: 10 },
    ]
    expect(forenkletBane(bane, 0.1)).toEqual([bane[0], bane[2], bane[4]])
  })

  it('gjør et trykk til en flekk med to like punkter, som Purple Pen godtar', () => {
    expect(penselpunkter([{ x: 3, y: 4 }], 2)).toEqual([
      { x: 3, y: 4 },
      { x: 3, y: 4 },
    ])
  })

  it('setter inn punkter så banen kan deles hvor som helst', () => {
    const tett = tettereBane(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
      1,
    )
    expect(tett).toHaveLength(11)
  })

  it('deler et strøk i to der viskelæret går tvers over', () => {
    const s = strøk('1', [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ])
    const biter = viskStrøk(s, [{ x: 20, y: -10 }, { x: 20, y: 10 }], 2, 4)!
    expect(biter).toHaveLength(2)
    expect(Math.max(...biter[0]!.map((p) => p.x))).toBeLessThan(18)
    expect(Math.min(...biter[1]!.map((p) => p.x))).toBeGreaterThan(22)
  })

  it('lar et strøk viskelæret ikke rører, være', () => {
    const s = strøk('1', [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ])
    expect(viskStrøk(s, [{ x: 0, y: 30 }, { x: 40, y: 30 }], 2, 4)).toBeNull()
  })

  it('visker ut i utkastet: deler, sletter og rører ikke andre korridorer', () => {
    const langt = strøk('1', [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ])
    const flekk = strøk('2', [
      { x: 20, y: 20 },
      { x: 20, y: 20 },
    ])
    const korridor: Kartobjekt = { id: '3', art: 'korridor', punkter: [{ x: 20, y: -20 }, { x: 20, y: 40 }], bredder: [4, 4] }
    const u = viskUt(
      utkastMed([langt, flekk, korridor]),
      new Set(['1', '2', '3']),
      [
        { x: 20, y: -10 },
        { x: 20, y: 30 },
      ],
      2,
      4,
    )
    const objekter = u.event.objekter!
    // Flekken er borte, strøket er delt i to, og korridoren står.
    expect(objekter.find((o) => o.id === '2')).toBeUndefined()
    expect(objekter.find((o) => o.id === '3')).toEqual(korridor)
    const strøkene = objekter.filter((o) => o.pensel)
    expect(strøkene).toHaveLength(2)
    expect(strøkene.every((o) => o.løyper?.[0] === '1' && o.kantet)).toBe(true)
    // Hele området under viskelæret er hvitt igjen, og ved endene synes kartet.
    for (const x of [18.2, 20, 21.8]) expect(iKorridor(strøkene, 4, { x, y: 0 })).toBe(false)
    expect(iKorridor(strøkene, 4, { x: 2, y: 0 })).toBe(true)
    expect(iKorridor(strøkene, 4, { x: 38, y: 0 })).toBe(true)
  })
})
