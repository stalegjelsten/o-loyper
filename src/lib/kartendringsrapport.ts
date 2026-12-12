/**
 * Kartendringene som rapport til karttegneren.
 *
 * En kartversjon laget i kartredigereren har med seg hva den endret: objektene
 * som er nye, de som er endret (før og etter) og de som er slettet. Her gjøres
 * den loggen om til noe en karttegner kan ta med ut: en nummerert liste, og de
 * samme endringene som GeoJSON og GPX. PDF-en med kartutsnitt ligger i
 * `trykk/kartendringsPdf.ts` og bygger på den samme lista.
 *
 * Tallene er de samme i alle tre filene, så «nr. 4» i PDF-en er «4» på GPS-en.
 */
import {
  anchorOf,
  gjelderKartet,
  linjeAv,
  live,
  skrevetNår,
  typeAv,
  type Annotation,
} from './annotations'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  polylinjer,
  type Kartendringer,
  type Kartobjekt,
} from './kartobjekt'

/** «retting» er en kartretting: flere endringer under én kommentar (`deler`). */
export type Endringsslag = 'ny' | 'endret' | 'slettet' | 'retting'

/** Ett objekt i en kartretting. */
export interface Endringsdel {
  slag: Exclude<Endringsslag, 'retting'>
  før?: Kartobjekt
  etter?: Kartobjekt
}

export interface Endringspost {
  /** Løpenummeret i rapporten, fra 1. */
  nr: number
  slag: Endringsslag
  /** Objektet slik det var. Mangler for et nytt objekt. */
  før?: Kartobjekt
  /** Objektet slik det er nå. Mangler for et slettet objekt. */
  etter?: Kartobjekt
  /**
   * Kartversjonen endringen ble gjort i. Mangler når endringen er funnet ved
   * å sammenligne to kartfiler (`Kartsammenligning`), og ikke gjort i appen.
   */
  versjon?: number
  /** Det løypeleggeren har skrevet til karttegneren om denne endringen. */
  kommentar?: string
  /**
   * Etter-objektet i sin egen kartfil, når den har et annet papir enn
   * før-kartet. `etter` er da regnet over i før-kartets millimeter, så
   * oversikten og posisjonene stemmer; dette er det som tegnes i etter-ruta.
   */
  etterIEgetKart?: Kartobjekt
  /**
   * Objektene i en kartretting (`slag: 'retting'`). Posten har da verken
   * `før` eller `etter` selv; kommentaren gjelder dem alle.
   */
  deler?: Endringsdel[]
}

/** Objektene posten handler om: delene i en kartretting, eller posten selv. */
export function delene(p: Endringspost): (Endringsdel & { etterIEgetKart?: Kartobjekt })[] {
  if (p.deler) return p.deler
  if (p.slag === 'retting') return []
  return [{ slag: p.slag, før: p.før, etter: p.etter, etterIEgetKart: p.etterIEgetKart }]
}

/** Alle objektene i posten, før og etter. */
export function objektene(p: Endringspost): Kartobjekt[] {
  return delene(p).flatMap((d) => [d.før, d.etter].filter((o): o is Kartobjekt => o !== undefined))
}

/** Kartversjonen og det den endret. */
export interface Versjonsendringer {
  n: number
  endringer: Kartendringer
}

/**
 * Alle endringene som én nummerert liste, eldste kartversjon først. Innenfor
 * en versjon kommer kartrettingene først — de har en kommentar, og er det den
 * som rettet, mente var verdt å forklare — så det slettede: det er det
 * karttegneren oftest må ut og se på. Et objekt i en kartretting står bare
 * der, ikke for seg i tillegg.
 */
