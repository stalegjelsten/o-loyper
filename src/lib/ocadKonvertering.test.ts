import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lesOcad } from './courseFile'
import { parseOcadCourses } from './ocadCourse'
import {
  kanLagresIOcad,
  medPurplePenIder,
  ocadPostendringer,
  ppenFilnavn,
  tilPurplePen,
} from './ocadKonvertering'
import { parsePpen } from './ppen'
import type { EventData, Kartsymbol } from './types'

/** En løypefil slik appen har lest den fra OCAD. */
function ocadLøype(): EventData {
  return {
    title: 'Testløp',
    mapFile: 'C:\\Kart\\Skogen.ocd',
    mapScale: 10000,
    printScale: 10000,
    controls: [
      { id: 'ocad:S1', kind: 'start', x: 0, y: 0, descriptions: [] },
      {
        id: 'ocad:31',
        kind: 'normal',
        code: '31',
        x: 30,
        y: 0,
        descriptions: [{ box: 'D', ref: '1.10' }],
      },
      { id: 'ocad:32', kind: 'normal', code: '32', x: 30, y: 40, descriptions: [] },
      { id: 'ocad:M1', kind: 'finish', x: 0, y: 40, descriptions: [] },
    ],
    courses: [
      {
        id: 'Lang',
        name: 'H21',
        controlIds: ['ocad:S1', 'ocad:31', 'ocad:32', 'ocad:M1'],
        lengthM: 1000,
      },
      { id: 'Kort', name: 'D21', controlIds: ['ocad:S1', 'ocad:32', 'ocad:M1'], lengthM: 700 },
    ],
    legs: [
      {
        fromId: 'ocad:S1',
        toId: 'ocad:31',
        courseId: 'Lang',
        bends: [{ x: 15, y: 5 }],
        merking: 'ingen',
      },
    ],
    symboler: [{ art: 'forbudt-område', punkter: [{ x: 1, y: 1 }], løyper: ['Kort'] } as never],
  }
}

describe('kanLagresIOcad', () => {
  const før = ocadLøype()

  it('godtar flytting, ny kode og ny beskrivelse på poster som finnes', () => {
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) =>
        c.id === 'ocad:31'
          ? { ...c, x: 31, code: '41', descriptions: [{ box: 'D', ref: '1.11' }] }
          : c,
      ),
    }
    expect(kanLagresIOcad(før, etter)).toBe(true)
    expect(ocadPostendringer(før, etter)).toEqual([
      {
        controlId: '31',
        posisjon: { x: 31, y: 0 },
        kode: '41',
        beskrivelse: [{ box: 'D', ref: '1.11' }],
      },
    ])
  })

  it('godtar en ny post, som løypeskriveren tar', () => {
    const etter: EventData = {
      ...før,
      controls: [
        ...før.controls,
        { id: 'pp:33', kind: 'normal', code: '33', x: 5, y: 5, descriptions: [] },
      ],
    }
    expect(kanLagresIOcad(før, etter)).toBe(true)
  })

  it('godtar ny rekkefølge i en løype, som løypeskriveren tar', () => {
    const etter: EventData = {
      ...før,
      courses: før.courses.map((c) =>
        c.id === 'Lang'
          ? { ...c, controlIds: ['ocad:S1', 'ocad:32', 'ocad:31', 'ocad:M1'] }
          : c,
      ),
    }
    expect(kanLagresIOcad(før, etter)).toBe(true)
  })

  it('godtar et uendret utkast', () => {
    expect(kanLagresIOcad(før, før)).toBe(true)
    expect(ocadPostendringer(før, før)).toEqual([])
  })
})

describe('medPurplePenIder', () => {
  it('nummererer postene og løypene, og tar med alt som peker på dem', () => {
    const ut = medPurplePenIder(ocadLøype())
    expect(ut.controls.map((c) => c.id)).toEqual(['pp:1', 'pp:2', 'pp:3', 'pp:4'])
    expect(ut.courses.map((c) => c.id)).toEqual(['1', '2'])
    expect(ut.courses[1]!.controlIds).toEqual(['pp:1', 'pp:3', 'pp:4'])
    expect(ut.legs).toEqual([
      { fromId: 'pp:1', toId: 'pp:2', bends: [{ x: 15, y: 5 }], merking: 'ingen' },
    ])
    expect(ut.symboler![0]!.løyper).toEqual(['2'])
    // Kodene står igjen: det er dem løperne ser.
    expect(ut.controls[1]!.code).toBe('31')
  })
})

