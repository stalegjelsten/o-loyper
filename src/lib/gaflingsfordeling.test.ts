import { describe, expect, it } from 'vitest'
import { fordelPåLøperne } from './gaflingsfordeling'
import type { Listeløper } from './loperliste'

const enkelt = (n: number): Listeløper[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, navn: `Løper ${i}` }))
const stafett = (lag: number, etapper: number): Listeløper[] =>
  Array.from({ length: lag * etapper }, (_, i) => ({
    id: `r${i}`,
    navn: '',
    startnr: String(Math.floor(i / etapper) + 1),
    etappe: (i % etapper) + 1,
  }))
const telt = (løpere: Listeløper[]) => {
  const ut: Record<string, number> = {}
  for (const l of løpere) ut[l.gafling!] = (ut[l.gafling!] ?? 0) + 1
  return ut
}
/** Kodene til en løype med så mange gaflinger etter hverandre, hver med `greiner` greiner. */
const kombinasjoner = (gaflinger: number, greiner: number): string[] => {
  let ut = ['']
  for (let g = 0; g < gaflinger; g++) {
    ut = ut.flatMap((k) => Array.from({ length: greiner }, (_, i) => k + String.fromCharCode(65 + g * greiner + i)))
  }
  return ut
}
/** Flest greiner to av løperne har felles. */
const flestFelles = (løpere: Listeløper[]) =>
  Math.max(...løpere.flatMap((a, i) => løpere.slice(i + 1).map((b) => [...a.gafling!].filter((x) => b.gafling!.includes(x)).length)))
/** To gaflinger med tre greiner hver. */
const NI = ['AD', 'AE', 'AF', 'BD', 'BE', 'BF', 'CD', 'CE', 'CF']

describe('fordelPåLøperne', () => {
  it('bruker gaflingene like mange ganger, og naboene får ulike', () => {
    const ut = fordelPåLøperne(enkelt(10), ['A', 'B', 'C'])
    expect(telt(ut)).toEqual({ A: 4, B: 3, C: 3 })
    ut.slice(1).forEach((l, i) => expect(l.gafling).not.toBe(ut[i]!.gafling))
  })

  it('tar greinene like ofte når det er flere gaflinger enn løpere', () => {
    const ut = fordelPåLøperne(enkelt(3), NI)
    for (const plass of [0, 1]) expect(new Set(ut.map((l) => l.gafling![plass])).size).toBe(3)
  })

  it('sprer åtte løpere på 64 gaflinger så ingen to er like i mer enn halve løypa', () => {
    const koder = kombinasjoner(6, 2)
    const ut = fordelPåLøperne(enkelt(8), koder)
    // De åtte første i lista er like i opptil fem av de seks gaflingene.
    expect(flestFelles(koder.slice(0, 8).map((gafling, i) => ({ id: `${i}`, navn: '', gafling })))).toBe(5)
    expect(flestFelles(ut)).toBe(3)
    expect(flestFelles(fordelPåLøperne(enkelt(8), kombinasjoner(5, 3)))).toBeLessThanOrEqual(2)
    // En til får den som er minst lik dem som alt er delt ut.
    const med = fordelPåLøperne([...ut, { id: 'ny', navn: 'Ny' }], koder)
    expect(med.slice(0, 8)).toEqual(ut)
    expect(new Set(med.map((l) => l.gafling)).size).toBe(9)
    expect(flestFelles(med)).toBeLessThanOrEqual(5)
    // Det samme spørsmålet gir det samme svaret.
    expect(fordelPåLøperne(enkelt(8), koder)).toEqual(ut)
  })

  it('lar hvert stafettlag løpe alle greinene, og bruker alle gaflingene likt', () => {
    const ut = fordelPåLøperne(stafett(6, 3), NI)
    for (let lag = 0; lag < 6; lag++) {
      const koder = ut.slice(lag * 3, lag * 3 + 3).map((l) => l.gafling!)
      for (const plass of [0, 1]) expect(new Set(koder.map((k) => k[plass])).size).toBe(3)
    }
    expect(Object.values(telt(ut))).toEqual(Array(9).fill(2))
  })

  it('gir laget sløyfene i ulik rekkefølge', () => {
    const ut = fordelPåLøperne(stafett(2, 2), ['AB', 'BA'])
    expect(ut.map((l) => l.gafling)).toEqual(expect.arrayContaining(['AB', 'BA']))
    expect(ut[0]!.gafling).not.toBe(ut[1]!.gafling)
    // Den samme etappen løpes i begge rekkefølgene.
    expect(ut[0]!.gafling).not.toBe(ut[2]!.gafling)
  })

  it('lar dem som har en gafling, beholde den, og teller dem med', () => {
    const inn = enkelt(4).map((l, i) => (i < 2 ? { ...l, gafling: 'A' } : l))
    expect(fordelPåLøperne(inn, ['A', 'B']).map((l) => l.gafling)).toEqual(['A', 'A', 'B', 'B'])
    expect(telt(fordelPåLøperne(inn, ['A', 'B'], { hvem: 'alle' }))).toEqual({ A: 2, B: 2 })
  })

  it('gir en ny til den som har en gafling løypa ikke har lenger', () => {
    const inn: Listeløper[] = [{ id: 'a', navn: 'Kari', gafling: 'X' }]
    expect(fordelPåLøperne(inn, ['A'])[0]!.gafling).toBe('A')
    // En gafling utenom utvalget står når løypa har den.
    expect(fordelPåLøperne(inn, ['A'], { hvem: 'mangler' }, new Set(['A', 'X']))[0]!.gafling).toBe('X')
  })

  it('gir naboene i lista og klubbkameratene ulike, men teller hver for seg når laget ikke har etapper', () => {
    const inn = enkelt(14).map((l, i) => ({ ...l, lag: ['Heimby OK', 'Fjellby IL', 'Skogby OL'][i % 3]! }))
    const ut = fordelPåLøperne(inn, ['AC', 'AD', 'BC', 'BD'])
    expect(Object.values(telt(ut)).sort()).toEqual([3, 3, 4, 4])
    ut.slice(1).forEach((l, i) => expect(l.gafling).not.toBe(ut[i]!.gafling))
    for (const klubb of ['Heimby OK', 'Fjellby IL', 'Skogby OL']) {
      expect(new Set(ut.filter((l) => l.lag === klubb).map((l) => l.gafling)).size).toBeGreaterThan(2)
    }
  })

  it('holder greinene som er låst til en etappe, der', () => {
    const ut = fordelPåLøperne(stafett(4, 2), ['A', 'B', 'C'], { hvem: 'alle', etappeGreiner: { C: 2 } })
    for (const l of ut) expect(l.gafling === 'C').toBe(l.etappe === 2)
  })

  it('er rask nok for et stort løp', () => {
    const koder = kombinasjoner(9, 2)
    const start = performance.now()
    const ut = fordelPåLøperne(stafett(330, 3), koder)
    expect(performance.now() - start).toBeLessThan(4000)
    expect(ut.every((l) => l.gafling)).toBe(true)
  })
})
