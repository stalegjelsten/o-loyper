import type { Omriss } from './kartarkiv'

/**
 * Grunneierne på et kart i kartarkivet: eiendommene kartet dekker, og hvem
 * som eier dem, til å be om lov før et løp.
 *
 * Felles for appen og serveren (`server/src/eiendommer.ts`), uten React.
 *
 * Eiendommene hentes fra Matrikkelen hos Kartverket (WFS-en «Matrikkelen –
 * Eiendomskart Teig», åpen): teigene innenfor omrisset av kartet, med
 * gårds- og bruksnummer, bruksnavnet og arealet. Hvem som eier dem
 * (hjemmelshaverne i grunnboka), er ikke åpne data, og fylles inn for hånd;
 * hver eiendom har en lenke til «Se eiendom» hos Kartverket, der eierne
 * står (`seEiendomLenke`).
 */

/** Matrikkelnummeret: kommune, gårds-, bruks-, feste- og seksjonsnummer. */
export interface Matrikkelnummer {
  kommunenummer: string
  gnr: number
  bnr: number
  fnr: number
  snr: number
}

/**
 * Hvem som eier eiendommen, i grove trekk. Det står ikke i åpne data, og
 * velges for hånd; `null` er ikke valgt.
 */
export type Eiertype = 'privat' | 'kommune' | 'fylke' | 'stat' | 'annet'

export const EIERTYPER: { verdi: Eiertype; navn: string; farge: string }[] = [
  { verdi: 'privat', navn: 'Privat', farge: '#2e7d32' },
  { verdi: 'kommune', navn: 'Kommunen', farge: '#1565c0' },
  { verdi: 'fylke', navn: 'Fylket', farge: '#00838f' },
  { verdi: 'stat', navn: 'Staten', farge: '#6a1b9a' },
  { verdi: 'annet', navn: 'Annet (lag, sameie, selskap …)', farge: '#5d4037' },
]

/** Fargen til en eiendom uten eiertype, med eier skrevet inn, og uten noe. */
export const FARGE_MED_EIER = '#2e7d32'
export const FARGE_UKJENT = '#f9a825'

export function lesEiertype(v: unknown): Eiertype | null {
  return EIERTYPER.some((t) => t.verdi === v) ? (v as Eiertype) : null
}

export function eiertypenavn(t: Eiertype | null | undefined): string {
  return EIERTYPER.find((e) => e.verdi === t)?.navn ?? ''
}

/** Fargen eiendommen tegnes med i oversiktskartet. */
export function eiendomsfarge(g: Pick<Grunneier, 'eiertype' | 'eier'> | undefined): string {
  if (g?.eiertype) return EIERTYPER.find((e) => e.verdi === g.eiertype)?.farge ?? FARGE_MED_EIER
  return g?.eier.trim() ? FARGE_MED_EIER : FARGE_UKJENT
}

/**
 * Åpne kartlag som sier noe om at det offentlige har hånd om grunnen: de
 * statlig sikra friluftslivsområdene (Miljødirektoratet: staten har kjøpt
 * grunnen eller har en avtale om bruken) og Forsvarets skyte- og
 * øvingsfelt (Forsvarsbygg). Et hint, ikke et svar på hvem som eier: grunnen
 * i et sikra område kan være privat, med en avtale.
 */
export type Offentligslag = 'friluftsliv' | 'forsvaret'

export const OFFENTLIGE_SLAG: { verdi: Offentligslag; navn: string; farge: string }[] = [
  { verdi: 'friluftsliv', navn: 'Statlig sikra friluftslivsområde', farge: '#00695c' },
  { verdi: 'forsvaret', navn: 'Forsvarets skyte- og øvingsfelt', farge: '#c62828' },
]

export function offentligslag(slag: Offentligslag) {
  return OFFENTLIGE_SLAG.find((s) => s.verdi === slag)!
}

