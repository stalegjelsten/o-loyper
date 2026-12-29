import { describe, expect, it } from 'vitest'
import { TESTMERKE } from '../test/godkjenningsmerke'
import { harÅrfelt, merkebreddeMm, merkeMedÅr } from './godkjenningsmerke'
import { layoutPerLøype } from './ppenLayout'
import { lesSvg, svgData, svgTekst } from './svgVektor'
import type { Paatrykk } from './kartnorm'
import { fraKartobjekter, lesKartoppsett, skrivKartoppsett, tilKartobjekter } from './kartoppsett'
import type { EventData, Kartobjekt } from './types'

const linjer = (data: string) => lesSvg(svgTekst(data)).tekster.map((t) => t.tekst)

describe('godkjenningsmerket', () => {
  it('får året satt inn, og er uten når det mangler', () => {
    expect(harÅrfelt(TESTMERKE)).toBe(true)
    expect(linjer(merkeMedÅr(TESTMERKE, '2024'))).toEqual(['Godkjent', 'Heimby', 'o-krets 2024'])
    expect(linjer(merkeMedÅr(TESTMERKE, ' '))).toEqual(['Godkjent', 'Heimby', 'o-krets'])
    expect(svgTekst(merkeMedÅr(TESTMERKE, '<$&>'))).toContain('o-krets &lt;$&amp;&gt;')
  })

  it('kjenner igjen {år} skrevet på andre måter, og lar en SVG uten stå', () => {
    for (const å of ['a\u030a', '&#229;', '&#xE5;', 'å']) {
      expect(svgTekst(merkeMedÅr(svgData(`<svg><text>{${å}r}</text></svg>`), '2024'))).toBe('<svg><text>2024</text></svg>')
    }
    const uten = svgData('<svg><text>o-krets</text></svg>')
    expect(harÅrfelt(uten)).toBe(false)
    expect(merkeMedÅr(uten, '2024')).toBe(uten)
  })

  it('legges ut i bredden SVG-en sier', () => {
    expect(merkebreddeMm(TESTMERKE)).toBe(12)
    expect(merkebreddeMm(svgData('<svg width="1.3cm"/>'))).toBe(13)
    expect(merkebreddeMm(svgData('<svg width="300" stroke-width="2mm"/>'))).toBe(15)
  })

  it('leser plassen, dreiningen og størrelsen på teksten', () => {
    const { tekster, utelatt } = lesSvg(svgTekst(TESTMERKE))
    expect(utelatt).toEqual(['text'])
    expect(tekster[0]).toMatchObject({ x: 2, y: 9, størrelse: 2, farge: '#009fe3', juster: 'venstre' })
    expect(tekster[0]!.vinkel).toBeCloseTo(-Math.PI / 2)
    expect(tekster[2]).toMatchObject({ x: 1, y: 14.5 })
  })

  it('er fortsatt et godkjenningsmerke i en arkmal', () => {
    const merke: Kartobjekt = {
      id: '1', art: 'bilde', punkter: [{ x: 10, y: 90 }, { x: 22, y: 74 }], tekst: 'Merke',
      bilde: { format: 'svg', data: TESTMERKE }, godkjenningsmerke: 'Heimby o-krets', farge: '1,0,0,0',
    }
    const ramme = { ark: { minX: 0, minY: 0, maxX: 210, maxY: 297 }, tilKartMm: 1 }
    const mal = lesKartoppsett(skrivKartoppsett(fraKartobjekter([merke], ramme, 'Mal')))
    expect(tilKartobjekter(mal, ramme)[0]).toMatchObject({
      godkjenningsmerke: 'Heimby o-krets', farge: '1,0,0,0', bilde: { data: TESTMERKE },
    })
  })

  it('blir et vanlig bilde med året til Purple Pen, og er borte når kartet ikke er godkjent', () => {
    const event = {
      title: 'Løp', mapFile: 'k.ocd', mapScale: 10000, controls: [], courses: [],
      objekter: [
        {
          id: '1', art: 'bilde', punkter: [{ x: 0, y: 0 }, { x: 12, y: -16 }], tekst: 'Merke',
          bilde: { format: 'svg', data: TESTMERKE }, godkjenningsmerke: 'Heimby o-krets', farge: '1,0,0,0',
        },
      ],
    } as unknown as EventData
    const paatrykk: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }
    const [o] = layoutPerLøype(event, { paatrykk, kartinfo: { godkjent: true, godkjentÅr: '2024' } }).objekter!
    expect(o!.godkjenningsmerke).toBeUndefined()
    expect(linjer(o!.bilde!.data)).toContain('o-krets 2024')
    expect(layoutPerLøype(event, { paatrykk, kartinfo: {} }).objekter).toEqual([])
  })
})
