import { describe, expect, it } from 'vitest'
import {
  KARTFORMER,
  MINSTE_KARTFORM,
  boksMedGrep,
  enhetsring,
  formIRuta,
  hullMedMål,
  hullMedStørrelse,
  kartformstørrelse,
  mykRing,
  størrelsesknotter,
} from './kartform'
import { boks, hvittUtenfor, nøkkelhull } from './layoutverktoy'

const RUTE = { minX: 10, minY: 20, maxX: 50, maxY: 40 }
const YTRE = { minX: -100, minY: -100, maxX: 200, maxY: 200 }

describe('kartformer', () => {
  it('har ferdige former som fyller enhetsruta', () => {
    expect(KARTFORMER.map((f) => f.form)).toEqual(['juletre', 'hjerte', 'stjerne', 'oval'])
    for (const f of KARTFORMER) {
      const b = boks(f.ring)
      expect(b.minX).toBeCloseTo(0)
      expect(b.minY).toBeCloseTo(0)
      expect(b.maxX).toBeCloseTo(1)
      expect(b.maxY).toBeCloseTo(1)
    }
  })

  it('legger formen ut så den fyller ruta', () => {
    const form = formIRuta(KARTFORMER[0]!.ring, RUTE)
    expect(boks(form)).toEqual(RUTE)
  })

  it('gir ingen ring av en form uten utstrekning', () => {
    expect(enhetsring([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }])).toEqual([])
  })
})

describe('størrelsen på en kartform', () => {
  it('har knotter i hjørnene og midt på kantene', () => {
    const k = størrelsesknotter(RUTE)
    expect(k).toHaveLength(8)
    expect(k.find((x) => x.grep === 'nø')!.punkt).toEqual({ x: 50, y: 40 })
    expect(k.find((x) => x.grep === 'v')!.punkt).toEqual({ x: 10, y: 30 })
  })

  it('endrer bare bredden når en sidekant dras', () => {
    expect(boksMedGrep(RUTE, 'ø', { x: 70, y: 0 })).toEqual({ ...RUTE, maxX: 70 })
    expect(boksMedGrep(RUTE, 'v', { x: 0, y: 99 })).toEqual({ ...RUTE, minX: 0 })
  })

  it('endrer bare høyden når toppen eller bunnen dras', () => {
    expect(boksMedGrep(RUTE, 'n', { x: 0, y: 60 })).toEqual({ ...RUTE, maxY: 60 })
    expect(boksMedGrep(RUTE, 's', { x: 0, y: 10 })).toEqual({ ...RUTE, minY: 10 })
  })

  it('beholder forholdet når et hjørne dras, og lar motsatt hjørne stå', () => {
    const b = boksMedGrep(RUTE, 'nø', { x: 90, y: 41 })
    expect(b.minX).toBe(10)
    expect(b.minY).toBe(20)
    expect(b.maxX).toBe(90)
    expect((b.maxX - b.minX) / (b.maxY - b.minY)).toBeCloseTo(2)
  })

  it('lar hjørnet gå fritt med Shift', () => {
    expect(boksMedGrep(RUTE, 'sv', { x: 0, y: 0 }, true)).toEqual({ minX: 0, minY: 0, maxX: 50, maxY: 40 })
  })

  it('blir aldri vrengt eller mindre enn minstemålet', () => {
    const b = boksMedGrep(RUTE, 'ø', { x: -500, y: 0 })
    expect(b.maxX - b.minX).toBe(MINSTE_KARTFORM)
    expect(b.minX).toBe(10)
    const h = boksMedGrep(RUTE, 'nø', { x: -500, y: -500 })
    expect(h.maxX - h.minX).toBeGreaterThanOrEqual(MINSTE_KARTFORM)
    expect(h.maxY - h.minY).toBeGreaterThanOrEqual(MINSTE_KARTFORM)
  })

  it('strekker hullet i det hvite feltet og lar ytterkanten stå', () => {
    const felt = hvittUtenfor(formIRuta(KARTFORMER[1]!.ring, RUTE), YTRE)
    const ny = hullMedStørrelse(felt, 'ø', { x: 90, y: 0 })
    const delt = nøkkelhull(ny)!
    expect(boks(delt.ytre)).toEqual(YTRE)
    const b = boks(delt.indre)
    expect(b.minX).toBeCloseTo(10)
    expect(b.maxX).toBeCloseTo(90)
    expect(b.minY).toBeCloseTo(20)
    expect(b.maxY).toBeCloseTo(40)
    expect(delt.indre).toHaveLength(KARTFORMER[1]!.ring.length)
  })

  it('setter bredde og høyde om midten av formen', () => {
    const felt = hvittUtenfor(formIRuta(KARTFORMER[3]!.ring, RUTE), YTRE)
    expect(kartformstørrelse(felt)!.bredde).toBeCloseTo(40)
    const ny = hullMedMål(felt, 20, 30)
    const b = boks(nøkkelhull(ny)!.indre)
    expect(b.minX).toBeCloseTo(20)
    expect(b.maxX).toBeCloseTo(40)
    expect(b.minY).toBeCloseTo(15)
    expect(b.maxY).toBeCloseTo(45)
  })

  it('rører ikke et hvitt felt uten hull', () => {
    const flate = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]
    expect(hullMedStørrelse(flate, 'ø', { x: 50, y: 0 })).toBe(flate)
    expect(kartformstørrelse(flate)).toBeNull()
  })
})

describe('myke kanter', () => {
  it('går gjennom punktene som er satt', () => {
    const punkter = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]
    const myk = mykRing(punkter, 4)
    expect(myk).toHaveLength(16)
    for (const p of punkter) expect(myk.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)).toBe(true)
  })

  it('kan fortsatt leses som hullet i et hvitt felt', () => {
    const myk = mykRing([{ x: 0, y: 0 }, { x: 30, y: 5 }, { x: 20, y: 30 }])
    const delt = nøkkelhull(hvittUtenfor(myk, YTRE))!
    expect(delt.indre).toHaveLength(myk.length)
  })
})