/** At en eiendom ligger i et slikt område. */
export interface Offentligmerke {
  slag: Offentligslag
  navn: string
}

/** Et område fra et av de åpne kartlagene, klippet til kartet. */
export interface OffentligOmråde extends Offentligmerke {
  /** Faktaarket hos Miljødirektoratet, når det finnes. */
  lenke: string | null
  /** Ytterkantene, `[lon, lat]`. */
  ringer: Omriss[]
}

/** En eiendom fra Matrikkelen, med teigene den har i kartet. */
export interface Eiendom extends Matrikkelnummer {
  nøkkel: string
  /** Navnet på bruket, som «Nordre Haugen», eller tomt. */
  bruksnavn: string
  /** Grunneiendom, Seksjon, Festegrunn, Jordsameie … */
  slag: string
  kommunenavn: string
  /** Kvadratmeter, summen av teigene (hele teigene, også utenfor kartet). */
  arealM2: number
  /** Ytterkanten av hver teig, `[lon, lat]`, forenklet. */
  teiger: Omriss[]
  /** Områdene i de åpne kartlagene eiendommen ligger i (`merkEiendommer`). */
  offentlig?: Offentligmerke[]
}

/** En eiendom på kartet, med det som er skrevet inn om eieren. */
export interface Grunneier extends Matrikkelnummer {
  nøkkel: string
  bruksnavn: string
  slag: string
  kommunenavn: string
  arealM2: number
  /** Hvem som eier eiendommen. */
  eier: string
  /** Telefon, e-post eller adresse. */
  kontakt: string
  /** Fritekst: hva eieren har sagt, hvor man ikke får gå … */
  merknad: string
  /** Privat, kommunen, staten …, valgt for hånd, eller `null`. */
  eiertype: Eiertype | null
  /** Områdene i de åpne kartlagene eiendommen lå i ved siste henting. */
  offentlig: Offentligmerke[]
}

/** Flest eiendommer som tas vare på for ett kart. */
export const MAKS_GRUNNEIERE = 2500
export const MAKS_EIER = 200
export const MAKS_KONTAKT = 300
export const MAKS_GRUNNEIERMERKNAD = 1000
/** Flest punkter i en teig som sendes til oversiktskartet. */
export const MAKS_TEIGPUNKTER = 80

export function matrikkelnøkkel(m: Matrikkelnummer): string {
  return `${m.kommunenummer}-${m.gnr}/${m.bnr}/${m.fnr}/${m.snr}`
}

/** «44/3», «44/3/2» med festenummer og «44/3/0/5» med seksjonsnummer. */
export function matrikkeltekst(m: Matrikkelnummer): string {
  if (m.snr) return `${m.gnr}/${m.bnr}/${m.fnr}/${m.snr}`
  if (m.fnr) return `${m.gnr}/${m.bnr}/${m.fnr}`
  return `${m.gnr}/${m.bnr}`
}

/** Eiendommen i «Se eiendom» hos Kartverket, der hjemmelshaverne står. */
export function seEiendomLenke(m: Matrikkelnummer): string {
  return `https://seeiendom.kartverket.no/eiendom/${m.kommunenummer}/${m.gnr}/${m.bnr}/${m.fnr}/${m.snr}`
}

/** Arealet som tekst: «850 m²», «12,4 daa». */
export function arealtekst(m2: number): string {
  if (m2 < 1000) return `${Math.round(m2)} m²`
  const daa = m2 / 1000
  return `${daa.toLocaleString('nb-NO', { maximumFractionDigits: daa < 100 ? 1 : 0 })} daa`
}

/** Om noe er skrevet inn om eieren. */
export function harOpplysninger(
  g: Pick<Grunneier, 'eier' | 'kontakt' | 'merknad'> & { eiertype?: Eiertype | null },
): boolean {
  return Boolean(g.eier.trim() || g.kontakt.trim() || g.merknad.trim() || g.eiertype)
}

