/**
 * Løpsspor: et spor i full oppløsning, lagret på serveren for å spilles av
 * etter løpet. Se docs/avspilling-av-spor.md.
 *
 * Forskjellen fra loggsporene (lib/loggspor.ts) er at ingenting tynnes eller
 * kastes: hvert punkt fila eller klokka ga, står som det kom. Tynningen skjer
 * bare der sporet tegnes.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import { SPOR_HULL_MS } from './loggspor.ts'
import { gyldigPuls, type Pulspunkt, type Sporpunkt } from './sporfil.ts'

/** Hvor sporet kom fra. */
export type Løpssporkilde = 'fil' | 'klokke'

/** Et løpsspor uten punktene, slik lista på serveren gir det. */
export interface Løpssporinfo {
  id: string
  navn: string
  kilde: Løpssporkilde
  /** Navnet på fila som ble lastet opp, med endelsen. */
  filnavn: string | null
  /** Første og siste punkt, ms siden 1970. */
  start: number
  slutt: number
  antall: number
  /** Da sporet kom til serveren, ms. */
  opprettet: number
  /**
   * Resultatet i klokkeløpet sporet hører til (`Løpsresultat.id`): sporet
   * fra klokka, eller en fil lastet opp på resultatsida.
   */
  resultat?: string | null
  /** Klokkeløpet (`Klokkeløp.id`) sporet hører til. */
  løp?: string | null
  /**
   * Navnet er gitt i appen (avspillingen): det går foran navnet fra klokka
   * og fra brikketidene i Eventor.
   */
  navnSatt?: boolean
  /**
   * Skjult for alle av den som kan føre: avspillingen tar det ikke med, og
   * gjester får det ikke fra serveren. Det kan tas fram igjen.
   */
  skjult?: boolean
  /** Passeringene ved postene, når sporet hører til et resultat. Til strekkanalysen. */
  passeringer?: Passeringer | null
}

/**
 * Når løperen var ved hver post: fra resultatet i klokkeløpet, stemplet av
 * klokka eller regnet av sporet (`lib/stempling.ts`).
 */
export interface Passeringer {
  /** Løypa (`Løpsløype.id`) og navnet. */
  løype: string
  løypenavn: string
  /** Variantkoden, når løypa er gaflet (`Løpsløype.gafling`). */
  gafling?: string
  /** Klassen løperen løp, når løypa har flere (`Løpsresultat.klasse`). */
  klasse?: string
  /** Kodene til postene etter starten, og «Mål» for målet. */
  koder: string[]
  /** Ms siden 1970: starten først, så hver post; `null` er ikke stemplet. */
  tider: (number | null)[]
  /**
   * I en intervalløype: postene et drag slutter og det neste begynner ved, som
   * plassen i `tider`, og når løperen gikk fra dem (ms). `null` er ikke kjent.
   */
  drag?: [plass: number, gikk: number | null][]
  /** `brikke`: tidene er brikketidene fra Eventor, ikke klokka eller sporet. */
  kilde?: 'brikke'
  /** Løperens navn i brikketidene, når klokka bare heter «Løper» eller noe annet. */
  navn?: string
}

/** Hvor lenge sporene ligger på serveren før de ryddes. */
export const LEVETID_DAGER = 180

/** Største fil som kan lastes opp. Et døgn med 1 Hz i FIT er langt mindre. */
export const MAKS_SPORFIL = 20 * 1024 * 1024

/** Forstavelsen et løpsspor får i sporlista i appen, ved siden av `fil:`. */
export const LØPSSPOR = 'lop:'

export function erLøpsspor(enhet: string): boolean {
  return enhet.startsWith(LØPSSPOR)
}

// --- Pakket form ---------------------------------------------------------------
//
// Bredde- og lengdegrad som heltall ×1e7 (om lag en centimeter, mer enn noen
// GPS gir), tid i ms, hver verdi som forskjellen fra punktet før, i zigzag og
// varint. I et spor med ett punkt i sekundet er forskjellene små, så de fleste
// punktene tar 5–7 byte mot 24 som flyttall.
//
// Første byte er formatet, så høyde og nøyaktighet kan komme senere uten at
// det som alt er lagret, må skrives om.

