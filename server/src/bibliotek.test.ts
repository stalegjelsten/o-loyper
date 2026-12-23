import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { visesFra } from '../../src/lib/klokkelop.ts'
import { Klokkeløplager } from './klokkelop.ts'
import { Store } from './store.ts'

const DAG = 24 * 60 * 60 * 1000

describe('klokkeløp i treningsbiblioteket', () => {
  let mappe: string
  let store: Store
  beforeEach(() => {
    mappe = mkdtempSync(join(tmpdir(), 'bibliotek-'))
    store = new Store(mappe)
    store.opprettArrangement({ id: 'ev-1', shareCode: 'ABCD-EFGH', title: 'Trening', eventDate: '2026-07-29' })
  })
  afterEach(() => {
    store.close()
    rmSync(mappe, { recursive: true, force: true })
  })

  it('utløper ikke så lenge det ligger der, og kartet vises fra det ble lagt ut', () => {
    let nå = 1_000_000
    const lager = new Klokkeløplager(store.db, { nå: () => nå })
    const løp = lager.opprett(
      'ev-1',
      {
        tittel: 'Kurvetrening',
        radius: 20,
        dager: 1,
        løyper: [{ id: 'A', navn: 'A', lengde: 2000, poster: [['S1', 59.9, 10.7, 's'], ['F1', 59.9, 10.7, 'm']] }],
        hjelp: true,
        visningFra: null,
        opplasting: 'klubb',
        offentlig: true,
      },
      () => false,
    )
    nå += 2 * DAG
    expect(lager.åpentMedKode(løp.kode)).toBeNull()

    const lagt = lager.settBibliotek('ev-1', løp.id, { beskrivelse: 'Fra klubbhuset' })
    expect(lagt?.bibliotek).toEqual({ beskrivelse: 'Fra klubbhuset', lagtUt: nå, til: null })
    expect(lagt?.offentlig).toBe(false)
    expect(lagt && visesFra(lagt)).toBe(nå)
    nå += 300 * DAG
    expect(lager.åpentMedKode(løp.kode)?.id).toBe(løp.id)
    expect(lager.bibliotek().map((l) => l.id)).toEqual([løp.id])

    // Et annet arrangement kan ikke legge det ut.
    expect(lager.settBibliotek('ev-2', løp.id, { beskrivelse: '' })).toBeNull()

    lager.settBibliotek('ev-1', løp.id, null)
    expect(lager.åpentMedKode(løp.kode)).toBeNull()
    expect(lager.bibliotek()).toEqual([])
  })

  it('stenger og forsvinner fra lista etter sluttdatoen', () => {
    let nå = 1_000_000
    const lager = new Klokkeløplager(store.db, { nå: () => nå })
    const løp = lager.opprett(
      'ev-1',
      {
        tittel: 'Kurvetrening',
        radius: 20,
        dager: 1,
        løyper: [{ id: 'A', navn: 'A', lengde: 2000, poster: [['S1', 59.9, 10.7, 's'], ['F1', 59.9, 10.7, 'm']] }],
        hjelp: true,
        visningFra: null,
        opplasting: 'klubb',
        offentlig: true,
      },
      () => false,
    )
    lager.settBibliotek('ev-1', løp.id, { beskrivelse: '', til: nå + 10 * DAG })
    // En ny beskrivelse uten `til` lar sluttdatoen stå.
    expect(lager.settBibliotek('ev-1', løp.id, { beskrivelse: 'Ny' })?.bibliotek?.til).toBe(nå + 10 * DAG)
    nå += 5 * DAG
    expect(lager.åpentMedKode(løp.kode)?.id).toBe(løp.id)
    expect(lager.bibliotek()).toHaveLength(1)
    nå += 6 * DAG
    expect(lager.åpentMedKode(løp.kode)).toBeNull()
    expect(lager.bibliotek()).toEqual([])
    // Uten sluttdato er den der igjen.
    lager.settBibliotek('ev-1', løp.id, { beskrivelse: 'Ny', til: null })
    expect(lager.bibliotek()).toHaveLength(1)
  })
})
