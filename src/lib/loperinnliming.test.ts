import { describe, expect, it } from 'vitest'
import { flettLøpere, innlimteLøpere, lesInnliming } from './loperinnliming'
import type { Listeløper } from './loperliste'

const KODER = ['AC', 'AD', 'BC', 'BD']

function les(tekst: string, opptatte: string[] = []) {
  const inn = lesInnliming(tekst, KODER)!
  let n = 0
  return {
    kolonner: inn.kolonner,
    overskrift: inn.overskrift,
    løpere: innlimteLøpere(inn, KODER, () => `r${n++}`, opptatte).map(({ id: _id, ...l }) => l),
  }
}

describe('lesInnliming', () => {
  it('tar én løper per linje, med og uten startnummer', () => {
    expect(les('Kari Nordmann\n\nOla  Hansen\n').løpere).toEqual([{ navn: 'Kari Nordmann' }, { navn: 'Ola Hansen' }])
    expect(les('12 Kari Nordmann\n13. Ola Hansen\n14 – Per Lie').løpere).toEqual([
      { navn: 'Kari Nordmann', startnr: '12' },
      { navn: 'Ola Hansen', startnr: '13' },
      { navn: 'Per Lie', startnr: '14' },
    ])
  })

  it('leser et regneark med overskrift', () => {
    const r = les('Startnr\tNavn\tKlubb\tKlasse\n1\tKari Nordmann\tHeimby OK\tD21\n2\tOla Hansen\tFjellby IL\tH21')
    expect(r.kolonner).toEqual(['startnr', 'navn', 'lag', 'hopp'])
    expect(r.løpere).toEqual([
      { navn: 'Kari Nordmann', startnr: '1', lag: 'Heimby OK' },
      { navn: 'Ola Hansen', startnr: '2', lag: 'Fjellby IL' },
    ])
  })

  it('gjetter kolonnene uten overskrift', () => {
    const r = les('1\tKari Nordmann\tHeimby OK\n2\tOla Hansen\tFjellby IL\n3\tPer Lie\tHeimby OK')
    expect(r.kolonner).toEqual(['startnr', 'navn', 'lag'])
    expect(les('Kari Nordmann;1\nOla Hansen;2').løpere[0]).toEqual({ navn: 'Kari Nordmann', startnr: '1' })
    expect(les('1,Kari Nordmann\n2,Ola Hansen').løpere[1]).toEqual({ navn: 'Ola Hansen', startnr: '2' })
  })

  it('setter sammen fornavn og etternavn, og snur «Nordmann, Kari»', () => {
    expect(les('Fornavn;Etternavn\nKari;Nordmann').løpere).toEqual([{ navn: 'Kari Nordmann' }])
    expect(les('Kari\tNordmann\nOla\tHansen').løpere[1]).toEqual({ navn: 'Ola Hansen' })
    expect(les('Nordmann, Kari\nHansen, Ola Magnus').løpere).toEqual([{ navn: 'Kari Nordmann' }, { navn: 'Ola Magnus Hansen' }])
    expect(les('Nr;Navn\n4;"Nordmann, Kari"').løpere).toEqual([{ navn: 'Kari Nordmann', startnr: '4' }])
  })

  it('gir laget på en linje hver sin etappe', () => {
    expect(les('Heimby 1: Kari N, Ola H, Per L').løpere).toEqual([
      { navn: 'Kari N', lag: 'Heimby 1', etappe: 1 },
      { navn: 'Ola H', lag: 'Heimby 1', etappe: 2 },
      { navn: 'Per L', lag: 'Heimby 1', etappe: 3 },
    ])
    expect(les('Kari N, Ola H\nPer L, Anne D\nSiv B', ['Lag 1']).løpere.map((l) => [l.navn, l.lag, l.etappe])).toEqual([
      ['Kari N', 'Lag 2', 1],
      ['Ola H', 'Lag 2', 2],
      ['Per L', 'Lag 3', 1],
      ['Anne D', 'Lag 3', 2],
      ['Siv B', undefined, undefined],
    ])
  })

  it('leser stafettlag med en kolonne per etappe', () => {
    const r = les('Startnr\tLag\tEtappe 1\tEtappe 2\n7\tHeimby 2\tKari Nordmann\tOla Hansen')
    expect(r.løpere).toEqual([
      { navn: 'Kari Nordmann', startnr: '7', lag: 'Heimby 2', etappe: 1 },
      { navn: 'Ola Hansen', startnr: '7', lag: 'Heimby 2', etappe: 2 },
    ])
  })

  it('tar gaflingen fra lista når løypa har den', () => {
    expect(les('Navn;Gafling\nKari Nordmann;ad\nOla Hansen;Lang BC\nPer Lie;XY').løpere).toEqual([
      { navn: 'Kari Nordmann', gafling: 'AD' },
      { navn: 'Ola Hansen', gafling: 'BC' },
      { navn: 'Per Lie' },
    ])
  })

  it('gir ingenting for en tom liste', () => {
    expect(lesInnliming(' \n\n')).toBeNull()
  })
})

describe('flettLøpere', () => {
  it('fyller navnene inn på startnummer som alt har en gafling', () => {
    const før: Listeløper[] = [
      { id: 'a', navn: '', startnr: '1', gafling: 'AC' },
      { id: 'b', navn: 'Ola Hansen', gafling: 'BD' },
    ]
    const ut = flettLøpere(før, [
      { id: 'x', navn: 'Kari Nordmann', startnr: '1' },
      { id: 'y', navn: 'ola hansen', startnr: '2' },
      { id: 'z', navn: 'Per Lie', startnr: '3' },
    ])
    expect(ut).toMatchObject({ lagtTil: 1, oppdatert: 2 })
    expect(ut.løpere).toEqual([
      { id: 'a', navn: 'Kari Nordmann', startnr: '1', gafling: 'AC' },
      { id: 'b', navn: 'ola hansen', startnr: '2', gafling: 'BD' },
      { id: 'z', navn: 'Per Lie', startnr: '3' },
    ])
  })
})
