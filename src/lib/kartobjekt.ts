import { innenfor, ocadPolylinjer } from './trykk/bane'
import type { Polylinje } from './trykk/bane'
import type { Boks } from './types'
export type { Boks }

/**
 * Kartobjekter og kartutkastet: redigeringsmodellen for bakgrunnskartet.
 *
 * Et OCAD-kart er en lang rekke objekter — en stein, en sti, et hogstfelt —
 * som hver viser til et symbol og har en punktrekke. Å redigere kartet er å
 * legge til, endre og fjerne slike objekter. Symbolene, fargene og resten av
 * fila røres ikke.
 *
 * Utkastet holder derfor ikke et helt kart, bare forskjellen fra kartfila det
 * bygger på: objektene som er nye, de som er endret, og de som er slettet.
 * Det er lite nok til å lagres for hvert grep, og det er nøyaktig det
 * `skrivKartendringer` i ocadKartSkriv.ts trenger for å patche fila.
 */

/** OCADs objekttyper. Tekst (4–6) og rektangel (7) kan flyttes og slettes. */
export const PUNKTOBJEKT = 1
export const LINJEOBJEKT = 2
export const FLATEOBJEKT = 3

/** Flagg på x-koordinaten. */
export const X_KONTROLL_1 = 1
export const X_KONTROLL_2 = 2
/** Flagg på y-koordinaten. */
export const Y_HULL = 2

/**
 * Ett punkt i et objekt, i hundredels millimeter på kartet — OCADs egen enhet,
 * med y oppover. `xf` og `yf` er flaggene OCAD legger i de nederste åtte
 * bitene: bézierkontrollpunkt, hjørne, første punkt i et hull, strekpunkt.
 */
export interface Kartpunkt {
  x: number
  y: number
  xf: number
  yf: number
}

export interface Kartobjekt {
  /**
   * Plassen i objektindeksen i kartfila, som er det eneste som skiller to
   * like objekter. Et nytt objekt har et negativt tall til det er skrevet.
   */
  nøkkel: number
  /** Symbolnummeret slik OCAD lagrer det: 101.0 er 101000. */
  sym: number
  type: number
  /** Dreining i tidels grader, mot klokka. */
  ang: number
  punkter: Kartpunkt[]
}

/** Forskjellen mellom kartfila og kartet slik det er redigert. */
export interface Kartutkast {
  nye: Kartobjekt[]
  /** Endrede objekter, på nøkkelen de har i kartfila. */
  endret: Record<number, Kartobjekt>
  slettet: number[]
  /**
   * Kartversjonene endringer er flettet inn fra (lib/kartfletting.ts). Følger
   * med til kartversjonen som lages, så de ikke foreslås igjen.
   */
  overførtFra?: string[]
  /**
   * Endringene som hører sammen for den som retter, hver med en kommentar til
   * karttegneren (lib/kartretting.ts). Følger med til kartversjonen.
   */
  rettinger?: Kartretting[]
  /**
   * Det som ikke kunne følge med da utkastet ble flyttet til en ny
   * kartversjon (lib/utkastflytting.ts), til brukeren har valgt. En del av
   * utkastet, så valgene kan angres og ingenting forsvinner imens.
   */
  konflikter?: Utkastkonflikt[]
}

/**
 * Et objekt brukeren har endret i utkastet, og som er endret, slettet eller
 * mangler symbol i kartversjonen utkastet ble flyttet til.
 */
export interface Utkastkonflikt {
  id: string
  art: 'ny' | 'endret' | 'slettet'
  /**
   * `endret` og `slettet`: det den andre har gjort med objektet. `symbol`:
   * symbolet finnes ikke i kartversjonen. `egen`: brukeren har selv endret
   * objektet i et annet utkast på den nye versjonen.
   */
  grunn: 'endret' | 'slettet' | 'symbol' | 'egen'
  /** Objektet slik det var før brukeren endret det. */
  før?: Kartobjekt
  /** Slik brukeren vil ha det. Mangler når brukeren slettet det. */
  min?: Kartobjekt
  /** Slik det står i kartversjonen nå, med nøkkelen der. Mangler når det er borte. */
  deres?: Kartobjekt
  /** Kartrettingen endringen hørte til. */
  retting?: string
  /**
   * Nøkkelen objektet har i kartversjonen i bruk, også når det er slettet der.
   * Mangler når den ikke er kjent: da tegnes brukerens utgave som et nytt objekt.
   */
  nøkkel?: number
  /** Hvem som gjorde det andre, når det skjedde i det felles utkastet. */
  av?: string
}

/**
 * En kartretting: det som for et menneske er én endring — noe tatt bort,
 * noe lagt til og noe justert på samme sted — med én kommentar. Den står som
 * én post i rapporten til karttegneren, med kartet før og etter.
 */
export interface Kartretting {
  id: string
  kommentar: string
  /**
   * Objektene i rettingen, på nøkkelen de har i utkastet: negativ for et nytt
   * objekt, kartfilas nøkkel for et endret eller slettet.
   */
  nøkler: number[]
}

export const TOMT_UTKAST: Kartutkast = { nye: [], endret: {}, slettet: [] }

export function erTomt(u: Kartutkast): boolean {
  return u.nye.length === 0 && u.slettet.length === 0 && Object.keys(u.endret).length === 0
}

/** Om det er noe å ta vare på: endringer, eller konflikter som ikke er avgjort. */
export function harInnhold(u: Kartutkast): boolean {
  return !erTomt(u) || (u.konflikter?.length ?? 0) > 0
}

export function antallEndringer(u: Kartutkast): number {
  return u.nye.length + u.slettet.length + Object.keys(u.endret).length
}

/**
 * En nøkkel til et nytt objekt: et tilfeldig negativt tall, så to som tegner i
 * det samme utkastet hver for seg, også uten dekning, aldri får den samme
 * (lib/kartutkastsynk.ts). 48 bit får plass i et vanlig tall.
 */
function nyNøkkel(): number {
  return -1 - Math.floor(Math.random() * 2 ** 48)
}

/** Legger til et nytt objekt, og gir det en nøkkel, om det ikke alt har en. */
export function medNytt(
  u: Kartutkast,
  objekt: Omit<Kartobjekt, 'nøkkel'>,
  nøkkel = nyNøkkel(),
): { utkast: Kartutkast; nøkkel: number } {
  return { utkast: { ...u, nye: [...u.nye, { ...objekt, nøkkel }] }, nøkkel }
}

/** Bytter ut et objekt — et nytt eller et fra kartfila — med en endret utgave. */
export function medEndret(u: Kartutkast, objekt: Kartobjekt): Kartutkast {
  if (objekt.nøkkel < 0) {
    return { ...u, nye: u.nye.map((o) => (o.nøkkel === objekt.nøkkel ? objekt : o)) }
  }
  return { ...u, endret: { ...u.endret, [objekt.nøkkel]: objekt } }
}

export function utenObjekt(u: Kartutkast, nøkkel: number): Kartutkast {
  if (nøkkel < 0) return { ...u, nye: u.nye.filter((o) => o.nøkkel !== nøkkel) }
  const endret = { ...u.endret }
  delete endret[nøkkel]
  return {
    ...u,
    endret,
    slettet: u.slettet.includes(nøkkel) ? u.slettet : [...u.slettet, nøkkel],
  }
}

