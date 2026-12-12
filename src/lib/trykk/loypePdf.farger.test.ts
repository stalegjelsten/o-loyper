import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import { løypetegning, type Sidevalg } from './loypePdf'
import type { Karttegning, OcadKart } from './ocadTegner'

const KART: OcadKart = {
  objects: [],
  symbols: [],
  colors: [
    { number: 1, name: 'Svart', cmyk: [0, 0, 0, 100], renderOrder: 0 },
    { number: 2, name: 'Gul', cmyk: [0, 27, 79, 0], renderOrder: 1 },
  ],
}

const EVENT: EventData = {
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [{ id: 's', kind: 'start', x: 0, y: 0, descriptions: [] }],
  courses: [],
}

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

const side = (over: Partial<Sidevalg> = {}): Sidevalg => ({
  event: EVENT,
  løypeId: null,
  paatrykk: PAATRYKK,
  utsnitt: { minX: -10, minY: -10, maxX: 10, maxY: 10 },
  ...over,
})

const gul = (farger: { nummer: number; cmyk: number[] }[]) => farger.find((f) => f.nummer === 2)!.cmyk

describe('løypetegning med justerte kartfarger', () => {
  it('tegner kartet med fargene justert, også fra bufferet, uten å endre bufferet', async () => {
    const kilde = { t: 'ocad' as const, ocad: KART }
    const buffer = new Map<string, Karttegning>()
    const justert = side({ fargejustering: { '2': { styrke: 0.5 } } })
    const første = await løypetegning(kilde, justert, new Map(), buffer)
    expect(gul(første.farger)).toEqual([0, 0.135, 0.395, 0])
    const igjen = await løypetegning(kilde, justert, new Map(), buffer)
    expect(gul(igjen.farger)).toEqual([0, 0.135, 0.395, 0])
    const uten = await løypetegning(kilde, side(), new Map(), buffer)
    expect(gul(uten.farger)).toEqual([0, 0.27, 0.79, 0])
  })
})
