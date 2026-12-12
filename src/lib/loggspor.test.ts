import { describe, expect, it } from 'vitest'
import {
  SPOR_HULL_MS,
  SPORFARGER,
  delISegmenter,
  erMittSpor,
  sporvalg,
} from './loggspor'

describe('erMittSpor', () => {
  it('kjenner igjen telefonens eget spor og klokka med samme navn', () => {
    expect(erMittSpor({ enhet: 'e1', navn: 'Kari' }, 'e1', 'Ola')).toBe(true)
    expect(erMittSpor({ enhet: 'klokke-abc', navn: 'Ola' }, 'e1', 'Ola')).toBe(true)
    expect(erMittSpor({ enhet: 'e2', navn: 'Ola' }, 'e1', 'Ola')).toBe(false)
    expect(erMittSpor({ enhet: 'klokke-abc', navn: 'Kari' }, 'e1', 'Ola')).toBe(false)
    expect(erMittSpor({ enhet: 'klokke-abc', navn: '' }, undefined, undefined)).toBe(false)
  })
})

describe('sporvalg', () => {
  it('sorterer på navn, gir farger og hopper over tomme spor', () => {
    const valg = sporvalg([
      { enhet: 'b', navn: 'Øyvind', punkter: [[1, 1, 5]] },
      { enhet: 'a', navn: 'Kari', punkter: [[1, 1, 1], [2, 2, 9]] },
      { enhet: 'c', navn: 'Tom', punkter: [] },
    ])
    expect(valg.map((v) => v.navn)).toEqual(['Kari', 'Øyvind'])
    expect(valg[0]).toMatchObject({ farge: SPORFARGER[0], antall: 2, start: 1, sist: 9 })
    expect(valg[1].farge).toBe(SPORFARGER[1])
  })
})

describe('delISegmenter', () => {
  it('deler sporet der det er et hull i tid', () => {
    const seg = delISegmenter(
      [
        [1, 1, 0],
        [2, 2, 60_000],
        [3, 3, 60_000 + SPOR_HULL_MS + 1],
      ],
      (lat, lon) => `${lat},${lon}`,
    )
    expect(seg).toEqual([['1,1', '2,2'], ['3,3']])
  })

  it('gir ingenting for et tomt spor', () => {
    expect(delISegmenter([], (a) => a)).toEqual([])
  })
})