/** Objektet slik det står i utkastet, eller `fraFila` når det er urørt. */
export function gjeldende(
  u: Kartutkast,
  nøkkel: number,
  fraFila: (nøkkel: number) => Kartobjekt | undefined,
): Kartobjekt | undefined {
  if (nøkkel < 0) return u.nye.find((o) => o.nøkkel === nøkkel)
  if (u.slettet.includes(nøkkel)) return undefined
  return u.endret[nøkkel] ?? fraFila(nøkkel)
}

export function flyttet(o: Kartobjekt, dx: number, dy: number): Kartobjekt {
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  return { ...o, punkter: o.punkter.map((p) => ({ ...p, x: p.x + rx, y: p.y + ry })) }
}

/**
 * Flytter ett punkt. Er det et ankerpunkt på en kurve, følger kontrollpunktene
 * ved siden av med, så kurven beholder formen sin gjennom punktet.
 */
export function medFlyttetPunkt(o: Kartobjekt, i: number, x: number, y: number): Kartobjekt {
  const p = o.punkter[i]
  if (!p) return o
  const dx = Math.round(x) - p.x
  const dy = Math.round(y) - p.y
  const punkter = o.punkter.slice()
  const flytt = (j: number) => {
    const q = punkter[j]
    if (q) punkter[j] = { ...q, x: q.x + dx, y: q.y + dy }
  }
  const flyttAnker = (j: number) => {
    flytt(j)
    const før = o.punkter[j - 1]
    const etter = o.punkter[j + 1]
    if (før && før.xf & X_KONTROLL_2) flytt(j - 1)
    if (etter && etter.xf & X_KONTROLL_1) flytt(j + 1)
  }
  if (erKontrollpunkt(p)) flytt(i)
  else {
    flyttAnker(i)
    // En flate som lukkes med en kurve, har startpunktet en gang til i enden.
    // De to er samme sted i kartet, og flyttes sammen.
    const tvilling = lukketvilling(o, i)
    if (tvilling !== null) flyttAnker(tvilling)
  }
  return { ...o, punkter }
}

/**
 * Det andre av de to sammenfallende endepunktene i en ring som lukkes med en
 * kurve — ytterkanten av en flate, eller et hull i den — eller `null`.
 */
function lukketvilling(o: Kartobjekt, i: number): number | null {
  if (o.type !== FLATEOBJEKT) return null
  const ring = ringer(o).find((r) => i >= r.fra && i < r.til)
  if (!ring) return null
  const siste = ring.til - 1
  if (siste - ring.fra < 3 || (i !== ring.fra && i !== siste)) return null
  const a = o.punkter[ring.fra]!
  const b = o.punkter[siste]!
  if (a.x !== b.x || a.y !== b.y || erKontrollpunkt(b)) return null
  return i === ring.fra ? siste : ring.fra
}

/**
 * Et punkt mens et objekt tegnes: stedet, om stykket inn til det tegnes med
 * buer på, og håndtaket som er dratt ut fra det.
 *
 * Håndtaket (`hx`, `hy`) er retningen og lengden musa ble dratt mens punktet
 * ble satt, slik i OCAD: kontrollpunktet etter punktet står i enden av
 * håndtaket, og det før punktet speilvendt på den andre siden, så kurven går
 * glatt gjennom. Et punkt uten håndtak er et hjørne.
 */
export interface Tegnepunkt {
  x: number
  y: number
  myk: boolean
  hx?: number
  hy?: number
}

/** Om punktet har et håndtak som er dratt ut. */
function harHåndtak(p: Tegnepunkt): boolean {
  return !!(p.hx || p.hy)
}

/**
 * Gjør punktene som er satt i kartet om til punktrekka OCAD lagrer, med
 * bézierkurver der det er dratt ut håndtak.
 *
 * Et stykke blir en kurve når det er tegnet med buer på og minst ett av
 * endepunktene har håndtak. Kontrollpunktet ved et punkt med håndtak står i
 * enden av håndtaket (etter punktet) eller speilvendt (før punktet). Ved et
 * hjørne sikter kurven en tredel av veien mot nabopunktet. Har ingen av endene
 * håndtak, blir stykket rett.
 *
 * En lukket form (flate) får også stykket tilbake til start som kurve når
 * startpunktet er mykt. Da gjentas startpunktet i enden, slik OCAD gjør det.
 */
export function medBuer(punkter: Tegnepunkt[], lukket: boolean): Kartpunkt[] {
  const n = punkter.length
  const rund = lukket && n >= 3
  const p = (i: number) => punkter[((i % n) + n) % n]!
  /** Om stykket fra punkt i til punkt i + 1 er en kurve. */
  const bue = (i: number) =>
    (rund || (i >= 0 && i < n - 1)) && p(i + 1).myk && (harHåndtak(p(i)) || harHåndtak(p(i + 1)))
  const kontroll = (fra: number, mot: number, fortegn: 1 | -1, xf: number): Kartpunkt => {
    const a = p(fra)
    const b = p(mot)
    return harHåndtak(a)
      ? {
          x: Math.round(a.x + fortegn * (a.hx ?? 0)),
          y: Math.round(a.y + fortegn * (a.hy ?? 0)),
          xf,
          yf: 0,
        }
      : { x: Math.round(a.x + (b.x - a.x) / 3), y: Math.round(a.y + (b.y - a.y) / 3), xf, yf: 0 }
  }
  const anker = (i: number): Kartpunkt => ({ x: p(i).x, y: p(i).y, xf: 0, yf: 0 })

  const ut: Kartpunkt[] = n > 0 ? [anker(0)] : []
  for (let i = 0; i < n - 1; i++) {
    if (bue(i)) ut.push(kontroll(i, i + 1, 1, X_KONTROLL_1), kontroll(i + 1, i, -1, X_KONTROLL_2))
    ut.push(anker(i + 1))
  }
  if (rund && bue(n - 1)) {
    ut.push(kontroll(n - 1, n, 1, X_KONTROLL_1), kontroll(n, n - 1, -1, X_KONTROLL_2), anker(0))
  }
  return ut
}

export function erKontrollpunkt(p: Kartpunkt): boolean {
  return (p.xf & (X_KONTROLL_1 | X_KONTROLL_2)) !== 0
}

/**
 * Ankerpunktene på hver side av ankerpunkt `i` i linja, kanten eller hullet
 * det står i — det Shift retter et dratt punkt inn mot. Kontrollpunkter
 * hoppes over, og en lukket ring går rundt. Punkter som står der `i` står
 * (som enden som lukker en kurveflate), er ikke naboer.
 */
export function ankernaboer(o: Kartobjekt, i: number): { x: number; y: number }[] {
  const p = o.punkter[i]
  if (!p || erKontrollpunkt(p)) return []
  const ring = ringer(o).find((r) => i >= r.fra && i < r.til)
  if (!ring) return []
  const n = ring.til - ring.fra
  const ut: { x: number; y: number }[] = []
  for (const retning of [-1, 1]) {
    for (let steg = 1; steg < n; steg++) {
      let j = i - ring.fra + retning * steg
      if (ring.lukket) j = ((j % n) + n) % n
      else if (j < 0 || j >= n) break
      const q = o.punkter[ring.fra + j]!
      if (erKontrollpunkt(q) || sammeSted(q, p)) continue
      if (!ut.some((u) => u.x === q.x && u.y === q.y)) ut.push({ x: q.x, y: q.y })
      break
    }
  }
  return ut
}

/**
 * Fjerner et ankerpunkt, med kurvestykkene det holder. Returnerer `null` når
 * objektet ikke tåler å miste punktet — en linje må ha to, en flate tre. Et
 * hull som ikke tåler det, fjernes helt.
 */
