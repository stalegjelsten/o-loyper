import { describe, expect, it } from 'vitest'
import { haversineM, mmToSynth, type MapCrs } from './geo'
import {
  arealMidtpunkt,
  arealMm,
  avstandMm,
  avstandSynth,
  formaterAreal,
  formaterMeter,
  harMålestokk,
  linjeTekst,
  måling,
  målestokkLinje,
  omkretsMm,
} from './maling'

/** Et georeferert kart i UTM 32, med grivasjon. */
const utm: MapCrs = {
  easting: 450000,
  northing: 6470000,
  scale: 10000,
  code: 25832,
  grivation: 4,
}
/** Et kart uten georeferanse: lokalt system i origo. */
const lokalt: MapCrs = { easting: 0, northing: 0, scale: 15000, code: 0 }

describe('avstandMm', () => {
  it('ganger kartmillimeter med målestokken', () => {
    // 10 cm på et 1:10 000-kart er en kilometer.
    expect(avstandMm({ x: 0, y: 0 }, { x: 100, y: 0 }, utm)).toBeCloseTo(1000, 6)
    // 3-4-5: 50 mm på 1:15 000 er 750 m.
    expect(avstandMm({ x: 10, y: 10 }, { x: 40, y: 50 }, lokalt)).toBeCloseTo(750, 6)
  })

  it('påvirkes ikke av grivasjonen', () => {
    const uten = { ...utm, grivation: 0 }
    const a = { x: -30, y: 12 }
    const b = { x: 55, y: -40 }
    expect(avstandMm(a, b, utm)).toBeCloseTo(avstandMm(a, b, uten), 6)
  })

  it('gir NaN når kartet mangler målestokk', () => {
    expect(avstandMm({ x: 0, y: 0 }, { x: 1, y: 0 }, { ...lokalt, scale: 0 })).toBeNaN()
    expect(avstandMm({ x: 0, y: 0 }, { x: 1, y: 0 }, { ...lokalt, scale: NaN })).toBeNaN()
    expect(harMålestokk({ ...lokalt, scale: 0 })).toBe(false)
    expect(harMålestokk(lokalt)).toBe(true)
  })
})

describe('avstandSynth', () => {
  it('gir kartets meter for steder i det syntetiske rommet', () => {
    const a = { x: 12, y: 34 }
    const b = { x: 72, y: -46 }
    const sa = mmToSynth(a.x, a.y, utm)
    const sb = mmToSynth(b.x, b.y, utm)
    // 100 mm på 1:10 000.
    expect(avstandSynth(sa, sb, utm)).toBeCloseTo(1000, 6)
    expect(avstandSynth(sa, sb, utm)).toBeCloseTo(avstandMm(a, b, utm), 6)
  })

  it('treffer der haversine bommer', () => {
    // Rett nordover en kilometer i kartet. Kula i haversine har en annen
    // meter per grad enn det syntetiske rommet, og bommer med over fem meter.
    const sa = mmToSynth(0, 0, lokalt)
    const sb = mmToSynth(0, 1000 / 15, lokalt)
    expect(avstandSynth(sa, sb, lokalt)).toBeCloseTo(1000, 6)
    const feil = haversineM(sa[1], sa[0], sb[1], sb[0])
    expect(Math.abs(feil - 1000)).toBeGreaterThan(5)
  })
})

describe('måling', () => {
  it('gir hver etappe og summen', () => {
    const { etapper, sum } = måling(
      [
        { x: 0, y: 0 },
        { x: 30, y: 40 },
        { x: 30, y: 0 },
      ],
      { ...lokalt, scale: 10000 },
    )
    expect(etapper).toHaveLength(2)
    expect(etapper[0]).toBeCloseTo(500, 6)
    expect(etapper[1]).toBeCloseTo(400, 6)
    expect(sum).toBeCloseTo(900, 6)
  })

  it('er tom med færre enn to punkter', () => {
    expect(måling([], lokalt)).toEqual({ etapper: [], sum: 0 })
    expect(måling([{ x: 1, y: 1 }], lokalt)).toEqual({ etapper: [], sum: 0 })
  })
})

describe('formaterMeter', () => {
  it('runder til hele meter med tusenskille', () => {
    expect(formaterMeter(47.6)).toBe('48 m')
    expect(formaterMeter(1250.2)).toBe('1 250 m')
    expect(formaterMeter(1234567)).toBe('1 234 567 m')
    expect(formaterMeter(NaN)).toBe('– m')
  })
})

describe('målestokkLinje', () => {
  it('velger den lengste runde avstanden som får plass', () => {
    // 2 m per piksel og 100 px gir 200 m.
    expect(målestokkLinje(2, 100)).toEqual({ meter: 200, piksler: 100 })
    // 3 m per piksel og 100 px er 300 m: 200 m får plass, 500 gjør ikke.
    const l = målestokkLinje(3, 100)!
    expect(l.meter).toBe(200)
    expect(l.piksler).toBeCloseTo(66.67, 1)
    expect(målestokkLinje(0.07, 100)!.meter).toBe(5)
    expect(målestokkLinje(0.004, 100)!.meter).toBeCloseTo(0.2, 9)
  })

  it('gir null uten meter å vise', () => {
    expect(målestokkLinje(NaN, 100)).toBeNull()
    expect(målestokkLinje(0, 100)).toBeNull()
    expect(målestokkLinje(1, 0)).toBeNull()
  })
})

describe('linjeTekst', () => {
  it('skriver kilometer fra tusen meter', () => {
    expect(linjeTekst(500)).toBe('500 m')
    expect(linjeTekst(2000)).toBe('2 km')
    expect(linjeTekst(0.5)).toBe('0,5 m')
  })
})

describe('arealMm og omkretsMm', () => {
  it('regner areal i m² og omkrets i m for et kvadrat', () => {
    // 10 × 10 mm på 1:10 000 = 100 × 100 m = 10 000 m² (1 ha), omkrets 400 m.
    const kvadrat = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(arealMm(kvadrat, utm)).toBeCloseTo(10_000, 3)
    expect(omkretsMm(kvadrat, utm)).toBeCloseTo(400, 3)
  })

  it('gir 0 for færre enn tre punkter og NaN uten målestokk', () => {
    expect(arealMm([], utm)).toBe(0)
    expect(arealMm([{ x: 0, y: 0 }, { x: 10, y: 0 }], utm)).toBe(0)
    expect(arealMm([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], { ...lokalt, scale: 0 })).toBeNaN()
  })

  it('finner tyngdepunktet i en mangekant', () => {
    const midt = arealMidtpunkt([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 20 },
      { x: 0, y: 20 },
    ])
    expect(midt).toEqual({ x: 5, y: 10 })
    expect(arealMidtpunkt([])).toBeNull()
  })
})

describe('formaterAreal', () => {
  it('velger m², ha og km² etter størrelsen', () => {
    expect(formaterAreal(450.4)).toBe('450\u00a0m²')
    expect(formaterAreal(3250)).toBe('3\u00a0250\u00a0m²')
    expect(formaterAreal(10_000)).toBe('1,00\u00a0ha')
    expect(formaterAreal(24_500)).toBe('2,45\u00a0ha')
    expect(formaterAreal(1_350_000)).toBe('1,35\u00a0km²')
    expect(formaterAreal(NaN)).toBe('–\u00a0m²')
  })
})
