import { describe, expect, it } from 'vitest'
import {
  RETNINGER,
  delRef,
  harRetning,
  retningGrader,
  symbolSvg,
  symbolerFor,
  type Retning,
} from './iofSymbols'
import type { DescriptionBox } from './types'

const KOLONNER: DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']

/** Alle tallpar i en SVG-streng, som punkter i 100×100-rutenettet. */
function punkter(svg: string): { x: number; y: number }[] {
  const ut: { x: number; y: number }[] = []

  // Attributtene som kommer i x/y-par.
  for (const [, x, y] of svg.matchAll(/x1="(-?[\d.]+)" y1="(-?[\d.]+)"/g)) {
    ut.push({ x: Number(x), y: Number(y) })
  }
  for (const [, x, y] of svg.matchAll(/x2="(-?[\d.]+)" y2="(-?[\d.]+)"/g)) {
    ut.push({ x: Number(x), y: Number(y) })
  }
  for (const [, x, y] of svg.matchAll(/cx="(-?[\d.]+)" cy="(-?[\d.]+)"/g)) {
    ut.push({ x: Number(x), y: Number(y) })
  }

  // Banedata. En kurve har tre tallpar, så hele halen etter kommandobokstaven
  // må leses — ikke bare det første paret. Buenes radiusparametre hoppes over,
  // de er ikke posisjoner.
  for (const [, d] of svg.matchAll(/\sd="([^"]+)"/g)) {
    for (const [, hale] of d.matchAll(/[MLC]([-\d.\s,]+)/g)) {
      const tall = hale.trim().split(/[\s,]+/).map(Number)
      for (let i = 0; i + 1 < tall.length; i += 2) {
        ut.push({ x: tall[i], y: tall[i + 1] })
      }
    }
    for (const [, x, y] of d.matchAll(/A[\d.\s]+[01]\s+[01]\s+(-?[\d.]+)\s+(-?[\d.]+)/g)) {
      ut.push({ x: Number(x), y: Number(y) })
    }
  }
  return ut
}

const næreste = (svg: string, p: { x: number; y: number }) =>
  Math.min(...punkter(svg).map((q) => Math.hypot(q.x - p.x, q.y - p.y)))

