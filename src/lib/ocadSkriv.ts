import {
  BOX_KEYS,
  RETNING_PER_KODE,
  SYM_CONTROL,
  SYM_FINISH,
  SYM_START,
  er2004Nummerert,
  erOcad9Oppsett,
  parseOcadCourses,
  toIofRef,
  type OcadFileLike,
} from './ocadCourse'
import { lesOcad } from './courseFile'
import { filId } from './postid'
import { KOLONNE_NAVN, fra2004 } from './iof'
import type {
  DescriptionBox,
  DescriptionEntry,
  EventData,
  Postendring,
} from './types'

/**
 * Skriver feltrettelser inn i en OCAD-løypefil.
 *
 * Det finnes ingen OCAD-skriver å bruke, og å lage en ville vært et helt annet
 * prosjekt: filformatet er stort, og en løypefil inneholder alt fra symboldefinisjoner
 * til trykkoppsett. Men det trengs ikke. Det som skal endres, ligger på faste
 * plasser i fila, og resten kan bli liggende akkurat som det er — fila patches.
 *
 * Tre ting skrives:
 *
 *  - **Posisjonen.** Første koordinat i objektet, og det omsluttende rektangelet
 *    i objektindeksen, som må flytte seg like mye.
 *  - **Beskrivelsen.** Objektstrengen, som holder både postkode og kolonner.
 *  - **Postkoden.** Den står tre steder — i objektstrengen, i forbindelseslinjene
 *    mellom postene, og i hver løypes parameterstreng — og alle tre må stemme,
 *    ellers mister løypa posten.
 *
 * Til slutt leses den patchede fila tilbake og holdes opp mot det som var
 * meningen. Stemmer den ikke, kastes patchen. En løypefil som ser hel ut men
 * ikke er det, er verre enn ingen fil.
 */

/** Resultatet: fila som kan lastes ned, og det som ikke ble med. */
export interface OcadSkriving {
  buffer: ArrayBuffer
  merknader: string[]
  /**
   * Løypa slik den faktisk står i fila som ble skrevet. Leses ut av kontrollen,
   * som uansett må lese fila tilbake — se `kontroller` og lib/tilbakeskriving.ts.
   */
  event: EventData
}

/** Koordinatene i et OCAD 12/2018-objekt begynner her, etter objekthodet. */
const HODE = 56
/** Én oppføring i objektindeksen. */
const INDEKSPOST = 40
/** Oppføringer per indeksblokk. */
const PER_BLOKK = 256
/** Objektindeksen begynner med en peker til neste blokk. */
const BLOKKHODE = 4

/** Det minste vi trenger å vite om et objekt for å kunne patche det. */
interface Objekt {
  sym: number
  objectString?: string
  nItem: number
  nText: number
  nObjectString: number
  nDatabaseString: number
  coordinates: (number[] & { xFlags: number; yFlags: number })[]
  objIndex: { pos: number; len: number; _index: number }
}

interface OcadFil extends OcadFileLike {
  header: { version: number; objectIndexBlock: number; stringIndexBlock: number }
  objects: Objekt[]
}

/**
 * Løypeobjekt: en post, en start eller et mål. Disse har postkoden i feltet `a`
 * i objektstrengen, og er de eneste vi flytter på.
 */
const LØYPESYMBOLER = new Set([SYM_START, SYM_CONTROL, SYM_FINISH])

