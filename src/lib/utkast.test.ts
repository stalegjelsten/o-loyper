import { describe, expect, it } from 'vitest'
import { parsePpen } from './ppen'
import {
  byggUtkastPpen,
  byggUtkastCsv,
  byggUtkastTekst,
  lesPlan,
  UTKAST_KARTFIL,
  type Klasseplan,
} from './utkast'

const PLAN: Klasseplan = {
  courses: [
    { name: 'Løype 1', classes: ['H 21-', 'H 17-20', 'AL-åpen'], level: 'A' },
    { name: 'Løype 2', classes: ['D 21-'], level: 'A' },
    { name: 'N & C <kort>', classes: [], level: null },
  ],
}

describe('byggUtkastPpen', () => {
  it('gir en fil appen selv leser, med løypene i rekkefølge og klassene i undertittelen', () => {
    const ev = parsePpen(byggUtkastPpen('KM "mellom" & lang', PLAN))
    expect(ev.title).toBe('KM "mellom" & lang')
    expect(ev.mapScale).toBe(10000)
    expect(ev.mapFile).toBe(UTKAST_KARTFIL)
    expect(ev.controls).toEqual([])
    expect(ev.courses.map((c) => [c.id, c.name, c.undertittel, c.controlIds.length])).toEqual([
      ['1', 'Løype 1', 'H 21-, H 17-20, AL-åpen', 0],
      ['2', 'Løype 2', 'D 21-', 0],
      ['3', 'N & C <kort>', undefined, 0],
    ])
  })

  it('setter sprint opp i 1:4000 og sprintnormen', () => {
    const fil = byggUtkastPpen('Sprint', { ...PLAN, sprint: true })
    expect(parsePpen(fil).mapScale).toBe(4000)
    expect(fil).toContain('<standards map="Spr2019"')
    expect(fil).toContain('print-scale="4000"')
  })

  it('er den samme fila hver gang for samme plan', () => {
    expect(byggUtkastPpen('Løp', PLAN)).toBe(byggUtkastPpen('Løp', PLAN))
  })
})

describe('byggUtkastCsv', () => {
  it('har én linje per løype, med semikolon mellom kolonnene', () => {
    expect(byggUtkastCsv(PLAN).split('\r\n')).toEqual([
      'Løype;Nivå;Klasser',
      'Løype 1;A;H 21-, H 17-20, AL-åpen',
      'Løype 2;A;D 21-',
      'N & C <kort>;;',
      '',
    ])
  })

  it('setter anførselstegn rundt det som ellers ville delt kolonnen', () => {
    expect(byggUtkastCsv({ courses: [{ name: 'A; "lang"', classes: [] }] })).toContain('"A; ""lang""";;')
  })
})

describe('byggUtkastTekst', () => {
  it('er en liste til å lese: navnet, så hver løype med nivå og klassene under', () => {
    expect(byggUtkastTekst('KM mellom', PLAN).split('\r\n')).toEqual([
      'KM mellom',
      'Løyper og klasser fra klasseplanen i arrangørsystemet',
      '',
      'Løype 1 (A)',
      '  H 21-, H 17-20, AL-åpen',
      '',
      'Løype 2 (A)',
      '  D 21-',
      '',
      'N & C <kort>',
      '  Ingen klasser',
      '',
    ])
  })
})

describe('lesPlan', () => {
  it('rydder navn, og tar bort tomme løyper og duplikater', () => {
    expect(
      lesPlan({
        courses: [
          { name: ' Løype 1 ', classes: ['H21', ' H21 ', '', 'D21'], level: 'A' },
          { name: 'løype 1', classes: ['H20'] },
          { name: '  ', classes: ['H10'] },
        ],
        sprint: true,
        ukjent: 1,
      }),
    ).toEqual({ courses: [{ name: 'Løype 1', classes: ['H21', 'D21'], level: 'A' }], sprint: true })
  })

  it('bevarer deltakere per løype fra arrangørsystemet når det er satt', () => {
    expect(
      lesPlan({
        courses: [
          { name: 'Stafett H', classes: ['H 21'], level: 'A', deltakere: 24 },
          { name: 'Åpen', classes: ['N-åpen'], level: 'N', deltakere: 0 },
        ],
      }),
    ).toEqual({
      courses: [
        { name: 'Stafett H', classes: ['H 21'], level: 'A', deltakere: 24 },
        { name: 'Åpen', classes: ['N-åpen'], level: 'N' },
      ],
      sprint: false,
    })
  })

  it('avviser det som ikke er en plan', () => {
    for (const galt of [null, 'plan', {}, { courses: 'x' }, { courses: [{ name: 1, classes: [] }] }, { courses: [{ name: 'A' }] }, { courses: [{ name: 'A'.repeat(61), classes: [] }] }]) {
      expect(() => lesPlan(galt)).toThrow(/feil form/)
    }
  })
})
