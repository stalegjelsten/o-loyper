import { lesOcadFil } from './ocadLes'
import { kanRedigeres, ocadVersjon } from './ocadVersjon'

export { kanRedigeres }
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  boksRundt,
  erTomt,
  type Kartobjekt,
  type Kartpunkt,
  type Kartutkast,
} from './kartobjekt'

/**
 * Skriver et kartutkast inn i en OCAD-kartfil.
 *
 * Fila bygges ikke på nytt. Et OCAD-kart inneholder symboler, farger,
 * trykkoppsett, georeferering og mye annet appen ikke forstår, og alt det skal
 * komme ut igjen akkurat som det gikk inn. Derfor patches fila, på samme måte
 * som feltrettelsene skrives inn i løypefila (se ocadSkriv.ts):
 *
 *  - Et **endret** objekt skrives der det står når det får plass, og ellers
 *    bakerst i fila, med objektindeksen pekt dit — slik OCAD selv lar en fil
 *    vokse.
 *  - Et **nytt** objekt skrives bakerst og får en ledig plass i objektindeksen.
 *    Er indeksen full, hektes en ny indeksblokk på den siste.
 *  - Et **slettet** objekt merkes som slettet i indeksen. Dataene blir
 *    liggende, som i OCAD.
 *
 * Oppsettet av objektet og indeksen er hentet fra ocad2geojson, som leser de
 * samme feltene, og holdt opp mot `ocd_types_v9.h`–`ocd_types_v12.h` i
 * OpenOrienteering Mapper. OCAD 9, 10 og 11 har et kortere objekthode enn 12
 * og 2018 (se `OPPSETT`); objektindeksen er lik i alle.
 *
 * Til slutt leses fila tilbake og holdes opp mot utkastet. Stemmer den ikke,
 * kastes den: et kart som ser helt ut men ikke er det, er verre enn ingen fil.
 */

/** Én oppføring i objektindeksen. */
const INDEKSPOST = 40
/** Oppføringer per indeksblokk. */
const PER_BLOKK = 256
/** Objektindeksen begynner med en peker til neste blokk. */
const BLOKKHODE = 4
const BLOKKSTØRRELSE = BLOKKHODE + PER_BLOKK * INDEKSPOST

/** Feltene som står likt i objekthodet i alle versjoner. */
const H_SYM = 0
const H_TYPE = 4
const H_UNICODE = 5
const H_ANG = 6

/** Der resten av objekthodet står, som skifter med OCAD-versjonen. */
interface Oppsett {
  /** Lengden på objekthodet: koordinatene begynner her. */
  hode: number
  farge: number
  /** Antall koordinater. */
  antall: number
  /** Tellerne for tekst og strenger etter koordinatene: fra og til. */
  tekst: [number, number]
  /** Antall tekstenheter (åtte byte) etter koordinatene. */
  nText: number
  /** Antall enheter objektstreng etter teksten; bare fra OCAD 12. */
  nObjectString?: number
  /** Hva slags objektstreng objektet har (2 for løypeobjekter); bare fra OCAD 12. */
  strengtype?: number
  serverId?: number
  opprettet?: number
  endret?: number
}

/**
 * OCAD 9, 10 og 11. Hodet er 40 byte, og etter koordinatene kan det bare
 * ligge tekst. OCAD 11 har en dato bakerst i hodet, men OCAD lar den stå
 * tom, og det gjør vi også.
 */
const OPPSETT_9: Oppsett = { hode: 40, farge: 16, antall: 8, tekst: [12, 14], nText: 12 }

/** OCAD 12 og 2018. */
const OPPSETT_12: Oppsett = {
  hode: 56,
  farge: 8,
  antall: 44,
  tekst: [48, 56],
  nText: 48,
  nObjectString: 50,
  strengtype: 54,
  serverId: 16,
  opprettet: 24,
  endret: 36,
}

function oppsettFor(versjon: number): Oppsett {
  return versjon >= 12 ? OPPSETT_12 : OPPSETT_9
}

/** Feltene i en indeksoppføring. */
const I_POS = 16
const I_LEN = 20
const I_SYM = 24
const I_TYPE = 28
const I_STATUS = 30
const I_VISNING = 31
const I_FARGE = 32