describe('tilPurplePen', () => {
  it('lager en Purple Pen-fil som leses tilbake med samme løyper', () => {
    const { text, event } = tilPurplePen(ocadLøype())
    expect(text).toContain('<course-scribe-event>')
    expect(text).toContain('Skogen.ocd')
    expect(text).not.toContain('C:\\Kart')

    const lest = parsePpen(text)
    expect(lest.controls).toHaveLength(4)
    expect(lest.courses.map((c) => c.name)).toEqual(['H21', 'D21'])
    expect(lest.courses[0]!.controlIds.map((id) => lest.controls.find((c) => c.id === id)!.kind))
      .toEqual(['start', 'normal', 'normal', 'finish'])
    const p31 = lest.controls.find((c) => c.code === '31')!
    expect(p31.x).toBeCloseTo(30)
    expect(p31.descriptions).toEqual([{ box: 'D', ref: '1.10' }])
    expect(event.courses).toHaveLength(2)
  })

  it('tar med påtrykket, som ikke har noen id i OCAD-fila', () => {
    const firkant = (x: number, s: number) => [
      { x, y: 0 },
      { x: x + s, y: 0 },
      { x: x + s, y: s },
      { x, y: s },
    ]
    const symboler: Kartsymbol[] = [
      { art: 'forbudt-område', punkter: firkant(0, 10) },
      { art: 'forbudt-område', punkter: firkant(20, 30), hull: [firkant(22, 5).map((p) => ({ x: p.x, y: p.y + 2 }))] },
      { art: 'forbudt-grense', punkter: firkant(60, 5), løyper: ['Kort'] },
      { art: 'kartutdeling', punkter: [{ x: 1, y: 1 }] },
    ]
    const { text, merknader } = tilPurplePen({ ...ocadLøype(), symboler })
    const lest = parsePpen(text)
    expect(lest.symboler!.map((s) => s.art)).toEqual(['forbudt-område', 'forbudt-område', 'forbudt-grense'])
    expect(new Set(lest.symboler!.map((s) => s.id)).size).toBe(3)
    expect(lest.symboler![2]!.løyper).toEqual(['2'])
    expect(merknader.join()).toContain('kartutdeling')
    // Hullet er fortsatt åpent: ringen går rundt det motsatt vei.
    const r = lest.symboler![1]!.punkter
    const areal = Math.abs(r.reduce((a, p, i) => a + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0)) / 2
    expect(areal).toBeCloseTo(30 * 30 - 5 * 5, 1)
  })

  it('setter sprintnormen for et sprintkart, siden OCAD-fila ikke oppgir noen norm', () => {
    const skog = parsePpen(tilPurplePen(ocadLøype()).text)
    expect(skog.kartnorm).toBe('isom')
    const sprint = parsePpen(tilPurplePen({ ...ocadLøype(), mapScale: 4000 }).text)
    expect(sprint.kartnorm).toBe('issprom')
  })
})

describe('ppenFilnavn', () => {
  it('bytter endelsen og tar bort mappa', () => {
    expect(ppenFilnavn('Løyper.ocd')).toBe('Løyper.ppen')
    expect(ppenFilnavn('C:\\OL\\Løyper 2026.ocd')).toBe('Løyper 2026.ppen')
  })
})

/** Den ekte løypefila, utelatt fra git — se ocadSkriv.test.ts. */
const FIL = resolve(process.cwd(), 'testfil løypefil OCAD 2018.ocd')

describe.skipIf(!existsSync(FIL))('tilPurplePen med en ekte OCAD-løypefil', () => {
  it('får med alle postene og løypene, med samme koder og rekkefølge', async () => {
    const buf = readFileSync(FIL)
    const ocad = parseOcadCourses(
      await lesOcad(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer),
    )
    const { text, merknader, nyId } = tilPurplePen(ocad, 'Kart.ocd')
    const lest = parsePpen(text)
    expect(merknader).toEqual([])
    expect(lest.controls).toHaveLength(ocad.controls.length)
    expect(lest.courses.map((c) => c.name)).toEqual(ocad.courses.map((c) => c.name))

    const kodeEtterId = (e: EventData) => new Map(e.controls.map((c) => [c.id, c]))
    const iOcad = kodeEtterId(ocad)
    const iPpen = kodeEtterId(lest)
    for (const [i, løype] of ocad.courses.entries()) {
      expect(lest.courses[i]!.controlIds).toEqual(løype.controlIds.map((id) => nyId.get(id)))
    }
    for (const [gammel, ny] of nyId) {
      const a = iOcad.get(gammel)!
      const b = iPpen.get(ny)!
      expect(b.kind).toBe(a.kind)
      expect(b.code).toBe(a.code)
      expect(b.x).toBeCloseTo(a.x, 2)
      expect(b.y).toBeCloseTo(a.y, 2)
      expect(b.descriptions).toEqual(a.descriptions)
    }
  })
})
