/**
 * Kartendringene som PDF til karttegneren.
 *
 * Første side er en oversikt: utsnittet av kartet der endringene ligger, med
 * et nummer ved hver. Deretter to endringer per side, hver med kartet før og
 * etter ved siden av hverandre og objektet merket i rosa — så et slettet
 * objekt synes der det sto, og et nytt der det kom. En kartretting (flere
 * objekter under én kommentar) er én blokk, med utsnittet rundt alle
 * objektene og alle merket.
 *
 * Kartet tegnes med trykkrendreren (`tegnOcad`), fra kartfila før og kartfila
 * etter. Det er altså de to kartversjonene slik de er, ikke en gjetning om
 * hvordan endringen ser ut. Kommentarene fra felt tegnes på kartversjonen som
 * var i bruk da de ble skrevet, så en feil som alt er rettet, fortsatt synes.
 * En løst kommentar får også kartet slik det er nå ved siden av.
 */
import { FLATEOBJEKT, LINJEOBJEKT, boksRundt, type Kartobjekt } from '../kartobjekt'
import {
  delene,
  delliste,
  deltelling,
  hvaEndret,
  objektene,
  objektet,
  postmidt,
  posttittel,
  størrelse,
  type Endringspost,
  type Kartkommentar,
  type Symbolnavn,
} from '../kartendringsrapport'
import type { Bane } from './bane'
import { FLYTT, LINJE, LUKK, ocadBane, sirkel } from './bane'
import type { OmapKart } from '../omapLes'
import type { OcadKart } from './ocadTegner'
import { tegnOcad } from './ocadTegner'
import { tegnOmap } from './omapTegner'

/** Kartet rapporten tegner utsnittene fra: OCAD eller OpenOrienteering Mapper. */
export type RapportKart = OcadKart | OmapKart
import { skrivPdfArk, tekstbredde, type Pdfark, type Pdfside } from './pdfSkriver'
import { ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT, Tegneliste, type Farge } from './tegneliste'

/** Fra før-kartets hundredels millimeter til etter-kartets, se `etterRom`. */
export interface Etterrom {
  punkt: (x: number, y: number) => [number, number]
  skala: number
}

export interface Rutenavn {
  før: string
  etter: string
}

export interface KartendringsPdfValg {
  /** Arrangementet eller kartet rapporten gjelder. */
  tittel: string
  /** Én linje under tittelen: kartfil, versjoner og dato. */
  undertittel: string
  poster: Endringspost[]
  /** Lappene fra felt som gjelder kartet. Kommer etter endringene. */
  kommentarer?: Kartkommentar[]
  /** Kartet slik det er nå: til oversikten, og etter-bildet for løste kommentarer. */
  gjeldende: RapportKart
  /** Nummeret på kartversjonen som er i bruk, når det er kjent. */
  gjeldendeNr?: number
  /**
   * Kartet kommentaren ble skrevet på, og nummeret på versjonen. Uten, eller
   * når det ikke finnes, tegnes kommentaren på `gjeldende`.
   */
  kommentarkart?: (k: Kartkommentar) => { kart: RapportKart; n: number } | undefined
  /** Kartet slik det var før endringen, og slik det er etter. */
  kart: (post: Endringspost, tilstand: 'før' | 'etter') => RapportKart
  målestokk: number
  navn: Symbolnavn
  /** Posisjonen som tekst, når kartet er georeferert. Kartmillimeter inn. */
  posisjon?: (xMm: number, yMm: number) => string
  /**
   * Når etter-kartet har et annet papir enn før-kartet (en ny fil med annet
   * origo eller målestokk): fra før-kartets til etter-kartets hundredels
   * millimeter, og hvor mange etter-millimeter én før-millimeter er. Etter-
   * ruta tegnes da rundt det samme stedet i etter-kartet.
   */
  etterRom?: Etterrom | ((p: Endringspost) => Etterrom | undefined)
  /**
   * «Før» og «Etter» over rutene, f.eks. filnavnene. Som funksjon når postene
   * kommer fra ulike kart (en lagret rapport, lib/kartrapport.ts).
   */
  rutenavn?: Rutenavn | ((p: Endringspost) => Rutenavn)
}

/** A4 stående, i millimeter. */
const ARK = { bredde: 210, høyde: 297 }
const MARG = 12
/** Sida på et før- eller etter-utsnitt, i millimeter på arket. */
const RUTE = 88
/** Høyden én endring tar på arket. */
const BLOKK = 135

