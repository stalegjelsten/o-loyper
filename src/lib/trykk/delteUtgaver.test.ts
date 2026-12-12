import { describe, expect, it } from 'vitest'
import { ingenDelte, lesDelteUtgaver, sammeDelte } from './delteUtgaver'
import { delteUtgaver, medDelte, type Utskriftsutgaver } from './utgaver'

const valg = { løypeId: '1', målestokk: 7500, papir: 'a4-liggende' as const, lilla: 'under' as const }
const inn = { id: 'i1', navn: 'Tynne', lilla: 'under' as const, strek: 1.1, grupper: [] }
const LOKAL: Utskriftsutgaver = {
  utgaver: { '1': [{ id: 'ua', navn: 'Stor', valg }], '2': [] },
  innstillinger: [inn],
  aktiv: 'i1',
  trykk: { lilla: 'over', strek: null, grupper: [] },
}

describe('det som deles av utgavene', () => {
  it('er utgavene og innstillingene, uten trykket og valget på enheten', () => {
    expect(delteUtgaver(LOKAL)).toEqual({ utgaver: { '1': [{ id: 'ua', navn: 'Stor', valg }] }, innstillinger: [inn] })
    expect(delteUtgaver(undefined)).toEqual({ utgaver: {}, innstillinger: [] })
    expect(ingenDelte(delteUtgaver(undefined))).toBe(true)
    expect(ingenDelte(delteUtgaver(LOKAL))).toBe(false)
  })

  it('regner ingenting og tomt som likt, og ser bort fra rekkefølgen på feltene', () => {
    expect(sammeDelte(null, { utgaver: {}, innstillinger: [] })).toBe(true)
    expect(sammeDelte(null, delteUtgaver(LOKAL))).toBe(false)
    const snudd = { innstillinger: [{ grupper: [], strek: 1.1, lilla: 'under', navn: 'Tynne', id: 'i1' }], utgaver: { '1': [{ valg, navn: 'Stor', id: 'ua' }] } }
    expect(sammeDelte(delteUtgaver(LOKAL), snudd)).toBe(true)
  })

  it('tar inn lagets, beholder trykket, og slipper innstillinger som er slettet', () => {
    const nytt = medDelte(LOKAL, { utgaver: {}, innstillinger: [] })
    expect(nytt).toEqual({ utgaver: {}, innstillinger: [], trykk: LOKAL.trykk })
    expect(medDelte(LOKAL, delteUtgaver(LOKAL)).aktiv).toBe('i1')
    expect(medDelte(undefined, null)).toEqual({ utgaver: {}, innstillinger: [] })
  })
})

describe('lesDelteUtgaver', () => {
  it('leser det appen sender, og tar bort løyper uten utgaver', () => {
    expect(lesDelteUtgaver(null)).toBeNull()
    expect(lesDelteUtgaver({ utgaver: { '1': [{ id: 'ua', navn: 'Stor', valg }], '2': [] }, innstillinger: [inn] })).toEqual({
      utgaver: { '1': [{ id: 'ua', navn: 'Stor', valg }] },
      innstillinger: [inn],
    })
  })

  it('kaster på feil form', () => {
    expect(() => lesDelteUtgaver([])).toThrow()
    expect(() => lesDelteUtgaver({ utgaver: { '1': 'x' }, innstillinger: [] })).toThrow()
    expect(() => lesDelteUtgaver({ utgaver: { '1': [{ id: 'ua', navn: '', valg }] }, innstillinger: [] })).toThrow()
    expect(() => lesDelteUtgaver({ utgaver: { '1': [{ id: 'ua', navn: 'A', valg: { ...valg, papir: 'fil' } }] }, innstillinger: [] })).toThrow()
    expect(() => lesDelteUtgaver({ utgaver: {}, innstillinger: [{ ...inn, strek: 'tynn' }] })).toThrow()
  })
})
