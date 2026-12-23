import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import type { Paatrykk } from '../kartnorm'
import type { EventData, Kartobjekt } from '../types'
import { løypetegning, type Sidevalg } from './loypePdf'
import type { OcadKart, OcadObjekt, OcadSymbol } from './ocadTegner'
import type { Primitiv, Strek } from './tegneliste'

/**
 * Områder med eget kartinnhold (lib/filteromrade.ts) i utskriften: inne i
 * området tegnes kartet med områdets filter, utenfor som ellers.
 */

const BRUN = 1
const SVART = 2
const pkt = (x: number, y: number): OcadKoordinat => Object.assign([x, y], { xFlags: 0, yFlags: 0 })
const linje = (sym: number, x0: number, x1: number, y: number): Partial<OcadObjekt> => ({
  objType: 2,
  sym,
  ang: 0,
  objIndex: { status: 1 },
  coordinates: [pkt(x0 * 100, y * 100), pkt(x1 * 100, y * 100)],
})
const symbol = (number: string, symNum: number, farge: number) =>
  ({ number, description: '', status: 0, type: 2, symNum, lineColor: farge, lineWidth: 10, lineStyle: 0 }) as unknown as OcadSymbol

const KART: OcadKart = {
  colors: [
    { number: SVART, name: 'Svart', cmyk: [0, 0, 0, 100], renderOrder: 0 },
    { number: BRUN, name: 'Brun', cmyk: [0, 56, 100, 18], renderOrder: 1 },
  ],
  symbols: [symbol('101.0', 1010, BRUN), symbol('505.0', 5050, SVART)],
  objects: [linje(1010, -50, 50, 0), linje(5050, -50, 50, 5)] as OcadObjekt[],
}

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }
const OMRÅDE: Kartobjekt = {
  id: 'o1',
  art: 'filterområde',
  punkter: [
    { x: -10, y: -10 },
    { x: 10, y: -10 },
    { x: 10, y: 10 },
    { x: -10, y: 10 },
  ],
  filter: { skjul: ['stein', 'vann', 'vegetasjon', 'stier', 'menneskeskapt'] },
}
const event = (objekter: Kartobjekt[]): EventData => ({
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [{ id: 's', kind: 'start', x: 0, y: 0, descriptions: [] }],
  courses: [],
  objekter,
})
const side = (objekter: Kartobjekt[], valg: Partial<Sidevalg> = {}): Sidevalg => ({
  event: event(objekter),
  løypeId: null,
  paatrykk: PAATRYKK,
  utsnitt: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
  ...valg,
})

/** Strekene i laget med antall klipp rundt hver. */
function streker(lag: Primitiv[] | undefined, dybde = 0): { s: Strek; klipp: number }[] {
  const ut: { s: Strek; klipp: number }[] = []
  for (const p of lag ?? []) {
    if (p.t === 'strek') ut.push({ s: p, klipp: dybde })
    else if (p.t === 'klipp') ut.push(...streker(p.innhold, dybde + 1))
  }
  return ut
}

describe('områder med eget kartinnhold', () => {
  it('tar bort stiene bare inne i området', async () => {
    const t = await løypetegning({ t: 'ocad', ocad: KART }, side([OMRÅDE]), new Map())
    // Stien står én gang, klippet bort fra området.
    const sti = streker(t.liste.lag.get(SVART))
    expect(sti).toHaveLength(1)
    expect(sti[0]!.klipp).toBe(1)
    // Kurven står to ganger: utenfor og inne i området.
    expect(streker(t.liste.lag.get(BRUN))).toHaveLength(2)
  })

  it('gir vanlig kart inni når resten av kartet er forenklet', async () => {
    const normalt = { ...OMRÅDE, filter: { skjul: [] } }
    const t = await løypetegning(
      { t: 'ocad', ocad: KART },
      side([normalt], { filter: { skjul: ['stier'] } }),
      new Map(),
    )
    // Stien står bare inni.
    expect(streker(t.liste.lag.get(SVART))).toHaveLength(1)
  })

  it('gjelder bare løypene området står i', async () => {
    const t = await løypetegning(
      { t: 'ocad', ocad: KART },
      side([{ ...OMRÅDE, løyper: ['annen'] }]),
      new Map(),
    )
    expect(streker(t.liste.lag.get(SVART))).toEqual([expect.objectContaining({ klipp: 0 })])
  })

  it('bruker bufferet for hvert filter, så en side til ikke tegner kartet på nytt', async () => {
    const buffer = new Map()
    await løypetegning({ t: 'ocad', ocad: KART }, side([OMRÅDE]), new Map(), buffer)
    expect(buffer.size).toBe(2)
    const igjen = await løypetegning({ t: 'ocad', ocad: KART }, side([OMRÅDE]), new Map(), buffer)
    expect(buffer.size).toBe(2)
    expect(streker(igjen.liste.lag.get(SVART))).toHaveLength(1)
  })
})
