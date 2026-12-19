import { describe, expect, it } from 'vitest'
import {
  type Eiendom,
  eiendommerIKartet,
  flettGrunneiere,
  forenkle,
  type Grunneier,
  grunneiereCsv,
  ikkeFunnet,
  eiendomsfarge,
  erSmåPrivat,
  lesSmåGrense,
  lesFriluftslivGeojson,
  lesGrunneiere,
  lesSkytefeltGml,
  lesTeigerGml,
  merkEiendommer,
  matrikkeltekst,
  overlapper,
  penNavn,
  seEiendomLenke,
} from './grunneiere'
import { FRILUFTSLIV, GML, SKYTEFELT } from '../test/grunneiere'


const KART: [number, number][] = [
  [10.485, 59.905],
  [10.55, 59.905],
  [10.55, 59.93],
  [10.485, 59.93],
]

const grunneier = (e: Eiendom, felt: Partial<Grunneier> = {}): Grunneier => ({
  ...flettGrunneiere([], [e])[0],
  ...felt,
})

describe('grunneiere', () => {
  it('leser teigene fra Matrikkelen, med ytterkanten i [lon, lat]', () => {
    const [a, b] = lesTeigerGml(GML)
    expect(a).toMatchObject({
      nøkkel: '3201-44/3/0/0',
      gnr: 44,
      bnr: 3,
      bruksnavn: 'Nordre Haugen & Co',
      kommunenavn: 'Bærum',
      slag: 'Grunneiendom',
      arealM2: 12400.5,
    })
    // Det gjentatte sluttpunktet er borte, og hullet er ikke med.
    expect(a.teiger).toEqual([
      [
        [10.48, 59.91],
        [10.49, 59.91],
        [10.49, 59.92],
        [10.48, 59.92],
      ],
    ])
    // En seksjon blir sameiet den står i.
    expect(b).toMatchObject({ nøkkel: '3201-45/1/0/0', snr: 0, slag: 'Eierseksjonssameie', bruksnavn: '' })
    expect(matrikkeltekst(b)).toBe('45/1')
    expect(matrikkeltekst({ ...b, snr: 2 })).toBe('45/1/0/2')
    expect(seEiendomLenke(a)).toBe('https://seeiendom.kartverket.no/eiendom/3201/44/3/0/0')
  })

  it('tar bare eiendommene med en teig i kartet', () => {
    const alle = lesTeigerGml(GML)
    expect(eiendommerIKartet(alle, KART).map((e) => e.nøkkel)).toEqual(['3201-44/3/0/0'])
    // Overlapp uten at noen hjørner ligger i den andre: et kors.
    const liggende: [number, number][] = [[0, 1], [3, 1], [3, 2], [0, 2]]
    const stående: [number, number][] = [[1, 0], [2, 0], [2, 3], [1, 3]]
    expect(overlapper(liggende, stående)).toBe(true)
    expect(overlapper(liggende, [[5, 5], [6, 5], [6, 6]])).toBe(false)
  })

  it('beholder det som er skrevet inn når eiendommene hentes på nytt', () => {
    const [a, b] = lesTeigerGml(GML)
    const gamle = [
      grunneier(a, { eier: 'Ola Nordmann', kontakt: '900 00 000' }),
      grunneier(b),
      grunneier({ ...a, nøkkel: '3201-99/1/0/0', gnr: 99, bnr: 1 }, { merknad: 'Sa nei i 2023' }),
    ]
    const nye = flettGrunneiere(gamle, [{ ...a, bruksnavn: 'Haugen' }])
    expect(nye.map((g) => [g.nøkkel, g.eier, g.bruksnavn])).toEqual([
      ['3201-44/3/0/0', 'Ola Nordmann', 'Haugen'],
      // Uten noe skrevet inn forsvinner den; med noe står den, merket som ikke funnet.
      ['3201-99/1/0/0', '', 'Nordre Haugen & Co'],
    ])
    expect([...ikkeFunnet(nye, [a])]).toEqual(['3201-99/1/0/0'])
  })

  it('leser lista trygt og skriver CSV', () => {
    const [a] = lesTeigerGml(GML)
    const g = grunneier(a, { eier: 'Kari; «Haugen»', merknad: 'Linje 1\nLinje 2' })
    const lest = lesGrunneiere([g, g, { gnr: 'x' }, null, { ...g, kommunenummer: '../' }])
    expect(lest).toEqual([g])
    const csv = grunneiereCsv(lest)
    expect(csv.split('\r\n')[1]).toContain('"Kari; «Haugen»"')
    expect(csv).toContain('"Linje 1\nLinje 2"')
  })

  it('forenkler lange teiger og retter store bokstaver', () => {
    const sirkel: [number, number][] = Array.from({ length: 400 }, (_, i) => [
      Math.cos((i / 400) * 2 * Math.PI),
      Math.sin((i / 400) * 2 * Math.PI),
    ])
    expect(forenkle(sirkel, 80).length).toBeLessThanOrEqual(80)
    expect(penNavn('ØVRE SKOG-LIA')).toBe('Øvre Skog-Lia')
    expect(penNavn('Allerede pen')).toBe('Allerede pen')
  })

  it('beholder eiertypen og merker eiendommene i de offentlige områdene', () => {
    const [a, b] = lesTeigerGml(GML)
    const friluftsliv = lesFriluftslivGeojson(FRILUFTSLIV)
    const skytefelt = lesSkytefeltGml(SKYTEFELT)
    expect(friluftsliv).toMatchObject([
      { slag: 'friluftsliv', navn: 'Haugenmarka', lenke: 'https://faktaark.naturbase.no/?id=FS1' },
    ])
    expect(friluftsliv[0].ringer[0]).toHaveLength(4)
    expect(skytefelt).toMatchObject([{ slag: 'forsvaret', navn: 'Terningmoen skyte- og øvingsfelt' }])
    expect(skytefelt[0].ringer[0][0]).toEqual([11.46, 60.81])

    const merket = merkEiendommer([a, b], [...friluftsliv, ...skytefelt])
    expect(merket.map((e) => e.offentlig)).toEqual([[{ slag: 'friluftsliv', navn: 'Haugenmarka' }], []])

    const gamle = flettGrunneiere([], [a]).map((g) => ({ ...g, eiertype: 'kommune' as const }))
    expect(eiendomsfarge(gamle[0])).toBe('#1565c0')
    const nye = flettGrunneiere(gamle, merket)
    expect(nye[0]).toMatchObject({ eiertype: 'kommune', offentlig: [{ navn: 'Haugenmarka' }] })
    // En henting uten merker (kartlaget svarte ikke) tar ikke bort dem som var.
    expect(flettGrunneiere(nye, [a])[0].offentlig).toEqual([{ slag: 'friluftsliv', navn: 'Haugenmarka' }])
    // En eiendom med bare eiertypen står videre, og ukjente verdier faller bort.
    expect(flettGrunneiere(nye, [])).toHaveLength(1)
    expect(lesGrunneiere([{ ...nye[0], eiertype: 'kongen', offentlig: [{ slag: 'x' }] }])[0]).toMatchObject({
      eiertype: null,
      offentlig: [],
    })
    expect(grunneiereCsv(nye)).toContain('Kommunen;')
  })
})

