import { describe, expect, it } from 'vitest'
import {
  bakgrunnFra,
  mørkeAvCmyk,
  mørkeIBoks,
  mørkekartAvPiksler,
  mørkeoppløsning,
  type Mørkekart,
} from './kartmorke'
import { nummerBoks, nummerLuft, plasserNumre, type Nummerpost } from './postnummer'

/** Et mørkekart der `mørk` sier hvilke punkter (kart-mm) som er svarte. */
function lagKart(mørk: (x: number, y: number) => boolean, celle = 0.25): Mørkekart {
  const minX = -20
  const maxY = 20
  const kolonner = 40 / celle
  const rader = 40 / celle
  const verdi = new Uint8Array(kolonner * rader)
  for (let r = 0; r < rader; r++) {
    for (let k = 0; k < kolonner; k++) {
      const x = minX + (k + 0.5) * celle
      const y = maxY - (r + 0.5) * celle
      verdi[r * kolonner + k] = mørk(x, y) ? 255 : 0
    }
  }
  return { minX, maxY, celle, kolonner, rader, verdi }
}

describe('mørkeAvCmyk', () => {
  it('regner svart, grønt, vann og oliven som mørkt, gult og lyst grønt som lyst', () => {
    expect(mørkeAvCmyk([0, 0, 0, 0])).toBe(0)
    expect(mørkeAvCmyk([0, 0, 0, 1])).toBeGreaterThan(0.85)
    expect(mørkeAvCmyk([0.8, 0, 1, 0])).toBeGreaterThan(0.55)
    expect(mørkeAvCmyk([1, 0, 0, 0])).toBeGreaterThan(0.55)
    // Olivengrønt (gult + grønt 50 %) er tydelig mørkere enn grønt 60 %.
    expect(mørkeAvCmyk([0.38, 0.27, 1, 0])).toBeGreaterThan(mørkeAvCmyk([0.48, 0, 0.6, 0]))
    expect(mørkeAvCmyk([0, 0.27, 0.79, 0])).toBeLessThan(0.25)
    expect(mørkeAvCmyk([0.24, 0, 0.3, 0])).toBeLessThan(0.25)
  })
})

describe('mørkeIBoks', () => {
  const halvt = lagKart((x) => x < 0)

  it('gir andelen av boksen som er mørk', () => {
    expect(mørkeIBoks(halvt, -4, -1, -2, 1)).toBeCloseTo(1)
    expect(mørkeIBoks(halvt, 2, -1, 4, 1)).toBeCloseTo(0)
    expect(mørkeIBoks(halvt, -1, -1, 1, 1)).toBeCloseTo(0.5)
    // Biter av ruter teller med sin del.
    expect(mørkeIBoks(halvt, -0.1, 0, 0.3, 1)).toBeCloseTo(0.25)
  })

  it('regner det utenfor kartet som hvitt papir', () => {
    expect(mørkeIBoks(halvt, -30, -1, -20, 1)).toBe(0)
    expect(mørkeIBoks(halvt, -22, -1, -18, 1)).toBeCloseTo(0.5)
  })
})

describe('mørkekartAvPiksler', () => {
  it('legger øverste rad øverst i kartet, og gjennomsiktig som papir', () => {
    // 2 × 2 piksler: svart oppe til venstre, gjennomsiktig svart nede til høyre.
    const data = new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 255,
      255, 255, 255, 255, 0, 0, 0, 0,
    ])
    const m = mørkekartAvPiksler(data, 2, 2, { minX: 0, maxY: 2 }, 1)
    expect(mørkeIBoks(m, 0, 1, 1, 2)).toBeCloseTo(1)
    expect(mørkeIBoks(m, 1, 0, 2, 1)).toBe(0)
  })
})

describe('mørkeoppløsning', () => {
  it('bruker fire ruter per millimeter, og grovere ruter på store kart', () => {
    expect(mørkeoppløsning({ minX: 0, minY: 0, maxX: 100, maxY: 50 })).toEqual({
      skala: 4,
      bredde: 400,
      høyde: 200,
    })
    const stort = mørkeoppløsning({ minX: 0, minY: 0, maxX: 2000, maxY: 2000 })!
    expect(stort.bredde * stort.høyde).toBeLessThanOrEqual(3.1e6)
  })
})

describe('postnumrene og mørket i kartet', () => {
  const SKRIFT = 4
  const LUFT = nummerLuft(SKRIFT)
  const post = (id: string, x: number, y: number, label: string, naboer = []): Nummerpost => ({
    id,
    x,
    y,
    r: 2.5,
    label,
    naboer,
  })

  it('flytter nummeret ut av svart, til en annen side av ringen', () => {
    // Svart over hele øvre høyre firedel.
    const kart = lagKart((x, y) => x > 0 && y > 0)
    const uten = plasserNumre([post('a', 0, 0, '7')], SKRIFT, LUFT).get('a')!
    const med = plasserNumre([post('a', 0, 0, '7')], SKRIFT, LUFT, {}, [], bakgrunnFra(kart)).get('a')!
    expect(uten.vinkel).toBe(45)
    expect(med.midt.x > 0 && med.midt.y > 0).toBe(false)
  })

  it('skyver heller nummeret lenger ut enn rundt ringen når det er lyst litt lenger unna', () => {
    // Et mørkt bånd tett rundt ringen nordøst, lyst utenfor; alt annet mørkt
    // slik at bare nordøst lenger ut er lyst.
    const kart = lagKart((x, y) => !(x > 0 && y > 0 && Math.hypot(x, y) > 7.5))
    const med = plasserNumre([post('a', 0, 0, '7')], SKRIFT, LUFT, {}, [], bakgrunnFra(kart)).get('a')!
    const vanlig = plasserNumre([post('a', 0, 0, '7')], SKRIFT, LUFT).get('a')!
    expect(med.avstand).toBeGreaterThan(vanlig.avstand)
    expect(med.midt.x).toBeGreaterThan(0)
    expect(med.midt.y).toBeGreaterThan(0)
  })

  it('lar ikke mørket presse et nummer oppå en annen ring', () => {
    // Alt er svart unntatt der nabo-ringen står nordøst.
    const boks = nummerBoks('7', SKRIFT)
    const nabo = post('b', 7, 7, '')
    const kart = lagKart(
      (x, y) => !(Math.abs(x - 7) < boks.bredde && Math.abs(y - 7) < boks.høyde),
    )
    const plass = plasserNumre(
      [post('a', 0, 0, '7'), nabo],
      SKRIFT,
      LUFT,
      {},
      [],
      bakgrunnFra(kart),
    ).get('a')!
    expect(plass.dekker).toEqual([])
  })

  it('plasserer som før uten mørkekart', () => {
    expect(bakgrunnFra(null)).toBeUndefined()
  })
})
