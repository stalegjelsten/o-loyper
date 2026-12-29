import { describe, expect, it } from 'vitest'
import {
  arkMm,
  erÅpent,
  lesBibliotekinfo,
  lesBibliotekvalg,
  ordneBibliotek,
  silBibliotek,
  sluttAvDagen,
  somDato,
} from './bibliotek'

describe('treningsbiblioteket', () => {
  it('leser valget fra appen', () => {
    expect(lesBibliotekvalg(null)).toBeNull()
    expect(lesBibliotekvalg({ beskrivelse: '  Hei  ' })).toEqual({ beskrivelse: 'Hei' })
    expect(lesBibliotekvalg({})).toEqual({ beskrivelse: '' })
    expect(lesBibliotekvalg({ beskrivelse: 3 })).toBeUndefined()
    expect(lesBibliotekvalg('ja')).toBeUndefined()
    expect(lesBibliotekvalg({ beskrivelse: 'x'.repeat(5000) })?.beskrivelse).toHaveLength(2000)
    expect(lesBibliotekvalg({ beskrivelse: '', til: 1234.4 })).toEqual({ beskrivelse: '', til: 1234 })
    expect(lesBibliotekvalg({ beskrivelse: '', til: null })).toEqual({ beskrivelse: '', til: null })
    expect(lesBibliotekvalg({ til: 'i morgen' })).toBeUndefined()
    expect(lesBibliotekvalg({ til: -5 })).toBeUndefined()
  })

  it('leser det som er lagret', () => {
    expect(lesBibliotekinfo(null)).toBeNull()
    expect(lesBibliotekinfo('{ødelagt')).toBeNull()
    expect(lesBibliotekinfo('{"beskrivelse":"x"}')).toBeNull()
    expect(lesBibliotekinfo('{"lagtUt":5}')).toEqual({ beskrivelse: '', lagtUt: 5, til: null })
    expect(lesBibliotekinfo('{"lagtUt":5,"til":9}')).toEqual({ beskrivelse: '', lagtUt: 5, til: 9 })
  })

  it('holder koden åpen i biblioteket', () => {
    expect(erÅpent({ utløper: 10 }, 20)).toBe(false)
    expect(erÅpent({ utløper: 30 }, 20)).toBe(true)
    expect(erÅpent({ utløper: 10, bibliotek: { beskrivelse: '', lagtUt: 1 } }, 20)).toBe(true)
    expect(erÅpent({ utløper: 10, bibliotek: { beskrivelse: '', lagtUt: 1, til: 30 } }, 20)).toBe(true)
    expect(erÅpent({ utløper: 10, bibliotek: { beskrivelse: '', lagtUt: 1, til: 15 } }, 20)).toBe(false)
  })

  it('gjør en dato om til slutten av dagen og tilbake', () => {
    const ms = sluttAvDagen('2027-03-14')!
    expect(new Date(ms).getHours()).toBe(23)
    expect(somDato(ms)).toBe('2027-03-14')
    expect(sluttAvDagen('')).toBeNull()
    expect(somDato(null)).toBe('')
  })

  it('regner arket i millimeter fra 300 dpi', () => {
    expect(arkMm(2480, 3508)).toEqual({ bredde: 210, høyde: 297 })
    expect(arkMm(1748, 2480)).toEqual({ bredde: 148, høyde: 210 })
  })

  it('ordner det nyeste først og siler på tittel, beskrivelse og løyper', () => {
    const t = (tittel: string, lagtUt: number, beskrivelse = '', løyper: string[] = []) => ({
      tittel,
      lagtUt,
      beskrivelse,
      løyper: løyper.map((navn, i) => ({ id: String(i), navn, lengde: 4000, poster: 12 })),
    })
    const liste = [t('Kurver', 1, 'Høydekurver i lia'), t('Stier', 3), t('Retning', 2, '', ['Lang'])]
    expect(ordneBibliotek(liste).map((x) => x.tittel)).toEqual(['Stier', 'Retning', 'Kurver'])
    expect(silBibliotek(liste, 'lia').map((x) => x.tittel)).toEqual(['Kurver'])
    expect(silBibliotek(liste, 'lang').map((x) => x.tittel)).toEqual(['Retning'])
    expect(silBibliotek(liste, '  ')).toHaveLength(3)
  })
})
