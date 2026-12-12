import { describe, expect, it } from 'vitest'
import {
  delelenke,
  erGyldigNøkkel,
  lagDelingsnøkkel,
  normaliserNøkkel,
  nøkkelFraInnliming,
  nøkkelFraLenke,
} from './deling'

describe('delingsnøkkel', () => {
  it('lager tjue tegn i fire grupper', () => {
    const nøkkel = lagDelingsnøkkel()
    expect(nøkkel).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/)
  })

  it('bruker bare tegn som ikke forveksles', () => {
    // I, L, O, 0 og 1 skal ikke forekomme: de likner hverandre når nøkkelen
    // leses opp eller skrives av.
    for (let i = 0; i < 200; i++) {
      expect(lagDelingsnøkkel()).not.toMatch(/[ILO01]/)
    }
  })

  it('gir en ny nøkkel hver gang', () => {
    const sett = new Set(Array.from({ length: 500 }, lagDelingsnøkkel))
    expect(sett.size).toBe(500)
  })

  it('fordeler tegnene jevnt over alfabetet', () => {
    // Trekkes tegnene med rest framfor med avvisning, får de første tegnene i
    // alfabetet rundt en tredjedel høyere sjanse enn de siste. Med så mange
    // trekk ville skjevheten vært godt synlig her.
    const teller = new Map<string, number>()
    const trekk = 20 * 2000
    for (let i = 0; i < 2000; i++) {
      for (const tegn of lagDelingsnøkkel().replace(/-/g, '')) {
        teller.set(tegn, (teller.get(tegn) ?? 0) + 1)
      }
    }

    const forventet = trekk / 31
    for (const antall of teller.values()) {
      expect(antall).toBeGreaterThan(forventet * 0.8)
      expect(antall).toBeLessThan(forventet * 1.2)
    }
  })
})

describe('normalisering', () => {
  it('setter inn bindestreker i en nøkkel som er tastet uten', () => {
    expect(normaliserNøkkel('K7QM2ZBXR9TFNP3AWC4D')).toBe(
      'K7QM2-ZBXR9-TFNP3-AWC4D',
    )
  })

  it('tåler små bokstaver, mellomrom og linjeskift', () => {
    expect(normaliserNøkkel(' k7qm2-zbxr9\ntfnp3 awc4d ')).toBe(
      'K7QM2-ZBXR9-TFNP3-AWC4D',
    )
  })

  it('beholder den gamle åttetegnsformen', () => {
    expect(normaliserNøkkel('abcdefgh')).toBe('ABCD-EFGH')
  })
})

describe('gyldighet', () => {
  it('godtar en ny nøkkel', () => {
    expect(erGyldigNøkkel(lagDelingsnøkkel())).toBe(true)
  })

  it('godtar den gamle koden, så delinger som er i gang ikke ryker', () => {
    expect(erGyldigNøkkel('ABCD-EFGH')).toBe(true)
  })

  it('avviser tegn som ikke er i alfabetet', () => {
    expect(erGyldigNøkkel('ABCD-EFGI')).toBe(false)
    expect(erGyldigNøkkel('K7QM2-ZBXR9-TFNP3-AWC40')).toBe(false)
  })

  it('avviser en nøkkel med feil lengde', () => {
    expect(erGyldigNøkkel('K7QM2-ZBXR9-TFNP3')).toBe(false)
    expect(erGyldigNøkkel('')).toBe(false)
  })
})

describe('delelenke', () => {
  const nøkkel = 'K7QM2-ZBXR9-TFNP3-AWC4D'

  it('legger nøkkelen i fragmentet, ikke i stien', () => {
    // Fragmentet sendes aldri til noen tjener. Ligger nøkkelen i stien, havner
    // den i tilgangsloggen til hver mellomtjener lenka passerer.
    const lenke = delelenke(nøkkel, 'https://xn--lypelegging-54a.example.no')
    expect(lenke).toBe(
      `https://xn--lypelegging-54a.example.no/#/del/${nøkkel}`,
    )
  })

  it('tåler at adressen har skråstrek på slutten', () => {
    expect(delelenke(nøkkel, 'https://example.no/')).toBe(
      `https://example.no/#/del/${nøkkel}`,
    )
  })

  it('leser nøkkelen tilbake ut av lenka', () => {
    expect(nøkkelFraLenke(delelenke(nøkkel, 'https://example.no'))).toBe(nøkkel)
  })

  it('leser nøkkelen ut av bare fragmentet, som location.hash gir det', () => {
    expect(nøkkelFraLenke(`#/del/${nøkkel}`)).toBe(nøkkel)
  })

  it('gir null for en adresse uten delingsfragment', () => {
    expect(nøkkelFraLenke('https://example.no/')).toBeNull()
    expect(nøkkelFraLenke('#/noeannet')).toBeNull()
  })

  it('gir null for en lenke som er kuttet midt i en prosentkoding', () => {
    // `decodeURIComponent` kaster på dette, og lenka leses i det appen åpnes.
    expect(nøkkelFraLenke('#/del/%')).toBeNull()
    expect(nøkkelFraInnliming('https://x.no/#/del/100%')).toBeNull()
  })

  it('gir null når fragmentet har en nøkkel som ikke er gyldig', () => {
    expect(nøkkelFraLenke('#/del/ABC')).toBeNull()
  })
})

describe('innliming', () => {
  const nøkkel = 'K7QM2-ZBXR9-TFNP3-AWC4D'

  it('tar imot en hel lenke', () => {
    expect(nøkkelFraInnliming(` https://example.no/#/del/${nøkkel} `)).toBe(
      nøkkel,
    )
  })

  it('tar imot nøkkelen alene', () => {
    expect(nøkkelFraInnliming('k7qm2zbxr9tfnp3awc4d')).toBe(nøkkel)
  })

  it('gir null for noe som ikke er en nøkkel', () => {
    expect(nøkkelFraInnliming('hei på deg')).toBeNull()
  })
})
