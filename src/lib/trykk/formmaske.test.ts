import { describe, expect, it } from 'vitest'
import { FORMER, omrissFraSvg, plasserOmriss, omrissIKartet } from './formmaske'
import { formhvitt, rensMaske } from './teknikkmaske'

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

/** Minste avstand fra punktet til kanten av ringene. */
function tilKanten(ringer: Punkt[][], p: Punkt): number {
  let minst = Infinity
  for (const r of ringer) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!
      const b = r[(i + 1) % r.length]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const l2 = dx * dx + dy * dy
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
      minst = Math.min(minst, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy))
    }
  }
  return minst
}

const LØYPA = [
  { x: 100, y: 50 },
  { x: 140, y: 80 },
  { x: 120, y: 120 },
  { x: 80, y: 90 },
]

describe('plasserOmriss', () => {
  it('legger hver form rundt løypa med luft til kanten', () => {
    for (const f of FORMER) {
      const plass = plasserOmriss(f.omriss, LØYPA, 5)
      expect(plass, f.navn).not.toBeNull()
      const ringer = omrissIKartet(f.omriss, plass!)
      for (const p of LØYPA) {
        expect(fylt(ringer, p), f.navn).toBe(true)
        expect(tilKanten(ringer, p), f.navn).toBeGreaterThan(4.5)
      }
      // Ikke mye større enn nødvendig: løypa er 60 × 70 mm.
      const ys = ringer.flat().map((q) => q.y)
      expect(Math.max(...ys) - Math.min(...ys), f.navn).toBeLessThan(400)
    }
  })

  it('gjør formen større med «større»', () => {
    const tre = FORMER[0]!.omriss
    const plass = plasserOmriss(tre, LØYPA, 5)!
    const høyde = (r: Punkt[][]) => {
      const ys = r.flat().map((q) => q.y)
      return Math.max(...ys) - Math.min(...ys)
    }
    expect(høyde(omrissIKartet(tre, plass, 1.5))).toBeCloseTo(1.5 * høyde(omrissIKartet(tre, plass)), 3)
  })
})

describe('formhvitt', () => {
  it('dekker alt utenfor juletreet, men ikke løypa', () => {
    const maske = rensMaske({ slag: 'form' })!
    expect(maske).toEqual({ slag: 'form', form: 'juletre', luft: 60, større: 0 })
    const res = formhvitt(maske, LØYPA, 10000)!
    for (const p of LØYPA) expect(fylt(res.hvitt, p)).toBe(false)
    expect(fylt(res.hvitt, { x: 1000, y: 1000 })).toBe(true)
    expect(res.kanter.length).toBe(1)
  })

  it('bruker omrisset fra SVG når det er lastet inn', () => {
    const omriss = omrissFraSvg('<svg viewBox="0 0 10 10"><rect x="0" y="0" width="10" height="5"/></svg>')
    const maske = rensMaske({ slag: 'form', form: 'svg', omriss, filnavn: 'boks.svg' })!
    expect(maske.form).toBe('svg')
    expect(maske.filnavn).toBe('boks.svg')
    const res = formhvitt(maske, LØYPA, 10000)!
    for (const p of LØYPA) expect(fylt(res.hvitt, p)).toBe(false)
  })

  it('faller tilbake til juletreet uten et gyldig omriss', () => {
    expect(rensMaske({ slag: 'form', form: 'svg' })?.form).toBe('juletre')
    expect(rensMaske({ slag: 'form', form: 'hjerte' })?.form).toBe('hjerte')
  })
})

describe('omrissFraSvg', () => {
  it('slår sammen overlappende former til ett omriss, med y oppover', () => {
    const omriss = omrissFraSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="#ffffff"/>
      <polygon points="50,0 90,80 10,80" fill="green"/>
      <rect x="40" y="70" width="20" height="30" fill="brown"/>
    </svg>`)
    expect(omriss.length).toBe(1)
    const r = omriss[0]!
    const ys: number[] = r.filter((_, i) => i % 2 === 1)
    const xs: number[] = r.filter((_, i) => i % 2 === 0)
    // Toppen av treet (y = 0 i SVG) er øverst, altså størst y.
    const topp = ys.indexOf(Math.max(...ys))
    expect(Math.abs(xs[topp]!)).toBeLessThan(0.05)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1, 1)
  })

  it('leser en sti med bare strek som et omriss', () => {
    const omriss = omrissFraSvg(
      '<svg viewBox="0 0 10 10"><path d="M1 1 L9 1 L9 9 L1 9 Z" fill="none" stroke="black"/></svg>',
    )
    expect(omriss.length).toBe(1)
  })

  it('sier fra når det ikke er noe å bruke', () => {
    expect(() => omrissFraSvg('<svg viewBox="0 0 10 10"><text>Hei</text></svg>')).toThrow()
    expect(() => omrissFraSvg('ikke en svg')).toThrow()
  })
})
