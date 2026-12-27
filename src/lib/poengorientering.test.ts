import { describe, expect, it } from 'vitest'
import {
  besøksrekkefølge,
  byggLøpsløype,
  type Løpsløype,
  type Løpsresultat,
  lesLøpsløype,
  plassering,
  poengFor,
  poengregler,
  resultatliste,
  resultatstatus,
  sammenlign,
} from './klokkelop'
import { settPoengEtterKode } from './loypelegging'
import type { Sporpunkt } from './sporfil'
import { stemple } from './stempling'
import type { Control, Course } from './types'

const N = 0.000009
const Ø = 0.000017
const ved = (øst: number, nord: number): [number, number] => [58 + nord * N, 8 + øst * Ø]

/** Start, tre poster med 3, 4 og 5 poeng, og mål. 45 min, 3 p per minutt over, 30 min grense. */
const løype: Løpsløype = {
  id: 'p',
  navn: 'Poeng',
  lengde: 0,
  poster: [
    ['S', ...ved(0, 0), 's'],
    ['31', ...ved(0, 300), 'p'],
    ['42', ...ved(300, 300), 'p'],
    ['53', ...ved(-300, 0), 'p'],
    ['M', ...ved(300, 0), 'm'],
  ],
  poeng: { verdier: [3, 4, 5, 0], makstid: 45 * 60, trekk: 3, grense: 30 },
}

function resultat(id: string, tider: (number | null)[], ferdig = true): Løpsresultat {
  return { id, navn: id, løype: 'p', løypenavn: 'Poeng', start: 1_800_000_000, tider, manuelle: [], ferdig, oppdatert: 0 }
}

describe('poengene i en poengløype', () => {
  it('teller postene som er tatt, og trekker per påbegynte minutt over makstida', () => {
    expect(poengFor(resultat('a', [600, 300, null, 2000]), løype)).toMatchObject({
      poeng: 7,
      trekk: 0,
      sum: 7,
      antall: 2,
      tid: 2000,
    })
    // 61 s over: to påbegynte minutter.
    const sent = poengFor(resultat('b', [600, 300, 900, 45 * 60 + 61]), løype)
    expect(sent).toMatchObject({ poeng: 12, trekk: 6, sum: 6, over: 61, forSent: false })
    // Trekket gir aldri under null.
    expect(poengFor(resultat('c', [600, null, null, 45 * 60 + 600]), løype).sum).toBe(0)
    expect(poengFor(resultat('d', [600, null, null, 45 * 60 + 31 * 60]), løype).forSent).toBe(true)
  })

  it('godkjenner uten alle postene, men ikke uten mål eller over grensen', () => {
    expect(resultatstatus(resultat('a', [600, null, null, 2000]), løype)).toBe('ok')
    expect(resultatstatus(resultat('b', [600, null, null, null]), løype)).toBe('mangler')
    expect(resultatstatus(resultat('c', [600, null, null, 45 * 60 + 31 * 60]), løype)).toBe('mangler')
    expect(resultatstatus(resultat('d', [600, null, null, null], false), løype, 1000)).toBe('underveis')
    // Uten løypa er det en vanlig løype, der postene mangler.
    expect(resultatstatus(resultat('a', [600, null, null, 2000]))).toBe('mangler')
  })

  it('ordner etter poengsummen, og ved likt etter tiden', () => {
    const liste = resultatliste(
      [
        resultat('treg7', [600, 300, null, 2500]),
        resultat('rask7', [600, 300, null, 2000]),
        resultat('ni', [null, 300, 900, 2600]),
        resultat('ute', [600, null, null, null], false),
      ],
      løype,
    )
    expect(liste.map((r) => r.id)).toEqual(['ni', 'rask7', 'treg7', 'ute'])
    const tabell = sammenlign(liste, løype)
    expect(tabell.map((s) => s.plass)).toEqual([1, 2, 3, null])
    expect(tabell[1].poeng).toMatchObject({ sum: 7, bak: 2 })
    // Tiden ved posten, ikke strekktider.
    expect(tabell[0].strekk.map((s) => s.tid)).toEqual([null, 300, 900, 2600])
    expect(plassering(liste, 'rask7', løype)).toEqual({ plass: 2, av: 3, bak: 0, poeng: 7, poengbak: 2 })
  })

  it('gir postene i rekkefølgen løperen tok dem', () => {
    expect(besøksrekkefølge(resultat('a', [600, 300, null, 2000]))).toEqual([1, 0, 3])
  })
})