/**
 * Grensene for «Slå sammen små private eiendommer» i grunneierlista, i m²
 * (0 er av). En boligtomt er sjelden over 2 daa.
 */
export const SMÅ_GRENSER = [0, 1000, 2000, 5000] as const
export type SmåGrense = (typeof SMÅ_GRENSER)[number]
export const STANDARD_SMÅ_GRENSE: SmåGrense = 2000
/** De små private eiendommene i oversiktskartet: én flate uten grenser imellom. */
export const FARGE_SMÅ = '#8d8d8d'

export function lesSmåGrense(v: unknown): SmåGrense | null {
  const n = typeof v === 'string' ? Number(v) : v
  return SMÅ_GRENSER.find((g) => g === n) ?? null
}

/**
 * Om eiendommen slås sammen med de andre små private i lista: mindre enn
 * grensen, ikke i et offentlig område, ikke merket som noe annet enn privat,
 * og uten eier, kontakt eller merknad — det som er skrevet om en eiendom,
 * skal synes.
 */
export function erSmåPrivat(g: Grunneier, grense: number): boolean {
  return (
    grense > 0 &&
    g.arealM2 > 0 &&
    g.arealM2 < grense &&
    (g.eiertype === null || g.eiertype === 'privat') &&
    g.offentlig.length === 0 &&
    !g.eier.trim() &&
    !g.kontakt.trim() &&
    !g.merknad.trim()
  )
}

function sammenlign(a: Matrikkelnummer, b: Matrikkelnummer): number {
  return (
    a.kommunenummer.localeCompare(b.kommunenummer) ||
    a.gnr - b.gnr ||
    a.bnr - b.bnr ||
    a.fnr - b.fnr ||
    a.snr - b.snr
  )
}

/**
 * Lista etter en ny henting: hver eiendom fra Matrikkelen, med det som alt
 * var skrevet inn om den. En eiendom som ikke ble funnet igjen (delt opp,
 * slått sammen, eller kartet er byttet), står videre bare når noe er skrevet
 * inn om den — da skal det ikke forsvinne stille.
 */
export function flettGrunneiere(gamle: readonly Grunneier[], eiendommer: readonly Eiendom[]): Grunneier[] {
  const før = new Map(gamle.map((g) => [g.nøkkel, g]))
  const ut: Grunneier[] = []
  const sett = new Set<string>()
  for (const e of eiendommer) {
    if (sett.has(e.nøkkel)) continue
    sett.add(e.nøkkel)
    const g = før.get(e.nøkkel)
    ut.push({
      nøkkel: e.nøkkel,
      kommunenummer: e.kommunenummer,
      gnr: e.gnr,
      bnr: e.bnr,
      fnr: e.fnr,
      snr: e.snr,
      bruksnavn: e.bruksnavn,
      slag: e.slag,
      kommunenavn: e.kommunenavn,
      arealM2: e.arealM2,
      eier: g?.eier ?? '',
      kontakt: g?.kontakt ?? '',
      merknad: g?.merknad ?? '',
      eiertype: g?.eiertype ?? null,
      // Uten merker fra denne hentingen (kartlagene svarte ikke) står de gamle.
      offentlig: e.offentlig ?? g?.offentlig ?? [],
    })
  }
  for (const g of gamle) {
    if (!sett.has(g.nøkkel) && harOpplysninger(g)) ut.push(g)
  }
  return ut.sort(sammenlign).slice(0, MAKS_GRUNNEIERE)
}

/** De som ikke ble funnet igjen i Matrikkelen sist, til å merke dem. */
export function ikkeFunnet(liste: readonly Grunneier[], eiendommer: readonly Eiendom[]): Set<string> {
  const funnet = new Set(eiendommer.map((e) => e.nøkkel))
  return new Set(liste.filter((g) => !funnet.has(g.nøkkel)).map((g) => g.nøkkel))
}