const FORMAT = 1
const SKALA = 1e7

function skrivVarint(ut: number[], n: number) {
  // Aritmetikk, ikke bitoperasjoner: de er 32-biters i JavaScript, og tiden i
  // ms og første lengdegrad er større enn det.
  while (n >= 128) {
    ut.push((n % 128) + 128)
    n = Math.floor(n / 128)
  }
  ut.push(n)
}

function skrivTall(ut: number[], n: number) {
  skrivVarint(ut, n >= 0 ? n * 2 : -n * 2 - 1)
}

/** Punktene i pakket form. */
export function pakk(punkter: readonly Sporpunkt[]): Uint8Array {
  const ut: number[] = [FORMAT]
  skrivVarint(ut, punkter.length)
  let lat = 0
  let lon = 0
  let tid = 0
  for (const [la, lo, t] of punkter) {
    const nyLat = Math.round(la * SKALA)
    const nyLon = Math.round(lo * SKALA)
    const nyTid = Math.round(t)
    skrivTall(ut, nyLat - lat)
    skrivTall(ut, nyLon - lon)
    skrivTall(ut, nyTid - tid)
    lat = nyLat
    lon = nyLon
    tid = nyTid
  }
  return Uint8Array.from(ut)
}

/** Leser byte og tall etter hverandre ut av pakket form. */
function tallleser(data: Uint8Array) {
  let p = 0
  const lesVarint = () => {
    let n = 0
    let vekt = 1
    for (;;) {
      if (p >= data.length) throw new Error('Sporet er avkuttet.')
      const b = data[p++]
      n += (b % 128) * vekt
      if (b < 128) return n
      vekt *= 128
      if (vekt > 2 ** 56) throw new Error('Sporet er skadet.')
    }
  }
  const lesTall = () => {
    const n = lesVarint()
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2
  }
  return { byte: () => data[p++], varint: lesVarint, tall: lesTall }
}

/** Punktene ut av pakket form. Kaster på noe som ikke er det. */
export function pakkUt(data: Uint8Array): Sporpunkt[] {
  const les = tallleser(data)
  if (les.byte() !== FORMAT) throw new Error('Ukjent sporformat.')
  const antall = les.varint()
  const punkter: Sporpunkt[] = []
  let lat = 0
  let lon = 0
  let tid = 0
  for (let i = 0; i < antall; i++) {
    lat += les.tall()
    lon += les.tall()
    tid += les.tall()
    punkter.push([lat / SKALA, lon / SKALA, tid])
  }
  return punkter
}

// Pulsen pakkes for seg, på samme måte: tid og slag som forskjellen fra
// målingen før. Den er ikke en del av punktene, så den kan holdes igjen for
// dem som ikke skal se den, og en app fra før pulsen kom, leser sporet som før.

const PULSFORMAT = 1

/** Pulsen i pakket form. */
export function pakkPuls(puls: readonly Pulspunkt[]): Uint8Array {
  const ut: number[] = [PULSFORMAT]
  skrivVarint(ut, puls.length)
  let tid = 0
  let slag = 0
  for (const [t, s] of puls) {
    const nyTid = Math.round(t)
    skrivTall(ut, nyTid - tid)
    skrivTall(ut, s - slag)
    tid = nyTid
    slag = s
  }
  return Uint8Array.from(ut)
}

/** Pulsen ut av pakket form. Kaster på noe som ikke er det. */
export function pakkUtPuls(data: Uint8Array): Pulspunkt[] {
  const les = tallleser(data)
  if (les.byte() !== PULSFORMAT) throw new Error('Ukjent pulsformat.')
  const antall = les.varint()
  const ut: Pulspunkt[] = []
  let tid = 0
  let slag = 0
  for (let i = 0; i < antall; i++) {
    tid += les.tall()
    slag += les.tall()
    ut.push([tid, slag])
  }
  return ut
}