const STATUS_SLETTET = 0
const STATUS_VANLIG = 1

/** Koordinater lagres som 24 bit med fortegn, over åtte flaggbit. */
const STØRSTE_KOORDINAT = 0x7fffff

interface LestObjekt {
  sym: number
  objType: number
  ang: number
  nItem: number
  nText: number
  /** Finnes bare fra OCAD 12. */
  nObjectString?: number
  nDatabaseString?: number
  coordinates: (number[] & { xFlags: number; yFlags: number })[]
  objIndex: { pos: number; len: number; status: number; _index: number }
}

interface LestSymbol {
  symNum: number
  extent?: number
  colors?: number[]
}

interface LestFil {
  header: { version: number; objectIndexBlock: number }
  objects: LestObjekt[]
  symbols: LestSymbol[]
}

/** Fila mens den skrives: den kan vokse i enden. */
class Fil {
  bytes: Uint8Array
  lengde: number
  #dv: DataView

  constructor(original: ArrayBuffer) {
    this.bytes = new Uint8Array(original.byteLength + 64 * 1024)
    this.bytes.set(new Uint8Array(original))
    this.lengde = original.byteLength
    this.#dv = new DataView(this.bytes.buffer)
  }

  get dv(): DataView {
    return this.#dv
  }

  /** Setter av plass bakerst, på en åttebytesgrense, og gir stedet. */
  reserver(antall: number): number {
    const start = this.lengde + ((8 - (this.lengde % 8)) % 8)
    const slutt = start + antall
    if (slutt > this.bytes.length) {
      const større = new Uint8Array(Math.max(slutt, this.bytes.length * 2))
      større.set(this.bytes)
      this.bytes = større
      this.#dv = new DataView(this.bytes.buffer)
    }
    this.lengde = slutt
    return start
  }

  ferdig(): ArrayBuffer {
    return this.bytes.slice(0, this.lengde).buffer
  }
}

/**
 * Et objekt slik løypeskriveren (ocadLoypeSkriv.ts) skriver det: et
 * kartobjekt, og det løypeobjekter har i tillegg.
 */
export interface Skriveobjekt extends Kartobjekt {
  /** Teksten i et tekstobjekt, som et postnummer. */
  tekst?: string
  /** Objektstrengen (OCAD 12 og nyere): postkode, beskrivelse, løype. */
  objektstreng?: string
  /** Slaget objektstreng i OCAD 12: 1 på en post, 2 i en løypevisning (standard). */
  strengtype?: number
  /** Status i indeksen: 1 vanlig, 2 skjult (løypevisning). */
  status?: number
  /** Visningen i indeksen, se docs/ocad9-loypefil.md. */
  visning?: number
  /**
   * Et punktobjekt med flere koordinater: en post med klipp i ringen, der
   * hvert klipp er en koordinat etter den første.
   */
  ekstrapunkter?: boolean
}

export interface Skriveutkast {
  nye: Skriveobjekt[]
  endret: Record<number, Skriveobjekt>
  slettet: number[]
}

export async function skrivKartendringer(
  original: ArrayBuffer,
  utkast: Kartutkast,
): Promise<ArrayBuffer> {
  if (erTomt(utkast)) return original.slice(0)
  return (await skrivObjekter(original, utkast)).buffer
}

/**
 * Skriver objektene inn i fila, og sier hvilken plass i indeksen hvert nytt
 * objekt fikk (nøkkelen i utkastet → plassen).
 */
