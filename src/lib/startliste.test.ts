import { describe, expect, it } from 'vitest'
import {
  dagerEtter,
  erSeriekort,
  samleSerier,
  grupperStartliste,
  silStartliste,
  slagFor,
  type Startoppføring,
  tellSlag,
} from './startliste'

const løp = (title: string, eventDate: string, slag: Startoppføring['slag'] = 'løp', updatedAt?: string) => ({
  title,
  eventDate,
  slag,
  updatedAt,
})

describe('slagFor', () => {
  it('kjenner kart, treninger og løp', () => {
    expect(slagFor({ kartprosjekt: true })).toBe('kart')
    expect(slagFor({ steg: ['planlagt', 'utsatt', 'innhentet'] })).toBe('trening')
    // De faste trinnene er med uansett.
    expect(slagFor({ steg: ['innhentet'] })).toBe('trening')
    expect(slagFor({})).toBe('løp')
    expect(slagFor({ steg: ['planlagt', 'utsatt', 'kontrollert', 'innhentet'] })).toBe('løp')
  })
})

describe('silStartliste', () => {
  const liste = [
    løp('Sommercup 4', '2027-06-15'),
    løp('Tirsdagstrening', '2027-06-16', 'trening'),
    løp('Kolsås', '', 'kart'),
    løp('Café-løpet', '2025-04-01'),
  ]

  it('siler på slaget', () => {
    expect(silStartliste(liste, 'trening', '').map((e) => e.title)).toEqual(['Tirsdagstrening'])
    expect(silStartliste(liste, 'alle', '')).toHaveLength(4)
  })

  it('søker på hvert ord i navnet og datoen, uten å bry seg om store bokstaver og aksenter', () => {
    expect(silStartliste(liste, 'alle', 'cup 2027').map((e) => e.title)).toEqual(['Sommercup 4'])
    expect(silStartliste(liste, 'alle', 'CAFE').map((e) => e.title)).toEqual(['Café-løpet'])
    expect(silStartliste(liste, 'alle', 'kolsas')).toEqual([])
    expect(silStartliste(liste, 'løp', 'kolsås')).toEqual([])
  })

  it('teller slagene', () => {
    expect(tellSlag(liste)).toEqual({ løp: 2, trening: 1, kart: 1 })
  })
})

describe('grupperStartliste', () => {
  it('deler i denne uka, kommende, tidligere per år og kart', () => {
    const g = grupperStartliste(
      [
        løp('Om en måned', '2027-01-20'),
        løp('Uten dato', ''),
        løp('I dag', '2026-12-20'),
        løp('Om seks dager', '2026-12-26'),
        løp('Om sju dager', '2026-12-27'),
        løp('I går', '2026-12-19'),
        løp('I fjor', '2025-05-01'),
        løp('Gammelt kart', '', 'kart', '2026-01-01'),
        løp('Nytt kart', '', 'kart', '2026-11-01'),
      ],
      '2026-12-20',
    )
    expect(g.uka.map((e) => e.title)).toEqual(['I dag', 'Om seks dager'])
    expect(g.kommende.map((e) => e.title)).toEqual(['Om sju dager', 'Om en måned', 'Uten dato'])
    expect(g.tidligere).toEqual([
      { år: '2026', liste: [expect.objectContaining({ title: 'I går' })] },
      { år: '2025', liste: [expect.objectContaining({ title: 'I fjor' })] },
    ])
    expect(g.kart.map((e) => e.title)).toEqual(['Nytt kart', 'Gammelt kart'])
  })

  it('regner uka over månedsskiftet', () => {
    expect(dagerEtter('2026-12-28', 6)).toBe('2027-01-03')
  })
})

describe('samleSerier', () => {
  const iDag = '2026-12-20'
  const m = (title: string, eventDate: string, serie?: string, slag: Startoppføring['slag'] = 'trening') => ({
    title,
    eventDate,
    slag,
    ...(serie ? { serie } : {}),
  })

  it('samler to eller flere i samme serie, med datoen til det neste', () => {
    const ut = samleSerier(
      [
        m('Tirsdag 3', '2027-01-05', 'Tirsdagstreninger'),
        m('Sommercup', '2027-06-01', undefined, 'løp'),
        m('Tirsdag 1', '2026-12-08', 'tirsdagstreninger '),
        m('Tirsdag 2', '2026-12-22', 'Tirsdagstreninger'),
        m('Alene', '2027-02-01', 'KM-helga', 'løp'),
      ],
      iDag,
    )
    expect(ut.map((e) => e.title)).toEqual(['Tirsdagstreninger', 'Sommercup', 'Alene'])
    const serie = ut[0]
    if (!erSeriekort(serie)) throw new Error('ikke en serie')
    expect(serie.medlemmer.map((e) => e.title)).toEqual(['Tirsdag 1', 'Tirsdag 2', 'Tirsdag 3'])
    expect(serie.eventDate).toBe('2026-12-22')
    expect(serie.slag).toBe('trening')
    expect([serie.fra, serie.til]).toEqual(['2026-12-08', '2027-01-05'])
    expect(erSeriekort(ut[2])).toBe(false)
  })

  it('setter en serie som er over, på det siste, og en med et løp i som løp', () => {
    const [serie] = samleSerier(
      [m('Dag 1', '2025-05-10', 'KM', 'løp'), m('Dag 2', '2025-05-11', 'KM', 'trening')],
      iDag,
    )
    expect(serie.eventDate).toBe('2025-05-11')
    expect(serie.slag).toBe('løp')
  })
})
