import { describe, expect, it, vi } from 'vitest'
import { FLYTT, KURVE, LINJE, LUKK } from './bane'
import type { Sideoppsett } from './pdfSkriver'
import { pdfStreng, sidedeler, sideinnhold, skrivPdf, skrivPdfArk, skrivPdfSider, tall, tekstbredde } from './pdfSkriver'
import type { Farge } from './tegneliste'
import { ENDE_BUTT, ENDE_RUND, HJØRNE_RUNDT, HJØRNE_SKÅRET, Tegneliste } from './tegneliste'

const SVART: Farge = { nummer: 2, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 0 }
const GUL: Farge = { nummer: 32, navn: 'Gul', cmyk: [0, 0.27, 0.79, 0], orden: 5 }

const side: Sideoppsett = {
  bredde: 210,
  høyde: 297,
  utsnitt: { minX: -50, minY: -100, maxX: 50, maxY: 100 },
  x: 5,
  y: 48.5,
  forstørrelse: 2,
  tittel: 'Prøvekart',
}

const tekst = (liste: Tegneliste, farger: Farge[] = [SVART, GUL]) =>
  sideinnhold(liste, farger, side).join('')

describe('sideinnhold', () => {
  it('legger kartet på arket i riktig målestokk og klipper til utsnittet', () => {
    const linjer = tekst(new Tegneliste()).split('\n')
    // To ganger forstørret: 2 mm på arket per kart-millimeter, i punkt.
    const k = (2 * 72) / 25.4
    expect(linjer[2]).toBe(
      `${tall(k)} 0 0 ${tall(k)} ${tall((5 * 72) / 25.4 + 50 * k)} ${tall((48.5 * 72) / 25.4 + 100 * k)} cm`,
    )
    expect(linjer[3]).toBe('-50 -100 100 200 re W n')
  })

  it('tegner fargene nedenfra og opp i fargetabellen', () => {
    const liste = new Tegneliste()
    liste.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, ENDE_BUTT, HJØRNE_SKÅRET)
    liste.fyll(GUL.nummer, [FLYTT, 0, 0, LINJE, 1, 0, LINJE, 1, 1, LUKK], true)
    const ut = tekst(liste)
    const gul = ut.indexOf('0 0.27 0.79 0 k')
    const svart = ut.indexOf('0 0 0 1 k')
    expect(gul).toBeGreaterThan(-1)
    expect(svart).toBeGreaterThan(gul)
    expect(ut).toContain('0 0 m\n1 0 l\n1 1 l\nh\nf*\n')
  })

  it('skriver omriss som tekst tegnet med strek, og setter tegnemåten tilbake', () => {
    const liste = new Tegneliste()
    const t = { x: 0, y: 0, vinkel: 0, størrelse: 4, linjeavstand: 4, linjer: ['12'], fet: false, kursiv: false, juster: 'venstre' as const }
    liste.tekst(SVART.nummer, { ...t, omriss: 0.5 })
    liste.tekst(SVART.nummer, t)
    // En strek etter teksten må sette bredden på nytt.
    liste.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.5, ENDE_RUND, HJØRNE_RUNDT)
    const ut = tekst(liste)
    expect(ut).toContain('0.5 w 1 j 1 J\nBT /F1 1 Tf 1 Tr\n')
    expect(ut).toContain('0 Tr ET\nBT /F1 1 Tf\n')
    expect(ut.match(/ Tr\b/g)).toHaveLength(2)
  })

  it('skriver kurver som kurver', () => {
    const liste = new Tegneliste()
    liste.strek(SVART.nummer, [FLYTT, 0, 0, KURVE, 1, 0, 2, 1, 2, 2], 0.21, ENDE_RUND, HJØRNE_RUNDT)
    expect(tekst(liste)).toContain('0.21 w\n1 J\n1 j\n0 0 m\n1 0 2 1 2 2 c\nS\n')
  })

  it('samler streker i samme stil til ett strøk, og setter stilen bare når den endres', () => {
    const liste = new Tegneliste()
    const strek = (y: number, bredde: number) =>
      liste.strek(SVART.nummer, [FLYTT, 0, y, LINJE, 1, y], bredde, ENDE_BUTT, HJØRNE_SKÅRET)
    strek(0, 0.2)
    strek(1, 0.2)
    strek(2, 0.5)
    const ut = tekst(liste)
    expect(ut.match(/ w\n/g)).toHaveLength(2)
    expect(ut.match(/^S$/gm)).toHaveLength(2)
    expect(ut).toContain('0 0 m\n1 0 l\n0 1 m\n1 1 l\nS\n0.5 w\n')
  })

  it('rammer inn klipping så den ikke varer ut over innholdet sitt', () => {
    const liste = new Tegneliste()
    liste.klipp(SVART.nummer, [FLYTT, 0, 0, LINJE, 2, 0, LINJE, 2, 2, LUKK], [
      { t: 'strek', bane: [FLYTT, 0, 1, LINJE, 2, 1], bredde: 0.15, ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET },
    ])
    expect(tekst(liste)).toContain('q\n0 0 m\n2 0 l\n2 2 l\nh\nW* n\n0.15 w\n0 J\n2 j\n0 1 m\n2 1 l\nS\nQ\n')
  })

  it('midtstiller tekst og legger linjene under hverandre', () => {
    const liste = new Tegneliste()
    liste.tekst(SVART.nummer, {
      x: 10, y: 20, vinkel: 0, størrelse: 3, linjeavstand: 4,
      linjer: ['Myra', 'øst'], fet: false, kursiv: false, juster: 'midt',
    })
    const ut = tekst(liste)
    const halv = (tekstbredde('Myra') * 3) / 2
    expect(ut).toContain(`BT /F1 1 Tf\n3 0 0 3 ${tall(10 - halv)} 20 Tm (Myra) Tj\n`)
    expect(ut).toContain(' 16 Tm (\\370st) Tj\nET\n')
  })

  it('skriver bokstav- og ordrom i tekstrommet, og setter dem tilbake', () => {
    const liste = new Tegneliste()
    liste.tekst(SVART.nummer, {
      x: 10, y: 0, vinkel: 0, størrelse: 2, linjeavstand: 3,
      linjer: ['a b'], fet: false, kursiv: false, juster: 'høyre', bokstavrom: 0.2, ordrom: 1,
    })
    const ut = tekst(liste)
    expect(ut).toContain('BT /F1 1 Tf 0.1 Tc 0.5 Tw\n')
    // Høyrejusteringen tar med luften mellom de tre tegnene og i mellomrommet.
    const bredde = tekstbredde('a b') * 2 + 0.2 * 2 + 1
    expect(ut).toContain(`2 0 0 2 ${tall(10 - bredde)} 0 Tm (a b) Tj\n0 Tc 0 Tw ET\n`)
  })

  it('trykker smal skrift sammen på tvers i tekstmatrisa, med rommet delt på smalheten', () => {
    const liste = new Tegneliste()
    liste.tekst(SVART.nummer, {
      x: 0, y: 0, vinkel: 0, størrelse: 2, linjeavstand: 3, smal: 0.5,
      linjer: ['ab'], fet: false, kursiv: false, juster: 'venstre', bokstavrom: 0.2,
    })
    const ut = tekst(liste)
    expect(ut).toContain('BT /F1 1 Tf 0.2 Tc\n')
    expect(ut).toContain('1 0 0 2 0 0 Tm (ab) Tj\n')
  })

  it('dreier tekst om ankerpunktet', () => {
    const liste = new Tegneliste()
    liste.tekst(SVART.nummer, {
      x: 0, y: 0, vinkel: Math.PI / 2, størrelse: 2, linjeavstand: 3,
      linjer: ['a', 'b'], fet: true, kursiv: true, juster: 'venstre',
    })
    const ut = tekst(liste)
    expect(ut).toContain('BT /F4 1 Tf\n0 2 -2 0 0 0 Tm (a) Tj\n')
    // Neste linje ligger «under», som dreid 90 grader er mot øst.
    expect(ut).toContain('0 2 -2 0 3 0 Tm (b) Tj\n')
  })
})

