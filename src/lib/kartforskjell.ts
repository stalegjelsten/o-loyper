import type { Geometry } from 'geojson'
import type { Endringspost } from './kartendringsrapport'
import { X_KONTROLL_1, X_KONTROLL_2, Y_HULL, type Kartobjekt } from './kartobjekt'

/**
 * Hva som skiller to kartfiler, objekt for objekt.
 *
 * Til «Sammenlign kart» (`Kartsammenligning`): det venstre kartet er «før»,
 * det høyre «etter». Nøklene kan ikke brukes — de er plassen i objektindeksen
 * i én bestemt fil, og karttegnerens nye fil har sin egen rekkefølge. Objektene
 * kjennes derfor igjen på innholdet, i tre runder:
 *
 * 1. Samme symbol og samme punkter: uendret.
 * 2. Samme punkter, annet symbol: endret symbol.
 * 3. Samme symbol, i nærheten: flyttet eller endret form.
 * 4. Samme symbol, og omrissene dekker stort sett det samme: endret form.
 *    Det fanger store flater og lange linjer der bare en del er rettet, og
 *    midten derfor har flyttet seg langt.
 *
 * Det som står igjen, er nytt (bare i etter) eller borte (bare i før).
 *
 * De to filene trenger ikke ha samme papir. «Etter» regnes over i «før» sine
 * koordinater med en affin avbildning (`Affin`) før de sammenlignes — det
 * dekker en fil med nytt origo, ny grivasjon eller ny målestokk, og en
 * forskyvning brukeren har dratt kartene i.
 */

/** x' = a·x + b·y + c, y' = d·x + e·y + f, i hundredels millimeter. */
export type Affin = [number, number, number, number, number, number]

export const IDENTITET: Affin = [1, 0, 0, 0, 1, 0]

export type Forskjellsart = 'ny' | 'borte' | 'endret'

export interface Forskjell {
  art: Forskjellsart
  /** Objektet i før-kartet, i før-kartets koordinater. */
  før?: Kartobjekt
  /** Objektet i etter-kartet, i etter-kartets koordinater. */
  etter?: Kartobjekt
  /** «Ny 304 Bekk», «Flyttet 3 m · 403 Åpen mark». */
  hva: string
  /** Midten i før-kartets koordinater, til rekkefølgen og til å finne fram. */
  midt: { x: number; y: number }
}

export interface Forskjellsvalg {
  /** Navn på symbolene, etter symbolnummer. */
  navnFør?: Map<number, string>
  navnEtter?: Map<number, string>
  /** Målestokken i før-kartet, til lengder i meter. */
  målestokk?: number
  /**
   * Hvor langt to punkter kan ligge fra hverandre og likevel være det samme,
   * i hundredels millimeter. OCAD lagrer hele hundredeler, og en fil som er
   * regnet om til et nytt origo eller en ny grivasjon, får avrunding i hvert
   * punkt.
   */
  toleranse?: number
  /** Hvor langt et objekt kan ha flyttet seg og fortsatt regnes som det samme, i hundredels mm. */
  flyttegrense?: number
  /**
   * Punktsymbolene som ikke kan dreies (`lesKartobjekter`). Vinkelen på dem
   * teller ikke: OCAD tegner dem likt uansett.
   */
  faste?: Set<number>
}

const STANDARD_TOLERANSE = 3
const STANDARD_FLYTTEGRENSE = 500
/** Rutene objektene sorteres i for å finnes igjen raskt, i hundredels mm. */
const RUTE = 100

export function påAffin(t: Affin, x: number, y: number): [number, number] {
  return [t[0] * x + t[1] * y + t[2], t[3] * x + t[4] * y + t[5]]
}

/** Dreiningen avbildningen gir, i tidels grader mot klokka. */
function dreiningAv(t: Affin): number {
  return (Math.atan2(t[3], t[0]) * 1800) / Math.PI
}

/** Objektet regnet over med avbildningen: punktene, og dreiningen til et punkt- eller tekstsymbol. */
export function avbildet(o: Kartobjekt, t: Affin): Kartobjekt {
  if (t === IDENTITET) return o
  const drei = dreiningAv(t)
  return {
    ...o,
    // Bare et punktsymbol står i en retning som følger papiret.
    ang: o.type === 1 ? Math.round(o.ang + drei) : o.ang,
    punkter: o.punkter.map((p) => {
      const [x, y] = påAffin(t, p.x, p.y)
      return { ...p, x, y }
    }),
  }
}

