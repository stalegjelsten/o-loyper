import { describe, expect, it } from 'vitest'
import {
  CSS_MM_PER_PIKSEL,
  anslå,
  diagonalTommer,
  fraDiagonal,
  pikselmål,
  skjermnøkkel,
  zoomForEnTilEn,
} from './ektestorrelse'

const macbookAir = { bredde: 1470, høyde: 956, dpr: 2 }

describe('skjermnøkkel', () => {
  it('bruker enhetspiksler med lengste side først', () => {
    expect(skjermnøkkel(macbookAir)).toBe('2940x1912')
    expect(skjermnøkkel({ bredde: 393, høyde: 852, dpr: 3 })).toBe('2556x1179')
  })

  it('står fast når nettleseren zoomes', () => {
    // Chrome på 110 %: færre og større CSS-piksler, høyere dpr.
    expect(skjermnøkkel({ bredde: 1336.36, høyde: 869.09, dpr: 2.2 })).toBe('2940x1912')
  })
})

describe('anslå', () => {
  it('kjenner igjen en MacBook Air', () => {
    const m = anslå(macbookAir)
    expect(m.kilde).toBe('kjent')
    // 13,6" over 2940×1912 enhetspiksler: om lag 0,1 mm per enhetspiksel, 0,2 mm per CSS-piksel.
    expect(m.mmPerPiksel).toBeCloseTo(0.197, 3)
  })

  it('faller tilbake på CSS-standarden', () => {
    expect(anslå({ bredde: 1920, høyde: 1080, dpr: 1 })).toEqual({
      mmPerPiksel: CSS_MM_PER_PIKSEL,
      kilde: 'css',
    })
  })
})

describe('kalibrering', () => {
  it('går foran anslaget og følger zoomen i nettleseren', () => {
    const k = { '2940x1912': 0.1 }
    expect(pikselmål(macbookAir, k)).toEqual({ mmPerPiksel: 0.2, kilde: 'kalibrert' })
    expect(pikselmål({ bredde: 1336.36, høyde: 869.09, dpr: 2.2 }, k).mmPerPiksel).toBeCloseTo(0.22)
  })

  it('regner diagonalen begge veier', () => {
    const mm = fraDiagonal(24, { bredde: 1920, høyde: 1080, dpr: 1 })
    expect(mm).toBeCloseTo(0.2767, 3)
    expect(diagonalTommer(mm, { bredde: 1920, høyde: 1080, dpr: 1 })).toBeCloseTo(24)
  })
})

describe('zoomForEnTilEn', () => {
  it('gir zoomen der en piksel dekker like mye terreng som på arket', () => {
    // 1:10 000 og 0,25 mm per piksel: 2,5 m per piksel.
    expect(
      zoomForEnTilEn({ zoom: 15, meterPerPiksel: 5, mmPerPiksel: 0.25, målestokk: 10000 }),
    ).toBeCloseTo(16)
    expect(
      zoomForEnTilEn({ zoom: 15, meterPerPiksel: 2.5, mmPerPiksel: 0.25, målestokk: 10000 }),
    ).toBeCloseTo(15)
  })

  it('gir ingenting uten målestokk', () => {
    expect(
      zoomForEnTilEn({ zoom: 15, meterPerPiksel: NaN, mmPerPiksel: 0.25, målestokk: 10000 }),
    ).toBeNull()
  })
})
