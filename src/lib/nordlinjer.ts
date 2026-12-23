/**
 * Nordlinjene i kartet, som et rutenett av parallelle linjer.
 *
 * Et hvitt felt i layouten kan slippe nordlinjene gjennom
 * (`Kartobjekt.nordlinjer`). Linjene i kartfila egner seg dårlig til det:
 * karttegneren har kuttet dem der de går over tekst, symboler og andre
 * detaljer. Retningen, avstanden og strektykkelsen er derimot de samme over
 * hele kartet, så de leses ut av linjene, og nye, hele linjer tegnes der de
 * skulle stått — klippet til feltet.
 *
 * Alt er i kartets millimeter, som layouten og kartfila (y oppover).
 */
import type { Punkt } from './types'

export interface Nordlinjegitter {
  /** Retningen langs linjene, som enhetsvektor. */
  retning: Punkt
  /** Avstanden mellom linjene, i millimeter. */
  avstand: number
  /**
   * Hvor en linje går: avstanden fra origo langs normalen (retningen dreid
   * 90° med klokka, østover for nordlinjer), modulo `avstand`.
   */
  fase: number
  /** Strektykkelsen, i millimeter. */
  bredde: number
  /** Fargenummeret i kartets fargetabell. */
  farge: number
  /** Fargen på skjermen, som CSS. */
  css: string
  /**
   * Hvor kartets egne linjer går: for hver linje i rutenettet (`c`, avstanden
   * langs normalen) stykkene langs `retning` der fila har linja, med små kutt
   * slått sammen. Gir hvor det er kart, siden et hvitt felt ellers bare vet
   * hva det dekker — et blankt parti utenfor det kartlagte er ikke kart.
   * Mangler når rutenettet er lest av en skravur.
   */
  kartlinjer?: { avstand: number; linjer: { c: number; stykker: [number, number][] }[] }
  /**
   * Hvor det er kart når rutenettet er dreid (misvisningen, `dreidGitter`):
   * et rektangel rundt hvert stykke av kartets egne linjer, så bredt som
   * avstanden mellom dem og forlenget i endene. `kartlinjer` gjelder ikke
   * lenger, siden de nye linjene går på skrå over de gamle.
   */
  kartflate?: Punkt[][]
}

/**
 * Om et symbol er nordlinjer (magnetisk nord, 601 i ISOM og ISSprOM). Norske
 * kart nummererer ikke alltid likt, så navnet teller også.
 */
export function erNordlinje(kode: string, navn: string): boolean {
  return /^601(\.|$)/.test(kode.trim()) || /nord.?linj|north.?line|meridian|magneti(sk|c) nord/i.test(navn)
}

/** CMYK (0–1) som en CSS-farge, slik fargen omtrent ser ut på skjermen. */
export function cmykTilCss([c, m, y, k]: readonly number[]): string {
  const kanal = (v: number) => Math.round(255 * (1 - Math.min(1, Math.max(0, v ?? 0))) * (1 - Math.min(1, Math.max(0, k ?? 0))))
  return `rgb(${kanal(c!)}, ${kanal(m!)}, ${kanal(y!)})`
}

/** Hvor langt fra rutenettet en linje kan stå, i andeler av avstanden. */
const SLINGRING = 0.15

/**
 * Finner rutenettet ut fra nordlinjene i kartet: hver linje som en rekke
 * punkter. Gir `null` når det ikke er minst to linjer å måle avstanden
 * mellom. Linjer som ikke står i rutenettet, teller ikke.
 */
