import { describe, expect, it } from 'vitest'
import { storFlate, storeUtsnitt } from './klokkebilder'
import { BILDE_PIKSLER, STOR_PIKSLER, bildehjørne, lagKartflate, mmTilPiksel } from './klokkekart'
import { erHvit, skjærUt, utsnittsområde } from './trykk/klokkebildeTegner'

describe('det store bildesettet', () => {
  it('dekker de samme kartmillimeterne som det vanlige, med flere piksler', () => {
    const poster = [
      { x: 10, y: 20 },
      { x: 43.7, y: 71.3 },
    ]
    const flate = lagKartflate(poster, 10)!
    const utsnitt = poster.map((p, i) => ({ id: `p${i}`, ...bildehjørne(mmTilPiksel(flate, p.x, p.y)) }))
    const stor = storFlate(flate)
    const store = storeUtsnitt(utsnitt)

    expect(stor.side).toBe(STOR_PIKSLER)
    expect(store.map((u) => u.id)).toEqual(['p0', 'p1'])
    for (let i = 0; i < utsnitt.length; i++) {
      const vanlig = utsnittsområde({ ...flate, side: BILDE_PIKSLER }, utsnitt[i]!)
      const stort = utsnittsområde(stor, store[i]!)
      for (const k of ['minX', 'maxX', 'minY', 'maxY'] as const) {
        expect(stort[k]).toBeCloseTo(vanlig[k], 9)
      }
    }
  })
})

describe('kartflisene skåret ut av en blokk', () => {
  it('gir hver flis sine piksler, og kjenner igjen en hvit flis', () => {
    // En blokk på 4 × 4 med fliser på 2: øvre venstre er hvit, resten svart.
    const side = 4
    const rgba = new Uint8ClampedArray(side * side * 4).fill(0)
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const o = (y * side + x) * 4
        const hvit = x < 2 && y < 2
        rgba.set(hvit ? [255, 255, 255, 255] : [0, 0, 0, 255], o)
      }
    }
    expect(erHvit(skjærUt(rgba, side, 2, 0, 0))).toBe(true)
    const nede = skjærUt(rgba, side, 2, 1, 1)
    expect(nede).toHaveLength(16)
    expect(erHvit(nede)).toBe(false)
    expect([...nede.subarray(0, 4)]).toEqual([0, 0, 0, 255])
  })
})
