import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ocadToGeoJson } from 'ocad2geojson'
import { fyllUtKoordinatsystem, lesOcadFil, rettTekster } from './ocadLes'
import { ocadVersjon } from './ocadVersjon'
import { readCourseFile } from './courseFile'

/** Et lite kart lagret i OCAD 9, med noen løypesymboler tegnet inn. */
const OCAD9 = resolve(process.cwd(), 'Loypelegging_10.000.ocd')

/** Bare filhodet: merket 0x0CAD, filtype og versjon. */
function filhode(versjon: number): ArrayBuffer {
  const buffer = new ArrayBuffer(64)
  const v = new DataView(buffer)
  v.setUint16(0, 0x0cad, true)
  v.setUint8(2, 0)
  v.setUint16(4, versjon, true)
  return buffer
}

describe('ocadVersjon', () => {
  it('leser versjonen fra filhodet', () => {
    expect(ocadVersjon(filhode(9))).toBe(9)
    expect(ocadVersjon(new Uint8Array(filhode(2018)))).toBe(2018)
  })

  it('gir 0 for en fil som er for kort til å ha et filhode', () => {
    expect(ocadVersjon(new ArrayBuffer(3))).toBe(0)
  })
})

describe('lesOcadFil', () => {
  it('avviser OCAD 8 og eldre med en forklaring', async () => {
    await expect(lesOcadFil(filhode(8))).rejects.toThrow(/OCAD-versjon 8.*OCAD 9 eller nyere/)
  })
})

describe('fyllUtKoordinatsystem', () => {
  it('regner manglende nullpunkt og dreining som 0, slik OCAD gjør', () => {
    // Som i en løypefil fra OCAD 9 som aldri er georeferert.
    const strenger = { '1039': [{ m: '10000', i: '1000', _first: '' }] }
    fyllUtKoordinatsystem(strenger)
    expect(strenger['1039'][0]).toMatchObject({ x: '0', y: '0', a: '0', m: '10000' })
  })

  it('lar et georeferert kart være', () => {
    const par = { x: '440000', y: '6450000', a: '1.5', m: '15000' }
    fyllUtKoordinatsystem({ '1039': [par] })
    expect(par).toEqual({ x: '440000', y: '6450000', a: '1.5', m: '15000' })
  })

  it('tåler at strengen mangler', () => {
    expect(() => fyllUtKoordinatsystem({})).not.toThrow()
    expect(() => fyllUtKoordinatsystem(undefined)).not.toThrow()
  })
})

describe('readCourseFile', () => {
  it('avviser filer fra før OCAD 12 som ikke har løypene slik OCAD 9 lagrer dem', async () => {
    const fil = new File([filhode(9)], 'løyper.ocd')
    await expect(readCourseFile(fil)).rejects.toThrow(/OCAD-versjon 9.*OCAD 12 og nyere/)
  })
})

describe.skipIf(!existsSync(OCAD9))('lesOcadFil mot en ekte OCAD 9-fil', () => {
  async function les() {
    const bytes = readFileSync(OCAD9)
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    expect(ocadVersjon(buffer)).toBe(9)
    return lesOcadFil(buffer as ArrayBuffer)
  }

  it('leser objektene og symbolene', async () => {
    const ocad = await les()
    expect(ocad.objects.length).toBe(14)

    // Hvert objekt peker på et symbol som finnes, og ligger innenfor kartet:
    // en feil i objektstrukturen gir fort søppel i både symbol og koordinater.
    const symboler = new Set(ocad.symbols.map((s) => s.symNum))
    const objekter = ocad.objects as unknown as { sym: number; coordinates: [number, number][] }[]
    for (const objekt of objekter) {
      expect(symboler.has(objekt.sym)).toBe(true)
      for (const [x, y] of objekt.coordinates) {
        expect(Math.abs(x)).toBeLessThan(100_000)
        expect(Math.abs(y)).toBeLessThan(100_000)
      }
    }
  })

  it('kan gjøres om til GeoJSON for kartvisningen', async () => {
    const ocad = await les()
    const geojson = ocadToGeoJson(ocad)
    expect(geojson.features.length).toBeGreaterThan(0)
    expect(ocad.getCrs().scale).toBe(10000)
  })
})

describe('rettTekster', () => {
  it('tar vare på tabulatoren først i teksten, som ocad2geojson kutter bort', () => {
    // Et objekt i OCAD 11: 40 byte hode, én koordinat (8 byte), så teksten i UTF-16.
    const rå = '\tdyrket mark\t\r\n\thage'
    const buffer = new ArrayBuffer(100 + 40 + 8 + rå.length * 2 + 2)
    const dv = new DataView(buffer)
    for (let i = 0; i < rå.length; i++) dv.setUint16(100 + 48 + i * 2, rå.charCodeAt(i), true)
    const objekt = { nItem: 1, nText: 6, unicode: false, text: 'dyrket mark\t\n\thage', objIndex: { pos: 100 } }
    rettTekster(buffer, [objekt], 11)
    expect(objekt).toMatchObject({ text: 'dyrket mark\t\n\thage', helTekst: '\tdyrket mark\t\n\thage' })
  })

  it('rører ikke teksten når det som står på plassen, er noe annet', () => {
    const objekt = { nItem: 0, nText: 1, unicode: false, text: 'Myra', objIndex: { pos: 0 } }
    rettTekster(new ArrayBuffer(64), [objekt], 12)
    expect(objekt).not.toHaveProperty('helTekst')
  })
})
