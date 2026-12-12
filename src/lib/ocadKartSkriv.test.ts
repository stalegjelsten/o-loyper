import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lesOcadFil } from './ocadLes'
import { kanRedigeres, skrivKartendringer } from './ocadKartSkriv'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  TOMT_UTKAST,
  medEndret,
  medNytt,
  utenObjekt,
  type Kartobjekt,
  type Kartpunkt,
  type Kartutkast,
} from './kartobjekt'

const p = (x: number, y: number, xf = 0, yf = 0): Kartpunkt => ({ x, y, xf, yf })

interface Lest {
  sym: number
  objType: number
  ang: number
  objectString?: string
  coordinates: (number[] & { xFlags: number; yFlags: number })[]
  objIndex: {
    _index: number
    pos: number
    len: number
    sym: number
    objType: number
    color: number
    rc: { min: number[]; max: number[] }
  }
}

async function les(buffer: ArrayBuffer): Promise<Lest[]> {
  return (await lesOcadFil(buffer)).objects as unknown as Lest[]
}

const ramme = (o: Lest) => {
  const { min, max } = o.objIndex.rc
  return [min[0], min[1], max[0], max[1]]
}

const somObjekt = (o: Lest): Kartobjekt => ({
  nøkkel: o.objIndex._index,
  sym: o.sym,
  type: o.objType,
  ang: o.ang,
  punkter: o.coordinates.map((c) => p(c[0]!, c[1]!, c.xFlags, c.yFlags)),
})

/**
 * En liten OCAD-fil uten symboler: filhode, én indeksblokk og objektene.
 * OCAD 9–11 har et objekthode på 40 byte, 12 og 2018 ett på 56.
 */
function testfil(objekter: Omit<Kartobjekt, 'nøkkel'>[], versjon = 2018): ArrayBuffer {
  const HODE = 60
  const BLOKK = 4 + 256 * 40
  const gammel = versjon < 12
  const OBJ = gammel ? 40 : 56
  let lengde = HODE + BLOKK
  const plasser = objekter.map((o) => {
    const pos = lengde
    lengde += OBJ + o.punkter.length * 8
    return pos
  })
  const bytes = new Uint8Array(lengde)
  const dv = new DataView(bytes.buffer)
  dv.setInt16(0, 0x0cad, true)
  dv.setInt16(4, versjon, true)
  dv.setUint32(12, HODE, true)
  objekter.forEach((o, i) => {
    const pos = plasser[i]!
    dv.setInt32(pos, o.sym, true)
    dv.setUint8(pos + 4, o.type)
    dv.setInt16(pos + 6, o.ang, true)
    dv.setInt32(pos + (gammel ? 16 : 8), 7, true)
    dv.setUint32(pos + (gammel ? 8 : 44), o.punkter.length, true)
    o.punkter.forEach((q, j) => {
      dv.setInt32(pos + OBJ + j * 8, (q.x << 8) | q.xf, true)
      dv.setInt32(pos + OBJ + 4 + j * 8, (q.y << 8) | q.yf, true)
    })
    const ved = HODE + 4 + i * 40
    dv.setInt32(ved + 16, pos, true)
    dv.setInt32(ved + 20, OBJ + o.punkter.length * 8, true)
    dv.setInt32(ved + 24, o.sym, true)
    dv.setUint8(ved + 28, o.type)
    dv.setUint8(ved + 30, 1)
    dv.setInt16(ved + 32, 7, true)
  })
  return bytes.buffer
}

const STEIN = { sym: 204000, type: PUNKTOBJEKT, ang: 0, punkter: [p(100, 200)] }
const STI = {
  sym: 506000,
  type: LINJEOBJEKT,
  ang: 0,
  punkter: [p(0, 0), p(500, 0), p(500, 400)],
}
const MYR = {
  sym: 308000,
  type: FLATEOBJEKT,
  ang: 0,
  punkter: [p(-300, -300), p(-100, -300), p(-100, -100), p(-300, -100)],
}