export async function skrivOcad(
  original: ArrayBuffer,
  endringer: Postendring[],
): Promise<OcadSkriving> {
  const ocad = await les(original)

  // Objektstrenger — der postkoder og beskrivelser bor — kom først i OCAD 12.
  // OCAD 9 har dem i parameterstrenger, og skrives av løypeskriveren.
  if (ocad.header.version < 12 && erOcad9Oppsett(ocad)) {
    const ut = await skrivMedLøypeskriveren(original, ocad, endringer)
    if (!ut) throw new Error('Rettelsene kan ikke skrives i løypefila.')
    return ut
  }
  // En post som flytter seg eller får ny kode, flytter nummer og strekk i
  // løypevisningene med seg. Det gjør løypeskriveren; patchen under rører
  // bare selve posten.
  if (ocad.header.version >= 12 && endringer.some((e) => e.posisjon || e.kode !== undefined)) {
    const ut = await skrivMedLøypeskriveren(original, ocad, endringer)
    if (ut) return ut
  }
  if (ocad.header.version < 12) {
    throw new Error(
      `Løypefila er lagret i OCAD-versjon ${ocad.header.version}. ` +
        'Rettelser kan bare skrives tilbake i filer fra OCAD 12 og nyere.',
    )
  }

  const før = parseOcadCourses(ocad)
  // Kolonnene må leses tilbake med samme norm som fila er nummerert etter.
  const er2004 = er2004Nummerert(ocad)
  const bytes = new Uint8Array(original.slice(0))
  const blokker = indeksblokker(ocad, bytes)
  const merknader: string[] = []
  const urørtePer = new Map<string, DescriptionBox[]>()
  const halen: Uint8Array[] = []
  let filslutt = bytes.length

  const { nyeKoder, avviste } = godkjenteKoder(ocad, endringer)
  merknader.push(...avviste)

  for (const endring of endringer) {
    const objekt = finnLøypeobjekt(ocad, endring.controlId)
    if (!objekt) {
      merknader.push(
        `Fant ingen post med koden ${endring.controlId} i løypefila. ` +
          'Rettelsen på den er ikke skrevet inn.',
      )
      continue
    }

    if (endring.posisjon) {
      flyttObjekt(bytes, blokker, objekt, endring.posisjon)
    }

    let streng = objekt.objectString ?? ''

    const nyKode = nyeKoder.get(endring.controlId)
    if (nyKode) streng = medNyKode(streng, endring.controlId, nyKode)

    if (endring.beskrivelse) {
      // Rettelsen bærer hele raden, også kolonnene ingen har rørt. De skal stå
      // som fila har dem, tegn for tegn — se `uendredeKolonner`.
      const uendret = uendredeKolonner(streng, endring.beskrivelse, er2004)
      const { felt, urørt } = ocadKolonner(
        endring.beskrivelse.filter((e) => !uendret.has(e.box)),
        er2004,
      )
      const behold = new Set(
        [...uendret, ...urørt].flatMap((box) =>
          BOX_KEYS.filter(([, b]) => b === box).map(([n]) => n),
        ),
      )
      streng = medNyeKolonner(streng, felt, behold)
      if (urørt.length > 0) urørtePer.set(endring.controlId, urørt)
      for (const box of urørt) {
        merknader.push(
          `Post ${endring.controlId}, kolonne ${box} ` +
            `(${KOLONNE_NAVN[box].toLowerCase()}): symbolet kan ikke skrives i ` +
            'OCAD-fila, så kolonnen står som før.',
        )
      }
    }

    if (streng !== (objekt.objectString ?? '')) {
      const plassert = skrivObjektstreng(bytes, objekt, streng)
      if (!plassert) {
        // For lang for plassen den har. Objektet skrives da på nytt bakerst i
        // fila, og indeksen får peke dit — slik OCAD selv vokser en fil.
        const kopi = objektMedStreng(bytes, objekt, streng)
        const start = filslutt + ((8 - (filslutt % 8)) % 8)
        halen.push(new Uint8Array(start - filslutt), kopi)
        settPosOgLen(bytes, blokker, objekt, start, kopi.length)
        filslutt = start + kopi.length
      }
    }
  }

  if (nyeKoder.size > 0) skrivKodeIStrenger(bytes, ocad, nyeKoder)

  const ut = slåSammen(bytes, halen)
  const event = await kontroller(ut, før, endringer, nyeKoder, urørtePer)
  return { buffer: ut, merknader, event }
}

/**
 * Hvilke kodeendringer som kan skrives, og hvorfor de andre ikke kan.
 *
 * Koden er postens navn i fila: løypene, strekkene og objektstrengen finner
 * posten på den. Derfor er det ikke den enkelte endringen som avgjør, men
 * kodesettet som helhet — to poster kan gjerne bytte koder med hverandre, mens
 * en post som tar en kode noen andre beholder, gjør fila tvetydig.
 *
 * Der det skjer, sier vi hvem som har koden. Det naturlige neste trekket er
 * nesten alltid å bytte kodene mellom de to postene, og det er lettere å foreslå
 * enn å gjette.
 */
