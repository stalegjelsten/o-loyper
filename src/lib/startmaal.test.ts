import { describe, expect, it } from 'vitest'
import { ringSvg } from './postsymbol'
import { målringklipp, startVedMål } from './startmaal'
import type { Control, Ringklipp } from './types'

const post = (id: string, kind: Control['kind'], x: number, y: number) =>
  ({ id, kind, x, y }) as Control
const pos = (c: Control) => ({ x: c.x, y: c.y })
const grenser = { samlet: 1, overlapp: 8 }

describe('startVedMål', () => {
  it('samler start og mål som står nesten på samme sted', () => {
    const poster = [post('s', 'start', 0, 0), post('1', 'normal', 50, 0), post('m', 'finish', 0.5, 0.5)]
    expect(startVedMål(poster, pos, grenser)).toEqual([{ startId: 's', målId: 'm', samlet: true }])
  })

  it('klipper ringene når de står merkbart fra hverandre men overlapper', () => {
    const poster = [post('s', 'start', 0, 0), post('m', 'finish', 4, 0)]
    expect(startVedMål(poster, pos, grenser)).toEqual([{ startId: 's', målId: 'm', samlet: false }])
  })

  it('lar start og mål som står hver for seg være', () => {
    const poster = [post('s', 'start', 0, 0), post('m', 'finish', 10, 0)]
    expect(startVedMål(poster, pos, grenser)).toEqual([])
  })

  it('velger det nærmeste målet, og hvert mål tar én start', () => {
    const poster = [
      post('s1', 'start', 0, 0),
      post('s2', 'start', 2, 0),
      post('m1', 'finish', 3, 0),
      post('m2', 'finish', 0.5, 0),
    ]
    const par = startVedMål(poster, pos, grenser)
    expect(par.find((p) => p.startId === 's1')?.målId).toBe('m2')
    expect(par.find((p) => p.startId === 's2')?.målId).toBe('m1')
  })
})

describe('målringklipp', () => {
  // ISOM: trekant med side 7 mm, mål med ringer på 7 og 5 mm.
  const mm = { ytre: 3.5, indre: 2.5, trekantR: 7 / Math.sqrt(3), avstand: 0.65 }
  const klippet = (klipp: Ringklipp[], v: number) =>
    klipp.some((k) => (((v - k.fra) % 360) + 360) % 360 <= k.til - k.fra)

  it('klipper ringene på siden mot starten, og lar den andre siden stå', () => {
    // Starten 5 mm vest for målet, trekanten peker nord.
    const k = målringklipp({ x: 0, y: 0 }, { x: -5, y: 0 }, 90, mm)
    expect(klippet(k.ytre, 180)).toBe(true)
    expect(klippet(k.ytre, 0)).toBe(false)
    expect(klippet(k.indre, 0)).toBe(false)
  })

  it('klipper ingenting når trekanten står langt unna', () => {
    const k = målringklipp({ x: 0, y: 0 }, { x: -20, y: 0 }, 90, mm)
    expect(k).toEqual({ ytre: [], indre: [] })
  })
})

describe('postsymbolet for mål i kartet', () => {
  const grunn = {
    kind: 'finish' as const,
    label: '',
    labelVinkel: 0,
    color: '#c13a9a',
    px: 100,
    selected: false,
    draggable: false,
    ferdig: false,
  }

  it('tegner én ring med trekanten innskrevet når starten er samlet med målet', () => {
    const svg = ringSvg({ ...grunn, startInni: true, retning: 90 })
    expect(svg.match(/<circle [^>]*stroke="#c13a9a"/g)).toHaveLength(1)
    expect(svg).toContain('<polygon')
  })

  it('tegner klippede ringer som buer', () => {
    const svg = ringSvg({ ...grunn, målklipp: { ytre: [{ fra: 150, til: 210 }], indre: [] } })
    expect(svg.match(/<path [^>]*stroke="#c13a9a"/g)).toHaveLength(1)
    expect(svg.match(/<circle [^>]*stroke="#c13a9a"/g)).toHaveLength(1)
  })
})
