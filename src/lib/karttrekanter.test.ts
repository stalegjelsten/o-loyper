import { describe, expect, it } from 'vitest'
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './trykk/bane'
import {
  ENDE_BUTT,
  ENDE_RUND,
  HJØRNE_GJÆRET,
  HJØRNE_RUNDT,
  HJØRNE_SKÅRET,
  Tegneliste,
} from './trykk/tegneliste'
import {
  byggKartgeometri,
  FYLL,
  forenkle,
  geometriutstrekning,
  GROV_FYLL,
  GROV_STREK,
  HJØRNEBYTE,
  KANT,
  Klippflate,
  objektbiter,
  omrissOgHull,
  RUND,
  SIDE_MIDT,
  STREK,
  type Kartgeometri,
  type Slag,
} from './karttrekanter'

const FARGER = [
  { nummer: 1, orden: 0 },
  { nummer: 2, orden: 1 },
]
const U = { minX: 0, minY: 0, maxX: 100, maxY: 100 }

const firkant = (x0: number, y0: number, x1: number, y1: number, medKlokka = false): Bane => {
  const p = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]
  if (medKlokka) p.reverse()
  return [FLYTT, ...p[0]!, LINJE, ...p[1]!, LINJE, ...p[2]!, LINJE, ...p[3]!, LUKK]
}

/** En sirkel av fire kurver, slik symbolene kommer fra karttegneren. */
const sirkel = (cx: number, cy: number, r: number): Bane => {
  const k = r * 0.5523
  return [
    FLYTT, cx + r, cy,
    KURVE, cx + r, cy + k, cx + k, cy + r, cx, cy + r,
    KURVE, cx - k, cy + r, cx - r, cy + k, cx - r, cy,
    KURVE, cx - r, cy - k, cx - k, cy - r, cx, cy - r,
    KURVE, cx + k, cy - r, cx + r, cy - k, cx + r, cy,
    LUKK,
  ]
}

function bygg(tegn: (l: Tegneliste) => void, kanter = true): Kartgeometri {
  const l = new Tegneliste()
  tegn(l)
  return byggKartgeometri(l, FARGER, (nr) => [nr / 10, 0, 0], U, { kanter })
}

/** Hjørnet slik skyggeleggeren ser det: plassen med forskyvningen lagt til. */
function hjørne(g: Kartgeometri, i: number): { x: number; y: number; side: number } {
  const f = new Float32Array(g.hjørner)
  const h = new Int16Array(g.hjørner)
  const a = h[i * 6 + 4]!
  const b = h[i * 6 + 5]!
  return {
    x: f[i * 3]! + (a >> 1) * 0.002 + g.midt[0],
    y: f[i * 3 + 1]! + (b >> 1) * 0.002 + g.midt[1],
    side: (a & 1) | ((b & 1) << 1),
  }
}

function trekanter(g: Kartgeometri, ...slag: Slag[]) {
  const idx = new Uint32Array(g.indekser)
  const ut: { x: number; y: number; side: number }[][] = []
  for (const l of g.lag) {
    for (const b of l.biter) {
      if (!slag.includes(b.slag)) continue
      for (let i = b.fra; i < b.fra + b.antall; i += 3) {
        ut.push([hjørne(g, idx[i]!), hjørne(g, idx[i + 1]!), hjørne(g, idx[i + 2]!)])
      }
    }
  }
  return ut
}

const areal = (g: Kartgeometri, ...slag: Slag[]) =>
  trekanter(g, ...slag).reduce(
    (sum, [a, b, c]) =>
      sum + Math.abs((b!.x - a!.x) * (c!.y - a!.y) - (c!.x - a!.x) * (b!.y - a!.y)) / 2,
    0,
  )

/** Om punktet er dekket av en av trekantene. */
function dekket(g: Kartgeometri, x: number, y: number, ...slag: Slag[]): boolean {
  return trekanter(g, ...slag).some(([a, b, c]) => {
    const s = (p: { x: number; y: number }, q: { x: number; y: number }) =>
      (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)
    // Tre like hjørner er en trekant som er nullet ut, og dekker ingenting.
    if (a!.x === b!.x && a!.y === b!.y && b!.x === c!.x && b!.y === c!.y) return false
    const d = [s(a!, b!), s(b!, c!), s(c!, a!)]
    return d.every((v) => v >= -1e-9) || d.every((v) => v <= 1e-9)
  })
}

