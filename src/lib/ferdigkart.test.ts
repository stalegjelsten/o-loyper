// Basen gir buffere fra Node, som jsdom ikke kjenner igjen som sine egne.
// @vitest-environment node
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mørkekart } from './kartmorke'
import type { ClipBox, OcadMapResult } from './ocadMap'

/** Et ferdig kart der bufferne tar flere biter, med innhold som avslører ombytting. */
function ferdig(byte = 9_000_000, frø = 1): OcadMapResult {
  const hjørner = new Uint8Array(byte)
  for (let i = 0; i < byte; i += 1000) hjørner[i] = (i / 1000 + frø) & 0xff
  return {
    data: new Blob([]),
    geometri: {
      hjørner: hjørner.buffer,
      indekser: new Uint32Array([3, 1, 2, frø]).buffer,
      midt: [10, 20],
      karthjørner: 4,
      lag: [{ orden: 1, farge: [1, 0, 0], biter: [{ slag: 0, fra: 0, antall: 3, boks: [0, 0, 1, 1] }] }],
    },
    style: [],
    crs: { scale: 10000 } as OcadMapResult['crs'],
    bounds: [1, 2, 3, 4],
    objectCount: 7,
    keptCount: 5,
  }
}

const utsnitt: ClipBox = { minX: 0, minY: 0, maxX: 10, maxY: 10, marginM: 0 }
const ja = async () => true

/** Modulen holder tilkoblingen, så en ny base krever at den lastes på nytt. */
const last = () => import('./ferdigkart')
type Modul = Awaited<ReturnType<typeof last>>

async function husk(m: Modul, kart: string, klipp: ClipBox | undefined, k: OcadMapResult, fortsatt = ja) {
  const p = m.huskFerdigkart(kart, klipp, k, fortsatt)
  await vi.advanceTimersByTimeAsync(1000)
  await p
}

