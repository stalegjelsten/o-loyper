import { describe, expect, it } from 'vitest'
import {
  antallPerGafling,
  etterStartnummer,
  lagene,
  lesLøperlister,
  listetabell,
  løpernavn,
  medLøpere,
  medStartnummer,
  raderUtenNavn,
  sammeLøperlister,
  sjekkLøpere,
  type Listeløper,
} from './loperliste'

describe('løperlista', () => {
  it('vasker det som kommer inn, og avviser det som ikke er en liste', () => {
    expect(
      lesLøperlister({
        '1': [
          { id: 'a', navn: '  Kari   Nordmann ', startnr: 12, etappe: 2, gafling: 'AB', ukjent: 1 },
          { id: 'a', navn: 'To ganger' },
          { id: 'b', navn: '' },
          'tull',
        ],
        '2': [],
      }),
    ).toEqual({ '1': [{ id: 'a', navn: 'Kari Nordmann', startnr: '12', etappe: 2, gafling: 'AB' }] })
    expect(lesLøperlister({})).toBeNull()
    expect(lesLøperlister(null)).toBeNull()
    expect(() => lesLøperlister([])).toThrow()
    expect(() => lesLøperlister({ '1': 'Kari' })).toThrow()
    expect(() => lesLøperlister({ '1': Array(1001).fill({ id: 'a', navn: 'x' }) })).toThrow(/1000/)
  })

  it('kjenner igjen like lister, og tar bort en som er tom', () => {
    const kari: Listeløper = { id: 'a', navn: 'Kari' }
    expect(sammeLøperlister({ '1': [kari], '2': [] }, { '1': [{ navn: 'Kari', id: 'a' }] })).toBe(true)
    expect(sammeLøperlister(undefined, null)).toBe(true)
    expect(sammeLøperlister({ '1': [kari] }, { '1': [{ ...kari, gafling: 'A' }] })).toBe(false)
    expect(medLøpere({ '1': [kari] }, '1', [])).toBeUndefined()
  })

  it('samler lagene og gir dem startnummer', () => {
    const l: Listeløper[] = [
      { id: 'a', navn: 'Kari', lag: 'Heimby 1', etappe: 1 },
      { id: 'b', navn: 'Per' },
      { id: 'c', navn: 'Ola', lag: 'heimby 1', etappe: 2 },
      { id: 'd', navn: 'Siv', lag: 'Fjellby' },
      { id: 'e', navn: 'Ida', lag: 'Fjellby' },
    ]
    expect(lagene(l).map((g) => g.map((x) => x.id))).toEqual([['a', 'c'], ['b'], ['d', 'e']])
    // De på samme etappelag deler nummer; en klubb uten etapper gjør det ikke.
    expect(medStartnummer(l, 10).map((x) => x.startnr)).toEqual(['10', '11', '10', '12', '13'])
  })

  it('lager rader uten navn og ordner etter startnummer', () => {
    let n = 0
    const rader = raderUtenNavn(9, 10, 2, () => `r${n++}`)
    expect(rader.map(løpernavn)).toEqual([
      'Startnr 9, etappe 1',
      'Startnr 9, etappe 2',
      'Startnr 10, etappe 1',
      'Startnr 10, etappe 2',
    ])
    expect(etterStartnummer([{ id: 'x', navn: 'Uten' }, ...[...rader].reverse()]).map((r) => r.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'x'])
  })

  it('sier fra om det som ikke stemmer', () => {
    const slag = (l: Listeløper[]) => sjekkLøpere(l, new Set(['A', 'B'])).map((m) => m.slag)
    expect(slag([{ id: 'a', navn: 'Kari', startnr: '1', gafling: 'A' }, { id: 'b', navn: 'Ola', startnr: '2', gafling: 'A' }])).toEqual([])
    expect(slag([{ id: 'a', navn: 'Kari', startnr: '1' }, { id: 'b', navn: 'kari', startnr: '1' }])).toEqual(['startnr', 'navn'])
    expect(slag([{ id: 'a', navn: 'Kari', gafling: 'X' }])).toEqual(['ukjent'])
    expect(
      slag([
        { id: 'a', navn: 'Kari', lag: 'H1', etappe: 1, gafling: 'A' },
        { id: 'b', navn: 'Ola', lag: 'H1', etappe: 2, gafling: 'A' },
      ]),
    ).toEqual(['lag'])
  })

  it('teller gaflingene og gir en tabell med kolonnene som er i bruk', () => {
    const l: Listeløper[] = [
      { id: 'a', navn: 'Kari', startnr: '1', gafling: 'B' },
      { id: 'b', navn: 'Ola', startnr: '2' },
    ]
    expect(antallPerGafling(l, ['A', 'B'])).toEqual([{ kode: 'A', antall: 0 }, { kode: 'B', antall: 1 }])
    expect(listetabell(l)).toEqual([['Startnr', 'Navn', 'Gafling'], ['1', 'Kari', 'B'], ['2', 'Ola', '']])
  })
})
