import { describe, expect, it } from 'vitest'
import { TESTPROFIL } from '../test/klubbprofil'
import { skråbåndmaler } from './arkmalSkrabaand'
import { fyllinje } from './fyltflate'
import { skrivKartoppsett, lesKartoppsett, tilKartobjekter, type Arkramme } from './kartoppsett'
import { hexTilFarge } from './layoutverktoy'
import { klubbnordpil } from './nordpil'
import { tekstoppsett } from './tekstoppsett'
import { NOTO, skriftbane, skriftbredde, skriftSvg } from './trykk/skrifter'
import { FLYTT } from './trykk/bane'
import { medToppfeltbredde, toppfeltbredde } from './toppfelt'

const MALER = skråbåndmaler(TESTPROFIL)
const FARGER = TESTPROFIL.farger.map(hexTilFarge)

describe('arkmalene med skråbånd', () => {
  it('får navnet, fargene, merket og nordpila av klubbprofilen', () => {
    expect(MALER.map((m) => m.navn)).toEqual([
      'HOK skråbånd A4 stående',
      'HOK skråbånd A4 liggende',
      'HOK skråbånd A3 stående',
      'HOK skråbånd A3 liggende',
      'HOK skråbånd felt (flere løyper per ark)',
      'HOK skråbånd kartbytte (to kart på ett ark)',
    ])
    for (const m of MALER) {
      const flater = new Set(m.objekter.filter((o) => o.art === 'flate' && o.farge !== '0,0,0,0').map((o) => o.farge))
      expect([...flater].sort()).toEqual([...FARGER].sort())
      expect(m.objekter.filter((o) => o.art === 'bilde').map((o) => o.tekst)).toEqual(['HOK logo.svg', 'Nordpil'])
    }
  })

  it('er svarte og grå uten profil, uten merke og uten klubbnavn', () => {
    for (const m of skråbåndmaler(null)) {
      expect(m.navn).toMatch(/^Skråbånd /)
      expect(m.objekter.filter((o) => o.art === 'bilde').map((o) => o.tekst)).toEqual(['Nordpil'])
      for (const o of m.objekter.filter((x) => x.art === 'flate')) expect(o.farge).toMatch(/^0,0,0,/)
    }
  })

  it('har kartnavnet, året og målestokken i feltet, og ikke løypenavnet', () => {
    for (const m of MALER.slice(0, 5)) {
      const tekster = m.objekter.filter((o) => o.art === 'tekst').map((o) => o.tekst)
      expect(tekster).toContain('$(MapName)')
      expect(tekster).toContain('$(MapPublished) · $(MapScale)')
      expect(tekster.join()).not.toContain('CourseName')
    }
  })

  it('har ei ramme rundt kartet i de to fargene, utenfor postbeskrivelsen', () => {
    for (const m of MALER) {
      const linjer = m.objekter.filter((o) => o.art === 'linje')
      expect(linjer.map((o) => o.farge)).toEqual(FARGER)
      const kant = linjer[0]!.punkter[0]!.x - linjer[0]!.linje!.bredde / 2
      const beskrivelse = m.objekter.filter((o) => o.art === 'beskrivelse').at(-1)!
      expect(beskrivelse.punkter[0]!.x + 48).toBeCloseTo(kant, 1)
    }
  })

  it('lar bredden på feltet endres, med båndene, pila og teksten etter', () => {
    const k = 0.75
    const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: 210 * k, maxY: 297 * k }, tilKartMm: k }
    const før = tilKartobjekter(MALER[0]!, ramme).map((o, i) => ({ ...o, id: String(i) }))
    expect(toppfeltbredde(før, () => k)).toBe(48.8)
    const etter = medToppfeltbredde(før, 68.8, () => k)
    expect(toppfeltbredde(etter, () => k)).toBe(68.8)
    const x = (os: typeof før, i: number) => os[i]!.punkter.map((p) => p.x)
    før.forEach((o, i) => {
      const flytt = x(etter, i).map((v, j) => Math.round((v - x(før, i)[j]!) / k))
      if (o.art === 'bilde' && o.tekst === 'Nordpil') expect(flytt).toEqual([-20, -20])
      else if (o.tekst === '$(EventTitle)') expect(flytt).toEqual([0, -20])
      else if (o.tekst === '$(MapName)') expect(flytt).toEqual([-20, 0])
      else if (!o.toppfelt) expect(flytt.every((v) => v === 0)).toBe(true)
    })
    expect(toppfeltbredde([], () => 1)).toBeNull()
  })

  it('kan lagres og leses igjen', () => {
    for (const m of MALER) expect(lesKartoppsett(skrivKartoppsett(m))).toEqual(m)
  })

  it('holder feltmalen innenfor et A6-felt, uten at teksten snur', () => {
    const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: 105, maxY: 148.5 }, tilKartMm: 1 }
    for (const o of tilKartobjekter(MALER[4]!, ramme).filter((x) => x.art !== 'whiteout')) {
      for (const p of o.punkter) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(105)
      }
      if (o.art === 'tekst') expect(o.punkter[1]!.x).toBeGreaterThan(o.punkter[0]!.x)
    }
  })

  it('tegner nordpila i de to fargene, uten tekst som trenger en font', () => {
    const svg = atob(klubbnordpil(TESTPROFIL).data)
    for (const f of TESTPROFIL.farger) expect(svg).toContain(f)
    expect(svg).not.toContain('<text')
  })
})

