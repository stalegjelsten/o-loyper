import { describe, expect, it } from 'vitest'
import type { MapCrs } from './geo'
import {
  arvKoordinatsystem,
  lesKoordinatsystem,
  rutenettFor,
  sjekkKoordinatsystem,
  skrivGeoreferering,
} from './ocadKoordinatsystem'

/**
 * En minimal OCAD-fil: filhodet, én strengindeksblokk og skalaparameteret.
 * Plassen er større enn strengen, slik OCAD selv setter av.
 */
function ocadMed(skala: string, plass = 160): ArrayBuffer {
  const blokk = 64
  const pos = blokk + 4 + 256 * 16
  const bytes = new Uint8Array(pos + plass)
  const dv = new DataView(bytes.buffer)
  dv.setUint16(0, 0x0cad, true)
  dv.setInt16(4, 12, true)
  dv.setInt32(32, blokk, true)
  dv.setInt32(blokk, 0, true)
  // En annen streng først, så sjekken ikke bare treffer første oppføring.
  dv.setInt32(blokk + 4 + 16 + 0, pos, true)
  dv.setInt32(blokk + 4 + 16 + 4, plass, true)
  dv.setInt32(blokk + 4 + 16 + 8, 1039, true)
  bytes.set(new TextEncoder().encode(skala), pos)
  return bytes.buffer
}

const UTEN = '\tm10000\tg50.0000\tx435512\ty6450577\ta0.00000000\td500.000000\ti1000\tb0.00\tc0.00'
const MED = UTEN.replace('i1000', 'i8007')

const gjeldende: MapCrs = {
  easting: 435512,
  northing: 6450577,
  scale: 10000,
  code: 25832,
  name: 'ETRS89 / UTM zone 32N',
  grivation: 0,
}

describe('lesKoordinatsystem', () => {
  it('leser origo, målestokk og koordinatsystem', () => {
    expect(lesKoordinatsystem(ocadMed(MED))).toEqual({
      easting: 435512,
      northing: 6450577,
      scale: 10000,
      rutenett: 8007,
      code: 25832,
      grivation: 0,
    })
  })

  it('gir ingen EPSG-kode når koordinatsystemet er «ingen»', () => {
    expect(lesKoordinatsystem(ocadMed(UTEN))?.code).toBeNull()
  })

  it('godtar ikke noe som ikke er en OCAD-fil', () => {
    expect(lesKoordinatsystem(new ArrayBuffer(100))).toBeNull()
  })
})

describe('sjekkKoordinatsystem', () => {
  it('slipper gjennom en georeferert fil', () => {
    expect(sjekkKoordinatsystem(ocadMed(MED), gjeldende)).toEqual({ kind: 'ok' })
  })

  it('har ingenting å miste når kartet i bruk ikke var georeferert', () => {
    expect(
      sjekkKoordinatsystem(ocadMed(UTEN), { ...gjeldende, code: null }),
    ).toEqual({ kind: 'ok' })
  })

  it('tilbyr å arve når bare koordinatsystemet mangler', () => {
    expect(sjekkKoordinatsystem(ocadMed(UTEN), gjeldende)).toEqual({
      kind: 'kan-arve',
      navn: 'ETRS89 / UTM zone 32N',
    })
  })

  it('arver ikke når kartet ligger et annet sted', () => {
    const flyttet = UTEN.replace('x435512', 'x435600')
    expect(sjekkKoordinatsystem(ocadMed(flyttet), gjeldende)).toEqual({ kind: 'mangler' })
  })

  it('arver ikke når målestokken er en annen', () => {
    const annen = UTEN.replace('m10000', 'm15000')
    expect(sjekkKoordinatsystem(ocadMed(annen), gjeldende)).toEqual({ kind: 'mangler' })
  })

  it('arver ikke når grivasjonen er en annen', () => {
    const dreid = UTEN.replace('a0.00000000', 'a2.50000000')
    expect(sjekkKoordinatsystem(ocadMed(dreid), gjeldende)).toEqual({ kind: 'mangler' })
  })
})

describe('arvKoordinatsystem', () => {
  it('skriver bare koordinatsystemet, og resten av fila står', () => {
    const før = ocadMed(UTEN)
    const etter = arvKoordinatsystem(før, gjeldende)
    expect(lesKoordinatsystem(etter)?.code).toBe(25832)
    expect(etter.byteLength).toBe(før.byteLength)
    // Fasiten er strengen slik OCAD selv skriver den med koordinatsystemet satt.
    expect(new Uint8Array(etter)).toEqual(new Uint8Array(ocadMed(MED)))
    // Originalen er urørt.
    expect(lesKoordinatsystem(før)?.code).toBeNull()
  })

  it('legger til feltet når strengen ikke har det', () => {
    const utenFelt = UTEN.replace('\ti1000', '')
    expect(lesKoordinatsystem(arvKoordinatsystem(ocadMed(utenFelt), gjeldende))?.code).toBe(
      25832,
    )
  })

  it('kaster heller enn å skrive utenfor plassen strengen har', () => {
    const utenFelt = UTEN.replace('\ti1000', '')
    expect(() => arvKoordinatsystem(ocadMed(utenFelt, utenFelt.length + 1), gjeldende)).toThrow(
      /får ikke plass/,
    )
  })

  it('kjenner OCAD-nummeret for UTM sone 32N', () => {
    expect(rutenettFor(25832)).toBe(8007)
  })
})

describe('skrivGeoreferering', () => {
  const ny = { easting: 598123.25, northing: 6461234.5, grivation: 2.345678, code: 25832 }

  it('skriver origo, grivasjon og koordinatsystem, og lar målestokken stå', () => {
    const ut = skrivGeoreferering(ocadMed(UTEN), ny)
    expect(lesKoordinatsystem(ut)).toEqual({
      easting: 598123.25,
      northing: 6461234.5,
      scale: 10000,
      rutenett: 8007,
      code: 25832,
      grivation: 2.345678,
    })
    // Fila er like stor, og den gamle er urørt.
    expect(ut.byteLength).toBe(ocadMed(UTEN).byteLength)
    expect(lesKoordinatsystem(ocadMed(UTEN))?.code).toBeNull()
  })

  it('legger strengen bakerst når den ikke får plass der den står', () => {
    const trang = ocadMed(UTEN, UTEN.length + 2)
    const ut = skrivGeoreferering(trang, ny)
    expect(ut.byteLength).toBeGreaterThan(trang.byteLength)
    expect(lesKoordinatsystem(ut)).toMatchObject({ code: 25832, easting: 598123.25, scale: 10000 })
  })

  it('avviser et koordinatsystem OCAD ikke har et nummer for', () => {
    expect(() => skrivGeoreferering(ocadMed(UTEN), { ...ny, code: 3857 })).toThrow()
  })
})