export function utenPunkt(o: Kartobjekt, i: number): Kartobjekt | null {
  const p = o.punkter[i]
  if (!p || erKontrollpunkt(p)) return null
  const alle = ringer(o)
  const nr = alle.findIndex((r) => i >= r.fra && i < r.til)
  const ring = alle[nr]
  if (!ring) return null
  const iRingen = o.punkter.slice(ring.fra, ring.til)
  let ankere = iRingen.filter((q) => !erKontrollpunkt(q)).length
  // Startpunktet som gjentas i enden av en kurvelukket ring, er ikke et eget punkt.
  const første = iRingen[0]!
  const siste = iRingen[iRingen.length - 1]!
  if (ring.lukket && iRingen.length > 3 && !erKontrollpunkt(siste) && sammeSted(første, siste)) {
    ankere -= 1
  }
  const minst = o.type === FLATEOBJEKT ? 3 : o.type === LINJEOBJEKT ? 2 : 1
  if (ankere <= minst) return nr > 0 ? utenHull(o, i) : null

  let fra = i
  let til = i + 1
  // Kurven inn mot punktet rettes ut: kontrollpunktene foran går med.
  while (fra > ring.fra && erKontrollpunkt(o.punkter[fra - 1]!)) fra--
  // Er punktet det første i ringen, går også kurven ut fra det.
  if (fra === ring.fra) while (til < ring.til && erKontrollpunkt(o.punkter[til]!)) til++
  const punkter = [...o.punkter.slice(0, fra), ...o.punkter.slice(til)]
  // Et hull som mistet sitt første punkt, begynner nå på det neste.
  if (p.yf & Y_HULL && punkter[fra]) {
    punkter[fra] = { ...punkter[fra]!, yf: punkter[fra]!.yf | Y_HULL }
  }
  return { ...o, punkter }
}

/** Hvilket hull i flata punkt `i` hører til, regnet fra 1, eller `null` på ytterkanten. */
export function hullMed(o: Kartobjekt, i: number): number | null {
  if (o.type !== FLATEOBJEKT) return null
  const nr = ringer(o).findIndex((r) => i >= r.fra && i < r.til)
  return nr > 0 ? nr : null
}

/** Flata uten hullet punkt `i` hører til. `null` når punktet står på ytterkanten. */
export function utenHull(o: Kartobjekt, i: number): Kartobjekt | null {
  if (o.type !== FLATEOBJEKT) return null
  const alle = ringer(o)
  const nr = alle.findIndex((r) => i >= r.fra && i < r.til)
  if (nr <= 0) return null
  const ring = alle[nr]!
  return { ...o, punkter: [...o.punkter.slice(0, ring.fra), ...o.punkter.slice(ring.til)] }
}

/**
 * Flata med et nytt hull, gitt som punktrekka rundt det. Hullet må ligge inne
 * i flata og utenfor hullene den alt har; ellers gis en `feil` tilbake.
 */
export function medHull(o: Kartobjekt, hull: Kartpunkt[]): Kartobjekt | { feil: string } {
  if (o.type !== FLATEOBJEKT) return { feil: 'Bare flater kan ha hull.' }
  const ankere = hull.filter((q) => !erKontrollpunkt(q))
  if (ankere.length < 3) return { feil: 'Et hull må ha minst tre punkter.' }
  const flate = polylinjer(o)
  if (!ankere.every((q) => innenfor(flate, q.x, q.y))) {
    return { feil: 'Hullet må ligge helt inne i flata, og ikke i et hull som finnes.' }
  }
  const punkter = hull.map((q, i) => ({ ...q, yf: i === 0 ? q.yf | Y_HULL : q.yf & ~Y_HULL }))
  return { ...o, punkter: [...o.punkter, ...punkter] }
}

/** Objektet dreid til `grader`, mot klokka. OCAD lagrer tidels grader. */
export function medVinkel(o: Kartobjekt, grader: number): Kartobjekt {
  if (!Number.isFinite(grader)) return o
  const ang = ((Math.round(grader * 10) % 3600) + 3600) % 3600
  return ang === o.ang ? o : { ...o, ang }
}

/** Vinkelen i hele og tidels grader, fra 0 til 360. */
export function vinkelI(o: Kartobjekt): number {
  return (((o.ang % 3600) + 3600) % 3600) / 10
}

/** Midten av boksen rundt objektene: punktet de dreies om. */
export function midtenAv(objekter: Kartobjekt[]): { x: number; y: number } | null {
  const punkter = objekter.flatMap((o) => o.punkter)
  if (punkter.length === 0) return null
  const b = boksRundt(punkter)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
}

/**
 * Objektet dreid `grader` mot klokka om (cx, cy). Alle punktene dreies,
 * kontrollpunktene med, så kurvene beholder formen. Et punktobjekt, en tekst
 * og en flate får også dreiningen lagt til vinkelen sin, så symbolet og
 * mønsteret i flata følger med; en linje har ingen vinkel som betyr noe.
 */
export function dreidOm(o: Kartobjekt, cx: number, cy: number, grader: number): Kartobjekt {
  if (!Number.isFinite(grader) || grader === 0) return o
  const v = (grader * Math.PI) / 180
  const cos = Math.cos(v)
  const sin = Math.sin(v)
  const punkter = o.punkter.map((p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    return {
      ...p,
      x: Math.round(cx + dx * cos - dy * sin),
      y: Math.round(cy + dx * sin + dy * cos),
    }
  })
  const dreid = { ...o, punkter }
  return o.type === LINJEOBJEKT ? dreid : medVinkel(dreid, vinkelI(o) + grader)
}

/**
 * Objektet med rette vinkler: hvert stykke blir enten parallelt med eller
 * vinkelrett på hovedretningen i objektet, slik et hus eller en mur skal stå.
 *
 * Hovedretningen er snittet av retningene til stykkene, regnet modulo 90° og
 * veid med lengden, så de lange veggene bestemmer. Så dreies objektet dit,
 * hvert stykke legges vannrett eller loddrett etter hva det ligger nærmest,
 * og punktene som da skal ha samme x eller y, får snittet av dem. Det gir
 * nøyaktig 90° i hvert hjørne, og hjørner som nesten er rette linjer, blir
 * rette linjer. Buer blir rette stykker. Hull rettes med samme hovedretning.
 *
 * Gir `{ feil }` når objektet ikke har noe å rette, eller faller sammen.
 */
