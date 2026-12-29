import { describe, expect, it } from 'vitest'
import type { OcadKoordinat } from '../kartsymboler'
import { målestokkTekst, type Paatrykk } from '../kartnorm'
import type { Control, EventData, Kartobjekt } from '../types'
import { FLYTT, LINJE, KURVE, type Bane } from './bane'
import { løypetegning, type Sidevalg } from './loypePdf'
import { FARGE_LILLA } from './loypeTegner'
import type { OcadKart, OcadObjekt, OcadSymbol } from './ocadTegner'
import type { Klipp, Primitiv, Strek, Tekst } from './tegneliste'

/** Innfelt kart (lib/innfelt.ts) i utskriften: mikroorientering i en egen ramme på arket. */

const SVART = 2
const pkt = (x: number, y: number): OcadKoordinat => Object.assign([x, y], { xFlags: 0, yFlags: 0 })
const KART: OcadKart = {
  colors: [{ number: SVART, name: 'Svart', cmyk: [0, 0, 0, 100], renderOrder: 0 }],
  symbols: [
    { number: '505.0', description: '', status: 0, type: 2, symNum: 5050, lineColor: SVART, lineWidth: 10, lineStyle: 0 } as unknown as OcadSymbol,
  ],
  // En sti gjennom hele området, 2 mm nord for postene.
  objects: [
    { objType: 2, sym: 5050, ang: 0, objIndex: { status: 1 }, coordinates: [pkt(-5000, 200), pkt(5000, 200)] },
  ] as unknown as OcadObjekt[],
}
const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'utskrift', norm: 'isom' }
/** Viser 20 × 10 mm av kartet rundt origo i 1:5 000, midt i (60, 60) på arket. */
const INNFELT: Kartobjekt = {
  id: 'i1',
  art: 'ramme',
  punkter: [{ x: 40, y: 70 }, { x: 80, y: 50 }],
  farge: 'purple',
  linje: { slag: 'single', bredde: 0.5 },
  innfelt: { midt: { x: 0, y: 0 }, målestokk: 5000 },
}
const post = (id: string, x: number, kind: Control['kind'] = 'normal'): Control => ({ id, kind, code: id, x, y: 0, descriptions: [] })
const event = (objekter: Kartobjekt[]): EventData => ({
  title: 'Test',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('S', -60, 'start'), post('31', -8), post('32', 0), post('33', 8), post('F', 60, 'finish')],
  courses: [{ id: '1', name: 'A', kind: 'linear', controlIds: ['S', '31', '32', '33', 'F'], lengthM: 1200 }] as unknown as EventData['courses'],
  objekter,
})
const side = (objekter: Kartobjekt[], valg: Partial<Sidevalg> = {}): Sidevalg => ({
  event: event(objekter),
  løypeId: '1',
  paatrykk: PAATRYKK,
  utsnitt: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
  ...valg,
})
const tegn = (objekter: Kartobjekt[], valg?: Partial<Sidevalg>) => løypetegning({ t: 'ocad', ocad: KART }, side(objekter, valg), new Map())

const flate = (lag: Primitiv[] | undefined): Primitiv[] =>
  (lag ?? []).flatMap((p) => (p.t === 'klipp' ? flate(p.innhold) : [p]))
/** Midten og bredden på hver ring (en delbane av fire kurver) i lagene. */
function ringer(lag: Primitiv[]): { x: number; y: number; r: number }[] {
  const ut: { x: number; y: number; r: number }[] = []
  for (const s of lag.filter((p): p is Strek => p.t === 'strek')) {
    const b: Bane = s.bane
    for (let i = 0; i < b.length; i++) {
      if (b[i] === FLYTT && b[i + 3] === KURVE) {
        const x = [b[i + 1]!]
        const y = [b[i + 2]!]
        for (let j = i + 3; b[j] === KURVE; j += 7) {
          x.push(b[j + 5]!)
          y.push(b[j + 6]!)
        }
        const [a, c] = [Math.min(...x), Math.max(...x)]
        ut.push({ x: (a + c) / 2, y: (Math.min(...y) + Math.max(...y)) / 2, r: (c - a) / 2 })
      }
      i += b[i] === KURVE ? 6 : b[i] === FLYTT || b[i] === LINJE ? 2 : 0
    }
  }
  return ut
}
const innfelte = (t: Awaited<ReturnType<typeof tegn>>) => t.farger.filter((f) => f.navn.startsWith('Innfelt: '))
const iInnfelt = (t: Awaited<ReturnType<typeof tegn>>) => innfelte(t).flatMap((f) => flate(t.liste.lag.get(f.nummer)))