describe('flater', () => {
  it('fyller en firkant, og lar hullet stå tomt', () => {
    const g = bygg((l) => l.fyll(1, [...firkant(10, 10, 30, 30), ...firkant(15, 15, 20, 20)], true))
    expect(areal(g, FYLL)).toBeCloseTo(400 - 25, 2)
    expect(dekket(g, 12, 12, FYLL)).toBe(true)
    expect(dekket(g, 17, 17, FYLL)).toBe(false)
  })

  it('en flate inne i et hull er fylt', () => {
    const g = bygg((l) =>
      l.fyll(1, [...firkant(10, 10, 30, 30), ...firkant(14, 14, 26, 26), ...firkant(18, 18, 22, 22)], true),
    )
    expect(areal(g, FYLL)).toBeCloseTo(400 - 144 + 16, 2)
  })

  it('uten partall-ulik er bare en ring motsatt vei et hull', () => {
    const samme = bygg((l) => l.fyll(1, [...firkant(10, 10, 30, 30), ...firkant(15, 15, 20, 20)]))
    const motsatt = bygg((l) => l.fyll(1, [...firkant(10, 10, 30, 30), ...firkant(15, 15, 20, 20, true)]))
    expect(dekket(samme, 17, 17, FYLL)).toBe(true)
    expect(dekket(motsatt, 17, 17, FYLL)).toBe(false)
  })

  it('kanten kan utelates på en tett skjerm', () => {
    const tegn = (l: Tegneliste) => l.fyll(1, firkant(10, 10, 30, 30), true)
    expect(trekanter(bygg(tegn), KANT).length).toBeGreaterThan(0)
    expect(trekanter(bygg(tegn, false), KANT)).toHaveLength(0)
  })

  it('en prikk er en vifte fra midten, i strekene', () => {
    const g = bygg((l) => l.fyll(1, sirkel(50, 50, 0.3)))
    expect(trekanter(g, FYLL)).toHaveLength(0)
    const t = trekanter(g, STREK)
    expect(t.every((h) => h.filter((p) => p.side === SIDE_MIDT).length === 1)).toBe(true)
    expect(areal(g, STREK)).toBeGreaterThan(Math.PI * 0.09 * 0.85)
    expect(areal(g, STREK)).toBeLessThan(Math.PI * 0.09 * 1.02)
  })
})

describe('streker', () => {
  it('en rett strek har bredden og lengden den skal', () => {
    const g = bygg((l) => l.strek(1, [FLYTT, 10, 10, LINJE, 30, 10], 0.5, ENDE_BUTT, HJØRNE_SKÅRET))
    expect(trekanter(g, STREK)).toHaveLength(2)
    expect(areal(g, STREK)).toBeCloseTo(10, 1)
    expect(dekket(g, 20, 10.24, STREK)).toBe(true)
    expect(dekket(g, 20, 10.26, STREK)).toBe(false)
    expect(dekket(g, 30.1, 10, STREK, RUND)).toBe(false)
  })

  it('runde ender på en tynn strek står for seg, og er med i en bred', () => {
    const strek = (b: number) =>
      bygg((l) => l.strek(1, [FLYTT, 10, 10, LINJE, 30, 10], b, ENDE_RUND, HJØRNE_RUNDT))
    const tynn = strek(0.2)
    expect(dekket(tynn, 30.05, 10, STREK)).toBe(false)
    expect(dekket(tynn, 30.05, 10, RUND)).toBe(true)
    expect(dekket(strek(1), 30.3, 10, STREK)).toBe(true)
  })

  it('hjørnet er spisst, skåret eller rundt', () => {
    const vinkel: Bane = [FLYTT, 10, 10, LINJE, 20, 10, LINJE, 20, 20]
    const med = (hjørne: number) => bygg((l) => l.strek(1, vinkel, 2, ENDE_BUTT, hjørne))
    // Ytterst i hjørnet, nær spissen i (21, 9).
    expect(dekket(med(HJØRNE_GJÆRET), 20.9, 9.1, STREK)).toBe(true)
    expect(dekket(med(HJØRNE_SKÅRET), 20.9, 9.1, STREK)).toBe(false)
    expect(dekket(med(HJØRNE_RUNDT), 20.9, 9.1, STREK)).toBe(false)
    // Midt på buen, forbi det skårede hjørnet.
    expect(dekket(med(HJØRNE_RUNDT), 20.65, 9.35, STREK)).toBe(true)
    expect(dekket(med(HJØRNE_SKÅRET), 20.65, 9.35, STREK)).toBe(false)
  })

  it('en lukket strek går helt rundt', () => {
    const g = bygg((l) => l.strek(1, firkant(10, 10, 20, 20), 1, ENDE_BUTT, HJØRNE_GJÆRET))
    expect(dekket(g, 10, 15, STREK)).toBe(true)
    expect(dekket(g, 9.6, 9.6, STREK)).toBe(true)
    expect(dekket(g, 15, 15, STREK)).toBe(false)
  })

  it('en strek uten bredde og en uten lengde gir ingenting', () => {
    const g = bygg((l) => l.strek(1, [FLYTT, 10, 10, LINJE, 10, 10], 1, ENDE_BUTT, HJØRNE_SKÅRET))
    expect(g.lag).toHaveLength(0)
    expect(g.indekser.byteLength).toBe(0)
  })
})