/** Ankerpunktene, uten kontrollpunktene i kurvene. */
function ankre(o: Kartobjekt) {
  return o.punkter.filter((p) => (p.xf & (X_KONTROLL_1 | X_KONTROLL_2)) === 0)
}

export function midtenAvObjekt(o: Kartobjekt): { x: number; y: number } {
  const a = ankre(o)
  const ps = a.length > 0 ? a : o.punkter
  let x = 0
  let y = 0
  for (const p of ps) {
    x += p.x
    y += p.y
  }
  return { x: x / Math.max(1, ps.length), y: y / Math.max(1, ps.length) }
}

function vinkelLik(a: number, b: number, tol: number): boolean {
  const d = Math.abs((((a - b) % 3600) + 3600) % 3600)
  return Math.min(d, 3600 - d) <= tol
}

/**
 * Punktene i en flate uten sluttpunkt som gjentar startpunktet i ringen.
 * Noen OCAD-filer lukker hver ring (og hvert hull) med et ekstra punkt likt
 * det første, andre lar den stå åpen — det er den samme flata. «Likt» er
 * innenfor `tol`, så en fil som er regnet om og avrundet i hvert punkt, ikke
 * mister sluttpunktet bare i den ene ringen. Andre objekter
 * får punktene som de er.
 */
export function utenLukkepunkt(o: Kartobjekt, tol = 0): Kartobjekt['punkter'] {
  if (o.type !== 3) return o.punkter
  return ringerAv(o.punkter).flatMap((r) => utenSluttpunkt(r, tol))
}

/** Samme punkter (og samme kurver og hull), med eller uten samme symbol. */
function samePunkter(pa: Kartobjekt['punkter'], pb: Kartobjekt['punkter'], tol: number): boolean {
  if (pa.length !== pb.length) return false
  for (let i = 0; i < pa.length; i++) {
    const p = pa[i]!
    const q = pb[i]!
    if (Math.abs(p.x - q.x) > tol || Math.abs(p.y - q.y) > tol) return false
    if ((p.xf & 3) !== (q.xf & 3) || (p.yf & Y_HULL) !== (q.yf & Y_HULL)) return false
  }
  return true
}

function sammeForm(
  a: Kartobjekt,
  b: Kartobjekt,
  tol: number,
  faste?: Set<number>,
): boolean {
  if (a.type !== b.type) return false
  // Dreiningen betyr noe for punktsymboler; fem tidels grader er avrunding
  // etter en ny grivasjon. Mønstervinkelen i en flate er ikke en endring man
  // ser etter her.
  const dreies = !faste?.has(a.sym) && !faste?.has(b.sym)
  if (a.type === 1 && dreies && !vinkelLik(a.ang, b.ang, 5)) return false
  if (samePunkter(a.punkter, b.punkter, tol)) return true
  if (a.type !== 3) return false
  // En flate kan ha sluttpunktet i den ene fila og ikke i den andre, og ikke
  // nødvendigvis i alle ringene. Hver ring prøves som den er, og uten
  // sluttpunktet på den ene siden, den andre eller begge — et sluttpunkt som
  // ligger akkurat på grensen for «likt startpunktet», kan falle ulikt i to
  // filer.
  const ra = ringerAv(a.punkter)
  const rb = ringerAv(b.punkter)
  if (ra.length !== rb.length) return false
  return ra.every((r, i) => {
    const s = rb[i]!
    if (samePunkter(r, s, tol)) return true
    const ur = utenSluttpunkt(r, tol)
    const us = utenSluttpunkt(s, tol)
    return samePunkter(ur, s, tol) || samePunkter(r, us, tol) || samePunkter(ur, us, tol)
  })
}

/** Punktene delt i ringer: den ytre, så hvert hull (`Y_HULL` på første punkt). */
function ringerAv(punkter: Kartobjekt['punkter']): Kartobjekt['punkter'][] {
  const ut: Kartobjekt['punkter'][] = []
  let start = 0
  for (let i = 1; i <= punkter.length; i++) {
    if (i === punkter.length || punkter[i]!.yf & Y_HULL) {
      ut.push(punkter.slice(start, i))
      start = i
    }
  }
  return ut
}

