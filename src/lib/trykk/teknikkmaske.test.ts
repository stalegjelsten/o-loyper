import { describe, expect, it } from 'vitest'
import {
  blindebelter,
  delAvBane,
  golfhvitt,
  golfkant,
  golfmidt,
  golfvinduer,
  rensMaske,
  smultringer,
  strekknøkkel,
  utgangsstrek,
} from './teknikkmaske'

interface Punkt {
  x: number
  y: number
}

/** Om punktet er fylt når ringene fylles med partall-ulik. */
function fylt(ringer: Punkt[][], p: Punkt): boolean {
  let inne = false
  for (const r of ringer) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i]!
      const b = r[j]!
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inne = !inne
    }
  }
  return inne
}

const POSTER = [
  { x: 0, y: 0 },
  { x: 40, y: 0 },
  { x: 40, y: 30 },
]

describe('rensMaske', () => {
  it('gir standardverdier og holder dem innenfor grensene', () => {
    expect(rensMaske(undefined)).toBeUndefined()
    expect(rensMaske({ slag: 'noe annet' })).toBeUndefined()
    expect(rensMaske({ slag: 'golf' })).toEqual({ slag: 'golf', radius: 100 })
    expect(rensMaske({ slag: 'golf', radius: 5, kant: true })).toEqual({ slag: 'golf', radius: 20, kant: true })
    expect(rensMaske({ slag: 'smultring', radius: 50, utenHull: true })).toEqual({ slag: 'smultring', radius: 50, utenHull: true })
    expect(rensMaske({ slag: 'blinde', andel: 2 })).toEqual({ slag: 'blinde', andel: 0.8, bredde: 150 })
  })
})

describe('golf', () => {
  it('dekker alt utenom en sirkel rundt hver post', () => {
    // 100 m i 1:10 000 er 10 mm.
    const hvitt = golfhvitt({ slag: 'golf', radius: 100 }, POSTER, 10000)
    expect(fylt(hvitt, { x: 0, y: 0 })).toBe(false)
    expect(fylt(hvitt, { x: 9, y: 0 })).toBe(false)
    expect(fylt(hvitt, { x: 11, y: 0 })).toBe(true)
    expect(fylt(hvitt, { x: 20, y: 0 })).toBe(true)
    expect(fylt(hvitt, { x: 40, y: 30 })).toBe(false)
    expect(fylt(hvitt, { x: 500, y: 500 })).toBe(true)
    expect(golfhvitt({ slag: 'golf', radius: 100 }, [], 10000)).toEqual([])
  })

  it('lar vinduer som går inn i hverandre, bli én åpning', () => {
    const hvitt = golfhvitt({ slag: 'golf', radius: 250 }, POSTER.slice(0, 2), 10000)
    expect(fylt(hvitt, { x: 20, y: 0 })).toBe(false)
    // Rammen og én ring.
    expect(hvitt).toHaveLength(2)
  })
})

describe('smultring', () => {
  it('dekker en ring rundt hver post, og lar det som er inne i postringen, synes', () => {
    const hele = smultringer({ slag: 'smultring', radius: 80 }, POSTER, 10000)
    expect(fylt(hele, { x: 0, y: 0 })).toBe(true)
    expect(fylt(hele, { x: 7, y: 0 })).toBe(true)
    expect(fylt(hele, { x: 9, y: 0 })).toBe(false)
    const medHull = smultringer({ slag: 'smultring', radius: 80 }, POSTER, 10000, 3)
    expect(fylt(medHull, { x: 0, y: 0 })).toBe(false)
    expect(fylt(medHull, { x: 5, y: 0 })).toBe(true)
    const utenHull = smultringer({ slag: 'smultring', radius: 80, utenHull: true }, POSTER, 10000, 3)
    // Halvveis inn: det ytre av ringen er dekket, midten synes.
    const halv = smultringer(rensMaske({ slag: 'smultring', radius: 80, innover: 50 })!, POSTER, 10000, 3)
    expect(fylt(halv, { x: 0, y: 0 })).toBe(false)
    expect(fylt(halv, { x: 2, y: 0 })).toBe(true)
    expect(fylt(utenHull, { x: 0, y: 0 })).toBe(true)
  })

  it('lar en post ha sin egen størrelse', () => {
    const poster = POSTER.map((p, i) => ({ ...p, id: String(i) }))
    const ringer = smultringer({ slag: 'smultring', radius: 80, perPost: { '1': 150 } }, poster, 10000, 3)
    expect(fylt(ringer, { x: 9, y: 0 })).toBe(false)
    expect(fylt(ringer, { x: 40 - 12, y: 0 })).toBe(true)
    expect(fylt(ringer, { x: 40 - 16, y: 0 })).toBe(false)
    expect(rensMaske({ slag: 'smultring', perPost: { a: 5, b: 'x', c: 120 } })).toEqual({
      slag: 'smultring',
      radius: 80,
      perPost: { a: 20, c: 120 },
    })
  })
})