export function rettvinklet(o: Kartobjekt): Kartobjekt | { feil: string } {
  if (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) {
    return { feil: 'Bare linjer og flater kan få rette vinkler.' }
  }
  // Buene rettes ut: bare ankerpunktene står igjen.
  const ankere = o.punkter.filter((p) => !erKontrollpunkt(p))
  const rett: Kartobjekt = { ...o, punkter: ankere }
  const ringene = ringer(rett)

  const stykkerI = (r: Ring): [number, number][] => {
    const ut: [number, number][] = []
    for (let i = r.fra; i + 1 < r.til; i++) ut.push([i, i + 1])
    if (r.lukket && r.til - r.fra > 2) ut.push([r.til - 1, r.fra])
    return ut
  }

  // Hovedretningen, med firedobbel vinkel så 0°, 90°, 180° og 270° teller likt.
  let c = 0
  let s = 0
  for (const r of ringene) {
    for (const [a, b] of stykkerI(r)) {
      const dx = ankere[b]!.x - ankere[a]!.x
      const dy = ankere[b]!.y - ankere[a]!.y
      const l = Math.hypot(dx, dy)
      if (l === 0) continue
      const v = Math.atan2(dy, dx) * 4
      c += l * Math.cos(v)
      s += l * Math.sin(v)
    }
  }
  if (c === 0 && s === 0) return { feil: 'Objektet har ingen streker å rette.' }
  const θ = Math.atan2(s, c) / 4
  const cos = Math.cos(θ)
  const sin = Math.sin(θ)
  const u = ankere.map((p) => p.x * cos + p.y * sin)
  const w = ankere.map((p) => -p.x * sin + p.y * cos)

  // Punkter som skal dele u (loddrette stykker) eller w (vannrette), i grupper.
  const n = ankere.length
  const lagFinn = () => {
    const forelder = Array.from({ length: n }, (_, i) => i)
    const finn = (i: number): number => {
      while (forelder[i] !== i) {
        forelder[i] = forelder[forelder[i]!]!
        i = forelder[i]!
      }
      return i
    }
    return { finn, slå: (a: number, b: number) => void (forelder[finn(a)] = finn(b)) }
  }
  const fu = lagFinn()
  const fw = lagFinn()
  for (const r of ringene) {
    for (const [a, b] of stykkerI(r)) {
      const du = Math.abs(u[b]! - u[a]!)
      const dw = Math.abs(w[b]! - w[a]!)
      if (du < 1 && dw < 1) {
        // Samme punkt to ganger, som når en ring slutter der den begynte.
        fu.slå(a, b)
        fw.slå(a, b)
      } else if (du >= dw) fw.slå(a, b)
      else fu.slå(a, b)
    }
  }
  const snitt = (verdier: number[], finn: (i: number) => number) => {
    const sum = new Map<number, { s: number; n: number }>()
    verdier.forEach((v, i) => {
      const g = sum.get(finn(i)) ?? { s: 0, n: 0 }
      g.s += v
      g.n += 1
      sum.set(finn(i), g)
    })
    return verdier.map((_, i) => {
      const g = sum.get(finn(i))!
      return g.s / g.n
    })
  }
  const nyU = snitt(u, fu.finn)
  const nyW = snitt(w, fw.finn)
  const punkter = ankere.map((p, i) => ({
    ...p,
    x: Math.round(nyU[i]! * cos - nyW[i]! * sin),
    y: Math.round(nyU[i]! * sin + nyW[i]! * cos),
  }))

  // Faller en ring sammen til en strek eller et punkt, går det ikke.
  for (const r of ringene) {
    const ulike = new Set(punkter.slice(r.fra, r.til).map((p) => `${p.x},${p.y}`))
    if (ulike.size < (r.lukket ? 3 : 2)) {
      return { feil: 'Formen faller sammen om vinklene rettes. Legg til punkter i hjørnene først.' }
    }
    if (r.lukket && Math.abs(areal(punkter.slice(r.fra, r.til))) < 1) {
      return { feil: 'Formen faller sammen om vinklene rettes. Legg til punkter i hjørnene først.' }
    }
  }
  return { ...o, punkter }
}

function areal(ring: Kartpunkt[]): number {
  let a = 0
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const q = ring[(i + 1) % ring.length]!
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

/**
 * Objektene som ligger helt innenfor rektangelet mellom to hjørner. Et objekt
 * som bare stikker inn, tas ikke med — ellers ville skogen under alt sammen
 * blitt med i hvert eneste valg.
 */
export function objekterI(
  objekter: Iterable<Kartobjekt>,
  a: { x: number; y: number },
  b: { x: number; y: number },
): Kartobjekt[] {
  const minX = Math.min(a.x, b.x)
  const maxX = Math.max(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxY = Math.max(a.y, b.y)
  const ut: Kartobjekt[] = []
  for (const o of objekter) {
    if (o.punkter.length === 0) continue
    const r = boksAv(o)
    if (r.minX >= minX && r.maxX <= maxX && r.minY >= minY && r.maxY <= maxY) ut.push(o)
  }
  return ut
}

/** Én tilstand i historikken byttes ut, uten at det blir et nytt steg å angre. */
export function erstattet<T>(h: Historikk<T>, nå: T): Historikk<T> {
  return { ...h, nå }
}

/** En delbane i et objekt: en linje, kanten rundt en flate, eller et hull. */
interface Ring {
  fra: number
  /** Til, men ikke med. */
  til: number
  lukket: boolean
}

function ringer(o: Kartobjekt): Ring[] {
  const lukket = o.type === FLATEOBJEKT
  if (!lukket) return [{ fra: 0, til: o.punkter.length, lukket }]
  const ut: Ring[] = []
  let fra = 0
  for (let i = 1; i <= o.punkter.length; i++) {
    if (i === o.punkter.length || o.punkter[i]!.yf & Y_HULL) {
      ut.push({ fra, til: i, lukket })
      fra = i
    }
  }
  return ut
}

/**
 * Ett stykke mellom to ankerpunkter. På en kurve står kontrollpunktene rett
 * etter `a`. Stykket som lukker en flate, ender i ringens første punkt.
 */
interface Stykke {
  a: number
  b: number
  kurve: boolean
}

function stykker(o: Kartobjekt, ring: Ring): Stykke[] {
  const ut: Stykke[] = []
  const pk = o.punkter
  let a = ring.fra
  while (a < ring.til) {
    const k1 = pk[a + 1]
    const k2 = pk[a + 2]
    if (a + 2 < ring.til && k1 && k2 && erKontrollpunkt(k1) && erKontrollpunkt(k2)) {
      if (a + 3 < ring.til) ut.push({ a, b: a + 3, kurve: true })
      else if (ring.lukket) ut.push({ a, b: ring.fra, kurve: true })
      a += 3
    } else if (a + 1 < ring.til) {
      ut.push({ a, b: a + 1, kurve: false })
      a += 1
    } else {
      // Siste punkt: en flate går rett tilbake til start, om den ikke alt står der.
      const første = pk[ring.fra]!
      const siste = pk[a]!
      if (ring.lukket && (første.x !== siste.x || første.y !== siste.y)) {
        ut.push({ a, b: ring.fra, kurve: false })
      }
      break
    }
  }
  return ut
}

/**
 * Kontrollarmene mellom ankerpunkter og tilhørende bézierkontrollpunkter.
 * Når `synlige` er oppgitt, tas bare armer der kontrollpunktet står i settet
 * (slik at lange objekter bare viser armer der man ser på dem).
 */
export function kontrollarmer(
  o: Kartobjekt,
  synlige?: ReadonlySet<number>,
): { anker: Kartpunkt; kontroll: Kartpunkt }[] {
  if (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) return []
  const ut: { anker: Kartpunkt; kontroll: Kartpunkt }[] = []
  for (const ring of ringer(o)) {
    for (const st of stykker(o, ring)) {
      if (!st.kurve) continue
      const k1 = st.a + 1
      const k2 = st.a + 2
      if (!synlige || synlige.has(k1)) {
        ut.push({ anker: o.punkter[st.a]!, kontroll: o.punkter[k1]! })
      }
      if (!synlige || synlige.has(k2)) {
        ut.push({ anker: o.punkter[st.b]!, kontroll: o.punkter[k2]! })
      }
    }
  }
  return ut
}

function påKurve(p0: Kartpunkt, p1: Kartpunkt, p2: Kartpunkt, p3: Kartpunkt, t: number) {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

/** Et sted på streken i et objekt: stykket, hvor langt ut på det, og avstanden dit. */
export interface Sted {
  stykke: Stykke
  t: number
  x: number
  y: number
  d: number
}

/**
 * Stedet på streken som ligger nærmest `(x, y)` — på en linje, eller på kanten
 * av en flate. Med `bareYtre` ses det bort fra hullene i en flate.
 */
export function nærmesteSted(o: Kartobjekt, x: number, y: number, bareYtre = false): Sted | null {
  if (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) return null
  let best: Sted | null = null
  const prøv = (stykke: Stykke, t: number, px: number, py: number) => {
    const d = Math.hypot(px - x, py - y)
    if (!best || d < best.d) best = { stykke, t, x: px, y: py, d }
  }
  const alle = ringer(o)
  for (const ring of bareYtre ? alle.slice(0, 1) : alle) {
    for (const st of stykker(o, ring)) {
      const p0 = o.punkter[st.a]!
      const p3 = o.punkter[st.b]!
      if (!st.kurve) {
        const dx = p3.x - p0.x
        const dy = p3.y - p0.y
        const l2 = dx * dx + dy * dy
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - p0.x) * dx + (y - p0.y) * dy) / l2))
        prøv(st, t, p0.x + t * dx, p0.y + t * dy)
        continue
      }
      const p1 = o.punkter[st.a + 1]!
      const p2 = o.punkter[st.a + 2]!
      const avstand = (t: number) => {
        const q = påKurve(p0, p1, p2, p3, t)
        return Math.hypot(q.x - x, q.y - y)
      }
      // Grovt først, så finere rundt det beste.
      const N = 32
      let bt = 0
      let bd = Infinity
      for (let i = 0; i <= N; i++) {
        const d = avstand(i / N)
        if (d < bd) {
          bd = d
          bt = i / N
        }
      }
      let lav = Math.max(0, bt - 1 / N)
      let høy = Math.min(1, bt + 1 / N)
      for (let i = 0; i < 30; i++) {
        const m1 = lav + (høy - lav) / 3
        const m2 = høy - (høy - lav) / 3
        if (avstand(m1) < avstand(m2)) høy = m2
        else lav = m1
      }
      const t = (lav + høy) / 2
      const q = påKurve(p0, p1, p2, p3, t)
      prøv(st, t, q.x, q.y)
    }
  }
  return best
}

