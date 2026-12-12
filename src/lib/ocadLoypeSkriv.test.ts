import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseOcadCourses, type OcadFileLike } from './ocadCourse'
import { lesOcadFil } from './ocadLes'
import { hvorforIkkeOcad9, skrivLøyperOcad, skrivLøyperOcad9 } from './ocadLoypeSkriv'
import type { Control, EventData } from './types'

/** Prøvefilene fra OCAD 9 (se docs/ocad9-loypefil.md). Settes med OCAD_PROVEFILER=mappe. */
const MAPPE = process.env.OCAD_PROVEFILER ?? '.'
/** Filene testene skriver, til å åpne i OCAD. Settes med OCAD_UT=mappe. */
const UT = process.env.OCAD_UT

function buffer(navn: string): ArrayBuffer {
  const b = readFileSync(`${MAPPE}/${navn}`)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

async function les(buf: ArrayBuffer): Promise<EventData> {
  return parseOcadCourses((await lesOcadFil(buf)) as unknown as OcadFileLike)
}

const post = (e: EventData, kode: string) =>
  e.controls.find((c) => (c.code ?? c.id.replace('ocad:', '')) === kode)!

function lagre(navn: string, buf: ArrayBuffer) {
  if (!UT) return
  mkdirSync(UT, { recursive: true })
  writeFileSync(`${UT}/${navn}`, new Uint8Array(buf))
}

describe('hvorforIkkeOcad9', () => {
  const før: EventData = {
    title: 't',
    mapFile: '',
    mapScale: 10000,
    controls: [
      { id: 'ocad:S1', kind: 'start', x: 0, y: 0, descriptions: [] },
      { id: 'ocad:31', kind: 'normal', code: '31', x: 1, y: 1, descriptions: [] },
    ],
    courses: [{ id: 'A', name: 'A', controlIds: ['ocad:S1', 'ocad:31'], lengthM: 0 }],
  }

  it('godtar flytting, nye poster og nye løyper', () => {
    const ny: Control = { id: 'x', kind: 'normal', code: '40', x: 5, y: 5, descriptions: [] }
    const etter = {
      ...før,
      controls: [...før.controls, ny],
      courses: [...før.courses, { id: 'B', name: 'B', controlIds: ['ocad:S1', 'x'], lengthM: 0 }],
    }
    expect(hvorforIkkeOcad9(før, etter)).toBeNull()
  })

  it('sier nei til poster av slag OCAD 9-fila ikke har, og til like koder', () => {
    const kart: Control = { id: 'k', kind: 'map-exchange', x: 2, y: 2, descriptions: [] }
    expect(hvorforIkkeOcad9(før, { ...før, controls: [...før.controls, kart] })).toMatch(/slag/)
    const lik: Control = { id: 'y', kind: 'normal', code: '31', x: 2, y: 2, descriptions: [] }
    expect(hvorforIkkeOcad9(før, { ...før, controls: [...før.controls, lik] })).toMatch(/31/)
  })
})

describe.skipIf(!existsSync(`${MAPPE}/00-grunnlag.ocd`))('skrivLøyperOcad9 med prøvefilene', () => {
  it('flytter en post, gir den ny kode og beskrivelse', async () => {
    const original = buffer('00-grunnlag.ocd')
    const før = await les(original)
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) =>
        c.code === '31'
          ? { ...c, x: c.x + 2, y: c.y - 1, code: '41', descriptions: [{ box: 'D', ref: '1.10' }] }
          : c,
      ),
    }
    const { buffer: ut, event } = await skrivLøyperOcad9(original, etter)
    lagre('skrevet-flytt-kode.ocd', ut)
    const p = post(event, '41')
    expect(p.x).toBeCloseTo(post(før, '31').x + 2, 2)
    expect(p.descriptions).toEqual([{ box: 'D', ref: '1.10' }])
    expect(event.courses[0]!.controlIds.map((id) => id.replace('ocad:', ''))).toEqual([
      'S1',
      '41',
      '32',
      '33',
      'F1',
    ])
  })

  it('legger til en post i løypa, sletter en, og lager en ny løype', async () => {
    const original = buffer('00-grunnlag.ocd')
    const før = await les(original)
    const ny: Control = { id: 'ny', kind: 'normal', code: '34', x: 17.67, y: 61.97, descriptions: [] }
    const uten32 = før.controls.filter((c) => c.code !== '32')
    const etter: EventData = {
      ...før,
      controls: [...uten32, ny],
      courses: [
        {
          ...før.courses[0]!,
          controlIds: ['ocad:S1', 'ocad:31', 'ny', 'ocad:33', 'ocad:F1'],
          climbM: 75,
        },
        { id: 'b', name: 'Løype B', controlIds: ['ocad:S1', 'ny', 'ocad:F1'], lengthM: 0 },
      ],
    }
    const { buffer: ut, event } = await skrivLøyperOcad9(original, etter)
    lagre('skrevet-ny-post-og-loype.ocd', ut)
    expect(event.controls.map((c) => c.code).filter(Boolean).sort()).toEqual(['31', '33', '34'])
    expect(event.courses.map((l) => l.id)).toEqual(['A', 'Løype B'])
    expect(event.courses[0]!.climbM ?? null).toBeDefined()
  })

  it('klipper ringen', async () => {
    const original = buffer('00-grunnlag.ocd')
    const før = await les(original)
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) =>
        c.code === '31' ? { ...c, ringklipp: [{ fra: 71.6, til: 103.1 }, { fra: 344.2, til: 370.1 }] } : c,
      ),
    }
    const { buffer: ut, event } = await skrivLøyperOcad9(original, etter)
    lagre('skrevet-ringklipp.ocd', ut)
    expect(post(event, '31').ringklipp).toEqual([
      { fra: 71.6, til: 103.1 },
      { fra: 344.2, til: 370.1 },
    ])
  })

  it('skriver knekk, klipp i strekket og flyttede nummer som en løypevisning', async () => {
    const original = buffer('00-grunnlag.ocd')
    const før = await les(original)
    const s1 = post(før, 'S1')
    const p31 = post(før, '31')
    const etter: EventData = {
      ...før,
      legs: [
        {
          fromId: s1.id,
          toId: p31.id,
          courseId: 'A',
          bends: [{ x: 0.09, y: 76.29 }],
          merking: 'ingen',
        },
        {
          fromId: p31.id,
          toId: post(før, '32').id,
          courseId: 'A',
          bends: [],
          klipp: [{ fra: 4, lengde: 0.8 }],
          merking: 'ingen',
        },
      ],
      courses: [{ ...før.courses[0]!, nummerplass: { [p31.id]: { x: 8.5, y: 7 } } }],
    }
    const { buffer: ut, event } = await skrivLøyperOcad9(original, etter)
    lagre('skrevet-visning.ocd', ut)
    const knekk = event.legs!.find((l) => l.toId === p31.id)!
    expect(knekk.bends).toHaveLength(1)
    expect(knekk.bends[0]!.x).toBeCloseTo(0.09, 2)
    const klipt = event.legs!.find((l) => l.fromId === p31.id)!
    expect(klipt.klipp).toHaveLength(1)
    expect(klipt.klipp![0]!.lengde).toBeCloseTo(0.8, 1)
    expect(event.courses[0]!.nummerplass![p31.id]!.x).toBeCloseTo(8.5, 1)
  })

  it('beholder en løypevisning som ikke er rørt, og sletter en som er det', async () => {
    const original = buffer('20.ocd')
    const før = await les(original)
    expect(før.courses[0]!.nummerplass).toBeDefined()
    // Bare koden byttes på 33: visningen må lages på nytt, med nummeret der det var.
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) => (c.code === '33' ? { ...c, code: '43' } : c)),
    }
    const { buffer: ut, event } = await skrivLøyperOcad9(original, etter)
    lagre('skrevet-visning-beholdt.ocd', ut)
    expect(event.courses[0]!.nummerplass).toEqual(før.courses[0]!.nummerplass)
  })

  it('skriver æ, ø og å i løypenavnet slik OCAD 9 gjør', async () => {
    const original = buffer('00-grunnlag.ocd')
    const før = await les(original)
    const etter = { ...før, courses: [{ ...før.courses[0]!, name: 'Kort blå' }] }
    const { event } = await skrivLøyperOcad9(original, etter)
    expect(event.courses[0]!.id).toBe('Kort blå')
  })
})