export function finnNordlinjegitter(
  linjer: readonly (readonly Punkt[])[],
  stil: { bredde: number; farge: number; css: string },
): Nordlinjegitter | null {
  // Retningen, veid med lengden. Vinkelen dobles, så en linje tegnet sørover
  // teller likt med en tegnet nordover.
  let sx = 0
  let sy = 0
  for (const l of linjer) {
    for (let i = 1; i < l.length; i++) {
      const dx = l[i]!.x - l[i - 1]!.x
      const dy = l[i]!.y - l[i - 1]!.y
      const len = Math.hypot(dx, dy)
      if (len === 0) continue
      const v = 2 * Math.atan2(dy, dx)
      sx += len * Math.cos(v)
      sy += len * Math.sin(v)
    }
  }
  if (sx === 0 && sy === 0) return null
  const vinkel = Math.atan2(sy, sx) / 2
  let retning = { x: Math.cos(vinkel), y: Math.sin(vinkel) }
  // Pek nordover (eller østover for vannrette linjer), så tallene er stabile.
  if (retning.y < 0 || (retning.y === 0 && retning.x < 0)) retning = { x: -retning.x, y: -retning.y }
  // Normalen peker østover for linjer mot nord, så avstanden øker mot høyre.
  const normal = { x: retning.y, y: -retning.x }

  // Hvor hver linje står på tvers, og grupper av biter av samme linje.
  const avstander = linjer
    .filter((l) => l.length >= 2)
    .map((l) => l.reduce((s, p) => s + p.x * normal.x + p.y * normal.y, 0) / l.length)
    .sort((a, b) => a - b)
  const grupper: number[] = []
  for (const d of avstander) {
    const siste = grupper[grupper.length - 1]
    if (siste !== undefined && d - siste < 1) continue
    grupper.push(d)
  }
  if (grupper.length < 2) return null
  const steg = grupper.slice(1).map((d, i) => d - grupper[i]!)
  // Nedre median: mangler det linjer, er de store stegene flest i den øvre halvdelen.
  const median = [...steg].sort((a, b) => a - b)[Math.floor((steg.length - 1) / 2)]!
  if (!(median > 1)) return null

  // En løs linje utenfor rutenettet (en bit tegnet midt mellom to) ville
  // gitt to korte steg og dratt avstanden ned. Bare linjene som står et helt
  // antall steg fra hverandre, er med: de som passer med flest andre.
  const passer = (d: number, fra: number) => {
    const k = (d - fra) / median
    return Math.abs(k - Math.round(k)) < SLINGRING
  }
  let ref = grupper[0]!
  let flest = 0
  for (const r of grupper) {
    const antall = grupper.filter((d) => passer(d, r)).length
    if (antall > flest) {
      flest = antall
      ref = r
    }
  }
  const med = grupper.filter((d) => passer(d, ref))
  if (med.length < 2) return null

  // Linja gjennom (steg nr., avstand) med minste kvadrater: stigningen er
  // avstanden mellom linjene, og skjæringen er fasen.
  const ks = med.map((d) => Math.round((d - ref) / median))
  const kSnitt = ks.reduce((s, k) => s + k, 0) / ks.length
  const dSnitt = med.reduce((s, d) => s + d, 0) / med.length
  let teller = 0
  let nevner = 0
  ks.forEach((k, i) => {
    teller += (k - kSnitt) * (med[i]! - dSnitt)
    nevner += (k - kSnitt) ** 2
  })
  const avstand = nevner > 0 ? teller / nevner : median
  if (!(avstand > 1)) return null
  const fase = (((dSnitt - avstand * kSnitt) % avstand) + avstand) % avstand

  // Hvor hver linje i rutenettet går, langs retningen.
  const perLinje = new Map<number, [number, number][]>()
  for (const l of linjer) {
    if (l.length < 2) continue
    const d = l.reduce((s, p) => s + p.x * normal.x + p.y * normal.y, 0) / l.length
    const k = (d - fase) / avstand
    if (Math.abs(k - Math.round(k)) >= SLINGRING) continue
    const t = l.map((p) => p.x * retning.x + p.y * retning.y)
    const stykker = perLinje.get(Math.round(k)) ?? []
    stykker.push([Math.min(...t), Math.max(...t)])
    perLinje.set(Math.round(k), stykker)
  }
  const kartlinjer = [...perLinje]
    .sort((a, b) => a[0] - b[0])
    .map(([k, stykker]) => ({ c: fase + k * avstand, stykker: forene(stykker, KUTT_MM) }))
  return { retning, avstand, fase, ...stil, kartlinjer: { avstand, linjer: kartlinjer } }
}

/**
 * Kutt i kartets egne linjer (ved tekst og detaljer) som er kortere enn
 * dette, er ikke kanten av kartet.
 */
const KUTT_MM = 15

