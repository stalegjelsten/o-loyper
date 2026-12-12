import { describe, expect, it } from 'vitest'
import { nedskalerMedStreker, utsnittsområde } from './klokkebildeTegner'

type Rgb = [number, number, number]

/** Et bilde der `farge(x, y)` gir fargen på hver piksel. */
function bilde(bredde: number, høyde: number, farge: (x: number, y: number) => Rgb) {
  const p = new Uint8ClampedArray(bredde * høyde * 4)
  for (let y = 0; y < høyde; y++) {
    for (let x = 0; x < bredde; x++) {
      const [r, g, b] = farge(x, y)
      p.set([r, g, b, 255], (y * bredde + x) * 4)
    }
  }
  return p
}

const piksel = (p: Uint8ClampedArray, bredde: number, x: number, y: number): Rgb => {
  const i = (y * bredde + x) * 4
  return [p[i]!, p[i + 1]!, p[i + 2]!]
}

const GRØNN: Rgb = [139, 211, 94]
const MYRBLÅ: Rgb = [0, 160, 230]
const GUL: Rgb = [255, 186, 54]
const SVART: Rgb = [0, 0, 0]
const HVIT: Rgb = [255, 255, 255]

describe('nedskalerMedStreker', () => {
  it('halverer størrelsen', () => {
    const ut = nedskalerMedStreker(bilde(8, 6, () => GRØNN), 8, 6)
    expect(ut.bredde).toBe(4)
    expect(ut.høyde).toBe(3)
    expect(ut.rgba.length).toBe(4 * 3 * 4)
  })

  it('lar en ensfarget flate være', () => {
    const ut = nedskalerMedStreker(bilde(4, 4, () => GRØNN), 4, 4)
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) expect(piksel(ut.rgba, 2, x, y)).toEqual(GRØNN)
  })

  it('beholder en myrstrek på én delpiksel i et grønt felt', () => {
    // Strek i kolonne 1: dekker bare halve ruta i x = 0.
    const ut = nedskalerMedStreker(bilde(4, 4, (x) => (x === 1 ? MYRBLÅ : GRØNN)), 4, 4)
    expect(piksel(ut.rgba, 2, 0, 0)).toEqual(MYRBLÅ)
    expect(piksel(ut.rgba, 2, 0, 1)).toEqual(MYRBLÅ)
    expect(piksel(ut.rgba, 2, 1, 0)).toEqual(GRØNN)
  })

  it('beholder et svart punkt på én delpiksel i gult', () => {
    const ut = nedskalerMedStreker(bilde(2, 2, (x, y) => (x === 1 && y === 1 ? SVART : GUL)), 2, 2)
    expect(piksel(ut.rgba, 1, 0, 0)).toEqual(SVART)
  })

  it('lar ikke et lyst hull spise en mørk flate', () => {
    const ut = nedskalerMedStreker(bilde(2, 2, (x, y) => (x === 0 && y === 0 ? HVIT : SVART)), 2, 2)
    // Snittet: tre svarte og én hvit.
    expect(piksel(ut.rgba, 1, 0, 0)).toEqual([64, 64, 64])
  })

  it('tar snittet når forskjellen bare er kantutjevning', () => {
    const lysere: Rgb = [GRØNN[0] + 20, GRØNN[1] + 20, GRØNN[2] + 20]
    const ut = nedskalerMedStreker(bilde(2, 2, (x) => (x === 0 ? lysere : GRØNN)), 2, 2)
    expect(piksel(ut.rgba, 1, 0, 0)).toEqual([149, 221, 104])
  })

  it('gir full dekkevne', () => {
    const ut = nedskalerMedStreker(bilde(2, 2, () => GUL), 2, 2)
    expect(ut.rgba[3]).toBe(255)
  })
})

describe('utsnittsområde', () => {
  it('regner pikselhjørnet om til kartmillimeter', () => {
    const flate = {
      område: { minX: 100, maxX: 500, minY: -200, maxY: 300 },
      skala: 2,
      bredde: 800,
      høyde: 1000,
      side: 280,
    }
    expect(utsnittsområde(flate, { x: 40, y: 60 })).toEqual({ minX: 120, maxX: 260, minY: 130, maxY: 270 })
  })
})
