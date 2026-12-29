import { afterEach, describe, expect, it, vi } from 'vitest'
import { løypePdf } from './loypePdf'
import { bildematrise, jpegMål, pikselutsnitt, tegnRaster } from './rasterTegner'
import type { EventData, Rasterplassering } from '../types'

/** Et bilde på 1000 × 800 piksler, ti piksler per millimeter, rett i ramma. */
const RETT: Rasterplassering = {
  bredde: 1000,
  høyde: 800,
  ramme: { easting: 441000, northing: 6447000, scale: 10000, code: 25832, name: '', grivation: 0 },
  hjørner: [
    { x: 0, y: 80 },
    { x: 100, y: 80 },
    { x: 100, y: 0 },
    { x: 0, y: 0 },
  ],
  punkter: [],
  avvikM: 0,
}

/** Samme bilde dreid en kvart omdreining mot klokka om origo. */
const DREID: Rasterplassering = {
  ...RETT,
  hjørner: [
    { x: -80, y: 0 },
    { x: -80, y: 100 },
    { x: 0, y: 100 },
    { x: 0, y: 0 },
  ],
}

/** Så mye av en JPEG som trengs for å lese målene: start, rammehode, slutt. */
function jpeg(bredde: number, høyde: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x11, 0x08,
    høyde >> 8, høyde & 0xff, bredde >> 8, bredde & 0xff,
    0x03, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
    0xff, 0xd9,
  ])
}

describe('jpegMål', () => {
  it('leser bredde, høyde og fargekanaler fra rammehodet', () => {
    expect(jpegMål(jpeg(1000, 800))).toEqual({ bredde: 1000, høyde: 800, kanaler: 3 })
  })

  it('gir null for noe som ikke er JPEG', () => {
    expect(jpegMål(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
  })
})

describe('pikselutsnitt', () => {
  it('finner pikslene utsnittet dekker, med y regnet ovenfra', () => {
    // 20–50 mm fra venstre, 10–30 mm fra bunnen.
    const r = pikselutsnitt(RETT, { minX: 20, minY: 10, maxX: 50, maxY: 30 })!

    expect(r.x).toBe(196)
    expect(r.b).toBe(308)
    expect(r.y).toBe(800 - 300 - 4)
    expect(r.h).toBe(208)
  })

  it('holder seg innenfor bildet', () => {
    expect(pikselutsnitt(RETT, { minX: -50, minY: -50, maxX: 500, maxY: 500 })).toEqual({
      x: 0,
      y: 0,
      b: 1000,
      h: 800,
    })
  })

  it('gir null når utsnittet ligger utenfor bildet', () => {
    expect(pikselutsnitt(RETT, { minX: 200, minY: 0, maxX: 300, maxY: 50 })).toBeNull()
  })
})

describe('bildematrise', () => {
  it('legger et rett bilde som et rektangel med nedre venstre hjørne på plass', () => {
    const m = bildematrise(RETT, { x: 200, y: 300, b: 300, h: 200 })

    expect(m.map((v) => Math.round(v * 1000) / 1000)).toEqual([30, 0, 0, 20, 20, 30])
  })

  it('tar med dreiningen når bildet står på skrå i ramma', () => {
    const m = bildematrise(DREID, { x: 0, y: 0, b: 1000, h: 800 })

    // Bildets bredde peker oppover i ramma, høyden mot venstre.
    expect(m.map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 100, -80, 0, 0, 0])
  })
})

describe('tegnRaster', () => {
  it('legger kartbildet nederst i fargerekkefølgen', async () => {
    const tegning = await tegnRaster(jpeg(1000, 800).buffer as ArrayBuffer, RETT, {
      minX: 0,
      minY: 0,
      maxX: 100,
      maxY: 80,
    })

    expect(tegning.farger).toHaveLength(1)
    const lag = tegning.liste.lag.get(tegning.farger[0].nummer)!
    expect(lag).toHaveLength(1)
    expect(lag[0].t).toBe('bilde')
    expect(tegning.advarsler).toEqual([])
  })

  it('sier fra når utsnittet ikke treffer bildet', async () => {
    const tegning = await tegnRaster(jpeg(1000, 800).buffer as ArrayBuffer, RETT, {
      minX: 500,
      minY: 500,
      maxX: 600,
      maxY: 600,
    })

    expect(tegning.liste.antall).toBe(0)
    expect(tegning.advarsler.join()).toMatch(/utenfor kartbildet/)
  })
})

describe('tegnRaster i gråtoner', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('legger en grå flate over bildet med blandingen som bare tar lysheten fra det', async () => {
    const grep: string[] = []
    const ctx = {
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      fillRect() {
        grep.push(`fyll ${this.fillStyle} ${this.globalCompositeOperation}`)
      },
      drawImage() {
        grep.push('bilde')
      },
    }
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return ctx
        }
        async convertToBlob() {
          return new Blob([jpeg(1000, 800)])
        }
      },
    )
    vi.stubGlobal('createImageBitmap', async () => ({ close() {} }))
    const utsnitt = { minX: 0, minY: 0, maxX: 100, maxY: 80 }

    await tegnRaster(jpeg(1000, 800).buffer as ArrayBuffer, RETT, utsnitt, undefined, true)
    expect(grep).toEqual(['fyll #ffffff source-over', 'bilde', 'fyll #808080 color'])
    expect(ctx.globalCompositeOperation).toBe('source-over')

    grep.length = 0
    await tegnRaster(jpeg(1000, 800).buffer as ArrayBuffer, RETT, utsnitt)
    expect(grep).toEqual(['fyll #ffffff source-over', 'bilde'])
  })

  it('sier fra når det ikke finnes et lerret å gjøre det på', async () => {
    const tegning = await tegnRaster(
      jpeg(1000, 800).buffer as ArrayBuffer,
      RETT,
      { minX: 0, minY: 0, maxX: 100, maxY: 80 },
      undefined,
      true,
    )
    expect(tegning.advarsler.join()).toMatch(/gråtoner/)
  })
})

describe('løypePdf med bildekart', () => {
  const event: EventData = {
    title: 'Bildekart',
    mapFile: 'kart.jpg',
    mapScale: 10000,
    controls: [
      { id: '1', code: '31', kind: 'control', x: 30, y: 30, symbols: {}, courseNames: [] },
      { id: '2', code: '32', kind: 'control', x: 60, y: 50, symbols: {}, courseNames: [] },
    ],
    courses: [],
  } as unknown as EventData

  const paatrykk = {
    kartmålestokk: 10000,
    utskriftsmålestokk: 10000,
  } as never

  it('lager en PDF med kartbildet og løypa oppå', async () => {
    const { pdf, advarsler } = await løypePdf({
      kart: jpeg(1000, 800).buffer as ArrayBuffer,
      raster: RETT,
      event,
      løypeId: null,
      paatrykk,
    })
    const tekst = new TextDecoder('latin1').decode(pdf)

    expect(tekst.startsWith('%PDF-')).toBe(true)
    expect(tekst).toMatch(/\/Subtype \/Image \/Width 1000 \/Height 800/)
    expect(tekst).toContain('/DCTDecode')
    expect(advarsler).toEqual([])
  })

  it('nekter et bildekart uten georeferering', async () => {
    await expect(
      løypePdf({
        kart: jpeg(1000, 800).buffer as ArrayBuffer,
        event,
        løypeId: null,
        paatrykk,
      }),
    ).rejects.toThrow(/georeferering/)
  })
})
