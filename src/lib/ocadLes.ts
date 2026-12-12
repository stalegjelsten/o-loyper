import { Buffer as BufferPolyfill } from 'buffer'
import { readOcad } from 'ocad2geojson'
import TObject from 'ocad2geojson/src/ocad-reader/tobject'
import PointSymbol from 'ocad2geojson/src/ocad-reader/point-symbol'
import LineSymbol from 'ocad2geojson/src/ocad-reader/line-symbol'
import AreaSymbol from 'ocad2geojson/src/ocad-reader/area-symbol'
import TextSymbol from 'ocad2geojson/src/ocad-reader/text-symbol'
import { ocadVersjon } from './ocadVersjon'

/**
 * Den eldste OCAD-versjonen appen leser.
 *
 * ocad2geojson leser selv bare OCAD 10 og nyere. Men OCAD 9 og 10 har samme
 * filformat — objekter, symboler og parameterstrenger er bygget likt, bare
 * versjonsnummeret i filhodet skiller dem — så OCAD 9 kan leses med
 * strukturene for 10. Mange klubbkart ligger fortsatt i OCAD 9, fordi det var
 * den siste versjonen som var gratis å se i.
 *
 * Eldre filer (OCAD 8 og før) har et annet format, og avvises.
 */
export const ELDSTE_OCAD_VERSJON = 9

// Biblioteket velger klassen for objekter og symboler etter versjonsnummeret i
// filhodet, i hver sin tabell. Versjon 9 legges inn som et alias for 10.
for (const tabell of [TObject, PointSymbol, LineSymbol, AreaSymbol, TextSymbol]) {
  const t = tabell as unknown as Record<number, unknown>
  t[9] ??= t[10]
}

// ocad2geojson forutsetter Node-globalene Buffer og global. Finnes Buffer
// alt — i Node, under testene — brukes den: to ulike Buffer-klasser i samme
// kjøring gjenkjenner ikke hverandres objekter, og biblioteket ville trodd det
// fikk et filnavn.
const globals = globalThis as unknown as Record<string, unknown>
globals.Buffer ??= BufferPolyfill
globals.global ??= globalThis
const Buffer = globals.Buffer as typeof BufferPolyfill

/** Leser en OCAD-fil med ocad2geojson, også fra OCAD 9. */
export async function lesOcadFil(buffer: ArrayBuffer) {
  const versjon = ocadVersjon(buffer)
  if (versjon < ELDSTE_OCAD_VERSJON) {
    throw new Error(
      `Fila er lagret i OCAD-versjon ${versjon}, som er for gammel til å leses. ` +
        `Åpne den i OCAD og lagre den som OCAD ${ELDSTE_OCAD_VERSJON} eller nyere.`,
    )
  }
  const ocad = await readOcad(Buffer.from(buffer), {
    quietWarnings: true,
    // Bibliotekets egen sjekk slipper bare gjennom 10 og nyere.
    bypassVersionCheck: versjon === 9,
  })
  kobleStrengerTilObjekter(buffer, ocad.parameterStrings)
  fyllUtKoordinatsystem(ocad.parameterStrings)
  if (versjon >= 12) rettObjektstrenger(buffer, ocad.objects as unknown as Lestobjekt12[])
  rettTekster(buffer, ocad.objects as unknown as Lestobjekttekst[], versjon)
  return ocad
}

export interface Lestobjekttekst {
  nItem: number
  nText: number
  unicode?: boolean
  text?: string
  helTekst?: string
  objIndex: { pos: number }
}

/**
 * Teksten på tekstobjektene, slik den står i fila (`helTekst`), til tegneren.
 *
 * ocad2geojson kutter mellomrom, tabulatorer og linjeskift i begge ender av
 * teksten (`trim`). En tegnforklaring der hver linje begynner med en
 * tabulator, fikk da den første linja inntil venstre kant, oppå symbolet.
 * Her leses den på nytt der biblioteket leste den: etter objekthodet (40 byte
 * før OCAD 12, 56 fra 12) og koordinatene, med vognretur tatt bort. `text`
 * står som før, siden resten av appen sammenlikner den (koder, navn).
 */
export function rettTekster(buffer: ArrayBuffer, objekter: Lestobjekttekst[], versjon: number): void {
  const dv = new DataView(buffer)
  const hode = versjon >= 12 ? 56 : 40
  for (const o of objekter) {
    if (!o.nText || o.text === undefined) continue
    const start = o.objIndex.pos + hode + o.nItem * 8
    const bredde = o.unicode ? 1 : 2
    let tekst = ''
    for (let i = 0; i < o.nText * (o.unicode ? 2 : 4); i++) {
      const p = start + i * bredde
      if (p + bredde > dv.byteLength) break
      const c = o.unicode ? dv.getUint8(p) : dv.getUint16(p, true)
      if (!c) break
      if (c !== 13) tekst += String.fromCharCode(c)
    }
    // Leste vi noe annet enn biblioteket (utenom endene), er plassen feil.
    if (tekst !== o.text && tekst.trim() === o.text) o.helTekst = tekst
  }
}

/**
 * Leser parameterstrengene på nytt, med nummeret på objektet hver hører til
 * (`_obj`, 1-basert som i fila, 0 når den ikke hører til noe).
 *
 * I løypefiler fra OCAD 9 står postkoden og beskrivelsen ikke på objektet,
 * men i en streng som peker på det fra strengindeksen (se ocadCourse.ts).
 * ocad2geojson leser pekeren, men gir den ikke videre — og leser strengene
 * som UTF-8, mens OCAD før 12 skriver dem i Windows-1252, så «Løype» kom
 * ødelagt ut. Formen er ellers den samme som bibliotekets: `_first`,
 * `_pairs` og et felt per kode, med en liste når koden står flere ganger.
 */