/** Ringen uten det siste punktet, når det står der ringen begynte. */
function utenSluttpunkt(ring: Kartobjekt['punkter'], tol: number): Kartobjekt['punkter'] {
  const først = ring[0]
  const sist = ring[ring.length - 1]
  if (
    !først ||
    !sist ||
    ring.length <= 3 ||
    Math.abs(sist.x - først.x) > tol ||
    Math.abs(sist.y - først.y) > tol ||
    (sist.xf & (X_KONTROLL_1 | X_KONTROLL_2)) !== 0
  ) {
    return ring
  }
  return ring.slice(0, -1)
}

/** En rutetabell over objektene, på første punkt, så like objekter finnes uten å gå gjennom alle. */
class Rutenett<T extends { o: Kartobjekt }> {
  private ruter = new Map<string, T[]>()
  constructor(
    private nøkkel: (o: Kartobjekt) => string,
    private sted: (o: Kartobjekt) => { x: number; y: number },
    private rute: number,
  ) {}
  private navn(o: Kartobjekt, dx: number, dy: number) {
    const s = this.sted(o)
    return `${this.nøkkel(o)}|${Math.floor(s.x / this.rute) + dx}|${Math.floor(s.y / this.rute) + dy}`
  }
  legg(t: T) {
    const n = this.navn(t.o, 0, 0)
    let l = this.ruter.get(n)
    if (!l) this.ruter.set(n, (l = []))
    l.push(t)
  }
  /** Det første i nabolaget som `passer`, tatt ut av tabellen. */
  ta(o: Kartobjekt, passer: (t: T) => boolean): T | undefined {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const l = this.ruter.get(this.navn(o, dx, dy))
        if (!l) continue
        const i = l.findIndex(passer)
        if (i >= 0) return l.splice(i, 1)[0]
      }
    }
    return undefined
  }
  /** Alle som står igjen. */
  rest(): T[] {
    return [...this.ruter.values()].flat()
  }
}

const førstePunkt = (o: Kartobjekt) => o.punkter[0] ?? { x: 0, y: 0 }

function symbolnavn(navn: Map<number, string> | undefined, sym: number): string {
  return navn?.get(sym) ?? `${Math.floor(sym / 1000)}.${sym % 1000}`
}

function meter(hundredeler: number, målestokk: number): string {
  const m = (hundredeler * målestokk) / 100_000
  return m < 10 ? `${m.toFixed(1).replace('.', ',')} m` : `${Math.round(m)} m`
}

/**
 * Forskjellene mellom `før` og `etter`, ordnet ovenfra og ned, bortover — slik
 * de leses på arket.
 */