describe('poengløypa i et klokkeløp', () => {
  const controls: Control[] = [
    { id: 's', kind: 'start', code: 'S', x: 0, y: 0 },
    { id: 'a', kind: 'normal', code: '31', x: 0, y: 30 },
    { id: 'b', kind: 'normal', code: '42', x: 30, y: 30 },
    { id: 'm', kind: 'finish', code: 'M', x: 30, y: 0 },
  ] as Control[]
  const course = {
    id: 'p',
    name: 'Poeng',
    controlIds: ['s', 'a', 'b', 'a', 'm'],
    lengthM: 0,
    art: 'poeng',
    poeng: { a: 3, b: 4 },
  } as Course

  it('får poengene fra løypa, én gang per post, og reglene', () => {
    const l = byggLøpsløype(course, controls, new Map(), (x, y) => ({ lat: 58 + y / 1e4, lon: 8 + x / 1e4 }), {
      makstid: 30 * 60,
    })!
    expect(l.poster.map((p) => p[0])).toEqual(['S', '31', '42', 'M'])
    expect(l.poeng).toEqual({ verdier: [3, 4, 0], makstid: 1800, trekk: 3, grense: 30 })
    // Det serveren leser, er det samme.
    expect(lesLøpsløype(JSON.parse(JSON.stringify(l)))).toEqual(l)
    // Feil antall verdier avvises.
    expect(lesLøpsløype({ ...l, poeng: { ...l.poeng, verdier: [1] } })).toBeNull()
  })

  it('har standardregler: 45 min, trekk lik den minste postverdien, 30 min grense', () => {
    expect(poengregler([20, 10, 0])).toEqual({ verdier: [20, 10, 0], makstid: 2700, trekk: 10, grense: 30 })
    expect(poengregler([20], { grense: null, trekk: 0 })).toMatchObject({ grense: null, trekk: 0 })
  })
})

describe('virtuelle stemplinger i en poengløype', () => {
  function langs(start: number, ...steder: [number, number][]): Sporpunkt[] {
    const ut: Sporpunkt[] = []
    let t = start
    for (let i = 1; i < steder.length; i++) {
      const [ax, ay] = steder[i - 1]
      const [bx, by] = steder[i]
      const lengde = Math.hypot(bx - ax, by - ay)
      const n = Math.max(1, Math.round(lengde / 10))
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const s = k / n
        ut.push([...ved(ax + (bx - ax) * s, ay + (by - ay) * s), t + (lengde * s * 1000) / 4])
      }
      t += (lengde * 1000) / 4
    }
    return ut
  }

  it('stempler postene i den rekkefølgen sporet tar dem, og ikke dem det ikke var innom', () => {
    const spor = langs(1_780_000_000_000, [0, -50], [0, 0], [300, 300], [0, 300], [300, 0], [300, -40])
    const s = stemple(løype, 20, spor)!
    const [t31, t42, t53, tm] = s.tider
    expect(t42).not.toBeNull()
    expect(t31).not.toBeNull()
    expect(t53).toBeNull()
    expect(tm).not.toBeNull()
    expect(t42!).toBeLessThan(t31!)
    expect(t31!).toBeLessThan(tm!)
    // Uten poengreglene er det rekkefølge: 31 først, og 42 etter den.
    const iRekke = stemple({ poster: løype.poster }, 20, spor)!
    expect(iRekke.tider[1]).toBeNull()
  })
})

describe('poeng etter koden', () => {
  it('gir tierssifferet, eller tiere', () => {
    const event = {
      controls: [
        { id: 'a', kind: 'normal', code: '31' },
        { id: 'b', kind: 'normal', code: '47' },
        { id: 'm', kind: 'finish', code: 'M' },
      ],
      courses: [{ id: 'p', name: 'P', controlIds: ['a', 'b', 'm'], lengthM: 0, art: 'poeng' }],
    }
    const utkast = { event } as unknown as Parameters<typeof settPoengEtterKode>[0]
    const tre = settPoengEtterKode(utkast, 'p', 1)
    expect(tre.event.courses[0].poeng).toEqual({ a: 3, b: 4 })
    expect(settPoengEtterKode(utkast, 'p', 10).event.courses[0].poeng).toEqual({ a: 30, b: 40 })
  })
})