// Fargene rapporten selv legger til. Numrene ligger langt over det en
// fargetabell i OCAD bruker.
const ROSA = 900_001
const MERKE = 900_002
const SVART = 1
const GRÅ = 2

const EGNE_FARGER: Farge[] = [
  // Blandes med kartet, så stien under merket fortsatt synes.
  { nummer: ROSA, navn: 'Merking', cmyk: [0, 0.7, 0, 0], orden: -1, blandes: true },
  { nummer: MERKE, navn: 'Nummer', cmyk: [0.3, 1, 0, 0], orden: -2 },
]

const ARKFARGER: Farge[] = [
  { nummer: SVART, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 0 },
  { nummer: GRÅ, navn: 'Grå', cmyk: [0, 0, 0, 0.55], orden: 1 },
]

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

function tekst(
  liste: Tegneliste,
  farge: number,
  x: number,
  y: number,
  størrelse: number,
  linje: string,
  fet = false,
): void {
  liste.tekst(farge, {
    x,
    y,
    vinkel: 0,
    størrelse,
    linjeavstand: størrelse * 1.25,
    linjer: [linje],
    fet,
    kursiv: false,
    juster: 'venstre',
  })
}

function ramme(liste: Tegneliste, x: number, y: number, b: number, h: number): void {
  const bane: Bane = [FLYTT, x, y, LINJE, x + b, y, LINJE, x + b, y + h, LINJE, x, y + h, LUKK]
  liste.strek(SVART, bane, 0.2, ENDE_RUND, HJØRNE_GJÆRET)
}

/** Merker objektet i kartet. `f` er forstørrelsen, så merket blir like stort på arket uansett. */
function merk(liste: Tegneliste, o: Kartobjekt, f: number): void {
  if (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) {
    const coords = o.punkter.map((p) => Object.assign([p.x, p.y], { xFlags: p.xf, yFlags: p.yf }))
    liste.strek(ROSA, ocadBane(coords, o.type === FLATEOBJEKT, 100), 3 / f, ENDE_RUND, HJØRNE_RUNDT)
    return
  }
  const p = o.punkter[0]
  if (!p) return
  const ring: Bane = []
  sirkel(p.x / 100, p.y / 100, 2.6 / f, ring)
  liste.strek(MERKE, ring, 0.35 / f, ENDE_RUND, HJØRNE_RUNDT)
}

/**
 * Viser hvor kommentaren gjelder. En pil tegnes som en tynn pil med spiss —
 * den peker på noe, og skal ikke kunne forveksles med et objekt som er endret.
 * Et strekk merker en strekning i kartet, og tegnes som et objekt merkes. En
 * lapp får en ring.
 */
function markering(liste: Tegneliste, k: Kartkommentar, f: number): void {
  const linje = k.linje
  if (linje && linje.length >= 2 && k.pil) {
    const spiss = linje[linje.length - 1]
    const fra = linje[linje.length - 2]
    const lengde = Math.hypot(spiss.x - fra.x, spiss.y - fra.y)
    if (lengde > 0) {
      const ux = (spiss.x - fra.x) / lengde
      const uy = (spiss.y - fra.y) / lengde
      const hode = Math.min(3 / f, lengde * 0.6)
      const halv = hode * 0.45
      const rot = { x: spiss.x - ux * hode, y: spiss.y - uy * hode }
      const bane: Bane = []
      linje.slice(0, -1).forEach((q, j) => bane.push(j === 0 ? FLYTT : LINJE, q.x, q.y))
      bane.push(LINJE, rot.x + ux * hode * 0.3, rot.y + uy * hode * 0.3)
      liste.strek(MERKE, bane, 0.5 / f, ENDE_RUND, HJØRNE_RUNDT)
      liste.fyll(MERKE, [
        FLYTT, spiss.x, spiss.y,
        LINJE, rot.x - uy * halv, rot.y + ux * halv,
        LINJE, rot.x + uy * halv, rot.y - ux * halv,
        LUKK,
      ])
      return
    }
  }
  if (linje && !k.pil) {
    const bane: Bane = []
    linje.forEach((q, j) => bane.push(j === 0 ? FLYTT : LINJE, q.x, q.y))
    liste.strek(ROSA, bane, 3 / f, ENDE_RUND, HJØRNE_RUNDT)
    return
  }
  const ring: Bane = []
  sirkel(k.ved.x, k.ved.y, 2.6 / f, ring)
  liste.strek(MERKE, ring, 0.35 / f, ENDE_RUND, HJØRNE_RUNDT)
}

