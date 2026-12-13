import { describe, expect, it } from 'vitest'
import { cmykTilCss, erNordlinje, finnNordlinjegitter, nordlinjerI, nordlinjerIFelter, type Nordlinjegitter } from './nordlinjer'
import type { Punkt } from './types'

const STIL = { bredde: 0.18, farge: 1, css: 'rgb(0, 0, 0)' }

/** En rett linje fra `a` til `b`, dreid `grader` mot klokka om origo. */
function linje(a: Punkt, b: Punkt, grader = 0): Punkt[] {
  const v = (grader * Math.PI) / 180
  const drei = (p: Punkt) => ({ x: p.x * Math.cos(v) - p.y * Math.sin(v), y: p.x * Math.sin(v) + p.y * Math.cos(v) })
  return [drei(a), drei(b)]
}

describe('erNordlinje', () => {
  it('kjenner igjen 601 og nordlinjenavn, men ikke andre symboler', () => {
    expect(erNordlinje('601.0', '')).toBe(true)
    expect(erNordlinje('601', '')).toBe(true)
    expect(erNordlinje('602.0', 'Magnetisk nordlinje')).toBe(true)
    expect(erNordlinje('390.0', 'Magnetic north line')).toBe(true)
    expect(erNordlinje('6010.0', 'Sti')).toBe(false)
    expect(erNordlinje('506.0', 'Sti')).toBe(false)
  })
})

describe('finnNordlinjegitter', () => {
  it('finner retning, avstand og fase i et dreid kart, med kuttede og manglende linjer', () => {
    const linjer = [
      linje({ x: 5, y: 0 }, { x: 5, y: 40 }, 3),
      linje({ x: 5, y: 50 }, { x: 5, y: 100 }, 3),
      linje({ x: 35, y: 100 }, { x: 35, y: 0 }, 3),
      // 65 mangler.
      linje({ x: 95, y: 0 }, { x: 95, y: 100 }, 3),
    ]
    const g = finnNordlinjegitter(linjer, STIL)!
    expect((Math.atan2(g.retning.y, g.retning.x) * 180) / Math.PI).toBeCloseTo(93)
    expect(g.avstand).toBeCloseTo(30)
    // Fasen er avstanden østover langs normalen: x i det udreide kartet.
    expect(g.fase).toBeCloseTo(5)
  })

  it('lar en løs linje midt mellom to stå utenfor', () => {
    // Som i et ekte kart: linjer hver 40. mm, og en bit tegnet ved 20.
    const linjer = [-80, -40, 0, 20, 40, 80, 120, 160].map((x) => linje({ x: x + 3, y: 0 }, { x: x + 3, y: 100 }))
    const g = finnNordlinjegitter(linjer, STIL)!
    expect(g.avstand).toBeCloseTo(40)
    expect(g.fase).toBeCloseTo(3)
  })

  it('husker hvor kartets egne linjer går, med små kutt slått sammen', () => {
    const linjer = [
      linje({ x: 5, y: 0 }, { x: 5, y: 40 }),
      linje({ x: 5, y: 45 }, { x: 5, y: 100 }),
      linje({ x: 35, y: 0 }, { x: 35, y: 60 }),
    ]
    const g = finnNordlinjegitter(linjer, STIL)!
    const rundet = g.kartlinjer!.linjer.map((l) => [Math.round(l.c), l.stykker.map(([a, b]) => [Math.round(a), Math.round(b)])])
    expect(rundet).toEqual([
      [5, [[0, 100]]],
      [35, [[0, 60]]],
    ])
  })

  it('gir null med bare én linje', () => {
    expect(finnNordlinjegitter([linje({ x: 0, y: 0 }, { x: 0, y: 10 })], STIL)).toBeNull()
  })
})

describe('nordlinjerI', () => {
  const g: Nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 10, fase: 0, ...STIL }

  it('klipper linjene til en flate', () => {
    const firkant = [{ x: 1, y: 0 }, { x: 25, y: 0 }, { x: 25, y: 8 }, { x: 1, y: 8 }]
    const stykker = nordlinjerI([firkant], g)
    expect(stykker.map(([p, q]) => [p.x, p.y, q.x, q.y])).toEqual([
      [10, 0, 10, 8],
      [20, 0, 20, 8],
    ])
  })

  it('lar hullet i et nøkkelhull stå åpent', () => {
    const ytre = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const indre = [{ x: 15, y: 15 }, { x: 25, y: 15 }, { x: 25, y: 25 }, { x: 15, y: 25 }]
    const ved20 = nordlinjerI([ytre, indre], g).filter(([p]) => p.x === 20)
    expect(ved20.map(([p, q]) => [p.y, q.y])).toEqual([
      [0, 15],
      [25, 40],
    ])
  })
})

describe('nordlinjerIFelter', () => {
  const g: Nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 10, fase: 0, ...STIL }

  it('stopper ved hvite felt som ikke slipper dem gjennom, som margen i en arkmal', () => {
    // Et felt som dekker alt utenfor kartet, og en marg rundt et ark fra 5 til 35.
    const stort = [[{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }]]
    const margYtre = [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }]
    const margIndre = [{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 35 }, { x: 5, y: 35 }]
    const tittel = [[{ x: 15, y: 25 }, { x: 25, y: 25 }, { x: 25, y: 35 }, { x: 15, y: 35 }]]
    const stykker = nordlinjerIFelter(
      [{ ringer: stort, kanter: stort }],
      [
        { ringer: [margYtre, margIndre], kanter: [margIndre], utenfor: true },
        { ringer: tittel, kanter: tittel },
      ],
      g,
    )
    expect(stykker.map(([p, q]) => [p.x, p.y, q.y])).toEqual([
      [10, 5, 35],
      [20, 5, 25],
      [30, 5, 35],
    ])
  })
})