/** Base64 som virker likt i nettleseren og i Node, også for store spor. */
export function tilBase64(data: Uint8Array): string {
  let tekst = ''
  for (let i = 0; i < data.length; i += 0x8000) {
    tekst += String.fromCharCode(...data.subarray(i, i + 0x8000))
  }
  return btoa(tekst)
}

export function fraBase64(tekst: string): Uint8Array {
  const rå = atob(tekst)
  const ut = new Uint8Array(rå.length)
  for (let i = 0; i < rå.length; i++) ut[i] = rå.charCodeAt(i)
  return ut
}

// --- Bitene fra klokka ---------------------------------------------------------
//
// Klokka tar opp løpet alene, uten telefon, og sender det i biter på fem
// minutter når den har forbindelse (klokke/source/Lopsspor.mc). En bit er
// første punkt som tall — sekunder siden 1970 og grader ×1e6 — og resten som
// forskjellen fra punktet før (sekunder, bredde, lengde) i zigzag, skrevet som
// tegn: hvert tegn bærer fem biter, og de 32 siste tegnene sier at det kommer
// flere. Det er rundt fem tegn per punkt i løp, og tekst går rett gjennom
// JSON og Storage på klokka.
//
// Har løperen sagt ja til det på klokka, er pulsen med i `h`, kodet likt: en
// måling hvert femte sekund, som sekunder og slag fra målingen før (den første
// fra første punkt, og fra null slag). Den står for seg, så punktene leses som
// før, og en bit uten `h` er en bit uten puls.

const KLOKKETEGN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const KLOKKESKALA = 1e6

/** Største bit som tas imot. Fem minutter med ett punkt i sekundet er om lag 1,5 kB. */
export const MAKS_KLOKKEBIT = 64 * 1024

/** En bit fra klokka: forsøket den hører til, og punktene. */
export interface Klokkebit {
  /** Forsøket i klokkeløpet, som `Løpsmelding.n`. */
  n: number
  punkter: Sporpunkt[]
  /** Pulsen, når løperen har sagt ja til å sende den. */
  puls?: Pulspunkt[]
}

/** Koder en bit slik klokka gjør det. Til testene, og som fasit for Monkey C-koden. */
export function kodKlokkebit(
  n: number,
  punkter: readonly Sporpunkt[],
  puls: readonly Pulspunkt[] = [],
): Record<string, unknown> {
  const heltall = punkter.map(
    ([lat, lon, t]) => [Math.round(t / 1000), Math.round(lat * KLOKKESKALA), Math.round(lon * KLOKKESKALA)] as const,
  )
  const kod = (v: number) => {
    let z = v >= 0 ? v * 2 : -v * 2 - 1
    let ut = ''
    while (z >= 32) {
      ut += KLOKKETEGN[32 + (z % 32)]
      z = Math.floor(z / 32)
    }
    return ut + KLOKKETEGN[z]
  }
  let d = ''
  for (let i = 1; i < heltall.length; i++) {
    for (let j = 0; j < 3; j++) d += kod(heltall[i][j] - heltall[i - 1][j])
  }
  const [t, a, o] = heltall[0]
  let h = ''
  let [sek, slag] = [t, 0]
  for (const [ms, s] of puls) {
    const nå = Math.round(ms / 1000)
    h += kod(nå - sek) + kod(s - slag)
    sek = nå
    slag = s
  }
  return { n, t, a, o, d, ...(h ? { h } : {}) }
}

/** Tallene i teksten fra klokka, eller `null` når den er avkuttet eller har ukjente tegn. */
function lesKlokketall(tekst: string): number[] | null {
  const verdier: number[] = []
  let v = 0
  let vekt = 1
  for (const tegn of tekst) {
    const i = KLOKKETEGN.indexOf(tegn)
    if (i < 0) return null
    if (i >= 32) {
      v += (i - 32) * vekt
      vekt *= 32
      if (vekt > 2 ** 40) return null
    } else {
      v += i * vekt
      verdier.push(v % 2 === 0 ? v / 2 : -(v + 1) / 2)
      v = 0
      vekt = 1
    }
  }
  return vekt === 1 ? verdier : null
}

