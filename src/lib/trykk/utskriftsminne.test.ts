import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lagreUtskriftsvalg, lesUtskriftsvalg } from './utskriftsminne'

/** Lagring i minnet: Node har sin egen localStorage, som ikke virker uten fil. */
function minnelager(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

describe('utskriftsvalgene i nettleseren', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', minnelager())
  })

  it('husker arkene per arrangement, også en flyttet plassering', () => {
    const valg = {
      '1': { løypeId: '1', målestokk: 7500, papir: 'a4-stående' as const, lilla: 'under' as const, midt: { x: 3, y: 4 }, lagtVed: { x: 1, y: 2 } },
      '': { løypeId: null, målestokk: 10000, papir: 'fil' as const, lilla: 'over' as const },
    }
    lagreUtskriftsvalg('a', valg)
    lagreUtskriftsvalg('b', { '2': { ...valg['1'], løypeId: '2' } })
    expect(lesUtskriftsvalg('a')).toEqual(valg)
    expect(Object.keys(lesUtskriftsvalg('b')!)).toEqual(['2'])
    expect(lesUtskriftsvalg('c')).toBeUndefined()
  })

  it('hopper over det som ikke ser riktig ut', () => {
    localStorage.setItem(
      'loypelegging.utskriftsvalg',
      JSON.stringify({ a: { '1': { løypeId: '1', målestokk: 'stor', papir: 'a4-stående' }, '2': { løypeId: '2', målestokk: 5000, papir: 'a5' } } }),
    )
    expect(lesUtskriftsvalg('a')).toBeUndefined()
    localStorage.setItem('loypelegging.utskriftsvalg', '{ikke json')
    expect(lesUtskriftsvalg('a')).toBeUndefined()
  })

  it('glemmer de eldste arrangementene', () => {
    for (let i = 0; i < 25; i++) lagreUtskriftsvalg(`e${i}`, { '': { løypeId: null, målestokk: 10000, papir: 'a4-liggende', lilla: 'under' } })
    expect(lesUtskriftsvalg('e0')).toBeUndefined()
    expect(lesUtskriftsvalg('e24')).toBeDefined()
  })
})