function godkjenteKoder(
  ocad: OcadFil,
  endringer: Postendring[],
): { nyeKoder: Map<string, string>; avviste: string[] } {
  const ønsket = new Map<string, string>()
  const avviste: string[] = []

  for (const endring of endringer) {
    if (endring.kode === undefined || endring.kode === endring.controlId) continue
    if (!finnLøypeobjekt(ocad, endring.controlId)) continue

    // Koden står i tre uavhengige strenger, hver med sin faste plass i fila.
    // Blir den lengre eller kortere, må alle tre flyttes, og da er dette ikke
    // en patch lenger.
    if (endring.kode.length !== endring.controlId.length) {
      avviste.push(
        `Post ${endring.controlId}: den nye koden ${endring.kode} har ikke like ` +
          'mange tegn, og kan ikke skrives inn i en OCAD-fil uten å bygge om ' +
          'løypene. Koden står som før i fila.',
      )
      continue
    }
    ønsket.set(endring.controlId, endring.kode)
  }

  const alle = koderIFila(ocad)
  const nyeKoder = new Map(ønsket)

  for (const [gammel, ny] of ønsket) {
    // Den som holder koden nå, og som ikke selv er på vei bort fra den.
    const holder = [...alle].find((k) => k === ny && !ønsket.has(k))
    if (!holder) continue

    nyeKoder.delete(gammel)
    avviste.push(
      `Post ${gammel}: koden ${ny} er alt i bruk. Vil du at de to skal bytte, ` +
        `sett koden på post ${ny} til ${gammel} i samme slengen — da skrives ` +
        'begge. Slik det står nå, beholder posten koden sin i fila.',
    )
  }

  // Et bytte krever at begge sider er med. Faller den ene ut, må den andre óg,
  // ellers ender to poster med samme kode likevel. Det kan forplante seg gjennom
  // en kjede av bytter, så det gjentas til det står stille.
  for (let runde = 0; runde <= ønsket.size; runde++) {
    let falt = false
    for (const [gammel, ny] of [...nyeKoder]) {
      if (!alle.has(ny) || nyeKoder.has(ny)) continue
      nyeKoder.delete(gammel)
      avviste.push(
        `Post ${gammel}: koden ${ny} blir ikke ledig likevel, siden endringen ` +
          `på post ${ny} ikke kunne skrives. Koden står som før i fila.`,
      )
      falt = true
    }
    if (!falt) break
  }

  return { nyeKoder, avviste }
}

/** Postkodene fila har nå. */
function koderIFila(ocad: OcadFil): Set<string> {
  const ut = new Set<string>()
  for (const objekt of ocad.objects) {
    if (!LØYPESYMBOLER.has(objekt.sym)) continue
    const kode = kodenTil(objekt)
    if (kode) ut.add(kode)
  }
  return ut
}

async function les(buffer: ArrayBuffer): Promise<OcadFil> {
  return (await lesOcad(buffer)) as unknown as OcadFil
}

/** Postkoden i objektstrengen, feltet `a`. */
function kodenTil(objekt: Objekt): string | undefined {
  return felter(objekt.objectString ?? '').get('a')
}

function finnLøypeobjekt(ocad: OcadFil, kode: string): Objekt | undefined {
  return ocad.objects.find(
    (o) => LØYPESYMBOLER.has(o.sym) && kodenTil(o) === kode,
  )
}

/**
 * Feltene i en objektstreng. Første ledd før tabulatoren er ikke et felt, men
 * en ledetekst — på en post er den postnummeret og koden slått sammen.
 */
function felter(streng: string): Map<string, string> {
  const ut = new Map<string, string>()
  for (const del of streng.split('\t').slice(1)) {
    if (del && !ut.has(del[0])) ut.set(del[0], del.slice(1).trim())
  }
  return ut
}

/** Der oppføringen for et objekt ligger i fila. */
function indeksblokker(ocad: OcadFil, bytes: Uint8Array): number[] {
  const dv = visning(bytes)
  const blokker: number[] = []
  let peker = ocad.header.objectIndexBlock

  while (peker && peker + BLOKKHODE + PER_BLOKK * INDEKSPOST <= bytes.length) {
    blokker.push(peker)
    peker = dv.getInt32(peker, true)
    if (blokker.length > 4096) break
  }
  return blokker
}