async function innhold() {
  const b = await openDB('o-loyper-ferdigkart')
  const ut = { oversikt: await b.getAll('oversikt'), biter: await b.getAllKeys('innhold') }
  b.close()
  return ut
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
  // Bare ventingen er falsk; basen trenger de ekte mikrooppgavene.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 5 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ferdige kart på enheten', () => {
  it('gir kartet tilbake slik det var, også når det er delt i biter', async () => {
    const m = await last()
    const k = ferdig()
    await husk(m, 'a', undefined, k)
    const igjen = await m.finnFerdigkart('a', undefined)
    expect(igjen).toMatchObject({ bounds: [1, 2, 3, 4], objectCount: 7, keptCount: 5, style: [] })
    expect(igjen!.data).toBeInstanceOf(Blob)
    expect(Buffer.from(igjen!.geometri!.hjørner).equals(Buffer.from(k.geometri!.hjørner))).toBe(true)
    expect(new Uint32Array(igjen!.geometri!.indekser)).toEqual(new Uint32Array([3, 1, 2, 1]))
    expect(igjen!.geometri!.lag).toEqual(k.geometri!.lag)
    // Kartet som er i bruk, er urørt: bufferne kopieres.
    expect(k.geometri!.hjørner.byteLength).toBe(9_000_000)
  })

  it('gir bare kartet for det samme utsnittet, og holder hele kartet for seg', async () => {
    const m = await last()
    await husk(m, 'a', undefined, ferdig(100, 1))
    await husk(m, 'a', utsnitt, ferdig(100, 2))
    const frø = (k: OcadMapResult | null) => new Uint32Array(k!.geometri!.indekser)[3]
    expect(frø(await m.finnFerdigkart('a', undefined))).toBe(1)
    expect(frø(await m.finnFerdigkart('a', utsnitt))).toBe(2)
    expect(await m.finnFerdigkart('a', { ...utsnitt, maxX: 11 })).toBeNull()
    expect(await m.finnFerdigkart('b', undefined)).toBeNull()
    // Et nytt utsnitt tar plassen til det forrige.
    await husk(m, 'a', { ...utsnitt, maxX: 11 }, ferdig(100, 3))
    expect(await m.finnFerdigkart('a', utsnitt)).toBeNull()
    expect((await innhold()).oversikt).toHaveLength(2)
  })

  it('bruker ikke det en annen versjon av appen laget, og rydder det bort', async () => {
    let m = await last()
    await husk(m, 'a', undefined, ferdig())
    vi.stubGlobal('__BUILD_ID__', 'nyere')
    const b = await openDB('o-loyper-ferdigkart')
    const [rad] = await b.getAll('oversikt')
    await b.put('oversikt', { ...rad, bygg: 'eldre', avtrykk: rad.avtrykk.replace('test', 'eldre') })
    b.close()
    vi.resetModules()
    m = await last()
    expect(await m.finnFerdigkart('a', undefined)).toBeNull()
    await m.ryddFerdigkart(new Set(['a']))
    expect(await innhold()).toEqual({ oversikt: [], biter: [] })
  })

  it('leser kartfila når en bit mangler, og rydder biter etter en avbrutt lagring', async () => {
    const m = await last()
    await husk(m, 'a', undefined, ferdig())
    const { biter } = await innhold()
    expect(biter.length).toBeGreaterThan(4)
    const b = await openDB('o-loyper-ferdigkart')
    await b.delete('innhold', biter[2]!)
    await b.put('innhold', new ArrayBuffer(3), ['avbrutt', 1])
    b.close()
    expect(await m.finnFerdigkart('a', undefined)).toBeNull()
    await m.ryddFerdigkart(new Set(['a']))
    expect((await innhold()).biter.some((n) => (n as unknown as [string])[0] === 'avbrutt')).toBe(false)
  })

  it('sletter kartene til versjoner som er borte', async () => {
    const m = await last()
    await husk(m, 'a', undefined, ferdig(100))
    await husk(m, 'a', utsnitt, ferdig(100))
    await husk(m, 'b', undefined, ferdig(100))
    await m.glemFerdigkart(['a'])
    expect((await innhold()).oversikt.map((r) => r.kart)).toEqual(['b'])
    await m.ryddFerdigkart(new Set())
    expect(await innhold()).toEqual({ oversikt: [], biter: [] })
  })

  it('lagrer ikke når kartet er låst eller slettet i mellomtiden', async () => {
    const m = await last()
    await husk(m, 'a', undefined, ferdig(100), async () => false)
    expect(await m.finnFerdigkart('a', undefined)).toBeNull()
    // Retten forsvinner mens bitene lagres.
    let spurt = 0
    await husk(m, 'a', undefined, ferdig(), async () => spurt++ === 0)
    expect(spurt).toBe(2)
    expect(await innhold()).toEqual({ oversikt: [], biter: [] })
  })

  it('lar de som er brukt for lengst siden vike, og lagrer ikke på en full enhet', async () => {
    const m = await last()
    const b = await openDB('o-loyper-ferdigkart', 1, {
      upgrade(d) {
        d.createObjectStore('oversikt', { keyPath: 'nøkkel' })
        d.createObjectStore('innhold')
      },
    })
    const rad = (kart: string, brukt: number) => ({ nøkkel: `${kart}|hele`, kart, avtrykk: '', bygg: 'test', innhold: kart, byte: 90e6, brukt })
    await b.put('oversikt', rad('gammel', 1))
    await b.put('oversikt', rad('nyere', 2))
    b.close()
    await husk(m, 'a', undefined, ferdig(25_000_000))
    expect((await innhold()).oversikt.map((r) => r.kart).sort()).toEqual(['a', 'nyere'])

    vi.stubGlobal('navigator', { ...navigator, storage: { estimate: async () => ({ quota: 1000, usage: 900 }) } })
    await husk(m, 'c', undefined, ferdig(100))
    expect((await innhold()).oversikt.map((r) => r.kart)).not.toContain('c')
  })

  it('gir null når basen ikke virker, så kartfila leses', async () => {
    const m = await last()
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('stengt') } })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await m.finnFerdigkart('a', undefined)).toBeNull()
    await husk(m, 'a', undefined, ferdig(100))
  })

  it('husker mørket bak postnumrene', async () => {
    const m = await last()
    const mørke: Mørkekart = { minX: 1, maxY: 2, celle: 0.25, kolonner: 2, rader: 2, verdi: new Uint8Array([1, 2, 3, 255]) }
    expect(await m.finnFerdigMørke('a')).toBeNull()
    await m.huskFerdigMørke('a', mørke, ja)
    expect(await m.finnFerdigMørke('a')).toEqual(mørke)
  })
})
