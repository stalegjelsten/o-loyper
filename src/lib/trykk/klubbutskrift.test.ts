import { describe, expect, it } from 'vitest'
import type { Klubbutskrift } from '../klubbprofilformat'
import { foreslåttKlubbutskrift, gruppestrek, klubbinnstillingId, klubbutskriftDetaljer, klubbpaatrykk, medGruppestrek, medKlubbutskrift, medNormen, valgtUtskrift } from './klubbutskrift'
import type { Kartsymbol } from './symboljustering'
import { INGEN_UTGAVER } from './utgaver'

const KLUBB: Klubbutskrift = {
  navn: 'Klubbstandard',
  beskrivelse: null,
  standard: true,
  modus: 'utskrift',
  strek: 1.25,
  grupper: ['terreng', 'stein'],
  isom2030Norge: true,
}

const SYMBOLER: Kartsymbol[] = [
  { nummer: '101.0', navn: 'Høydekurve', type: 2, strek: 0.14 },
  { nummer: '202.0', navn: 'Skrent', type: 2, strek: 0.25, tagg: 0.5 },
] as Kartsymbol[]

describe('klubbens utskriftsinnstillinger', () => {
  it('blir innstillinger på arrangementet, tatt i bruk for alle løypene', () => {
    const u = medKlubbutskrift(INGEN_UTGAVER, KLUBB, SYMBOLER, 'under')
    expect(u.aktiv).toBe(klubbinnstillingId('Klubbstandard'))
    expect(u.innstillinger).toHaveLength(1)
    expect(u.innstillinger[0]).toMatchObject({ navn: 'Klubbstandard', strek: 1.25, paatrykk: { felles: { modus: 'utskrift' } } })
    expect(u.trykk).toMatchObject({ lilla: 'under', strek: 1.25, grupper: ['terreng', 'stein'] })
    // Norges forslag regnet av symbolene i kartet.
    expect(u.trykk?.symboler?.['101.0']).toEqual({ overtrykk: true })
    expect(u.trykk?.symboler?.['202.0']).toEqual({ tagg: 0.33, strek: 0.18 })
    expect(valgtUtskrift(u, [KLUBB])).toBe('Klubbstandard')

    // Valgt igjen: de samme innstillingene oppdateres, ingen nye.
    const igjen = medKlubbutskrift(u, KLUBB, [], 'under')
    expect(igjen.innstillinger).toHaveLength(1)
    expect(igjen.trykk?.symboler).toBeUndefined()
  })

  it('går tilbake til normen uten å ta bort det som er lagret', () => {
    const u = medNormen(medKlubbutskrift(INGEN_UTGAVER, KLUBB, SYMBOLER, 'over'), 'under')
    expect(u.aktiv).toBeUndefined()
    expect(u.innstillinger).toHaveLength(1)
    expect(u.trykk).toEqual({ lilla: 'over', strek: null, grupper: ['terreng', 'vegetasjon', 'vann'] })
    expect(valgtUtskrift(u, [KLUBB])).toBe('norm')
    expect(valgtUtskrift(undefined, [KLUBB])).toBe('norm')
    expect(valgtUtskrift({ ...u, trykk: { ...u.trykk!, strek: 1.5 } }, [KLUBB])).toBeNull()
  })

  it('gir kartpåtrykket profilen sier', () => {
    expect(klubbpaatrykk({ ...KLUBB, størrelser: { ring: 0.9, strek: 1, nummer: 1 }, nummeromriss: 0.25 })).toEqual({
      felles: { modus: 'utskrift', størrelser: { ring: 0.9, strek: 1, nummer: 1 }, nummeromriss: 0.25 },
    })
  })

  it('sier hva innstillingene gjør, regnet av dem selv', () => {
    const d = klubbutskriftDetaljer({ ...KLUBB, lilla: 'blandet' }, 15000)
    expect(d[0]).toMatch(/^Løypetrykket forstørres ikke: postringen er 5,35 mm, strekene 0,35 mm og postnumrene 4 mm/)
    expect(d[0]).toMatch(/8,02 mm i 1:10.000/)
    expect(d.find((l) => l.startsWith('Høydekurver'))).toMatch(/høyst 1,25 ganger .* \(1,25 i stedet for 1,5 i 1:10.000, 1,25 i stedet for 2 i 1:7.500\)/)
    expect(d.find((l) => l.startsWith('Stup'))).toBeDefined()
    expect(d.some((l) => /multiply/.test(l))).toBe(true)
    expect(d.at(-1)).toMatch(/Kartfila endres ikke/)
  })

  it('viser riktig målestokk i eksempelet når bare 1:7 500 overstiger grensen, og bevarer å i id-en', () => {
    expect(klubbinnstillingId('Ås')).toBe('klubb-ås')
    const d = klubbutskriftDetaljer({ ...KLUBB, strek: 1.6 }, 15000)
    const linje = d.find((l) => l.startsWith('Høydekurver'))
    expect(linje).toMatch(/1,6 i stedet for 2 i 1:7.500/)
    expect(linje).not.toMatch(/1:10.000/)
  })

  it('tar med fargen på løypetrykket', () => {
    const u = medKlubbutskrift(INGEN_UTGAVER, { ...KLUBB, lilla: 'blandet', løypefarge: '0.5,1,0,0' }, SYMBOLER, 'under')
    expect(u.trykk).toMatchObject({ lilla: 'blandet', løypefarge: '0.5,1,0,0' })
    expect(medNormen(u, 'under').trykk).not.toHaveProperty('løypefarge')
  })

  it('setter strektykkelsen gruppe for gruppe, med den minste som felles', () => {
    const k = medGruppestrek(KLUBB, 'terreng', 0.9)
    expect(k).toMatchObject({ strek: 0.9, grupper: ['terreng', 'stein'], perGruppe: { stein: 1.25 } })
    expect([gruppestrek(k, 'terreng'), gruppestrek(k, 'stein'), gruppestrek(k, 'vann')]).toEqual([0.9, 1.25, null])
    const uten = medGruppestrek(medGruppestrek(k, 'terreng', null), 'stein', null)
    expect(uten.strek).toBeNull()
    expect(uten).not.toHaveProperty('perGruppe')
  })

  it('foreslår blandet løypetrykk, forstørrede ringer og høydekurver på høyst 125 %', () => {
    const k = foreslåttKlubbutskrift('Trening', true)
    expect(k).toMatchObject({ lilla: 'blandet', modus: 'forstørret', standard: true })
    expect(gruppestrek(k, 'terreng')).toBe(1.25)
  })
})