function indeksOffset(blokker: number[], objekt: Objekt): number {
  const i = objekt.objIndex._index
  const blokk = blokker[Math.floor(i / PER_BLOKK)]
  if (blokk === undefined) {
    throw new Error('Fant ikke oppføringen i objektindeksen for et løypeobjekt.')
  }
  return blokk + BLOKKHODE + (i % PER_BLOKK) * INDEKSPOST
}

function visning(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

/**
 * Flytter posten.
 *
 * Bare første koordinat er postens sted. De øvrige koordinatene på et
 * løypeobjekt er små tall med flagg — de hører til hvordan ringen og
 * postnummeret tegnes, og ligger relativt til posten, så de skal bli med av seg
 * selv. Det omsluttende rektangelet i indeksen er derimot absolutt, og må
 * flyttes like mye: OCAD bruker det til å finne hva som ligger hvor.
 */
function flyttObjekt(
  bytes: Uint8Array,
  blokker: number[],
  objekt: Objekt,
  til: { x: number; y: number },
): void {
  const dv = visning(bytes)
  const nyX = Math.round(til.x * 100)
  const nyY = Math.round(til.y * 100)
  const første = objekt.coordinates[0]
  const dx = nyX - første[0]
  const dy = nyY - første[1]
  if (dx === 0 && dy === 0) return

  const koordinat = objekt.objIndex.pos + HODE
  dv.setInt32(koordinat, medFlagg(nyX, første.xFlags), true)
  dv.setInt32(koordinat + 4, medFlagg(nyY, første.yFlags), true)

  const rektangel = indeksOffset(blokker, objekt)
  for (const [avstand, delta] of [
    [0, dx],
    [4, dy],
    [8, dx],
    [12, dy],
  ] as const) {
    const rå = dv.getInt32(rektangel + avstand, true)
    dv.setInt32(rektangel + avstand, medFlagg((rå >> 8) + delta, rå & 0xff), true)
  }
}

/** OCAD legger åtte flaggbit nederst i hvert koordinattall. */
function medFlagg(hundredeler: number, flagg: number): number {
  return (hundredeler << 8) | flagg
}

/** Hvor objektstrengen ligger, og hvor mange byte det er satt av til den. */
function strengplass(objekt: Objekt): { offset: number; plass: number } {
  return {
    offset: objekt.objIndex.pos + HODE + (objekt.nItem + objekt.nText) * 8,
    plass: objekt.nObjectString * 8,
  }
}

/**
 * Skriver objektstrengen der den står. Returnerer false hvis den ikke er plass
 * til den — da må objektet flyttes, ikke presses inn.
 */
function skrivObjektstreng(
  bytes: Uint8Array,
  objekt: Objekt,
  streng: string,
): boolean {
  const { offset, plass } = strengplass(objekt)
  const kodet = tilUtf16(streng)
  // Det må være rom for avslutningstegnet også, ellers vet ingen hvor slutten er.
  if (kodet.length + 2 > plass) return false

  bytes.fill(0, offset, offset + plass)
  bytes.set(kodet, offset)
  return true
}

/** Objektet på nytt, med en objektstreng som ikke passet der den sto. */
function objektMedStreng(
  bytes: Uint8Array,
  objekt: Objekt,
  streng: string,
): Uint8Array {
  const kodet = tilUtf16(streng)
  const enheter = Math.ceil((kodet.length + 2) / 8)
  const foran = HODE + (objekt.nItem + objekt.nText) * 8
  const bak = objekt.nDatabaseString * 8

  const ny = new Uint8Array(foran + enheter * 8 + bak)
  ny.set(bytes.subarray(objekt.objIndex.pos, objekt.objIndex.pos + foran), 0)
  ny.set(kodet, foran)

  const { offset, plass } = strengplass(objekt)
  ny.set(bytes.subarray(offset + plass, offset + plass + bak), foran + enheter * 8)

  // Antallet strengenheter står i objekthodet, og er nå et annet.
  visning(ny).setUint16(50, enheter, true)
  return ny
}

function settPosOgLen(
  bytes: Uint8Array,
  blokker: number[],
  objekt: Objekt,
  pos: number,
  len: number,
): void {
  const dv = visning(bytes)
  const oppføring = indeksOffset(blokker, objekt)
  dv.setInt32(oppføring + 16, pos, true)
  dv.setInt32(oppføring + 20, len, true)
}

/**
 * OCAD 12 og 2018 lagrer objektstrenger som UTF-16, to byte per tegn, i blokker
 * på åtte byte.
 */
function tilUtf16(streng: string): Uint8Array {
  const ut = new Uint8Array(streng.length * 2)
  const dv = new DataView(ut.buffer)
  for (let i = 0; i < streng.length; i++) {
    dv.setUint16(i * 2, streng.charCodeAt(i), true)
  }
  return ut
}

function slåSammen(bytes: Uint8Array, halen: Uint8Array[]): ArrayBuffer {
  if (halen.length === 0) return bytes.buffer as ArrayBuffer

  const lengde = halen.reduce((sum, d) => sum + d.length, bytes.length)
  const ut = new Uint8Array(lengde)
  ut.set(bytes, 0)
  let peker = bytes.length
  for (const del of halen) {
    ut.set(del, peker)
    peker += del.length
  }
  return ut.buffer
}

/**
 * Objektstrengen med ny postkode.
 *
 * Koden står to steder i strengen: i ledeteksten, der den henger sammen med
 * postnummeret (`1031` er post nummer 10 med kode 31), og i feltet `a`.
 */
export function medNyKode(streng: string, gammel: string, ny: string): string {
  const deler = streng.split('\t')
  if (deler[0]?.endsWith(gammel)) {
    deler[0] = deler[0].slice(0, -gammel.length) + ny
  }
  for (let i = 1; i < deler.length; i++) {
    if (deler[i][0] === 'a' && deler[i].slice(1).trim() === gammel) {
      deler[i] = `a${ny}`
    }
  }
  return deler.join('\t')
}

/**
 * Objektstrengen med nye beskrivelseskolonner. Feltene vi ikke eier — postkoden,
 * merket for hva slags post det er, og alt annet OCAD har lagt der — beholder
 * både verdi og rekkefølge.
 */
export function medNyeKolonner(
  streng: string,
  felt: Map<string, string>,
  /** Kolonner som skal stå med det fila hadde, fordi de ikke kan skrives. */
  behold: Set<string>,
): string {
  const eide = new Set(BOX_KEYS.map(([nøkkel]) => nøkkel))
  const gamle = felter(streng)
  const deler = streng.split('\t')
  const ut = [deler[0]]

  for (const del of deler.slice(1)) {
    if (!del || eide.has(del[0])) continue
    ut.push(del)
  }
  for (const [nøkkel] of BOX_KEYS) {
    const verdi = behold.has(nøkkel) ? gamle.get(nøkkel) : felt.get(nøkkel)
    if (verdi) ut.push(`${nøkkel}${verdi}`)
  }
  return ut.join('\t')
}

/** Retningskoden OCAD bruker, den motsatte veien av lesingen. */
const KODE_PER_RETNING = new Map(
  Object.entries(RETNING_PER_KODE).map(([kode, retning]) => [retning, kode]),
)

/**
 * Kolonnene i raden som sier det samme som objektstrengen alt gjør.
 *
 * En rettelse kommer med hele beskrivelsesraden, ikke bare kolonnen som er
 * endret. Skrives alt på nytt, kodes også de urørte kolonnene om — og det er
 * ikke en rundtur uten tap. OCAD har fritekst i kolonnene, typisk et mål i F:
 * «2.5» for en skrent på to og en halv meter. Leseren tar det som det står,
 * men skriveren ser `tall.tall`, koder det som et symbolnummer og skriver
 * «2.005». Det leses tilbake som «2.5», så kontrollen etterpå er fornøyd,
 * mens fila OCAD åpner har fått et annet mål.
 *
 * Derfor holdes kolonnene som ikke er endret utenfor skrivingen helt: det som
 * ikke er rettet, passerer urørt.
 */
export function uendredeKolonner(
  objektstreng: string,
  rad: DescriptionEntry[],
  er2004 = false,
): Set<DescriptionBox> {
  const gamle = felter(objektstreng)
  const ut = new Set<DescriptionBox>()

  for (const [nøkkel, box] of BOX_KEYS) {
    const rå = gamle.get(nøkkel)
    const iRaden = rad.filter((e) => e.box === box)
    if (!rå || iRaden.length !== 1) continue

    const lest = lesKolonne(box, rå, er2004)
    const ny = iRaden[0]
    if (lest?.box === ny.box && lest.ref === ny.ref && !ny.text && !lest.text) {
      ut.add(box)
    }
  }
  return ut
}

/**
 * Beskrivelsesraden som OCAD-felt.
 *
 * OCAD skriver tre sifre etter punktumet og har bare plass til ett siffer på
 * symbolnummeret når symbolet også har en himmelretning. Prøven er den samme
 * som for Purple Pen: en kolonne skrives bare når appens egen leser leser
 * kandidaten tilbake til akkurat det den kom fra. Resten står urørt.
 */
export function ocadKolonner(
  rad: DescriptionEntry[],
  er2004 = false,
): {
  felt: Map<string, string>
  urørt: DescriptionBox[]
} {
  const nøkkelFor = new Map(BOX_KEYS.map(([nøkkel, box]) => [box, nøkkel]))
  const felt = new Map<string, string>()
  const urørt: DescriptionBox[] = []

  for (const entry of rad) {
    const nøkkel = nøkkelFor.get(entry.box)
    const kodet = nøkkel ? ocadRef(entry.ref) : null
    if (!nøkkel || !kodet || !lesesTilbake(entry, nøkkel, kodet, er2004)) {
      urørt.push(entry.box)
      continue
    }
    felt.set(nøkkel, kodet)
  }

  return { felt, urørt: [...new Set(urørt)].sort() }
}

/** Én IOF-referanse som OCADs tresifrede form, eller null om den ikke går. */
function ocadRef(ref: string): string | null {
  const m = /^(\d+)\.(\d+)([NSEW]{1,2})?$/.exec(ref.trim())
  if (!m) return null
  const [, gruppe, nummer, retning] = m

  if (!retning) return `${gruppe}.0${nummer.padStart(2, '0')}`

  const kode = KODE_PER_RETNING.get(retning)
  // Med retning er det bare ett siffer igjen til symbolnummeret.
  if (!kode || Number(nummer) > 9) return null
  return `${gruppe}.${Number(nummer)}${kode}`
}

/**
 * Om appens egen leser gir tilbake den kolonnen vi mente å skrive. Både
 * OCAD-kodingen og løftet til 2024-normen må gå rundt uten å endre noe.
 */
function lesesTilbake(
  entry: DescriptionEntry,
  nøkkel: string,
  kodet: string,
  er2004: boolean,
): boolean {
  const box = BOX_KEYS.find(([n]) => n === nøkkel)?.[1]
  if (!box) return false
  const lest = lesKolonne(box, kodet, er2004)
  return lest?.box === entry.box && lest.ref === entry.ref && !entry.text
}

/**
 * Én kolonne slik appen leser den fra fila: OCADs tresifrede kode, løftet til
 * 2024-normen bare når fila er nummerert etter 2004. Samme vei som
 * `parseOcadCourses` går, se `er2004Nummerert`.
 */
function lesKolonne(box: DescriptionBox, rå: string, er2004: boolean): DescriptionEntry | undefined {
  const lest = toIofRef(box, rå)
  return er2004 ? fra2004([lest])[0] : lest
}

/**
 * Skriver den nye postkoden alle de andre stedene den står: i forbindelseslinjene
 * mellom postene, og i hver løypes parameterstreng. Begge er tekst med fast
 * plass i fila, og en kode med like mange tegn kan skrives rett over.
 */
function skrivKodeIStrenger(
  bytes: Uint8Array,
  ocad: OcadFil,
  nyeKoder: Map<string, string>,
): void {
  /**
   * Alle koder byttes i samme gjennomgang, mot strengen slik den var. To poster
   * som bytter koder med hverandre ville ellers overskrevet hverandre: den andre
   * omgangen ville lest den første sitt resultat som en gammel kode.
   */
  const byttet = (deler: string[], koder: string) => {
    let endret = false
    for (let i = 1; i < deler.length; i++) {
      const felt = deler[i][0]
      const ny = nyeKoder.get(deler[i].slice(1).trim())
      if (koder.includes(felt) && ny !== undefined) {
        deler[i] = `${felt}${ny}`
        endret = true
      }
    }
    return endret
  }

  // Forbindelseslinjene mellom postene peker på kodene med `f` og `t`.
  for (const objekt of ocad.objects) {
    const streng = objekt.objectString
    if (!streng || LØYPESYMBOLER.has(objekt.sym)) continue

    const deler = streng.split('\t')
    if (byttet(deler, 'ft')) skrivObjektstreng(bytes, objekt, deler.join('\t'))
  }

  // Løypene selv: start, poster og mål, i den rekkefølgen de skal løpes.
  for (const { pos, plass } of parameterstrenger(bytes, ocad, 2)) {
    const deler = lesTekst(bytes, pos, plass).split('\t')
    if (!byttet(deler, 'scf')) continue

    const kodet = new TextEncoder().encode(deler.join('\t'))
    if (kodet.length + 1 > plass) continue
    bytes.fill(0, pos, pos + plass)
    bytes.set(kodet, pos)
  }
}

/** Parameterstrengene av en type, med plassen de har i fila. */
function parameterstrenger(
  bytes: Uint8Array,
  ocad: OcadFil,
  recType: number,
): { pos: number; plass: number }[] {
  const dv = visning(bytes)
  const ut: { pos: number; plass: number }[] = []
  const besøkt = new Set<number>()
  let blokk = ocad.header.stringIndexBlock

  while (blokk > 0 && blokk + BLOKKHODE + PER_BLOKK * 16 <= bytes.length && !besøkt.has(blokk)) {
    besøkt.add(blokk)
    for (let i = 0; i < PER_BLOKK; i++) {
      const oppføring = blokk + BLOKKHODE + i * 16
      const pos = dv.getInt32(oppføring, true)
      const plass = dv.getInt32(oppføring + 4, true)
      if (dv.getInt32(oppføring + 8, true) === recType && pos > 0 && plass > 0 && pos + plass <= bytes.length) {
        ut.push({ pos, plass })
      }
    }
    blokk = dv.getInt32(blokk, true)
    if (ut.length > 100000) break
  }
  return ut
}

/** Parameterstrenger er UTF-8 og slutter ved første nulltegn. */
function lesTekst(bytes: Uint8Array, pos: number, plass: number): string {
  const grense = Math.min(bytes.length, pos + plass)
  let slutt = pos
  while (slutt < grense && bytes[slutt] !== 0) slutt++
  return new TextDecoder().decode(bytes.subarray(pos, slutt))
}

/**
 * Leser den patchede fila tilbake og holder den opp mot det som var meningen.
 *
 * Dette er sperren som gjør patching forsvarlig. En fil vi ikke kjenner igjen
 * skal ikke ut til løypeleggeren, uansett hvor nær den ser ut til å være.
 */
async function kontroller(
  patchet: ArrayBuffer,
  før: EventData,
  endringer: Postendring[],
  nyeKoder: Map<string, string>,
  urørtePer: Map<string, DescriptionBox[]>,
): Promise<EventData> {
  const etter = parseOcadCourses(await les(patchet))
  const avvik: string[] = []
  const kode = (id: string) => nyeKoder.get(id) ?? id

  if (før.controls.length !== etter.controls.length) {
    avvik.push(
      `antall poster gikk fra ${før.controls.length} til ${etter.controls.length}`,
    )
  }

  // Prøven regnes i filas eget id-rom — postkoden. Det er den `Postendring`
  // bruker, den fila selv bruker, og den som skal stå i et avvik den som må
  // rette noe for hånd skal lese.
  const etterPerId = new Map(etter.controls.map((c) => [filId(c.id), c]))
  const endretPerId = new Map(endringer.map((e) => [e.controlId, e]))
  const står = (id: string, box: DescriptionBox) =>
    (urørtePer.get(id) ?? []).includes(box)

  for (const gammel of før.controls) {
    const id = filId(gammel.id)
    const ny = etterPerId.get(kode(id))
    if (!ny) {
      avvik.push(`post ${id} ble borte`)
      continue
    }
    const endring = endretPerId.get(id)

    const ventet = endring?.posisjon ?? gammel
    // En hundredels millimeter er oppløsningen fila har.
    if (Math.abs(ny.x - ventet.x) > 0.011 || Math.abs(ny.y - ventet.y) > 0.011) {
      avvik.push(
        `post ${id} havnet i ${ny.x},${ny.y} og ikke i ${ventet.x},${ventet.y}`,
      )
    }

    const ventetRad = new Map(
      (endring?.beskrivelse ?? gammel.descriptions)
        .filter((e) => !står(id, e.box))
        .map((e) => [e.box, e.ref]),
    )
    for (const e of gammel.descriptions) {
      if (står(id, e.box)) ventetRad.set(e.box, e.ref)
    }
    for (const [box, ref] of ventetRad) {
      const fikk = ny.descriptions.find((d) => d.box === box)
      if (fikk?.ref !== ref) {
        avvik.push(
          `post ${id}, kolonne ${box}: fikk ${fikk?.ref ?? 'ingenting'} og ikke ${ref}`,
        )
      }
    }
    for (const d of ny.descriptions) {
      if (!ventetRad.has(d.box)) {
        avvik.push(`post ${id} fikk en kolonne ${d.box} som ikke skulle stå der`)
      }
    }
  }

  // Løypene skal ha de samme postene, i samme rekkefølge, med nye koder der de
  // er byttet. Blir en post borte her, er koden skrevet et sted for lite.
  const etterPerNavn = new Map(etter.courses.map((c) => [c.name, c]))
  for (const gammel of før.courses) {
    const ny = etterPerNavn.get(gammel.name)
    if (!ny) {
      avvik.push(`løypa ${gammel.name} ble borte`)
      continue
    }
    const ventet = gammel.controlIds.map((cid) => kode(filId(cid))).join()
    const fikk = ny.controlIds.map(filId).join()
    if (ventet !== fikk) {
      avvik.push(`løypa ${gammel.name} fikk andre poster: ${fikk}`)
    }
  }

  // Strekkene peker på postkodene, og er den prøven som avslører en kode som er
  // skrevet ett sted for lite: da mister linja posten sin.
  const strekk = (ev: EventData, navn = (id: string) => kode(filId(id))) =>
    (ev.legs ?? [])
      .map(
        (l) =>
          `${navn(l.fromId)}>${navn(l.toId)}:${l.bends.length}:${l.merking}`,
      )
      .sort()
  const førStrekk = strekk(før)
  const etterStrekk = strekk(etter, filId)
  const mangler = førStrekk.filter((s) => !etterStrekk.includes(s))
  const nye = etterStrekk.filter((s) => !førStrekk.includes(s))
  if (mangler.length > 0 || nye.length > 0) {
    avvik.push(
      `strekkene ble ikke de samme: mangler ${mangler.slice(0, 3).join(' ') || 'ingen'}` +
        `, nye ${nye.slice(0, 3).join(' ') || 'ingen'}`,
    )
  }

  if (avvik.length > 0) {
    throw new Error(
      'Løypefila ble ikke som ventet, og er derfor ikke skrevet: ' +
        `${avvik.slice(0, 6).join('; ')}.`,
    )
  }

  return etter
}

/**
 * Feltrettelsene lagt på løypene slik de står i fila, og skrevet av
 * løypeskriveren (ocadLoypeSkriv.ts), som også gjør kontrollen. Null når
 * fila har noe løypeskriveren ikke tar (som en kartbytteplass).
 */
async function skrivMedLøypeskriveren(
  original: ArrayBuffer,
  ocad: OcadFil,
  endringer: Postendring[],
): Promise<OcadSkriving | null> {
  const før = parseOcadCourses(ocad)
  const merknader: string[] = []
  const rettet = new Set<string>()
  const controls = før.controls.map((c) => {
    const e = endringer.find((x) => x.controlId === filId(c.id))
    if (!e) return c
    rettet.add(e.controlId)
    return {
      ...c,
      ...(e.posisjon ? { x: e.posisjon.x, y: e.posisjon.y } : {}),
      ...(e.kode !== undefined && c.kind === 'normal' ? { code: e.kode } : {}),
      ...(e.beskrivelse ? { descriptions: e.beskrivelse } : {}),
    }
  })
  for (const e of endringer) {
    if (!rettet.has(e.controlId)) {
      merknader.push(
        `Fant ingen post med koden ${e.controlId} i løypefila. Rettelsen på den er ikke skrevet inn.`,
      )
    }
  }
  const { skrivLøyperOcad } = await import('./ocadLoypeSkriv')
  const { hvorforIkkeOcad9 } = await import('./ocadSkrivbar')
  // Like koder tas av den vanlige veien, som sier hvem som har koden.
  if (hvorforIkkeOcad9(før, { ...før, controls })) return null
  const ut = await skrivLøyperOcad(original, { ...før, controls })
  return { buffer: ut.buffer, merknader: [...merknader, ...ut.merknader], event: ut.event }
}