describe('skrivKartendringer', () => {
  it('lar fila stå når utkastet er tomt', async () => {
    const fil = testfil([STEIN, STI])
    const ut = await skrivKartendringer(fil, TOMT_UTKAST)
    expect(new Uint8Array(ut)).toEqual(new Uint8Array(fil))
  })

  it('avviser kart eldre enn OCAD 9', async () => {
    expect(kanRedigeres(8)).toMatch(/OCAD 9/)
    for (const v of [9, 10, 11, 12, 2018]) expect(kanRedigeres(v)).toBeNull()
    await expect(
      skrivKartendringer(testfil([STEIN], 8), utenObjekt(TOMT_UTKAST, 0)),
    ).rejects.toThrow(/OCAD-versjon 8/)
  })

  it('sletter et objekt og lar de andre stå', async () => {
    const ut = await skrivKartendringer(testfil([STEIN, STI, MYR]), utenObjekt(TOMT_UTKAST, 1))
    const lest = await les(ut)
    expect(lest.map((o) => o.sym)).toEqual([STEIN.sym, MYR.sym])
  })

  it('flytter et objekt der det står, og oppdaterer rammen i indeksen', async () => {
    const fil = testfil([STEIN, STI])
    const flyttet = { ...STEIN, nøkkel: 0, punkter: [p(-40, 990)] }
    const ut = await skrivKartendringer(fil, medEndret(TOMT_UTKAST, flyttet))
    expect(ut.byteLength).toBe(fil.byteLength)
    const [stein, sti] = await les(ut)
    expect(somObjekt(stein!)).toEqual(flyttet)
    expect(ramme(stein!)).toEqual([-40, 990, -40, 990])
    expect(somObjekt(sti!)).toEqual({ ...STI, nøkkel: 1 })
  })

  it('skriver et objekt som har vokst bakerst i fila', async () => {
    const fil = testfil([STI, STEIN])
    const lengre = {
      ...STI,
      nøkkel: 0,
      punkter: [...STI.punkter, p(900, 400, 0, 1), p(900, 900)],
    }
    const ut = await skrivKartendringer(fil, medEndret(TOMT_UTKAST, lengre))
    const [sti, stein] = await les(ut)
    expect(somObjekt(sti!)).toEqual(lengre)
    expect(sti!.objIndex.pos).toBeGreaterThanOrEqual(fil.byteLength)
    expect(sti!.objIndex.pos % 8).toBe(0)
    expect(ramme(sti!)).toEqual([0, 0, 900, 900])
    expect(somObjekt(stein!)).toEqual({ ...STEIN, nøkkel: 1 })
  })

  it('lar et objekt som har krympet stå der det sto', async () => {
    const fil = testfil([STI, STEIN])
    const kortere = { ...STI, nøkkel: 0, punkter: STI.punkter.slice(0, 2) }
    const ut = await skrivKartendringer(fil, medEndret(TOMT_UTKAST, kortere))
    expect(ut.byteLength).toBe(fil.byteLength)
    expect(somObjekt((await les(ut))[0]!)).toEqual(kortere)
  })

  it('legger nye objekter etter de som finnes, med farge fra samme symbol', async () => {
    const fil = testfil([STEIN, STI])
    let utkast: Kartutkast = TOMT_UTKAST
    utkast = medNytt(utkast, { ...STI, punkter: [p(10, 10), p(20, 30, 1), p(40, 50, 2), p(60, 60)] }).utkast
    utkast = medNytt(utkast, MYR).utkast
    const lest = await les(await skrivKartendringer(fil, utkast))
    expect(lest).toHaveLength(4)
    expect(lest[2]!.objIndex._index).toBe(2)
    expect(lest[2]!.coordinates.map((c) => c.xFlags)).toEqual([0, 1, 2, 0])
    expect(lest[2]!.objIndex.color).toBe(7)
    expect(lest[2]!.objIndex.sym).toBe(STI.sym)
    expect(somObjekt(lest[3]!)).toEqual({ ...MYR, nøkkel: 3 })
  })

  it('hekter på en ny indeksblokk når indeksen er full', async () => {
    const mange = Array.from({ length: 256 }, (_, i) => ({ ...STEIN, punkter: [p(i, i)] }))
    const fil = testfil(mange)
    let utkast: Kartutkast = TOMT_UTKAST
    for (let i = 0; i < 300; i++) utkast = medNytt(utkast, { ...STEIN, punkter: [p(-i, 5)] }).utkast
    const lest = await les(await skrivKartendringer(fil, utkast))
    expect(lest).toHaveLength(556)
    expect(lest[555]!.objIndex._index).toBe(555)
    expect(somObjekt(lest[555]!).punkter).toEqual([p(-299, 5)])
  })

  it('tåler alle slags endringer i samme utkast', async () => {
    let utkast = utenObjekt(TOMT_UTKAST, 0)
    utkast = medEndret(utkast, { ...MYR, nøkkel: 2, sym: 310000 })
    utkast = medNytt(utkast, STEIN).utkast
    const lest = await les(await skrivKartendringer(testfil([STEIN, STI, MYR]), utkast))
    expect(lest.map((o) => [o.objIndex._index, o.sym])).toEqual([
      [1, STI.sym],
      [2, 310000],
      [3, STEIN.sym],
    ])
    expect(lest[1]!.objIndex.sym).toBe(310000)
  })

  it('nekter å skrive et objekt med for få punkter', async () => {
    const utkast = medNytt(TOMT_UTKAST, { ...STI, punkter: [p(0, 0)] }).utkast
    await expect(skrivKartendringer(testfil([STEIN]), utkast)).rejects.toThrow(/for få punkter/)
  })
})