export async function skrivObjekter(
  original: ArrayBuffer,
  utkast: Skriveutkast,
): Promise<{ buffer: ArrayBuffer; nyeNøkler: Map<number, number> }> {
  const versjon = ocadVersjon(original)
  const sperre = kanRedigeres(versjon)
  if (sperre) throw new Error(sperre)
  const H = oppsettFor(versjon)
  const HODE = H.hode
  const ocad = (await lesOcadFil(original)) as unknown as LestFil

  const fil = new Fil(original)
  const blokker = indeksblokker(ocad, fil)
  const påNøkkel = new Map(ocad.objects.map((o) => [o.objIndex._index, o]))
  const symboler = new Map(ocad.symbols.map((s) => [s.symNum, s]))
  const nå = delphiDato(new Date())

  /** Et objekt med samme symbol å hente farge og øvrige felt fra. */
  const maler = new Map<number, LestObjekt>()
  for (const o of ocad.objects) if (!maler.has(o.sym)) maler.set(o.sym, o)

  const oppføring = (nøkkel: number): number => {
    const blokk = blokker[Math.floor(nøkkel / PER_BLOKK)]
    if (blokk === undefined) throw new Error('Fant ikke objektet i objektindeksen.')
    return blokk + BLOKKHODE + (nøkkel % PER_BLOKK) * INDEKSPOST
  }

  /**
   * Fargen til et symbol, i objekthodet og i indeksen. De to er ikke alltid
   * like i eldre filer (indeksen kan ha -1), så begge hentes fra et objekt
   * OCAD selv har skrevet når det finnes et.
   */
  const fargeFor = (sym: number): { hode: number; indeks: number } | undefined => {
    const mal = maler.get(sym)
    if (mal) {
      return {
        hode: fil.dv.getInt32(mal.objIndex.pos + H.farge, true),
        indeks: fil.dv.getInt16(oppføring(mal.objIndex._index) + I_FARGE, true),
      }
    }
    const farge = symboler.get(sym)?.colors?.[0]
    return farge === undefined ? undefined : { hode: farge, indeks: farge }
  }

  const skrivRamme = (ved: number, o: Skriveobjekt) => {
    // Klippene i en postring er vinkler, ikke steder: rammen er postens.
    const b = boksRundt(o.ekstrapunkter ? o.punkter.slice(0, 1) : o.punkter)
    const kant = symboler.get(o.sym)?.extent ?? 0
    const dv = fil.dv
    dv.setInt32(ved, (b.minX - kant) << 8, true)
    dv.setInt32(ved + 4, (b.minY - kant) << 8, true)
    dv.setInt32(ved + 8, (b.maxX + kant) << 8, true)
    dv.setInt32(ved + 12, (b.maxY + kant) << 8, true)
  }

  const slettetSett = new Set(utkast.slettet)
  for (const nøkkel of utkast.slettet) {
    if (!påNøkkel.has(nøkkel)) throw new Error('Et slettet objekt finnes ikke i kartfila.')
    fil.dv.setUint8(oppføring(nøkkel) + I_STATUS, STATUS_SLETTET)
  }

  for (const o of Object.values(utkast.endret)) {
    const før = påNøkkel.get(o.nøkkel)
    if (!før) throw new Error('Et endret objekt finnes ikke i kartfila.')
    if (slettetSett.has(o.nøkkel)) continue
    kontrollerObjekt(o)

    // Tekst og strenger ligger etter koordinatene, og følger med urørt —
    // bortsett fra det løypeskriveren gir nytt.
    const start = før.objIndex.pos + HODE + før.nItem * 8
    const del = (fra: number, enheter: number) =>
      fil.bytes.slice(start + fra * 8, start + (fra + enheter) * 8)
    const nObj = før.nObjectString ?? 0
    const gammelTekst = del(0, før.nText)
    const gammelStreng = del(før.nText, nObj)
    const db = del(før.nText + nObj, før.nDatabaseString ?? 0)
    const tekst = o.tekst !== undefined ? utf16Enheter(o.tekst) : gammelTekst
    const streng = o.objektstreng !== undefined ? utf16Enheter(o.objektstreng) : gammelStreng
    if (streng.length > 0 && H.nObjectString === undefined) {
      throw new Error('Objektstrenger finnes ikke i en fil fra før OCAD 12.')
    }
    const hale = new Uint8Array(tekst.length + streng.length + db.length)
    hale.set(tekst, 0)
    hale.set(streng, tekst.length)
    hale.set(db, tekst.length + streng.length)
    const halelengde = hale.length
    const lengde = HODE + o.punkter.length * 8 + halelengde
    const ved = oppføring(o.nøkkel)

    let pos = før.objIndex.pos
    if (lengde > før.objIndex.len) {
      pos = fil.reserver(lengde)
      fil.bytes.copyWithin(pos, før.objIndex.pos, før.objIndex.pos + HODE)
      fil.dv.setInt32(ved + I_POS, pos, true)
      fil.dv.setInt32(ved + I_LEN, lengde, true)
    } else {
      // Plassen objektet hadde, kan være større enn det som nå brukes.
      fil.bytes.fill(0, pos + HODE, pos + før.objIndex.len)
    }

    const dv = fil.dv
    dv.setInt32(pos + H_SYM, o.sym, true)
    dv.setUint8(pos + H_TYPE, o.type)
    // `utf16Enheter` skriver alltid UTF-16LE, som krever `H_UNICODE === 0` i OCAD.
    if (o.tekst !== undefined || o.objektstreng !== undefined) dv.setUint8(pos + H_UNICODE, 0)
    dv.setInt16(pos + H_ANG, o.ang, true)
    if (H.endret !== undefined) dv.setFloat64(pos + H.endret, nå, true)
    dv.setUint32(pos + H.antall, o.punkter.length, true)
    dv.setUint16(pos + H.nText, tekst.length / 8, true)
    if (H.nObjectString !== undefined) dv.setUint16(pos + H.nObjectString, streng.length / 8, true)
    // Slaget står som før: OCAD kjenner igjen en post på at det er 1.
    if (H.strengtype !== undefined && o.strengtype !== undefined) {
      dv.setUint8(pos + H.strengtype, o.strengtype)
    }
    skrivPunkter(dv, pos + HODE, o.punkter)
    fil.bytes.set(hale, pos + HODE + o.punkter.length * 8)
    if (o.status !== undefined) dv.setUint8(ved + I_STATUS, o.status)
    if (o.visning !== undefined) dv.setUint8(ved + I_VISNING, o.visning)

    skrivRamme(ved, o)
    dv.setInt32(ved + I_SYM, o.sym, true)
    dv.setUint8(ved + I_TYPE, o.type)
    if (o.sym !== før.sym) {
      const farge = fargeFor(o.sym)
      if (farge !== undefined) {
        dv.setInt32(pos + H.farge, farge.hode, true)
        dv.setInt16(ved + I_FARGE, farge.indeks, true)
      }
    }
  }

  // Nye objekter får plassene etter den siste som er brukt. Hull lenger foran
  // i indeksen røres ikke: OCAD kan ha grunner til å la dem stå.
  let neste = sisteBrukte(fil, blokker) + 1
  const etEksisterende = ocad.objects[0]
  const unicode = etEksisterende
    ? fil.dv.getUint8(etEksisterende.objIndex.pos + H_UNICODE)
    : 0
  const nyeNøkler = new Map<number, number>()

  for (const o of utkast.nye) {
    kontrollerObjekt(o)
    if (neste >= blokker.length * PER_BLOKK) {
      const ny = fil.reserver(BLOKKSTØRRELSE)
      fil.bytes.fill(0, ny, ny + BLOKKSTØRRELSE)
      const siste = blokker[blokker.length - 1]
      if (siste === undefined) throw new Error('Kartfila har ingen objektindeks.')
      fil.dv.setInt32(siste, ny, true)
      blokker.push(ny)
    }
    const nøkkel = neste++
    nyeNøkler.set(o.nøkkel, nøkkel)

    const tekst = o.tekst !== undefined ? utf16Enheter(o.tekst) : new Uint8Array(0)
    const streng =
      o.objektstreng !== undefined ? utf16Enheter(o.objektstreng) : new Uint8Array(0)
    if (streng.length > 0 && H.nObjectString === undefined) {
      throw new Error('Objektstrenger finnes ikke i en fil fra før OCAD 12.')
    }
    const lengde = HODE + o.punkter.length * 8 + tekst.length + streng.length
    const pos = fil.reserver(lengde)
    fil.bytes.fill(0, pos, pos + lengde)
    const mal = maler.get(o.sym)
    if (mal) fil.bytes.copyWithin(pos, mal.objIndex.pos, mal.objIndex.pos + HODE)

    const farge = fargeFor(o.sym) ?? { hode: 0, indeks: 0 }
    const dv = fil.dv
    dv.setInt32(pos + H_SYM, o.sym, true)
    dv.setUint8(pos + H_TYPE, o.type)
    // `utf16Enheter` skriver alltid UTF-16LE, som krever `H_UNICODE === 0` i OCAD.
    dv.setUint8(pos + H_UNICODE, tekst.length > 0 || streng.length > 0 ? 0 : unicode)
    dv.setInt16(pos + H_ANG, o.ang, true)
    dv.setInt32(pos + H.farge, farge.hode, true)
    if (!mal && H.serverId !== undefined) dv.setInt32(pos + H.serverId, -1, true)
    if (H.opprettet !== undefined) dv.setFloat64(pos + H.opprettet, nå, true)
    if (H.endret !== undefined) dv.setFloat64(pos + H.endret, nå, true)
    dv.setUint32(pos + H.antall, o.punkter.length, true)
    // Tekst og strenger: malen kan ha hatt dem, det nye objektet har ingen.
    fil.bytes.fill(0, pos + H.tekst[0], pos + H.tekst[1])
    dv.setUint16(pos + H.nText, tekst.length / 8, true)
    if (H.nObjectString !== undefined) dv.setUint16(pos + H.nObjectString, streng.length / 8, true)
    if (H.strengtype !== undefined && streng.length > 0) dv.setUint8(pos + H.strengtype, o.strengtype ?? 2)
    skrivPunkter(dv, pos + HODE, o.punkter)
    fil.bytes.set(tekst, pos + HODE + o.punkter.length * 8)
    fil.bytes.set(streng, pos + HODE + o.punkter.length * 8 + tekst.length)

    const ved = oppføring(nøkkel)
    fil.bytes.fill(0, ved, ved + INDEKSPOST)
    skrivRamme(ved, o)
    dv.setInt32(ved + I_POS, pos, true)
    dv.setInt32(ved + I_LEN, lengde, true)
    dv.setInt32(ved + I_SYM, o.sym, true)
    dv.setUint8(ved + I_TYPE, o.type)
    dv.setUint8(ved + I_STATUS, o.status ?? STATUS_VANLIG)
    const malVisning = mal ? dv.getUint8(oppføring(mal.objIndex._index) + I_VISNING) : 0
    dv.setUint8(ved + I_VISNING, o.visning ?? malVisning)
    dv.setInt16(ved + I_FARGE, farge.indeks, true)
  }

  const ut = fil.ferdig()
  await kontroller(ut, ocad, utkast, nyeNøkler)
  return { buffer: ut, nyeNøkler }
}

