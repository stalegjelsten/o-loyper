import { describe, expect, it, vi } from 'vitest'
import { liveloxFiler, liveloxSider } from './livelox'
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
    { id: 'b', name: 'Tom', controlIds: [], lengthM: 0 },
  ],
})

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }

describe('Livelox', () => {
  it('tegner hver løype med poster uten kart under, uten dreining og maskering', () => {
    const sider = liveloxSider(løp(), PAATRYKK)
    expect(sider.map((s) => s.navn)).toEqual(['A/lang'])
    const side = sider[0]!.side
    expect(side).toMatchObject({ løypeId: 'a', utenKart: true })
    expect(side).not.toHaveProperty('rotasjon')
    expect(side).not.toHaveProperty('maske')
    expect(side).not.toHaveProperty('sirkel')
  })

  it('bruker målestokken som er husket for løypa i utskriften', () => {
    const [s] = liveloxSider(løp(), PAATRYKK, {
      husket: { a: { løypeId: 'a', målestokk: 7500, papir: 'a4-stående', lilla: 'under' } },
    })
    expect(s!.side.paatrykk.utskriftsmålestokk).toBe(7500)
    expect(s!.side.papir).toEqual({ bredde: 210, høyde: 297 })
  })

  it('gir en PDF per løype med løypenavnet og IOF XML med GPS-posisjon', async () => {
    const lagPdf = vi.fn(async () => ({ pdf: new Uint8Array([1]), advarsler: [['Skrift mangler']] }))
    const r = await liveloxFiler({ lagPdf }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      dato: '2026-07-29',
      tilWgs84: (x, y) => ({ lat: 60 + y / 1e6, lon: 10 + x / 1e6 }),
    })
    expect(lagPdf).toHaveBeenCalledTimes(1)
    expect(r.filer.map((f) => f.navn)).toEqual(['A-lang.pdf', 'Sommercup løyper.xml'])
    expect(r.løyper).toBe(1)
    expect(r.advarsler).toEqual(['A/lang: Skrift mangler'])
    const xml = new TextDecoder().decode(r.filer[1]!.data)
    expect(xml).toMatch(/<Position lng="[\d.]+" lat="[\d.]+"\/>/)
  })

  it('sier fra når ingen løype har noe å trykke', async () => {
    const tom = { ...løp(), courses: [] }
    await expect(
      liveloxFiler({ lagPdf: vi.fn() }, tom, PAATRYKK, { tittel: 'Sommercup' }),
    ).rejects.toThrow('ingen løyper')
  })
})