/**
 * Stykkene der kartet har linja `c` (fra den nærmeste av kartets egne linjer,
 * så det virker også i et tettere rutenett), eller `null` når rutenettet ikke
 * vet det. Lenger ut enn én avstand fra kartets ytterste linje er det ikke
 * kart.
 */
function kartPåLinja(g: Nordlinjegitter, c: number): [number, number][] | null {
  const kl = g.kartlinjer
  if (!kl || kl.linjer.length === 0) return null
  let nærmest = kl.linjer[0]!
  for (const l of kl.linjer) if (Math.abs(l.c - c) < Math.abs(nærmest.c - c)) nærmest = l
  return Math.abs(nærmest.c - c) <= kl.avstand + 1e-9 ? nærmest.stykker : []
}

type Ringer = readonly (readonly Punkt[])[]

/**
 * Nordlinjene innenfor en flate, som rette stykker. Flata er en eller flere
 * ringer, og et område som er omsluttet to ganger, er utenfor (partall-ulik),
 * som et nøkkelhull.
 */
export function nordlinjerI(ringer: Ringer, g: Nordlinjegitter): [Punkt, Punkt][] {
  return nordlinjerIFelter([{ ringer, kanter: ringer }], [], g)
}

/** Hvor langt ut fra kartet nordlinjene står i et hvitt felt: 1 tomme på arket. */
export const NORDLINJER_UT_MM = 25.4

/**
 * Et hvitt felt som slipper nordlinjene gjennom: flata, og kanten mot kartet
 * — hullet i et nøkkelhull, eller feltets egen kant.
 */
export interface Nordlinjefelt {
  ringer: Ringer
  kanter: Ringer
  /** Feltet dekker alt utenfor kantene, også utenfor arket (et nøkkelhull). */
  utenfor?: boolean
}

/**
 * Nordlinjene i hvite felt som slipper dem gjennom (`med`), unntatt der et
 * hvitt felt som ikke gjør det (`uten`), ligger over — som margen og
 * tittelfeltet i en arkmal. Med `nær` går hver linje bare så langt videre
 * der den forlater kartet (i kartets millimeter, målt langs linja), ikke
 * over hele feltet. Kartet er det ingen hvite felt dekker.
 */
export function nordlinjerIFelter(
  med: readonly Nordlinjefelt[],
  uten: readonly Nordlinjefelt[],
  g: Nordlinjegitter,
  nær?: number,
): [Punkt, Punkt][] {
  const { retning: u, avstand } = g
  const n = { x: u.y, y: -u.x }
  // Med `nær` er det kanten mot kartet, ikke hele feltet, som avgjør hvor
  // langt ut linjene kan stå — et nøkkelhull rundt kartet kan være enormt.
  let min = Infinity
  let max = -Infinity
  for (const felt of med) {
    for (const r of nær === undefined ? felt.ringer : felt.kanter) {
      for (const p of r) {
        const d = p.x * n.x + p.y * n.y
        if (d - (nær ?? 0) < min) min = d - (nær ?? 0)
        if (d + (nær ?? 0) > max) max = d + (nær ?? 0)
      }
    }
  }
  if (!Number.isFinite(min)) return []
  const ut: [Punkt, Punkt][] = []
  const første = Math.ceil((min - g.fase) / avstand)
  const siste = Math.floor((max - g.fase) / avstand)
  // Et ark er sjelden mer enn noen titalls linjer bredt; dette er et vern mot
  // et feilmålt rutenett.
  if (siste - første > 2000) return []
  for (let k = første; k <= siste; k++) {
    const c = g.fase + k * avstand
    let inne = forene(med.flatMap((felt) => innenfor(felt.ringer, c, n, u)))
    const ikke = forene(uten.flatMap((felt) => innenfor(felt.ringer, c, n, u)))
    if (nær !== undefined) {
      const hvitt = forene([...med, ...uten].flatMap((felt) => hvittPåLinja(felt, c, n, u)))
      inne = snitt(inne, utFraKartet(hvitt, nær, kartPåLinja(g, c)))
    }
    if (ikke.length > 0) inne = trekkFra(inne, ikke)
    for (const [t0, t1] of inne) {
      if (t1 - t0 < 1e-9) continue
      ut.push([
        { x: c * n.x + t0 * u.x, y: c * n.y + t0 * u.y },
        { x: c * n.x + t1 * u.x, y: c * n.y + t1 * u.y },
      ])
    }
  }
  return ut
}

