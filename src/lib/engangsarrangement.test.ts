import { describe, expect, it, vi } from 'vitest'

vi.mock('./db', () => ({ createEvent: vi.fn(async (e: unknown) => e) }))

import * as db from './db'
import { ENGANGSLØYPE_NAVN, lagEngangsarrangement } from './engangsarrangement'
import type { Engangsbestilling } from './server'

describe('lagEngangsarrangement', () => {
  it('lager arrangementet med én tom løype, som løypeleggeren åpnes i', async () => {
    const bestilling = { id: 'abc', tittel: 'Trening', tilbake: 'https://arkiv.example/x' } as Engangsbestilling
    const kart = new TextEncoder().encode('<?xml version="1.0"?><map></map>').buffer as ArrayBuffer
    await lagEngangsarrangement(bestilling, kart, undefined)
    const e = vi.mocked(db.createEvent).mock.calls[0][0]
    expect(e.event.courses).toEqual([expect.objectContaining({ name: ENGANGSLØYPE_NAVN, controlIds: [] })])
    expect(e.moduler).toEqual(['løyper'])
  })

  it('gir løypa navnet kartarkivet sendte', async () => {
    vi.mocked(db.createEvent).mockClear()
    const bestilling = { id: 'abc', tittel: 'Trening', tilbake: 'https://arkiv.example/x', loypenavn: 'H45' } as Engangsbestilling
    const kart = new TextEncoder().encode('<?xml version="1.0"?><map></map>').buffer as ArrayBuffer
    await lagEngangsarrangement(bestilling, kart, undefined)
    expect(vi.mocked(db.createEvent).mock.calls[0][0].event.courses.map((c) => c.name)).toEqual(['H45'])
  })

  it('tar med auto bare når stemplingene er med', async () => {
    const spor = [[59, 10, 1000], [59.001, 10.001, 2000]] as Engangsbestilling['spor']
    const stemplinger = { klokkeavvik: 0, poster: [] } as unknown as Engangsbestilling['stemplinger']
    const kart = new TextEncoder().encode('<?xml version="1.0"?><map></map>').buffer as ArrayBuffer
    const lag = async (b: Partial<Engangsbestilling>) => {
      vi.mocked(db.createEvent).mockClear()
      await lagEngangsarrangement({ id: 'abc', tittel: 'T', tilbake: 'https://arkiv.example/x', ...b } as Engangsbestilling, kart, undefined)
      return vi.mocked(db.createEvent).mock.calls[0][0].engangsløype
    }
    expect((await lag({ spor, stemplinger, auto: true }))?.auto).toBe(true)
    expect((await lag({ spor, auto: true }))?.auto).toBeUndefined()
    expect((await lag({ spor, stemplinger }))?.auto).toBeUndefined()
  })
})
