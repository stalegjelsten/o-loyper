import { describe, expect, it } from 'vitest'
import type { Løpsløype, Løpspost } from '../../src/lib/klokkelop.ts'
import { løypetegning, lukketTegning } from './loypetegning.ts'

const valg = { bredde: 200, høyde: 100, ring: 6, strek: 2 }
const løype = (poster: Løpspost[], ekstra: Partial<Løpsløype> = {}): Løpsløype => ({
  id: 'a',
  navn: 'A',
  lengde: 1000,
  poster,
  ...ekstra,
})
const poster: Løpspost[] = [
  ['S', 59.2, 10.9, 's'],
  ['31', 59.204, 10.9, 'p'],
  ['32', 59.204, 10.91, 'p'],
  ['M', 59.2, 10.91, 'm'],
]
/** Punktene en strek eller en ring begynner i. */
const begynner = (svg: string) => [...svg.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
const antall = (svg: string, tegn: string) => svg.split(tegn).length - 1

describe('løypetegning', () => {
  it('tegner trekanten, ringene, målet og strekene mellom dem, innenfor bildet', () => {
    const svg = løypetegning([løype(poster)], valg)
    // Tre streker, trekanten, to ringer og den doble i mål.
    expect(begynner(svg)).toHaveLength(3 + 1 + 2 + 2)
    expect(antall(svg, 'Z')).toBe(1)
    for (const [x, y] of begynner(svg)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(valg.bredde)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(valg.høyde)
    }
  })

  it('har verken koder eller koordinater i seg', () => {
    const svg = løypetegning([løype(poster)], { ...valg, animert: true })
    expect(svg).not.toMatch(/59\.|10\.9|31|32/)
  })

  it('tegner det gaflingene har felles, én gang', () => {
    const b = poster.map((p, i): Løpspost => (i === 2 ? ['33', 59.206, 10.912, 'p'] : p))
    const svg = løypetegning([løype(poster), løype(b, { id: 'b' })], { ...valg, animert: true })
    // Start–31 er felles; 31–32, 32–mål, 31–33 og 33–mål er det ikke.
    expect(antall(svg, 'class="strek"')).toBe(5)
    expect(antall(svg, 'class="post"')).toBe(5)
  })

  it('tegner ingen streker i en poengløype, der rekkefølgen er løperens egen', () => {
    const poeng = { verdier: [10, 20, 0], makstid: 2700, trekk: 10, grense: null }
    const svg = løypetegning([løype(poster, { poeng })], { ...valg, animert: true })
    expect(antall(svg, 'class="strek"')).toBe(0)
    expect(antall(svg, 'class="post"')).toBe(4)
  })

  it('tåler en løype uten poster, og en der alle står på samme sted', () => {
    expect(løypetegning([løype([])], valg)).toBe('')
    const svg = løypetegning([løype([poster[0], ['31', 59.2, 10.9, 'p']])], valg)
    expect(svg).not.toMatch(/NaN|Infinity/)
  })
})

it('lukketTegning er bare en starttrekant', () => {
  const svg = lukketTegning(valg)
  expect(begynner(svg)).toHaveLength(1)
  expect(svg).toContain('Z')
})
