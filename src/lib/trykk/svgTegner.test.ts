import { describe, expect, it } from 'vitest'
import { RETNINGER, symbolSvg, symbolerFor } from '../iofSymbols'
import { FLYTT, KURVE, LINJE, LUKK, omriss } from './bane'
import { tegnSvg } from './svgTegner'
import type { Fyll, Strek, Tekst } from './tegneliste'
import { ENDE_BUTT, ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT, Tegneliste } from './tegneliste'

const SVART = 1
const HVIT = 2

/** Tegner med origo i (10, 50) og ti SVG-enheter per millimeter. */
function tegn(svg: string) {
  const liste = new Tegneliste()
  const advarsler = new Set<string>()
  tegnSvg(svg, { liste, svart: SVART, hvit: HVIT, x: 10, y: 50, skala: 0.1, advarsler })
  return {
    svart: liste.lag.get(SVART) ?? [],
    hvit: liste.lag.get(HVIT) ?? [],
    advarsler: [...advarsler],
  }
}

describe('tegnSvg', () => {
  it('snur y-aksen: nedover i SVG er sørover i kartet', () => {
    const { svart } = tegn('<line x1="0" y1="0" x2="100" y2="50" stroke="#000" stroke-width="5"/>')
    expect(svart).toEqual([
      { t: 'strek', bane: [FLYTT, 10, 50, LINJE, 20, 45], bredde: 0.5, ende: ENDE_BUTT, hjørne: HJØRNE_GJÆRET },
    ])
  })

  it('fyller et rektangel med hvitt og tegner kanten i svart', () => {
    const { svart, hvit } = tegn('<rect x="0" y="0" width="80" height="20" fill="#fff" stroke="#000" stroke-width="6"/>')
    const bane = [FLYTT, 10, 50, LINJE, 18, 50, LINJE, 18, 48, LINJE, 10, 48, LUKK]
    expect(hvit).toEqual([{ t: 'fyll', bane, jevnOdde: false }])
    expect(svart[0]).toMatchObject({ t: 'strek', bane })
    expect((svart[0] as Strek).bredde).toBeCloseTo(0.6)
  })

  it('fyller med svart når fyllet er currentColor, og ikke når det er none', () => {
    const fylt = tegn('<circle cx="50" cy="50" r="6" fill="currentColor" stroke="currentColor" stroke-width="0"/>')
    expect(fylt.svart).toHaveLength(1)
    expect(fylt.svart[0]!.t).toBe('fyll')
    const åpen = tegn('<circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" stroke-width="6"/>')
    expect(åpen.svart).toHaveLength(1)
    expect(omriss((åpen.svart[0] as Strek).bane)).toEqual({ minX: 12, minY: 42, maxX: 18, maxY: 48 })
  })

  it('leser baner med kurver, og runde ender og hjørner', () => {
    const { svart } = tegn(
      '<path d="M22 82 L43 46 C46 41 54 41 57 46 L78 82" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    )
    const strek = svart[0] as Strek
    expect(strek).toMatchObject({ ende: ENDE_RUND, hjørne: HJØRNE_RUNDT })
    expect(strek.bane.filter((v, i) => i === 6 && v === KURVE)).toHaveLength(1)
    expect(strek.bane.slice(0, 3)).toEqual([FLYTT, 12.2, 41.8])
  })

  it('gjør en bue om til kurver som ender i riktig punkt', () => {
    // En halvsirkel med radius 10 fra (0, 0) til (20, 0).
    const { svart } = tegn('<path d="M0 0 A10 10 0 0 1 20 0" fill="none" stroke="#000" stroke-width="1"/>')
    const bane = (svart[0] as Strek).bane
    expect(bane.at(-2)!).toBeCloseTo(12)
    expect(bane.at(-1)!).toBeCloseTo(50)
    // Med klokka i SVG fra vest til øst går over toppen — nordover i kartet.
    expect(omriss(bane).maxY).toBeCloseTo(51)
  })

  it('flytter og dreier grupper, også inni hverandre', () => {
    const { svart } = tegn(
      '<g transform="translate(100 0)"><g transform="rotate(90 50 50)">' +
        '<line x1="50" y1="50" x2="50" y2="0" stroke="#000" stroke-width="1"/></g>' +
        '<line x1="0" y1="0" x2="10" y2="0" stroke="#000" stroke-width="1"/></g>' +
        '<line x1="0" y1="0" x2="10" y2="0" stroke="#000" stroke-width="1"/>',
    )
    const baner = svart.map((p) => (p as Strek).bane.map((v) => +v.toFixed(6)))
    // Streken opp fra midten peker mot øst etter en kvart omdreining med klokka.
    expect(baner[0]).toEqual([FLYTT, 25, 45, LINJE, 30, 45])
    expect(baner[1]).toEqual([FLYTT, 20, 50, LINJE, 21, 50])
    // Etter at gruppa er lukket, gjelder ikke flyttingen lenger.
    expect(baner[2]).toEqual([FLYTT, 10, 50, LINJE, 11, 50])
  })

  it('setter tekst på grunnlinja når SVG-en ber om midtstilt i høyden', () => {
    const { svart } = tegn(
      '<text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-size="40" font-weight="700">A &amp; B</text>',
    )
    const tekst = svart[0] as Tekst
    expect(tekst).toMatchObject({ linjer: ['A & B'], juster: 'midt', fet: true, x: 15 })
    expect(tekst.størrelse).toBeCloseTo(4)
    expect(tekst.y).toBeCloseTo(45 - 4 * 0.36)
  })

  it('stipler en rett linje', () => {
    const { svart } = tegn('<line x1="0" y1="0" x2="100" y2="0" stroke="#000" stroke-width="5" stroke-dasharray="26 14"/>')
    const bane = (svart[0] as Strek).bane
    expect(bane).toHaveLength(18)
    expect(bane.slice(6, 12).map((v) => +v.toFixed(6))).toEqual([FLYTT, 14, 50, LINJE, 16.6, 50])
  })

  it('sier fra om elementer den ikke kan tegne', () => {
    expect(tegn('<image href="x.png"/>').advarsler).toHaveLength(1)
  })

  it('tegner alle IOF-symbolene appen har, uten advarsler', () => {
    for (const boks of ['C', 'D', 'E', 'F', 'G', 'H'] as const) {
      for (const kode of symbolerFor(boks)) {
        const koder = kode === '12.12' ? RETNINGER.map((r) => `12.12${r}`) : [kode]
        for (const full of koder) {
          const svg = symbolSvg(boks, full)
          expect(svg, `${boks}:${full}`).toBeTruthy()
          const { svart, advarsler } = tegn(svg!)
          expect(advarsler, `${boks}:${full}`).toEqual([])
          expect(svart.length, `${boks}:${full}`).toBeGreaterThan(0)
          for (const p of svart as (Strek | Fyll)[]) {
            for (const v of p.bane) expect(Number.isFinite(v), `${boks}:${full}`).toBe(true)
          }
        }
      }
    }
  })
})
