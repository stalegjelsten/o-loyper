import { describe, expect, it } from 'vitest'
import { lesFit, lesGpx, tynn } from './sporfil'

describe('lesGpx', () => {
  it('leser sporpunkter med tid', () => {
    const gpx = `<?xml version="1.0"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>
  <trkpt lat="58.1" lon="8.0"><time>2026-06-01T10:00:00Z</time></trkpt>
  <trkpt lat="58.2" lon="8.1"><time>2026-06-01T10:00:05Z</time></trkpt>
  <trkpt lat="999" lon="8.1"></trkpt>
</trkseg></trk></gpx>`
    const t = Date.parse('2026-06-01T10:00:00Z')
    expect(lesGpx(gpx)).toEqual([
      [58.1, 8.0, t],
      [58.2, 8.1, t + 5000],
    ])
  })

  it('tar en rute når fila ikke har spor, med tid ett sekund imellom', () => {
    const gpx = `<gpx><rte><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>`
    expect(lesGpx(gpx)).toEqual([
      [1, 2, 0],
      [3, 4, 1000],
    ])
  })

  it('avviser noe som ikke er XML', () => {
    expect(() => lesGpx('<gpx><trk>')).toThrow()
  })
})

/** Bygger en liten FIT-fil: én definisjon av `record`, og punktene som data. */
function fit(punkter: [number, number, number | null][], komprimertSiste = false) {
  const b: number[] = []
  const u32 = (n: number) => b.push(n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff)
  // Definisjon, lokal type 0: tid, lat, lon, og et utviklerfelt på 2 byte.
  b.push(0x40 | 0x20, 0, 0, 20, 0, 3, 253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85, 1, 0, 2, 0)
  punkter.forEach(([lat, lon, tid], i) => {
    const semi = (g: number) => Math.round((g / 180) * 2 ** 31)
    if (komprimertSiste && i === punkter.length - 1) {
      // Komprimert hode: lokal type 0, tid som fem bit. Definisjonen brukes
      // fortsatt, så tidsfeltet står der likevel — som «ugyldig».
      b.push(0x80 | ((tid ?? 0) & 0x1f))
      u32(0xffffffff)
    } else {
      b.push(0x00)
      u32(tid ?? 0xffffffff)
    }
    u32(semi(lat))
    u32(semi(lon))
    b.push(0xaa, 0xbb)
  })
  const hode = [14, 0x20, 0, 0]
  const lengde = b.length
  const fil = [
    ...hode,
    lengde & 0xff,
    (lengde >> 8) & 0xff,
    (lengde >> 16) & 0xff,
    (lengde >>> 24) & 0xff,
    0x2e,
    0x46,
    0x49,
    0x54,
    0,
    0,
    ...b,
    0,
    0,
  ]
  return new Uint8Array(fil).buffer
}

describe('lesFit', () => {
  const EPOKE = 631_065_600_000

  it('leser posisjonene og tiden, og hopper over utviklerfeltene', () => {
    const p = lesFit(fit([[58.15, 8.0, 1000], [58.16, 8.01, 1005]]))
    expect(p).toHaveLength(2)
    expect(p[0][0]).toBeCloseTo(58.15, 6)
    expect(p[1][1]).toBeCloseTo(8.01, 6)
    expect(p.map((x) => x[2])).toEqual([EPOKE + 1_000_000, EPOKE + 1_005_000])
  })

  it('regner ut komprimerte tidsstempler fra det forrige', () => {
    // 1000 = 0b1111101000; de fem nederste bitene er 8. 1003 gir 11.
    const p = lesFit(fit([[58.15, 8.0, 1000], [58.16, 8.0, 1003]], true))
    expect(p[1][2]).toBe(EPOKE + 1_003_000)
  })

  it('avviser en fil som ikke er FIT', () => {
    expect(() => lesFit(new Uint8Array(20).buffer)).toThrow()
  })
})

describe('tynn', () => {
  it('beholder første og siste', () => {
    const p = Array.from({ length: 101 }, (_, i) => [i, i, i] as [number, number, number])
    const t = tynn(p, 11)
    expect(t).toHaveLength(11)
    expect(t[0][0]).toBe(0)
    expect(t[10][0]).toBe(100)
  })
})