describe('klipp', () => {
  const skravur: Bane = []
  for (let y = 5; y < 40; y += 2) skravur.push(FLYTT, 0, y, LINJE, 60, y)

  it('skravuren stopper ved kanten, og ved hullet', () => {
    const g = bygg((l) =>
      l.klipp(1, [...firkant(10, 10, 30, 30), ...firkant(18, 10.5, 22, 29.5)], [
        { t: 'strek', bane: skravur, bredde: 0.2, ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET },
      ]),
    )
    expect(dekket(g, 12, 15, STREK)).toBe(true)
    expect(dekket(g, 20, 15, STREK)).toBe(false)
    expect(dekket(g, 25, 15, STREK)).toBe(true)
    expect(dekket(g, 9, 15, STREK)).toBe(false)
    expect(dekket(g, 31, 15, STREK)).toBe(false)
    expect(dekket(g, 20, 7, STREK)).toBe(false)
  })

  it('et klipp i et klipp gir det begge dekker', () => {
    const g = bygg((l) =>
      l.klipp(1, firkant(10, 10, 30, 30), [
        {
          t: 'klipp',
          klipp: firkant(20, 0, 50, 50),
          innhold: [{ t: 'strek', bane: skravur, bredde: 0.2, ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET }],
        },
      ]),
    )
    expect(dekket(g, 25, 15, STREK)).toBe(true)
    expect(dekket(g, 15, 15, STREK)).toBe(false)
    expect(dekket(g, 35, 15, STREK)).toBe(false)
  })

  it('prikkene er med når midten er innenfor', () => {
    const g = bygg((l) =>
      l.klipp(1, firkant(10, 10, 30, 30), [
        { t: 'fyll', bane: [...sirkel(15, 15, 0.2), ...sirkel(5, 5, 0.2)], jevnOdde: false },
      ]),
    )
    expect(dekket(g, 15, 15, STREK)).toBe(true)
    expect(dekket(g, 5, 5, STREK)).toBe(false)
  })

  it('flata svarer som en vanlig punkt-i-flate-prøve', () => {
    const ring = Array.from({ length: 80 }, (_, i) => {
      const a = (i / 80) * 2 * Math.PI
      const r = 10 + 4 * Math.sin(7 * a)
      return [r * Math.cos(a), r * Math.sin(a)]
    })
    const f = new Klippflate([ring.flat()])
    for (let i = 0; i < 400; i++) {
      const x = ((i * 37) % 300) / 10 - 15 + 0.013
      const y = ((i * 91) % 300) / 10 - 15 + 0.017
      let inni = false
      for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
        const [xa, ya] = ring[a]!
        const [xb, yb] = ring[b]!
        if (ya! > y !== yb! > y && x < ((xb! - xa!) * (y - ya!)) / (yb! - ya!) + xa!) inni = !inni
      }
      expect(f.inni(x, y)).toBe(inni)
    }
  })
})