/**
 * Pulsen i en bit som begynner ved sekundet `fra`. En puls som ikke kan leses,
 * er ingen puls: sporet skal ikke avvises for den, for da kaster klokka biten.
 */
function lesKlokkepuls(rå: unknown, fra: number): Pulspunkt[] {
  if (typeof rå !== 'string' || rå.length > MAKS_KLOKKEBIT) return []
  const verdier = lesKlokketall(rå)
  if (!verdier || verdier.length % 2 !== 0) return []
  const ut: Pulspunkt[] = []
  let [sek, slag] = [fra, 0]
  for (let i = 0; i < verdier.length; i += 2) {
    sek += verdier[i]
    slag += verdier[i + 1]
    if (gyldigPuls(slag)) ut.push([sek * 1000, slag])
  }
  return ut
}

/** Leser en bit fra klokka, eller `null` når den ikke er gyldig. */
export function lesKlokkebit(rå: unknown): Klokkebit | null {
  if (!rå || typeof rå !== 'object') return null
  const { n, t, a, o, d, h } = rå as Record<string, unknown>
  const heltall = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
  if (!heltall(n) || n < 0 || n >= 1000) return null
  if (!heltall(t) || t <= 0 || !heltall(a) || !heltall(o)) return null
  if (typeof d !== 'string' || d.length > MAKS_KLOKKEBIT) return null
  const verdier = lesKlokketall(d)
  if (!verdier || verdier.length % 3 !== 0) return null
  const punkter: Sporpunkt[] = []
  let [sek, lat, lon] = [t, a, o]
  const legg = () => {
    const la = lat / KLOKKESKALA
    const lo = lon / KLOKKESKALA
    if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) punkter.push([la, lo, sek * 1000])
  }
  legg()
  for (let i = 0; i < verdier.length; i += 3) {
    sek += verdier[i]
    lat += verdier[i + 1]
    lon += verdier[i + 2]
    legg()
  }
  const puls = lesKlokkepuls(h, t)
  return { n, punkter, ...(puls.length > 0 ? { puls } : {}) }
}

/**
 * Fletter nye punkter inn i et spor: på tid, og et punkt med en tid sporet
 * alt har, tas ikke med igjen. Klokka kan sende samme bit to ganger.
 */
export function flett(gamle: readonly Sporpunkt[], nye: readonly Sporpunkt[]): Sporpunkt[] {
  const tider = new Set(gamle.map((p) => p[2]))
  const ut = [...gamle]
  for (const p of nye) {
    if (tider.has(p[2])) continue
    tider.add(p[2])
    ut.push(p)
  }
  return iTidsrekkefølge(ut)
}

/** Som `flett`, for pulsen: på tid, og en måling som alt er der, tas ikke med igjen. */
export function flettPuls(gamle: readonly Pulspunkt[], nye: readonly Pulspunkt[]): Pulspunkt[] {
  const tider = new Set(gamle.map(([t]) => t))
  return [...gamle, ...nye.filter(([t]) => !tider.has(t))].sort((a, b) => a[0] - b[0])
}

// --- Lista ---------------------------------------------------------------------

export function lesLøpssporinfo(rå: unknown): Løpssporinfo | null {
  if (!rå || typeof rå !== 'object') return null
  const r = rå as Record<string, unknown>
  const tall = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  if (typeof r.id !== 'string' || typeof r.navn !== 'string') return null
  if (r.kilde !== 'fil' && r.kilde !== 'klokke') return null
  if (!tall(r.start) || !tall(r.slutt) || !tall(r.antall) || !tall(r.opprettet)) return null
  return {
    id: r.id,
    navn: r.navn,
    kilde: r.kilde,
    filnavn: typeof r.filnavn === 'string' ? r.filnavn : null,
    start: r.start as number,
    slutt: r.slutt as number,
    antall: r.antall as number,
    opprettet: r.opprettet as number,
    resultat: typeof r.resultat === 'string' ? r.resultat : null,
    løp: typeof r.løp === 'string' ? r.løp : null,
    ...(r.navnSatt === true ? { navnSatt: true } : {}),
    ...(r.skjult === true ? { skjult: true } : {}),
    passeringer: lesPasseringer(r.passeringer),
  }
}

