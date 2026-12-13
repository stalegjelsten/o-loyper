import { describe, expect, it } from 'vitest'
import { finnMerke, merkeSvg, merketekster } from './godkjenningsmerke'

describe('godkjenningsmerket', () => {
  const agder = finnMerke('agder')!

  it('setter året inn i den siste teksten', () => {
    expect(merketekster(agder, '2024').at(-1)!.linjer).toEqual(['Agder', 'o-krets 2024'])
    expect(merketekster(agder, ' ').at(-1)!.linjer).toEqual(['Agder', 'o-krets'])
    expect(merketekster(agder, '2024').slice(0, -1).map((t) => t.linjer[0]).join('')).toBe('Gdkjentavo')
  })

  it('blir en SVG med året i', () => {
    const svg = merkeSvg(agder, '<2024>')
    expect(svg).toMatch(/^<svg /)
    expect(svg).toContain('o-krets &lt;2024&gt;')
    expect(svg).toContain('fill-rule="evenodd"')
  })
})

describe('Vest-Agder-merket', () => {
  const vest = finnMerke('vest-agder')!

  it('har kretsen og året på hver sin linje', () => {
    expect(merketekster(vest, '2012').slice(-2).map((t) => t.linjer)).toEqual([['Vest-Agder'], ['o-krets 2012']])
    expect(merketekster(vest, '2012').slice(0, -2).map((t) => t.linjer[0]).join('')).toBe('Gdkjentavo')
  })
})