const tekst = (v: unknown, maks: number) => (typeof v === 'string' ? v.slice(0, maks) : '')
const heltall = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1_000_000 ? v : null

/** Leser lista fra serveren eller appen; det som ikke holder, faller bort. */
export function lesGrunneiere(verdi: unknown): Grunneier[] {
  if (!Array.isArray(verdi)) return []
  const ut: Grunneier[] = []
  const sett = new Set<string>()
  for (const v of verdi.slice(0, MAKS_GRUNNEIERE)) {
    if (!v || typeof v !== 'object') continue
    const r = v as Record<string, unknown>
    const kommunenummer = typeof r.kommunenummer === 'string' && /^\d{4}$/.test(r.kommunenummer)
      ? r.kommunenummer
      : null
    const gnr = heltall(r.gnr)
    const bnr = heltall(r.bnr)
    if (!kommunenummer || gnr === null || bnr === null) continue
    const m = { kommunenummer, gnr, bnr, fnr: heltall(r.fnr) ?? 0, snr: heltall(r.snr) ?? 0 }
    const nøkkel = matrikkelnøkkel(m)
    if (sett.has(nøkkel)) continue
    sett.add(nøkkel)
    ut.push({
      ...m,
      nøkkel,
      bruksnavn: tekst(r.bruksnavn, 200),
      slag: tekst(r.slag, 60),
      kommunenavn: tekst(r.kommunenavn, 100),
      arealM2: typeof r.arealM2 === 'number' && Number.isFinite(r.arealM2) && r.arealM2 >= 0 ? r.arealM2 : 0,
      eier: tekst(r.eier, MAKS_EIER),
      kontakt: tekst(r.kontakt, MAKS_KONTAKT),
      merknad: tekst(r.merknad, MAKS_GRUNNEIERMERKNAD),
      eiertype: lesEiertype(r.eiertype),
      offentlig: lesMerker(r.offentlig),
    })
  }
  return ut
}

function lesMerker(v: unknown): Offentligmerke[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 10).flatMap((m) => {
    const r = (m ?? {}) as Record<string, unknown>
    const slag = OFFENTLIGE_SLAG.find((s) => s.verdi === r.slag)?.verdi
    return slag ? [{ slag, navn: tekst(r.navn, 200) }] : []
  })
}

/** Merkene som tekst: «Statlig sikra friluftslivsområde «Kolsåstoppen»». */
export function merketekst(m: Offentligmerke): string {
  return m.navn ? `${offentligslag(m.slag).navn} «${m.navn}»` : offentligslag(m.slag).navn
}

/** Lista slik den lagres: trimmet. */
export function rensGrunneiere(liste: readonly Grunneier[]): Grunneier[] {
  return liste.map((g) => ({
    ...g,
    eier: g.eier.trim(),
    kontakt: g.kontakt.trim(),
    merknad: g.merknad.trim(),
  }))
}

/** Lista som CSV (semikolon, som Excel på norsk venter), til brev og utsendinger. */
export function grunneiereCsv(liste: readonly Grunneier[]): string {
  const felt = (v: string | number) => {
    const s = String(v)
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const hode = [
    'Kommune',
    'Kommunenr',
    'Gnr/bnr',
    'Bruksnavn',
    'Slag',
    'Areal (m²)',
    'Eiertype',
    'Eier',
    'Kontakt',
    'Merknad',
    'Offentlige områder',
    'Se eiendom',
  ]
  const rader = liste.map((g) => [
    g.kommunenavn,
    g.kommunenummer,
    matrikkeltekst(g),
    g.bruksnavn,
    g.slag,
    Math.round(g.arealM2),
    eiertypenavn(g.eiertype),
    g.eier,
    g.kontakt,
    g.merknad,
    g.offentlig.map(merketekst).join(', '),
    seEiendomLenke(g),
  ])
  return [hode, ...rader].map((r) => r.map(felt).join(';')).join('\r\n') + '\r\n'
}

// --- Matrikkelen: GML fra WFS-en ---------------------------------------------

const avTag = (xml: string, navn: string): string | null => {
  const m = new RegExp(`<app:${navn}>([^<]*)</app:${navn}>`).exec(xml)
  return m ? m[1].trim() : null
}

const tall = (v: string | null, standard = 0) => {
  const n = v === null ? NaN : Number(v)
  return Number.isFinite(n) ? n : standard
}

const avEntiteter = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

/** Store bokstaver i Matrikkelen («NORDRE HAUGEN») blir «Nordre Haugen». */
export function penNavn(s: string): string {
  if (!s || s !== s.toUpperCase()) return s
  return s.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, før: string, b: string) => før + b.toUpperCase())
}