describe('nordlinjerIFelter med en grense ut fra kartet', () => {
  const g: Nordlinjegitter = { retning: { x: 0, y: 1 }, avstand: 10, fase: 0, ...STIL }

  it('tegner bare så langt ut fra kartutsnittet som det er bedt om', () => {
    // Et nøkkelhull: hvitt overalt utenfor kartutsnittet 0–40 × 0–40.
    const ytre = [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }]
    const hull = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const stykker = nordlinjerIFelter([{ ringer: [ytre, hull], kanter: [hull], utenfor: true }], [], { ...g, fase: 5 }, 3)
    const rundet = stykker.map(([p, q]) => [p.x, Math.round(p.y * 1000) / 1000, Math.round(q.y * 1000) / 1000])
    // Ved x = 5 … 35: 3 mm under og over kartet. Ved x = -5 og 45 er det
    // for langt unna kartet.
    expect(rundet).toEqual([
      [5, -3, 0],
      [5, 40, 43],
      [15, -3, 0],
      [15, 40, 43],
      [25, -3, 0],
      [25, 40, 43],
      [35, -3, 0],
      [35, 40, 43],
    ])
  })

  it('tegner ikke en linje som går langs kanten av et felt uten å krysse kartet', () => {
    // Kartutsnittet 0–40 × 0–40, og et felt over venstre halvdel av det. En
    // linje ved x = 18 ligger 2 mm fra kartet hele veien, men kommer aldri
    // ut av det, så den skal ikke tegnes. Linjene ved x = 28 og 38 krysser
    // kartet og går 3 mm ut i hver ende.
    const ytre = [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }]
    const hull = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const venstre = [{ x: -10, y: -10 }, { x: 20, y: -10 }, { x: 20, y: 50 }, { x: -10, y: 50 }]
    const stykker = nordlinjerIFelter(
      [
        { ringer: [ytre, hull], kanter: [hull], utenfor: true },
        { ringer: [venstre], kanter: [venstre] },
      ],
      [],
      { ...g, fase: 8 },
      3,
    )
    const rundet = stykker.map(([p, q]) => [p.x, Math.round(p.y * 1000) / 1000, Math.round(q.y * 1000) / 1000])
    expect(rundet).toEqual([
      [28, -3, 0],
      [28, 40, 43],
      [38, -3, 0],
      [38, 40, 43],
    ])
  })

  it('måler fra kartet, ikke fra kanter som ligger inne i et annet hvitt felt', () => {
    // Kartutsnittet 0–40 × 0–40, og et felt til over den øvre delen av det,
    // fra y = 30. Kartet som synes, slutter da ved y = 30, og hullets kant
    // ved y = 40 ligger inne i det andre feltet.
    const ytre = [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }]
    const hull = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const over = [{ x: -10, y: 30 }, { x: 50, y: 30 }, { x: 50, y: 60 }, { x: -10, y: 60 }]
    const stykker = nordlinjerIFelter(
      [
        { ringer: [ytre, hull], kanter: [hull], utenfor: true },
        { ringer: [over], kanter: [over] },
      ],
      [],
      { ...g, fase: 5 },
      3,
    )
    const rundet = stykker.map(([p, q]) => [p.x, Math.round(p.y * 1000) / 1000, Math.round(q.y * 1000) / 1000])
    expect(rundet).toEqual([
      [5, -3, 0],
      [5, 30, 33],
      [15, -3, 0],
      [15, 30, 33],
      [25, -3, 0],
      [25, 30, 33],
      [35, -3, 0],
      [35, 30, 33],
    ])
  })
})

describe('nordlinjerIFelter der kartfila ikke har kart', () => {
  it('regner ikke blankt papir uten kartets egne linjer som kart', () => {
    // Et felt med nordlinjer over 0–40 × 20–40. Under det, fra y = 0 til 20,
    // dekker ingenting, men kartet har bare linjer der fra y = 10 ved x = 5,
    // og ingen ved x = 15. Uten kartlinjene ville begge gått 3 mm inn i feltet.
    const g: Nordlinjegitter = {
      retning: { x: 0, y: 1 },
      avstand: 10,
      fase: 5,
      ...STIL,
      kartlinjer: { avstand: 10, linjer: [{ c: 5, stykker: [[10, 21]] }, { c: 15, stykker: [[25, 40]] }] },
    }
    const felt = [{ x: 0, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 40 }, { x: 0, y: 40 }]
    const stykker = nordlinjerIFelter([{ ringer: [felt], kanter: [felt] }], [], g, 3)
    const rundet = stykker.map(([p, q]) => [p.x, Math.round(p.y * 1000) / 1000, Math.round(q.y * 1000) / 1000])
    // x = 5: kart til y = 20, 3 mm inn. x = 15: ingen kart utenfor feltet.
    // x = 25 og 35 er nærmest linja ved 15 (innen én avstand) — heller ikke kart.
    expect(rundet).toEqual([[5, 20, 23]])
  })
})

describe('cmykTilCss', () => {
  it('regner om trykkfarger til skjermfarger', () => {
    expect(cmykTilCss([0, 0, 0, 1])).toBe('rgb(0, 0, 0)')
    expect(cmykTilCss([1, 0, 0, 0])).toBe('rgb(0, 255, 255)')
  })
})