export function endringsposter(versjoner: Versjonsendringer[]): Endringspost[] {
  const ut: Endringspost[] = []
  const legg = (post: Omit<Endringspost, 'nr'>) => ut.push({ ...post, nr: ut.length + 1 })
  for (const v of [...versjoner].sort((a, b) => a.n - b.n)) {
    const e = v.endringer
    const del = new Map<number, Endringsdel>()
    for (const før of e.slettet) del.set(før.nøkkel, { slag: 'slettet', før })
    for (const x of e.endret) del.set(x.før.nøkkel, { slag: 'endret', ...x })
    for (const etter of e.nye) del.set(etter.nøkkel, { slag: 'ny', etter })
    const brukt = new Set<number>()
    for (const r of e.rettinger ?? []) {
      const deler = r.nøkler
        .filter((n) => !brukt.has(n))
        .map((n) => {
          brukt.add(n)
          return del.get(n)
        })
        .filter((d): d is Endringsdel => d !== undefined)
        // Det slettede først, som ellers.
        .sort((a, b) => REKKEFØLGE[a.slag] - REKKEFØLGE[b.slag])
      if (deler.length === 0) continue
      legg({ slag: 'retting', deler, versjon: v.n, ...(r.kommentar ? { kommentar: r.kommentar } : {}) })
    }
    for (const før of e.slettet) if (!brukt.has(før.nøkkel)) legg({ slag: 'slettet', før, versjon: v.n })
    for (const x of e.endret) if (!brukt.has(x.før.nøkkel)) legg({ slag: 'endret', ...x, versjon: v.n })
    for (const etter of e.nye) if (!brukt.has(etter.nøkkel)) legg({ slag: 'ny', etter, versjon: v.n })
  }
  return ut
}

const REKKEFØLGE: Record<Endringsdel['slag'], number> = { slettet: 0, endret: 1, ny: 2 }

export const SLAGNAVN: Record<Endringsslag, string> = {
  ny: 'Nytt',
  endret: 'Endret',
  slettet: 'Slettet',
  retting: 'Kartretting',
}

/** «1 slettet, 2 endret, 1 nytt» for delene i en kartretting. */
export function deltelling(deler: Endringsdel[]): string {
  const n = (slag: Endringsdel['slag']) => deler.filter((d) => d.slag === slag).length
  const ut: string[] = []
  if (n('slettet')) ut.push(`${n('slettet')} slettet`)
  if (n('endret')) ut.push(`${n('endret')} endret`)
  if (n('ny')) ut.push(`${n('ny')} ${n('ny') === 1 ? 'nytt' : 'nye'}`)
  return ut.join(', ')
}

/** Symbolet slik det leses i OCAD: «506.0 Liten sti». */
export type Symbolnavn = (sym: number) => string

/** Symbolnavn fra symbolene i en lest OCAD-fil. */
export function symbolnavnFra(
  symboler: { symNum: number; number?: string; description?: string }[],
): Symbolnavn {
  const navn = new Map<number, string>()
  for (const s of symboler) {
    navn.set(s.symNum, `${s.number ?? symbolnummer(s.symNum)} ${s.description ?? ''}`.trim())
  }
  return (sym) => navn.get(sym) ?? symbolnummer(sym)
}

/** 506000 er 506.0, 506001 er 506.1. */
export function symbolnummer(sym: number): string {
  return `${Math.floor(sym / 1000)}.${sym % 1000}`
}

/**
 * Objektet posten handler om, slik det er nå om det finnes. For en kartretting
 * er det første objekt i den; bruk `objektene` eller `postmidt` for hele.
 */
export const objektet = (p: Endringspost): Kartobjekt => {
  const d = delene(p)[0]
  return (d?.etter ?? d?.før ?? p.etter ?? p.før)!
}

const TYPENAVN: Record<number, string> = {
  [PUNKTOBJEKT]: 'Punkt',
  [LINJEOBJEKT]: 'Linje',
  [FLATEOBJEKT]: 'Flate',
}

/** Lengden langs objektet i hundredels millimeter på kartet. */
function lengde(o: Kartobjekt): number {
  let sum = 0
  for (const p of polylinjer(o)) sum += p.s[p.s.length - 1] ?? 0
  return sum
}