interface Innsatt {
  objekt: Kartobjekt
  /** Der ankerpunktet på stedet står. */
  indeks: number
  /** Hvor de nye punktene begynner, og hvor mange de er (0 når et punkt fantes). */
  fra: number
  antall: number
}

/**
 * Sørger for at det står et ankerpunkt på stedet. Et kurvestykke deles i to
 * kurver som til sammen har samme form. Ligger stedet innenfor `snapp` fra et
 * av endepunktene i stykket, brukes det i stedet for at det lages et nytt.
 */
function medPunktPå(o: Kartobjekt, sted: Sted, snapp = 0, på?: { x: number; y: number }): Innsatt {
  const { a, b, kurve } = sted.stykke
  const pa = o.punkter[a]!
  const pb = o.punkter[b]!
  if (snapp > 0) {
    const da = Math.hypot(pa.x - sted.x, pa.y - sted.y)
    const db = Math.hypot(pb.x - sted.x, pb.y - sted.y)
    if (da <= snapp && da <= db) return { objekt: o, indeks: a, fra: a, antall: 0 }
    if (db <= snapp) return { objekt: o, indeks: b, fra: b, antall: 0 }
  }
  const anker = (x: number, y: number): Kartpunkt => ({
    x: Math.round(x),
    y: Math.round(y),
    xf: 0,
    yf: 0,
  })
  if (!kurve) {
    const nytt = anker(på?.x ?? sted.x, på?.y ?? sted.y)
    const punkter = [...o.punkter.slice(0, a + 1), nytt, ...o.punkter.slice(a + 1)]
    return { objekt: { ...o, punkter }, indeks: a + 1, fra: a + 1, antall: 1 }
  }
  // de Casteljau: de to halvdelene følger den opprinnelige kurven nøyaktig.
  const p1 = o.punkter[a + 1]!
  const p2 = o.punkter[a + 2]!
  const t = sted.t
  const mellom = (p: { x: number; y: number }, q: { x: number; y: number }) => ({
    x: p.x + (q.x - p.x) * t,
    y: p.y + (q.y - p.y) * t,
  })
  const q0 = mellom(pa, p1)
  const q1 = mellom(p1, p2)
  const q2 = mellom(p2, pb)
  const r0 = mellom(q0, q1)
  const r1 = mellom(q1, q2)
  const m = mellom(r0, r1)
  const kontroll = (p: { x: number; y: number }, mal: Kartpunkt): Kartpunkt => ({
    ...mal,
    x: Math.round(p.x),
    y: Math.round(p.y),
  })
  const punkter = [
    ...o.punkter.slice(0, a + 1),
    kontroll(q0, p1),
    kontroll(r0, p2),
    anker(m.x, m.y),
    kontroll(r1, p1),
    kontroll(q2, p2),
    ...o.punkter.slice(a + 3),
  ]
  return { objekt: { ...o, punkter }, indeks: a + 3, fra: a + 1, antall: 3 }
}

/**
 * Setter inn et punkt på stykket som ligger nærmest `(x, y)`. På et rett
 * stykke står punktet der det ble trykket; en kurve deles der den går.
 */
export function medNyttPunkt(
  o: Kartobjekt,
  x: number,
  y: number,
): { objekt: Kartobjekt; indeks: number } | null {
  const sted = nærmesteSted(o, x, y)
  if (!sted) return null
  const { objekt, indeks } = medPunktPå(o, sted, 0, { x, y })
  return { objekt, indeks }
}

const sammeSted = (a: Kartpunkt, b: Kartpunkt) => a.x === b.x && a.y === b.y

/**
 * Klipper en linje i to der den ligger nærmest `(x, y)`. Den første delen
 * beholder plassen til objektet, den andre blir et nytt. En lukket linje
 * åpnes bare, og blir ett objekt som begynner og slutter i klippet. `null`
 * når klippet havner i en ende, der det ikke er noe å dele.
 */
export function klippLinje(
  o: Kartobjekt,
  x: number,
  y: number,
  snapp = 0,
): { første: Kartobjekt; andre: Omit<Kartobjekt, 'nøkkel'> | null } | null {
  if (o.type !== LINJEOBJEKT) return null
  const sted = nærmesteSted(o, x, y)
  if (!sted) return null
  const { objekt, indeks: k } = medPunktPå(o, sted, snapp)
  const pk = objekt.punkter
  const siste = pk.length - 1
  if (k <= 0 || k >= siste) return null
  if (siste >= 2 && sammeSted(pk[0]!, pk[siste]!)) {
    return { første: { ...o, punkter: [...pk.slice(k), ...pk.slice(1, k + 1)] }, andre: null }
  }
  return {
    første: { ...o, punkter: pk.slice(0, k + 1) },
    andre: { sym: o.sym, type: o.type, ang: o.ang, punkter: pk.slice(k) },
  }
}

/** Om stykkene a–b og c–d krysser hverandre, uten å telle berøring i endene. */
function krysser(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px))
  const s1 = side(ax, ay, bx, by, cx, cy)
  const s2 = side(ax, ay, bx, by, dx, dy)
  const s3 = side(cx, cy, dx, dy, ax, ay)
  const s4 = side(cx, cy, dx, dy, bx, by)
  return s1 * s2 < 0 && s3 * s4 < 0
}

