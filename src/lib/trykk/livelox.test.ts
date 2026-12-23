import { describe, expect, it, vi } from 'vitest'
import { LIVELOX_DPI, liveloxFiler, liveloxKartside, liveloxSider } from './livelox'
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

  it('legger arket til «Alle poster» uten løyper rundt alle postene', () => {
    const side = liveloxKartside(løp(), PAATRYKK)!
    expect(side).toMatchObject({ løypeId: null, utenLøype: true })
    expect(side).not.toHaveProperty('utenKart')
    const u = side.utsnitt!
    expect(u.minX).toBeLessThanOrEqual(0)
    expect(u.maxX).toBeGreaterThanOrEqual(100)
  })

  it('følger arket til en løype eller en utgave, og faller tilbake til «Alle poster»', () => {
    const husket = {
      a: { løypeId: 'a', målestokk: 7500, papir: 'a4-stående' as const, lilla: 'under' as const },
      'a~u1abcdef': { løypeId: 'a', målestokk: 5000, papir: 'a3-liggende' as const, lilla: 'under' as const },
    }
    const side = liveloxKartside(løp(), PAATRYKK, { husket, ark: 'a' })!
    expect(side).toMatchObject({ løypeId: null, utenLøype: true, papir: { bredde: 210, høyde: 297 } })
    expect(side.paatrykk.utskriftsmålestokk).toBe(7500)
    expect(side).not.toHaveProperty('filter')
    expect(liveloxKartside(løp(), PAATRYKK, { husket, ark: 'borte' })!.utsnitt).toEqual(
      liveloxKartside(løp(), PAATRYKK)!.utsnitt,
    )
  })

  it('tegner et eget utsnitt uten layouten på arket, og uten nordlinjer', () => {
    const eget = { minX: 10, minY: 0, maxX: 90, maxY: 40 }
    const event = {
      ...løp(),
      objekter: [{ id: 'o', art: 'tekst' as const, tekst: 'Tittel', punkter: [{ x: 0, y: 0 }, { x: 10, y: 5 }] }],
    }
    const side = liveloxKartside(event, PAATRYKK, { eget, utenNordlinjer: true })!
    expect(side.utsnitt).toEqual(eget)
    expect(side.papir).toEqual({ bredde: 80, høyde: 40 })
    expect(side.event.objekter).toEqual([])
    expect(side.filter).toEqual({ skjul: ['nordlinjer'] })
    // Løypetrykket står på arket sitt; bare bildene med kart får utsnittet.
    expect(liveloxSider(event, PAATRYKK, { eget, utenNordlinjer: true })[0]!.side).not.toMatchObject({ utsnitt: eget })
    expect(liveloxSider(event, PAATRYKK, { eget, utenNordlinjer: true, medKart: true })[0]!.side).toMatchObject({
      utsnitt: eget,
      filter: { skjul: ['nordlinjer'] },
    })
  })

  it('tar med kartet som PNG med world-fil og .prj når motoren lager bilder', async () => {
    const lagPdf = vi.fn(async () => ({ pdf: new Uint8Array([1]), advarsler: [[]] }))
    const arkbilder = vi.fn(async () => ({
      bilder: [{ data: new Uint8Array([2]), bredde: 10, høyde: 10, dpi: 250, kart: { minX: 0, maxY: 100, skala: 10 } }],
      advarsler: [[]],
    }))
    const r = await liveloxFiler({ lagPdf, arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      projeksjon: { epsg: 25832, affin: [10, 0, 0, 10, 500000, 6600000] },
    })
    expect(arkbilder).toHaveBeenCalledWith([expect.objectContaining({ utenLøype: true })], 'png', LIVELOX_DPI)
    expect(r.filer.map((f) => f.navn)).toEqual([
      'A-lang.pdf',
      'Sommercup kart.png',
      'Sommercup kart.pgw',
      'Sommercup kart.prj',
      'Sommercup løyper.xml',
    ])
    expect(r.advarsler).toEqual(['Kartet: oppløsningen er satt ned til 250 dpi, for arket er stort.'])
  })

  it('legger høyderelieffet under kartet, eller sier fra når det ikke kom med', async () => {
    const lagPdf = vi.fn(async () => ({ pdf: new Uint8Array([1]), advarsler: [[]] }))
    const arkbilder = vi.fn(async () => ({
      bilder: [{ data: new Uint8Array([2]), bredde: 10, høyde: 10, dpi: 300, kart: { minX: 0, maxY: 100, skala: 10 } }],
      advarsler: [[]],
    }))
    const tiff = new Uint8Array([0x49, 0x49, 42, 0, 8, 0, 0, 0])
    const hent = vi.fn(async () => new Response(tiff)) as unknown as typeof fetch
    const projeksjon = { epsg: 25832, affin: [10, 0, 0, 10, 500000, 6600000] as const }
    const r = await liveloxFiler({ lagPdf, arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      projeksjon: { ...projeksjon, affin: [...projeksjon.affin] },
      relieff: { styrke: 0.5, hent },
    })
    expect(hent).toHaveBeenCalledWith(expect.stringContaining('nhm_dtm_topo_25832'), expect.anything())
    expect(arkbilder).toHaveBeenCalledWith(
      [expect.objectContaining({ relieff: expect.objectContaining({ tiff, styrke: 0.5 }) })],
      'png',
      LIVELOX_DPI,
    )
    expect(r.advarsler).toEqual([])

    const feil = vi.fn(async () => new Response('nei', { status: 503 })) as unknown as typeof fetch
    const r2 = await liveloxFiler({ lagPdf, arkbilder }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      projeksjon: { ...projeksjon, affin: [...projeksjon.affin] },
      relieff: { styrke: 0.5, hent: feil },
    })
    expect(r2.advarsler).toEqual(['Kartet er uten høyderelieff: Kartverket svarte 503.'])
    expect(arkbilder).toHaveBeenLastCalledWith([expect.not.objectContaining({ relieff: expect.anything() })], 'png', LIVELOX_DPI)
  })

  it('sier fra når ingen løype har noe å trykke', async () => {
    const tom = { ...løp(), courses: [] }
    await expect(
      liveloxFiler({ lagPdf: vi.fn() }, tom, PAATRYKK, { tittel: 'Sommercup' }),
    ).rejects.toThrow('ingen løyper')
  })
})
