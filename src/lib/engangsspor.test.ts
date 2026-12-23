import { describe, expect, it } from 'vitest'
import { FARTSFARGER } from './avspilling'
import type { Engangssporpunkt } from './engangsloype'
import { sporMedTid, synligeMinutter } from './engangsspor'

const T0 = Date.UTC(2019, 5, 1, 10, 0, 0)
const tilMm = (lat: number, lon: number) => [(lon - 10) * 1000, (lat - 60) * 1000] as const

/** Nordover i `sek` sekunder, 3 m/s, men stille mellom `stopp[0]` og `stopp[1]`. */
function løp(sek: number, stopp: [number, number]): Engangssporpunkt[] {
  let lat = 60
  return Array.from({ length: sek + 1 }, (_, i) => {
    if (i > 0 && (i <= stopp[0] || i > stopp[1])) lat += 0.000027
    return [lat, 10, T0 + i * 1000]
  })
}

describe('sporet i en engangsløype', () => {
  it('er rødt der løperen sto ved posten, og grønt der hen løp', () => {
    const { biter } = sporMedTid(løp(600, [280, 360]), tilMm)
    const farger = biter!.map((b) => b.farge)
    expect(farger).toContain(FARTSFARGER[0])
    expect(farger[0]).toBe(FARTSFARGER.at(-1))
    expect(farger.at(-1)).toBe(FARTSFARGER.at(-1))
  })

  it('teller minuttene fra starten når den er kjent, ellers fra der sporet begynner', () => {
    const spor = løp(600, [280, 360])
    const uten = sporMedTid(spor, tilMm).minutter
    expect(uten.map((m) => m.minutt)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    const med = sporMedTid(spor, tilMm, { fra: T0 + 150_000, til: T0 + 590_000 }).minutter
    expect(med.map((m) => m.minutt)).toEqual([1, 2, 3, 4, 5, 6, 7])
    // Ett minutt etter starten er 210 sekunder ut i sporet.
    expect(med[0]!.y).toBeCloseTo(210 * 0.027, 3)
    // En start et helt annet sted: minuttene telles fra sporet.
    expect(sporMedTid(spor, tilMm, { fra: T0 + 9_000_000 }).minutter).toHaveLength(10)
  })

  it('tåler et spor uten nok punkter', () => {
    expect(sporMedTid([[60, 10, T0]], tilMm)).toEqual({ biter: null, minutter: [] })
  })
})

describe('minuttene som får tallet sitt', () => {
  const rad = (steg: number) => Array.from({ length: 20 }, (_, i) => ({ x: i * steg, y: 0, minutt: i + 1 }))
  it('er alle når det er god plass, og de runde når det er trangt', () => {
    expect(synligeMinutter(rad(50)).size).toBe(20)
    expect([...synligeMinutter(rad(8))].sort((a, b) => a - b)).toEqual([5, 10, 15, 20])
  })
})
