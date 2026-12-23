import { describe, expect, it } from 'vitest'
import {
  langsLinja,
  ocadRinger,
  ocadSymbolArt,
  skravur,
  symbolgeometri,
  type OcadKoordinat,
} from './kartsymboler'

describe('OCAD-symbolene kjennes igjen på navnet', () => {
  it('skiller kryssingspunkt, grenser og områder i ISOM 2017-settet', () => {
    expect(ocadSymbolArt('Crossing point', 'punkt')).toBe('kryssingspunkt')
    expect(ocadSymbolArt('Crossing point (Line)', 'linje')).toBe('kryssingsseksjon')
    expect(ocadSymbolArt('Crossing section', 'linje')).toBe('kryssingsseksjon')
    expect(ocadSymbolArt('Out-of-bounds boundary', 'linje')).toBe('forbudt-grense')
    expect(ocadSymbolArt('Out-of-bounds area', 'flate')).toBe('forbudt-område')
    expect(ocadSymbolArt('Out-of-bounds area, solid line', 'linje')).toBe('forbudt-grense')
    expect(ocadSymbolArt('Out-of-bounds route', 'punkt')).toBe('forbudt-rute')
    expect(ocadSymbolArt('Out-of-bounds route (Line)', 'linje')).toBe('forbudt-rute')
    expect(ocadSymbolArt('Dangerous area', 'flate')).toBe('farlig-område')
    expect(ocadSymbolArt('Temporary construction or closed', 'flate')).toBe('stengt-område')
    expect(ocadSymbolArt('First aid post', 'punkt')).toBe('førstehjelp')
    expect(ocadSymbolArt('Refreshment point', 'punkt')).toBe('drikke')
    expect(ocadSymbolArt('Parking', 'punkt')).toBe('parkering')
    expect(ocadSymbolArt('Parkering', 'punkt')).toBe('parkering')
    expect(ocadSymbolArt('Toilet', 'punkt')).toBe('toalett')
    expect(ocadSymbolArt('Information', 'punkt')).toBe('informasjon')
    expect(ocadSymbolArt('Map issue point', 'punkt')).toBe('kartutdeling')
  })

  it('tar «ukryssbar» som grense, ikke som kryssingspunkt', () => {
    expect(ocadSymbolArt('Uncrossable boundary', 'linje')).toBe('forbudt-grense')
  })

  it('leser norske navn', () => {
    expect(ocadSymbolArt('Forbudt område', 'flate')).toBe('forbudt-område')
    expect(ocadSymbolArt('Forbudt område, heltrukket kantl', 'linje')).toBe('forbudt-grense')
  })

  it('lar postene, linjene og merkingen være', () => {
    expect(ocadSymbolArt('Marked route', 'linje')).toBeUndefined()
    expect(ocadSymbolArt('Course line', 'linje')).toBeUndefined()
    expect(ocadSymbolArt('Control number', 'punkt')).toBeUndefined()
    expect(ocadSymbolArt('Control point', 'punkt')).toBeUndefined()
  })
})

describe('OCAD-koordinater', () => {
  const k = (x: number, y: number, xFlags = 0, yFlags = 0): OcadKoordinat =>
    Object.assign([x, y], { xFlags, yFlags })

  it('deler en flate med hull i ringer', () => {
    const ringer = ocadRinger([
      k(0, 0), k(1000, 0), k(1000, 1000),
      k(200, 200, 0, 2), k(400, 200), k(400, 400),
    ])
    expect(ringer).toHaveLength(2)
    expect(ringer[0][1]).toEqual({ x: 10, y: 0 })
    expect(ringer[1][0]).toEqual({ x: 2, y: 2 })
  })

  it('flater ut Bézier-kurver og ender i endepunktet', () => {
    const [ring] = ocadRinger([k(0, 0), k(0, 100, 1), k(100, 100, 2), k(100, 0)])
    expect(ring.length).toBeGreaterThan(4)
    expect(ring[ring.length - 1]).toEqual({ x: 1, y: 0 })
  })
})