describe('små private eiendommer', () => {
  const tomt = (felt: Partial<Grunneier> = {}): Grunneier => ({
    nøkkel: '3301-44/12/0/0',
    kommunenummer: '3301',
    gnr: 44,
    bnr: 12,
    fnr: 0,
    snr: 0,
    bruksnavn: '',
    slag: 'Grunneiendom',
    kommunenavn: 'Drammen',
    arealM2: 850,
    eier: '',
    kontakt: '',
    merknad: '',
    eiertype: null,
    offentlig: [],
    ...felt,
  })

  it('slår sammen en boligtomt uten noe skrevet inn', () => {
    expect(erSmåPrivat(tomt(), 2000)).toBe(true)
    expect(erSmåPrivat(tomt({ eiertype: 'privat' }), 2000)).toBe(true)
  })

  it('lar store, ukjente og utfylte eiendommer stå for seg', () => {
    expect(erSmåPrivat(tomt(), 0)).toBe(false)
    expect(erSmåPrivat(tomt({ arealM2: 2500 }), 2000)).toBe(false)
    expect(erSmåPrivat(tomt({ arealM2: 0 }), 2000)).toBe(false)
    expect(erSmåPrivat(tomt({ eier: 'Kari' }), 2000)).toBe(false)
    expect(erSmåPrivat(tomt({ merknad: 'Hund' }), 2000)).toBe(false)
    expect(erSmåPrivat(tomt({ eiertype: 'kommune' }), 2000)).toBe(false)
    expect(
      erSmåPrivat(tomt({ offentlig: [{ slag: 'friluftsliv', navn: 'Sem' }] }), 2000),
    ).toBe(false)
  })

  it('leser bare grensene som finnes', () => {
    expect(lesSmåGrense('2000')).toBe(2000)
    expect(lesSmåGrense(0)).toBe(0)
    expect(lesSmåGrense('1234')).toBeNull()
    expect(lesSmåGrense(null)).toBeNull()
  })
})