/** Arealet innenfor ytterkanten, i kvadrat-hundredels-millimeter. Hull trekkes fra. */
function areal(o: Kartobjekt): number {
  let sum = 0
  polylinjer(o).forEach((p, i) => {
    let a = 0
    for (let j = 1; j < p.x.length; j++) a += p.x[j - 1]! * p.y[j]! - p.x[j]! * p.y[j - 1]!
    sum += (i === 0 ? 1 : -1) * Math.abs(a / 2)
  })
  return Math.max(0, sum)
}

const meter = (m: number) => (m < 10 ? `${m.toFixed(1).replace('.', ',')} m` : `${Math.round(m)} m`)

/** «Linje, 85 m», «Flate, 420 m²», «Punkt». `målestokk` er kartets, f.eks. 10000. */
export function størrelse(o: Kartobjekt, målestokk: number): string {
  // Hundredels millimeter på kartet til meter i terrenget.
  const k = målestokk / 100_000
  const type = TYPENAVN[o.type] ?? 'Tekst'
  if (o.type === LINJEOBJEKT) return `${type}, ${meter(lengde(o) * k)}`
  if (o.type === FLATEOBJEKT) return `${type}, ${Math.round(areal(o) * k * k)} m²`
  return type
}

/**
 * Hva som skiller før og etter, i ord. Et objekt kan både ha byttet symbol og
 * fått ny form, og da står begge deler.
 */
export function hvaEndret(
  før: Kartobjekt,
  etter: Kartobjekt,
  målestokk: number,
  navn: Symbolnavn,
): string {
  const deler: string[] = []
  if (før.sym !== etter.sym) deler.push(`Symbol byttet fra ${navn(før.sym)} til ${navn(etter.sym)}`)
  const a = før.punkter
  const b = etter.punkter
  const sammeAntall = a.length === b.length
  const dx = sammeAntall && a.length > 0 ? b[0]!.x - a[0]!.x : 0
  const dy = sammeAntall && a.length > 0 ? b[0]!.y - a[0]!.y : 0
  const forskjøvet = sammeAntall && a.every((p, i) => b[i]!.x - p.x === dx && b[i]!.y - p.y === dy)
  if (forskjøvet) {
    if (dx !== 0 || dy !== 0) deler.push(`Flyttet ${meter((Math.hypot(dx, dy) * målestokk) / 100_000)}`)
  } else if (sammeAntall) {
    const flyttet = a.filter((p, i) => b[i]!.x !== p.x || b[i]!.y !== p.y).length
    deler.push(`Formen endret (${flyttet} av ${a.length} punkter flyttet)`)
  } else {
    deler.push(`Formen endret (${a.length} punkter før, ${b.length} etter)`)
  }
  if (før.ang !== etter.ang) deler.push('Dreid')
  return deler.join('. ')
}

/** Overskriften for en post: «Slettet: 506.0 Liten sti», eller «Kartretting (3 objekter)». */
export function posttittel(p: Endringspost, navn: Symbolnavn): string {
  if (p.slag === 'retting') {
    const n = delene(p).length
    return `${SLAGNAVN.retting} (${n} ${n === 1 ? 'objekt' : 'objekter'})`
  }
  return `${SLAGNAVN[p.slag]}: ${navn(objektet(p).sym)}`
}

/** Delene i en kartretting som én linje: «Slettet 506.0 Liten sti; Nytt 505.0 Sti». */
export function delliste(p: Endringspost, navn: Symbolnavn): string {
  return delene(p)
    .map((d) => `${SLAGNAVN[d.slag]} ${navn((d.etter ?? d.før)!.sym)}`)
    .join('; ')
}

