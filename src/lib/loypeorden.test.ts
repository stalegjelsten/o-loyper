import { describe, expect, it } from 'vitest'
import { iLøypeorden, påLøypeorden } from './loypeorden'
import type { Course, EventData } from './types'

const løype = (id: string, name: string): Course => ({
  id,
  name,
  controlIds: ['c1'],
  lengthM: 1000,
})

const arrangement = (courses: Course[]): EventData => ({
  title: 'Sommercup',
  mapFile: 'vestheiene.ocd',
  mapScale: 10000,
  controls: [],
  courses,
})

describe('rekkefølgen på løypene', () => {
  it('sorterer på løypas id, ikke på klassenavnet', () => {
    // «H21» og «D15-16» er klassene som melder seg på. Sorterer man på dem,
    // står nedtrekket etter første bokstav i en klassekode — som ser
    // tilfeldig ut, fordi det er det.
    const ev = iLøypeorden(
      arrangement([løype('2', 'D15-16'), løype('1', 'H21')]),
    )
    expect(ev.courses.map((c) => c.name)).toEqual(['H21', 'D15-16'])
  })

  it('teller tallene som tall, så løype 10 kommer etter løype 9', () => {
    const ev = iLøypeorden(arrangement([løype('10', 'A'), løype('9', 'B')]))
    expect(ev.courses.map((c) => c.id)).toEqual(['9', '10'])
  })

  it('sorterer id-er som ikke er tall som ord', () => {
    const ev = iLøypeorden(
      arrangement([løype('Løype B', 'x'), løype('Løype A', 'y')]),
    )
    expect(ev.courses.map((c) => c.id)).toEqual(['Løype A', 'Løype B'])
  })

  it('lar et arrangement som alt står riktig være urørt', () => {
    // Identiteten på objektet er det React måler endringer med.
    const ev = arrangement([løype('1', 'H21'), løype('2', 'D21')])
    expect(iLøypeorden(ev)).toBe(ev)
  })

  it('lager et nytt arrangement framfor å stokke om på det gamle', () => {
    const ev = arrangement([løype('2', 'D21'), løype('1', 'H21')])
    const sortert = iLøypeorden(ev)
    expect(sortert).not.toBe(ev)
    expect(ev.courses.map((c) => c.id)).toEqual(['2', '1'])
    expect(sortert.courses.map((c) => c.id)).toEqual(['1', '2'])
  })

  it('lar plassen løypeleggeren har satt, gå foran id-en', () => {
    const ev = iLøypeorden(
      arrangement([
        { ...løype('1', 'a'), orden: 2 },
        { ...løype('2', 'b'), orden: 1 },
        løype('0', 'uten plass'),
      ]),
    )
    expect(ev.courses.map((c) => c.id)).toEqual(['2', '1', '0'])
  })

  it('kan brukes direkte som sammenlikning', () => {
    const løyper = [løype('3', 'c'), løype('1', 'a'), løype('2', 'b')]
    expect([...løyper].sort(påLøypeorden).map((c) => c.id)).toEqual(['1', '2', '3'])
  })
})