export function kobleStrengerTilObjekter(buffer: ArrayBuffer, parameterStrings: unknown): void {
  const strenger = parameterStrings as Record<string, Record<string, unknown>[]> | undefined
  if (!strenger) return
  const lest = lesParameterstrenger(buffer)
  if (!lest) return
  for (const type of Object.keys(strenger)) delete strenger[type]
  for (const s of lest) {
    const liste = (strenger[String(s.type)] ??= [])
    liste.push({ ...strengverdier(s.tekst), _obj: s.obj })
  }
}

interface Lestobjekt12 {
  nItem: number
  nText: number
  nObjectString: number
  objectString?: string
  objIndex: { pos: number }
}

/**
 * Objektstrengen på objekter som også har tekst, som postnumrene i en
 * løypevisning (`9  d75`).
 *
 * ocad2geojson leser teksten fram til nulltegnet, men hopper ikke videre til
 * slutten av plassen teksten har, og leser så objektstrengen fra feil sted —
 * den kommer ut tom. Her leses den der den står: etter objekthodet (56 byte i
 * OCAD 12 og 2018), koordinatene og hele tekstplassen.
 */
function rettObjektstrenger(buffer: ArrayBuffer, objekter: Lestobjekt12[]): void {
  const dv = new DataView(buffer)
  for (const o of objekter) {
    if (!o.nText || !o.nObjectString) continue
    const start = o.objIndex.pos + 56 + o.nItem * 8 + o.nText * 8
    let tekst = ''
    for (let i = 0; i < o.nObjectString * 4; i++) {
      const p = start + i * 2
      if (p + 2 > dv.byteLength) break
      const c = dv.getUint16(p, true)
      if (!c) break
      tekst += String.fromCharCode(c)
    }
    o.objectString = tekst
  }
}

/** Én oppføring i strengindeksen, med der den ligger i fila. */
export interface Strengpost {
  /** Der oppføringen står i indeksen. */
  oppføring: number
  pos: number
  len: number
  type: number
  obj: number
  tekst: string
}

/** Tegnsettet parameterstrengene er skrevet i. */
export function strengkoding(versjon: number): 'utf-8' | 'windows-1252' {
  return versjon >= 12 ? 'utf-8' : 'windows-1252'
}

/** Alle parameterstrengene i fila, i den rekkefølgen de står i indeksen. */
export function lesParameterstrenger(buffer: ArrayBuffer): Strengpost[] | undefined {
  const dv = new DataView(buffer)
  if (dv.byteLength < 36) return undefined
  const dekoder = new TextDecoder(strengkoding(ocadVersjon(buffer)))
  const bytes = new Uint8Array(buffer)
  const ut: Strengpost[] = []
  let blokk = dv.getInt32(32, true)
  const sett = new Set<number>()
  while (blokk > 0 && blokk + 4 + 256 * 16 <= dv.byteLength && !sett.has(blokk)) {
    sett.add(blokk)
    for (let i = 0; i < 256; i++) {
      const oppføring = blokk + 4 + i * 16
      const pos = dv.getInt32(oppføring, true)
      const len = dv.getInt32(oppføring + 4, true)
      const type = dv.getInt32(oppføring + 8, true)
      if (type <= 0 || pos <= 0 || pos >= bytes.length) continue
      let slutt = pos
      while (slutt < bytes.length && bytes[slutt] !== 0) slutt++
      ut.push({
        oppføring,
        pos,
        len,
        type,
        obj: dv.getInt32(oppføring + 12, true),
        tekst: dekoder.decode(bytes.subarray(pos, slutt)),
      })
    }
    blokk = dv.getInt32(blokk, true)
  }
  return ut
}

/** En streng delt opp slik ocad2geojson gjør det. */
function strengverdier(tekst: string): Record<string, unknown> {
  const deler = tekst.split('\t')
  const verdier: Record<string, unknown> & { _pairs: { code: string; value: string }[] } = {
    _first: deler[0],
    _pairs: [],
  }
  for (const del of deler.slice(1)) {
    const code = del[0] as string
    const value = del.substring(1)
    const finnes = verdier[code]
    if (finnes === undefined) verdier[code] = value
    else if (Array.isArray(finnes)) finnes.push(value)
    else verdier[code] = [finnes, value]
    verdier._pairs.push({ code, value })
  }
  return verdier
}

/**
 * Fyller ut det som mangler i parameterstrengen for målestokk og
 * koordinatsystem (1039).
 *
 * En fil som aldri er georeferert — typisk en løypefil fra OCAD 9 — kan ha
 * strengen uten nullpunkt (x, y) og dreining (a). ocad2geojson gjør da hvert
 * punkt i kartet til `NaN`, og kartet kan ikke vises i det hele tatt. OCAD
 * selv regner manglende verdier som 0, og det gjør vi også. Det endrer bare
 * den innleste kopien, aldri fila.
 */
export function fyllUtKoordinatsystem(parameterStrings: unknown): void {
  const strenger = parameterStrings as Record<string, Record<string, unknown>[]> | undefined
  const par = strenger?.['1039']?.[0]
  if (!par) return
  for (const felt of ['x', 'y', 'a']) {
    if (!Number.isFinite(Number(par[felt]))) par[felt] = '0'
  }
  const m = Number(par.m)
  if (!Number.isFinite(m) || m <= 0) par.m = '15000'
}