describe.each([9, 10, 11])('skrivKartendringer i OCAD %i', (versjon) => {
  it('endrer, sletter og legger til med det korte objekthodet', async () => {
    const fil = testfil([STEIN, STI, MYR], versjon)
    let utkast = utenObjekt(TOMT_UTKAST, 0)
    const lengre = { ...STI, nøkkel: 1, punkter: [...STI.punkter, p(900, 400, 1), p(900, 900)] }
    utkast = medEndret(utkast, lengre)
    const flyttet = { ...MYR, nøkkel: 2, punkter: MYR.punkter.map((q) => p(q.x + 10, q.y - 10)) }
    utkast = medEndret(utkast, flyttet)
    utkast = medNytt(utkast, { ...STI, punkter: [p(10, 10), p(20, 30)] }).utkast
    utkast = medNytt(utkast, { ...STEIN, sym: 205000 }).utkast

    const ut = await skrivKartendringer(fil, utkast)
    const lest = await les(ut)
    expect(lest.map(somObjekt)).toEqual([
      lengre,
      flyttet,
      { ...STI, nøkkel: 3, punkter: [p(10, 10), p(20, 30)] },
      { ...STEIN, sym: 205000, nøkkel: 4 },
    ])
    expect(lest[0]!.objIndex.pos).toBeGreaterThanOrEqual(fil.byteLength)
    expect(lest[0]!.objIndex.len).toBe(40 + 5 * 8)
    expect(ramme(lest[1]!)).toEqual([-290, -310, -90, -110])
    // Fargen står på plass 16 i det korte hodet, og følger symbolet.
    const dv = new DataView(ut)
    expect(dv.getInt32(lest[2]!.objIndex.pos + 16, true)).toBe(7)
    expect(lest[2]!.objIndex.color).toBe(7)
    expect(dv.getUint32(lest[2]!.objIndex.pos + 8, true)).toBe(2)
  })

  it('lar teksten etter koordinatene følge med når objektet vokser', async () => {
    const fil = new Uint8Array(testfil([STI, STEIN], versjon).slice(0))
    // Gi stien åtte byte tekst bak koordinatene, i en egen plass bakerst.
    const dv0 = new DataView(fil.buffer)
    const ved = 60 + 4
    const pos = dv0.getInt32(ved + 16, true)
    const medTekst = new Uint8Array(fil.length + 40 + 3 * 8 + 8)
    medTekst.set(fil)
    medTekst.copyWithin(fil.length, pos, pos + 40 + 3 * 8)
    medTekst.set([65, 0, 66, 0, 0, 0, 0, 0], fil.length + 40 + 3 * 8)
    const dv = new DataView(medTekst.buffer)
    dv.setUint16(fil.length + 12, 1, true)
    dv.setInt32(ved + 16, fil.length, true)
    dv.setInt32(ved + 20, 40 + 4 * 8, true)

    const lengre = { ...STI, nøkkel: 0, punkter: [...STI.punkter, p(700, 700)] }
    const ut = await skrivKartendringer(medTekst.buffer, medEndret(TOMT_UTKAST, lengre))
    const [sti] = await les(ut)
    expect(somObjekt(sti!)).toEqual(lengre)
    const hale = new Uint8Array(ut, sti!.objIndex.pos + 40 + 4 * 8, 8)
    expect([...hale]).toEqual([65, 0, 66, 0, 0, 0, 0, 0])
    expect(new DataView(ut).getUint16(sti!.objIndex.pos + 12, true)).toBe(1)
  })
})