/**
 * Klipper en flate i to med et rett snitt mellom to steder på ytterkanten —
 * de som ligger nærmest `fra` og `til`. Den første delen beholder plassen til
 * objektet, den andre blir et nytt. Hullene følger delen de ligger i.
 *
 * Snittet må gå tvers over flata: krysser det kanten eller et hull underveis,
 * ville delene blitt noe annet enn det man ser, og da gis en `feil` tilbake.
 */
export function klippFlate(
  o: Kartobjekt,
  fra: { x: number; y: number },
  til: { x: number; y: number },
  snapp = 0,
): { første: Kartobjekt; andre: Omit<Kartobjekt, 'nøkkel'> } | { feil: string } {
  const kort = { feil: 'Klippet må gå mellom to ulike steder på kanten av flata.' }
  if (o.type !== FLATEOBJEKT) return kort
  const s1 = nærmesteSted(o, fra.x, fra.y, true)
  if (!s1) return kort
  const en = medPunktPå(o, s1, snapp)
  const s2 = nærmesteSted(en.objekt, til.x, til.y, true)
  if (!s2) return kort
  const to = medPunktPå(en.objekt, s2, snapp)
  let i1 = en.indeks
  let i2 = to.indeks
  if (to.antall > 0 && i1 >= to.fra) i1 += to.antall

  const alle = to.objekt.punkter
  const ytre = ringer(to.objekt)[0]!
  let n = ytre.til
  // En flate som lukkes med en kurve, har startpunktet en gang til i enden.
  if (n > 3 && !erKontrollpunkt(alle[n - 1]!) && sammeSted(alle[0]!, alle[n - 1]!)) {
    n -= 1
    if (i1 === n) i1 = 0
    if (i2 === n) i2 = 0
  }
  if (i1 === i2) return kort
  const a = alle[i1]!
  const b = alle[i2]!
  if (sammeSted(a, b)) return kort

  const kant = polylinjer(o)
  for (const p of kant) {
    for (let i = 0, j = p.x.length - 1; i < p.x.length; j = i++) {
      if (krysser(a.x, a.y, b.x, b.y, p.x[j]!, p.y[j]!, p.x[i]!, p.y[i]!)) {
        return { feil: 'Klippet krysser kanten av flata eller et hull i den. Klipp i flere steg.' }
      }
    }
  }
  if (!innenfor(kant, (a.x + b.x) / 2, (a.y + b.y) / 2)) {
    return { feil: 'Klippet må gå tvers over flata, ikke utenfor den.' }
  }

  const bit = (start: number, slutt: number): Kartpunkt[] => {
    const ut: Kartpunkt[] = []
    for (let i = start; ; i = (i + 1) % n) {
      ut.push(alle[i]!)
      if (i === slutt) break
    }
    ut[0] = { ...ut[0]!, yf: ut[0]!.yf & ~Y_HULL }
    return ut
  }
  const del1 = bit(i1, i2)
  const del2 = bit(i2, i1)
  if (del1.length < 3 || del2.length < 3) {
    return { feil: 'Klippet følger kanten av flata, så det er ingenting å dele.' }
  }
  const første = polylinjer({ ...o, punkter: del1 })
  for (const hull of ringer(to.objekt).slice(1)) {
    const punkter = alle.slice(hull.fra, hull.til)
    const h = punkter[0]!
    ;(innenfor(første, h.x, h.y) ? del1 : del2).push(...punkter)
  }
  return {
    første: { ...o, punkter: del1 },
    andre: { sym: o.sym, type: o.type, ang: o.ang, punkter: del2 },
  }
}

/** Punktrekka baklengs. Kontrollpunktene bytter rolle, så kurvene står som før. */
function baklengs(punkter: Kartpunkt[]): Kartpunkt[] {
  const begge = X_KONTROLL_1 | X_KONTROLL_2
  return punkter
    .map((p) => (erKontrollpunkt(p) ? { ...p, xf: p.xf ^ begge } : p))
    .reverse()
}

/** Linja med motsatt retning: for gjerder, skrenter og andre symboler med en side. */
export function snudd(o: Kartobjekt): Kartobjekt {
  if (o.type !== LINJEOBJEKT) return o
  return { ...o, punkter: baklengs(o.punkter) }
}

/**
 * Hekter linja `b` på linja `a`, i de to endene som ligger nærmest hverandre.
 * Møtes endene i samme punkt, blir det ett punkt; ellers går det et rett
 * stykke mellom dem. Resultatet har plassen og symbolet til `a`.
 */
export function slåttSammen(a: Kartobjekt, b: Kartobjekt): Kartobjekt | null {
  if (a.type !== LINJEOBJEKT || b.type !== LINJEOBJEKT) return null
  if (a.punkter.length < 2 || b.punkter.length < 2) return null
  const ende = (o: Kartobjekt, siste: boolean) => o.punkter[siste ? o.punkter.length - 1 : 0]!
  let best = { aSist: true, bSist: false, d: Infinity }
  for (const aSist of [true, false]) {
    for (const bSist of [false, true]) {
      const p = ende(a, aSist)
      const q = ende(b, bSist)
      const d = Math.hypot(p.x - q.x, p.y - q.y)
      if (d < best.d) best = { aSist, bSist, d }
    }
  }
  const først = best.aSist ? a.punkter : baklengs(a.punkter)
  const sist = best.bSist ? baklengs(b.punkter) : b.punkter
  return { ...a, punkter: [...først, ...(best.d === 0 ? sist.slice(1) : sist)] }
}

/**
 * Ankerpunktet som ligger nærmest `(x, y)` blant alle objektene, innenfor
 * `radius` — for å gripe et punkt uten å velge objektet først. Et punktobjekt
 * regnes som ett punkt, og treffes innenfor symbolet sitt.
 */
export function punktVed(
  objekter: Iterable<Kartobjekt>,
  x: number,
  y: number,
  radius: number,
  utstrekning: (sym: number) => number = () => 0,
): { objekt: Kartobjekt; indeks: number } | null {
  let best: { objekt: Kartobjekt; indeks: number; d: number } | null = null
  for (const o of objekter) {
    const punktobjekt = o.type === PUNKTOBJEKT
    if (!punktobjekt && o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) continue
    const r = radius + (punktobjekt ? utstrekning(o.sym) : 0)
    const b = boksAv(o)
    if (x < b.minX - r || x > b.maxX + r || y < b.minY - r || y > b.maxY + r) continue
    for (let i = 0; i < o.punkter.length; i++) {
      const p = o.punkter[i]!
      if (erKontrollpunkt(p)) continue
      let d = Math.hypot(p.x - x, p.y - y)
      if (d > r) continue
      // Et punkt i en linje går foran et punktsymbol som bare ligger i nærheten.
      if (punktobjekt) d = Math.max(d - utstrekning(o.sym), 0) + radius / 4
      if (!best || d < best.d) best = { objekt: o, indeks: i, d }
    }
  }
  return best
}

const polylinjeCache = new WeakMap<Kartobjekt, Polylinje[]>()
const boksCache = new WeakMap<Kartobjekt, Boks>()

function boksAv(o: Kartobjekt): Boks {
  let b = boksCache.get(o)
  if (!b) {
    b = boksRundt(o.punkter)
    boksCache.set(o, b)
  }
  return b
}

