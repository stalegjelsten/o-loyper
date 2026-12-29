import { describe, expect, it } from 'vitest'
import {
  alpenglow,
  dtmAdresse,
  hentRelieff,
  iKartet,
  lesDtm,
  relieffEpsg,
  rutestørrelse,
  utmRundt,
} from './relieff'
import type { Affin } from '../worldfil'

/** En ukomprimert float32-TIFF, i striper eller fliser, som WCS-en gir. */
function tiff(bredde: number, høyde: number, z: (x: number, y: number) => number, flis?: number): Uint8Array<ArrayBuffer> {
  const data: number[] = []
  const blokker: number[][] = []
  if (flis) {
    for (let ty = 0; ty < Math.ceil(høyde / flis); ty++) {
      for (let tx = 0; tx < Math.ceil(bredde / flis); tx++) {
        const b: number[] = []
        for (let y = 0; y < flis; y++) for (let x = 0; x < flis; x++) b.push(z(tx * flis + x, ty * flis + y))
        blokker.push(b)
      }
    }
  } else {
    const b: number[] = []
    for (let y = 0; y < høyde; y++) for (let x = 0; x < bredde; x++) b.push(z(x, y))
    blokker.push(b)
  }
  for (const b of blokker) data.push(...b)
  const felt: [number, number, number[]][] = [
    [256, 4, [bredde]],
    [257, 4, [høyde]],
    [258, 3, [32]],
    [259, 3, [1]],
    [339, 3, [3]],
  ]
  const datastart = 8
  const offs = blokker.map((_, i) => datastart + i * blokker[0]!.length * 4)
  const lengder = blokker.map((b) => b.length * 4)
  if (flis) felt.push([322, 4, [flis]], [323, 4, [flis]], [324, 4, offs], [325, 4, lengder])
  else felt.push([273, 4, offs], [279, 4, lengder])
  felt.sort((a, b) => a[0] - b[0])
  const ekstra = felt.filter((f) => f[2].length * (f[1] === 3 ? 2 : 4) > 4)
  const ifd = datastart + data.length * 4
  const ekstraStart = ifd + 2 + felt.length * 12 + 4
  const størrelse = ekstraStart + ekstra.reduce((s, f) => s + f[2].length * 4, 0)
  const dv = new DataView(new ArrayBuffer(størrelse))
  dv.setUint16(0, 0x4949)
  dv.setUint16(2, 42, true)
  dv.setUint32(4, ifd, true)
  data.forEach((v, i) => dv.setFloat32(datastart + i * 4, v, true))
  dv.setUint16(ifd, felt.length, true)
  let neste = ekstraStart
  felt.forEach(([id, typ, v], i) => {
    const e = ifd + 2 + i * 12
    dv.setUint16(e, id, true)
    dv.setUint16(e + 2, typ, true)
    dv.setUint32(e + 4, v.length, true)
    if (v.length * (typ === 3 ? 2 : 4) > 4) {
      dv.setUint32(e + 8, neste, true)
      v.forEach((x, k) => dv.setUint32(neste + k * 4, x, true))
      neste += v.length * 4
    } else if (typ === 3) dv.setUint16(e + 8, v[0]!, true)
    else dv.setUint32(e + 8, v[0]!, true)
  })
  return new Uint8Array(dv.buffer)
}