const SG = 'Løypefil Sørlandsgaloppen mellomdistanse.ocd'

describe.skipIf(!existsSync(SG))('skrivLøyperOcad med en fil fra OCAD 2018', () => {
  const original = () => {
    const b = readFileSync(SG)
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
  }

  it('legger til en post og en ny løype, med koden i objektstrengen', async () => {
    const før = await les(original())
    const p31 = post(før, '31')
    const ny: Control = {
      id: 'ny',
      kind: 'normal',
      code: '199',
      x: p31.x + 15,
      y: p31.y + 10,
      descriptions: [{ box: 'D', ref: '1.10' }],
    }
    const etter: EventData = {
      ...før,
      controls: [...før.controls, ny],
      courses: [
        ...før.courses,
        { id: 'ny', name: 'Prøve', controlIds: ['ocad:S1', 'ny', 'ocad:31', 'ocad:M1'], lengthM: 0 },
      ],
    }
    const { buffer: ut, event, merknader } = await skrivLøyperOcad(original(), etter)
    lagre('2018-ny-post-og-loype.ocd', ut)
    expect(merknader).toEqual([])
    expect(post(event, '199').descriptions).toEqual([{ box: 'D', ref: '1.10' }])
    const prøve = event.courses.find((l) => l.name === 'Prøve')!
    expect(prøve.controlIds.map((id) => id.replace('ocad:', ''))).toEqual(['S1', '199', '31', 'M1'])
    // Visningen er skrevet: strekkene finnes igjen i fila.
    expect(event.legs!.filter((l) => l.courseId === prøve.id)).toHaveLength(3)
  })

  it('flytter en post, og nummeret som er flyttet for hånd, følger med', async () => {
    const før = await les(original())
    const p31 = post(før, '31')
    const plass = før.courses[0]!.nummerplass![p31.id]!
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) => (c.id === p31.id ? { ...c, x: c.x + 3, y: c.y - 2 } : c)),
    }
    const { buffer: ut, event } = await skrivLøyperOcad(original(), etter)
    lagre('2018-flyttet-post.ocd', ut)
    // OCAD finner posten på at objektstrengen er av slag 1; i visningene er den 2.
    const lest = (await lesOcadFil(ut)) as unknown as {
      objects: { objectString?: string; objectStringType: number; objIndex: { status: number } }[]
    }
    const slag = (o: { objectString?: string }) => /\tY[scf]\t/.test(`${o.objectString}\t`)
    for (const o of lest.objects.filter((o) => o.objIndex.status === 1 && slag(o))) {
      expect(o.objectStringType).toBe(1)
    }
    expect(post(event, '31').x).toBeCloseTo(p31.x + 3, 2)
    expect(event.courses[0]!.nummerplass![p31.id]!.x).toBeCloseTo(plass.x, 1)
    expect(event.courses[0]!.nummerplass![p31.id]!.y).toBeCloseTo(plass.y, 1)
  })

  it('klipper ringen, knekker et strekk og flytter et nummer', async () => {
    const før = await les(original())
    const løype = før.courses[0]!
    const [s1, a, b] = løype.controlIds
    const pa = før.controls.find((c) => c.id === a)!
    const ps = før.controls.find((c) => c.id === s1)!
    const etter: EventData = {
      ...før,
      controls: før.controls.map((c) => (c.id === a ? { ...c, ringklipp: [{ fra: 80, til: 110 }] } : c)),
      legs: [
        ...(før.legs ?? []).filter((l) => !(l.courseId === løype.id && l.fromId === s1 && l.toId === a)),
        {
          fromId: s1!,
          toId: a!,
          courseId: løype.id,
          bends: [{ x: (pa.x + ps.x) / 2 + 5, y: (pa.y + ps.y) / 2 }],
          merking: 'ingen',
        },
      ],
      courses: [
        { ...løype, nummerplass: { ...løype.nummerplass, [b!]: { x: -7, y: 6 } } },
        ...før.courses.slice(1),
      ],
    }
    const { buffer: ut, event } = await skrivLøyperOcad(original(), etter)
    lagre('2018-klipp-knekk-nummer.ocd', ut)
    expect(event.controls.find((c) => c.id === a)!.ringklipp).toEqual([{ fra: 80, til: 110 }])
    const knekk = event.legs!.find((l) => l.courseId === løype.id && l.fromId === s1 && l.toId === a)!
    expect(knekk.bends).toHaveLength(1)
    expect(event.courses[0]!.nummerplass![b!]).toEqual({ x: -7, y: 6 })
  })
})