/** Objektet som rette stykker, i hundredels millimeter. Flater er lukket. */
export function polylinjer(o: Kartobjekt): Polylinje[] {
  let linjer = polylinjeCache.get(o)
  if (linjer) return linjer
  const coords = o.punkter.map((p) =>
    Object.assign([p.x, p.y], { xFlags: p.xf, yFlags: p.yf }),
  )
  linjer = ocadPolylinjer(coords, o.type === FLATEOBJEKT, 1)
  polylinjeCache.set(o, linjer)
  return linjer
}

/**
 * Hvilke punkter som skal vises som håndtak: de som ligger i synsfeltet
 * (`utsnitt`, eller alle når det mangler). Et langt objekt, som en høydekurve
 * med tusenvis av punkter, får dermed håndtak der man ser på det. Er det
 * flere enn `maks` i synsfeltet, står de for tett til å treffes, og ingen
 * vises — før man zoomer inn. Det valgte punktet vises alltid.
 */
export function punkthåndtak(
  punkter: Kartpunkt[],
  utsnitt: Boks | null,
  maks: number,
  valgt: number | null = null,
): number[] {
  const synlige: number[] = []
  for (let i = 0; i < punkter.length; i++) {
    const p = punkter[i]!
    if (
      utsnitt &&
      i !== valgt &&
      (p.x < utsnitt.minX || p.x > utsnitt.maxX || p.y < utsnitt.minY || p.y > utsnitt.maxY)
    )
      continue
    synlige.push(i)
  }
  if (synlige.length <= maks) return synlige
  return valgt !== null && valgt >= 0 && valgt < punkter.length ? [valgt] : []
}

export function boksRundt(punkter: readonly { x: number; y: number }[]): Boks {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of punkter) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY }
}

