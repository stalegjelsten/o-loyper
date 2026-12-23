import { describe, expect, it, vi } from 'vitest'
import { løypebildeFiler, rundtAlle } from './loypebildeEksport'
import type { Paatrykk } from '../kartnorm'
import type { Control, ControlKind, EventData } from '../types'

const post = (id: string, x: number, y: number, kind: ControlKind = 'normal'): Control => ({
  id,
  kind,
  code: kind === 'normal' ? id : undefined,
  x,
  y,
  descriptions: [],
})

const løp = (): EventData => ({
  title: 'Sommercup',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 0, 50, 'start'), post('31', 30, 50), post('32', 30, 10), post('m', 100, 10, 'finish')],
  courses: [
    { id: 'a', name: 'A/lang', controlIds: ['s', '31', '32', 'm'], lengthM: 1400 },
    { id: 'b', name: 'B', controlIds: ['s', '32', 'm'], lengthM: 900 },
    { id: 't', name: 'Tom', controlIds: [], lengthM: 0 },
  ],
})

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }
const PROJ = { epsg: 25832, affin: [10, 0, 0, 10, 500000, 6600000] as [number, number, number, number, number, number] }

const motor = () =>
  vi.fn(async (_sider: unknown[], _format: string, dpi: number) => ({
    bilder: [{ data: new Uint8Array([2]), bredde: 10, høyde: 10, dpi, kart: { minX: 0, maxY: 100, skala: 10 } }],
    advarsler: [[]],
  }))

describe('løypene som bilder', () => {
  it('tegner hver løype med kartet under, med world-fil og .prj', async () => {
    const arkbilder = motor()
    const r = await løypebildeFiler({ arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      format: 'jpeg',
      dpi: 300,
      projeksjon: PROJ,
    })
    expect(r.løyper).toBe(2)
    expect(arkbilder).toHaveBeenCalledTimes(2)
    const side = arkbilder.mock.calls[0]![0][0] as Record<string, unknown>
    expect(side).not.toHaveProperty('utenKart')
    expect(side).not.toHaveProperty('relieff')
    expect(r.filer.map((f) => f.navn)).toEqual([
      'Sommercup A-lang.jpg',
      'Sommercup A-lang.jgw',
      'Sommercup A-lang.prj',
      'Sommercup B.jpg',
      'Sommercup B.jgw',
      'Sommercup B.prj',
    ])
    expect(r.advarsler).toEqual([])
  })

  it('henter terrengmodellen én gang og legger den under hver løype', async () => {
    const tiff = new Uint8Array([0x49, 0x49, 42, 0, 8, 0, 0, 0])
    const hent = vi.fn(async () => new Response(tiff)) as unknown as typeof fetch
    const arkbilder = motor()
    await løypebildeFiler({ arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      format: 'png',
      dpi: 150,
      projeksjon: PROJ,
      relieff: { styrke: 0.5, hent },
    })
    expect(hent).toHaveBeenCalledTimes(1)
    for (const kall of arkbilder.mock.calls) {
      expect(kall[0][0]).toMatchObject({ relieff: { styrke: 0.5 } })
    }
  })

  it('lager bildene uten relieff, og sier fra, når terrenget ikke kan hentes', async () => {
    const hent = vi.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch
    const arkbilder = motor()
    const r = await løypebildeFiler({ arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      format: 'png',
      dpi: 150,
      projeksjon: PROJ,
      relieff: { styrke: 0.5, hent },
    })
    expect(r.advarsler).toEqual(['Bildene er uten høyderelieff: Kartverket svarte 503.'])
    expect(r.filer.filter((f) => f.navn.endsWith('.png'))).toHaveLength(2)
  })

  it('gir bildene uten world-fil når kartet ikke er georeferert', async () => {
    const r = await løypebildeFiler({ arkbilder: motor() }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      format: 'png',
      dpi: 150,
      projeksjon: null,
    })
    expect(r.filer.map((f) => f.navn)).toEqual(['Sommercup A-lang.png', 'Sommercup B.png'])
    expect(r.advarsler).toContain('Kartet er ikke georeferert i UTM, så bildene har ingen world-fil.')
  })

  it('finner rektangelet rundt alle utsnittene', () => {
    expect(
      rundtAlle([
        { minX: 0, minY: 5, maxX: 10, maxY: 20 },
        { minX: -3, minY: 8, maxX: 4, maxY: 30 },
      ]),
    ).toEqual({ minX: -3, minY: 5, maxX: 10, maxY: 30 })
    expect(rundtAlle([])).toBeNull()
  })
})