/**
 * Teigene i et svar fra WFS-en, gruppert per eiendom. Koordinatene i
 * `posList` er bredde før lengde (EPSG:4326 i GML 3.2). Uten XML-parser, så
 * serveren kan bruke den.
 */
export function lesTeigerGml(xml: string): Eiendom[] {
  const eiendommer = new Map<string, Eiendom>()
  for (const del of xml.split(/<app:Teig[\s>]/).slice(1)) {
    const teig = del.split('</app:Teig>')[0]
    const ytre = /<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]*)<\/gml:posList>/.exec(teig)
    const ring = ytre ? lesPosList(ytre[1]) : []
    const areal = tall(avTag(teig, 'lagretBeregnetAreal'))
    const kommunenavn = penNavn(avEntiteter(avTag(teig, 'kommunenavn') ?? ''))
    for (const blokk of teig.split('<app:Matrikkelenhet>').slice(1)) {
      const enhet = blokk.split('</app:Matrikkelenhet>')[0]
      const kommunenummer = avTag(enhet, 'kommunenummer')
      const gnr = tall(avTag(enhet, 'gardsnummer'), -1)
      const bnr = tall(avTag(enhet, 'bruksnummer'), -1)
      // 0/0 er grunn uten matrikkelnummer (veier, vann).
      if (!kommunenummer || gnr <= 0 || bnr < 0) continue
      // Seksjonene i et eierseksjonssameie står på den samme grunnen: de blir
      // én eiendom, sameiet, så hver leilighet ikke får sin egen rad.
      const seksjon = tall(avTag(enhet, 'seksjonsnummer')) > 0
      const m: Matrikkelnummer = {
        kommunenummer,
        gnr,
        bnr,
        fnr: tall(avTag(enhet, 'festenummer')),
        snr: 0,
      }
      const nøkkel = matrikkelnøkkel(m)
      const e =
        eiendommer.get(nøkkel) ??
        ({
          ...m,
          nøkkel,
          bruksnavn: penNavn(avEntiteter(avTag(enhet, 'bruksnavn') ?? '')),
          slag: seksjon ? 'Eierseksjonssameie' : (avTag(enhet, 'matrikkelenhetstype') ?? ''),
          kommunenavn,
          arealM2: 0,
          teiger: [],
        } satisfies Eiendom)
      // Seksjonene deler teigen: den telles og tegnes én gang.
      const ny = forenkle(ring, MAKS_TEIGPUNKTER)
      const fins = e.teiger.some((t) => JSON.stringify(t) === JSON.stringify(ny))
      if (!fins) e.arealM2 += areal
      if (ring.length >= 3 && !fins) e.teiger.push(ny)
      eiendommer.set(nøkkel, e)
    }
  }
  return [...eiendommer.values()].sort(sammenlign)
}

