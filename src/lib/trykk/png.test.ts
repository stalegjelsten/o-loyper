import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { erPng, lesPng } from './png'

/** En PNG med gitte rader, hver med filterbyten først. */
function png(
  bredde: number,
  høyde: number,
  dybde: number,
  fargetype: number,
  rader: number[][],
  ekstra: [string, number[]][] = [],
): Uint8Array {
  const bit = (type: string, data: number[]) => {
    const lengde = data.length
    return [lengde >>> 24, (lengde >> 16) & 255, (lengde >> 8) & 255, lengde & 255, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0]
  }
  const be = (v: number) => [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]
  const ihdr = [...be(bredde), ...be(høyde), dybde, fargetype, 0, 0, 0]
  const idat = [...deflateSync(Uint8Array.from(rader.flat()))]
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...bit('IHDR', ihdr),
    ...ekstra.flatMap(([t, d]) => bit(t, d)),
    // IDAT delt i to, som store bilder har det.
    ...bit('IDAT', idat.slice(0, 3)),
    ...bit('IDAT', idat.slice(3)),
    ...bit('IEND', []),
  ])
}

describe('lesPng', () => {
  it('kjenner igjen en PNG', () => {
    expect(erPng(png(1, 1, 8, 2, [[0, 1, 2, 3]]))).toBe(true)
    expect(erPng(new Uint8Array([0xff, 0xd8]))).toBe(false)
  })

  it('leser RGB med alfa, og fjerner filtrene', async () => {
    // To rader: den første uten filter, den andre med «opp» (filter 2).
    const p = await lesPng(
      png(2, 2, 8, 6, [
        [0, 10, 20, 30, 255, 40, 50, 60, 0],
        [2, 1, 1, 1, 0, 1, 1, 1, 128],
      ]),
    )
    expect(p).toMatchObject({ bredde: 2, høyde: 2, kanaler: 3 })
    expect([...p!.farger]).toEqual([10, 20, 30, 40, 50, 60, 11, 21, 31, 41, 51, 61])
    expect([...p!.alfa!]).toEqual([255, 0, 255, 128])
  })

  it('leser Paeth og «forrige»-filteret', async () => {
    const p = await lesPng(
      png(2, 2, 8, 0, [
        [1, 10, 5],
        [4, 1, 1],
      ]),
    )
    expect(p).toMatchObject({ kanaler: 1 })
    expect([...p!.farger]).toEqual([10, 15, 11, 16])
    expect(p!.alfa).toBeUndefined()
  })

  it('slår opp i paletten, med gjennomsiktighet fra tRNS', async () => {
    // To biter per piksel: indeksene 0, 1, 2, 1.
    const p = await lesPng(png(4, 1, 2, 3, [[0, 0b00011001]]))
    expect(p).toBeNull() // Uten PLTE er det ingen farger å slå opp.
    const q = await lesPng(
      png(4, 1, 2, 3, [[0, 0b00011001]], [
        ['PLTE', [255, 0, 0, 0, 255, 0, 0, 0, 255]],
        ['tRNS', [0]],
      ]),
    )
    expect([...q!.farger]).toEqual([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 255, 0])
    expect([...q!.alfa!]).toEqual([0, 255, 255, 255])
  })

  it('tar 16 biter ned til 8, og grått med alfa', async () => {
    const p = await lesPng(png(1, 1, 16, 4, [[0, 0x80, 0x01, 0xff, 0xff]]))
    expect([...p!.farger]).toEqual([0x80])
    expect(p!.alfa).toBeUndefined()
  })

  it('gir null for det som ikke er en PNG', async () => {
    expect(await lesPng(new Uint8Array([1, 2, 3]))).toBeNull()
  })

  it('avviser ugyldig bitdybde og gjør ikke hele bildet gjennomsiktig ved tom tRNS', async () => {
    expect(await lesPng(png(1, 1, 0, 2, [[0, 1, 2, 3]]))).toBeNull()
    expect(await lesPng(png(1, 1, 4, 2, [[0, 1, 2, 3]]))).toBeNull()
    const p = await lesPng(png(1, 1, 8, 2, [[0, 10, 20, 30]], [['tRNS', []]]))
    expect(p).not.toBeNull()
    expect(p!.alfa).toBeUndefined()
  })
})
