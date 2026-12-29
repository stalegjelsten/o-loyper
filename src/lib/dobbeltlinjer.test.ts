import { describe, expect, it } from 'vitest'
import type { LayerSpecification } from 'maplibre-gl'
import { rettDobbeltlinjer } from './dobbeltlinjer'
import type { DobbeltlinjeFarge, DobbeltlinjeSymbol } from './dobbeltlinjer'

const FARGER: DobbeltlinjeFarge[] = [
  { rgb: 'rgb(0, 0, 0)', renderOrder: 0 }, // svart
  { rgb: 'rgb(240, 177, 125)', renderOrder: 1 }, // vei fyll
  { rgb: 'rgb(44, 46, 53)', renderOrder: 2 }, // vei kant
  { rgb: 'rgb(255, 255, 0)', renderOrder: 3 }, // gul flate
]

/** «Stor vei» slik Ytre Torridal har den: fyllet er hovedlinja, ikke dobbeltlinjas. */
const STOR_VEI: DobbeltlinjeSymbol = {
  symNum: 502000,
  type: 2,
  lineColor: 1,
  lineWidth: 62,
  doubleLine: {
    dblMode: 1,
    dblFlags: 0,
    dblFillColor: 0,
    dblLeftColor: 2,
    dblRightColor: 2,
    dblWidth: 62,
    dblLeftWidth: 22,
    dblRightWidth: 22,
    dblLength: 0,
    dblGap: 0,
  },
}

function linje(id: string, sym: number, sort: number): LayerSpecification {
  return {
    id,
    type: 'line',
    source: 'kart',
    filter: ['==', ['get', 'sym'], sym],
    paint: { 'line-color': 'red', 'line-width': 1 },
    metadata: { sort },
  } as LayerSpecification
}

/** Verdien ved zoom 24, der forholdene leses lettest. */
function ved24(v: unknown): number {
  return (v as { stops: [number, number][] }).stops[1]![1]
}

describe('rettDobbeltlinjer', () => {
  it('tar med hovedlinja som veifyll, og setter kantene inntil den', () => {
    // Slik ocad2geojson leverer det: bare de to kantene.
    const style = [
      linje('flate', 1, 3),
      linje('symbol-502000_0', 502000, 2),
      linje('symbol-502000_1', 502000, 2),
    ]
    rettDobbeltlinjer(style, [STOR_VEI], FARGER, 1)

    expect(style.map((l) => l.id)).toEqual([
      'flate',
      'symbol-502000_0',
      'symbol-502000_1',
      'symbol-502000',
    ])
    const fyll = style[3] as LayerSpecification & { paint: Record<string, unknown> }
    expect(fyll.paint['line-color']).toBe('rgb(240, 177, 125)')
    expect(fyll).toHaveProperty('filter', ['==', ['get', 'sym'], 502000])

    const venstre = style[1] as LayerSpecification & { paint: Record<string, unknown> }
    const høyre = style[2] as LayerSpecification & { paint: Record<string, unknown> }
    const fyllbredde = ved24(fyll.paint['line-width'])
    const kantbredde = ved24(venstre.paint['line-width'])
    // Kantenes innside møter fyllets ytterkant på begge sider.
    expect(-ved24(venstre.paint['line-offset']) - kantbredde / 2).toBeCloseTo(fyllbredde / 2)
    expect(ved24(høyre.paint['line-offset']) - kantbredde / 2).toBeCloseTo(fyllbredde / 2)
  })

  it('legger dobbeltlinjas eget fyll mellom kantene, like bredt som avstanden mellom dem', () => {
    const sti: DobbeltlinjeSymbol = {
      ...STOR_VEI,
      symNum: 503000,
      lineWidth: 0,
      doubleLine: { ...STOR_VEI.doubleLine!, dblFlags: 1, dblFillColor: 1, dblWidth: 40 },
    }
    const style = [linje('symbol-503000', 503000, 2), linje('symbol-503000_fill', 503000, 1)]
    rettDobbeltlinjer(style, [sti], FARGER, 1)

    expect(style.map((l) => l.id)).toEqual([
      'symbol-503000_0',
      'symbol-503000_1',
      'symbol-503000_fill',
    ])
    const fyll = style[2] as LayerSpecification & { paint: Record<string, unknown> }
    const kant = style[0] as LayerSpecification & { paint: Record<string, unknown> }
    expect(ved24(fyll.paint['line-width']) / ved24(kant.paint['line-width'])).toBeCloseTo(40 / 22)
  })

  it('lar vanlige linjer være', () => {
    const style = [linje('symbol-101000', 101000, 0)]
    const før = JSON.stringify(style)
    rettDobbeltlinjer(style, [{ symNum: 101000, type: 2, lineColor: 0, lineWidth: 14 }], FARGER, 1)
    expect(JSON.stringify(style)).toBe(før)
  })
})