describe('farger som blandes, og bilder', () => {
  const LILLA: Farge = { nummer: -1, navn: 'Lilla', cmyk: [0.35, 0.85, 0, 0], orden: -1, blandes: true }

  it('skriver klubbfarger som RGB, og svart og hvitt som CMYK', () => {
    const liste = new Tegneliste()
    const farger: Farge[] = [[1, 0, 0.5, 0.2], [0, 0, 0, 0]].map((cmyk, i) => ({
      nummer: -10 - i, navn: 'Klubb', cmyk: cmyk as Farge['cmyk'], orden: -10 - i, skjermfarge: true,
    }))
    for (const f of farger) liste.strek(f.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    const sida = sidedeler(liste, farger, side).side.join('')
    expect(sida).toContain('0 0.8 0.4 rg 0 0.8 0.4 RG\n')
    expect(sida).toContain('0 0 0 0 k 0 0 0 0 K\n')
  })

  it('tegner en farge som blandes i sin egen gruppe, så den ikke blandes med seg selv', () => {
    const liste = new Tegneliste()
    liste.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    liste.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, ENDE_BUTT, HJØRNE_SKÅRET)
    const deler = sidedeler(liste, [SVART, LILLA], side)
    const sida = deler.side.join('')
    expect(sida).toContain('q /Bland gs /G0 Do Q\n')
    expect(sida).not.toContain('0.35 0.85 0 0 k')
    // Gruppa tegnes etter svart, altså oppå.
    expect(sida.indexOf('/G0 Do')).toBeGreaterThan(sida.indexOf('0 0 0 1 k'))
    expect(deler.grupper).toHaveLength(1)
    expect(deler.grupper[0]!.join('')).toContain('0.35 0.85 0 0 k 0.35 0.85 0 0 K\n0.35 w\n')
  })

  it('legger en farge som bare dekker delvis, på samlet med dekningen', async () => {
    const tonet: Farge = { nummer: -2, navn: 'Tonet', cmyk: [0, 1, 1, 0], orden: -1, dekning: 0.45 }
    const liste = new Tegneliste()
    liste.strek(tonet.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    expect(sidedeler(liste, [tonet], side).side.join('')).toContain('q /D45 gs /G0 Do Q\n')
    const innhold = Array.from(await skrivPdf(liste, [tonet], side), (b) => String.fromCharCode(b)).join('')
    expect(innhold).toContain('/D45 << /Type /ExtGState /ca 0.45 /CA 0.45 >>')
  })

  it('legger gruppa og bildet i fila som egne objekter', async () => {
    const liste = new Tegneliste()
    liste.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    liste.bilde(SVART.nummer, {
      x: 1, y: 2, bredde: 30, høyde: 20,
      jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      piksler: { bredde: 300, høyde: 200, kanaler: 3 },
    })
    expect(sideinnhold(liste, [SVART, LILLA], side).join('')).toContain('q 30 0 0 20 1 2 cm /B0 Do Q\n')

    const pdf = await skrivPdf(liste, [SVART, LILLA], side)
    const innhold = Array.from(pdf, (b) => String.fromCharCode(b)).join('')
    expect(innhold).toContain('/XObject << /G0 10 0 R /B0 11 0 R >>')
    expect(innhold).toContain('/ExtGState << /Bland << /Type /ExtGState /BM /Multiply >> >>')
    expect(innhold).toContain('10 0 obj\n<< /Type /XObject /Subtype /Form /BBox [-50 -100 50 100]')
    expect(innhold).toContain(
      '11 0 obj\n<< /Type /XObject /Subtype /Image /Width 300 /Height 200 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 4 >>',
    )
  })

  it('legger et PNG-bilde inn som pakkede piksler, med dekningen som myk maske', async () => {
    const liste = new Tegneliste()
    liste.bilde(SVART.nummer, {
      x: 1, y: 2, bredde: 30, høyde: 20,
      png: { fil: new Uint8Array(), farger: new Uint8Array([1, 2, 3, 4, 5, 6]), alfa: new Uint8Array([0, 255]) },
      piksler: { bredde: 2, høyde: 1, kanaler: 3 },
    })
    const pdf = await skrivPdf(liste, [SVART], side)
    const innhold = Array.from(pdf, (b) => String.fromCharCode(b)).join('')
    expect(innhold).toContain('/XObject << /B0 10 0 R >>')
    expect(innhold).toMatch(
      /10 0 obj\n<< \/Type \/XObject \/Subtype \/Image \/Width 2 \/Height 1 \/ColorSpace \/DeviceRGB \/BitsPerComponent 8 \/SMask 11 0 R \/Length \d+ \/Filter \/FlateDecode >>/,
    )
    expect(innhold).toMatch(/11 0 obj\n<< \/Type \/XObject \/Subtype \/Image \/Width 2 \/Height 1 \/ColorSpace \/DeviceGray /)
  })
})

describe('tall, tekstbredde og pdfStreng', () => {
  it('runder til tusendeler uten overflødige sifre', () => {
    expect(tall(1.23456)).toBe('1.235')
    expect(tall(2)).toBe('2')
    expect(tall(-0.0001)).toBe('0')
    expect(tall(1e-9)).toBe('0')
  })

  it('måler tekst med Helveticas bredder, også norske bokstaver', () => {
    expect(tekstbredde('Hi')).toBeCloseTo(0.722 + 0.222)
    expect(tekstbredde('å')).toBe(tekstbredde('a'))
    expect(tekstbredde('Ø')).toBeCloseTo(0.778)
    expect(tekstbredde('a', true)).toBeGreaterThan(tekstbredde('a'))
  })

  it('beskytter parenteser og skriver alt utenfor ASCII som oktalkoder', () => {
    expect(pdfStreng('a(b)\\')).toBe('(a\\(b\\)\\\\)')
    expect(pdfStreng('Æ–')).toBe('(\\306\\226)')
    expect(pdfStreng('→')).toBe('(?)')
  })
})

describe('skrivPdf', () => {
  it('lager en fil der kryssreferansene peker på objektene', async () => {
    const liste = new Tegneliste()
    liste.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, ENDE_BUTT, HJØRNE_SKÅRET)
    const pdf = await skrivPdf(liste, [SVART, GUL], side)
    const innhold = Array.from(pdf, (b) => String.fromCharCode(b)).join('')

    expect(innhold.startsWith('%PDF-1.4')).toBe(true)
    expect(innhold.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(innhold).toContain('/MediaBox [0 0 595.276 841.89]')
    expect(innhold).toContain('/Filter /FlateDecode')

    const xref = Number(/startxref\n(\d+)/.exec(innhold)![1])
    expect(innhold.slice(xref, xref + 4)).toBe('xref')
    const poster = innhold.slice(xref).split('\n').slice(3, 12)
    poster.forEach((post, i) => {
      const start = Number(post.slice(0, 10))
      expect(innhold.slice(start, start + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
    })

    // Lengden som oppgis for sideinnholdet, er den som faktisk står der.
    const lengde = Number(/\/Length (\d+)/.exec(innhold)![1])
    const strøm = innhold.indexOf('stream\n') + 'stream\n'.length
    expect(innhold.slice(strøm + lengde, strøm + lengde + 10)).toBe('\nendstream')
  })

  it('lager én side per tegneliste, hver med sitt ark og sine grupper', async () => {
    const LILLA: Farge = { nummer: 9, navn: 'Lilla', cmyk: [0, 1, 0, 0], orden: 1, blandes: true }
    const en = new Tegneliste()
    en.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.2, ENDE_BUTT, HJØRNE_SKÅRET)
    const to = new Tegneliste()
    to.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    const pdf = await skrivPdfSider(
      [
        { liste: en, farger: [SVART], side },
        { liste: to, farger: [SVART, LILLA], side: { ...side, bredde: 297, høyde: 420 } },
      ],
      'To løyper',
    )
    const innhold = Array.from(pdf, (b) => String.fromCharCode(b)).join('')
    expect(innhold).toContain('/Kids [3 0 R 10 0 R] /Count 2')
    expect(innhold).toContain('10 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 1190.551]')
    expect(innhold).toContain('/XObject << /G0 12 0 R >> >> /Contents 11 0 R')

    // Alle objektene står der kryssreferansene sier.
    const xref = Number(/startxref\n(\d+)/.exec(innhold)![1])
    const antall = Number(/0 (\d+)\n0000000000/.exec(innhold.slice(xref))![1])
    expect(antall).toBe(13)
    innhold
      .slice(xref)
      .split('\n')
      .slice(3, 3 + antall - 1)
      .forEach((post, i) => {
        const start = Number(post.slice(0, 10))
        expect(innhold.slice(start, start + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
      })
  })

  it('legger flere tegnelister på samme ark, hver i sitt felt og med sine grupper', async () => {
    const LILLA: Farge = { nummer: 9, navn: 'Lilla', cmyk: [0, 1, 0, 0], orden: 1, blandes: true }
    const lag = () => {
      const l = new Tegneliste()
      l.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
      return l
    }
    const felt = { ...side, bredde: 148.5, høyde: 210, forstørrelse: 1, y: 5 }
    const høyre = { ...felt, x: 148.5 + 5, utsnitt: { minX: 0, minY: 0, maxX: 100, maxY: 200 } }
    const pdf = await skrivPdfArk(
      [
        {
          bredde: 297,
          høyde: 210,
          felt: [
            { liste: lag(), farger: [LILLA], side: felt },
            { liste: lag(), farger: [LILLA], side: høyre },
          ],
        },
      ],
      'To på ett ark',
    )
    const innhold = Array.from(pdf, (b) => String.fromCharCode(b)).join('')
    // Ett liggende A4, med en gruppe for hvert felt.
    expect(innhold).toContain('/Count 1')
    expect(innhold).toContain('/MediaBox [0 0 841.89 595.276]')
    expect(innhold).toContain('/XObject << /G0 10 0 R /G1 11 0 R >>')
    // Hver gruppe er avgrenset til utsnittet i sitt eget felt.
    expect(innhold).toContain('/BBox [-50 -100 50 100]')
    expect(innhold).toContain('/BBox [0 0 100 200]')
  })

  it('gir gruppene i et felt nummer etter dem arket har fra før', () => {
    const LILLA: Farge = { nummer: 9, navn: 'Lilla', cmyk: [0, 1, 0, 0], orden: 1, blandes: true }
    const liste = new Tegneliste()
    liste.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 1, 0], 0.35, ENDE_BUTT, HJØRNE_SKÅRET)
    const d = sidedeler(liste, [LILLA], side, { gruppe: 3, bilder: [] })
    expect(d.side.join('')).toContain('/G3 Do')
  })

  it('skriver et lag som er likt på flere sider, bare én gang', async () => {
    const KART: Farge = { nummer: 5, navn: 'Brun', cmyk: [0, 0.5, 1, 0.2], orden: 9 }
    const kart = new Tegneliste()
    for (let i = 0; i < 400; i++) kart.strek(KART.nummer, [FLYTT, i, 0, LINJE, i, 7], 0.2, ENDE_BUTT, HJØRNE_SKÅRET)
    const lag = (x: number) => {
      const l = kart.kopi()
      l.strek(SVART.nummer, [FLYTT, x, 0, LINJE, x, 9], 0.3, ENDE_BUTT, HJØRNE_SKÅRET)
      return { liste: l, farger: [KART, SVART], side }
    }
    const tekst = (b: Uint8Array) => Array.from(b, (x) => String.fromCharCode(x)).join('')
    const pakking = globalThis.CompressionStream
    // Upakket, så innholdet i strømmene kan leses.
    vi.stubGlobal('CompressionStream', undefined)
    try {
      const innhold = tekst(await skrivPdfSider([lag(1), lag(2), lag(1)], 'Tre løpere'))
      expect(innhold.split('399 0 m').length - 1).toBe(1)
      const sider = [...innhold.matchAll(/\/Contents \[([^\]]+)\]/g)].map((m) => m[1]!.match(/\d+(?= 0 R)/g)!)
      expect(sider).toHaveLength(3)
      // Samme kart på alle, og den siste sida er helt lik den første.
      expect(sider[1]![1]).toBe(sider[0]![1])
      expect(sider[1]).not.toEqual(sider[0])
      expect(sider[2]).toEqual(sider[0])
      // Strømmene etter hverandre er det samme som sida alene.
      const strømmen = (nr: string) => {
        const fra = innhold.indexOf('stream\n', innhold.indexOf(`\n${nr} 0 obj\n`)) + 7
        return innhold.slice(fra, innhold.indexOf('\nendstream', fra))
      }
      const alene = tekst(await skrivPdfSider([lag(2)], 'Én'))
      expect(alene).toContain(sider[1]!.map(strømmen).join(''))
    } finally {
      vi.stubGlobal('CompressionStream', pakking)
    }
  })

  it('vil ikke lage en PDF uten sider', async () => {
    await expect(skrivPdfSider([], 'Tom')).rejects.toThrow('Det er ingen sider å skrive.')
  })
})