/**
 * Tekst som OCAD lagrer den: UTF-16, avsluttet med et nulltegn, i hele
 * enheter på åtte byte.
 */
function utf16Enheter(tekst: string): Uint8Array {
  const ut = new Uint8Array(Math.ceil((tekst.length * 2 + 2) / 8) * 8)
  const dv = new DataView(ut.buffer)
  for (let i = 0; i < tekst.length; i++) dv.setUint16(i * 2, tekst.charCodeAt(i), true)
  return ut
}

function skrivPunkter(dv: DataView, ved: number, punkter: Kartpunkt[]): void {
  punkter.forEach((p, i) => {
    dv.setInt32(ved + i * 8, (p.x << 8) | (p.xf & 0xff), true)
    dv.setInt32(ved + i * 8 + 4, (p.y << 8) | (p.yf & 0xff), true)
  })
}

function kontrollerObjekt(o: Skriveobjekt): void {
  const minst = o.type === FLATEOBJEKT ? 3 : o.type === LINJEOBJEKT ? 2 : 1
  if (o.punkter.length < minst) {
    throw new Error('Et objekt i utkastet har for få punkter til å kunne lagres.')
  }
  if (o.type === PUNKTOBJEKT && o.punkter.length !== 1 && !o.ekstrapunkter) {
    throw new Error('Et punktobjekt i utkastet har mer enn ett punkt.')
  }
  for (const p of o.punkter) {
    if (
      !Number.isInteger(p.x) ||
      !Number.isInteger(p.y) ||
      p.x > STØRSTE_KOORDINAT ||
      p.x < -STØRSTE_KOORDINAT - 1 ||
      p.y > STØRSTE_KOORDINAT ||
      p.y < -STØRSTE_KOORDINAT - 1
    ) {
      throw new Error('Et objekt i utkastet ligger utenfor det en OCAD-fil kan romme.')
    }
  }
}