/** Midt på posten: objektet selv, eller midt i boksen rundt alle i en kartretting. */
export function postmidt(p: Endringspost): { x: number; y: number } {
  if (p.slag !== 'retting') return midtpunkt(objektet(p))
  const midter = delene(p).map((d) => midtpunkt((d.etter ?? d.før)!))
  const xs = midter.map((m) => m.x)
  const ys = midter.map((m) => m.y)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

/** Midt på objektet, i hundredels millimeter: punktet selv, eller halvveis langs linja. */
export function midtpunkt(o: Kartobjekt): { x: number; y: number } {
  const første = o.punkter[0] ?? { x: 0, y: 0 }
  if (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) return { x: første.x, y: første.y }
  const p = polylinjer(o)[0]
  if (!p || p.x.length < 2) return { x: første.x, y: første.y }
  if (o.type === FLATEOBJEKT) {
    // Tyngdepunktet av hjørnene er godt nok til å peke på flata.
    const n = p.x.length - 1
    let x = 0
    let y = 0
    for (let i = 0; i < n; i++) {
      x += p.x[i]!
      y += p.y[i]!
    }
    return { x: x / n, y: y / n }
  }
  const halv = p.s[p.s.length - 1]! / 2
  let i = 1
  while (i < p.s.length - 1 && p.s[i]! < halv) i++
  const stykke = p.s[i]! - p.s[i - 1]!
  const t = stykke > 0 ? (halv - p.s[i - 1]!) / stykke : 0
  return {
    x: p.x[i - 1]! + (p.x[i]! - p.x[i - 1]!) * t,
    y: p.y[i - 1]! + (p.y[i]! - p.y[i - 1]!) * t,
  }
}

// --- Kommentarer som gjelder kartet -----------------------------------------

/**
 * En kommentar eller et notat fra felt som er merket «Gjelder kartet»: det
 * som ikke er tegnet om, men som karttegneren bør se på. Nummereres videre
 * etter endringene, så numrene er entydige i hele rapporten.
 */
export interface Kartkommentar {
  nr: number
  tekst: string
  av?: string
  /** Når den ble skrevet, som ISO-streng. */
  tid: string
  /** Svarene, hvert som «Navn: tekst». */
  svar: string[]
  /** Der merket står, i kartmillimeter. */
  ved: { x: number; y: number }
  /** Pila eller strekket, i kartmillimeter. Mangler for en lapp. */
  linje?: { x: number; y: number }[]
  /** Linja er en pil, som peker mot siste punkt. */
  pil: boolean
  /** Bilder og lydklipp som ligger ved i appen. De følger ikke med fila. */
  vedlegg: number
  løst: boolean
  /** Kartversjonen som var i bruk da lappen ble skrevet, når den er kjent. */
  kartversjon?: string
}

/** Det `kartversjonFor` trenger å vite om en kartversjon. */
export interface Kartversjonstid {
  id: string
  /** Når versjonen ble laget, som ISO-streng. */
  at: string
}

/**
 * Kartversjonen som var i bruk da lappen ble skrevet.
 *
 * Lapper skrevet nå husker den selv (`kartRevisionId`). For eldre lapper er
 * det beste anslaget den nyeste versjonen som fantes da lappen ble skrevet —
 * en ny kartversjon tas som regel i bruk med en gang den lages. Er lappen
 * eldre enn alle versjonene, er det den første. Uten versjoner: ingen.
 */
export function kartversjonFor(
  a: Annotation,
  kartversjoner: Kartversjonstid[],
): string | undefined {
  if (a.kartRevisionId) return a.kartRevisionId
  if (kartversjoner.length === 0) return undefined
  const tid = Date.parse(skrevetNår(a))
  const sortert = [...kartversjoner].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))
  let valgt = sortert[0]
  for (const v of sortert) if (Date.parse(v.at) <= tid) valgt = v
  return valgt.id
}

/**
 * Lappene som gjelder kartet, eldste først, nummerert fra `fraNr`. Med
 * `kartversjoner` får hver lapp vite hvilken av dem den ble skrevet på.
 */
