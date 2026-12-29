import { describe, expect, it } from 'vitest'
import { buerForNyeGjennomganger } from './buerundt'
import { flyttPost, rettUtStrekk, settInnILøype, startUtkast } from './loypelegging'
import type { EventData } from './types'

// Post a står like over linja fra s til b. Når b settes inn rett etter
// starten, går det nye strekket s → b gjennom ringen til a.
const event = (): EventData => ({
  title: 'Bue',
  mapFile: 'kart.ocd',
  mapFiles: ['kart.ocd'],
  mapScale: 10000,
  printScale: 10000,
  controls: [
    { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
    { id: 'b', kind: 'normal', code: '32', x: 40, y: 0, descriptions: [] },
    { id: 'a', kind: 'normal', code: '31', x: 20, y: 1, descriptions: [] },
    { id: 'm', kind: 'finish', x: 20, y: -30, descriptions: [] },
  ],
  courses: [{ id: 'c', name: 'A', controlIds: ['s', 'a', 'm'], lengthM: 510 }],
  legs: [],
})
const mål = { radius: () => 4, kryssluft: 1 }
const strekk = (e: EventData, fra: string, til: string) =>
  (e.legs ?? []).find((l) => l.fromId === fra && l.toId === til)

describe('buerForNyeGjennomganger', () => {
  const før = startUtkast(event())
  const innsatt = settInnILøype(før, 'c', 'b', 1)
  const etter = buerForNyeGjennomganger(før, innsatt, mål)

  it('legger et nytt strekk i en bue rundt posten det går gjennom', () => {
    expect(innsatt.event.courses[0]!.controlIds).toEqual(['s', 'b', 'a', 'm'])
    const bends = strekk(etter.event, 's', 'b')!.bends
    expect(bends.length).toBeGreaterThan(2)
    for (const p of bends) expect(Math.hypot(p.x - 20, p.y - 1)).toBeGreaterThanOrEqual(4 - 1e-9)
  })

  it('klipper det senere strekket der buen krysser det', () => {
    // Buen går under a, og strekket a → m går rett ned gjennom den.
    const klipp = strekk(etter.event, 'a', 'm')?.klipp ?? []
    expect(klipp).toHaveLength(1)
    expect(klipp[0]!.fra).toBeGreaterThan(3)
    expect(klipp[0]!.fra).toBeLessThan(6)
    expect(strekk(etter.event, 's', 'b')!.klipp ?? []).toEqual([])
  })

  it('lar et strekk som er gjort rett for hånd, få stå rett', () => {
    const rett = rettUtStrekk(etter, 's', 'b')
    expect(strekk(rett.event, 's', 'b')).toBeUndefined()
    expect(buerForNyeGjennomganger(etter, rett, mål)).toBe(rett)
  })

  it('flytter buen med når posten flyttes', () => {
    const flyttet = flyttPost(etter, 'a', { x: 22, y: 1 })
    const ny = buerForNyeGjennomganger(etter, flyttet, mål)
    const bends = strekk(ny.event, 's', 'b')!.bends
    // Alle knekkpunktene ligger på buen rundt der posten står nå; ingen er
    // igjen fra buen rundt der den sto.
    for (const p of bends) {
      const r = Math.hypot(p.x - 22, p.y - 1)
      expect(r).toBeGreaterThanOrEqual(4 - 1e-9)
      expect(r).toBeLessThan(4.1)
    }
  })

  it('gjør ingenting når ingenting nytt går gjennom en post', () => {
    const u = startUtkast(event())
    const kode = { ...u, event: { ...u.event, title: 'Nytt navn' } }
    expect(buerForNyeGjennomganger(u, kode, mål)).toBe(kode)
  })
})
