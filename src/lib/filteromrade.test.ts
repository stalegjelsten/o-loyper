import { describe, expect, it } from 'vitest'
import {
  filterIOmrådet,
  filterområderI,
  medFilterområder,
  områdenavn,
  områdevalgFor,
  rensSkjul,
  STANDARD_OMRÅDEVALG,
  type Filterområde,
} from './filteromrade'
import { FLYTT, LINJE } from './trykk/bane'
import { Tegneliste, type Primitiv } from './trykk/tegneliste'
import type { Kartobjekt } from './types'

const firkant = (x: number, y: number, s: number) => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
]

const liste = (farger: Record<number, string>): Tegneliste => {
  const l = new Tegneliste()
  for (const [farge, navn] of Object.entries(farger)) {
    l.strek(Number(farge), [FLYTT, 0, 0, LINJE, navn.length, 0], 0.1, 0, 0)
  }
  return l
}

/** Klippene rundt en primitiv, utenfra og inn, og bredden på streken innerst. */
function klippene(p: Primitiv): { klipp: number[][]; innerst: Primitiv } {
  const klipp: number[][] = []
  let q = p
  while (q.t === 'klipp') {
    klipp.push(q.klipp)
    q = q.innhold[0]!
  }
  return { klipp, innerst: q }
}

describe('filterområderI', () => {
  it('tar bare områdene, med gruppene ryddet', () => {
    const objekter: Kartobjekt[] = [
      { id: '1', art: 'whiteout', punkter: firkant(0, 0, 10) },
      { id: '2', art: 'filterområde', punkter: firkant(0, 0, 10), filter: { skjul: ['stier', 'terreng', 'tull' as never] } },
      { id: '3', art: 'filterområde', punkter: firkant(0, 0, 10).slice(0, 2) },
      { id: '4', art: 'filterområde', punkter: firkant(5, 5, 10) },
    ]
    expect(filterområderI(objekter)).toEqual([
      { omriss: firkant(0, 0, 10), skjul: ['terreng', 'stier'] },
      { omriss: firkant(5, 5, 10), skjul: [] },
    ])
  })
})

describe('filterIOmrådet', () => {
  it('bruker områdets grupper, men gråtonene for hele kartet', () => {
    const o: Filterområde = { omriss: firkant(0, 0, 1), skjul: ['stier'] }
    expect(filterIOmrådet(o, { skjul: ['vegetasjon'] })).toEqual({ skjul: ['stier'] })
    expect(filterIOmrådet(o, { skjul: [], gråtoner: true })).toEqual({ skjul: ['stier'], gråtoner: true })
  })
})

describe('medFilterområder', () => {
  it('lar kartet stå urørt uten områder', () => {
    const grunn = liste({ 1: 'a' })
    const før = grunn.lag.get(1)
    medFilterområder(grunn, [], { minX: 0, minY: 0, maxX: 10, maxY: 10 })
    expect(grunn.lag.get(1)).toBe(før)
  })

  it('klipper grunnkartet utenfor og områdets kart inni', () => {
    const grunn = liste({ 1: 'grunn', 2: 'grunn' })
    const område: Filterområde = { omriss: firkant(2, 2, 4), skjul: ['stier'] }
    // Området har ikke farge 2 (et filter tok den bort), men en farge 3.
    const inni = liste({ 1: 'inni-1', 3: 'inni-3' })
    medFilterområder(grunn, [{ område, liste: inni }], { minX: 0, minY: 0, maxX: 10, maxY: 10 })

    const [utenfor, inne] = grunn.lag.get(1)!
    // Utenfor: rektangelet rundt alt med omrisset i, partall-ulik.
    const u = klippene(utenfor!)
    expect(u.klipp).toHaveLength(1)
    expect(u.klipp[0]!.length).toBeGreaterThan(15)
    expect(u.innerst).toMatchObject({ t: 'strek', bane: [FLYTT, 0, 0, LINJE, 5, 0] })
    // Inni: bare omrisset.
    const i = klippene(inne!)
    expect(i.klipp).toHaveLength(1)
    expect(i.klipp[0]).toEqual([FLYTT, 2, 2, LINJE, 6, 2, LINJE, 6, 6, LINJE, 2, 6, expect.any(Number)])
    expect(i.innerst).toMatchObject({ bane: [FLYTT, 0, 0, LINJE, 6, 0] })

    // Farge 2 står bare utenfor; farge 3 bare inni.
    expect(grunn.lag.get(2)).toHaveLength(1)
    expect(klippene(grunn.lag.get(2)![0]!).klipp).toHaveLength(1)
    expect(grunn.lag.get(3)).toHaveLength(1)
    expect(klippene(grunn.lag.get(3)![0]!).klipp[0]).toEqual(i.klipp[0])
  })

  it('lar området som ligger øverst, gjelde der de overlapper', () => {
    const grunn = liste({ 1: 'g' })
    const a: Filterområde = { omriss: firkant(0, 0, 4), skjul: ['stier'] }
    const b: Filterområde = { omriss: firkant(2, 2, 4), skjul: ['terreng'] }
    medFilterområder(
      grunn,
      [
        { område: a, liste: liste({ 1: 'aa' }) },
        { område: b, liste: liste({ 1: 'bbb' }) },
      ],
      { minX: 0, minY: 0, maxX: 10, maxY: 10 },
    )
    const [ut, iA, iB] = grunn.lag.get(1)!.map(klippene)
    // Grunnkartet er klippet bort fra begge områdene.
    expect(ut!.klipp).toHaveLength(2)
    // Det første området er klippet bort der det andre ligger over.
    expect(iA!.klipp).toHaveLength(2)
    expect(iA!.innerst).toMatchObject({ bane: [FLYTT, 0, 0, LINJE, 2, 0] })
    // Det øverste står helt.
    expect(iB!.klipp).toHaveLength(1)
    expect(iB!.innerst).toMatchObject({ bane: [FLYTT, 0, 0, LINJE, 3, 0] })
  })
})

describe('valgene for et område', () => {
  it('kjenner igjen de ferdige kartene, uten gråtoner', () => {
    expect(områdevalgFor(STANDARD_OMRÅDEVALG)).toBe('kurvekart')
    expect(områdevalgFor([])).toBe('normalt')
    expect(områdevalgFor(['stier'])).toBe('uten-stier')
    expect(områdevalgFor(['stier', 'vann'])).toBeNull()
    expect(områdenavn(['stier', 'vann'])).toBe('Eget utvalg')
    expect(områdenavn(['stier'])).toBe('Uten stier og veier')
  })
})