describe('symbolSvg', () => {
  it('gir en tegning for hvert symbol kolonnen tilbyr', () => {
    for (const box of KOLONNER) {
      for (const ref of symbolerFor(box)) {
        expect(symbolSvg(box, ref), `${box} ${ref}`).toBeTruthy()
      }
    }
  })

  it('gir null for koder som ikke finnes i normen', () => {
    expect(symbolSvg('D', '9.99')).toBeNull()
    expect(symbolSvg('D', 'tull')).toBeNull()
    // 12.x hører til kolonne G, ikke D.
    expect(symbolSvg('D', '12.1')).toBeNull()
  })

  it('bruker currentColor, så symbolet arver farge fra omgivelsene', () => {
    for (const box of KOLONNER) {
      for (const ref of symbolerFor(box)) {
        const svg = symbolSvg(box, ref)!
        expect(svg, `${box} ${ref}`).not.toMatch(/(?:fill|stroke)="#/)
      }
    }
  })

  it('holder tegningene innenfor rutenettet på 100 × 100', () => {
    for (const box of KOLONNER) {
      for (const ref of symbolerFor(box)) {
        for (const p of punkter(symbolSvg(box, ref)!)) {
          expect(p.x, `${box} ${ref} x`).toBeGreaterThanOrEqual(0)
          expect(p.x, `${box} ${ref} x`).toBeLessThanOrEqual(100)
          expect(p.y, `${box} ${ref} y`).toBeGreaterThanOrEqual(0)
          expect(p.y, `${box} ${ref} y`).toBeLessThanOrEqual(100)
        }
      }
    }
  })
})

describe('delRef', () => {
  it('skiller grunnkode og himmelretning', () => {
    expect(delRef('12.4NE')).toEqual({ base: '12.4', retning: 'NE' })
    expect(delRef('1.10')).toEqual({ base: '1.10', retning: undefined })
    expect(delRef(' 0.1S ')).toEqual({ base: '0.1', retning: 'S' })
  })

  it('lar en ukjent streng stå urørt', () => {
    expect(delRef('noe rart')).toEqual({ base: 'noe rart' })
  })
})

describe('harRetning', () => {
  it('kjenner igjen de retningsbestemte symbolene', () => {
    expect(harRetning('C', '0.1')).toBe(true)
    expect(harRetning('C', '0.2')).toBe(true)
    expect(harRetning('F', '11.1')).toBe(true)
    expect(harRetning('G', '12.4')).toBe(true)
    expect(harRetning('G', '12.12')).toBe(true)
  })

  it('sier nei til dem som står fast', () => {
    expect(harRetning('C', '0.3')).toBe(false)
    expect(harRetning('D', '1.10')).toBe(false)
    expect(harRetning('F', '10.1')).toBe(false)
    expect(harRetning('G', '12.8')).toBe(false)
    expect(harRetning('G', '12.14')).toBe(false)
    expect(harRetning('H', '13.1')).toBe(false)
  })
})

describe('rotasjon', () => {
  it('regner grader med klokka fra nord', () => {
    expect(retningGrader('N')).toBe(0)
    expect(retningGrader('E')).toBe(90)
    expect(retningGrader('S')).toBe(180)
    expect(retningGrader('W')).toBe(270)
  })

  it('legger rotasjonen på symbolet, ikke på tegningen', () => {
    for (const r of RETNINGER) {
      const svg = symbolSvg('G', `12.4${r}`)!
      expect(svg).toContain(`rotate(${retningGrader(r)} 50 50)`)
    }
  })

  it('lar nord være det samme som ingen oppgitt retning', () => {
    for (const base of ['11.1', '12.1', '12.5', '12.12']) {
      const box: DescriptionBox = base === '11.1' ? 'F' : 'G'
      expect(symbolSvg(box, `${base}N`)).toBe(symbolSvg(box, base))
    }
  })

  it('viser grunnformen når kolonne C mangler retning', () => {
    // Normen illustrerer 0.1 mot nord og 0.2 mot sørøst.
    expect(symbolSvg('C', '0.1')).toBe(symbolSvg('C', '0.1N'))
    expect(symbolSvg('C', '0.2')).toBe(symbolSvg('C', '0.2SE'))
  })
})

/**
 * Retningsmarkøren i hvert roterbart symbol: punktet som forteller hvilken vei
 * symbolet peker. Posisjonene er lest av normens egne illustrasjoner og dreid
 * tilbake til nord, som er grunnformen appen roterer fra.
 *
 * Uten denne testen kan et symbol bli tegnet i den retningen normen tilfeldigvis
 * avbilder det — og da peker ikonet én vei mens teksten sier en annen.
 */
const RETNINGSMARKOR: Record<string, { punkt: [number, number]; hva: string }> = {
  '11.1': { punkt: [46, 28], hva: 'toppen av svingen' },
  '12.1': { punkt: [50, 17.5], hva: 'prikken utenfor sirkelen' },
  '12.2': { punkt: [50, 14], hva: 'ytterenden av streken på kanten' },
  '12.3': { punkt: [50, 32], hva: 'prikken inne i sirkelen' },
  '12.4': { punkt: [50, 25], hva: 'hjørnet, med prikken på innsiden' },
  '12.5': { punkt: [50, 37.5], hva: 'hjørnet, med prikken på utsiden' },
  '12.6': { punkt: [50, 20], hva: 'prikken ytterst i spissen' },
  '12.7': { punkt: [36, 20], hva: 'tverrstreken i enden' },
  '12.12': { punkt: [45, 10], hva: 'toppen av L-merket i nord' },
}

describe('grunnformene peker nord', () => {
  const roterbare = [
    ...symbolerFor('F').filter((r) => harRetning('F', r)).map((r) => ['F', r] as const),
    ...symbolerFor('G').filter((r) => harRetning('G', r)).map((r) => ['G', r] as const),
  ]

  it('dekker hvert roterbare symbol med en markør', () => {
    expect(roterbare.map(([, r]) => r).sort()).toEqual(
      Object.keys(RETNINGSMARKOR).sort(),
    )
  })

  it.each(roterbare)('%s %s har markøren mot nord', (box, ref) => {
    const { punkt, hva } = RETNINGSMARKOR[ref]
    const svg = symbolSvg(box, ref)!

    expect(næreste(svg, { x: punkt[0], y: punkt[1] }), `${hva} mangler`)
      .toBeLessThanOrEqual(5)

    // Speilvendt om vannrett akse er den vanligste feilen: da havner markøren
    // i sør, og et «nordre hjørne» viser en post plassert mot sør.
    expect(
      næreste(svg, { x: punkt[0], y: 100 - punkt[1] }),
      `${hva} ser speilvendt ut`,
    ).toBeGreaterThan(5)
  })

  it.each(roterbare)('%s %s peker et annet sted når det dreies', (box, ref) => {
    const nord = symbolSvg(box, `${ref}N`)
    for (const r of RETNINGER.filter((x): x is Retning => x !== 'N')) {
      expect(symbolSvg(box, `${ref}${r}`), `${ref}${r}`).not.toBe(nord)
    }
  })

  it('holder L-merket stående oppreist i alle retninger for 12.12 (IOF 2024)', () => {
    for (const r of RETNINGER) {
      const svg = symbolSvg('G', `12.12${r}`)!
      expect(svg, r).not.toContain('rotate(')
      const m = /M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)/.exec(svg)
      expect(m, r).toBeTruthy()
      const [, x1, y1, x2, y2, x3, y3] = m!.map(Number)
      // Loddrett stamme nedover og vannrett fot mot høyre.
      expect(x2, r).toBe(x1)
      expect(y2, r).toBeGreaterThan(y1!)
      expect(y3, r).toBe(y2)
      expect(x3, r).toBeGreaterThan(x2!)
    }
  })
})