/** Der indeksblokkene ligger i fila, i rekkefølge. */
function indeksblokker(ocad: LestFil, fil: Fil): number[] {
  const dv = fil.dv
  const blokker: number[] = []
  let peker = ocad.header.objectIndexBlock
  while (peker && peker + BLOKKSTØRRELSE <= fil.lengde) {
    blokker.push(peker)
    peker = dv.getInt32(peker, true)
    if (blokker.length > 65536) break
  }
  if (blokker.length === 0) throw new Error('Kartfila har ingen objektindeks.')
  return blokker
}

/** Den siste plassen i indeksen som peker på et objekt, eller -1. */
function sisteBrukte(fil: Fil, blokker: number[]): number {
  const dv = fil.dv
  for (let b = blokker.length - 1; b >= 0; b--) {
    for (let i = PER_BLOKK - 1; i >= 0; i--) {
      if (dv.getInt32(blokker[b]! + BLOKKHODE + i * INDEKSPOST + I_POS, true) !== 0) {
        return b * PER_BLOKK + i
      }
    }
  }
  return -1
}

/** OCAD lagrer tidspunkt som Delphi gjør: dager siden 30. desember 1899. */
function delphiDato(d: Date): number {
  return d.getTime() / 86_400_000 + 25_569
}

/**
 * Leser fila tilbake og ser at den inneholder det utkastet sier: de samme
 * objektene som før, uten de slettede, med de endrede og nye slik de ble bedt
 * om, og resten urørt.
 */
