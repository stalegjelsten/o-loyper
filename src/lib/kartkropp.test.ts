import { describe, expect, it } from 'vitest'
import { lesKartkropp, sammeKartkropp } from './kartkropp'

describe('kartkropp', () => {
  it('leser et gyldig rektangel og null/undefined som null', () => {
    expect(lesKartkropp(null)).toBeNull()
    expect(lesKartkropp(undefined)).toBeNull()
    expect(lesKartkropp({ minX: -10, minY: 0, maxX: 120, maxY: 85.5 })).toEqual({
      minX: -10,
      minY: 0,
      maxX: 120,
      maxY: 85.5,
    })
  })

  it('avviser ugyldig form eller ikke-positivt rektangel', () => {
    expect(() => lesKartkropp('hei')).toThrow()
    expect(() => lesKartkropp([])).toThrow()
    expect(() => lesKartkropp({ minX: 10, minY: 0, maxX: 10, maxY: 20 })).toThrow()
    expect(() => lesKartkropp({ minX: 0, minY: 20, maxX: 10, maxY: 5 })).toThrow()
    expect(() => lesKartkropp({ minX: 0, minY: 0, maxX: NaN, maxY: 10 })).toThrow()
  })

  it('sammenlikner arbeidsområder', () => {
    const a = { minX: 1, minY: 2, maxX: 3, maxY: 4 }
    expect(sammeKartkropp(null, undefined)).toBe(true)
    expect(sammeKartkropp(a, { ...a })).toBe(true)
    expect(sammeKartkropp(a, null)).toBe(false)
    expect(sammeKartkropp(a, { ...a, maxX: 5 })).toBe(false)
  })
})