function avstandTilStykke(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/**
 * Avstanden fra et punkt til objektet, i hundredels millimeter. Inne i en
 * flate er den null.
 */
export function avstandTil(o: Kartobjekt, x: number, y: number): number {
  const første = o.punkter[0]
  if (!første) return Infinity
  if (o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) {
    return Math.hypot(x - første.x, y - første.y)
  }
  const linjer = polylinjer(o)
  if (o.type === FLATEOBJEKT && innenfor(linjer, x, y)) return 0
  return avstandTilPolylinjer(linjer, x, y)
}

function avstandTilPolylinjer(linjer: Polylinje[], x: number, y: number): number {
  let best = Infinity
  for (const p of linjer) {
    for (let i = 1; i < p.x.length; i++) {
      const d = avstandTilStykke(x, y, p.x[i - 1]!, p.y[i - 1]!, p.x[i]!, p.y[i]!)
      if (d < best) best = d
    }
  }
  return best
}

/** Avstanden til streken i en linje, eller til kanten rundt en flate. */
export function avstandTilKant(o: Kartobjekt, x: number, y: number): number {
  return avstandTilPolylinjer(polylinjer(o), x, y)
}

/**
 * Objektene som ligger innenfor `radius` fra punktet, det nærmeste først.
 *
 * Punkter og linjer går foran flater på lik avstand: en stein inne i et
 * hogstfelt er det man mener når man trykker på den, og flata under dekker
 * hele trykket uansett.
 */
export function objekterVed(
  objekter: Iterable<Kartobjekt>,
  x: number,
  y: number,
  radius: number,
  utstrekning: (sym: number) => number = () => 0,
): Kartobjekt[] {
  const treff: { o: Kartobjekt; d: number; areal: number }[] = []
  for (const o of objekter) {
    const r = radius + (o.type === PUNKTOBJEKT ? utstrekning(o.sym) : 0)
    const b = boksAv(o)
    if (x < b.minX - r || x > b.maxX + r || y < b.minY - r || y > b.maxY + r) continue
    const d = avstandTil(o, x, y)
    if (d > r) continue
    treff.push({
      o,
      d: o.type === PUNKTOBJEKT ? Math.max(0, d - utstrekning(o.sym)) : d,
      areal: o.type === FLATEOBJEKT ? (b.maxX - b.minX) * (b.maxY - b.minY) : 0,
    })
  }
  // Minste flate først blant flatene: den ligger øverst for øyet.
  treff.sort((a, b) => a.areal - b.areal || a.d - b.d)
  return treff.map((t) => t.o)
}

/**
 * Låser retningen fra `fra` til `til` til nærmeste hele `stegGrader` (f.eks.
 * 45° når Shift holdes inne mens man tegner eller flytter), med lengden
 * projisert langs den låste retningen.
 */
export function låstVinkel(
  fra: { x: number; y: number },
  til: { x: number; y: number },
  stegGrader = 45,
): { x: number; y: number } {
  const dx = til.x - fra.x
  const dy = til.y - fra.y
  if (dx === 0 && dy === 0) return { x: Math.round(fra.x), y: Math.round(fra.y) }
  const steg = (stegGrader * Math.PI) / 180
  const v = Math.round(Math.atan2(dy, dx) / steg) * steg
  const cos = Math.cos(v)
  const sin = Math.sin(v)
  const t = dx * cos + dy * sin
  return { x: Math.round(fra.x + t * cos), y: Math.round(fra.y + t * sin) }
}

export interface RettvinkletSvar {
  x: number
  y: number
  /** Om stykket står 90° på det forrige — viser hjørnemerke i kartet. */
  vinkelrett: boolean
  /**
   * Hjelpelinje sendt ut fra startpunktet mot punktet der aktiv 90°-retning
   * møter normalen fra start — synlig mens man nærmer seg riktig avslutning.
   */
  hjelpelinje?: { fra: { x: number; y: number }; til: { x: number; y: number } }
  /** Når punktet snappet inn på aksen til startpunktet, så siste side også blir 90°. */
  lukkelinje?: { fra: { x: number; y: number }; til: { x: number; y: number } }
}

/**
 * Neste punkt i 90°-modus: det første stykket setter retningen på bygget eller
 * muren (Shift låser til 45°/90°), og hvert stykke etter det låses 90° på (eller
 * rett fram langs) det forrige. Når `snappRadius > 0` og minst tre punkter er
 * satt, sendes en hjelpelinje ut fra startpunktet mot normalen på aktiv retning,
 * og punktet snapper inn på krysset så man enkelt lukker rektangler og hus i
 * nøyaktig 90°.
 */
export function rettvinkletPunkt(
  punkter: readonly { x: number; y: number }[],
  rå: { x: number; y: number },
  _lukket = false,
  snappRadius = 0,
  shift = false,
): RettvinkletSvar {
  const n = punkter.length
  if (n === 0) return { x: Math.round(rå.x), y: Math.round(rå.y), vinkelrett: false }
  const siste = punkter[n - 1]!
  if (n === 1) {
    const p = shift ? låstVinkel(siste, rå, 45) : { x: Math.round(rå.x), y: Math.round(rå.y) }
    return { ...p, vinkelrett: false }
  }
  // Finn siste stykke med lengde > 0 som referanseretning.
  let ux = 0
  let uy = 0
  for (let i = n - 1; i > 0; i--) {
    const a = punkter[i - 1]!
    const b = punkter[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > 0) {
      ux = (b.x - a.x) / l
      uy = (b.y - a.y) / l
      break
    }
  }
  if (ux === 0 && uy === 0) {
    const p = shift ? låstVinkel(siste, rå, 45) : { x: Math.round(rå.x), y: Math.round(rå.y) }
    return { ...p, vinkelrett: false }
  }
  const vx = -uy
  const vy = ux
  const wx = rå.x - siste.x
  const wy = rå.y - siste.y
  const langs = wx * ux + wy * uy
  const tvers = wx * vx + wy * vy
  const vinkelrett = Math.abs(tvers) >= Math.abs(langs)
  const ex = vinkelrett ? vx : ux
  const ey = vinkelrett ? vy : uy
  let t = vinkelrett ? tvers : langs
  let hjelpelinje: RettvinkletSvar['hjelpelinje']
  let lukkelinje: RettvinkletSvar['lukkelinje']

  if (n >= 3 && snappRadius > 0) {
    const start = punkter[0]!
    const tLukk = (start.x - siste.x) * ex + (start.y - siste.y) * ey
    const lx = siste.x + tLukk * ex
    const ly = siste.y + tLukk * ey
    if (
      t * tLukk > 0 &&
      Math.hypot(lx - siste.x, ly - siste.y) > 1 &&
      Math.hypot(lx - start.x, ly - start.y) > 1
    ) {
      const mål = { x: Math.round(lx), y: Math.round(ly) }
      hjelpelinje = { fra: { x: start.x, y: start.y }, til: mål }
      if (Math.abs(t - tLukk) <= snappRadius) {
        t = tLukk
        lukkelinje = { fra: mål, til: { x: start.x, y: start.y } }
      }
    }
  }

  return {
    x: Math.round(siste.x + t * ex),
    y: Math.round(siste.y + t * ey),
    vinkelrett,
    ...(hjelpelinje ? { hjelpelinje } : {}),
    ...(lukkelinje ? { lukkelinje } : {}),
  }
}

export interface SnappTreff {
  x: number
  y: number
  slag: 'start' | 'punkt' | 'kant'
}

/**
 * Magnetisk snapping til startpunktet i det som tegnes, til nærmeste
 * ankerpunkt på et eksisterende objekt, eller til kanten av en linje/flate.
 * Startpunkt går foran ankerpunkt, som går foran kant.
 */
export function snappPunkt(
  objekter: Iterable<Kartobjekt>,
  x: number,
  y: number,
  radius: number,
  valg?: {
    start?: { x: number; y: number } | null
    utelatt?: { nøkkel: number; punkt?: number | null } | null
  },
): SnappTreff | null {
  if (radius <= 0) return null
  const start = valg?.start
  if (start && Math.hypot(start.x - x, start.y - y) <= radius * 1.25) {
    return { x: start.x, y: start.y, slag: 'start' }
  }
  const utelatt = valg?.utelatt
  const punktR = radius * 1.15
  const kantR = radius * 0.85
  let pd = Infinity
  let px = 0
  let py = 0
  let kd = Infinity
  let kx = 0
  let ky = 0

  for (const o of objekter) {
    if (o.type !== PUNKTOBJEKT && o.type !== LINJEOBJEKT && o.type !== FLATEOBJEKT) continue
    if (utelatt && o.nøkkel === utelatt.nøkkel && utelatt.punkt === null) continue
    const b = boksAv(o)
    if (x < b.minX - punktR || x > b.maxX + punktR || y < b.minY - punktR || y > b.maxY + punktR) {
      continue
    }
    for (let i = 0; i < o.punkter.length; i++) {
      if (utelatt && o.nøkkel === utelatt.nøkkel && utelatt.punkt === i) continue
      const q = o.punkter[i]!
      if (erKontrollpunkt(q)) continue
      const d = Math.hypot(q.x - x, q.y - y)
      if (d <= punktR && d < pd) {
        pd = d
        px = q.x
        py = q.y
      }
    }
    if (
      pd === Infinity &&
      (o.type === LINJEOBJEKT || o.type === FLATEOBJEKT) &&
      (!utelatt || o.nøkkel !== utelatt.nøkkel)
    ) {
      for (const pl of polylinjer(o)) {
        for (let i = 1; i < pl.x.length; i++) {
          const ax = pl.x[i - 1]!
          const ay = pl.y[i - 1]!
          const bx = pl.x[i]!
          const by = pl.y[i]!
          const dx = bx - ax
          const dy = by - ay
          const l2 = dx * dx + dy * dy
          const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
          const ex = ax + t * dx
          const ey = ay + t * dy
          const d = Math.hypot(x - ex, y - ey)
          if (d <= kantR && d < kd) {
            kd = d
            kx = Math.round(ex)
            ky = Math.round(ey)
          }
        }
      }
    }
  }
  if (pd < Infinity) return { x: px, y: py, slag: 'punkt' }
  if (kd < Infinity) return { x: kx, y: ky, slag: 'kant' }
  return null
}

/** Angre-historikk: tilstandene før og etter den som gjelder. */
export interface Historikk<T> {
  før: T[]
  nå: T
  etter: T[]
}

const MAKS_ANGRE = 200

export function nyHistorikk<T>(nå: T): Historikk<T> {
  return { før: [], nå, etter: [] }
}

export function gjort<T>(h: Historikk<T>, nå: T): Historikk<T> {
  if (nå === h.nå) return h
  return { før: [...h.før, h.nå].slice(-MAKS_ANGRE), nå, etter: [] }
}

export function angret<T>(h: Historikk<T>): Historikk<T> {
  const forrige = h.før[h.før.length - 1]
  if (forrige === undefined) return h
  return { før: h.før.slice(0, -1), nå: forrige, etter: [h.nå, ...h.etter] }
}

export function gjortOm<T>(h: Historikk<T>): Historikk<T> {
  const neste = h.etter[0]
  if (neste === undefined) return h
  return { før: [...h.før, h.nå], nå: neste, etter: h.etter.slice(1) }
}

/**
 * Det en kartversjon endret i forhold til den den bygger på, med objektene
 * slik de var før. Følger kartversjonen, så endringene kan dokumenteres for
 * karttegneren etterpå — også de slettede objektene, som ellers bare er borte.
 */
export interface Kartendringer {
  /** Kartversjonen endringene ble gjort på. */
  basis: string
  nye: Kartobjekt[]
  endret: { før: Kartobjekt; etter: Kartobjekt }[]
  slettet: Kartobjekt[]
  /** Kartversjonene endringer ble flettet inn fra, se `Kartutkast.overførtFra`. */
  overførtFra?: string[]
  /** Kartrettingene, se `Kartutkast.rettinger`. Nøklene peker på objektene over. */
  rettinger?: Kartretting[]
}

export function endringslogg(
  u: Kartutkast,
  basis: string,
  fraFila: (nøkkel: number) => Kartobjekt | undefined,
): Kartendringer {
  const finnes = (o: Kartobjekt | undefined): o is Kartobjekt => o !== undefined
  const endret = new Set(Object.keys(u.endret).map(Number))
  const iLoggen = new Set([
    ...u.nye.map((o) => o.nøkkel),
    ...u.slettet.filter((n) => fraFila(n) !== undefined),
    ...[...endret].filter((n) => fraFila(n) !== undefined),
  ])
  const rettinger = (u.rettinger ?? [])
    .map((r) => ({ ...r, nøkler: r.nøkler.filter((n) => iLoggen.has(n)) }))
    .filter((r) => r.nøkler.length > 0)
  return {
    basis,
    nye: u.nye,
    endret: Object.values(u.endret).flatMap((etter) => {
      const før = fraFila(etter.nøkkel)
      return før ? [{ før, etter }] : []
    }),
    slettet: u.slettet.map(fraFila).filter(finnes),
    ...(u.overførtFra?.length ? { overførtFra: u.overførtFra } : {}),
    ...(rettinger.length ? { rettinger } : {}),
  }
}