function lesPosList(s: string): Omriss {
  const tall = s.trim().split(/\s+/).map(Number)
  const ut: Omriss = []
  for (let i = 0; i + 1 < tall.length; i += 2) {
    const [lat, lon] = [tall[i], tall[i + 1]]
    if (Number.isFinite(lat) && Number.isFinite(lon)) ut.push([lon, lat])
  }
  // GML gjentar det første punktet til slutt; omrissene her gjør ikke det.
  if (ut.length > 1) {
    const [a, b] = [ut[0], ut[ut.length - 1]]
    if (a[0] === b[0] && a[1] === b[1]) ut.pop()
  }
  return ut
}

/** Ringen med høyst `maks` punkter: Douglas–Peucker med økende toleranse, avrundet til 6 desimaler. */
export function forenkle(ring: Omriss, maks: number): Omriss {
  let toleranse = 2e-6
  let ut = ring
  while (ut.length > maks && toleranse < 1) {
    ut = douglasPeucker(ring, toleranse)
    toleranse *= 2
  }
  return ut.map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6])
}

function douglasPeucker(p: Omriss, toleranse: number): Omriss {
  if (p.length < 4) return p
  const behold = new Uint8Array(p.length)
  behold[0] = behold[p.length - 1] = 1
  const stakk: [number, number][] = [[0, p.length - 1]]
  while (stakk.length) {
    const [a, b] = stakk.pop()!
    let størst = 0
    let hvor = -1
    for (let i = a + 1; i < b; i++) {
      const d = avstandTilLinje(p[i], p[a], p[b])
      if (d > størst) {
        størst = d
        hvor = i
      }
    }
    if (hvor >= 0 && størst > toleranse) {
      behold[hvor] = 1
      stakk.push([a, hvor], [hvor, b])
    }
  }
  const ut = p.filter((_, i) => behold[i])
  return ut.length >= 3 ? ut : p.slice(0, 3)
}

function avstandTilLinje(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

// --- Hva som ligger i kartet -------------------------------------------------

/** Rektangelet rundt omrisset: `[vest, sør, øst, nord]`. */
export function omrissBoks(omriss: Omriss): [number, number, number, number] {
  let [v, s, ø, n] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of omriss) {
    v = Math.min(v, x)
    ø = Math.max(ø, x)
    s = Math.min(s, y)
    n = Math.max(n, y)
  }
  return [v, s, ø, n]
}

function inni(p: [number, number], ring: Omriss): boolean {
  let inne = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inne = !inne
  }
  return inne
}

function krysser(a: [number, number], b: [number, number], c: [number, number], d: [number, number]) {
  const o = (p: [number, number], q: [number, number], r: [number, number]) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)
}

/** Om to ringer har noe felles: et punkt i den andre, eller kanter som krysser. */
export function overlapper(a: Omriss, b: Omriss): boolean {
  const [av, as, aø, an] = omrissBoks(a)
  const [bv, bs, bø, bn] = omrissBoks(b)
  if (av > bø || bv > aø || as > bn || bs > an) return false
  if (a.some((p) => inni(p, b)) || b.some((p) => inni(p, a))) return true
  for (let i = 0; i < a.length; i++) {
    const [p1, p2] = [a[i], a[(i + 1) % a.length]]
    for (let j = 0; j < b.length; j++) {
      if (krysser(p1, p2, b[j], b[(j + 1) % b.length])) return true
    }
  }
  return false
}

/** Eiendommene med minst én teig i kartet, og bare de teigene. */
export function eiendommerIKartet(eiendommer: readonly Eiendom[], omriss: Omriss): Eiendom[] {
  return eiendommer.flatMap((e) => {
    const teiger = e.teiger.filter((t) => overlapper(t, omriss))
    return teiger.length ? [{ ...e, teiger }] : []
  })
}

// --- Offentlige områder ------------------------------------------------------

/** Andelen av punktene i `a` som ligger inni `b`. */
function andelInni(a: Omriss, b: Omriss): number {
  if (a.length === 0) return 0
  return a.filter((p) => inni(p, b)).length / a.length
}

