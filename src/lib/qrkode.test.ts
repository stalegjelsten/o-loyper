import { describe, expect, it } from 'vitest'
import { MAKS_QR_BYTES, qrkode } from './qrkode'

const tegn = (m: boolean[][]) => m.map((rad) => rad.map((v) => (v ? '#' : '.')).join(''))

const FASIT = [
  '#######..####.#######',
  '#.....#.##....#.....#',
  '#.###.#..###..#.###.#',
  '#.###.#..##...#.###.#',
  '#.###.#.##..#.#.###.#',
  '#.....#..##.#.#.....#',
  '#######.#.#.#.#######',
  '.........####........',
  '#.#.#.#..#.#....#..#.',
  '##...#.#.##....##.###',
  '###.###..#..#######.#',
  '.###.#.##.#....#....#',
  '....#.#..##.##..#..#.',
  '........##.#.#..#.##.',
  '#######...##...##.###',
  '#.....#....###....#..',
  '#.###.#.####..#...#..',
  '#.###.#.......#.##.#.',
  '#.###.#.###.#..###..#',
  '#.....#..#....##.###.',
  '#######.###.#.#..#.##',
]

describe('qrkode', () => {
  // Fasiten er lest med QR-leseren i macOS, som alle lengdene opp til den største.
  it('gir den samme koden som er prøvd med en leser', () => {
    expect(tegn(qrkode('O-løyper')!)).toEqual(FASIT)
  })

  it('velger den minste versjonen teksten får plass i', () => {
    expect(qrkode('a'.repeat(14))).toHaveLength(21)
    expect(qrkode('a'.repeat(15))).toHaveLength(25)
    expect(qrkode('https://loyper.heimby.no/lop/481205')).toHaveLength(29)
    expect(qrkode('a'.repeat(MAKS_QR_BYTES))).toHaveLength(41)
  })

  it('sier fra når teksten er for lang, også når det er æøå som fyller', () => {
    expect(MAKS_QR_BYTES).toBe(106)
    expect(qrkode('a'.repeat(107))).toBeNull()
    expect(qrkode('ø'.repeat(54))).toBeNull()
  })
})