describe('innfelt kart på arket', () => {
  it('flytter posten løypa både kommer til og går fra i området, til det innfelte kartet', async () => {
    const uten = await tegn([])
    const med = await tegn([INNFELT])
    const x = (l: { x: number; r: number }[]) => [...new Set(l.filter((q) => q.r < 4).map((q) => Math.round(q.x)))].sort((a, b) => a - b)
    expect(x(ringer(flate(uten.liste.lag.get(FARGE_LILLA))))).toEqual([-8, 0, 8, 60])
    expect(x(ringer(flate(med.liste.lag.get(FARGE_LILLA))))).toEqual([-8, 8, 60])
    // Dobbelt så langt mellom postene, og midt i ramma. Målet er utenfor.
    expect(x(ringer(iInnfelt(med)))).toEqual([44, 60, 76])
  })

  it('har like store ringer og de samme numrene som i kartet rundt, og et større kart', async () => {
    const t = await tegn([INNFELT])
    const r = (l: { x: number; r: number }[], sted: number) => l.find((q) => Math.abs(q.x - sted) < 0.5)!.r
    expect(r(ringer(iInnfelt(t)), 44)).toBeCloseTo(r(ringer(flate(t.liste.lag.get(FARGE_LILLA))), -8), 5)
    const numre = iInnfelt(t).filter((p): p is Tekst => p.t === 'tekst' && p.omriss === undefined)
    expect(new Set(numre.map((n) => n.linjer[0]))).toEqual(new Set(['1', '2', '3']))
    // Stien ligger 2 mm nord for postene: 4 mm i det innfelte kartet, med dobbel strek.
    const svart = innfelte(t).find((f) => f.navn === 'Innfelt: Svart')!
    const [sti] = flate(t.liste.lag.get(svart.nummer)) as Strek[]
    expect(sti!.bane[2]).toBeCloseTo(64)
    const [vanlig] = flate(t.liste.lag.get(SVART)) as Strek[]
    expect(sti!.bredde).toBeCloseTo(vanlig!.bredde * 2)
  })

  it('ligger klippet til ramma, over kartet og løypa og under resten av layouten', async () => {
    const t = await tegn([INNFELT, { id: 't', art: 'tekst', punkter: [{ x: 0, y: 90 }, { x: 40, y: 80 }], tekst: 'Tittel', farge: 'black' }])
    const orden = (n: number) => t.farger.find((f) => f.nummer === n)!.orden
    const bunn = t.farger.find((f) => f.navn === 'Bunnen i et innfelt kart')!
    for (const f of innfelte(t)) {
      expect(f.orden).toBeLessThan(bunn.orden)
      const [klipp] = t.liste.lag.get(f.nummer) as Klipp[]
      expect(klipp!.t).toBe('klipp')
      expect(klipp!.klipp.slice(0, 3)).toEqual([FLYTT, 40, 50])
    }
    expect(bunn.orden).toBeLessThan(orden(SVART))
    expect(bunn.orden).toBeLessThan(orden(FARGE_LILLA))
    // Ramma ligger over kartet i den, også når den er lilla som løypa.
    const ramme = t.farger.find((f) => f.navn.startsWith('Ramme rundt innfelt kart'))!
    expect(flate(t.liste.lag.get(ramme.nummer)).map((p) => p.t).sort()).toEqual(['strek', 'tekst'])
    expect(ramme.orden).toBeLessThan(Math.min(...innfelte(t).map((f) => f.orden)))
    const svart = t.farger.find((f) => f.navn === 'Svart i layout')!
    expect(svart.orden).toBeLessThan(Math.min(...innfelte(t).map((f) => f.orden)))
  })

  it('har målestokken over ramma, med mindre den er slått av', async () => {
    const har = async (o: Kartobjekt) =>
      [...(await tegn([o])).liste.lag.values()].some((l) => flate(l).some((p) => p.t === 'tekst' && p.linjer[0] === målestokkTekst(5000)))
    expect(await har(INNFELT)).toBe(true)
    expect(await har({ ...INNFELT, innfelt: { ...INNFELT.innfelt!, utenMålestokk: true } })).toBe(false)
  })

  it('lar alle postene stå i kartet når det er valgt', async () => {
    const t = await tegn([{ ...INNFELT, innfelt: { ...INNFELT.innfelt!, allePoster: true } }])
    expect(ringer(flate(t.liste.lag.get(FARGE_LILLA))).some((q) => Math.abs(q.x) < 0.5 && q.r < 4)).toBe(true)
  })

  it('kan ha sitt eget kartinnhold, uten at kartet rundt endres', async () => {
    const med = (filter: NonNullable<Kartobjekt['innfelt']>['filter']): Kartobjekt => ({
      ...INNFELT,
      innfelt: { ...INNFELT.innfelt!, ...(filter ? { filter } : {}) },
    })
    const stier = (t: Awaited<ReturnType<typeof tegn>>) => ({
      rundt: flate(t.liste.lag.get(SVART)).length,
      inni: innfelte(t).filter((f) => f.navn === 'Innfelt: Svart').length,
    })
    // Uten stier bare i det innfelte kartet, og omvendt.
    expect(stier(await tegn([med({ skjul: ['stier'] })]))).toEqual({ rundt: 1, inni: 0 })
    expect(stier(await tegn([med({ skjul: [] })], { filter: { skjul: ['stier'] } }))).toEqual({ rundt: 0, inni: 1 })
    // Uten eget innhold følger det kartet rundt.
    expect(stier(await tegn([INNFELT], { filter: { skjul: ['stier'] } }))).toEqual({ rundt: 0, inni: 0 })
    // Postene står der uansett.
    expect(ringer(iInnfelt(await tegn([med({ skjul: ['stier'] })]))).filter((q) => q.r < 4)).toHaveLength(3)
  })

  it('lar sitt eget innhold gå foran et område med eget kartinnhold i kartet', async () => {
    const område: Kartobjekt = {
      id: 'o1',
      art: 'filterområde',
      punkter: [{ x: -20, y: -20 }, { x: 20, y: -20 }, { x: 20, y: 20 }, { x: -20, y: 20 }],
      filter: { skjul: ['stier'] },
    }
    const sti = async (o: Kartobjekt) => {
      const t = await tegn([område, o])
      return flate(t.liste.lag.get(innfelte(t).find((f) => f.navn === 'Innfelt: Svart')?.nummer ?? 0))
    }
    const klippet = (await tegn([område, INNFELT])).farger.filter((f) => f.navn === 'Innfelt: Svart')
    expect(klippet).toHaveLength(1)
    // Med eget innhold er stien tegnet rett inn, uten klippet rundt området.
    const t = await tegn([område, { ...INNFELT, innfelt: { ...INNFELT.innfelt!, filter: { skjul: [] } } }])
    const lag = t.liste.lag.get(innfelte(t).find((f) => f.navn === 'Innfelt: Svart')!.nummer)![0] as Klipp
    expect(lag.innhold.map((p) => p.t)).toEqual(['strek'])
    expect(await sti({ ...INNFELT, innfelt: { ...INNFELT.innfelt!, filter: { skjul: ['stier'] } } })).toHaveLength(0)
  })

  it('beholder et nummer som er flyttet for hånd, bare når det får plass i ramma', async () => {
    const nummer = async (x: number) => {
      const s = side([INNFELT])
      const courses = s.event.courses.map((c) => ({ ...c, nummerplass: { 31: { x, y: 0 } } }))
      const t = await løypetegning({ t: 'ocad', ocad: KART }, { ...s, event: { ...s.event, courses } }, new Map())
      const n = iInnfelt(t).find((p): p is Tekst => p.t === 'tekst' && p.omriss === undefined && p.linjer[0] === '1')!
      return n.x
    }
    // Post 31 står i (44, 60) på arket, og kanten av ramma i 40. Til høyre er det plass.
    expect(await nummer(8)).toBeCloseTo(52)
    expect(await nummer(-8)).toBeGreaterThan(41)
  })

  it('klippes til formen på ramma, og streken følger den', async () => {
    const oval: Kartobjekt = {
      ...INNFELT,
      kurve: [{ x: 1, y: 0.5, hx: 0, hy: 0.276 }, { x: 0.5, y: 1, hx: -0.276, hy: 0 }, { x: 0, y: 0.5, hx: 0, hy: -0.276 }, { x: 0.5, y: 0, hx: 0.276, hy: 0 }],
    }
    for (const slag of ['single', 'dashed', 'double'] as const) {
      const t = await tegn([{ ...oval, linje: { slag, bredde: 1 } }])
      const klipp = t.liste.lag.get(innfelte(t)[0]!.nummer)![0] as Klipp
      // Kurven, ikke hjørnene i boksen.
      expect(klipp.klipp.slice(0, 3)).toEqual([FLYTT, 80, 60])
      expect(klipp.klipp.length).toBeGreaterThan(60)
      const ramme = t.farger.find((f) => f.navn.startsWith('Ramme rundt innfelt kart'))!
      const streker = flate(t.liste.lag.get(ramme.nummer)).filter((p): p is Strek => p.t === 'strek')
      expect(streker, slag).toHaveLength(slag === 'double' ? 2 : 1)
      // Ingen strek i hjørnet av boksen.
      const nær = streker.some((s) => s.bane.some((v, i) => Math.abs(v - 40) < 1 && Math.abs(s.bane[i + 1]! - 50) < 1))
      expect(nær, slag).toBe(false)
    }
    // Postene ytterst er innenfor ovalen, og står i kartet som før.
    expect(ringer(iInnfelt(await tegn([oval]))).filter((q) => q.r < 4)).toHaveLength(3)
  })

  it('kan stå i gråtoner i et kart i farger', async () => {
    const t = await tegn([{ ...INNFELT, innfelt: { ...INNFELT.innfelt!, filter: { skjul: [], gråtoner: true } } }])
    const lilla = (f: { cmyk: number[] }) => f.cmyk[1]! > 0.5
    // Løypa er fortsatt lilla, både i kartet rundt og i det innfelte.
    expect(innfelte(t).some(lilla)).toBe(true)
    expect(innfelte(t).find((f) => f.navn === 'Innfelt: Svart')!.cmyk).toEqual([0, 0, 0, 1])
  })

  it('tegnes ikke i kartlaget i forhåndsvisningen, men postene er borte der også', async () => {
    const t = await tegn([INNFELT], { utenInnfelt: true })
    expect(innfelte(t)).toHaveLength(0)
    expect(ringer(flate(t.liste.lag.get(FARGE_LILLA))).some((q) => Math.abs(q.x) < 0.5 && q.r < 4)).toBe(false)
  })

  it('står rett på arket når kartet dreies, og viser det samme stedet', async () => {
    const t = await tegn([INNFELT], { rotasjon: { grader: 90 } })
    const midt = ringer(iInnfelt(t)).filter((q) => q.r < 4)
    // Løypa går nå loddrett, og ramma er 10 mm høy i kartet: bare posten i midten er med.
    expect([...new Set(midt.map((q) => `${Math.round(q.x)},${Math.round(q.y)}`))]).toEqual(['60,60'])
    const klipp = t.liste.lag.get(innfelte(t)[0]!.nummer)![0] as Klipp
    expect(klipp.klipp.slice(0, 3)).toEqual([FLYTT, 40, 50])
  })
})