/**
 * Passeringene fra serveren. Hvert felt i `Passeringer` må leses her, ellers er
 * det borte for avspillingen uten at noe sier fra.
 */
function lesPasseringer(rå: unknown): Passeringer | null {
  if (!rå || typeof rå !== 'object') return null
  const p = rå as Record<string, unknown>
  if (typeof p.løype !== 'string' || typeof p.løypenavn !== 'string') return null
  if (!Array.isArray(p.koder) || !p.koder.every((k) => typeof k === 'string')) return null
  if (!Array.isArray(p.tider) || p.tider.length !== p.koder.length + 1) return null
  if (!p.tider.every((t) => t === null || (typeof t === 'number' && Number.isFinite(t)))) return null
  const tider = p.tider as (number | null)[]
  const drag = lesDrag(p.drag, tider.length)
  return {
    løype: p.løype,
    løypenavn: p.løypenavn,
    ...(typeof p.gafling === 'string' && p.gafling ? { gafling: p.gafling } : {}),
    ...(typeof p.klasse === 'string' && p.klasse ? { klasse: p.klasse } : {}),
    koder: p.koder as string[],
    tider,
    ...(drag.length > 0 ? { drag } : {}),
    ...(p.kilde === 'brikke' ? { kilde: 'brikke' as const } : {}),
    ...(typeof p.navn === 'string' && p.navn ? { navn: p.navn } : {}),
  }
}

/** Dragene i `Passeringer.drag`: plassene er i `tider`, etter starten og før den siste posten. */
function lesDrag(rå: unknown, antall: number): [plass: number, gikk: number | null][] {
  if (!Array.isArray(rå)) return []
  return (rå as unknown[]).flatMap((x): [number, number | null][] => {
    if (!Array.isArray(x)) return []
    const [plass, gikk] = x as unknown[]
    if (typeof plass !== 'number' || !Number.isInteger(plass) || plass < 1 || plass >= antall - 1) return []
    return [[plass, typeof gikk === 'number' && Number.isFinite(gikk) ? gikk : null]]
  })
}

/** Navnet sporet får av filnavnet: uten endelse, og ikke uendelig langt. */
export function navnFraFil(filnavn: string): string {
  const navn = filnavn.replace(/\.(gpx|fit)$/i, '').trim()
  return (navn || 'Spor').slice(0, 80)
}

// --- GPX ut --------------------------------------------------------------------