/** Ekte kart, når de ligger i prosjektrota. Se .gitignore. */
const EKTE = [
  ['OCAD 2018', 'Hæstad Åmland Eidjord 2025 v012.ocd'],
  ['OCAD 9', 'Sandsmyra 2015.ocd'],
  ['OCAD 10', '2014-11-01 Haestad 10000.ocd'],
  ['OCAD 11', 'foreid_2011.ocd'],
] as const

describe.each(EKTE)('skrivKartendringer på et ekte kart (%s)', (_navn, filnavn) => {
  const sti = resolve(process.cwd(), filnavn)
  const fil = () => {
    const buf = readFileSync(sti)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
  }

  it.skipIf(!existsSync(sti))('endrer bare det utkastet sier', async () => {
    const original = fil()
    const før = await les(original)
    const sti = før.find((o) => o.objType === LINJEOBJEKT && o.coordinates.length > 4)!
    const stein = før.find((o) => o.objType === PUNKTOBJEKT)!
    const flate = før.find((o) => o.objType === FLATEOBJEKT)!

    let utkast = utenObjekt(TOMT_UTKAST, flate.objIndex._index)
    const lengre = somObjekt(sti)
    lengre.punkter = [...lengre.punkter, p(lengre.punkter[0]!.x + 300, lengre.punkter[0]!.y)]
    utkast = medEndret(utkast, lengre)
    const flyttet = somObjekt(stein)
    flyttet.punkter = [p(flyttet.punkter[0]!.x + 50, flyttet.punkter[0]!.y - 50)]
    utkast = medEndret(utkast, flyttet)
    utkast = medNytt(utkast, { sym: sti.sym, type: LINJEOBJEKT, ang: 0, punkter: [p(0, 0), p(400, 250)] }).utkast

    const ut = await skrivKartendringer(original, utkast)
    const etter = await les(ut)
    expect(etter).toHaveLength(før.length)

    // Alt foran det som er lagt til bakerst, er likt bortsett fra de to
    // objektene som ble skrevet der de sto, og indeksen.
    const a = new Uint8Array(original)
    const b = new Uint8Array(ut)
    let ulike = 0
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) ulike++
    expect(ulike).toBeLessThan(200)

    const ny = etter[etter.length - 1]!
    expect(ny.objIndex.color).toBe(sti.objIndex.color)
    // Rammen tar med symbolets utstrekning, som i objektene OCAD selv skrev.
    const kant = sti.coordinates.reduce((m, c) => Math.min(m, c[0]!), Infinity) - sti.objIndex.rc.min[0]!
    expect(ny.objIndex.rc.min[0]).toBe(0 - kant)

    // Symbolene og parameterstrengene leses som før.
    const lestFør = await lesOcadFil(original)
    const lestEtter = await lesOcadFil(ut)
    expect(lestEtter.symbols.length).toBe(lestFør.symbols.length)
    expect(JSON.stringify(lestEtter.parameterStrings)).toBe(JSON.stringify(lestFør.parameterStrings))
  })
})
