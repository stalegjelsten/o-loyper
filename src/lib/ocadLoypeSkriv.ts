import { fra2004, til2004 } from './iof'
import { banelengde, utsnitt } from './legs'
import {
  BOX_KEYS,
  NUMMERMIDT,
  er2004Nummerert,
  erOcad9Oppsett,
  medObjektstrenger,
  parseOcadCourses,
  toIofRef,
  type OcadFileLike,
} from './ocadCourse'
import { skrivObjekter, type Skriveobjekt, type Skriveutkast } from './ocadKartSkriv'
import { medNyKode, medNyeKolonner, ocadKolonner, uendredeKolonner } from './ocadSkriv'
import { lesOcadFil, lesParameterstrenger, strengkoding, type Strengpost } from './ocadLes'
import { ocadVersjon } from './ocadVersjon'
import { filId } from './postid'
import { hvorforIkkeOcad9 } from './ocadSkrivbar'
import type { Control, Course, DescriptionBox, DescriptionEntry, EventData, Leg, Punkt } from './types'

export { hvorforIkkeOcad9 }

/**
 * Skriver løypene tilbake i en OCAD-løypefil fra OCAD 9.
 *
 * Fila bygges ikke på nytt: det som er endret, patches inn, som
 * feltrettelsene i ocadSkriv.ts og kartendringene i ocadKartSkriv.ts. Hvordan
 * OCAD 9 lagrer løypene, står i docs/ocad9-loypefil.md. Kort sagt:
 *
 *  - Postene er objekter (701, 702, 706), og koden og beskrivelsen står i en
 *    parameterstreng av type 1 som peker på objektet. Klipp i ringen er
 *    ekstra koordinater på objektet.
 *  - Løypene er strenger av type 2 med kodene i rekkefølge, klassene type 3.
 *  - En løype kan ha en lagret visning: forbindelseslinjene (704) og numrene
 *    (703) som skjulte objekter, hver med en streng av type 7. Det er der
 *    knekk, klipp i strekket og flyttede nummer står. Uten visning tegner
 *    OCAD løypa selv.
 *
 * En løype som er endret, får visningen sin slettet. Trenger den en (knekk,
 * klipp eller flyttet nummer), skrives en ny, hel visning; ellers lar vi OCAD
 * tegne den. Til slutt leses fila tilbake og holdes opp mot utkastet: stemmer
 * den ikke, kastes den.
 */

export interface Løypeskriving {
  buffer: ArrayBuffer
  merknader: string[]
  /** Løypene slik de leses fra den nye fila. */
  event: EventData
  /** Id-en hver post i utkastet har i den nye fila. */
  nyId: Map<string, string>
}

// --- Fila --------------------------------------------------------------------

interface LestObjekt {
  sym: number
  objType: number
  ang: number
  text?: string
  coordinates: (number[] & { xFlags: number; yFlags: number })[]
  objIndex: { _index: number; viewType: number; status: number }
}

interface LestSymbol {
  symNum: number
  type?: number
  csMode?: number
  csObjType?: number
  extent?: number
  fontSize?: number
  elements?: { type: number; diameter: number; coords: number[][] }[]
}

interface LestFil extends OcadFileLike {
  objects: LestObjekt[]
  symbols: LestSymbol[]
}

async function les(buffer: ArrayBuffer): Promise<LestFil> {
  return (await lesOcadFil(buffer)) as unknown as LestFil
}

/** OCAD-koordinater er hundredels millimeter, med åtte flaggbit under. */
function hundredeler(mm: number): number {
  return Math.round(mm * 100)
}

function kartpunkt(p: Punkt): { x: number; y: number; xf: number; yf: number } {
  return { x: hundredeler(p.x), y: hundredeler(p.y), xf: 0, yf: 0 }
}

/** Et helt 32-biters tall som koordinat: verdien og flaggene for seg. */
function råpunkt(x: number, y: number): { x: number; y: number; xf: number; yf: number } {
  return { x: x >> 8, y: y >> 8, xf: x & 0xff, yf: y & 0xff }
}

/** Klippene i ringen som koordinater, som OCAD 9 lagrer dem. */
function ringklippPunkter(c: Control) {
  return (c.ringklipp ?? []).map((k) => {
    let fra = k.fra
    let til = k.til
    // OCAD holder klippet innenfor én runde, og lar heller starten gå under null.
    while (til > 360) {
      fra -= 360
      til -= 360
    }
    return råpunkt(Math.round(fra * 10), Math.round(til * 10))
  })
}

// --- Strengene ---------------------------------------------------------------

/**
 * Endringene i strengindeksen. Strengene skrives etter objektene, når de nye
 * objektene har fått plassen sin i indeksen.
 */
export interface Strengendringer {
  endre: Map<Strengpost, string>
  slett: Set<Strengpost>
  nye: { type: number; obj: number; tekst: string }[]
}

const PER_BLOKK = 256
const STRENGPOST = 16
const BLOKKSTØRRELSE = 4 + PER_BLOKK * STRENGPOST