describe('tegningen', () => {
  const lik = (mm: number) => mm

  it('dreier kryssingspunktet: buene står på hver side av retningen', () => {
    // Ved 0° står buene til venstre og høyre, ved 90° over og under.
    const [a] = symbolgeometri(
      { art: 'kryssingspunkt', punkter: [{ x: 0, y: 0 }] },
      lik,
    ).linjer
    const midtA = a.punkter[Math.floor(a.punkter.length / 2)]
    expect(Math.abs(midtA.x)).toBeGreaterThan(0.4)
    expect(Math.abs(midtA.y)).toBeLessThan(0.05)

    const [b] = symbolgeometri(
      { art: 'kryssingspunkt', punkter: [{ x: 0, y: 0 }], vinkel: 90 },
      lik,
    ).linjer
    const midtB = b.punkter[Math.floor(b.punkter.length / 2)]
    expect(Math.abs(midtB.x)).toBeLessThan(0.05)
    expect(Math.abs(midtB.y)).toBeGreaterThan(0.4)
  })

  it('følger påtrykkets forstørrelse', () => {
    const geo = (skala: number) =>
      symbolgeometri({ art: 'førstehjelp', punkter: [{ x: 0, y: 0 }] }, (mm) => mm * skala)
        .flater[0][0]
    expect(geo(2)[0].x).toBeCloseTo(geo(1)[0].x * 2)
  })

  it('tegner parkering, informasjon og toalett med geometri i normstørrelse', () => {
    const parkering = symbolgeometri({ art: 'parkering', punkter: [{ x: 10, y: 20 }] }, lik)
    expect(parkering.linjer).toHaveLength(2)
    expect(parkering.linjer[0].punkter.length).toBeGreaterThan(8)

    const info = symbolgeometri({ art: 'informasjon', punkter: [{ x: 10, y: 20 }] }, lik)
    expect(info.linjer.length).toBeGreaterThanOrEqual(2)
    expect(info.flater).toHaveLength(1)

    const toalett = symbolgeometri({ art: 'toalett', punkter: [{ x: 10, y: 20 }] }, lik)
    expect(toalett.linjer).toHaveLength(3)
  })

  it('setter kryss langs en forbudt rute', () => {
    expect(langsLinja([{ x: 0, y: 0 }, { x: 9, y: 0 }], 4).map((p) => p.x)).toEqual([2, 6])
    const geo = symbolgeometri(
      { art: 'forbudt-rute', punkter: [{ x: 0, y: 0 }, { x: 9, y: 0 }] },
      lik,
    )
    // To kryss, to streker hver.
    expect(geo.linjer).toHaveLength(4)
  })

  it('skraverer bare innenfor flaten, og ikke i hullet', () => {
    const ytre = [
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    ]
    const hull = [
      { x: 4, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 6 }, { x: 4, y: 6 },
    ]
    // Vannrette linjer (0°), én per millimeter.
    const biter = skravur([ytre, hull], 0, 1)
    for (const bit of biter) {
      for (const p of bit) {
        expect(p.x).toBeGreaterThanOrEqual(-1e-9)
        expect(p.x).toBeLessThanOrEqual(10 + 1e-9)
      }
    }
    // Linja gjennom y = 5 deles i to av hullet.
    const gjennomHullet = biter.filter((b) => Math.abs(b[0].y - 5) < 1e-9)
    expect(gjennomHullet).toHaveLength(2)
  })

  it('tegner midlertidig stengt område med tett krysskravur og kantlinje', () => {
    const flate = [
      { x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: 0, y: 6 },
    ]
    const forbudt = symbolgeometri({ art: 'forbudt-område', punkter: flate }, lik)
    const stengt = symbolgeometri({ art: 'stengt-område', punkter: flate }, lik)
    // Tett skravur (0,45 mm) gir langt flere linjer enn vanlig forbudt område (1,2 mm).
    expect(stengt.linjer.length).toBeGreaterThan(forbudt.linjer.length * 2)
    // Siste linje er den lukkede kantlinja rundt flata.
    const kant = stengt.linjer.at(-1)!
    expect(kant.punkter).toHaveLength(5)
    expect(kant.punkter[0]).toEqual(kant.punkter[4])
  })
})

describe('symbolgeometri med nord på arket', () => {
  const skala = (v: number) => v
  const første = (g: ReturnType<typeof symbolgeometri>) => g.linjer[0]!.punkter

  it('dreier piktogrammer og kryss etter nord, men ikke kryssingspunktet', () => {
    for (const art of ['drikke', 'forbudt-rute'] as const) {
      const rett = første(symbolgeometri({ id: 'x', art, punkter: [{ x: 0, y: 0 }] }, skala))
      const dreid = første(symbolgeometri({ id: 'x', art, punkter: [{ x: 0, y: 0 }] }, skala, undefined, 90))
      // 90° mot klokka: (x, y) blir (−y, x).
      expect(dreid[0]!.x).toBeCloseTo(-rett[0]!.y)
      expect(dreid[0]!.y).toBeCloseTo(rett[0]!.x)
    }
    const kryssing = { id: 'k', art: 'kryssingspunkt' as const, punkter: [{ x: 0, y: 0 }], vinkel: 30 }
    expect(første(symbolgeometri(kryssing, skala, undefined, 15))).toEqual(første(symbolgeometri(kryssing, skala)))
  })

  it('dreier skraveringen i et forbudt område', () => {
    const ring = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const vinkel = (nord: number) => {
      const [a, b] = første(symbolgeometri({ id: 'f', art: 'farlig-område', punkter: ring }, skala, undefined, nord))
      return (Math.atan2(b!.y - a!.y, b!.x - a!.x) * 180) / Math.PI
    }
    const forskjell = (((vinkel(10) - vinkel(0)) % 180) + 180) % 180
    expect(forskjell).toBeCloseTo(10)
  })
})
