import { describe, expect, it } from 'vitest'
import {
  START_VISNING,
  erFiltrert,
  gruppert,
  søkefunksjon,
  sortert,
  taggoversikt,
  treff,
  utenFiltre,
  type Oversiktsvisning,
} from './oversiktsvisning'
import type { OversiktRad } from './postoversikt'
import { STATE_LABEL } from './status'

function rad(kode: string, over: Partial<OversiktRad> = {}): OversiktRad {
  const state = over.state ?? 'planlagt'
  return {
    controlId: `c${kode}`,
    kind: 'normal',
    kode,
    løyper: ['A'],
    beskrivelse: '',
    state,
    statusTekst: STATE_LABEL[state],
    enheter: 1,
    stativ: false,
    tagger: [],
    gjøremål: [],
    glemteSjekkpunkter: false,
    ansvar: [],
    mine: [],
    sammePerson: [],
    åpne: 0,
    notat: [],
    duplikat: false,
    ...over,
  }
}

const HAKE = { by: 'Kari N.', at: '2026-08-22T10:00:00.000Z' }
const koder = (rader: OversiktRad[]) => rader.map((r) => r.kode)
const vis = (over: Partial<Oversiktsvisning>): Oversiktsvisning => ({ ...START_VISNING, ...over })
const søk = (rader: OversiktRad[], tekst: string) => koder(rader.filter(søkefunksjon(tekst) ?? (() => true)))

describe('søket', () => {
  const rader = ['31', '32', '38', '45', '131', 'S1'].map((k) => rad(k))

  it('leser en liste med koder og intervaller', () => {
    // Slik postene står i en melding: «du tar 31–38 og 45».
    expect(søk(rader, '31-38, 45')).toEqual(['31', '32', '38', '45'])
    expect(søk(rader, '31 – 32')).toEqual(['31', '32'])
    expect(søk(rader, '45 s1')).toEqual(['45', 'S1'])
  })

  it('treffer kodene som begynner slik mens man skriver', () => {
    expect(søk(rader, '3')).toEqual(['31', '32', '38'])
    expect(søk(rader, '31-')).toEqual(['31'])
  })

  it('leter etter ord i hele raden, og alle må finnes', () => {
    const r = [
      rad('31', { beskrivelse: 'Stein, nordsida', tagger: ['Må bygges'] }),
      rad('32', { beskrivelse: 'Stein', notat: ['Husk stige'] }),
    ]
    expect(søk(r, 'stein')).toEqual(['31', '32'])
    expect(søk(r, 'STEIN bygges')).toEqual(['31'])
    expect(søk(r, 'stige')).toEqual(['32'])
  })
})

describe('filtrene', () => {
  const rader = [
    rad('31', { løyper: ['A', 'B'], tagger: ['Trenger bukk'], gjøremål: [{ navn: 'Trenger bukk' }] }),
    rad('32', { løyper: ['B'], state: 'utsatt', tagger: ['Trenger bukk'], gjøremål: [{ navn: 'Trenger bukk', ordnet: HAKE }] }),
    rad('33', { løyper: [] }),
  ]

  it('lar postene ingen løype bruker, stå utenfor', () => {
    expect(koder(treff(rader, START_VISNING))).toEqual(['31', '32'])
    expect(koder(treff(rader, vis({ bruk: 'ubrukt' })))).toEqual(['33'])
    expect(koder(treff(rader, vis({ bruk: 'alle' })))).toEqual(['31', '32', '33'])
  })

  it('viser alle postene når arrangementet ikke har løyper', () => {
    expect(koder(treff([rad('31', { løyper: [] })], START_VISNING))).toEqual(['31'])
  })

  it('snevrer inn sammen', () => {
    expect(koder(treff(rader, vis({ løype: 'B', status: ['planlagt', 'problem'] })))).toEqual(['31'])
    expect(koder(treff(rader, vis({ tagg: 'trenger bukk', merknad: 'ordnes' })))).toEqual(['31'])
  })

  it('kan regnes uten ett av dem, til tallene på valgene', () => {
    expect(koder(treff(rader, vis({ løype: 'B', status: ['planlagt'] }), 'status'))).toEqual(['31', '32'])
  })

  it('nullstilles uten at grupperingen forsvinner', () => {
    const v = vis({ søk: '31', grupper: 'løype' })
    expect(erFiltrert(v)).toBe(true)
    expect(erFiltrert(utenFiltre(v))).toBe(false)
    expect(utenFiltre(v).grupper).toBe('løype')
  })
})

describe('rekkefølgen og gruppene', () => {
  const rader = [
    rad('31', { state: 'utsatt', løyper: ['A', 'B'], når: '2026-08-22T10:00:00.000Z', neste: { trinn: 'kontrollert', navn: 'Jens' } }),
    rad('32', { state: 'problem', løyper: ['B'], tagger: ['Meldepost'] }),
    rad('33', { løyper: [], når: '2026-08-22T11:00:00.000Z', neste: { trinn: 'utsatt' } }),
  ]

  it('setter problem først og urørte poster sist', () => {
    expect(koder(sortert(rader, { sorter: 'status', synkende: false }))).toEqual(['32', '33', '31'])
    expect(koder(sortert(rader, { sorter: 'endret', synkende: true }))).toEqual(['33', '31', '32'])
    expect(koder(sortert(rader, { sorter: 'endret', synkende: false }))).toEqual(['31', '33', '32'])
  })

  it('viser posten i hver av løypene den er med i', () => {
    const g = gruppert(rader, 'løype', ['A', 'B'])
    expect(g.map((x) => [x.navn, koder(x.rader), x.utsatt])).toEqual([
      ['A', ['31'], 1],
      ['B', ['31', '32'], 1],
      ['Ikke i noen løype', ['33'], 0],
    ])
  })

  it('grupperer på den som har det neste trinnet', () => {
    expect(gruppert(rader, 'ansvar').map((g) => g.navn)).toEqual([
      'Jens',
      'Ingen har fått den',
      'Problem eller ferdig',
    ])
  })

  it('teller gjøremålene med hvor mange som er ordnet, og setter dem først', () => {
    const r = [
      rad('31', { tagger: ['Meldepost', 'Må bygges'], gjøremål: [{ navn: 'Må bygges', ordnet: HAKE }] }),
      rad('32', { tagger: ['Må bygges', 'Hardt underlag'], gjøremål: [{ navn: 'Må bygges' }] }),
    ]
    expect(taggoversikt(r)).toEqual([
      { navn: 'Må bygges', antall: 2, ordnet: 1 },
      { navn: 'Meldepost', antall: 1 },
      { navn: 'Hardt underlag', antall: 1 },
    ])
  })
})
