import { describe, expect, it } from 'vitest'
import {
  breddeFraHåndtak,
  bredderMedNyttPunkt,
  bredderUtenPunkt,
  hvittRundtKorridorer,
  iKorridor,
  kantpunkter,
  kartMmTilMeter,
  korridorRinger,
  meterTilKartMm,
  midtlinje,
  type Korridor,
} from './korridor'
import type { Punkt } from './types'

/** Arealet med fortegn: positivt mot klokka (y oppover). */
function areal(ring: Punkt[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    s += a.x * b.y - b.x * a.y
  }
  return s / 2
}

/** Om punktet er inne i ringene samlet, med partall-ulik. */
function inne(ringer: Punkt[][], p: Punkt): boolean {
  let n = 0
  for (const r of ringer) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!
      const b = r[(i + 1) % r.length]!
      if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) n++
    }
  }
  return n % 2 === 1
}

describe('korridorRinger', () => {
  it('gir en avlang ring med runde ender rundt et rett stykke', () => {
    const ringer = korridorRinger([{ punkter: [{ x: 0, y: 0 }, { x: 50, y: 0 }], bredder: [6, 6] }], 6)
    expect(ringer).toHaveLength(1)
    // Rektangelet 50 × 6 pluss en hel sirkel med radius 3.
    expect(Math.abs(Math.abs(areal(ringer[0]!)) - (50 * 6 + Math.PI * 9))).toBeLessThan(1)
    expect(areal(ringer[0]!)).toBeGreaterThan(0)
    expect(inne(ringer, { x: 25, y: 2.9 })).toBe(true)
    expect(inne(ringer, { x: 25, y: 3.1 })).toBe(false)
    expect(inne(ringer, { x: -2.9, y: 0 })).toBe(true)
    expect(inne(ringer, { x: -3.1, y: 0 })).toBe(false)
    // De rette sidene trenger ikke mange punkter.
    expect(ringer[0]!.length).toBeLessThan(200)
  })

  it('lar bredden gli jevnt fra punkt til punkt', () => {
    const k: Korridor = { punkter: [{ x: 0, y: 0 }, { x: 40, y: 0 }], bredder: [4, 12] }
    const ringer = korridorRinger([k], 6)
    // Midt på er bredden 8: fire til hver side.
    expect(inne(ringer, { x: 20, y: 3.8 })).toBe(true)
    expect(inne(ringer, { x: 20, y: 4.2 })).toBe(false)
    expect(inne(ringer, { x: 2, y: 2.6 })).toBe(false)
    expect(inne(ringer, { x: 38, y: 5.5 })).toBe(true)
  })

  it('runder svingen på utsiden og går ikke i spiss', () => {
    const k: Korridor = { punkter: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }], bredder: [6, 6, 6], kantet: true }
    const ringer = korridorRinger([k], 6)
    expect(ringer).toHaveLength(1)
    // Hjørnet på utsiden av en parallellforskjøvet linje ville stått i (33, −3).
    expect(inne(ringer, { x: 32.7, y: -2.7 })).toBe(false)
    expect(inne(ringer, { x: 32, y: -2 })).toBe(true)
    expect(inne(ringer, { x: 28, y: 2 })).toBe(true)
    expect(inne(ringer, { x: 26, y: 4 })).toBe(false)
  })

  it('slår sammen korridorer som krysser, til én åpning', () => {
    const ringer = korridorRinger(
      [
        { punkter: [{ x: -20, y: 0 }, { x: 20, y: 0 }] },
        { punkter: [{ x: 0, y: -20 }, { x: 0, y: 20 }] },
      ],
      4,
    )
    expect(ringer).toHaveLength(1)
    expect(inne(ringer, { x: 0, y: 0 })).toBe(true)
    expect(inne(ringer, { x: 1.5, y: 1.5 })).toBe(true)
    expect(inne(ringer, { x: 10, y: 10 })).toBe(false)
  })

  it('gir en øy av hvitt midt i en sløyfe', () => {
    const sløyfe: Korridor = {
      punkter: [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
        { x: 30, y: 30 },
        { x: 0, y: 30 },
        { x: 0, y: 0 },
      ],      kantet: true,
    }
    const ringer = korridorRinger([sløyfe], 4)
    expect(ringer).toHaveLength(2)
    expect(inne(ringer, { x: 15, y: 15 })).toBe(false)
    expect(inne(ringer, { x: 15, y: 0 })).toBe(true)
    expect(inne(ringer, { x: 0, y: 15 })).toBe(true)
    // Ytterkanten og øya går hver sin vei.
    expect(Math.sign(areal(ringer[0]!))).not.toBe(Math.sign(areal(ringer[1]!)))
  })

  it('gir en rund åpning for ett punkt, og ingenting uten punkter', () => {
    const ringer = korridorRinger([{ punkter: [{ x: 5, y: 5 }], bredder: [10] }], 6)
    expect(Math.abs(areal(ringer[0]!))).toBeCloseTo(Math.PI * 25, 0)
    expect(korridorRinger([{ punkter: [] }], 6)).toEqual([])
    expect(korridorRinger([], 6)).toEqual([])
  })

  it('tåler en lang korridor i et stort kart', () => {
    const punkter = Array.from({ length: 40 }, (_, i) => ({ x: i * 20, y: (i % 2) * 400 }))
    const ringer = korridorRinger([{ punkter, kantet: true }], 3)
    expect(ringer.length).toBeGreaterThan(0)
    expect(korridorRinger([{ punkter }], 3).length).toBeGreaterThan(0)
    expect(inne(ringer, { x: 10, y: 200 })).toBe(true)
  })
})