export function kartkommentarer(
  annotations: Annotation[],
  fraNr = 1,
  kartversjoner: Kartversjonstid[] = [],
): Kartkommentar[] {
  return live(annotations)
    .filter(gjelderKartet)
    .sort((a, b) => skrevetNår(a).localeCompare(skrevetNår(b)))
    .map((a, i) => ({
      nr: fraNr + i,
      tekst: a.text,
      av: a.by,
      tid: skrevetNår(a),
      svar: a.replies.map((r) => `${r.by ?? 'Ukjent'}: ${r.text}`),
      ved: anchorOf(a),
      linje: linjeAv(a.geometry) ?? undefined,
      pil: a.geometry.kind === 'pil',
      vedlegg: (a.vedlegg ?? []).filter((v) => !v.deletedAt).length,
      løst: typeAv(a) === 'kommentar' && a.status === 'løst',
      kartversjon: kartversjonFor(a, kartversjoner),
    }))
}

/** Teksten med svarene under, slik den står i GPX og GeoJSON. */
function kommentartekst(k: Kartkommentar): string {
  return [k.tekst, ...k.svar].join('\n')
}

// --- GeoJSON og GPX ---------------------------------------------------------

/** Fra kartmillimeter til ekte posisjon. Se `mmToWgs84` i geo.ts. */
export type TilWgs84 = (xMm: number, yMm: number) => { lat: number; lon: number }

export interface Rapportvalg {
  /** Arrangementet eller kartet rapporten gjelder. */
  tittel: string
  målestokk: number
  navn: Symbolnavn
  tilWgs84: TilWgs84
  /** Tidspunktet fila ble laget, som ISO-streng. */
  tid: string
}

type Posisjon = [number, number]

interface Geometri {
  type: 'Point' | 'LineString' | 'Polygon'
  coordinates: Posisjon | Posisjon[] | Posisjon[][]
}

const avrund = (v: number) => Math.round(v * 1e7) / 1e7

/** Objektet som rette stykker i lengde- og breddegrader, én liste per delbane. */
function ringer(o: Kartobjekt, tilWgs84: TilWgs84): Posisjon[][] {
  return polylinjer(o).map((p) =>
    tynnet(p.x, p.y).map((i) => {
      const { lat, lon } = tilWgs84(p.x[i]! / 100, p.y[i]! / 100)
      return [avrund(lon), avrund(lat)] as Posisjon
    }),
  )
}

/**
 * Hvor langt den tynnede linja får ligge fra den egentlige, i hundredels
 * millimeter på kartet: to hundredeler er 20 cm i terrenget i 1:10 000.
 */
const TYNNING = 2

/**
 * Punktene som må være med for at linja skal holde seg innenfor `TYNNING`
 * (Douglas–Peucker). En kurve er delt opp til trykk, med mange hundre punkter
 * per bue — langt finere enn en GPS-fil har bruk for.
 */
function tynnet(x: number[], y: number[]): number[] {
  const n = x.length
  if (n < 3) return x.map((_, i) => i)
  const med = new Uint8Array(n)
  med[0] = med[n - 1] = 1
  const stabel: [number, number][] = [[0, n - 1]]
  while (stabel.length > 0) {
    const [a, b] = stabel.pop()!
    const dx = x[b]! - x[a]!
    const dy = y[b]! - y[a]!
    const lengde = Math.hypot(dx, dy)
    let verst = -1
    let størst = TYNNING
    for (let i = a + 1; i < b; i++) {
      const d =
        lengde === 0
          ? Math.hypot(x[i]! - x[a]!, y[i]! - y[a]!)
          : Math.abs(dx * (y[i]! - y[a]!) - dy * (x[i]! - x[a]!)) / lengde
      if (d > størst) {
        størst = d
        verst = i
      }
    }
    if (verst < 0) continue
    med[verst] = 1
    stabel.push([a, verst], [verst, b])
  }
  const ut: number[] = []
  for (let i = 0; i < n; i++) if (med[i]) ut.push(i)
  return ut
}

