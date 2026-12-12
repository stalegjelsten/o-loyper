import { describe, expect, it } from 'vitest'
import {
  filtrerteLedige,
  førsteLedige,
  harRegistervalg,
  kodeområder,
  lesPostregister,
  medStandardfilter,
  merkeFor,
  normalKode,
  registerValg,
  sjekkMotRegister,
  type Postregister,
} from './postregister'

const register: Postregister = {
  system: 'emitag',
  units: [
    { code: '31' },
    { code: '32', avvik: 'Sprukket display' },
    { code: '33', opptatt: 'i bruk samme dag: Nattcup' },
    { code: '34' },
    { code: '35' },
    { code: '100' },
  ],
}

describe('lesPostregister', () => {
  it('rydder kodene og slår sammen dobbeltføringer', () => {
    expect(
      lesPostregister({
        system: 'ekt',
        units: [
          { code: '031', avvik: '  Bytt batteri ' },
          { code: '31' },
          { code: ' ' },
          { code: '32a', opptatt: '' },
        ],
      }),
    ).toEqual({
      system: 'ekt',
      units: [
        { code: '31', avvik: 'Bytt batteri', opptatt: null },
        { code: '32A', avvik: null, opptatt: null },
      ],
    })
  })

  it('avviser et ukjent system og feil form', () => {
    expect(() => lesPostregister({ system: 'sportident', units: [] })).toThrow()
    expect(() => lesPostregister({ system: 'emitag' })).toThrow()
    expect(() => lesPostregister({ system: 'emitag', units: [{ code: 31 }] })).toThrow()
    expect(() => lesPostregister(null)).toThrow()
  })
})

describe('sjekkMotRegister', () => {
  it('skiller avvik, ukjente og opptatte koder, og foreslår de ledige', () => {
    const sjekk = sjekkMotRegister(register, ['031', '32', '33', '150', undefined, '150'])
    expect(sjekk.avvik).toEqual([{ kode: '32', tekst: 'Sprukket display' }])
    expect(sjekk.ukjente).toEqual(['150'])
    expect(sjekk.opptatte).toEqual([{ kode: '33', tekst: 'i bruk samme dag: Nattcup' }])
    // 31 er i bruk i løypa, 32 har avvik og 33 er opptatt.
    expect(sjekk.ledige).toEqual(['34', '35', '100'])
  })

  it('merker hver kode til raden i oversikten', () => {
    const sjekk = sjekkMotRegister(register, ['31', '32', '33', '150'])
    expect(['31', '032', '33', '150', undefined].map((k) => merkeFor(sjekk, k))).toEqual([
      undefined,
      'avvik',
      'opptatt',
      'ukjent',
      undefined,
    ])
  })
})

describe('kodene', () => {
  it('sammenliknes uten ledende nuller og med store bokstaver', () => {
    expect([normalKode('031'), normalKode(' 31a '), normalKode(''), normalKode(null)]).toEqual([
      '31',
      '31A',
      null,
      null,
    ])
  })

  it('slås sammen til områder', () => {
    expect(kodeområder(['31', '32', '33', '45', '50', '51', 'A1'])).toBe('31–33, 45, 50–51, A1')
  })

  it('gir den laveste ledige tallkoden', () => {
    expect(førsteLedige(register)).toBe(31)
    expect(førsteLedige({ system: 'emitag', units: [{ code: '31', avvik: 'x' }] })).toBeNull()
  })
})

describe('pakker og posttyper i postregisteret', () => {
  const medPakker = lesPostregister({
    system: 'ekt',
    pakker: [
      { id: 'rot', navn: 'Postutstyr' },
      { id: 'k1', navn: 'Kasse 1', sti: 'Postutstyr / Kasse 1' },
      { id: 'k2', navn: 'Kasse 2', sti: 'Postutstyr / Kasse 2' },
    ],
    units: [
      { code: '31', pakker: ['k1', 'rot'], typer: ['Hengende emit'], satAv: true },
      { code: '32', pakker: ['k1', 'rot'], typer: ['Hengende emit'], antall: 2 },
      { code: '41', pakker: ['k2', 'rot'], typer: ['Postenhet på bukk'] },
      { code: '42', pakker: ['k2', 'rot'], typer: ['Postenhet på bukk'], avvik: 'Defekt' },
    ],
  })

  it('bevarer pakker, typer, antall og satAv ved parsing', () => {
    expect(harRegistervalg(medPakker)).toBe(true)
    expect(harRegistervalg(register)).toBe(false)
    expect(registerValg(medPakker)).toEqual({
      pakker: [
        { id: 'rot', navn: 'Postutstyr' },
        { id: 'k1', navn: 'Kasse 1', sti: 'Postutstyr / Kasse 1' },
        { id: 'k2', navn: 'Kasse 2', sti: 'Postutstyr / Kasse 2' },
      ],
      typer: ['Hengende emit', 'Postenhet på bukk'],
      harSatAv: true,
    })
  })

  it('filtrerer ledige koder på pakke, type og satAv', () => {
    expect(filtrerteLedige(medPakker, [], { pakkeId: 'k1' })).toEqual(['31', '32'])
    expect(filtrerteLedige(medPakker, ['31'], { pakkeId: 'k1' })).toEqual(['32'])
    expect(filtrerteLedige(medPakker, [], { pakkeId: 'k2' })).toEqual(['41'])
    expect(filtrerteLedige(medPakker, [], { type: 'Postenhet på bukk' })).toEqual(['41'])
    expect(filtrerteLedige(medPakker, [], { bareSatAv: true })).toEqual(['31'])
    expect(førsteLedige(medPakker, { pakkeId: 'k2' })).toBe(41)
  })
})

describe('medStandardfilter', () => {
  const satAv: Postregister = {
    system: 'ekt',
    units: [{ code: '31', satAv: true }, { code: '32' }],
  }
  const utenSatAv: Postregister = { system: 'ekt', units: [{ code: '31' }, { code: '32' }] }

  it('henter fra enhetene satt av til løpet når det finnes noen', () => {
    expect(medStandardfilter({}, satAv)).toEqual({ bareSatAv: true })
    expect(filtrerteLedige(satAv, [], medStandardfilter({}, satAv))).toEqual(['31'])
  })

  it('bruker hele registeret uten enheter satt av, og uten register', () => {
    expect(medStandardfilter({}, utenSatAv)).toEqual({ bareSatAv: false })
    expect(medStandardfilter({ type: 'x' }, null)).toEqual({ type: 'x', bareSatAv: false })
  })

  it('lar løypeleggerens eget valg stå', () => {
    expect(medStandardfilter({ bareSatAv: false }, satAv)).toEqual({ bareSatAv: false })
  })
})
