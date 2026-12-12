import { describe, expect, it } from 'vitest'
import {
  delKlasser,
  finnPlanavvik,
  klassenøkkel,
  klasserILøype,
  planavvikTekst,
  planMotLøypene,
} from './planavvik'
import type { Klasseplan } from './utkast'

const PLAN: Klasseplan = {
  courses: [
    { name: 'Løype 1', classes: ['H 21-', 'H 17-20'], level: 'A' },
    { name: 'Løype 2', classes: ['D 21-', 'H 50'], level: 'A' },
    { name: 'Løype 3', classes: ['N-åpen'], level: 'N' },
  ],
}

const løype = (name: string, klasser?: string[], undertittel?: string) => ({
  name,
  klasser,
  undertittel,
})

describe('klassenavnene', () => {
  it('sammenliknes uten mellomrom, punktum, store bokstaver og sluttstrek', () => {
    expect(['H 21-', 'h21', 'H21–', 'D 15–16', 'd15-16', 'H. 50'].map(klassenøkkel)).toEqual([
      'h21',
      'h21',
      'h21',
      'd15-16',
      'd15-16',
      'h50',
    ])
  })

  it('deles på komma, semikolon, skråstrek, «og» og &', () => {
    expect(delKlasser('H 21-, H 17-20; D21 / D20 og H50 & N-åpen')).toEqual([
      'H 21-',
      'H 17-20',
      'D21',
      'D20',
      'H50',
      'N-åpen',
    ])
    // «og» inne i et ord er ikke et skilletegn.
    expect(delKlasser('Mosjon lang')).toEqual(['Mosjon lang'])
  })

  it('leses fra klassefeltet, ellers fra undertittelen', () => {
    expect(klasserILøype(løype('1', ['H21'], 'D21'))).toEqual(['H21'])
    expect(klasserILøype(løype('1', [], 'H21, D21'))).toEqual(['H21', 'D21'])
    expect(klasserILøype(løype('H21, D21'))).toEqual([])
  })
})

describe('finnPlanavvik', () => {
  it('sier ingenting uten plan, eller med en plan uten løyper', () => {
    expect(finnPlanavvik(null, [løype('A', ['H21'])])).toBeNull()
    expect(finnPlanavvik({ courses: [] }, [løype('A', ['H21'])])).toBeNull()
  })

  it('godtar andre løypenavn og en annen skrivemåte på klassene', () => {
    expect(
      finnPlanavvik(PLAN, [
        løype('2', undefined, 'D21, H50'),
        løype('1', ['H21', 'h 17–20']),
        løype('Nybegynner', ['N-Åpen']),
      ]),
    ).toBeNull()
  })

  it('finner klasser som mangler i fila, og klasser som ikke står i planen', () => {
    const avvik = finnPlanavvik(PLAN, [
      løype('Løype 1', ['H 21-', 'H 17-20']),
      løype('Løype 2', ['D 21-', 'D 70']),
      løype('Løype 3', ['N-åpen']),
    ])
    expect(avvik).toEqual({
      manglerIFila: ['H 50'],
      ikkeIPlanen: ['D 70'],
      feilLøype: [],
      utenKlasser: [],
    })
  })

  it('peker ut klassen som er flyttet, ikke hele løypa den kom fra', () => {
    const avvik = finnPlanavvik(PLAN, [
      løype('A', ['H21']),
      løype('B', ['D21', 'H50', 'H17-20']),
      løype('N', ['N-åpen']),
    ])
    expect(avvik?.feilLøype).toEqual([
      {
        klasse: 'H 17-20',
        filløype: 'B',
        medIFila: ['D21', 'H50'],
        planløype: 'Løype 1',
        medIPlanen: ['H 21-'],
      },
    ])
    expect(avvik?.manglerIFila).toEqual([])
  })

  it('melder klasser som har fått egen løype i fila', () => {
    const avvik = finnPlanavvik(PLAN, [
      løype('1', ['H21']),
      løype('1b', ['H17-20']),
      løype('2', ['D21', 'H50']),
      løype('3', ['N-åpen']),
    ])
    expect(avvik?.feilLøype.map((f) => [f.klasse, f.filløype, f.medIFila])).toEqual([
      ['H 17-20', '1b', []],
    ])
  })

  it('gir bare den milde beskjeden når ingen løyper har klasser', () => {
    expect(finnPlanavvik(PLAN, [løype('Løype 1'), løype('Løype 2', [], '')])).toEqual({
      manglerIFila: [],
      ikkeIPlanen: [],
      feilLøype: [],
      utenKlasser: ['Løype 1', 'Løype 2'],
    })
  })

  it('tar med begge deler når bare noen løyper har klasser', () => {
    const avvik = finnPlanavvik(PLAN, [
      løype('Løype 1', ['H21', 'H17-20']),
      løype('Løype 2'),
      løype('Løype 3', ['N-åpen']),
    ])
    expect(avvik).toEqual({
      manglerIFila: ['D 21-', 'H 50'],
      ikkeIPlanen: [],
      feilLøype: [],
      utenKlasser: ['Løype 2'],
    })
  })
})

describe('planavvikTekst', () => {
  it('nevner klassene ved navn, og skiller avvik fra den milde merknaden', () => {
    const tekst = planavvikTekst({
      manglerIFila: ['H 50', 'D 70'],
      ikkeIPlanen: ['D 35'],
      feilLøype: [
        {
          klasse: 'H 17-20',
          filløype: 'B',
          medIFila: ['D21', 'H50'],
          planløype: 'Løype 1',
          medIPlanen: ['H 21-'],
        },
        { klasse: 'D 16', filløype: 'C', medIFila: [], planløype: 'Løype 4', medIPlanen: [] },
      ],
      utenKlasser: ['Løype 3'],
    })
    expect(tekst.avvik).toEqual([
      'H 50 og D 70 står i klasseplanen, men ikke i løypefila.',
      'D 35 står i løypefila, men ikke i klasseplanen.',
      'H 17-20 går «B» sammen med D21 og H50 i løypefila, men «Løype 1» sammen med H 21- i klasseplanen.',
      'D 16 går «C» alene i løypefila, men «Løype 4» alene i klasseplanen.',
    ])
    expect(tekst.merknader).toHaveLength(1)
    expect(tekst.merknader[0]).toContain('«Løype 3» har ingen klasser i løypefila.')
  })
})

describe('planMotLøypene', () => {
  it('kobler på navn, så på klasser, og finner det som mangler', () => {
    const o = planMotLøypene(PLAN, [
      løype('løype 1', undefined, 'H21, H17-20'),
      løype('Lang', undefined, 'D 21, H 50, D 50'),
      løype('Ekstra'),
    ])
    expect(o.rader.map((r) => [r.fil, r.status])).toEqual([
      [0, 'stemmer'],
      [1, 'ulik'],
      [null, 'mangler'],
    ])
    expect(o.utenforPlanen).toEqual([2])
    expect(o.ufordelte).toEqual(['N-åpen'])
  })

  it('bruker hver løype i fila bare én gang', () => {
    const o = planMotLøypene(PLAN, [løype('A', ['H 21-', 'D 21-'])])
    expect(o.rader.filter((r) => r.fil === 0)).toHaveLength(1)
  })
})