describe('myke svinger', () => {
  const punkter = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }, { x: 60, y: 30 }]

  it('går gjennom alle punktene, men kutter ikke hjørnene i rette stykker', () => {
    const kurve = midtlinje({ punkter })
    for (const p of punkter) expect(kurve).toContainEqual(p)
    expect(kurve.length).toBeGreaterThan(40)
    // Ingen knekk: retningen dreier lite fra bit til bit.
    let størst = 0
    for (let i = 2; i < kurve.length; i++) {
      const a = Math.atan2(kurve[i - 1]!.y - kurve[i - 2]!.y, kurve[i - 1]!.x - kurve[i - 2]!.x)
      const b = Math.atan2(kurve[i]!.y - kurve[i - 1]!.y, kurve[i]!.x - kurve[i - 1]!.x)
      størst = Math.max(størst, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))))
    }
    expect(størst).toBeLessThan(0.25)
    expect(midtlinje({ punkter, kantet: true })).toEqual(punkter)
  })

  it('lar korridoren følge kurven', () => {
    const myk = korridorRinger([{ punkter, bredder: [4, 4, 4, 4] }], 4)
    const kantet = korridorRinger([{ punkter, bredder: [4, 4, 4, 4], kantet: true }], 4)
    // Kurven buer ut forbi det rette stykket før svingen; de rette stykkene gjør det ikke.
    const utenfor = midtlinje({ punkter }).find((p) => p.y < -0.5)
    expect(utenfor).toBeDefined()
    expect(inne(myk, utenfor!)).toBe(true)
    expect(inne(myk, { x: 30, y: 0 })).toBe(true)
    expect(inne(kantet, { x: 15, y: -2.5 })).toBe(false)
  })

  it('setter breddeknottene på tvers av kurven', () => {
    const k: Korridor = { punkter, bredder: [4, 6, 4, 4] }
    const kant = kantpunkter(k, 1, 4)!
    expect(Math.hypot(kant.venstre.x - 30, kant.venstre.y)).toBeCloseTo(3)
    // Knotten står på kanten av korridoren, ikke inne i den.
    const litt = (p: Punkt, f: number) => ({ x: 30 + (p.x - 30) * f, y: p.y * f })
    const ringer = korridorRinger([k], 4)
    expect(inne(ringer, litt(kant.venstre, 0.93))).toBe(true)
    expect(inne(ringer, litt(kant.venstre, 1.07))).toBe(false)
  })
})

describe('hvittRundtKorridorer', () => {
  it('fyller alt utenfor korridoren, også langt unna', () => {
    const k = [{ punkter: [{ x: 0, y: 0 }, { x: 50, y: 0 }] }]
    const hvitt = hvittRundtKorridorer(k, 6)
    expect(inne(hvitt, { x: 25, y: 0 })).toBe(false)
    expect(inne(hvitt, { x: 25, y: 10 })).toBe(true)
    expect(inne(hvitt, { x: 900, y: -700 })).toBe(true)
    expect(hvittRundtKorridorer([], 6)).toEqual([])
  })
})

describe('iKorridor', () => {
  it('svarer som ringene', () => {
    const k = [{ punkter: [{ x: 0, y: 0 }, { x: 40, y: 0 }], bredder: [4, 12] }]
    expect(iKorridor(k, 6, { x: 20, y: 3.9 })).toBe(true)
    expect(iKorridor(k, 6, { x: 20, y: 4.1 })).toBe(false)
  })
})

describe('bredder og håndtak', () => {
  const k: Korridor = { punkter: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }], bredder: [4, 8, 6] }

  it('regner mellom meter i terrenget og millimeter i kartet', () => {
    expect(meterTilKartMm(60, 10000)).toBe(6)
    expect(kartMmTilMeter(6, 15000)).toBe(90)
  })

  it('gir et nytt punkt bredden midt mellom naboene', () => {
    expect(bredderMedNyttPunkt(k, 0, 6)).toEqual([4, 6, 8, 6])
    expect(bredderMedNyttPunkt({ punkter: k.punkter }, 1, 6)).toEqual([6, 6, 6, 6])
    expect(bredderUtenPunkt(k, 1, 6)).toEqual([4, 6])
  })

  it('setter håndtakene en halv bredde ut på hver side', () => {
    expect(kantpunkter(k, 1, 6)).toEqual({ venstre: { x: 10, y: 4 }, høyre: { x: 10, y: -4 } })
    expect(breddeFraHåndtak(k, 1, { x: 10, y: 7 })).toBe(14)
    expect(breddeFraHåndtak(k, 1, { x: 10, y: 0 })).toBe(0.5)
  })
})