describe('teksten i malene', () => {
  const o = { tekst: 'x', krymp: true, skrift: { navn: NOTO, fet: true, høyde: 5 } }

  it('krymper et langt navn til boksen, og lar et kort stå', () => {
    const boks = { bredde: 80, høyde: 9 }
    const kort = tekstoppsett(o, boks, 1, ['Cup'])
    const lang = tekstoppsett(o, boks, 1, ['Norgesmesterskapet i mellomdistanse for junior og senior'])
    expect(kort.størrelse).toBeCloseTo(5 / 0.72)
    expect(lang.størrelse).toBeLessThan(kort.størrelse)
    expect(lang.linjer[0]!.bredde).toBeCloseTo(80)
  })

  it('setter teksten til høyre i boksen', () => {
    const t = tekstoppsett({ ...o, juster: 'slutt' }, { bredde: 80, høyde: 9 }, 1, ['Cup'])
    expect(t.linjer[0]!.x + t.linjer[0]!.bredde).toBeCloseTo(80)
  })

  it('tegner Noto Sans som flater med æøå, og lar andre skrifter være', () => {
    const plass = { x: 0, y: 0, størrelse: 10 }
    for (const tegn of 'æøåÆØÅ–·') expect(skriftbane(tegn, { navn: NOTO }, plass)![0]).toBe(FLYTT)
    expect(skriftSvg('Åså', { navn: NOTO, fet: true }, plass)).toMatch(/^M.*Z$/)
    expect(skriftbredde('Åså', { navn: NOTO, fet: true })).toBeGreaterThan(skriftbredde('Åså', { navn: NOTO }))
    expect(skriftbane('A', { navn: 'Arial' }, plass)).toBeNull()
  })
})

describe('fyllinje', () => {
  const bånd = [{ x: 8, y: 18 }, { x: 17, y: 18 }, { x: 9, y: 0 }, { x: 0, y: 0 }]

  it('dekker et skrått bånd med tette streker innenfor det', () => {
    const linje = fyllinje(bånd, 0.5)
    const y = [...new Set(linje.map((p) => p.y))].sort((a, b) => a - b)
    for (let i = 1; i < y.length; i++) expect(y[i]! - y[i - 1]!).toBeLessThanOrEqual(0.5)
    for (const p of linje) {
      const venstre = (8 / 18) * p.y
      expect(p.x).toBeGreaterThanOrEqual(venstre)
      expect(p.x).toBeLessThanOrEqual(venstre + 9)
    }
  })

  it('gir bare omrisset av en flate som ikke er konveks', () => {
    const l = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 3 }, { x: 0, y: 10 }]
    expect(fyllinje(l, 0.5)).toEqual([...l, l[0]])
  })
})
