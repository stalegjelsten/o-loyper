import { describe, expect, it } from 'vitest'
import { medKartetSomUtsnitt } from './kartprosjekt'
import { standardvalg, utskriftsoppsett } from './trykk/utskriftsvalg'
import type { EventData } from './types'

const tomt: EventData = {
  title: 'Kolsås',
  mapFile: 'kolsas.ocd',
  mapFiles: ['kolsas.ocd'],
  mapScale: 10000,
  controls: [],
  courses: [],
}
const kartet = { minX: -200, minY: -150, maxX: 200, maxY: 150 }

describe('medKartetSomUtsnitt', () => {
  it('gir et kart uten poster hele kartet som utsnitt', () => {
    expect(medKartetSomUtsnitt(tomt, kartet).utskrift?.område).toEqual(kartet)
  })

  it('lar løypefila stå når den har poster eller et utsnitt', () => {
    const medPost = {
      ...tomt,
      controls: [{ id: '1', code: '31', kind: 'normal', x: 0, y: 0 }],
    } as unknown as EventData
    expect(medKartetSomUtsnitt(medPost, kartet)).toBe(medPost)
    const medUtsnitt = { ...tomt, utskrift: { område: { minX: 0, minY: 0, maxX: 10, maxY: 10 } } }
    expect(medKartetSomUtsnitt(medUtsnitt, kartet)).toBe(medUtsnitt)
  })

  it('gjør det mulig å skrive ut kartet, med arket midt på', () => {
    const paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000 } as Parameters<
      typeof utskriftsoppsett
    >[2]
    expect(() => utskriftsoppsett(tomt, standardvalg(tomt, null, paatrykk), paatrykk)).toThrow()
    const event = medKartetSomUtsnitt(tomt, kartet)
    const valg = { ...standardvalg(event, null, paatrykk), papir: 'a4-liggende' as const }
    const { utsnitt } = utskriftsoppsett(event, valg, paatrykk)
    expect((utsnitt.minX + utsnitt.maxX) / 2).toBeCloseTo(0)
    expect((utsnitt.minY + utsnitt.maxY) / 2).toBeCloseTo(0)
    expect(utsnitt.maxX - utsnitt.minX).toBeCloseTo(297)
  })
})