function kod(tekst: string, versjon: number): Uint8Array {
  if (strengkoding(versjon) === 'utf-8') return new TextEncoder().encode(tekst)
  // Windows-1252 er Latin-1 for alt som betyr noe her (æ, ø, å, é …).
  const ut = new Uint8Array(tekst.length)
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst.charCodeAt(i)
    ut[i] = c < 256 ? c : 0x3f
  }
  return ut
}

export function skrivStrenger(original: ArrayBuffer, e: Strengendringer): ArrayBuffer {
  const versjon = ocadVersjon(original)
  let bytes = new Uint8Array(original.byteLength + 64 * 1024)
  bytes.set(new Uint8Array(original))
  let lengde = original.byteLength
  const dv = () => new DataView(bytes.buffer)
  const reserver = (antall: number) => {
    const start = lengde + ((8 - (lengde % 8)) % 8)
    if (start + antall > bytes.length) {
      const større = new Uint8Array(Math.max(start + antall, bytes.length * 2))
      større.set(bytes)
      bytes = større
    }
    lengde = start + antall
    return start
  }
  /** Teksten der den står, eller bakerst i fila når den ikke får plass. */
  const plasser = (oppføring: number, tekst: string) => {
    const kodet = kod(tekst, versjon)
    let pos = dv().getInt32(oppføring, true)
    let len = dv().getInt32(oppføring + 4, true)
    if (pos <= 0 || kodet.length + 1 > len) {
      len = Math.ceil((kodet.length + 1) / 64) * 64
      pos = reserver(len)
      dv().setInt32(oppføring, pos, true)
      dv().setInt32(oppføring + 4, len, true)
    }
    bytes.fill(0, pos, pos + len)
    bytes.set(kodet, pos)
  }

  for (const s of e.slett) dv().setInt32(s.oppføring + 8, 0, true)
  for (const [s, tekst] of e.endre) plasser(s.oppføring, tekst)

  // Nye strenger i ledige plasser i indeksen, og ellers i en ny blokk.
  const blokker: number[] = []
  let blokk = dv().getInt32(32, true)
  while (blokk > 0 && !blokker.includes(blokk)) {
    blokker.push(blokk)
    blokk = dv().getInt32(blokk, true)
  }
  const ledige: number[] = []
  for (const b of blokker) {
    for (let i = 0; i < PER_BLOKK; i++) {
      const o = b + 4 + i * STRENGPOST
      if (dv().getInt32(o, true) === 0 && dv().getInt32(o + 8, true) === 0) ledige.push(o)
    }
  }
  for (const ny of e.nye) {
    let o = ledige.shift()
    if (o === undefined) {
      const b = reserver(BLOKKSTØRRELSE)
      bytes.fill(0, b, b + BLOKKSTØRRELSE)
      const siste = blokker[blokker.length - 1]
      if (siste === undefined) dv().setInt32(32, b, true)
      else dv().setInt32(siste, b, true)
      blokker.push(b)
      for (let i = 1; i < PER_BLOKK; i++) ledige.push(b + 4 + i * STRENGPOST)
      o = b + 4
    }
    dv().setInt32(o, 0, true)
    dv().setInt32(o + 4, 0, true)
    plasser(o, ny.tekst)
    dv().setInt32(o + 8, ny.type, true)
    dv().setInt32(o + 12, ny.obj, true)
  }
  return bytes.slice(0, lengde).buffer
}

/** Feltene i en streng: ledeteksten og kode–verdi-parene, i rekkefølge. */
function deler(tekst: string): { først: string; felt: [string, string][] } {
  const [først = '', ...resten] = tekst.split('\t')
  return { først, felt: resten.map((d) => [d.slice(0, 1), d.slice(1)]) }
}

function sammen(først: string, felt: [string, string][]): string {
  return [først, ...felt.map(([k, v]) => `${k}${v}`)].join('\t')
}

// --- Beskrivelsen ------------------------------------------------------------

/**
 * Beskrivelsesraden som felt i strengen, slik OCAD 9 har dem: 2004-normen,
 * symbolnummeret som det er (`1.10`, ikke `1.010`). En kolonne som ikke kan
 * skrives (fritekst, himmelretning, et symbol 2004 ikke har), står som før.
 */
function ocad9Kolonner(
  rad: DescriptionEntry[],
  gamle: Map<string, string>,
): { felt: [string, string][]; urørt: DescriptionBox[] } {
  const { entries, urørt } = til2004(rad)
  const ikke = new Set<DescriptionBox>(urørt)
  const per = new Map<DescriptionBox, string>()
  for (const e of entries) {
    if (e.text || !/^\d+\.\d+$/.test(e.ref)) ikke.add(e.box)
    else per.set(e.box, e.ref)
  }
  // Rundturen: det som skrives, skal leses tilbake til raden.
  const lest = fra2004([...per].map(([box, ref]) => toIofRef(box, ref)))
  for (const e of lest) {
    const mål = rad.find((r) => r.box === e.box)
    if (!mål || mål.ref !== e.ref || mål.text) {
      ikke.add(e.box)
      per.delete(e.box)
    }
  }
  const felt: [string, string][] = []
  for (const [nøkkel, box] of BOX_KEYS) {
    const verdi = ikke.has(box) ? gamle.get(nøkkel) : per.get(box)
    if (verdi) felt.push([nøkkel, verdi])
  }
  return { felt, urørt: [...ikke].sort() }
}

