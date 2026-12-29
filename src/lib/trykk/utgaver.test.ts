import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import {
  INGEN_UTGAVER,
  delNøkkel,
  fraProfiler,
  innstillingFor,
  medEndretUtgave,
  medNyInnstilling,
  medNyeUtgaver,
  medOppdatertInnstilling,
  medUtgavenøkler,
  paatrykkMed,
  sammeInnstilling,
  sammeTrykk,
  utenInnstilling,
  utenUtgave,
  utgaveFor,
  utgavenavn,
  utgavenøkkel,
} from './utgaver'
import type { Trykkvalg, Utskriftsvalg } from './utskriftsvalg'

const VALG: Utskriftsvalg = { løypeId: '1', målestokk: 10000, papir: 'a4-liggende', lilla: 'under' }
const TRYKK: Trykkvalg = { lilla: 'under', strek: null, grupper: [] }
const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

describe('utgavenøkler', () => {
  it('skiller løypas nøkkel fra utgavens id, også for varianter og deler', () => {
    expect(delNøkkel(utgavenøkkel('7@AB#1', 'uabc1'))).toEqual({ basis: '7@AB#1', utgave: 'uabc1' })
    expect(delNøkkel(utgavenøkkel('', 'uabc1'))).toEqual({ basis: '', utgave: 'uabc1' })
    expect(delNøkkel('7@AB#1')).toEqual({ basis: '7@AB#1', utgave: null })
    // En løype-id med tilde er ikke en utgave.
    expect(delNøkkel('a~b')).toEqual({ basis: 'a~b', utgave: null })
  })

  it('setter utgavene rett etter løypa de hører til', () => {
    const alle = medNyeUtgaver(INGEN_UTGAVER, 'Stor', [{ basis: '1', valg: VALG }], 'ux')
    expect(medUtgavenøkler(['', '1', '2'], alle)).toEqual(['', '1', '1~ux', '2'])
  })
})

describe('utgaver', () => {
  it('lager én utgave per løype med samme id, og et ledig navn i hver', () => {
    let alle = medNyeUtgaver(INGEN_UTGAVER, 'Stor', [{ basis: '1', valg: { ...VALG, felt: { bredde: 1, høyde: 1 } } }], 'ua')
    alle = medNyeUtgaver(alle, 'Stor', [{ basis: '1', valg: VALG }, { basis: '2', valg: { ...VALG, løypeId: '2' } }], 'ub')
    expect(alle.utgaver['1']!.map((u) => [u.id, u.navn])).toEqual([
      ['ua', 'Stor'],
      ['ub', 'Stor (2)'],
    ])
    expect(alle.utgaver['2']!.map((u) => u.navn)).toEqual(['Stor'])
    // Feltet på et felles ark lagres ikke med utgaven.
    expect(alle.utgaver['1']![0]!.valg.felt).toBeUndefined()
    expect(utgavenavn(alle)).toEqual(['Stor', 'Stor (2)'])
  })

  it('endrer og sletter bare utgaven nøkkelen gjelder', () => {
    let alle = medNyeUtgaver(INGEN_UTGAVER, 'A', [{ basis: '1', valg: VALG }, { basis: '2', valg: VALG }], 'ua')
    alle = medEndretUtgave(alle, '1~ua', { valg: { ...VALG, målestokk: 7500 }, innstilling: 'i1' })
    expect(utgaveFor(alle, '1~ua')!.valg.målestokk).toBe(7500)
    expect(utgaveFor(alle, '1~ua')!.innstilling).toBe('i1')
    expect(utgaveFor(alle, '2~ua')!.valg.målestokk).toBe(10000)
    alle = medEndretUtgave(alle, '1~ua', { innstilling: undefined })
    expect('innstilling' in utgaveFor(alle, '1~ua')!).toBe(false)
    expect(medEndretUtgave(alle, '3~ua', { navn: 'X' })).toBe(alle)
    alle = utenUtgave(alle, '1~ua')
    expect(Object.keys(alle.utgaver)).toEqual(['2'])
  })
})