describe('symbolerFor', () => {
  it('gir hver kolonne symbolene som hører hjemme der', () => {
    expect(symbolerFor('C')).toEqual(['0.1', '0.2', '0.3', '0.4', '0.5'])
    expect(symbolerFor('F')).toEqual(['10.1', '10.2', '11.1'])
    expect(symbolerFor('H')).toEqual(['13.1', '13.2', '13.3'])
  })

  it('har med symbolene 2024-normen la til', () => {
    expect(symbolerFor('D')).toEqual(
      expect.arrayContaining(['2.10', '5.21', '5.22', '5.23', '5.24']),
    )
  })

  it('teller riktig antall i hver kolonne', () => {
    // Kolonne D: 1.1–1.16, 2.1–2.10, 3.1–3.11, 4.1–4.10, 5.1–5.24, 6.1–6.2.
    expect(symbolerFor('D')).toHaveLength(16 + 10 + 11 + 10 + 24 + 2)
    expect(symbolerFor('G')).toHaveLength(14)
  })

  it('sorterer på tall, ikke på tekst', () => {
    const d = symbolerFor('D')
    expect(d.indexOf('1.2')).toBeLessThan(d.indexOf('1.10'))
    expect(d.indexOf('1.16')).toBeLessThan(d.indexOf('2.1'))
  })

  it('lar kolonne E ta både utseende og et objekt nummer to', () => {
    const e = symbolerFor('E')
    expect(e[0]).toBe('8.1')
    expect(e).toContain('8.11')
    // Kombinasjonsbeskrivelser setter det andre objektet i kolonne E.
    expect(e).toContain('5.2')
  })

  it('gir ingenting for kolonner uten symboler', () => {
    expect(symbolerFor('A')).toEqual([])
    expect(symbolerFor('all')).toEqual([])
  })
})