// --- Visningene --------------------------------------------------------------

/** Hvor langt forbindelseslinja holder seg unna start, post og mål, i mm. */
function radier(symboler: LestSymbol[]): Record<string, number> {
  const r = (csObjType: number, standard: number) => {
    const s = symboler.find((x) => x.csMode === 1 && x.csObjType === csObjType && x.type === 1)
    let størst = 0
    for (const e of s?.elements ?? []) {
      if (e.diameter) størst = Math.max(størst, e.diameter / 2)
      for (const [x = 0, y = 0] of e.coords ?? []) størst = Math.max(størst, Math.hypot(x, y))
    }
    return størst > 0 ? størst / 100 : standard
  }
  return { start: r(0, 4), normal: r(1, 3), finish: r(2, 3.5) }
}

/**
 * Høyden på rammen rundt et postnummer, i mm: fra et nummer OCAD har skrevet,
 * eller fra skriftstørrelsen (tideler av punkter, Arial: 1,236 ganger).
 */
function nummerhøyde(fil: LestFil, sym: number): number {
  for (const o of fil.objects) {
    if (o.sym !== sym || o.coordinates.length < 5) continue
    const ys = o.coordinates.slice(1).map((c) => c[1]!)
    return (Math.max(...ys) - Math.min(...ys)) / 100
  }
  const s = fil.symbols.find((x) => x.symNum === sym)
  return s?.fontSize ? (s.fontSize / 10) * (25.4 / 72) * 1.236 : 6
}

/** Rammen OCAD legger rundt et nummer med midten i `midt`. */
function nummerpunkter(midt: Punkt, tekst: string, høyde: number) {
  const bredde = 0.45 * høyde * tekst.length
  const anker = { x: midt.x - bredde / 2, y: midt.y - NUMMERMIDT * høyde }
  const bunn = anker.y - 0.172 * høyde
  return [
    anker,
    { x: anker.x, y: bunn },
    { x: anker.x + bredde, y: bunn },
    { x: anker.x + bredde, y: bunn + høyde },
    { x: anker.x, y: bunn + høyde },
  ].map(kartpunkt)
}

/**
 * Hvor OCAD-skriveren legger et nummer som ikke er flyttet for hånd: utenfor
 * ringen, i retningen lengst unna strekkene inn og ut.
 */