describe('geometrien', () => {
  it('har det nederste fargelaget først, og bare farger som er i bruk', () => {
    const g = bygg((l) => {
      l.fyll(1, firkant(0, 0, 10, 10), true)
      l.fyll(2, firkant(0, 0, 10, 10), true)
    })
    expect(g.lag.map((l) => l.farge[0])).toEqual([0.2, 0.1])
    expect(bygg((l) => l.fyll(2, firkant(0, 0, 10, 10), true)).lag).toHaveLength(1)
  })

  it('boksen til en bit dekker alt i den', () => {
    const g = bygg((l) => {
      for (let i = 0; i < 9; i++) {
        l.strek(1, [FLYTT, i * 11, 5, LINJE, i * 11 + 8, 90 - i * 9, LINJE, i * 11, 95], 1.5, ENDE_RUND, HJØRNE_GJÆRET)
        l.fyll(2, firkant(i * 10, i * 10, i * 10 + 60, i * 10 + 7), true)
      }
    })
    const idx = new Uint32Array(g.indekser)
    let antall = 0
    for (const l of g.lag) {
      for (const b of l.biter) {
        antall += b.antall
        if (b.slag === KANT) continue
        for (let i = b.fra; i < b.fra + b.antall; i++) {
          const h = hjørne(g, idx[i]!)
          expect(h.x - g.midt[0]).toBeGreaterThanOrEqual(b.boks[0] - 0.003)
          expect(h.y - g.midt[1]).toBeGreaterThanOrEqual(b.boks[1] - 0.003)
          expect(h.x - g.midt[0]).toBeLessThanOrEqual(b.boks[2] + 0.003)
          expect(h.y - g.midt[1]).toBeLessThanOrEqual(b.boks[3] + 0.003)
        }
      }
    }
    expect(antall).toBe(idx.length)
    expect(Math.max(...idx)).toBeLessThan(g.hjørner.byteLength / HJØRNEBYTE)
  })

  it('den grove utgaven har færre trekanter og nesten det samme arealet', () => {
    const bølge: Bane = [FLYTT, 0, 20]
    for (let i = 1; i <= 400; i++) bølge.push(LINJE, i / 5, 20 + 6 * Math.sin(i / 12) + 0.04 * (i % 2))
    const g = bygg((l) => {
      l.strek(1, bølge, 0.3, ENDE_BUTT, HJØRNE_RUNDT)
      l.fyll(2, [...bølge, LINJE, 80, 60, LINJE, 0, 60, LUKK], true)
    })
    expect(trekanter(g, GROV_STREK).length).toBeLessThan(trekanter(g, STREK).length / 2)
    expect(areal(g, GROV_STREK) / areal(g, STREK)).toBeCloseTo(1, 1)
    expect(trekanter(g, GROV_FYLL).length).toBeLessThan(trekanter(g, FYLL).length / 2)
    expect(areal(g, GROV_FYLL) / areal(g, FYLL)).toBeCloseTo(1, 1)
  })

  it('en grov lukket strek er fortsatt lukket', () => {
    const g = bygg((l) => l.strek(1, sirkel(50, 50, 10), 0.5, ENDE_BUTT, HJØRNE_RUNDT))
    for (let a = 0; a < 360; a += 7) {
      const v = (a / 180) * Math.PI
      expect(dekket(g, 50 + 9.95 * Math.cos(v), 50 + 9.95 * Math.sin(v), GROV_STREK)).toBe(true)
    }
  })

  it('utstrekningen følger omregningen', () => {
    const g = bygg((l) => l.fyll(1, firkant(10, 20, 30, 60), true))
    const [minX, minY, maxX, maxY] = geometriutstrekning(g, (x, y) => [2 * y, 1000 - x])
    expect([minX, minY, maxX, maxY].map((v) => Math.round(v))).toEqual([40, 970, 120, 990])
  })

  it('det hvite rundt et utsnitt ligger øverst, og teller ikke i utstrekningen', () => {
    const l = new Tegneliste()
    l.fyll(1, firkant(0, 0, 100, 100), true)
    const g = byggKartgeometri(l, FARGER, () => [0, 0, 0], U, { utsnitt: { minX: 20, minY: 20, maxX: 60, maxY: 70 } })
    expect(g.lag).toHaveLength(2)
    expect(g.lag[1]!.farge).toEqual([1, 1, 1])
    const hvitt = { ...g, lag: [g.lag[1]!] }
    expect(dekket(hvitt, 40, 40, FYLL)).toBe(false)
    expect(dekket(hvitt, 40, 40, GROV_FYLL)).toBe(false)
    expect(dekket(hvitt, 80, 40, FYLL)).toBe(true)
    expect(dekket(hvitt, 80, 40, GROV_FYLL)).toBe(true)
    expect(geometriutstrekning(g, (x, y) => [x, y]).map((v) => Math.round(v))).toEqual([0, 0, 100, 100])
  })

  it('et tomt kart gir ingen lag', () => {
    const g = byggKartgeometri(new Tegneliste(), FARGER, () => [0, 0, 0], {
      minX: Infinity,
      minY: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
    })
    expect(g.lag).toEqual([])
    expect(g.midt).toEqual([0, 0])
  })
})