/**
 * Om en teig ligger i et område: det meste av teigen er inni, eller området
 * ligger inni teigen. Grensene kommer fra ulike kilder og møtes sjelden helt,
 * så en teig som bare grenser til området, teller ikke.
 */
export function teigIOmråde(teig: Omriss, ring: Omriss): boolean {
  const [av, as, aø, an] = omrissBoks(teig)
  const [bv, bs, bø, bn] = omrissBoks(ring)
  if (av > bø || bv > aø || as > bn || bs > an) return false
  return andelInni(teig, ring) > 0.5 || andelInni(ring, teig) > 0.5
}

/** Eiendommene med merke for hvert område de ligger i. */
export function merkEiendommer(eiendommer: readonly Eiendom[], områder: readonly OffentligOmråde[]): Eiendom[] {
  return eiendommer.map((e) => {
    const offentlig = områder
      .filter((o) => e.teiger.some((t) => o.ringer.some((r) => teigIOmråde(t, r))))
      .map((o) => ({ slag: o.slag, navn: o.navn }))
    const unike = offentlig.filter(
      (m, i) => offentlig.findIndex((n) => n.slag === m.slag && n.navn === m.navn) === i,
    )
    return { ...e, offentlig: unike }
  })
}

/** De statlig sikra friluftslivsområdene som GeoJSON fra Miljødirektoratet (ArcGIS). */
export function lesFriluftslivGeojson(json: unknown): OffentligOmråde[] {
  const features = (json as { features?: unknown[] } | null)?.features
  if (!Array.isArray(features)) return []
  return features.flatMap((f) => {
    const { properties, geometry } = (f ?? {}) as {
      properties?: Record<string, unknown>
      geometry?: { type?: string; coordinates?: unknown }
    }
    const ringer = ytreRinger(geometry)
    if (ringer.length === 0) return []
    const faktaark = properties?.faktaark
    return [
      {
        slag: 'friluftsliv' as const,
        navn: typeof properties?.omraade_navn === 'string' ? properties.omraade_navn.trim() : '',
        lenke: typeof faktaark === 'string' && /^https?:\/\//.test(faktaark) ? faktaark : null,
        ringer,
      },
    ]
  })
}

function ytreRinger(geometry: { type?: string; coordinates?: unknown } | undefined): Omriss[] {
  const polygoner =
    geometry?.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry?.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)
        ? geometry.coordinates
        : []
  return polygoner.flatMap((p) => {
    const ytre = Array.isArray(p) ? p[0] : null
    if (!Array.isArray(ytre)) return []
    const ring = ytre.filter(
      (q): q is [number, number] =>
        Array.isArray(q) && typeof q[0] === 'number' && typeof q[1] === 'number',
    )
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) {
      ring.pop()
    }
    return ring.length >= 3 ? [forenkle(ring, MAKS_OMRÅDEPUNKTER)] : []
  })
}

/** Flest punkter i ytterkanten av et offentlig område. */
export const MAKS_OMRÅDEPUNKTER = 400

/** Forsvarets skyte- og øvingsfelt fra WFS-en til Forsvarsbygg (GML, bredde før lengde). */
export function lesSkytefeltGml(xml: string): OffentligOmråde[] {
  return xml
    .split(/<app:SkyteOgØvingsfelt[\s>]/)
    .slice(1)
    .flatMap((del) => {
      const felt = del.split('</app:SkyteOgØvingsfelt>')[0]
      const ringer = [...felt.matchAll(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]*)<\/gml:posList>/g)]
        .map((m) => lesPosList(m[1]))
        .filter((r) => r.length >= 3)
        .map((r) => forenkle(r, MAKS_OMRÅDEPUNKTER))
      if (ringer.length === 0) return []
      return [
        {
          slag: 'forsvaret' as const,
          navn: avEntiteter(avTag(felt, 'skytefeltNavn') ?? ''),
          lenke: null,
          ringer,
        },
      ]
    })
}
