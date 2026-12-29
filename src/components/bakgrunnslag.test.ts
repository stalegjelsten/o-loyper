import { describe, expect, it } from 'vitest'
import {
  STANDARD_BAKGRUNN_JUSTERING,
  bakgrunnMaling,
  klippFlisboks,
  skalert,
} from './bakgrunnslag'
import type { Georef } from '../lib/types'

describe('dekkevnen til kartlagene', () => {
  it('ganger tall, og setter en dekkevne der stilen ikke har noen', () => {
    expect(skalert(undefined, 0.6)).toBe(0.6)
    expect(skalert(0.5, 0.6)).toBeCloseTo(0.3)
  })

  it('pakker vanlige uttrykk inn i en gangeoperasjon', () => {
    const uttrykk = ['get', 'a']
    expect(skalert(uttrykk, 0.5)).toEqual(['*', uttrykk, 0.5])
    // Tilbake til full dekkevne gir uttrykket slik det sto.
    expect(skalert(uttrykk, 1)).toBe(uttrykk)
  })

  it('lar zoomuttrykk stå, for de må ligge øverst', () => {
    expect(skalert(['interpolate', ['linear'], ['zoom'], 10, 0, 14, 1], 0.5)).toBeNull()
  })
})

describe('klipping av bakgrunnsfliser til arbeidsområdet', () => {
  // 1:10 000-kart med origo ved (58°N, 8°Ø): 100 mm = 1000 m nord/øst.
  const georef: Georef = {
    kind: 'kalibrering',
    a: 10,
    b: 0,
    tx: 0,
    ty: 0,
    points: [{ x: 0, y: 0, lat: 58.0, lon: 8.0 }],
    rmseM: 0,
  }

  it('klipper et stort skjermutsnitt ned til arbeidsområdet', () => {
    const ut = klippFlisboks(
      { vest: 7.9, øst: 8.2, sør: 57.9, nord: 58.2 },
      { minX: 0, minY: 0, maxX: 100, maxY: 100 },
      georef,
    )
    expect(ut).not.toBeNull()
    expect(ut!.vest).toBeCloseTo(8.0, 4)
    expect(ut!.sør).toBeCloseTo(58.0, 4)
    expect(ut!.øst).toBeGreaterThan(8.01)
    expect(ut!.øst).toBeLessThan(8.03)
    expect(ut!.nord).toBeGreaterThan(58.005)
    expect(ut!.nord).toBeLessThan(58.015)
  })

  it('gir null når skjermen ligger helt utenfor arbeidsområdet', () => {
    const ut = klippFlisboks(
      { vest: 9.0, øst: 9.5, sør: 59.0, nord: 59.5 },
      { minX: 0, minY: 0, maxX: 100, maxY: 100 },
      georef,
    )
    expect(ut).toBeNull()
  })
})

describe('justering av bakgrunnskart', () => {
  it('gir nøytrale raster-egenskaper med standardverdiene', () => {
    expect(bakgrunnMaling(STANDARD_BAKGRUNN_JUSTERING)).toEqual({
      'raster-fade-duration': 0,
      'raster-opacity': 1,
      'raster-saturation': 0,
      'raster-contrast': 0,
      'raster-brightness-min': 0,
      'raster-brightness-max': 1,
    })
  })

  it('oversetter lysstyrke, metning, kontrast og dekkevne innenfor gyldige grenser', () => {
    const lysere = bakgrunnMaling({ dekkevne: 0.7, metning: -1, kontrast: 0.4, lysstyrke: 0.3 })
    expect(lysere['raster-opacity']).toBeCloseTo(0.7)
    expect(lysere['raster-saturation']).toBe(-1)
    expect(lysere['raster-contrast']).toBeCloseTo(0.4)
    expect(lysere['raster-brightness-min']).toBeCloseTo(0.3)
    expect(lysere['raster-brightness-max']).toBe(1)

    const mørkere = bakgrunnMaling({ dekkevne: 2, metning: 2, kontrast: -2, lysstyrke: -0.4 })
    expect(mørkere['raster-opacity']).toBe(1)
    expect(mørkere['raster-saturation']).toBe(1)
    expect(mørkere['raster-contrast']).toBe(-1)
    expect(mørkere['raster-brightness-min']).toBe(0)
    expect(mørkere['raster-brightness-max']).toBeCloseTo(0.6)
  })
})
