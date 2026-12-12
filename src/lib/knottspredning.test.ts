import { describe, expect, it } from 'vitest'
import { spredKnotter } from './knottspredning'

describe('spredKnotter', () => {
  it('lar knotter som står fritt, være', () => {
    expect(
      spredKnotter([
        { x: 0, y: 0, bredde: 50 },
        { x: 200, y: 0, bredde: 50 },
      ]),
    ).toEqual([0, 0])
  })

  it('lar knotter langt fra hverandre loddrett være', () => {
    expect(
      spredKnotter([
        { x: 0, y: 0, bredde: 50 },
        { x: 0, y: 100, bredde: 50 },
      ]),
    ).toEqual([0, 0])
  })

  it('sprer to knotter på samme punkt likt til hver side', () => {
    const [a, b] = spredKnotter([
      { x: 100, y: 100, bredde: 50 },
      { x: 100, y: 100, bredde: 50 },
    ])
    expect(a).toBeCloseTo(-28)
    expect(b).toBeCloseTo(28)
  })

  it('gir knotter som overlapper, plass uten å bytte rekkefølge', () => {
    const knotter = [
      { x: 120, y: 10, bredde: 60 },
      { x: 100, y: 0, bredde: 50 },
      { x: 110, y: 20, bredde: 80 },
    ]
    const dx = spredKnotter(knotter)
    const senter = knotter.map((k, i) => k.x + dx[i])
    // Fra venstre: knott 1, 2, 0.
    expect(senter[1]).toBeLessThan(senter[2])
    expect(senter[2]).toBeLessThan(senter[0])
    const kanter = [1, 2, 0].map((i) => [senter[i] - knotter[i].bredde / 2, senter[i] + knotter[i].bredde / 2])
    for (let i = 1; i < kanter.length; i++) {
      expect(kanter[i][0]).toBeGreaterThanOrEqual(kanter[i - 1][1])
    }
  })
})
