import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseOcadCourses, type OcadFileLike } from './ocadCourse'
import { lesOcadFil, lesParameterstrenger } from './ocadLes'
import { lagOcadLøypefil } from './ocadNyLoypefil'
import { parsePpen } from './ppen'
import type { EventData } from './types'

const UT = process.env.OCAD_UT

function buf(sti: string): ArrayBuffer {
  const b = readFileSync(sti)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
const mal = () => buf('src/assets/ocad2018-loypemal.ocd')
const les = async (b: ArrayBuffer) => parseOcadCourses((await lesOcadFil(b)) as unknown as OcadFileLike)

const appløp: EventData = {
  title: 'Prøve',
  mapFile: 'kart.ocd',
  mapScale: 7500,
  controls: [
    { id: 'a', kind: 'start', x: 10, y: 10, descriptions: [] },
    { id: 'b', kind: 'normal', code: '45', x: 40, y: 30, descriptions: [{ box: 'D', ref: '1.10' }], ringklipp: [{ fra: 80, til: 110 }] },
    { id: 'c', kind: 'normal', code: '46', x: 70, y: 15, descriptions: [] },
    { id: 'd', kind: 'finish', x: 90, y: 40, descriptions: [] },
    { id: 'k', kind: 'map-exchange', x: 60, y: 60, descriptions: [] },
  ],
  courses: [
    { id: 'l1', name: 'Lang blå', controlIds: ['a', 'b', 'c', 'd'], lengthM: 0, klasser: ['H21'], nummerplass: { c: { x: -6, y: 5 } } },
    { id: 'l2', name: 'Kort', controlIds: ['a', 'c', 'k', 'd'], lengthM: 0 },
  ],
  legs: [{ fromId: 'b', toId: 'c', courseId: 'l1', bends: [{ x: 55, y: 35 }], merking: 'ingen' }],
}

describe('lagOcadLøypefil', () => {
  it('malen er tom: ingen poster, løyper eller bakgrunnskart', async () => {
    const e = await les(mal())
    expect(e.controls).toEqual([])
    expect(e.courses).toEqual([])
    expect((lesParameterstrenger(mal()) ?? []).filter((s) => [1, 2, 3, 8, 24].includes(s.type))).toEqual([])
  })

  it('lager en OCAD 2018-løypefil av et løp lagt i appen', async () => {
    const { buffer, merknader } = await lagOcadLøypefil(mal(), appløp, 'Prøve bakgrunnskart v01.ocd')
    if (UT) {
      mkdirSync(UT, { recursive: true })
      writeFileSync(`${UT}/ny-fra-appen.ocd`, new Uint8Array(buffer))
    }
    expect(new DataView(buffer).getUint16(4, true)).toBe(2018)
    const e = await les(buffer)
    expect(e.controls.map((c) => c.code ?? c.id).sort()).toEqual(['45', '46', 'ocad:F1', 'ocad:S1'])
    const løype = (n: string) => e.courses.find((l) => l.name === n)!
    const kode = (id: string) => id.replace('ocad:', '')
    expect(løype('Lang blå').controlIds.map(kode)).toEqual(['S1', '45', '46', 'F1'])
    expect(løype('Kort').controlIds.map(kode)).toEqual(['S1', '46', 'F1'])
    expect(e.controls.find((c) => c.code === '45')!.ringklipp).toEqual([{ fra: 80, til: 110 }])
    expect(e.controls.find((c) => c.code === '45')!.descriptions).toEqual([{ box: 'D', ref: '1.10' }])
    expect(e.legs!.find((l) => l.fromId === 'ocad:45' && l.toId === 'ocad:46')!.bends).toHaveLength(1)
    expect(løype('Lang blå').nummerplass!['ocad:46']).toEqual({ x: -6, y: 5 })
    expect(merknader.join(' ')).toMatch(/map-exchange/)
    expect(merknader.join(' ')).toMatch(/Klassene/)
    const strenger = lesParameterstrenger(buffer)!
    expect(strenger.filter((s) => s.type === 8).map((s) => s.tekst)).toEqual(['Prøve bakgrunnskart v01.ocd\ts1\tr1'])
    expect(strenger.find((s) => s.type === 1039)!.tekst).toContain('\tm7500')
  })

  const PPEN = `${process.env.OCAD_PROVEFILER ?? '.'}/12.03.2026.ppen`
  it.skipIf(!existsSync(PPEN))('lager en OCAD-løypefil av en fil fra Purple Pen', async () => {
    const fra = parsePpen(readFileSync(PPEN, 'utf8'))
    const { buffer } = await lagOcadLøypefil(mal(), fra)
    if (UT) writeFileSync(`${UT}/ny-fra-purplepen.ocd`, new Uint8Array(buffer))
    const e = await les(buffer)
    expect(e.courses.length).toBe(fra.courses.length)
  })
  /** Et georeferert OCAD-kart, satt med OCAD_KARTFIL=fil. */
  const KART = process.env.OCAD_KARTFIL ?? ''
  it.skipIf(!existsSync(KART))('tar georefereringen fra kartfila', async () => {
    const kart = buf(KART)
    const { buffer } = await lagOcadLøypefil(mal(), appløp, 'kart.ocd', kart)
    const fra = lesParameterstrenger(kart)!.find((s) => s.type === 1039)!.tekst
    expect(lesParameterstrenger(buffer)!.find((s) => s.type === 1039)!.tekst).toBe(fra)
  })

  it('lager en OCAD 9-løypefil med OCAD 9-malen', async () => {
    const { buffer } = await lagOcadLøypefil(buf('src/assets/ocad9-loypemal.ocd'), appløp, 'kart.ocd')
    expect(new DataView(buffer).getUint16(4, true)).toBe(9)
    const e = await les(buffer)
    expect(e.courses.map((c) => c.name)).toEqual(appløp.courses.map((c) => c.name).sort())
  })
})
