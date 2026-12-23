import { describe, expect, it } from 'vitest'
import { glyferLangsLinje, linjeFraAttributt, linjeTilAttributt, linjetekstboks, tekstlinje } from './linjetekst'
import { tekstbredde } from './trykk/tekstbredde'

describe('tekst langs linje', () => {
  it('legger bokstavene etter hverandre langs en rett linje', () => {
    const g = glyferLangsLinje([{ x: 0, y: 0 }, { x: 100, y: 0 }], 'AB', 10)
    expect(g).toHaveLength(2)
    expect(g[0]).toMatchObject({ tegn: 'A', vinkel: 0 })
    expect(g[0]!.x).toBeCloseTo(0)
    expect(g[1]!.x).toBeCloseTo(tekstbredde('A') * 10)
    expect(g.every((t) => Math.abs(t.y) < 1e-9)).toBe(true)
  })

  it('dreier bokstavene etter linja', () => {
    const g = glyferLangsLinje([{ x: 0, y: 0 }, { x: 0, y: 100 }], 'I', 5)
    expect(g[0]!.vinkel).toBeCloseTo(Math.PI / 2)
  })

  it('leser teksten fra venstre, så den ikke står på hodet', () => {
    expect(tekstlinje({ punkter: [{ x: 10, y: 0 }, { x: 0, y: 0 }] })[0]).toEqual({ x: 0, y: 0 })
    const g = glyferLangsLinje([{ x: 100, y: 0 }, { x: 0, y: 0 }], 'AB', 10)
    expect(g[0]!.vinkel).toBeCloseTo(0)
    expect(g[0]!.x).toBeLessThan(g[1]!.x)
  })

  it('setter teksten midt på eller ved slutten av linja', () => {
    const b = tekstbredde('Hei') * 10
    const midt = glyferLangsLinje([{ x: 0, y: 0 }, { x: 100, y: 0 }], 'Hei', 10, { juster: 'midt' })
    expect(midt[0]!.x).toBeCloseTo((100 - b) / 2)
    const slutt = glyferLangsLinje([{ x: 0, y: 0 }, { x: 100, y: 0 }], 'Hei', 10, { juster: 'slutt' })
    expect(slutt[0]!.x).toBeCloseTo(100 - b)
  })

  it('følger en myk kurve gjennom punktene, eller rette stykker', () => {
    const punkter = [{ x: 0, y: 0 }, { x: 50, y: 30 }, { x: 100, y: 0 }]
    const myk = glyferLangsLinje(punkter, 'abcdefghij', 10)
    const kantet = glyferLangsLinje(punkter, 'abcdefghij', 10, { kantet: true })
    // Med rette stykker er det bare to retninger; kurven svinger jevnt.
    const retninger = (g: typeof myk) => new Set(g.map((t) => t.vinkel.toFixed(3))).size
    expect(retninger(kantet)).toBeLessThanOrEqual(2)
    expect(retninger(myk)).toBeGreaterThan(2)
  })

  it('går rett fram forbi enden når teksten er lengre enn linja', () => {
    const g = glyferLangsLinje([{ x: 0, y: 0 }, { x: 5, y: 0 }], 'Lang tekst', 10)
    expect(g.at(-1)!.x).toBeGreaterThan(5)
    expect(g.at(-1)!.vinkel).toBeCloseTo(0)
  })

  it('gir boksen rundt bokstavene, øverst til venstre først', () => {
    const g = glyferLangsLinje([{ x: 0, y: 0 }, { x: 100, y: 0 }], 'AB', 10)
    const [a, b] = linjetekstboks(g, 10)!
    expect(a.x).toBeCloseTo(0)
    expect(a.y).toBeCloseTo(8.5)
    expect(b.y).toBeCloseTo(-2.5)
    expect(b.x).toBeCloseTo(tekstbredde('AB') * 10)
  })

  it('skriver og leser linja i attributtet', () => {
    const punkter = [{ x: 1.25, y: -3 }, { x: 40, y: 10.5 }]
    expect(linjeFraAttributt(linjeTilAttributt(punkter))).toEqual(punkter)
  })
})
