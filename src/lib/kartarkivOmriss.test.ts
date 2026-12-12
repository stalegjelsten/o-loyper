import { describe, expect, it } from 'vitest'
import type { Kartindeks, SymbolRolle } from './kartgjenkjenning'
import { kurveomrissMm, type Mm } from './kartarkivOmriss'
import { MAKS_OMRISSPUNKTER } from './kartarkiv'

/** En indeks med bare det `kurveomrissMm` leser: linjene og rollen til symbolet. */
function indeks(linjer: { rolle: SymbolRolle; punkter: Mm[] }[]): Kartindeks {
  const roller: SymbolRolle[] = ['kurve', 'linje']
  const koord: number[] = []
  const start: number[] = []
  const antall: number[] = []
  const symIdx: number[] = []
  for (const l of linjer) {
    start.push(koord.length)
    antall.push(l.punkter.length)
    symIdx.push(roller.indexOf(l.rolle))
    for (const p of l.punkter) koord.push(p.x, p.y)
  }
  return {
    symboler: roller.map((rolle) => ({ iof: '', rolle, prioritet: 5 })),
    koord: new Float32Array(koord),
    start: new Uint32Array(start),
    antall: new Uint16Array(antall),
    symIdx: new Uint16Array(symIdx),
  } as unknown as Kartindeks
}

/** Bølgete kurver tett i tett over et L-formet kart: 200 × 200 mm uten øvre høyre firedel. */
function lkart(): { rolle: SymbolRolle; punkter: Mm[] }[] {
  const ut: { rolle: SymbolRolle; punkter: Mm[] }[] = []
  for (let y = 0; y <= 200; y += 4) {
    const bredde = y > 100 ? 100 : 200
    const punkter: Mm[] = []
    for (let x = 0; x <= bredde; x += 5) punkter.push({ x, y: y + Math.sin(x / 10) })
    ut.push({ rolle: 'kurve', punkter })
  }
  return ut
}

const inni = (ring: Mm[], p: Mm) => {
  let inne = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inne = !inne
  }
  return inne
}

describe('kurveomrissMm', () => {
  it('følger kartet og hopper over tegnforklaringen', () => {
    // Korte kurvestreker i tegnforklaringen til høyre for kartet, og en
    // lengre som står for seg.
    const forklaring = [
      ...Array.from({ length: 6 }, (_, i) => ({
        rolle: 'kurve' as const,
        punkter: [{ x: 230, y: 180 - i * 3 }, { x: 238, y: 180 - i * 3 }],
      })),
      { rolle: 'kurve' as const, punkter: [{ x: 260, y: 20 }, { x: 280, y: 20 }] },
    ]
    const ring = kurveomrissMm(indeks([...lkart(), ...forklaring]))!
    expect(ring).not.toBeNull()
    expect(ring.length).toBeLessThanOrEqual(MAKS_OMRISSPUNKTER)
    expect(inni(ring, { x: 50, y: 50 })).toBe(true)
    expect(inni(ring, { x: 150, y: 50 })).toBe(true)
    expect(inni(ring, { x: 50, y: 150 })).toBe(true)
    // L-en: øvre høyre firedel er ikke kart.
    expect(inni(ring, { x: 160, y: 160 })).toBe(false)
    expect(inni(ring, { x: 234, y: 175 })).toBe(false)
    expect(inni(ring, { x: 270, y: 20 })).toBe(false)
    // Kanten ligger tett på kurvene.
    for (const p of ring) {
      expect(p.x).toBeGreaterThan(-6)
      expect(p.x).toBeLessThan(206)
      expect(p.y).toBeGreaterThan(-6)
      expect(p.y).toBeLessThan(207)
    }
  })

  it('ser bort fra rammer tegnet med kurvesymbolet', () => {
    // Et tittelfelt i hjørnet som ikke er kart, med ramme i kurvesymbolet,
    // tett inntil kurvene (som på Føreid-Grostøl).
    const ramme = {
      rolle: 'kurve' as const,
      punkter: [
        { x: 105, y: 105 },
        { x: 200, y: 105 },
        { x: 200, y: 200 },
        { x: 105, y: 200 },
        { x: 105, y: 105 },
      ],
    }
    const ring = kurveomrissMm(indeks([...lkart(), ramme]))!
    expect(ring).not.toBeNull()
    expect(inni(ring, { x: 50, y: 150 })).toBe(true)
    expect(inni(ring, { x: 160, y: 160 })).toBe(false)
  })

  it('tar med et parti uten kurver i kanten av kartet', () => {
    // Bygninger tett i tett rett øst for kurvene, uten kurver (en by), som
    // på et kart over en by.
    const bygninger = Array.from({ length: 15 * 20 }, (_, n) => {
      const x = 204 + (n % 15) * 6
      const y = Math.floor(n / 15) * 5
      return {
        rolle: 'linje' as const,
        punkter: [
          { x, y },
          { x: x + 3, y },
          { x: x + 3, y: y + 3 },
          { x, y: y + 3 },
          { x, y },
        ],
      }
    })
    const ring = kurveomrissMm(indeks([...lkart(), ...bygninger]))!
    expect(ring).not.toBeNull()
    expect(inni(ring, { x: 50, y: 50 })).toBe(true)
    expect(inni(ring, { x: 250, y: 50 })).toBe(true)
    expect(inni(ring, { x: 150, y: 170 })).toBe(false)
  })

  it('gir opp når resten av kartet ligger utenfor kurvene', () => {
    // Stier og bygninger i et område uten kurver, som et sprintkart.
    const stier = Array.from({ length: 40 }, (_, i) => ({
      rolle: 'linje' as const,
      punkter: Array.from({ length: 20 }, (_, k) => ({ x: 400 + k * 5, y: i * 5 })),
    }))
    expect(kurveomrissMm(indeks([...lkart(), ...stier]))).toBeNull()
  })

  it('gir opp uten nok kurver', () => {
    expect(kurveomrissMm(indeks(lkart().slice(0, 3)))).toBeNull()
  })
})
