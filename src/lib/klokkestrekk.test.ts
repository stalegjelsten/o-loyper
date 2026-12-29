import { describe, expect, it } from 'vitest'
import type { Løpsløype, Løpsresultat } from './klokkelop'
import { klokkestrekk } from './klokkestrekk'

const løype: Pick<Løpsløype, 'poster'> = {
  poster: [
    ['S', 58, 8, 's'],
    ['31', 58.0027, 8, 'p'],
    ['32', 58.0027, 8.0051, 'p'],
    ['M', 58, 8.0051, 'm'],
  ],
}

const resultat = (id: string, tider: number[], manuelle: number[] = []): Løpsresultat => ({
  id,
  navn: id,
  løype: 'A',
  løypenavn: 'A',
  start: 1_780_000_015,
  tider,
  manuelle,
  ferdig: true,
  oppdatert: 0,
})
const kari = resultat('kari', [73, 148, 213])
const ola = resultat('ola', [70, 140, 220])

describe('strekktidene klokka får etter løpet', () => {
  it('er tidene i resultatlista, med tiden bak og plassen per strekk', () => {
    const ut = klokkestrekk([kari, ola], 'kari', løype, true)
    expect(ut).toEqual({ t: [73, 148, 213], b: [3, 5, 0], p: [2, 2, 1], s: 1, pl: 1, av: 2, bak: 0 })
  })

  it('sier fra når serveren ikke har sporet, og gir null for et ukjent resultat', () => {
    expect(klokkestrekk([kari, ola], 'kari', løype, false)?.s).toBe(0)
    expect(klokkestrekk([kari], 'ingen', løype, true)).toBeNull()
  })
})