async function kontroller(
  ut: ArrayBuffer,
  før: LestFil,
  utkast: Skriveutkast,
  nyeNøkler: Map<number, number>,
): Promise<void> {
  const feil = (hva: string) =>
    new Error(`Kartfila kunne ikke skrives trygt (${hva}). Ingenting er lagret.`)

  const etter = (await lesOcadFil(ut)) as unknown as LestFil
  const lest = new Map(etter.objects.map((o) => [o.objIndex._index, o]))
  const slettet = new Set(utkast.slettet)

  const ventet = før.objects.length - utkast.slettet.length + utkast.nye.length
  if (etter.objects.length !== ventet) throw feil('antall objekter stemmer ikke')

  const likt = (o: LestObjekt | undefined, mål: Skriveobjekt) =>
    o !== undefined &&
    o.sym === mål.sym &&
    o.objType === mål.type &&
    o.ang === mål.ang &&
    o.coordinates.length === mål.punkter.length &&
    o.coordinates.every((c, i) => {
      const p = mål.punkter[i]!
      return c[0] === p.x && c[1] === p.y && c.xFlags === p.xf && c.yFlags === p.yf
    })

  for (const o of før.objects) {
    const nøkkel = o.objIndex._index
    const igjen = lest.get(nøkkel)
    if (slettet.has(nøkkel)) {
      if (igjen) throw feil('et slettet objekt står igjen')
      continue
    }
    const endret = utkast.endret[nøkkel]
    if (endret) {
      if (!likt(igjen, endret)) throw feil('et endret objekt kom ikke riktig ut')
      continue
    }
    const somFør =
      igjen !== undefined &&
      igjen.sym === o.sym &&
      igjen.objType === o.objType &&
      igjen.objIndex.pos === o.objIndex.pos &&
      igjen.coordinates.length === o.coordinates.length &&
      igjen.coordinates.every(
        (c, i) => c[0] === o.coordinates[i]![0] && c[1] === o.coordinates[i]![1],
      )
    if (!somFør) throw feil('et urørt objekt ble endret')
  }

  for (const o of utkast.nye) {
    if (!likt(lest.get(nyeNøkler.get(o.nøkkel) ?? -1), o)) {
      throw feil('et nytt objekt kom ikke riktig ut')
    }
  }
}