function nummerAuto(post: Punkt, naboer: Punkt[], radius: number, høyde: number): Punkt {
  const retninger = naboer
    .filter((n) => n.x !== post.x || n.y !== post.y)
    .map((n) => Math.atan2(n.y - post.y, n.x - post.x))
  let beste = Math.PI / 4
  let størst = -1
  for (let i = 0; i < 24; i++) {
    const v = (i / 24) * 2 * Math.PI
    const minst = Math.min(
      Math.PI,
      ...retninger.map((r) => {
        const d = Math.abs(((v - r + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
        return d
      }),
    )
    if (minst > størst + 1e-9) {
      størst = minst
      beste = v
    }
  }
  const avstand = radius + 0.55 * høyde
  return { x: post.x + Math.cos(beste) * avstand, y: post.y + Math.sin(beste) * avstand }
}

function forkort(fra: Punkt, mot: Punkt, avstand: number): Punkt {
  const l = Math.hypot(mot.x - fra.x, mot.y - fra.y)
  if (l === 0) return fra
  return { x: fra.x + ((mot.x - fra.x) / l) * avstand, y: fra.y + ((mot.y - fra.y) / l) * avstand }
}

/**
 * Forbindelseslinja som én eller flere biter: fra kanten av den ene ringen til
 * kanten av den andre, gjennom knekkene, med klippene tatt ut. Klippene er
 * målt fra sentrum av posten det går fra, som i `Leg.klipp`.
 */
function strekkbiter(a: Punkt, b: Punkt, ra: number, rb: number, leg?: Leg): Punkt[][] {
  const bends = leg?.bends ?? []
  const linje = [
    forkort(a, bends[0] ?? b, ra),
    ...bends,
    forkort(b, bends[bends.length - 1] ?? a, rb),
  ]
  const lengde = banelengde(linje)
  if (lengde <= 0.01) return []
  const biter: Punkt[][] = []
  let fra = 0
  for (const k of [...(leg?.klipp ?? [])].sort((x, y) => x.fra - y.fra)) {
    const start = Math.max(fra, k.fra - ra)
    const slutt = Math.min(lengde, k.fra + k.lengde - ra)
    if (slutt <= start) continue
    if (start - fra > 0.01) biter.push(utsnitt(linje, fra, start))
    fra = slutt
  }
  if (lengde - fra > 0.01) biter.push(fra === 0 ? linje : utsnitt(linje, fra, lengde))
  return biter
}

// --- Skrivingen --------------------------------------------------------------

/** Symbolene løypevisningen tegnes med: OCAD 9 og OCAD 12 nummererer ulikt. */
function visningssymboler(ny: boolean) {
  return ny
    ? { linje: 705000, nummer: 704000, kode: 704001 }
    : { linje: 704000, nummer: 703000, kode: undefined }
}

/** Ledeteksten foran koden i objektstrengen til en post i OCAD 12: `1031`. */
const LEDD: Record<string, string> = { start: '00', normal: '10', finish: '30' }

/**
 * Skriver utkastet inn i en kopi av OCAD-fila, fra OCAD 9 eller OCAD 12/2018.
 * Kaster når det ikke går (`hvorforIkkeOcad9`), eller når fila ikke leses
 * tilbake som utkastet.
 */
export async function skrivLøyperOcad(
  original: ArrayBuffer,
  etter: EventData,
): Promise<Løypeskriving> {
  const versjon = ocadVersjon(original)
  const ny = versjon >= 12
  const rå = await les(original)
  if (!ny && !erOcad9Oppsett(rå)) {
    throw new Error('Løypefila er ikke lagret slik OCAD 9 lagrer løyper.')
  }
  const fil = (ny ? rå : medObjektstrenger(rå)) as LestFil
  const før = parseOcadCourses(rå)
  const grunn = hvorforIkkeOcad9(før, etter)
  if (grunn) throw new Error(`Løypene kan ikke skrives i OCAD-fila: ${grunn}.`)
  const er2004 = ny && er2004Nummerert(rå)

  const merknader: string[] = []
  const strenger = lesParameterstrenger(original) ?? []
  const strengPerObj = new Map<string, Strengpost>()
  for (const s of strenger) if (s.obj > 0) strengPerObj.set(`${s.type}:${s.obj}`, s)
  const objektstreng = (o: LestObjekt) => (o as unknown as { objectString?: string }).objectString ?? ''

  // Postene i fila, på koden.
  const objektPerKode = new Map<string, LestObjekt>()
  for (const o of fil.objects) {
    const felt = deler(objektstreng(o))
    const a = felt.felt.find(([k]) => k === 'a')?.[1]
    const y = felt.felt.find(([k]) => k === 'Y')?.[1]
    if (a && (y === 's' || y === 'c' || y === 'f') && o.objIndex.status === 1) objektPerKode.set(a, o)
  }

  const førPost = new Map(før.controls.map((c) => [c.id, c]))
  const etterPost = new Map(etter.controls.map((c) => [c.id, c]))

  // Kodene i den nye fila. Start og mål heter det de het, eller S1, F1 …
  const kode = new Map<string, string>()
  const brukt = new Set<string>()
  for (const c of etter.controls) {
    if (c.kind === 'normal') kode.set(c.id, c.code!.trim())
    else if (førPost.has(c.id)) kode.set(c.id, filId(c.id))
    for (const k of kode.values()) brukt.add(k)
  }
  for (const c of etter.controls) {
    if (kode.has(c.id)) continue
    const bokstav = c.kind === 'start' ? 'S' : 'F'
    let n = 1
    while (brukt.has(`${bokstav}${n}`)) n++
    kode.set(c.id, `${bokstav}${n}`)
    brukt.add(`${bokstav}${n}`)
  }
  const kodeFor = (id: string) => kode.get(id) ?? filId(id)

  const symFor: Record<string, number> = {}
  for (const s of fil.symbols) {
    if (s.csMode !== 1 || s.type !== 1) continue
    if (s.csObjType === 0) symFor.start ??= s.symNum
    if (s.csObjType === 1) symFor.normal ??= s.symNum
    if (s.csObjType === 2) symFor.finish ??= s.symNum
  }

  const utkast: Skriveutkast = { nye: [], endret: {}, slettet: [] }
  const strengendringer: Strengendringer = { endre: new Map(), slett: new Set(), nye: [] }
  /** Nye objekter i OCAD 9: nøkkelen i utkastet → strengen de skal ha. */
  const nyeStrenger = new Map<number, { type: number; tekst: string }>()
  let nesteNøkkel = -1

  // --- Postene ---
  const flyttet = new Set<string>()
  for (const c of etter.controls) {
    const g = førPost.get(c.id)
    const punkter = [kartpunkt(c), ...ringklippPunkter(c)]
    const y = c.kind === 'start' ? 's' : c.kind === 'finish' ? 'f' : 'c'
    if (!g) {
      const sym = symFor[c.kind]
      if (!sym) throw new Error(`Løypefila har ikke noe symbol for ${c.kind}.`)
      const nøkkel = nesteNøkkel--
      const k = kodeFor(c.id)
      if (ny) {
        const { felt, urørt } = ocadKolonner(c.descriptions ?? [], er2004)
        meldUrørt(merknader, k, urørt)
        const streng = sammen(`${LEDD[c.kind]}${k}`, [['Y', y], ['a', k], ...felt])
        utkast.nye.push({
          nøkkel,
          sym,
          type: 1,
          ang: 0,
          punkter,
          ekstrapunkter: true,
          visning: 1,
          objektstreng: streng,
          strengtype: 1,
        })
      } else {
        utkast.nye.push({ nøkkel, sym, type: 1, ang: 0, punkter, ekstrapunkter: true, visning: 1 })
        const { felt, urørt } = ocad9Kolonner(c.descriptions ?? [], new Map())
        meldUrørt(merknader, k, urørt)
        nyeStrenger.set(nøkkel, { type: 1, tekst: sammen(k, [['Y', y], ...felt]) })
      }
      continue
    }
    const gammelKode = filId(c.id)
    const o = objektPerKode.get(gammelKode)
    if (!o) throw new Error(`Fant ikke posten ${gammelKode} i løypefila.`)
    const nyPlass = hundredeler(c.x) !== o.coordinates[0]![0] || hundredeler(c.y) !== o.coordinates[0]![1]
    const nyeKlipp = JSON.stringify(c.ringklipp ?? []) !== JSON.stringify(g.ringklipp ?? [])
    const nyBeskrivelse = JSON.stringify(c.descriptions) !== JSON.stringify(g.descriptions)
    if (nyPlass) flyttet.add(c.id)

    let nyObjektstreng: string | undefined
    if (ny) {
      let streng = objektstreng(o)
      if (kodeFor(c.id) !== gammelKode) streng = medNyKode(streng, gammelKode, kodeFor(c.id))
      if (nyBeskrivelse) {
        const uendret = uendredeKolonner(streng, c.descriptions ?? [], er2004)
        const { felt, urørt } = ocadKolonner(
          (c.descriptions ?? []).filter((e) => !uendret.has(e.box)),
          er2004,
        )
        meldUrørt(merknader, kodeFor(c.id), urørt)
        const behold = new Set(
          [...uendret, ...urørt].flatMap((box) => BOX_KEYS.filter(([, b]) => b === box).map(([n]) => n)),
        )
        streng = medNyeKolonner(streng, felt, behold)
      }
      if (streng !== objektstreng(o)) nyObjektstreng = streng
    } else {
      const streng = strengPerObj.get(`1:${o.objIndex._index + 1}`)
      if (!streng) throw new Error(`Posten ${gammelKode} mangler strengen sin.`)
      const { felt } = deler(streng.tekst)
      let nyeFelt = felt
      if (nyBeskrivelse) {
        const gamle = new Map(felt.filter(([k]) => BOX_KEYS.some(([n]) => n === k)))
        const kolonner = ocad9Kolonner(c.descriptions ?? [], gamle)
        meldUrørt(merknader, kodeFor(c.id), kolonner.urørt)
        nyeFelt = [...felt.filter(([k]) => !gamle.has(k) && !BOX_KEYS.some(([n]) => n === k)), ...kolonner.felt]
      }
      const tekst = sammen(kodeFor(c.id), nyeFelt)
      if (tekst !== streng.tekst) strengendringer.endre.set(streng, tekst)
    }
    if (nyPlass || nyeKlipp || nyObjektstreng !== undefined) {
      utkast.endret[o.objIndex._index] = {
        nøkkel: o.objIndex._index,
        sym: o.sym,
        type: o.objType,
        ang: o.ang,
        punkter,
        ekstrapunkter: true,
        ...(nyObjektstreng !== undefined ? { objektstreng: nyObjektstreng } : {}),
      }
    }
  }
  for (const g of før.controls) {
    if (etterPost.has(g.id)) continue
    const o = objektPerKode.get(filId(g.id))
    if (!o) continue
    utkast.slettet.push(o.objIndex._index)
    const s = strengPerObj.get(`1:${o.objIndex._index + 1}`)
    if (s) strengendringer.slett.add(s)
  }

  // --- Løypene ---
  const løypestrenger = new Map(strenger.filter((s) => s.type === 2).map((s) => [deler(s.tekst).først, s]))
  const førLøype = new Map(før.courses.map((l) => [l.id, l]))
  const hode = new Map<string, string>()
  const hoder = new Set<string>()
  for (const l of etter.courses) {
    const g = førLøype.get(l.id)
    if (g) {
      const nytt = l.name !== g.name && !g.klasser?.length ? l.name.trim() : l.id
      hode.set(l.id, nytt)
      hoder.add(nytt)
    }
  }
  for (const l of etter.courses) {
    if (hode.has(l.id)) continue
    let navn = l.name.trim() || 'Løype'
    for (let n = 2; hoder.has(navn); n++) navn = `${l.name.trim()} (${n})`
    hode.set(l.id, navn)
    hoder.add(navn)
  }

  /** Strekkene i en løype, i rekkefølge: kodeparene. */
  const sekvens = (l: Course, koder: (id: string) => string) => l.controlIds.map(koder).join(' ')
  const førKode = (id: string) => filId(id)

  const berørt = new Set<string>()
  for (const l of etter.courses) {
    const g = førLøype.get(l.id)
    const h = hode.get(l.id)!
    const gammel = løypestrenger.get(l.id)
    const marker = (id: string) => {
      const k = etterPost.get(id)!.kind
      return k === 'start' ? 's' : k === 'finish' ? 'f' : 'c'
    }
    // Merkede deler (`m`) står mellom de samme postene som før, om de fortsatt
    // følger etter hverandre.
    const merket = new Map<string, string[]>()
    const ukjente: [string, string][] = []
    if (gammel) {
      let forrige: string | undefined
      let venter: string[] = []
      for (const [k, v] of deler(gammel.tekst).felt) {
        if (k === 'm') venter.push(v)
        else if (k === 's' || k === 'c' || k === 'f') {
          if (forrige && venter.length) merket.set(`${forrige}\t${v}`, venter)
          venter = []
          forrige = v
        } else if (k !== 'C') ukjente.push([k, v])
      }
    }
    const felt: [string, string][] = []
    l.controlIds.forEach((id, i) => {
      if (i > 0) {
        const fra = førPost.has(l.controlIds[i - 1]!) ? førKode(l.controlIds[i - 1]!) : ''
        const til = førPost.has(id) ? førKode(id) : ''
        for (const m of merket.get(`${fra}\t${til}`) ?? []) felt.push(['m', m])
      }
      felt.push([marker(id), kodeFor(id)])
    })
    if (l.climbM) felt.push(['C', String(Math.round(l.climbM))])
    felt.push(...ukjente)
    const tekst = sammen(h, felt)
    if (!gammel) strengendringer.nye.push({ type: 2, obj: 0, tekst })
    else if (tekst !== gammel.tekst) strengendringer.endre.set(gammel, tekst)

    // Visningen må lages på nytt når noe i den kan ha flyttet seg.
    const endret =
      !g ||
      h !== l.id ||
      sekvens(l, kodeFor) !== sekvens(g, førKode) ||
      l.controlIds.some((id) => flyttet.has(id)) ||
      JSON.stringify(l.nummerplass ?? {}) !== JSON.stringify(g.nummerplass ?? {}) ||
      JSON.stringify(strekkI(etter, l)) !== JSON.stringify(strekkI(før, g))
    if (endret && g) berørt.add(g.id)
    if (endret) berørt.add(l.id)
  }
  for (const g of før.courses) {
    if (etter.courses.some((l) => l.id === g.id)) continue
    const s = løypestrenger.get(g.id)
    if (s) strengendringer.slett.add(s)
    berørt.add(g.id)
    // Klassene som gikk løypa.
    for (const k of strenger) {
      if (k.type === 3 && deler(k.tekst).felt.some(([f, v]) => f === 'c' && v === g.id)) {
        strengendringer.slett.add(k)
      }
    }
  }
  for (const l of etter.courses) {
    const h = hode.get(l.id)!
    if (h === l.id) continue
    for (const k of strenger) {
      if (k.type !== 3) continue
      const d = deler(k.tekst)
      if (!d.felt.some(([f, v]) => f === 'c' && v === l.id)) continue
      strengendringer.endre.set(k, sammen(d.først, d.felt.map(([f, v]) => [f, f === 'c' ? h : v])))
    }
  }

  // Visningen av alle poster viser plassen og koden til hver post.
  const allePosterEndret =
    flyttet.size > 0 ||
    etter.controls.some((c) => !førPost.has(c.id) || kodeFor(c.id) !== filId(c.id)) ||
    før.controls.some((c) => !etterPost.has(c.id))
  if (allePosterEndret) berørt.add('<All>')

  // --- Gamle visninger ut ---
  /** Kodene i visningen av alle poster: hvor de sto i forhold til posten. */
  const kodeplass = new Map<string, { plass: Punkt; forHånd: boolean }>()
  let tapt = false
  const slettVisning = (o: LestObjekt, løype: string) => {
    const nøkkel = o.objIndex._index
    if (utkast.slettet.includes(nøkkel) || nøkkel in utkast.endret) return
    utkast.slettet.push(nøkkel)
    if (løype !== '<All>') return
    if (!ny && o.objIndex.viewType === 2) tapt = true
    const d = deler(objektstreng(o)).felt.find(([k]) => k === 'd')?.[1]
    const post = d ? før.controls.find((c) => filId(c.id) === d) : undefined
    if (post && o.coordinates.length >= 5) {
      const boks = o.coordinates.slice(1)
      const xs = boks.map((p) => p[0]! / 100)
      const ys = boks.map((p) => p[1]! / 100)
      const høyde = Math.max(...ys) - Math.min(...ys)
      const midt = {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: o.coordinates[0]![1]! / 100 + NUMMERMIDT * høyde,
      }
      kodeplass.set(post.id, {
        plass: { x: midt.x - post.x, y: midt.y - post.y },
        forHånd: o.objIndex.viewType === 2,
      })
    }
  }
  /** Løypene som hadde en visning, og strekkene som hadde en linje i den. */
  const medVisning = new Set<string>()
  const linjer = new Set<string>()
  if (ny) {
    for (const o of fil.objects) {
      if (o.objIndex.status !== 2) continue
      const d = deler(objektstreng(o))
      const løype = d.først.trim()
      if (!berørt.has(løype)) continue
      medVisning.add(løype)
      const f = d.felt.find(([k]) => k === 'f')?.[1]
      const t = d.felt.find(([k]) => k === 't')?.[1]
      if (f && t) linjer.add(`${løype}\t${f}\t${t}`)
      slettVisning(o, løype)
    }
  } else {
    for (const s of strenger) {
      if (s.type !== 7) continue
      const løype = deler(s.tekst).først
      if (!berørt.has(løype)) continue
      strengendringer.slett.add(s)
      const o = fil.objects.find((x) => x.objIndex._index === s.obj - 1)
      if (o) slettVisning(o, løype)
    }
  }
  if (tapt) {
    merknader.push('Koder du har flyttet i visningen av alle poster, legger OCAD på plass igjen.')
  }

  // --- Nye visninger ---
  const r = radier(fil.symbols)
  const vsym = visningssymboler(ny)
  const høyde = nummerhøyde(fil, vsym.nummer)
  const linjesym = fil.symbols.find((s) => s.symNum === vsym.linje && s.type === 2)?.symNum
  const nummersym = fil.symbols.find((s) => s.symNum === vsym.nummer)?.symNum
  /** Et nytt objekt i visningen til en løype: strengen på objektet eller i indeksen. */
  const iVisning = (o: Skriveobjekt, streng: string) => {
    if (ny) utkast.nye.push({ ...o, objektstreng: streng })
    else {
      utkast.nye.push(o)
      nyeStrenger.set(o.nøkkel, { type: 7, tekst: streng })
    }
  }
  for (const l of etter.courses) {
    if (!berørt.has(l.id)) continue
    const strekk = strekkI(etter, l)
    // OCAD 9 tegner løypa selv når visningen mangler. OCAD 12 og nyere får
    // alltid en hel visning, så fila ser riktig ut også der den bare vises.
    const trengs = ny || Object.keys(l.nummerplass ?? {}).length > 0 || strekk.some((s) => s.leg)
    if (!trengs) continue
    if (!linjesym || !nummersym) {
      merknader.push(`Knekk og flyttede nummer i ${l.name} er ikke med: fila mangler symbolene for dem.`)
      continue
    }
    const h = hode.get(l.id)!
    const g = førLøype.get(l.id)
    // En linje løypeleggeren har slettet i OCAD, forblir slettet så lenge
    // strekket står som før.
    const slettetIOcad = (fra: string, til: string) =>
      !!g &&
      medVisning.has(g.id) &&
      førPost.has(fra) &&
      førPost.has(til) &&
      g.controlIds.some((id, i) => i > 0 && g.controlIds[i - 1] === fra && id === til) &&
      !linjer.has(`${g.id}\t${filId(fra)}\t${filId(til)}`)
    for (const s of strekk) {
      if (slettetIOcad(s.fra, s.til)) continue
      const a = etterPost.get(s.fra)!
      const b = etterPost.get(s.til)!
      const forhånd = !!(s.leg?.bends.length || s.leg?.klipp?.length)
      for (const bit of strekkbiter(a, b, r[a.kind]!, r[b.kind]!, s.leg)) {
        iVisning(
          {
            nøkkel: nesteNøkkel--,
            sym: linjesym,
            type: 2,
            ang: 0,
            punkter: bit.map(kartpunkt),
            status: 2,
            visning: forhånd ? 2 : 3,
          },
          sammen(h, [['f', kodeFor(a.id)], ['t', kodeFor(b.id)]]),
        )
      }
    }
    let nummer = 0
    l.controlIds.forEach((id, i) => {
      const c = etterPost.get(id)!
      if (c.kind !== 'normal') return
      nummer++
      const plass = l.nummerplass?.[id]
      const naboer = [l.controlIds[i - 1], l.controlIds[i + 1]]
        .filter((n): n is string => !!n)
        .map((n) => etterPost.get(n)!)
      const midt = plass
        ? { x: c.x + plass.x, y: c.y + plass.y }
        : nummerAuto(c, naboer, r.normal!, høyde)
      const tekst = String(nummer)
      iVisning(
        {
          nøkkel: nesteNøkkel--,
          sym: nummersym,
          type: 4,
          ang: 0,
          punkter: nummerpunkter(midt, tekst, høyde),
          tekst,
          status: 2,
          visning: plass ? 2 : 3,
        },
        sammen(h, [['d', kodeFor(id)]]),
      )
    })
  }
  // Visningen av alle poster i OCAD 12: koden ved hver post.
  const kodesym = vsym.kode && fil.symbols.find((s) => s.symNum === vsym.kode)?.symNum
  if (ny && berørt.has('<All>') && kodesym) {
    const kodehøyde = nummerhøyde(fil, kodesym)
    for (const c of etter.controls) {
      const k = kodeFor(c.id)
      const før = kodeplass.get(c.id)
      const midt = før
        ? { x: c.x + før.plass.x, y: c.y + før.plass.y }
        : nummerAuto(c, [], r[c.kind] ?? r.normal!, kodehøyde)
      iVisning(
        {
          nøkkel: nesteNøkkel--,
          sym: kodesym,
          type: 4,
          ang: 0,
          punkter: nummerpunkter(midt, k, kodehøyde),
          tekst: k,
          status: 2,
          visning: før?.forHånd ? 2 : 3,
        },
        sammen('<All>', [['d', k]]),
      )
    }
  }

  // --- Ut i fila ---
  const { buffer: medObjekter, nyeNøkler } = await skrivObjekter(original, utkast)
  for (const [nøkkel, s] of nyeStrenger) {
    const plass = nyeNøkler.get(nøkkel)
    if (plass === undefined) throw new Error('Et nytt objekt fikk ingen plass i fila.')
    strengendringer.nye.push({ type: s.type, obj: plass + 1, tekst: s.tekst })
  }
  const buffer = skrivStrenger(medObjekter, strengendringer)

  const event = parseOcadCourses(await les(buffer))
  const lest = ny ? event : { ...event, ocadVersjon: versjon }
  kontroller(lest, etter, kodeFor, hode)
  const nyId = new Map(etter.controls.map((c) => [c.id, `ocad:${kodeFor(c.id)}`]))
  return { buffer, merknader, event: lest, nyId }
}

/** Det gamle navnet, fra da bare OCAD 9 ble skrevet slik. */
export const skrivLøyperOcad9 = skrivLøyperOcad

/** Strekkene i en løype, med det som er tegnet på dem. */
function strekkI(event: EventData, l: Course): { fra: string; til: string; leg?: Leg }[] {
  const legs = event.legs ?? []
  const ut: { fra: string; til: string; leg?: Leg }[] = []
  for (let i = 1; i < l.controlIds.length; i++) {
    const fra = l.controlIds[i - 1]!
    const til = l.controlIds[i]!
    const leg =
      legs.find((s) => s.courseId === l.id && s.fromId === fra && s.toId === til) ??
      legs.find((s) => s.courseId === undefined && s.fromId === fra && s.toId === til)
    const tegnet = leg && leg.merking === 'ingen' && (leg.bends.length > 0 || (leg.klipp?.length ?? 0) > 0)
    ut.push({ fra, til, ...(tegnet ? { leg: { ...leg, courseId: undefined } } : {}) })
  }
  return ut
}

function meldUrørt(merknader: string[], kode: string, urørt: DescriptionBox[]): void {
  for (const box of urørt) {
    merknader.push(
      `Post ${kode}, kolonne ${box}: symbolet kan ikke skrives i OCAD-fila, så kolonnen står som før.`,
    )
  }
}

/** Leser fila tilbake og holder den opp mot utkastet. */
function kontroller(
  lest: EventData,
  mål: EventData,
  kodeFor: (id: string) => string,
  hode: Map<string, string>,
): void {
  const feil = (hva: string) =>
    new Error(`Løypefila kunne ikke skrives trygt (${hva}). Ingenting er lagret.`)
  const kode = (c: Control) => (c.kind === 'normal' ? c.code! : filId(c.id))
  const lestPost = new Map(lest.controls.map((c) => [kode(c), c]))
  if (lest.controls.length !== mål.controls.length) throw feil('antall poster stemmer ikke')
  for (const c of mål.controls) {
    const l = lestPost.get(kodeFor(c.id))
    if (!l || l.kind !== c.kind) throw feil(`posten ${kodeFor(c.id)} mangler`)
    if (Math.abs(l.x - c.x) > 0.006 || Math.abs(l.y - c.y) > 0.006) {
      throw feil(`posten ${kodeFor(c.id)} står feil`)
    }
    const klipp = (k: Control) => (k.ringklipp ?? []).map((g) => [g.fra % 360, g.til - g.fra])
    const a = klipp(l)
    const b = klipp(c)
    if (
      a.length !== b.length ||
      a.some(([f, s], i) => Math.abs(((f! - b[i]![0]! + 540) % 360) - 180) > 0.06 || Math.abs(s! - b[i]![1]!) > 0.11)
    ) {
      throw feil(`klippene i ringen til ${kodeFor(c.id)} kom ikke riktig ut`)
    }
  }
  const lestLøype = new Map(lest.courses.map((l) => [l.id, l]))
  for (const l of mål.courses) {
    const h = hode.get(l.id)!
    const x = lestLøype.get(h)
    if (!x) throw feil(`løypa ${h} mangler`)
    const koder = x.controlIds.map((id) => kode(lest.controls.find((c) => c.id === id)!))
    if (koder.join(' ') !== l.controlIds.map(kodeFor).join(' ')) {
      throw feil(`postene i løypa ${h} står ikke riktig`)
    }
    for (const [id, p] of Object.entries(l.nummerplass ?? {})) {
      const q = x.nummerplass?.[`ocad:${kodeFor(id)}`]
      if (!q || Math.abs(q.x - p.x) > 0.05 || Math.abs(q.y - p.y) > 0.05) {
        throw feil(`nummeret til ${kodeFor(id)} i ${h} står feil`)
      }
    }
  }
  if (lest.courses.length !== mål.courses.length) throw feil('antall løyper stemmer ikke')
}