describe('blinde strekk', () => {
  it('tar midten av banen, også rundt en knekk', () => {
    expect(delAvBane([{ x: 0, y: 0 }, { x: 40, y: 0 }], 0.25, 0.75)).toEqual([{ x: 10, y: 0 }, { x: 30, y: 0 }])
    expect(delAvBane([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }], 0.25, 0.75)).toEqual([
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
    ])
  })

  it('legger et belte over midten av hvert strekk, eller annethvert', () => {
    const baner = [
      [POSTER[0]!, POSTER[1]!],
      [POSTER[1]!, POSTER[2]!],
    ]
    // 100 m bredt i 1:10 000 er 10 mm: 5 mm til hver side.
    const alle = blindebelter({ slag: 'blinde', andel: 0.5, bredde: 100 }, baner, 10000)
    expect(fylt(alle, { x: 20, y: 0 })).toBe(true)
    expect(fylt(alle, { x: 20, y: 4 })).toBe(true)
    expect(fylt(alle, { x: 20, y: 6 })).toBe(false)
    // Et bredt belte smalnes, så det ikke når postene i endene av strekket.
    const bredt = blindebelter({ slag: 'blinde', andel: 0.5, bredde: 800 }, baner, 10000)
    expect(fylt(bredt, { x: 20, y: 0 })).toBe(true)
    expect(fylt(bredt, { x: 1, y: 0 })).toBe(false)
    expect(fylt(bredt, { x: 39, y: 0 })).toBe(false)
    expect(fylt(alle, { x: 2, y: 0 })).toBe(false)
    expect(fylt(alle, { x: 40, y: 15 })).toBe(true)
    const annethvert = blindebelter({ slag: 'blinde', andel: 0.5, bredde: 100, annethvert: true }, baner, 10000)
    expect(fylt(annethvert, { x: 20, y: 0 })).toBe(true)
    expect(fylt(annethvert, { x: 40, y: 15 })).toBe(false)
  })
})

describe('golf: forskjøvne vinduer', () => {
  // Strekket inn kommer fra vest.
  const post = { x: 50, y: 50, id: 'a', fra: { x: 10, y: 50 } }

  it('tar vare på forskyvningen, innenfor grensa', () => {
    expect(rensMaske({ slag: 'golf', radius: 100, forskyv: 200, frø: 7 })).toEqual({
      slag: 'golf',
      radius: 100,
      forskyv: 80,
    })
    expect(rensMaske({ slag: 'golf', radius: 100, forskyv: 0 })).toEqual({ slag: 'golf', radius: 100 })
  })

  it('flytter midten av vinduet mot forrige post, og posten er innenfor', () => {
    const maske = { slag: 'golf' as const, radius: 100, forskyv: 50 }
    // 100 m er 10 mm i 1:10 000, og halvparten av det er 5 mm.
    expect(golfmidt(maske, post, 10000)).toEqual({ x: 45, y: 50 })
    expect(golfvinduer(maske, [post], 10000)).toEqual([{ punkter: [{ x: 45, y: 50 }], bredder: [20] }])
    // Starten har ingen post før seg, og uten forskyvning står vinduet midt på.
    expect(golfmidt(maske, { x: 50, y: 50, id: 's' }, 10000)).toEqual({ x: 50, y: 50 })
    expect(golfmidt({ slag: 'golf', radius: 100 }, post, 10000)).toEqual({ x: 50, y: 50 })
  })

  it('finner kanten av vinduet langs strekket ut', () => {
    const maske = { slag: 'golf' as const, radius: 100, forskyv: 60 }
    expect(golfkant({ slag: 'golf', radius: 100 }, post, { x: 90, y: 50 }, 10000)).toBeCloseTo(10)
    // Rett fram er kanten nærmere, tilbake mot forrige post lenger unna.
    expect(golfkant(maske, post, { x: 90, y: 50 }, 10000)).toBeCloseTo(4)
    expect(golfkant(maske, post, { x: 10, y: 50 }, 10000)).toBeCloseTo(16)
    expect(golfkant(maske, post, { x: 50, y: 90 }, 10000)).toBeCloseTo(8)
  })
})

