/** Til testene: lager PNG-filer uten å trenge noe bibliotek. */
import { crc32, deflateSync } from 'node:zlib'

/** En PNG med RGBA, 8 biter, og filteret `filter` på hver rad. */
export function lagPng(bredde: number, høyde: number, rgba: Uint8Array, filter = 0): Buffer {
  const del = (type: string, innhold: Buffer) => {
    const lengde = Buffer.alloc(4)
    lengde.writeUInt32BE(innhold.length)
    const kropp = Buffer.concat([Buffer.from(type, 'latin1'), innhold])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc32(kropp))
    return Buffer.concat([lengde, kropp, sum])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(bredde, 0)
  ihdr.writeUInt32BE(høyde, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const linje = bredde * 4
  const rå = Buffer.alloc(høyde * (linje + 1))
  for (let y = 0; y < høyde; y++) {
    rå[y * (linje + 1)] = filter
    for (let x = 0; x < linje; x++) {
      const v = rgba[y * linje + x]!
      const a = x >= 4 ? rgba[y * linje + x - 4]! : 0
      const b = y > 0 ? rgba[(y - 1) * linje + x]! : 0
      const c = x >= 4 && y > 0 ? rgba[(y - 1) * linje + x - 4]! : 0
      let p = 0
      if (filter === 1) p = a
      else if (filter === 2) p = b
      else if (filter === 3) p = (a + b) >> 1
      else if (filter === 4) {
        const q = a + b - c
        const [pa, pb, pc] = [Math.abs(q - a), Math.abs(q - b), Math.abs(q - c)]
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      rå[y * (linje + 1) + 1 + x] = (v - p) & 0xff
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    del('IHDR', ihdr),
    del('IDAT', deflateSync(rå)),
    del('IEND', Buffer.alloc(0)),
  ])
}
