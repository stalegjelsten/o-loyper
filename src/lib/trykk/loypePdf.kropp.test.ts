import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import { FLYTT, LINJE, LUKK } from './bane'
import { løypetegning, type Kartkilde, type Sidevalg } from './loypePdf'
import type { OcadKart, OcadObjekt, OcadSymbol } from './ocadTegner'
import { bilderI } from './skjermTegner'
import { Tegneliste, klippTil, type Primitiv, type Strek } from './tegneliste'

/**
 * Arbeidsområdet (`StoredEvent.kartkropp`) i utskriften: forhåndsvisningen,
 * PDF-en og arkbildene tegnes alle av `løypetegning`, og skal bare vise kartet
 * innenfor — slik kartvisningen gjør.
 */

const SVART = 1
const pkt = (x: number, y: number): OcadKoordinat => Object.assign([x, y], { xFlags: 0, yFlags: 0 })

/** En svart linje fra (x0, y) til (x1, y), i kart-millimeter. */
const strek = (x0: number, x1: number, y: number): Partial<OcadObjekt> => ({
  objType: 2,
  sym: 1000,
  ang: 0,
  objIndex: { status: 1 },
  coordinates: [pkt(x0 * 100, y * 100), pkt(x1 * 100, y * 100)],
})

const KART: OcadKart = {
  colors: [{ number: SVART, name: 'Svart', cmyk: [0, 0, 0, 100], renderOrder: 0 }],
  symbols: [
    {
      number: '1.0',
      description: '',
      status: 0,
      type: 2,
      symNum: 1000,
      lineColor: SVART,
      lineWidth: 10,
      lineStyle: 0,
    } as unknown as OcadSymbol,
  ],
  objects: [
    // Inne i arbeidsområdet.
    strek(0, 5, 0),
    // Over kanten: tegnes, men klippes.
    strek(5, 30, 2),
    // Langt utenfor: tegnes ikke.
    strek(60, 80, 0),
  ] as OcadObjekt[],
}

const KROPP = { minX: -10, minY: -10, maxX: 10, maxY: 10 }

const EVENT: EventData = {
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [{ id: 's', kind: 'start', x: 0, y: 0, descriptions: [] }],
  courses: [],
}

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

// Utsnittet rundt arket når langt utenfor arbeidsområdet, som i forhåndsvisningen.
const SIDE: Sidevalg = {
  event: EVENT,
  løypeId: null,
  paatrykk: PAATRYKK,
  utsnitt: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
}

/** Strekene i laget, også dem inne i klipp. */
function streker(lag: Primitiv[] | undefined): Strek[] {
  const ut: Strek[] = []
  for (const p of lag ?? []) {
    if (p.t === 'strek') ut.push(p)
    else if (p.t === 'klipp') ut.push(...streker(p.innhold))
  }
  return ut
}

describe('arbeidsområdet i utskriften', () => {
  it('tegner hele kartet i utsnittet når arbeidsområdet ikke er satt', async () => {
    const t = await løypetegning({ t: 'ocad', ocad: KART }, SIDE, new Map())
    expect(streker(t.liste.lag.get(SVART))).toHaveLength(3)
    expect(t.liste.lag.get(SVART)!.some((p) => p.t === 'klipp')).toBe(false)
  })

  it('tegner bare kartet innenfor, klippet langs kanten av arbeidsområdet', async () => {
    const kilde: Kartkilde = { t: 'ocad', ocad: KART, kropp: KROPP }
    const t = await løypetegning(kilde, SIDE, new Map())
    const lag = t.liste.lag.get(SVART)!
    expect(lag).toHaveLength(1)
    const klipp = lag[0]!
    expect(klipp.t).toBe('klipp')
    if (klipp.t !== 'klipp') return
    expect(klipp.klipp).toEqual([FLYTT, -10, -10, LINJE, 10, -10, LINJE, 10, 10, LINJE, -10, 10, LUKK])
    // Streken langt utenfor er borte; den over kanten står igjen, klippet.
    const igjen = streker(klipp.innhold)
    expect(igjen).toHaveLength(2)
    expect(igjen.every((s) => s.bane[1]! < 10)).toBe(true)
  })

  it('klipper også fra bufferet for grunnkartet, som PDF-en med flere sider bruker', async () => {
    const kilde: Kartkilde = { t: 'ocad', ocad: KART, kropp: KROPP }
    const buffer = new Map()
    await løypetegning(kilde, SIDE, new Map(), buffer)
    const igjen = await løypetegning(kilde, SIDE, new Map(), buffer)
    expect(streker(igjen.liste.lag.get(SVART))).toHaveLength(2)
  })

  it('finner bildene også inne i klippet, så skjermen kan tegne dem', () => {
    const liste = new Tegneliste()
    liste.bilde(SVART, { x: 0, y: 0, bredde: 1, høyde: 1, piksler: { bredde: 1, høyde: 1, kanaler: 3 } })
    klippTil(liste, KROPP)
    expect(bilderI(liste)).toHaveLength(1)
  })
})
