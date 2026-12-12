import { describe, expect, it } from 'vitest'
import type { Løpsløype, Løpsresultat } from './klokkelop'
import { klokkestrekk } from './klokkestrekk'
import type { Sporpunkt } from './sporfil'

// Omtrent 1 m nord per 0,000009 grader, og 1 m øst per 0,000017 grader ved 58°.
const ved = (øst: number, nord: number): [number, number] => [58 + nord * 0.000009, 8 + øst * 0.000017]

const løype: Pick<Løpsløype, 'id' | 'navn' | 'poster'> = {
  id: 'A',
  navn: 'A',
  poster: [
    ['S', ...ved(0, 0), 's'],
    ['31', ...ved(0, 300), 'p'],
    ['32', ...ved(300, 300), 'p'],
    ['M', ...ved(300, 0), 'm'],
  ],
}

/** Et spor rett mellom stedene, 4 m/s. */
function langs(start: number, ...steder: [number, number][]): Sporpunkt[] {
  const ut: Sporpunkt[] = []
  let t = start
  for (let i = 1; i < steder.length; i++) {
    const [ax, ay] = steder[i - 1]
    const [bx, by] = steder[i]
    const lengde = Math.hypot(bx - ax, by - ay)
    const n = Math.max(1, Math.round(lengde / 10))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const s = k / n
      ut.push([...ved(ax + (bx - ax) * s, ay + (by - ay) * s), t + (lengde * s * 1000) / 4])
    }
    t += (lengde * 1000) / 4
  }
  return ut
}

const t0 = 1_780_000_000_000
// Ut av starten etter 60 m (15 s); midt i 31 etter 350 m, i 32 etter 650 m.
const spor = langs(t0, [0, -50], [0, 0], [0, 300], [300, 300], [300, 0], [300, -40])
const start = t0 / 1000 + 15
const resultat = (id: string, tider: number[], manuelle: number[] = []): Løpsresultat => ({
  id,
  navn: id,
  løype: 'A',
  løypenavn: 'A',
  start,
  tider,
  manuelle,
  ferdig: true,
  oppdatert: 0,
})
// Klokka stemplet 18 m før postene: 332 og 632 m ut i sporet, mål 912 m.
const kari = resultat('kari', [68, 143, 213])
const ola = resultat('ola', [70, 140, 220])

describe('strekktidene klokka får etter løpet', () => {
  it('flytter postene dit sporet var nærmest, og gir tiden bak og plassen per strekk', () => {
    const ut = klokkestrekk([kari, ola], 'kari', løype, 20, (r) => (r.id === 'kari' ? spor : null))
    // 350 m er 87,5 s ut i sporet, 72,5 s etter start; 650 m er 147,5 s.
    expect(ut).toEqual({ t: [73, 148, 213], b: [3, 5, 0], p: [2, 2, 1], s: 1, pl: 1, av: 2, bak: 0 })
  })

  it('lar en post stemplet for hånd stå', () => {
    const forHånd = { ...kari, manuelle: [0] }
    const ut = klokkestrekk([forHånd, ola], 'kari', løype, 20, () => spor)
    expect(ut?.t).toEqual([68, 148, 213])
  })

  it('gir klokkas egne tider uten spor, og null for et ukjent resultat', () => {
    expect(klokkestrekk([kari, ola], 'kari', løype, 20, () => null)?.s).toBe(0)
    expect(klokkestrekk([kari], 'ingen', løype, 20, () => spor)).toBeNull()
  })
})