describe('forenkling og hull', () => {
  it('tar bort punkter på linja, men aldri så ringen mister arealet', () => {
    expect(forenkle([0, 0, 5, 0.001, 10, 0], false, 0.02)).toEqual([0, 0, 10, 0])
    expect(forenkle([0, 0, 10, 0, 10, 10, 0, 10, 0, 0], true, 0.02)).toEqual([0, 0, 10, 0, 10, 10, 0, 10])
    const smal = [0, 0, 10, 0.001, 20, 0, 10, -0.001]
    expect(forenkle(smal, true, 0.02).length).toBeGreaterThanOrEqual(6)
  })

  it('hullet hører til det minste omrisset rundt det', () => {
    const ring = (a: number, b: number) => [a, a, b, a, b, b, a, b]
    const g = omrissOgHull([ring(12, 13), ring(0, 40), ring(5, 35), ring(10, 30)], true)
    expect(g.map((r) => r.length)).toEqual([2, 2])
    expect(g.find((r) => r[0]![0] === 10)![1]![0]).toBe(12)
    expect(g.find((r) => r[0]![0] === 0)![1]![0]).toBe(5)
  })
})

describe('objektene i geometrien', () => {
  const medObjekter = () => {
    const l = new Tegneliste()
    l.objekt = 7
    l.fyll(1, firkant(10, 10, 20, 20), true)
    l.strek(2, [FLYTT, 0, 0, LINJE, 90, 90], 0.5, ENDE_RUND, HJØRNE_RUNDT)
    l.objekt = 3
    l.fyll(1, firkant(30, 30, 40, 40), true)
    l.klipp(1, firkant(50, 50, 60, 60), [
      { t: 'strek', bane: [FLYTT, 0, 55, LINJE, 99, 55], bredde: 0.2, ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET },
    ])
    l.objekt = 7
    l.fyll(1, sirkel(80, 20, 0.3))
    return byggKartgeometri(l, FARGER, () => [0, 0, 0], U)
  }

  it('hver indeks hører til ett objekt, og bitene dekker alt', () => {
    const g = medObjekter()
    const eier = new Map<number, number>()
    for (const o of [3, 7]) {
      for (const [fra, antall] of objektbiter(g, o)) {
        for (let i = fra; i < fra + antall; i++) {
          expect(eier.has(i)).toBe(false)
          eier.set(i, o)
        }
      }
    }
    expect(eier.size).toBe(g.indekser.byteLength / 4)
    expect(objektbiter(g, 5)).toEqual([])
  })

  it('uten bitene til ett objekt står bare det andre igjen', () => {
    const g = medObjekter()
    const idx = new Uint32Array(g.indekser)
    for (const [fra, antall] of objektbiter(g, 7)) idx.fill(0, fra, fra + antall)
    expect(dekket(g, 15, 15, FYLL)).toBe(false)
    expect(dekket(g, 45, 45, STREK)).toBe(false)
    expect(dekket(g, 80, 20, STREK)).toBe(false)
    expect(dekket(g, 35, 35, FYLL)).toBe(true)
    // Skravuren i et klipp hører til objektet klippet hører til.
    expect(dekket(g, 55, 55, STREK)).toBe(true)
  })

  it('et kart som ikke skal redigeres, har dem ikke', () => {
    expect(bygg((l) => l.fyll(1, firkant(0, 0, 10, 10), true)).objekter).toBeUndefined()
  })
})