describe('relieff', () => {
  it('kjenner sonene Kartverket har terrengmodellen i', () => {
    expect(relieffEpsg(25833)).toBe(25833)
    expect(relieffEpsg(32632)).toBe(25832)
    expect(relieffEpsg(25834)).toBeNull()
    expect(relieffEpsg(null)).toBeNull()
  })

  it('leser høydene i striper og fliser likt', () => {
    const f = (x: number, y: number) => (x === 2 && y === 1 ? -32767 : x * 10 + y)
    for (const fil of [tiff(5, 3, f), tiff(5, 3, f, 4)]) {
      const r = lesDtm(fil)
      expect([r.bredde, r.høyde]).toEqual([5, 3])
      expect(r.z[1 * 5 + 3]).toBe(31)
      expect(r.z[2 * 5 + 4]).toBe(42)
      expect(Number.isNaN(r.z[1 * 5 + 2])).toBe(true)
    }
  })

  it('lar flatt terreng være hvitt, og farger skråningene', () => {
    const flat = alpenglow(lesDtm(tiff(4, 4, () => 50)), 1, 1)
    expect([...flat].every((v) => v >= 250)).toBe(true)
    // Stiger mot sørøst: skråningen vender mot sola i nordvest.
    const motSola = alpenglow(lesDtm(tiff(5, 5, (x, y) => (x + y) * 0.8)), 1, 1)
    // Stiger mot nordvest: skråningen ligger i skyggen.
    const iSkyggen = alpenglow(lesDtm(tiff(5, 5, (x, y) => -(x + y) * 0.8)), 1, 1)
    const midt = (a: Uint8ClampedArray) => [...a.slice(12 * 3, 12 * 3 + 3)]
    const [r1, , b1] = midt(motSola)
    const [r2, g2, b2] = midt(iSkyggen)
    expect(r1).toBeGreaterThan(b1!) // varmt
    expect(b2).toBeGreaterThan(r2!) // kaldt
    expect(g2).toBeLessThan(200)
    // Uten styrke er alt hvitt.
    const ingen = alpenglow(lesDtm(tiff(5, 5, (x, y) => -(x + y))), 1, 0)
    expect([...ingen].every((v) => v === 255)).toBe(true)
  })

  it('legger rutene over i kartmillimeter gjennom georefereringen', () => {
    // 1 kartmm = 10 m, origo i (1000, 2000).
    const affin: Affin = [10, 0, 0, 10, 1000, 2000]
    const utm = utmRundt({ minX: 0, minY: 0, maxX: 2, maxY: 1 }, affin, 0)
    expect(utm).toEqual({ minX: 1000, minY: 2000, maxX: 1020, maxY: 2010 })
    // Vestre halvdel rød, østre blå.
    const rgb = new Uint8ClampedArray(20 * 10 * 3)
    for (let i = 0; i < 200; i++) {
      const vest = i % 20 < 10
      rgb.set(vest ? [255, 0, 0] : [0, 0, 255], i * 3)
    }
    const p = iKartet(rgb, { bredde: 20, høyde: 10 }, { utm, celle: 1, affin }, { minX: -1, minY: 0, maxX: 2, maxY: 1 })!
    expect([p.bredde, p.høyde]).toEqual([30, 10])
    const px = (x: number, y: number) => [...p.rgba.slice((y * p.bredde + x) * 4, (y * p.bredde + x) * 4 + 4)]
    expect(px(2, 5)).toEqual([255, 255, 255, 255]) // utenfor rutene
    expect(px(13, 5)).toEqual([255, 0, 0, 255])
    expect(px(27, 5)).toEqual([0, 0, 255, 255])
  })

  it('holder store kart innenfor grensen med grovere ruter', () => {
    expect(rutestørrelse({ minX: 0, minY: 0, maxX: 2000, maxY: 3000 })).toBe(1)
    const r = rutestørrelse({ minX: 0, minY: 0, maxX: 8000, maxY: 6000 })
    expect((8000 / r) * (6000 / r)).toBeLessThanOrEqual(16_000_000)
  })

  it('spør WCS-en i sonen kartet er i', async () => {
    const adresse = dtmAdresse(25832, { minX: 0, minY: 0, maxX: 200, maxY: 100 }, 2)
    expect(adresse).toContain('wcs.hoyde-dtm-nhm-25832')
    expect(adresse).toContain('coverage=nhm_dtm_topo_25832')
    expect(adresse).toContain('width=100')
    expect(adresse).toContain('height=50')
    const fil = tiff(2, 2, () => 1)
    let spurt = ''
    const k = await hentRelieff(
      { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      { epsg: 32633, affin: [10, 0, 0, 10, 0, 0] },
      0.5,
      (async (u: string) => {
        spurt = u
        return new Response(fil)
      }) as typeof fetch,
    )
    expect(spurt).toContain('nhm_dtm_topo_25833')
    expect(k.styrke).toBe(0.5)
    await expect(
      hentRelieff({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { epsg: 3006, affin: [1, 0, 0, 1, 0, 0] }, 0.5),
    ).rejects.toThrow(/UTM/)
  })
})
