import { describe, expect, it } from 'vitest'
import { endredePoster, løypevalg, sammenlignLøyper } from './loypesammenligning'
import type { Control, Course, EventData } from './types'

const post = (id: string, x: number, y: number, kind: Control['kind'] = 'normal'): Control => ({
  id,
  kind,
  code: kind === 'normal' ? id : undefined,
  x,
  y,
  descriptions: [],
})

const løype = (id: string, controlIds: string[]): Course => ({
  id,
  name: `Løype ${id}`,
  controlIds,
  lengthM: 3000,
})

const ev = (controls: Control[], courses: Course[] = []): EventData => ({
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls,
  courses,
})

const S = post('S', 0, 0, 'start')
const M = post('M', 0, 50, 'finish')

describe('løypevalg', () => {
  it('parer løypene på id og tar med dem som er borte', () => {
    const a = ev([S, M], [løype('1', ['S', 'M']), løype('2', ['S', 'M'])])
    const b = ev([S, M], [løype('1', ['S', 'M']), løype('3', ['S', 'M'])])
    const valg = løypevalg(a, b)
    expect(valg.map((v) => [v.navn, Boolean(v.før), Boolean(v.etter)])).toEqual([
      ['Løype 1', true, true],
      ['Løype 3', false, true],
      ['Løype 2', true, false],
    ])
  })
})

describe('sammenlignLøyper', () => {
  it('viser flyttet post med begge plassene', () => {
    const a = ev([S, post('31', 10, 10), M])
    const b = ev([S, post('31', 13, 10), M])
    const s = sammenlignLøyper(a, b, null)
    const p = s.poster.find((p) => p.navn === '31')!
    expect(p.art).toBe('flyttet')
    expect(p.før).toEqual({ x: 10, y: 10 })
    expect(p.etter).toEqual({ x: 13, y: 10 })
    expect(Math.round(p.flyttetM!)).toBe(30)
    expect(endredePoster(s).map((p) => p.navn)).toEqual(['31'])
  })

  it('kjenner igjen en omnummerert post på plassen', () => {
    const a = ev([S, post('31', 10, 10), M])
    const b = ev([S, post('45', 10, 10), M])
    const s = sammenlignLøyper(a, b, null)
    expect(endredePoster(s).map((p) => [p.navn, p.art])).toEqual([['31 → 45', 'omnummerert']])
  })

  it('skiller en post tatt ut av løypa fra en som er fjernet fra fila', () => {
    const a = ev(
      [S, post('31', 10, 10), post('32', 20, 10), M],
      [løype('1', ['S', '31', '32', 'M'])],
    )
    const b = ev(
      [S, post('31', 10, 10), post('33', 30, 30), M],
      [løype('1', ['S', '33', 'M']), løype('2', ['S', '31', 'M'])],
    )
    const valg = løypevalg(a, b).find((v) => v.navn === 'Løype 1')!
    const s = sammenlignLøyper(a, b, valg)
    const art = Object.fromEntries(s.poster.map((p) => [p.navn, p.art]))
    expect(art).toEqual({ Start: 'lik', '31': 'ut', '32': 'fjernet', '33': 'ny', Mål: 'lik' })
  })

  it('merker strekkene som like, nye eller borte', () => {
    const a = ev(
      [S, post('31', 10, 10), post('32', 20, 10), M],
      [løype('1', ['S', '31', '32', 'M'])],
    )
    const b = ev(
      [S, post('31', 10, 10), post('32', 20, 10), M],
      [løype('1', ['S', '32', '31', 'M'])],
    )
    const valg = løypevalg(a, b)[0]!
    const s = sammenlignLøyper(a, b, valg)
    const art = s.strekk.map((k) => `${k.art}:${k.nøkkel.slice(2)}`).sort()
    expect(art).toEqual([
      'borte:31>32',
      'borte:32>M',
      'borte:S>31',
      'ny:31>M',
      'ny:32>31',
      'ny:S>32',
    ].sort())
    expect(s.løypeendring?.kind).toBe('endret')
  })

  it('følger en post som har byttet id når strekkene sammenlignes', () => {
    const a = ev([S, post('31', 10, 10), M], [løype('1', ['S', '31', 'M'])])
    const b = ev([S, post('45', 10, 10), M], [løype('1', ['S', '45', 'M'])])
    const s = sammenlignLøyper(a, b, løypevalg(a, b)[0]!)
    expect(s.strekk.every((k) => k.art === 'lik')).toBe(true)
    expect(s.strekk).toHaveLength(2)
  })

  it('rammer inn alle plassene', () => {
    const a = ev([S, post('31', 10, 10), M])
    const b = ev([S, post('31', 40, -5), M])
    expect(sammenlignLøyper(a, b, null).boks).toEqual({ minX: 0, minY: -5, maxX: 40, maxY: 50 })
  })
})
