import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import { LINJE } from './bane'
import { løypetegning, type Sidevalg } from './loypePdf'
import type { Karttegning, OcadKart } from './ocadTegner'

const BLÅ = 2
const linje = (x: number) => ({ objType: 2, sym: 601000, coordinates: [[x * 100, 0], [x * 100, 10000]] })

/** Nordlinjer hver 40. mm, ved x = 0, 40, 80 og 120. */
const KART = {
  objects: [linje(0), linje(40), linje(80), linje(120)],
  symbols: [{ symNum: 601000, number: '601.0', description: 'Nordlinjer', type: 2, lineColor: BLÅ, lineWidth: 18 }],
  colors: [
    { number: 1, name: 'Svart', cmyk: [0, 0, 0, 100], renderOrder: 0 },
    { number: BLÅ, name: 'Blå', cmyk: [100, 0, 0, 0], renderOrder: 1 },
  ],
} as unknown as OcadKart

const EVENT: EventData = {
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [{ id: 's', kind: 'start', x: 60, y: 50, descriptions: [] }],
  courses: [],
}

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

const side = (over: Partial<Sidevalg> = {}): Sidevalg => ({
  event: EVENT,
  løypeId: null,
  paatrykk: PAATRYKK,
  utsnitt: { minX: 0, minY: 0, maxX: 120, maxY: 100 },
  ...over,
})

/** x-ene til de loddrette strekene i fargen, avrundet. */
function streker(t: Karttegning['liste'], farge: number): number[] {
  const ut: number[] = []
  for (const p of t.lag.get(farge) ?? []) {
    if (p.t !== 'strek') continue
    for (let i = 0; i < p.bane.length; i += 3) ut.push(Math.round(p.bane[i + 1]!))
  }
  return ut
}

describe('nordlinjene i utskriften', () => {
  const kilde = { t: 'ocad' as const, ocad: KART }

  it('legger linjer mellom kartets egne, og klipper dem', async () => {
    const t = await løypetegning(kilde, side({ nordlinjer: { tetthet: 2 } }), new Map())
    const x = streker(t.liste, BLÅ)
    expect(new Set(x)).toEqual(new Set([0, 20, 40, 60, 80, 100, 120]))
    expect(t.liste.nordlinjegitter?.avstand).toBeCloseTo(20)

    const klippet = await løypetegning(
      kilde,
      side({ nordlinjer: { tetthet: 2, klipp: [{ punkter: [{ x: 60, y: 50 }], bredde: 4 }] } }),
      new Map(),
    )
    // Linja ved 60 er delt i to; kartets linjer klippes ikke.
    expect(streker(klippet.liste, BLÅ).filter((v) => v === 60).length).toBe(4)
  })

  it('tegner alle nordlinjene svarte', async () => {
    const buffer = new Map<string, Karttegning>()
    const t = await løypetegning(kilde, side({ nordlinjer: { farge: 'svart', tetthet: 2 } }), new Map(), buffer)
    expect(streker(t.liste, BLÅ)).toEqual([])
    expect(new Set(streker(t.liste, 1))).toEqual(new Set([0, 20, 40, 60, 80, 100, 120]))
    // Uten valget, fra det samme bufferet: blå igjen.
    const igjen = await løypetegning(kilde, side(), new Map(), buffer)
    expect(streker(igjen.liste, 1)).toEqual([])
  })

  describe('rettet for misvisningen', () => {
    /** Hvor skjeve strekene i fargen står mot loddrett, i grader: den største. */
    function skjevest(t: Karttegning['liste'], farge: number): number {
      let mest = 0
      for (const p of t.lag.get(farge) ?? []) {
        if (p.t !== 'strek') continue
        for (let i = 0; i + 5 < p.bane.length; i += 3) {
          if (p.bane[i + 3] !== LINJE) continue
          const dx = p.bane[i + 4]! - p.bane[i + 1]!
          const dy = p.bane[i + 5]! - p.bane[i + 2]!
          if (Math.hypot(dx, dy) < 1) continue
          mest = Math.max(mest, Math.abs((Math.atan2(dx, dy) * 180) / Math.PI) % 180)
        }
      }
      return Math.min(mest, 180 - mest)
    }
    const midt = { x: 60, y: 50 }

    it('dreier kartet, men tegner nordlinjene rett på arket', async () => {
      const t = await løypetegning(
        kilde,
        side({ rotasjon: { grader: 3, midt }, misvisning: 3 }),
        new Map(),
      )
      expect(streker(t.liste, BLÅ).length).toBeGreaterThan(0)
      expect(skjevest(t.liste, BLÅ)).toBeLessThan(1e-6)
    })

    it('lar kartets egne linjer dreies med kartet uten rettingen', async () => {
      const t = await løypetegning(kilde, side({ rotasjon: { grader: 3, midt } }), new Map())
      expect(skjevest(t.liste, BLÅ)).toBeCloseTo(3, 5)
    })

    it('tegner ingen nordlinjer når filteret tar dem bort', async () => {
      const t = await løypetegning(
        kilde,
        side({ rotasjon: { grader: 3, midt }, misvisning: 3, filter: { skjul: ['nordlinjer'] } }),
        new Map(),
      )
      expect(streker(t.liste, BLÅ)).toEqual([])
    })
  })
})