function xml(tekst: string): string {
  return tekst.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/**
 * Sporet som GPX, med alle punktene og full presisjon, til Livelox og andre
 * som tar imot spor. Pulsen er bare med når den som ber om fila, skal ha den
 * (innsynet i `/api/personvern`).
 */
export function sporSomGpx(navn: string, punkter: readonly Sporpunkt[], puls: readonly Pulspunkt[] = []): string {
  const slag = new Map(puls)
  const linjer = punkter.map(([lat, lon, t]) => {
    const hr = slag.get(t)
    return (
      `      <trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}"><time>${new Date(t).toISOString()}</time>` +
      (hr === undefined
        ? ''
        : `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`) +
      '</trkpt>'
    )
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="O-løyper" xmlns="http://www.topografix.com/GPX/1/1"${
      puls.length > 0 ? ' xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"' : ''
    }>`,
    '  <trk>',
    `    <name>${xml(navn)}</name>`,
    '    <trkseg>',
    ...linjer,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n')
}

// --- Avspillingen --------------------------------------------------------------

/**
 * Indeksen til det siste punktet med tid ≤ `t`, eller -1 når sporet ikke har
 * begynt. Binærsøk: punktene står i tidsrekkefølge.
 */
export function sistFør(punkter: readonly { t: number }[], t: number): number {
  let lav = 0
  let høy = punkter.length - 1
  let svar = -1
  while (lav <= høy) {
    const midt = (lav + høy) >> 1
    if (punkter[midt].t <= t) {
      svar = midt
      lav = midt + 1
    } else {
      høy = midt - 1
    }
  }
  return svar
}

/** Et punkt i kartet med tiden det ble tatt. */
export interface Tidspunkt {
  x: number
  y: number
  t: number
  /** Meter løpt fra første punkt, når den er regnet ut (avspillingen). */
  m?: number
  /** Farten fram til punktet, m/s, jevnet ut (`medFart` i lib/avspilling.ts). */
  v?: number
  /** Pulsen, slag i minuttet, når sporet har den (`medPuls`). */
  p?: number
}

/** Så langt fra en pulsmåling (ms) kan et punkt være og fortsatt få den. */
const PULS_GJELDER_MS = 15_000

/** Punktene med pulsen (`p`) som ble målt nærmest i tid. Begge rekkene er i tidsrekkefølge. */
export function medPuls(punkter: readonly Tidspunkt[], puls: readonly Pulspunkt[] | undefined): Tidspunkt[] {
  if (!puls || puls.length === 0) return [...punkter]
  let i = 0
  return punkter.map((q) => {
    while (i + 1 < puls.length && Math.abs(puls[i + 1][0] - q.t) <= Math.abs(puls[i][0] - q.t)) i++
    return Math.abs(puls[i][0] - q.t) <= PULS_GJELDER_MS ? { ...q, p: puls[i][1] } : q
  })
}

/** Punktet mellom `a` og `b` ved tiden `t` (a.t < t < b.t). */
function mellom(a: Tidspunkt, b: Tidspunkt, t: number): Tidspunkt {
  const andel = (t - a.t) / (b.t - a.t)
  return {
    x: a.x + (b.x - a.x) * andel,
    y: a.y + (b.y - a.y) * andel,
    t,
    ...(a.m !== undefined && b.m !== undefined ? { m: a.m + (b.m - a.m) * andel } : {}),
    ...(b.v !== undefined ? { v: b.v } : {}),
    ...(b.p !== undefined ? { p: b.p } : {}),
  }
}

/**
 * Sporet slik det står ved tiden `t`: punktene fram til da, med et punkt
 * interpolert mellom de to `t` ligger mellom, så løperen glir framfor å
 * hoppe fra punkt til punkt. Med `hale` bare de siste så mange ms, og
 * starten av halen interpolert på samme måte, så den kortes jevnt inn bak
 * løperen og ikke hopper et helt punkt om gangen. I et hull i sporet
 * (`SPOR_HULL_MS`) begynner halen ved neste punkt, siden det ikke var noe der.
 */
export function sporVed(punkter: readonly Tidspunkt[], t: number, hale: number | null): Tidspunkt[] {
  const i = sistFør(punkter, t)
  if (i < 0) return []
  const fra = hale === null ? 0 : Math.max(0, sistFør(punkter, t - hale))
  const ut = punkter.slice(fra, i + 1)
  const neste = punkter[i + 1]
  const forrige = punkter[i]
  if (neste && neste.t > forrige.t && t > forrige.t) ut.push(mellom(forrige, neste, t))
  if (hale !== null) {
    const start = t - hale
    const a = punkter[fra]
    const b = punkter[fra + 1]
    if (a.t < start && b && b.t > start) {
      if (b.t - a.t > SPOR_HULL_MS) ut.shift()
      else ut[0] = mellom(a, b, start)
    }
  }
  return ut
}

/** Sorterer punktene på tid, stabilt, så et spor fra en rotete fil kan spilles av. */
export function iTidsrekkefølge(punkter: Sporpunkt[]): Sporpunkt[] {
  for (let i = 1; i < punkter.length; i++) {
    if (punkter[i][2] < punkter[i - 1][2]) {
      return punkter
        .map((p, j) => [p, j] as const)
        .sort((a, b) => a[0][2] - b[0][2] || a[1] - b[1])
        .map(([p]) => p)
    }
  }
  return punkter
}
