import { describe, expect, it } from 'vitest'
import { FLYTT, KURVE, LINJE, LUKK, sirkel } from './bane'
import type { Sideoppsett } from './pdfSkriver'
import { skrivSvg } from './svgSkriver'
import { skriftbredde, type Skriftformer } from './skrifter'
import { NIMBUS_SANS } from './skrifter/nimbusSans'
import { tekstbredde } from './tekstbredde'
import { ENDE_BUTT, HJØRNE_GJÆRET, HJØRNE_RUNDT, Tegneliste, type Farge } from './tegneliste'

const LILLA: Farge = { nummer: 1, navn: 'Lilla', cmyk: [0, 1, 0, 0], orden: 1 }
const HVIT: Farge = { nummer: 2, navn: 'Hvit', cmyk: [0, 0, 0, 0], orden: 2 }
const SIDE: Sideoppsett = {
  bredde: 100, høyde: 50, utsnitt: { minX: -10, minY: 20, maxX: 90, maxY: 70 }, x: 0, y: 0, forstørrelse: 1, tittel: 'A & B',
}
const les = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement

describe('løypetrykket som SVG', () => {
  it('står i millimeter, med y nedover og gjennomsiktig papir', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, -10, 70, LINJE, 0, 60], 0.35, ENDE_BUTT, HJØRNE_RUNDT)
    const svg = les(skrivSvg(liste, [LILLA], SIDE))
    expect(svg.getAttribute('width')).toBe('100mm')
    expect(svg.getAttribute('viewBox')).toBe('0 0 100 50')
    expect(svg.querySelector('title')!.textContent).toBe('A & B')
    expect(svg.querySelector('rect')).toBeNull()
    const strek = svg.querySelector('path')!
    expect(strek.getAttribute('d')).toBe('M0,0 L10,10')
    expect(strek.getAttribute('stroke')).toBe('#ff00ff')
    expect(strek.getAttribute('stroke-width')).toBe('0.35')
    expect(strek.getAttribute('fill')).toBe('none')
  })

  it('tegner fargene i samme rekkefølge som PDF-en, med dekningen på laget', () => {
    const liste = new Tegneliste()
    const ring: number[] = []
    sirkel(20, 40, 2.5, ring)
    liste.strek(1, ring, 0.35, ENDE_BUTT, HJØRNE_RUNDT)
    liste.fyll(2, [FLYTT, 0, 30, LINJE, 10, 30, LINJE, 10, 40, LUKK], true)
    const svg = les(skrivSvg(liste, [LILLA, { ...HVIT, dekning: 0.5 }], SIDE))
    const lag = [...svg.querySelectorAll('g')]
    expect(lag.map((g) => g.getAttribute('opacity'))).toEqual(['0.5', null])
    expect(lag[0]!.querySelector('path')!.getAttribute('fill-rule')).toBe('evenodd')
    expect(lag[1]!.querySelector('path')!.getAttribute('d')).toMatch(/^M[\d.,]+( C[\d., ]+){4}$/)
  })

  it('skriver numrene som bokstavformer midt der de skal stå', () => {
    const liste = new Tegneliste()
    liste.tekst(1, {
      x: 40, y: 45, vinkel: 0, størrelse: 6, linjeavstand: 6, linjer: ['12'], fet: false, kursiv: false, juster: 'midt',
    })
    const svg = les(skrivSvg(liste, [LILLA], SIDE))
    expect(svg.querySelector('text')).toBeNull()
    const d = svg.querySelector('path')!.getAttribute('d')!
    const x = [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[1]))
    const y = [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[2]))
    expect((Math.min(...x) + Math.max(...x)) / 2).toBeCloseTo(50, 0)
    // Grunnlinja er 25 mm fra toppen, og sifrene står over den.
    expect(Math.max(...y)).toBeLessThan(25.2)
    expect(Math.min(...y)).toBeLessThan(22)
  })

  it('har numrene i en skrift med målene til Helvetica, som PDF-en', () => {
    const former = JSON.parse(NIMBUS_SANS) as Skriftformer
    for (const fet of [false, true]) {
      for (const tegn of '0123456789/–-') {
        expect(skriftbredde(tegn, { former, fet })).toBeCloseTo(tekstbredde(tegn), 2)
      }
    }
    // Ettallet har ingen fot, som det har i Arimo og Liberation Sans: bare
    // stammen står på grunnlinja.
    const påGrunnlinja = [...former.vanlig.tegn['1']![1].matchAll(/[ML](\d+) 0(?!\d)/g)].map((m) => Number(m[1]))
    expect(Math.max(...påGrunnlinja) - Math.min(...påGrunnlinja)).toBeLessThan(100)
  })

  it('skriver banene som OCAD, så Livelox leser dem', () => {
    const liste = new Tegneliste()
    const mål: number[] = []
    sirkel(20, 40, 2.5, mål)
    sirkel(20, 40, 3.5, mål)
    liste.strek(1, mål, 0.35, ENDE_BUTT, HJØRNE_RUNDT)
    // En kuttet ring: to buer i samme bane.
    liste.strek(1, [FLYTT, 0, 30, KURVE, 1, 31, 2, 31, 3, 30, FLYTT, 4, 30, KURVE, 5, 29, 6, 29, 7, 30], 0.35, ENDE_BUTT, HJØRNE_RUNDT)
    liste.fyll(1, [FLYTT, 0, 30, LINJE, 10, 30, LINJE, 10, 40, LUKK, FLYTT, 5, 35, LINJE, 6, 35, LINJE, 6, 36, LUKK], true)
    liste.tekst(1, {
      x: 40, y: 45, vinkel: 0.3, størrelse: 6, linjeavstand: 6, linjer: ['8/10'], fet: false, kursiv: false, juster: 'midt', omriss: 0.2,
    })
    const baner = [...les(skrivSvg(liste, [LILLA], SIDE)).querySelectorAll('path')]
    expect(baner.filter((p) => p.getAttribute('fill') === 'none' && !p.getAttribute('d')!.includes('L'))).toHaveLength(4)
    for (const p of baner) {
      const d = p.getAttribute('d')!
      expect(d).toMatch(/^M[-\d.,]+( [MLC]?[-\d.]+,[-\d.]+)+$/)
      expect(d.split(/[\s,]+/).length % 2).toBe(0)
    }
  })

  it('skriver starttrekanten som de tre hjørnene og tilbake til det første, som Livelox leter etter', () => {
    const liste = new Tegneliste()
    liste.strek(1, [FLYTT, 0, 30, LINJE, 10, 30, LINJE, 0, 40, LUKK], 0.35, ENDE_BUTT, HJØRNE_GJÆRET)
    const strek = les(skrivSvg(liste, [LILLA], SIDE)).querySelector('path')!
    expect(strek.getAttribute('d')).toBe('M10,40 L20,40 L10,30 L10,40')
    expect(strek.getAttribute('stroke-linecap')).toBe('square')
  })

  it('klipper det som går utenfor arket, og bare det', () => {
    const liste = new Tegneliste()
    liste.fyll(2, [FLYTT, -2000, -2000, LINJE, 2000, -2000, LINJE, 2000, 2000, LUKK])
    liste.strek(1, [FLYTT, 0, 30, LINJE, 5, 30], 0.35, ENDE_BUTT, HJØRNE_RUNDT)
    const svg = les(skrivSvg(liste, [LILLA, HVIT], SIDE))
    expect([...svg.querySelectorAll('svg > g')].map((g) => g.getAttribute('clip-path'))).toEqual(['url(#ark)', null])
    expect(svg.querySelector('clipPath#ark path')!.getAttribute('d')).toBe('M0,50 L100,50 L100,0 L0,0')
  })
})