/** Et kvadratisk utsnitt rundt objektene, i kartmillimeter, med luft omkring. */
function utsnittRundt(objekter: Kartobjekt[]): Boks {
  const b = boksRundt(objekter.flatMap((o) => o.punkter))
  const side = Math.max(Math.max(b.maxX - b.minX, b.maxY - b.minY) / 100 * 1.5, 20)
  const cx = (b.minX + b.maxX) / 200
  const cy = (b.minY + b.maxY) / 200
  return { minX: cx - side / 2, minY: cy - side / 2, maxX: cx + side / 2, maxY: cy + side / 2 }
}

/** Kartet i utsnittet som ett felt på arket, med rapportens egne farger lagt til. */
function kartfelt(
  kart: RapportKart,
  utsnitt: Boks,
  x: number,
  y: number,
  forstørrelse: number,
): Pdfside {
  const tegning = 'objekter' in kart ? tegnOmap(kart, utsnitt) : tegnOcad(kart, utsnitt)
  return {
    liste: tegning.liste,
    farger: [...tegning.farger, ...EGNE_FARGER],
    side: { ...ARK, utsnitt, x, y, forstørrelse, tittel: '' },
  }
}

/**
 * Den ene ruta for en endring, før eller etter, slik den står i PDF-en:
 * kartet i utsnittet med objektet merket i rosa. Sammenligningen viser den
 * samme ruta som forhåndsvisning (`utsnitt` er kartmillimeterne den viser).
 */
export function endringsrute(
  p: Endringspost,
  tilstand: 'før' | 'etter',
  valg: Pick<KartendringsPdfValg, 'kart' | 'etterRom'>,
  x = 0,
  y = 0,
): { felt: Pdfside; utsnitt: Boks } {
  const utsnitt = utsnittRundt(objektene(p))
  const f = RUTE / (utsnitt.maxX - utsnitt.minX)
  // Merket står der objektet var eller kom, også i ruta der det ikke finnes.
  let objekter = delene(p).map((d) => (tilstand === 'før' ? (d.før ?? d.etter) : (d.etter ?? d.før))!)
  let rute = utsnitt
  let fRute = f
  const rom = typeof valg.etterRom === 'function' ? valg.etterRom(p) : valg.etterRom
  if (tilstand === 'etter' && rom) {
    const [cx, cy] = rom.punkt(
      ((utsnitt.minX + utsnitt.maxX) / 2) * 100,
      ((utsnitt.minY + utsnitt.maxY) / 2) * 100,
    )
    const halv = ((utsnitt.maxX - utsnitt.minX) * rom.skala) / 2
    rute = { minX: cx / 100 - halv, minY: cy / 100 - halv, maxX: cx / 100 + halv, maxY: cy / 100 + halv }
    fRute = RUTE / (2 * halv)
    objekter = delene(p).map((d, i) =>
      d.etterIEgetKart ??
      (d.før
        ? {
            ...d.før,
            punkter: d.før.punkter.map((q) => {
              const [px, py] = rom.punkt(q.x, q.y)
              return { ...q, x: px, y: py }
            }),
          }
        : objekter[i]!),
    )
  }
  const felt = kartfelt(valg.kart(p, tilstand), rute, x, y, fRute)
  for (const o of objekter) merk(felt.liste, o, fRute)
  return { felt, utsnitt: rute }
}

/** Deler teksten i linjer som får plass i `bredde` millimeter. Linjeskift i teksten beholdes. */
export function brukket(innhold: string, størrelse: number, bredde: number, fet = false): string[] {
  const ut: string[] = []
  for (const avsnitt of innhold.split('\n')) {
    let linje = ''
    for (const ord of avsnitt.split(/\s+/).filter(Boolean)) {
      const forsøk = linje ? `${linje} ${ord}` : ord
      if (linje && tekstbredde(forsøk, fet) * størrelse > bredde) {
        ut.push(linje)
        linje = ord
      } else {
        linje = forsøk
      }
    }
    ut.push(linje)
  }
  return ut
}