export function kartforskjell(
  før: Kartobjekt[],
  etter: Kartobjekt[],
  etterTilFør: Affin = IDENTITET,
  valg: Forskjellsvalg = {},
): Forskjell[] {
  const tol = valg.toleranse ?? STANDARD_TOLERANSE
  const grense = valg.flyttegrense ?? STANDARD_FLYTTEGRENSE
  const målestokk = valg.målestokk ?? 10000

  type Ført = { o: Kartobjekt; original: Kartobjekt }
  // Etter-objektene i før-kartets koordinater, med originalen ved siden av.
  const ettere: Ført[] = etter.map((o) => ({ o: avbildet(o, etterTilFør), original: o }))

  // 1. Uendret: samme symbol og samme punkter.
  const likt = new Rutenett<Ført>((o) => String(o.sym), førstePunkt, RUTE)
  for (const e of ettere) likt.legg(e)
  const igjenFør: Kartobjekt[] = []
  for (const o of før) {
    const funnet = likt.ta(o, (t) => t.o.sym === o.sym && sammeForm(o, t.o, tol, valg.faste))
    if (!funnet) igjenFør.push(o)
  }

  // 2. Samme punkter, annet symbol.
  const form = new Rutenett<Ført>((o) => String(o.type), førstePunkt, RUTE)
  for (const e of likt.rest()) form.legg(e)
  const ut: Forskjell[] = []
  const igjenFør2: Kartobjekt[] = []
  for (const o of igjenFør) {
    const funnet = form.ta(o, (t) => sammeForm(o, t.o, tol, valg.faste))
    if (!funnet) {
      igjenFør2.push(o)
      continue
    }
    ut.push({
      art: 'endret',
      før: o,
      etter: funnet.original,
      hva: `Nytt symbol: ${symbolnavn(valg.navnFør, o.sym)} → ${symbolnavn(valg.navnEtter, funnet.o.sym)}`,
      midt: midtenAvObjekt(o),
    })
  }

  // 3. Samme symbol i nærheten: flyttet eller ny form. Det nærmeste vinner.
  const nær = new Rutenett<Ført>((o) => String(o.sym), midtenAvObjekt, grense)
  const borte: Kartobjekt[] = []
  for (const e of form.rest()) nær.legg(e)
  for (const o of igjenFør2) {
    const m = midtenAvObjekt(o)
    let best: Ført | undefined
    let bestD = Infinity
    nær.ta(o, (t) => {
      const n = midtenAvObjekt(t.o)
      const d = Math.hypot(n.x - m.x, n.y - m.y)
      if (t.o.sym === o.sym && t.o.type === o.type && d <= grense && d < bestD) {
        best = t
        bestD = d
      }
      return false
    })
    if (best) {
      const valgt = best as Ført
      nær.ta(o, (t) => t === valgt)
      ut.push({
        art: 'endret',
        før: o,
        etter: valgt.original,
        hva: `${beskrivEndring(o, valgt.o, tol, målestokk)} · ${symbolnavn(valg.navnFør, o.sym)}`,
        midt: m,
      })
    } else {
      borte.push(o)
    }
  }

  // 4. Samme symbol, omrissene overlapper mest. Det som står igjen, er få, så
  // alle par prøves.
  const nye = nær.rest()
  const boks = (o: Kartobjekt) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const p of o.punkter) {
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x)
      y1 = Math.max(y1, p.y)
    }
    // En loddrett eller vannrett linje har ingen flate; gi den litt bredde.
    return [x0 - tol, y0 - tol, x1 + tol, y1 + tol] as const
  }
  const nyeBokser = nye.map((e) => boks(e.o))
  const brukt = new Set<number>()
  for (const o of borte) {
    const a = boks(o)
    const flateA = (a[2] - a[0]) * (a[3] - a[1])
    let best = -1
    let bestAndel = 0.5
    nye.forEach((e, j) => {
      if (brukt.has(j) || e.o.sym !== o.sym || e.o.type !== o.type || o.type === 1) return
      const b = nyeBokser[j]!
      const bredde = Math.min(a[2], b[2]) - Math.max(a[0], b[0])
      const høyde = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
      if (bredde <= 0 || høyde <= 0) return
      const flateB = (b[2] - b[0]) * (b[3] - b[1])
      const andel = (bredde * høyde) / Math.max(flateA, flateB)
      if (andel > bestAndel) {
        best = j
        bestAndel = andel
      }
    })
    if (best >= 0) {
      brukt.add(best)
      ut.push({
        art: 'endret',
        før: o,
        etter: nye[best]!.original,
        hva: `Ny form · ${symbolnavn(valg.navnFør, o.sym)}`,
        midt: midtenAvObjekt(o),
      })
    } else {
      ut.push({
        art: 'borte',
        før: o,
        hva: `Borte: ${symbolnavn(valg.navnFør, o.sym)}`,
        midt: midtenAvObjekt(o),
      })
    }
  }

  for (const e of nye.filter((_, j) => !brukt.has(j))) {
    ut.push({
      art: 'ny',
      etter: e.original,
      hva: `Ny: ${symbolnavn(valg.navnEtter, e.o.sym)}`,
      midt: midtenAvObjekt(e.o),
    })
  }

  return ordnet(ut)
}

/** «Flyttet 3,2 m», «Ny form», «Dreid 12°». */
function beskrivEndring(a: Kartobjekt, b: Kartobjekt, tol: number, målestokk: number): string {
  if (a.punkter.length === b.punkter.length && a.punkter.length > 0) {
    const dx = b.punkter[0]!.x - a.punkter[0]!.x
    const dy = b.punkter[0]!.y - a.punkter[0]!.y
    const parallell = a.punkter.every((p, i) => {
      const q = b.punkter[i]!
      return Math.abs(q.x - p.x - dx) <= tol && Math.abs(q.y - p.y - dy) <= tol
    })
    if (parallell) {
      if (Math.hypot(dx, dy) <= tol) {
        // Den korteste veien rundt, med én desimal når det er lite. Står
        // punktene likt uten at vinkelen er endret, er det kurvene eller
        // hullene som er det.
        const d = Math.abs((((b.ang - a.ang) % 3600) + 3600) % 3600)
        const grader = Math.min(d, 3600 - d) / 10
        if (grader < 0.5) return 'Ny form'
        return `Dreid ${grader < 10 ? grader.toFixed(1).replace('.', ',') : Math.round(grader)}°`
      }
      return `Flyttet ${meter(Math.hypot(dx, dy), målestokk)}`
    }
  }
  return 'Ny form'
}