describe('utskriftsinnstillinger', () => {
  it('regner trykk som like uansett rekkefølge og tomme felt', () => {
    expect(sammeTrykk({ ...TRYKK, grupper: ['a', 'b'] as never }, { ...TRYKK, grupper: ['b', 'a'] as never, perGruppe: {} })).toBe(true)
    expect(sammeTrykk(TRYKK, { ...TRYKK, strek: 1.1 })).toBe(false)
    expect(sammeTrykk(undefined, TRYKK)).toBe(false)
  })

  it('lagrer, oppdaterer og sletter — og slipper utgavene som brukte dem', () => {
    let alle = medNyInnstilling(INGEN_UTGAVER, 'Tynne', { ...TRYKK, strek: 1.1 }, { felles: { modus: 'kart' } })
    const id = alle.aktiv!
    expect(alle.innstillinger[0]).toMatchObject({ navn: 'Tynne', strek: 1.1 })
    expect(sammeInnstilling(alle.innstillinger[0]!, { ...TRYKK, strek: 1.1 }, { felles: { modus: 'kart' } })).toBe(true)
    expect(sammeInnstilling(alle.innstillinger[0]!, { ...TRYKK, strek: 1.1 }, { felles: { modus: 'forstørret' } })).toBe(false)
    // Uten et kjent påtrykk avgjør trykket alene.
    expect(sammeInnstilling(alle.innstillinger[0]!, { ...TRYKK, strek: 1.1 }, undefined)).toBe(true)

    alle = medOppdatertInnstilling(alle, id, { ...TRYKK, strek: 1 }, undefined)
    expect(alle.innstillinger[0]).toEqual({ id, navn: 'Tynne', lilla: 'under', strek: 1, grupper: [] })

    alle = medNyeUtgaver(alle, 'A', [{ basis: '1', valg: VALG }], 'ua')
    alle = medEndretUtgave(alle, '1~ua', { innstilling: id })
    expect(innstillingFor(alle, '1~ua')?.id).toBe(id)
    expect(innstillingFor(alle, '1')).toBeNull()
    alle = utenInnstilling(alle, id)
    expect(alle.innstillinger).toEqual([])
    expect(alle.aktiv).toBeUndefined()
    expect(innstillingFor(alle, '1~ua')).toBeNull()
    expect(utgaveFor(alle, '1~ua')).toBeTruthy()
  })

  it('legger påtrykket fra innstillingene over, og lar målestokkene stå', () => {
    const p = paatrykkMed(
      { ...PAATRYKK, utskriftsmålestokk: 7500, strekluft: 0.2, perLøype: { '1': { strekluft: 1 } } },
      { felles: { modus: 'forstørret' } },
    )
    expect(p).toEqual({ kartmålestokk: 10000, utskriftsmålestokk: 7500, modus: 'forstørret' })
    expect(paatrykkMed(PAATRYKK, undefined)).toBe(PAATRYKK)
  })
})

describe('fraProfiler', () => {
  const EVENT: EventData = {
    title: 'Løp',
    mapFile: 'kart.ocd',
    mapScale: 10000,
    controls: [],
    courses: [{ id: '1', name: 'A', controlIds: [], lengthM: 0 }],
  }
  const ref = (n: string) => ({ løypeId: n || null })
  const felles = { lilla: 'under' as const, grupper: [], samle: null }

  it('lar oppsettet i bruk bli det som står, og de andre bli utgaver med sine innstillinger', () => {
    const ut = fraProfiler(
      EVENT,
      {
        aktiv: 'pa',
        liste: [
          { ...felles, id: 'pa', navn: 'Vanlig', strek: null, løyper: { '1': { målestokk: 10000, papir: 'a4-liggende' } } },
          {
            ...felles,
            id: 'pb',
            navn: 'Tynn',
            strek: 1.1,
            løyper: { '1': { målestokk: 7500, papir: 'a4-stående', midt: { x: 3, y: 4 } }, '9': { målestokk: 5000, papir: 'a4-liggende' } },
          },
        ],
      },
      ['', '1'],
      ref,
      PAATRYKK,
    )
    expect(ut.aktiv).toBe('pa')
    expect(ut.trykk).toEqual({ lilla: 'under', strek: null, grupper: [] })
    expect(ut.innstillinger.map((i) => [i.id, i.navn, i.strek])).toEqual([
      ['pa', 'Vanlig', null],
      ['pb', 'Tynn', 1.1],
    ])
    // Løyper som ikke finnes lenger, og løyper oppsettet ikke hadde noe for, får ingen utgave.
    expect(Object.keys(ut.utgaver)).toEqual(['1'])
    expect(ut.utgaver['1']).toEqual([
      {
        id: 'upb',
        navn: 'Tynn',
        innstilling: 'pb',
        valg: { løypeId: '1', målestokk: 7500, papir: 'a4-stående', lilla: 'under', midt: { x: 3, y: 4 } },
      },
    ])
    expect(delNøkkel(utgavenøkkel('1', 'upb')).utgave).toBe('upb')
  })

  it('gjør alle om til utgaver når ingen var i bruk', () => {
    const ut = fraProfiler(
      EVENT,
      { liste: [{ ...felles, id: 'pa', navn: 'Vanlig', strek: null, løyper: { '1': { målestokk: 10000, papir: 'a4-liggende' } } }] },
      ['1'],
      ref,
      PAATRYKK,
    )
    expect(ut.aktiv).toBeUndefined()
    expect(ut.trykk).toBeUndefined()
    expect(ut.utgaver['1']!.map((u) => u.navn)).toEqual(['Vanlig'])
  })
})
