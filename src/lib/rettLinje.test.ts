import { describe, expect, it } from 'vitest'
import { rettMotNaboer, rettRetning } from './rettLinje'

describe('rettRetning', () => {
  it('legger punktet vannrett, loddrett eller på 45°', () => {
    expect(rettRetning({ x: 0, y: 0 }, { x: 10, y: 3 })).toEqual({ x: 10, y: 0 })
    expect(rettRetning({ x: 0, y: 0 }, { x: -2, y: -9 })).toEqual({ x: 0, y: -9 })
    const d = rettRetning({ x: 0, y: 0 }, { x: 10, y: 8 })
    expect(d.x).toBeCloseTo(9)
    expect(d.y).toBeCloseTo(9)
  })
})

describe('rettMotNaboer', () => {
  const start = { x: 5, y: 5 }
  it('retter stykket som trenger minst flytting', () => {
    // Nær vannrett ut fra (0,0), langt fra å bli rett mot (20,20).
    expect(rettMotNaboer([{ x: 0, y: 0 }, { x: 20, y: 20 }], { x: 10, y: 1 }, start)).toEqual({ x: 10, y: 0 })
  })
  it('legger punktet i hjørnet når begge stykkene kan bli rette', () => {
    const p = rettMotNaboer([{ x: 0, y: 0 }, { x: 20, y: 20 }], { x: 19, y: 1 }, start, 2)
    expect(p).toEqual({ x: 20, y: 0 })
  })
  it('flytter bare rett ut uten naboer', () => {
    expect(rettMotNaboer([], { x: 9, y: 6 }, start)).toEqual({ x: 9, y: 5 })
    const d = rettMotNaboer([], { x: 9, y: 8 }, start)
    expect(d.x - 5).toBeCloseTo(d.y - 5)
  })
})