/**
 * Det feltet dekker på linja. Et nøkkelhull dekker alt utenom hullet, også
 * utenfor ytterkanten, der det ikke er noe kart å regne fra.
 */
function hvittPåLinja(felt: Nordlinjefelt, c: number, n: Punkt, u: Punkt): [number, number][] {
  if (!felt.utenfor) return innenfor(felt.ringer, c, n, u)
  const ut: [number, number][] = []
  let fra = -Infinity
  for (const [a, b] of forene(innenfor(felt.kanter, c, n, u))) {
    ut.push([fra, a])
    fra = b
  }
  ut.push([fra, Infinity])
  return ut
}

/** Et glipp mellom to hvite felt som er smalere enn dette, er ikke kart. */
const GLIPP_MM = 0.3

/**
 * Stykkene av en linje som ligger høyst `d` fra kartet langs linja: kartet er
 * det `hvitt` (de hvite feltene på linja, sammenslått og sortert) ikke
 * dekker, og der kartfila har linja (`egne`, når det er kjent), og hvert
 * stykke av det strekkes `d` ut i hver ende.
 */
function utFraKartet(hvitt: [number, number][], d: number, egne: [number, number][] | null): [number, number][] {
  const kart: [number, number][] = []
  let fra = -Infinity
  for (const [a, b] of hvitt) {
    if (a - fra > GLIPP_MM) kart.push([fra, a])
    fra = b
  }
  kart.push([fra, Infinity])
  const der = egne ? snitt(kart, egne) : kart
  return forene(der.map(([a, b]) => [a - d, b + d]))
}

/** Det to sammenslåtte, sorterte lister av stykker har felles. */
function snitt(a: [number, number][], b: [number, number][]): [number, number][] {
  const ut: [number, number][] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const fra = Math.max(a[i]![0], b[j]![0])
    const til = Math.min(a[i]![1], b[j]![1])
    if (fra < til) ut.push([fra, til])
    if (a[i]![1] < b[j]![1]) i++
    else j++
  }
  return ut
}

/** Stykkene av linja `p·n = c` som ligger inne i flata, som [fra, til] langs `u`. */
function innenfor(ringer: Ringer, c: number, n: Punkt, u: Punkt): [number, number][] {
  const kryss: number[] = []
  for (const r of ringer) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]!
      const b = r[(i + 1) % r.length]!
      const da = a.x * n.x + a.y * n.y - c
      const db = b.x * n.x + b.y * n.y - c
      // Halvåpent, så et hjørne akkurat på linja teller én gang.
      if (da <= 0 === db <= 0) continue
      const t = da / (da - db)
      kryss.push((a.x + (b.x - a.x) * t) * u.x + (a.y + (b.y - a.y) * t) * u.y)
    }
  }
  kryss.sort((a, b) => a - b)
  const ut: [number, number][] = []
  for (let i = 0; i + 1 < kryss.length; i += 2) ut.push([kryss[i]!, kryss[i + 1]!])
  return ut
}

/** Slår sammen stykker som overlapper (eller har glipper under `glipp`), sortert. */
function forene(stykker: [number, number][], glipp = 0): [number, number][] {
  const sortert = stykker.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  const ut: [number, number][] = []
  for (const [a, b] of sortert) {
    const siste = ut[ut.length - 1]
    if (siste && a <= siste[1] + glipp) siste[1] = Math.max(siste[1], b)
    else ut.push([a, b])
  }
  return ut
}

/** `inne` uten det som ligger i `ikke`; begge sammenslått og sortert. */
function trekkFra(inne: [number, number][], ikke: [number, number][]): [number, number][] {
  const ut: [number, number][] = []
  for (const [a, b] of inne) {
    let fra = a
    for (const [x, y] of ikke) {
      if (y <= fra || x >= b) continue
      if (x > fra) ut.push([fra, x])
      fra = Math.max(fra, y)
      if (fra >= b) break
    }
    if (fra < b) ut.push([fra, b])
  }
  return ut
}
