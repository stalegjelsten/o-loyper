import { describe, expect, it, vi } from 'vitest'
import { ANDRE_GREINER_DEKNING, anbefaltDpi, LIVELOX_DPI, liveloxFiler, liveloxKartside, liveloxSider } from './livelox'
import { løypetegning, løyperPdf, løyperSvg, type Kartkilde } from './loypePdf'
import { FARGE_LILLA, FARGE_NUMMER, FARGE_NUMMEROMRISS } from './loypeTegner'
import { NUMMEROMRISS_MM, nummeromriss, forLøype, type Paatrykk } from '../kartnorm'
import type { Control, ControlKind, EventData, Kartobjekt } from '../types'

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

  it('står i målestokken til kartet, med symboler i målestokken løypa skrives ut i', () => {
    const [s] = liveloxSider(løp(), PAATRYKK, {
      husket: { a: { løypeId: 'a', målestokk: 7500, papir: 'a4-stående', lilla: 'under' } },
    })
    // Symbolene følger utskriften, men trykket står i målestokken til kartet.
    expect(s!.side.paatrykk.utskriftsmålestokk).toBe(7500)
    expect(s!.side).toMatchObject({ feltmålestokk: 10000, lilla: 'over', utsnitt: { minX: -15, minY: -5, maxX: 115, maxY: 65 } })
    expect(s!.side).not.toHaveProperty('papir')
    const husket = { '': { løypeId: null, målestokk: 7500, papir: 'a4-stående' as const, lilla: 'under' as const } }
    expect(liveloxKartside(løp(), PAATRYKK, { husket })!.paatrykk.utskriftsmålestokk).toBe(7500)
    expect(liveloxSider(løp(), PAATRYKK, { husket })[0]!.side.feltmålestokk).toBe(7500)
  })

  it('gir et trykk så stort som målestokken sier', async () => {
    const kilde = { t: 'raster', bilde: new ArrayBuffer(0), plassering: {} } as unknown as Kartkilde
    const [s] = liveloxSider(løp(), PAATRYKK)
    const t = await løypetegning(kilde, { ...s!.side, feltmålestokk: 5000 })
    // Utsnittet er 130 × 70 mm i 1:10 000.
    expect([t.side.bredde, t.side.høyde, t.side.forstørrelse]).toEqual([260, 140, 2])
  })

  describe('gjennomsiktig løypetrykk', () => {
    const kilde = { t: 'raster', bilde: new ArrayBuffer(0), plassering: {} } as unknown as Kartkilde
    const side = (valg: Parameters<typeof liveloxSider>[2]) => liveloxSider(løp(), PAATRYKK, valg)[0]!.side

    it('blander strekene med kartet uten valg, med heldekkende numre med hvit kant over', async () => {
      const t = await løypetegning(kilde, side({}))
      const farge = (n: number) => t.farger.find((f) => f.nummer === n)!
      expect(farge(FARGE_LILLA)).toMatchObject({ blandes: true })
      expect(farge(FARGE_NUMMER).blandes).toBeUndefined()
      expect(farge(FARGE_NUMMER).dekning).toBeUndefined()
      expect(farge(FARGE_NUMMER).cmyk).toEqual(farge(FARGE_LILLA).cmyk)
      expect(farge(FARGE_NUMMER).orden).toBeLessThan(farge(FARGE_LILLA).orden)
      expect(t.liste.lag.get(FARGE_NUMMER)!.map((p) => p.t)).toEqual(['tekst', 'tekst'])
      expect(t.liste.lag.get(FARGE_NUMMEROMRISS)!.map((p) => p.t)).toEqual(['tekst', 'tekst'])
      const uten = await løypetegning(kilde, side({ nummerkant: false }))
      expect(uten.liste.lag.has(FARGE_NUMMEROMRISS)).toBe(false)
    })

    it('har hver sin dekning på strekene og numrene, og kanten bare utenfor sifrene', async () => {
      const t = await løypetegning(kilde, side({ dekning: { strek: 0.55, numre: 0.85 }, nummerkant: true }))
      const farge = (n: number) => t.farger.find((f) => f.nummer === n)!
      expect(farge(FARGE_LILLA).dekning).toBe(0.55)
      expect(farge(FARGE_NUMMER).dekning).toBe(0.85)
      expect(farge(FARGE_NUMMEROMRISS).dekning).toBeUndefined()
      // Kanten ligger mellom strekene og numrene.
      expect(farge(FARGE_NUMMEROMRISS).orden).toBeLessThan(farge(FARGE_LILLA).orden)
      expect(farge(FARGE_NUMMEROMRISS).orden).toBeGreaterThan(farge(FARGE_NUMMER).orden)
      const tall = t.liste.lag.get(FARGE_NUMMER)!
      const kanter = t.liste.lag.get(FARGE_NUMMEROMRISS)!
      expect(tall.map((p) => p.t)).toEqual(['fyll', 'fyll'])
      expect(kanter.map((p) => p.t)).toEqual(['klipp', 'klipp'])
      // Hullet i kanten er nøyaktig tallet.
      const [n, k] = [tall[0]!, kanter[0]!]
      if (n.t !== 'fyll' || k.t !== 'klipp') throw new Error('Uventet form')
      expect(k.klipp.slice(-n.bane.length)).toEqual(n.bane)
    })

    it('skriver dekningen i SVG-en og PDF-en', async () => {
      const s = side({ dekning: { strek: 0.55, numre: 0.85 }, nummerkant: true })
      const { svg } = await løyperSvg(kilde, [s])
      const lag = [...new DOMParser().parseFromString(svg[0]!, 'image/svg+xml').querySelectorAll('svg > g')]
      expect(lag.map((g) => g.getAttribute('opacity'))).toEqual(['0.55', null, '0.85'])
      expect(lag[1]!.querySelectorAll('g[clip-path] path[stroke="#ffffff"]').length).toBeGreaterThan(0)
      const pdf = new TextDecoder('latin1').decode((await løyperPdf(kilde, [s], 'Løp')).pdf)
      expect(pdf).toContain('/ca 0.55 /CA 0.55')
      expect(pdf).toContain('/ca 0.85 /CA 0.85')
    })

    it('kan blandes med kartet (multiply), strekene og numrene hver for seg', async () => {
      const s = side({ dekning: { strek: 'blandet', numre: 'blandet' }, nummerkant: true })
      const t = await løypetegning(kilde, s)
      const blandes = (n: number) => Boolean(t.farger.find((f) => f.nummer === n)!.blandes)
      expect([FARGE_LILLA, FARGE_NUMMEROMRISS, FARGE_NUMMER].map(blandes)).toEqual([true, false, true])
      // Kanten står utenfor sifrene her også, så tallet blandes med kartet og ikke med hvitt.
      expect(t.liste.lag.get(FARGE_NUMMEROMRISS)!.every((p) => p.t === 'klipp')).toBe(true)
      const { svg } = await løyperSvg(kilde, [s])
      const lag = [...new DOMParser().parseFromString(svg[0]!, 'image/svg+xml').querySelectorAll('svg > g')]
      const multiply = 'mix-blend-mode:multiply'
      expect(lag.map((g) => g.getAttribute('style'))).toEqual([multiply, null, multiply])
      // Sida har ingen egen gruppe, så den blandes med kartet den legges oppå, også i Quartz.
      const pdf = new TextDecoder('latin1').decode((await løyperPdf(kilde, [s], 'Løp')).pdf)
      const sida = pdf.match(/\/Type \/Page [\s\S]*?endobj/)![0]
      expect(sida).toContain('/BM /Multiply')
      expect(sida).not.toContain('/Group')
      const bare = await løypetegning(kilde, side({ dekning: { strek: 'blandet', numre: 1 } }))
      expect(bare.farger.find((f) => f.nummer === FARGE_NUMMER)!.blandes).toBeUndefined()
    })

    it('tar bredden på kanten fra Kartpåtrykk, og kan slå den av og på', () => {
      const bredde = (p: Paatrykk, nummerkant?: boolean) =>
        nummeromriss(forLøype(liveloxSider(løp(), p, nummerkant === undefined ? {} : { nummerkant })[0]!.side.paatrykk, 'a'))
      expect(bredde(PAATRYKK)).toBe(NUMMEROMRISS_MM)
      expect(bredde({ ...PAATRYKK, nummeromriss: 0.4 })).toBe(0.4)
      expect(bredde({ ...PAATRYKK, nummeromriss: 0.4 }, false)).toBe(0)
    })
  })

  it('har verken postbeskrivelse, ramme eller tekst i løypetrykket', () => {
    const objekter: Kartobjekt[] = [
      { id: 'b', art: 'beskrivelse', punkter: [{ x: 5, y: 5 }, { x: 20, y: 20 }] },
      { id: 't', art: 'tekst', tekst: 'Tittel', punkter: [{ x: 0, y: 0 }, { x: 10, y: 5 }] },
      { id: 'h', art: 'whiteout', løyper: ['a'], punkter: [{ x: 60, y: 30 }, { x: 70, y: 30 }, { x: 70, y: 40 }, { x: 60, y: 40 }] },
    ]
    const [s] = liveloxSider({ ...løp(), objekter }, PAATRYKK)
    // Det hvite feltet dekker noe i terrenget, og hører til løypa.
    expect(s!.side.event.objekter!.map((o) => o.id)).toEqual(['h'])
  })

  it('tar postbeskrivelsen og feltet bak den bort fra kartet, og ramma når den ikke skal være med', () => {
    const objekter: Kartobjekt[] = [
      { id: 'felt', art: 'whiteout', punkter: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 30 }, { x: 0, y: 30 }] },
      { id: 'b', art: 'beskrivelse', punkter: [{ x: 5, y: 5 }, { x: 20, y: 20 }] },
      { id: 't', art: 'tekst', tekst: 'Tittel', punkter: [{ x: 50, y: 50 }, { x: 60, y: 55 }] },
    ]
    const event = { ...løp(), objekter }
    expect(liveloxKartside(event, PAATRYKK)!.event.objekter!.map((o) => o.id)).toEqual(['t'])
    expect(liveloxKartside(event, PAATRYKK, { utenLayout: true })!.event.objekter).toEqual([])
    const bilde = (utenBeskrivelse: boolean) =>
      liveloxSider(event, PAATRYKK, { medKart: true, utenBeskrivelse })[0]!.side.event.objekter!.map((o) => o.id)
    expect(bilde(true)).toEqual(['t'])
    expect(bilde(false)).toEqual(['felt', 'b', 't'])
  })

  it('regner oppløsningen Livelox anbefaler av terrenget', () => {
    expect(anbefaltDpi({ ...PAATRYKK, kartmålestokk: 15000, utskriftsmålestokk: 15000 })).toBe(286)
    expect(anbefaltDpi({ ...PAATRYKK, norm: 'issprom', kartmålestokk: 4000, utskriftsmålestokk: 4000 })).toBe(254)
  })

  it('gir en SVG per løype med løypenavnet, PDF eller ingen', async () => {
    const lagPdf = vi.fn()
    const lagSvg = vi.fn(async () => ({ svg: ['<svg/>'], advarsler: [[]] }))
    const filer = async (løypetrykk?: 'svg' | 'uten') =>
      (await liveloxFiler({ lagPdf, lagSvg }, løp(), PAATRYKK, { tittel: 'Sommercup', ...(løypetrykk ? { løypetrykk } : {}) })).filer
    expect((await filer()).map((f) => f.navn)).toEqual(['Løyper/A-lang.svg', 'Løyper/Sommercup løyper.xml'])
    expect((await filer('uten')).map((f) => f.navn)).toEqual(['Løyper/Sommercup løyper.xml'])
    expect(lagSvg).toHaveBeenCalledTimes(1)
    expect(lagPdf).not.toHaveBeenCalled()
  })

  it('gir postene som Purple Pen-fil, eller uten poster', async () => {
    const motor = { lagPdf: vi.fn(), lagSvg: vi.fn(async () => ({ svg: ['<svg/>'], advarsler: [[]] })) }
    const ppen = new Uint8Array([7])
    const r = await liveloxFiler(motor, løp(), PAATRYKK, { tittel: 'Sommercup', løypefil: 'ppen', ppen })
    expect(r.filer.at(-1)).toMatchObject({ navn: 'Løyper/Sommercup løyper.ppen', data: ppen })
    await expect(liveloxFiler(motor, løp(), PAATRYKK, { tittel: 'S', løypefil: 'ppen' })).rejects.toThrow(/løypefila/)
    const uten = await liveloxFiler(motor, løp(), PAATRYKK, { tittel: 'Sommercup', løypefil: 'uten' })
    expect(uten.filer.map((f) => f.navn)).toEqual(['Løyper/A-lang.svg'])
  })

  it('gir en PDF per løype med løypenavnet og IOF XML med GPS-posisjon', async () => {
    const lagPdf = vi.fn(async () => ({ pdf: new Uint8Array([1]), advarsler: [['Skrift mangler']] }))
    const r = await liveloxFiler({ lagPdf }, løp(), PAATRYKK, {
      tittel: 'Sommercup',
      løypetrykk: 'pdf',
      dato: '2026-07-29',
      tilWgs84: (x, y) => ({ lat: 60 + y / 1e6, lon: 10 + x / 1e6 }),
    })
    expect(lagPdf).toHaveBeenCalledTimes(1)
    expect(r.filer.map((f) => f.navn)).toEqual(['Løyper/A-lang.pdf', 'Løyper/Sommercup løyper.xml'])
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
      løypetrykk: 'pdf',
      projeksjon: { epsg: 25832, affin: [10, 0, 0, 10, 500000, 6600000] },
    })
    expect(arkbilder).toHaveBeenCalledWith([expect.objectContaining({ utenLøype: true })], 'png', LIVELOX_DPI)
    expect(r.filer.map((f) => f.navn)).toEqual([
      'Kart/Sommercup kart.png',
      'Kart/Sommercup kart.pgw',
      'Kart/Sommercup kart.prj',
      'Løyper/A-lang.pdf',
      'Løyper/Sommercup løyper.xml',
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
      løypetrykk: 'pdf',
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
      løypetrykk: 'pdf',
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

describe('sidene av en gaflet løype', () => {
  const gaflet = (): EventData => {
    const gafling = { type: 'gafling' as const, sluttLedd: 'l5', greiner: ['l2', 'l2b'] }
    return {
      ...løp(),
      controls: [
        post('s', 0, 0, 'start'), post('a', 30, 0), post('b', 60, -20), post('c', 60, 20), post('d', 90, 0), post('m', 120, 0, 'finish'),
      ],
      courses: [{
        id: 'g', name: 'Stafett', controlIds: ['s', 'a', 'b', 'd', 'm'], lengthM: 1800, førsteLedd: 'l1',
        ledd: [
          { id: 'l1', postId: 's', neste: 'l2' },
          { id: 'l2', postId: 'a', neste: 'l3', gafling },
          { id: 'l2b', postId: 'a', neste: 'l4', gafling },
          { id: 'l3', postId: 'b', neste: 'l5' },
          { id: 'l4', postId: 'c', neste: 'l5' },
          { id: 'l5', postId: 'd', neste: 'l6' },
          { id: 'l6', postId: 'm' },
        ],
      }],
    }
  }
  const navn = (gafling?: Parameters<typeof liveloxSider>[2]) => liveloxSider(gaflet(), PAATRYKK, gafling).map((s) => s.navn)

  it('gir Livelox hver variant, med navnet fra XML-fila', () => {
    expect(navn()).toEqual(['Stafett A', 'Stafett B'])
  })

  it('toner ned postene i de andre greinene når det er valgt', () => {
    const sider = liveloxSider(gaflet(), PAATRYKK, { medKart: true, gafling: { slag: 'tonet', medSamlet: true } })
    expect(sider.map((s) => [s.navn, s.side.variant, s.side.andreGreiner])).toEqual([
      ['Stafett A', 'A', ANDRE_GREINER_DEKNING],
      ['Stafett B', 'B', ANDRE_GREINER_DEKNING],
      ['Stafett alle gaflinger', undefined, undefined],
    ])
    expect(liveloxSider(gaflet(), PAATRYKK, { medKart: true, gafling: { slag: 'hver' } })[0]!.side).not.toHaveProperty('andreGreiner')
  })

  it('gir alle bildene av løypa det samme arket, rundt alle greinene', () => {
    const med = (husket?: Parameters<typeof liveloxSider>[2]) =>
      liveloxSider(gaflet(), PAATRYKK, { medKart: true, gafling: { slag: 'tonet', medSamlet: true }, ...husket })
    expect(new Set(med().map((s) => JSON.stringify([s.side.utsnitt, s.side.papir]))).size).toBe(1)
    // Arket en variant har fått i Utskrift, gjelder når løypa ikke har noe eget.
    const valgt = { løypeId: 'g', variant: 'B', målestokk: 5000, papir: 'a3-liggende' as const, lilla: 'under' as const }
    for (const s of med({ husket: { 'g@B': valgt } })) {
      expect(s.side.papir).toEqual({ bredde: 420, høyde: 297 })
      expect(s.side.paatrykk.utskriftsmålestokk).toBe(5000)
    }
  })

  it('tar bare variantene som er valgt, og alle når ingen av dem finnes lenger', () => {
    expect(navn({ gafling: { slag: 'hver', varianter: { g: ['B'] } } })).toEqual(['Stafett B'])
    expect(navn({ gafling: { slag: 'hver', varianter: { g: ['X'] } } })).toEqual(['Stafett A', 'Stafett B'])
    expect(navn({ gafling: { slag: 'samlet' } })).toEqual(['Stafett alle gaflinger'])
  })
})