function punkt(o: Kartobjekt, tilWgs84: TilWgs84): Posisjon {
  const p = o.punkter[0] ?? { x: 0, y: 0 }
  const { lat, lon } = tilWgs84(p.x / 100, p.y / 100)
  return [avrund(lon), avrund(lat)]
}

function geometri(o: Kartobjekt, tilWgs84: TilWgs84): Geometri {
  if (o.type === LINJEOBJEKT) {
    const r = ringer(o, tilWgs84)[0] ?? []
    if (r.length > 1) return { type: 'LineString', coordinates: r }
  }
  if (o.type === FLATEOBJEKT) {
    const r = ringer(o, tilWgs84).filter((ring) => ring.length > 3)
    if (r.length > 0) return { type: 'Polygon', coordinates: r }
  }
  return { type: 'Point', coordinates: punkt(o, tilWgs84) }
}

function beskrivelse(p: Endringspost, valg: Rapportvalg): string {
  if (p.slag === 'retting') {
    const linjer = delene(p).map((d) => {
      const o = (d.etter ?? d.før)!
      const om = [størrelse(o, valg.målestokk)]
      if (d.før && d.etter) om.push(hvaEndret(d.før, d.etter, valg.målestokk, valg.navn))
      return `${SLAGNAVN[d.slag]} ${valg.navn(o.sym)}: ${om.join(' · ')}`
    })
    if (p.versjon !== undefined) linjer.push(`kartversjon v${p.versjon}`)
    return [p.kommentar, ...linjer].filter(Boolean).join('\n')
  }
  const deler = [størrelse(objektet(p), valg.målestokk)]
  if (p.før && p.etter) deler.push(hvaEndret(p.før, p.etter, valg.målestokk, valg.navn))
  if (p.versjon !== undefined) deler.push(`kartversjon v${p.versjon}`)
  const tekst = deler.join(' · ')
  return p.kommentar ? `${p.kommentar}\n${tekst}` : tekst
}

/**
 * Endringene som GeoJSON, i WGS84.
 *
 * Et endret objekt står to ganger, med `tilstand` «før» og «etter», så
 * karttegneren ser både det som skal bort og det som skal inn. Egenskapene er
 * flate og med norske navn, slik de vises i en attributtabell.
 */
export function endringerGeoJson(
  poster: Endringspost[],
  valg: Rapportvalg,
  kommentarer: Kartkommentar[] = [],
): string {
  const tilPos = (q: { x: number; y: number }): Posisjon => {
    const { lat, lon } = valg.tilWgs84(q.x, q.y)
    return [avrund(lon), avrund(lat)]
  }
  const fraFelt = kommentarer.map((k) => ({
    type: 'Feature',
    properties: {
      nr: k.nr,
      endring: 'kommentar',
      tekst: kommentartekst(k),
      av: k.av ?? null,
      skrevet: k.tid,
    },
    geometry: k.linje
      ? { type: 'LineString', coordinates: k.linje.map(tilPos) }
      : { type: 'Point', coordinates: tilPos(k.ved) },
  }))
  const features: unknown[] = poster.flatMap((p) =>
    delene(p).flatMap((d) => (['før', 'etter'] as const).flatMap((tilstand) => {
      const o = d[tilstand]
      if (!o) return []
      return [
        {
          type: 'Feature',
          properties: {
            nr: p.nr,
            endring: d.slag,
            kartretting: p.slag === 'retting',
            tilstand,
            symbol: symbolnummer(o.sym),
            symbolnavn: valg.navn(o.sym),
            beskrivelse: beskrivelse(p, valg),
            kartversjon: p.versjon ?? null,
            kommentar: p.kommentar ?? null,
          },
          geometry: geometri(o, valg.tilWgs84),
        },
      ]
    })),
  )
  return JSON.stringify(
    { type: 'FeatureCollection', name: valg.tittel, features: [...features, ...fraFelt] },
    null,
    1,
  )
}

