import { describe, expect, it } from 'vitest'
import { isom2030Norge, rensSymboljustering, symbolskala, type Kartsymbol } from './symboljustering'

const sym = (nummer: string, navn: string, type: number, strek?: number, tagg?: number): Kartsymbol => ({
  nummer,
  navn,
  type,
  ...(strek !== undefined ? { strek } : {}),
  ...(tagg !== undefined ? { tagg } : {}),
})

describe('symboljustering', () => {
  it('renser bort det som ikke gjør noe', () => {
    expect(rensSymboljustering({ '101.0': {}, '201.0': { tagg: 0.33, strek: 'x' } })).toEqual({ '201.0': { tagg: 0.33 } })
    expect(rensSymboljustering({ '101.0': { overtrykk: false } })).toBeUndefined()
    expect(rensSymboljustering(null)).toBeUndefined()
  })

  it('gir Norges forslag til ISOM 2030 for symbolene i kartet', () => {
    const symboler = [
      sym('101.0', 'Høydekurve', 2, 0.14),
      sym('102.0', 'Tellekurve', 2, 0.25),
      sym('201.0', 'Stup', 2, 0.35, 0.5),
      sym('202.0', 'Skrent', 2, 0.25),
      sym('202.1', 'Skrent med tagger', 2, 0.25, 0.4),
      sym('203.0', 'Liten skrent', 2, 0.25, 0.3),
      sym('308.0', 'Myr', 3),
      sym('309.0', 'Smal myr', 2, 0.25),
      sym('401.0', 'Åpen mark', 3),
    ]
    expect(isom2030Norge(symboler)).toEqual({
      '101.0': { overtrykk: true },
      '102.0': { overtrykk: true },
      '201.0': { tagg: 0.33 },
      '202.1': { tagg: 0.33, strek: 0.18 },
      '308.0': { overtrykk: true },
      '309.0': { overtrykk: true },
    })
  })

  it('forstørrer målene som kartets symboler', () => {
    const symboler = [sym('101.0', 'Høydekurve', 2, 0.21), sym('202.1', 'Skrent med tagger', 2, 0.375, 0.6)]
    expect(symbolskala(symboler)).toBe(1.5)
    expect(isom2030Norge(symboler, 1.5)['202.1']).toEqual({ tagg: 0.495, strek: 0.27 })
  })
})