const dato = (iso: string) => {
  const d = new Date(iso)
  const to = (n: number) => String(n).padStart(2, '0')
  return Number.isNaN(d.getTime()) ? '' : `${to(d.getDate())}.${to(d.getMonth() + 1)}.${d.getFullYear()}`
}

const målestokktekst = (m: number) =>
  `1:${(Math.round(m / 50) * 50).toLocaleString('nb-NO').replace(/ | /g, ' ')}`

/** Bygger PDF-en. Kaster når det ikke er noen endringer å vise. */
export async function kartendringsPdf(valg: KartendringsPdfValg): Promise<Uint8Array> {
  const { poster } = valg
  const kommentarer = valg.kommentarer ?? []
  if (poster.length === 0 && kommentarer.length === 0) {
    throw new Error('Det er ingen kartendringer å vise.')
  }
  const sider: Pdfark[] = []
  const nyttArk = () => {
    const liste = new Tegneliste()
    const ark: Pdfark = {
      ...ARK,
      felt: [{ liste, farger: ARKFARGER, side: { ...ARK, utsnitt: { minX: 0, minY: 0, maxX: ARK.bredde, maxY: ARK.høyde }, x: 0, y: 0, forstørrelse: 1, tittel: '' } }],
    }
    sider.push(ark)
    tekst(liste, GRÅ, MARG, 7, 2.6, `Kartendringer – ${valg.tittel} · side ${sider.length}`)
    return { ark, liste }
  }

  // --- Oversikten -----------------------------------------------------------
  {
    const { ark, liste } = nyttArk()
    tekst(liste, SVART, MARG, 280, 6, `Kartendringer – ${valg.tittel}`, true)
    tekst(liste, SVART, MARG, 273.5, 3.2, valg.undertittel)
    const antall = (slag: Endringspost['slag']) => poster.filter((p) => p.slag === slag).length
    const rettinger = poster.filter((p) => p.slag === 'retting')
    const iRettinger = rettinger.reduce((sum, p) => sum + delene(p).length, 0)
    tekst(
      liste,
      SVART,
      MARG,
      268.5,
      3.2,
      (rettinger.length > 0
        ? `${rettinger.length} ${rettinger.length === 1 ? 'kartretting' : 'kartrettinger'} (${iRettinger} objekter), `
        : '') +
        `${antall('slettet')} slettet, ${antall('endret')} endret, ${antall('ny')} nye` +
        `${kommentarer.length > 0 ? `, ${kommentarer.length} ${kommentarer.length === 1 ? 'kommentar' : 'kommentarer'} fra felt` : ''}. ` +
        'Numrene viser til sidene som følger, og til GPX- og GeoJSON-fila.',
    )

    const plass = { bredde: ARK.bredde - 2 * MARG, høyde: 245 }
    const alle = boksRundt([
      ...poster.flatMap(objektene).flatMap((o) => o.punkter),
      ...kommentarer.flatMap((k) => [k.ved, ...(k.linje ?? [])]).map((q) => ({ x: q.x * 100, y: q.y * 100, xf: 0, yf: 0 })),
    ])
    // Luft rundt, og aldri mindre enn at det er noe kart å kjenne seg igjen i.
    const b = Math.max((alle.maxX - alle.minX) / 100 + 16, 40)
    const h = Math.max((alle.maxY - alle.minY) / 100 + 16, 40)
    const cx = (alle.minX + alle.maxX) / 200
    const cy = (alle.minY + alle.maxY) / 200
    const f = Math.min(plass.bredde / b, plass.høyde / h, 4)
    const utsnitt = { minX: cx - b / 2, minY: cy - h / 2, maxX: cx + b / 2, maxY: cy + h / 2 }
    const x = (ARK.bredde - b * f) / 2
    const y = 14 + plass.høyde - h * f
    const felt = kartfelt(valg.gjeldende, utsnitt, x, y, f)
    const merker = [
      ...poster.map((p) => {
        const m = postmidt(p)
        return { nr: p.nr, x: m.x / 100, y: m.y / 100 }
      }),
      ...kommentarer.map((k) => ({ nr: k.nr, ...k.ved })),
    ]
    for (const m of merker) {
      const ring: Bane = []
      sirkel(m.x, m.y, 3 / f, ring)
      felt.liste.strek(MERKE, ring, 0.6 / f, ENDE_RUND, HJØRNE_RUNDT)
      tekst(felt.liste, MERKE, m.x + 3.8 / f, m.y - 1.8 / f, 5.2 / f, String(m.nr), true)
    }
    ark.felt.push(felt)
    ramme(liste, x, y, b * f, h * f)
    tekst(liste, GRÅ, x, y - 3.5, 2.6, `Oversikt ${målestokktekst(valg.målestokk / f)}`)
  }

  // --- Én blokk per endring, to på hvert ark --------------------------------
  let gjeldende = null as ReturnType<typeof nyttArk> | null
  poster.forEach((p, i) => {
    const plass = i % 2
    if (plass === 0) gjeldende = nyttArk()
    const { ark, liste } = gjeldende!
    const topp = ARK.høyde - MARG - plass * BLOKK
    const o = objektet(p)
    const retting = p.slag === 'retting'

    tekst(liste, SVART, MARG, topp - 5, 4.4, `${p.nr}   ${posttittel(p, valg.navn)}`, true)
    const m = postmidt(p)
    const info = [retting ? deltelling(delene(p)) : størrelse(o, valg.målestokk)]
    if (p.versjon !== undefined) info.push(`kartversjon v${p.versjon}`)
    const sted = valg.posisjon?.(m.x / 100, m.y / 100)
    if (sted) info.push(sted)
    tekst(liste, SVART, MARG, topp - 10.5, 3, info.join(' · '))
    if (retting) {
      // Hva som er gjort med hvert objekt, på én linje. Hele lista står i
      // GPX- og GeoJSON-fila.
      const linje = brukket(delliste(p, valg.navn), 3, ARK.bredde - 2 * MARG)
      tekst(liste, SVART, MARG, topp - 15, 3, linje.length > 1 ? `${linje[0]} …` : (linje[0] ?? ''))
    } else if (p.før && p.etter) {
      tekst(liste, SVART, MARG, topp - 15, 3, hvaEndret(p.før, p.etter, valg.målestokk, valg.navn))
    }

    const utsnitt = utsnittRundt(objektene(p))
    const f = RUTE / (utsnitt.maxX - utsnitt.minX)
    const y = topp - 23 - RUTE
    ;(['før', 'etter'] as const).forEach((tilstand, j) => {
      const x = MARG + j * (ARK.bredde - 2 * MARG - RUTE)
      const navn = typeof valg.rutenavn === 'function' ? valg.rutenavn(p) : valg.rutenavn
      const overskrift = tilstand === 'før' ? (navn?.før ?? 'Før') : (navn?.etter ?? 'Etter')
      tekst(liste, SVART, x, topp - 21, 3, overskrift, true)
      const { felt } = endringsrute(p, tilstand, valg, x, y)
      ark.felt.push(felt)
      ramme(liste, x, y, RUTE, RUTE)
    })
    tekst(liste, GRÅ, MARG, y - 3.5, 2.6, `Utsnitt ${målestokktekst(valg.målestokk / f)}`)
    // Kommentaren til karttegneren under rutene. Det som ikke får plass, står
    // i GPX- og GeoJSON-fila.
    if (p.kommentar) {
      const linjer = brukket(p.kommentar, 3.4, ARK.bredde - 2 * MARG)
      const maks = retting ? 4 : 3
      if (linjer.length > maks) linjer.splice(maks - 1, linjer.length, `${linjer[maks - 1]} …`)
      linjer.forEach((l, j) => tekst(liste, SVART, MARG, y - 10 - j * 4.3, 3.4, l))
    }
  })

  // --- Kommentarene fra felt ------------------------------------------------
  // En åpen kommentar har kartet til venstre og teksten til høyre. En løst
  // kommentar har kartet da den ble skrevet og kartet nå ved siden av
  // hverandre, med teksten under, så karttegneren ser hva som ble rettet.
  // Blokkene er ulikt høye, så de stables nedover arket så langt det rekker.
  let toppKommentar: number | null =
    gjeldende && poster.length % 2 === 1 ? ARK.høyde - MARG - BLOKK : null
  kommentarer.forEach((k) => {
    const påKart = valg.kommentarkart?.(k)
    const førOgEtter = k.løst && påKart !== undefined && påKart.kart !== valg.gjeldende
    const høyde = 4.3
    const tekstlinjer = (bredde: number) => [
      ...brukket(k.tekst, 3.4, bredde).map((l) => ({ l, farge: SVART })),
      ...k.svar.flatMap((svar) => [
        { l: '', farge: GRÅ },
        ...brukket(svar, 3.4, bredde).map((l) => ({ l, farge: GRÅ })),
      ]),
    ]
    // Det som ikke får plass, kuttes med et merke — hele teksten står i GPX-
    // og GeoJSON-fila.
    const kutt = (linjer: ReturnType<typeof tekstlinjer>, maks: number) => {
      if (linjer.length > maks) linjer.splice(maks - 1, linjer.length, { l: '…', farge: GRÅ })
      return linjer
    }
    const linjer = førOgEtter
      ? kutt(tekstlinjer(ARK.bredde - 2 * MARG), 12)
      : kutt(tekstlinjer(RUTE), Math.floor(RUTE / høyde))
    const blokk = førOgEtter ? 23 + RUTE + 10 + linjer.length * høyde : BLOKK

    if (toppKommentar === null || toppKommentar - blokk < MARG) {
      gjeldende = nyttArk()
      toppKommentar = ARK.høyde - MARG
    }
    const topp = toppKommentar
    toppKommentar -= blokk
    const { ark, liste } = gjeldende!

    tekst(liste, SVART, MARG, topp - 5, 4.4, `${k.nr}   Kommentar fra felt`, true)
    const info = [k.av ?? 'Ukjent', dato(k.tid)]
    const sted = valg.posisjon?.(k.ved.x, k.ved.y)
    if (sted) info.push(sted)
    if (påKart) info.push(`skrevet på kartversjon v${påKart.n}`)
    if (k.løst) info.push('merket som løst')
    if (k.vedlegg > 0) info.push(`${k.vedlegg} vedlegg i appen`)
    tekst(liste, SVART, MARG, topp - 10.5, 3, info.join(' · '))

    const punkter = [k.ved, ...(k.linje ?? [])]
    const bredest = Math.max(
      Math.max(...punkter.map((q) => q.x)) - Math.min(...punkter.map((q) => q.x)),
      Math.max(...punkter.map((q) => q.y)) - Math.min(...punkter.map((q) => q.y)),
    )
    const side = Math.max(bredest * 1.5, 20)
    const cx = (Math.max(...punkter.map((q) => q.x)) + Math.min(...punkter.map((q) => q.x))) / 2
    const cy = (Math.max(...punkter.map((q) => q.y)) + Math.min(...punkter.map((q) => q.y))) / 2
    const utsnitt = { minX: cx - side / 2, minY: cy - side / 2, maxX: cx + side / 2, maxY: cy + side / 2 }
    const f = RUTE / side
    const y = topp - 23 - RUTE
    // Kartet slik det var da kommentaren ble skrevet: er feilen alt rettet,
    // skal karttegneren likevel se hva den gjaldt.
    const ruter: { kart: RapportKart; x: number; tittel?: string }[] = førOgEtter
      ? [
          { kart: påKart.kart, x: MARG, tittel: `Da kommentaren ble skrevet (v${påKart.n})` },
          {
            kart: valg.gjeldende,
            x: ARK.bredde - MARG - RUTE,
            tittel: `Nå${valg.gjeldendeNr ? ` (v${valg.gjeldendeNr})` : ''}`,
          },
        ]
      : [{ kart: påKart?.kart ?? valg.gjeldende, x: MARG }]
    for (const r of ruter) {
      if (r.tittel) tekst(liste, SVART, r.x, topp - 21, 3, r.tittel, true)
      const felt = kartfelt(r.kart, utsnitt, r.x, y, f)
      markering(felt.liste, k, f)
      ark.felt.push(felt)
      ramme(liste, r.x, y, RUTE, RUTE)
    }
    tekst(liste, GRÅ, MARG, y - 3.5, 2.6, `Utsnitt ${målestokktekst(valg.målestokk / f)}`)

    const tx = førOgEtter ? MARG : ARK.bredde - MARG - RUTE
    const ty = førOgEtter ? y - 11 : topp - 26
    linjer.forEach(({ l, farge }, j) => {
      if (l) tekst(liste, farge, tx, ty - j * høyde, 3.4, l)
    })
  })

  // Teksten og rammene til slutt, så kartet ikke dekker halve rammestreken.
  for (const ark of sider) ark.felt.push(ark.felt.shift()!)
  return skrivPdfArk(sider, `Kartendringer – ${valg.tittel}`)
}
