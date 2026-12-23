import { describe, expect, it } from 'vitest'
import { standardoppsett } from './kartoppsettBibliotek'
import { lesKlubbprofil, lesNyKlubbprofil } from './klubbprofil'
import { innebygdeLogoer } from './logobank'
import { TESTPROFIL } from '../test/klubbprofil'

describe('klubbprofilen', () => {
  it('må ha et kortnavn, og tar bare gyldige farger og bilder', () => {
    expect(lesKlubbprofil({ navn: 'Heimby OK' })).toBeNull()
    expect(lesKlubbprofil(null)).toBeNull()
    expect(
      lesKlubbprofil({
        kortnavn: ' HOK ',
        farger: ['#c52845', 'rød', '#019444', '#000000'],
        merke: { navn: 'm.svg', format: 'gif', data: 'x', forhold: 1 },
        nordpil: { navn: 'p.png', format: 'png', data: 'x', forhold: 2 },
        logoer: [{ navn: 'l.svg', format: 'svg', data: 'x', forhold: 0 }],
      }),
    ).toEqual({
      kortnavn: 'HOK',
      navn: null,
      farger: ['#c52845', '#019444'],
      merke: null,
      nordpil: { navn: 'p.png', format: 'png', data: 'x', forhold: 2 },
      logoer: [],
      godkjenningsmerker: [],
      utskrift: [],
    })
  })

  it('leser godkjenningsmerkene, bare som SVG med navn, og sier fra når ett faller ut', () => {
    const merke = { navn: 'Heimby o-krets', format: 'svg', data: 'eA==', forhold: 1 }
    const p = {
      kortnavn: 'HOK',
      godkjenningsmerker: [{ ...merke, farge: '1,0,0,0' }, { ...merke, farge: 'blå' }, { ...merke, format: 'png' }, { ...merke, navn: ' ' }],
    }
    expect(lesKlubbprofil(p)?.godkjenningsmerker).toEqual([{ ...merke, farge: '1,0,0,0' }, merke])
    expect(() => lesNyKlubbprofil(p)).toThrow(/Godkjenningsmerkene/)
  })

  it('leser klubbens utskriftsinnstillinger, med høyst én standard', () => {
    const p = lesKlubbprofil({
      kortnavn: 'HOK',
      utskrift: [
        {
          navn: 'Klubbstandard',
          standard: true,
          modus: 'utskrift',
          strek: 1.25,
          grupper: ['terreng', 'stein', 'tull'],
          perGruppe: { stein: 1.1, vann: 9 },
          isom2030Norge: true,
        },
        { navn: 'Klubbstandard' },
        { navn: 'Ren', standard: true, modus: 'tull', strek: 0.1 },
        { beskrivelse: 'uten navn' },
      ],
    })
    expect(p?.utskrift).toEqual([
      {
        navn: 'Klubbstandard',
        beskrivelse: null,
        standard: true,
        modus: 'utskrift',
        strek: 1.25,
        grupper: ['terreng', 'stein'],
        perGruppe: { stein: 1.1 },
        isom2030Norge: true,
      },
      {
        navn: 'Ren',
        beskrivelse: null,
        standard: false,
        modus: 'forstørret',
        strek: null,
        grupper: ['terreng', 'vegetasjon', 'vann'],
        isom2030Norge: false,
      },
    ])
  })

  it('gir arkmalene navnet, fargene og bildene', () => {
    const maler = standardoppsett(TESTPROFIL).filter((o) => !o.navn.includes('skråbånd'))
    expect(maler.slice(0, 6).map((o) => o.navn)).toEqual([
      'HOK A4 stående',
      'HOK A4 liggende',
      'HOK A3 stående',
      'HOK A3 liggende',
      'HOK felt (flere løyper per ark)',
      'HOK kartbytte (to kart på ett ark)',
    ])
    const bilder = maler[0]!.objekter.filter((o) => o.art === 'bilde').map((o) => o.tekst)
    expect(bilder).toEqual(['HOK logo.svg', 'HOK nordpil.png'])
    expect(maler[0]!.beskrivelse).toMatch(/^Testklubben: ramme og tittelfelt med klubbmerke/)
  })

  it('gir malene svart ramme og ingen bilder uten profil', () => {
    const maler = standardoppsett(null).filter((o) => !o.navn.startsWith('Skråbånd'))
    expect(maler.slice(0, 6).map((o) => o.navn)).toEqual([
      'Ramme og tittelfelt A4 stående',
      'Ramme og tittelfelt A4 liggende',
      'Ramme og tittelfelt A3 stående',
      'Ramme og tittelfelt A3 liggende',
      'Ramme for felt (flere løyper per ark)',
      'Kartbytte (to kart på ett ark)',
    ])
    for (const o of maler) {
      expect(o.objekter.some((x) => x.art === 'bilde')).toBe(false)
      for (const x of o.objekter.filter((x) => x.art === 'linje' || x.art === 'ramme')) expect(x.farge).toBe('black')
    }
    // Teksten i tittelfeltet begynner der merket ellers sto.
    const tittel = maler[0]!.objekter.find((x) => x.tekst === '$(EventTitle)')!
    expect(tittel.punkter[0]!.x).toBe(9)
  })

  it('bruker den ene fargen i begge vinklene', () => {
    const mal = standardoppsett({ ...TESTPROFIL, farger: ['#c52845'] }).find((o) => o.navn === 'HOK A4 stående')
    const linjer = mal!.objekter.filter((x) => x.art === 'linje')
    expect(new Set(linjer.map((x) => x.farge)).size).toBe(1)
  })

  it('legger bildene i logobanken', () => {
    expect(innebygdeLogoer(null)).toEqual([])
    expect(innebygdeLogoer(TESTPROFIL).map((l) => l.navn)).toEqual([
      'HOK logo.svg',
      'HOK nordpil.png',
      'Nordpil i klubbfargene',
    ])
  })
})