/** Ovenfra og ned i bånd på fem centimeter, og bortover i hvert bånd. OCADs y går oppover. */
function ordnet(l: Forskjell[]): Forskjell[] {
  const bånd = 5000
  return l.sort((a, b) => {
    const ba = Math.floor(-a.midt.y / bånd)
    const bb = Math.floor(-b.midt.y / bånd)
    return ba - bb || a.midt.x - b.midt.x
  })
}

/** Hvor mange av hvert slag. */
export function opptelling(l: Forskjell[]): Record<Forskjellsart, number> {
  const n = { ny: 0, borte: 0, endret: 0 }
  for (const f of l) n[f.art]++
  return n
}

/**
 * Objektet som GeoJSON-geometri, med `pos` fra hundredels millimeter til det
 * rommet det skal tegnes i. Kurvene tegnes gjennom ankerpunktene — det er
 * nok til å se hvor noe er, og hva slags form det har.
 */
export function geometri(
  o: Kartobjekt,
  pos: (x: number, y: number) => [number, number],
): Geometry {
  if (o.punkter.length === 0) {
    return { type: 'MultiLineString', coordinates: [] }
  }
  if (o.type === 1 || o.punkter.length === 1) {
    const p = o.punkter[0]!
    return { type: 'Point', coordinates: pos(p.x, p.y) }
  }
  const ringer: [number, number][][] = [[]]
  for (const p of o.punkter) {
    if ((p.xf & (X_KONTROLL_1 | X_KONTROLL_2)) !== 0) continue
    if ((p.yf & Y_HULL) !== 0 && ringer[ringer.length - 1]!.length > 0) ringer.push([])
    ringer[ringer.length - 1]!.push(pos(p.x, p.y))
  }
  const brukbare = ringer.filter((r) => r.length >= 2)
  if (o.type === 3 && brukbare.length > 0 && brukbare.every((r) => r.length >= 3)) {
    return {
      type: 'Polygon',
      coordinates: brukbare.map((r) => {
        const første = r[0]!
        const siste = r[r.length - 1]!
        return første[0] === siste[0] && første[1] === siste[1] ? r : [...r, første]
      }),
    }
  }
  return brukbare.length === 1
    ? { type: 'LineString', coordinates: brukbare[0]! }
    : { type: 'MultiLineString', coordinates: brukbare }
}

/** Hva en forskjell heter i rapporten til karttegneren. */
const SLAG: Record<Forskjellsart, Endringspost['slag']> = { ny: 'ny', borte: 'slettet', endret: 'endret' }

/**
 * Nøkkelen en forskjell huskes på (valgt til rapporten, kommentaren). Den
 * bygger på plassen objektene har i hver sin fil, så den står seg når
 * forskjellene regnes på nytt med en annen forskyvning.
 */
export function forskjellsnøkkel(f: Forskjell): string {
  return `${f.art}:${f.før?.nøkkel ?? ''}:${f.etter?.nøkkel ?? ''}`
}

/**
 * De valgte forskjellene som poster i rapporten til karttegneren
 * (lib/kartendringsrapport.ts), nummerert i den rekkefølgen de står.
 * Etter-objektene regnes over i før-kartets millimeter, så oversikten og
 * posisjonene i GPX og GeoJSON stemmer; originalen følger med til etter-ruta.
 */
export function endringsposterFra(
  valgte: { forskjell: Forskjell; kommentar?: string }[],
  etterTilFør: Affin = IDENTITET,
): Endringspost[] {
  const samme = etterTilFør.every((v, i) => Math.abs(v - IDENTITET[i]!) < 1e-9)
  return valgte.map(({ forskjell: f, kommentar }, i) => ({
    nr: i + 1,
    slag: SLAG[f.art],
    før: f.før,
    etter: f.etter && (samme ? f.etter : avbildet(f.etter, etterTilFør)),
    ...(f.etter && !samme ? { etterIEgetKart: f.etter } : {}),
    ...(kommentar?.trim() ? { kommentar: kommentar.trim() } : {}),
  }))
}

/** Den motsatte avbildningen. */
export function invers(t: Affin): Affin {
  const [a, b, c, d, e, f] = t
  const det = a * e - b * d
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return IDENTITET
  return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det]
}