describe('golf: egne vinduer og streker', () => {
  it('tar vare på egen radius for enkelte poster og valget av streker', () => {
    expect(rensMaske({ slag: 'golf', radius: 100, perPost: { a: 900, b: 'x' }, streker: 'utgang' })).toEqual({
      slag: 'golf',
      radius: 100,
      perPost: { a: 500 },
      streker: 'utgang',
    })
    expect(rensMaske({ slag: 'golf', streker: 'noe' })).toEqual({ slag: 'golf', radius: 100 })
  })

  it('gir posten med egen radius et større vindu', () => {
    const poster = POSTER.map((p, i) => ({ ...p, id: String(i) }))
    // 100 m i 1:10 000 er 10 mm; post 1 har 250 m, altså 25 mm.
    const hvitt = golfhvitt({ slag: 'golf', radius: 100, perPost: { '1': 250 } }, poster, 10000)
    expect(fylt(hvitt, { x: 12, y: 0 })).toBe(true)
    expect(fylt(hvitt, { x: 40, y: -20 })).toBe(false)
    expect(fylt(hvitt, { x: 40, y: 30 + 12 })).toBe(true)
  })

  it('tegner en kort strek ut av vinduet, men aldri forbi midten av strekket', () => {
    const bane = [{ x: 0, y: 0 }, { x: 40, y: 0 }]
    expect(utgangsstrek(bane, 3, 14)).toEqual([{ x: 3, y: 0 }, { x: 14, y: 0 }])
    expect(utgangsstrek(bane, 3, 30)).toEqual([{ x: 3, y: 0 }, { x: 20, y: 0 }])
    expect(utgangsstrek([{ x: 0, y: 0 }, { x: 4, y: 0 }], 3, 30)).toEqual([])
  })
})

describe('linje-O og utvalgte blinde strekk', () => {
  it('kjenner linje-O, som ikke har noen verdier', () => {
    expect(rensMaske({ slag: 'linje', radius: 50 })).toEqual({ slag: 'linje' })
  })

  it('lar annethvert og et eget utvalg utelukke hverandre', () => {
    expect(rensMaske({ slag: 'blinde', strekk: ['a>b', 'a>b', 3] })).toMatchObject({ strekk: ['a>b'] })
    const begge = rensMaske({ slag: 'blinde', strekk: ['a>b'], annethvert: true })!
    expect(begge.annethvert).toBe(true)
    expect(begge.strekk).toBeUndefined()
  })

  it('dekker bare strekkene som er valgt', () => {
    const baner = [
      [POSTER[0]!, POSTER[1]!],
      [POSTER[1]!, POSTER[2]!],
    ]
    const nøkler = [strekknøkkel('s', 'a'), strekknøkkel('a', 'b')]
    const maske = { slag: 'blinde' as const, andel: 0.5, bredde: 100, strekk: [strekknøkkel('a', 'b')] }
    const belter = blindebelter(maske, baner, 10000, nøkler)
    expect(fylt(belter, { x: 20, y: 0 })).toBe(false)
    expect(fylt(belter, { x: 40, y: 15 })).toBe(true)
    expect(blindebelter({ ...maske, strekk: [] }, baner, 10000, nøkler)).toEqual([])
  })
})