function xml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const gpxPunkt = (tagg: string, [lon, lat]: Posisjon, innhold = '') =>
  `<${tagg} lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">${innhold}</${tagg}>`

/**
 * Endringene som GPX 1.1.
 *
 * Hver endring har et veipunkt midt på objektet, med nummeret først i navnet,
 * så den kan finnes på en GPS eller i en telefon. Linjer og flater følger med
 * som spor, som OCAD og de fleste kartprogram kan legge under mens man tegner.
 * Et endret objekt har to spor: det som var, og det som er.
 */
export function endringerGpx(
  poster: Endringspost[],
  valg: Rapportvalg,
  kommentarer: Kartkommentar[] = [],
): string {
  const wpt: string[] = []
  const trk: string[] = []
  for (const p of poster) {
    const retting = p.slag === 'retting'
    const tittel = retting && p.kommentar
      ? `${p.nr} ${p.kommentar.replace(/\s+/g, ' ').slice(0, 40)}`
      : `${p.nr} ${posttittel(p, valg.navn)}`
    const midt = postmidt(p)
    const { lat, lon } = valg.tilWgs84(midt.x / 100, midt.y / 100)
    wpt.push(
      `  ${gpxPunkt(
        'wpt',
        [lon, lat],
        `\n    <name>${xml(tittel)}</name>\n    <desc>${xml(beskrivelse(p, valg))}</desc>\n    <type>${xml(SLAGNAVN[p.slag])}</type>\n  `,
      )}`,
    )
    for (const d of delene(p)) for (const tilstand of ['før', 'etter'] as const) {
      const o = d[tilstand]
      if (!o || (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT)) continue
      const grunn = retting ? `${p.nr} ${SLAGNAVN[d.slag]}: ${valg.navn(o.sym)}` : tittel
      const navn = d.før && d.etter ? `${grunn} (${tilstand})` : grunn
      const segmenter = ringer(o, valg.tilWgs84)
        .filter((r) => r.length > 1)
        .map((r) => `    <trkseg>\n${r.map((q) => `      ${gpxPunkt('trkpt', q)}`).join('\n')}\n    </trkseg>`)
      if (segmenter.length === 0) continue
      trk.push(
        `  <trk>\n    <name>${xml(navn)}</name>\n    <desc>${xml(beskrivelse(p, valg))}</desc>\n    <type>${xml(SLAGNAVN[d.slag])}</type>\n${segmenter.join('\n')}\n  </trk>`,
      )
    }
  }
  for (const k of kommentarer) {
    const navn = `${k.nr} ${k.tekst.replace(/\s+/g, ' ').slice(0, 40)}`
    const pos = (q: { x: number; y: number }): Posisjon => {
      const { lat, lon } = valg.tilWgs84(q.x, q.y)
      return [lon, lat]
    }
    const felt = `\n    <name>${xml(navn)}</name>\n    <desc>${xml(kommentartekst(k))}</desc>\n    <type>Kommentar</type>\n`
    wpt.push(`  ${gpxPunkt('wpt', pos(k.ved), `${felt}  `)}`)
    if (k.linje) {
      trk.push(
        `  <trk>${felt}    <trkseg>\n${k.linje.map((q) => `      ${gpxPunkt('trkpt', pos(q))}`).join('\n')}\n    </trkseg>\n  </trk>`,
      )
    }
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="O-løyper"',
    '     xmlns="http://www.topografix.com/GPX/1/1"',
    '     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '     xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
    '  <metadata>',
    `    <name>${xml(`Kartendringer ${valg.tittel}`)}</name>`,
    `    <time>${xml(valg.tid)}</time>`,
    '  </metadata>',
    ...wpt,
    ...trk,
    '</gpx>',
    '',
  ].join('\n')
}
