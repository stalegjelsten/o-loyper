/**
 * Geometrien trykkrendreren tegner med, i kart-millimeter.
 *
 * Skjermkartet går via GeoJSON, og der blir en kurve til rette linjestykker
 * før noen har bestemt hvor fint den skal deles. På trykk er det ikke godt nok:
 * en høydekurve skal være en kurve helt fram til skriveren. Derfor to former
 * her. `Bane` holder på Bézier-kurvene slik OCAD lagret dem, og skrives rett ut
 * i PDF-en. `Polylinje` er den samme linja delt i rette stykker, og brukes bare
 * der vi må måle langs linja — strekmønstre, symboler langs linja og parallelle
 * kantlinjer.
 */
import type { OcadKoordinat } from '../kartsymboler'

/**
 * En bane som en flat liste av tall: en operasjonskode fulgt av koordinatene
 * dens. Et kart har hundretusenvis av punkter, og ett objekt per punkt ville
 * kostet mer minne enn kartfila selv.
 */
export type Bane = number[]

/** Flytt til (x, y) — begynner en ny delbane. */
export const FLYTT = 0
/** Rett linje til (x, y). */
export const LINJE = 1
/** Bézier-kurve: to kontrollpunkter og endepunktet, seks tall. */
export const KURVE = 2
/** Lukk delbanen. */
export const LUKK = 3

/** En linje delt i rette stykker, med lengden målt fram til hvert punkt. */
export interface Polylinje {
  x: number[]
  y: number[]
  /** Egenskaper ved punktet, se konstantene under. */
  flagg: number[]
  /** Lengden langs linja fra starten til punktet. */
  s: number[]
}

/** Strekmønsteret begynner på nytt her — OCADs hjørnepunkt og strekpunkt. */
export const SEKSJON = 1
/** Et hjørnepunkt, der linjesymbolets hjørnesymbol skal stå. */
export const HJØRNE = 2
/** Stykket som begynner her har ingen venstre kantlinje. */
export const UTEN_VENSTRE = 4
/** Stykket som begynner her har ingen høyre kantlinje. */
export const UTEN_HØYRE = 8

/**
 * Hvor langt en oppdelt kurve får ligge fra den egentlige, i millimeter.
 * Fem tusendels millimeter er godt under det en skriver klarer å vise.
 */
const TOLERANSE = 0.005

const førsteKontroll = (c: OcadKoordinat) => ((c.xFlags ?? 0) & 1) !== 0
const hull = (c: OcadKoordinat) => ((c.yFlags ?? 0) & 2) !== 0

/**
 * Bygger en bane av OCAD-koordinater, med kurvene i behold.
 *
 * Et punkt merket som første hullpunkt begynner en ny delbane: en flate med
 * hull er lagret som én lang punktrekke.
 */
export function ocadBane(coords: OcadKoordinat[], lukk = false, enhet = 100): Bane {
  const ut: Bane = []
  let åpen = false
  for (let i = 0; i < coords.length; i++) {
    const c = coords[i]!
    if (i === 0 || hull(c)) {
      if (åpen && lukk) ut.push(LUKK)
      ut.push(FLYTT, c[0]! / enhet, c[1]! / enhet)
      åpen = true
      continue
    }
    const c2 = coords[i + 1]
    const ende = coords[i + 2]
    if (førsteKontroll(c) && c2 && ende) {
      ut.push(
        KURVE,
        c[0]! / enhet,
        c[1]! / enhet,
        c2[0]! / enhet,
        c2[1]! / enhet,
        ende[0]! / enhet,
        ende[1]! / enhet,
      )
      i += 2
      continue
    }
    ut.push(LINJE, c[0]! / enhet, c[1]! / enhet)
  }
  if (åpen && lukk) ut.push(LUKK)
  return ut
}

function flaggFra(c: OcadKoordinat): number {
  const x = c.xFlags ?? 0
  const y = c.yFlags ?? 0
  let f = 0
  if (y & 1) f |= SEKSJON | HJØRNE
  if (y & 8) f |= SEKSJON
  if (x & 4) f |= UTEN_VENSTRE
  if (y & 4) f |= UTEN_HØYRE
  return f
}

/**
 * Deler OCAD-koordinater i rette stykker, én polylinje per delbane.
 *
 * Med `lukk` føres hver delbane tilbake til startpunktet, slik kantlinja rundt
 * en flate går.
 */
export function ocadPolylinjer(
  coords: OcadKoordinat[],
  lukk = false,
  enhet = 100,
): Polylinje[] {
  const ut: Polylinje[] = []
  const toleranse = TOLERANSE * (100 / enhet)
  let p: Polylinje | null = null

  const legg = (x: number, y: number, f: number) => {
    const n = p!.x.length
    // To like punkter etter hverandre gir et stykke uten retning, og da har
    // hverken symboler eller kantlinjer noe å rette seg etter.
    if (n > 0 && p!.x[n - 1] === x && p!.y[n - 1] === y) {
      p!.flagg[n - 1]! |= f
      return
    }
    p!.x.push(x)
    p!.y.push(y)
    p!.flagg.push(f)
  }

  for (let i = 0; i < coords.length; i++) {
    const c = coords[i]!
    if (i === 0 || hull(c) || !p) {
      p = { x: [], y: [], flagg: [], s: [] }
      ut.push(p)
      legg(c[0]! / enhet, c[1]! / enhet, flaggFra(c))
      continue
    }
    const c2 = coords[i + 1]
    const ende = coords[i + 2]
    if (førsteKontroll(c) && c2 && ende) {
      const n = p.x.length - 1
      // Kantlinjene slås av for hele stykket, altså for alle delene kurven
      // blir til.
      const side = p.flagg[n]! & (UTEN_VENSTRE | UTEN_HØYRE)
      kurvepunkter(
        p.x[n]!,
        p.y[n]!,
        c[0]! / enhet,
        c[1]! / enhet,
        c2[0]! / enhet,
        c2[1]! / enhet,
        ende[0]! / enhet,
        ende[1]! / enhet,
        (x, y) => legg(x, y, side),
        toleranse,
      )
      legg(ende[0]! / enhet, ende[1]! / enhet, flaggFra(ende))
      i += 2
      continue
    }
    legg(c[0]! / enhet, c[1]! / enhet, flaggFra(c))
  }

  for (const linje of ut) {
    if (lukk && linje.x.length > 1) {
      const n = linje.x.length - 1
      if (linje.x[0] !== linje.x[n] || linje.y[0] !== linje.y[n]) {
        linje.x.push(linje.x[0]!)
        linje.y.push(linje.y[0]!)
        linje.flagg.push(0)
      }
    }
    målLengder(linje)
  }
  return ut.filter((linje) => linje.x.length > 1)
}

/** Bygger en polylinje av ferdige punkter, og måler den. */
export function polylinje(x: number[], y: number[], flagg?: number[]): Polylinje {
  const p: Polylinje = { x, y, flagg: flagg ?? x.map(() => 0), s: [] }
  målLengder(p)
  return p
}

function målLengder(p: Polylinje): void {
  p.s.length = 0
  let sum = 0
  for (let i = 0; i < p.x.length; i++) {
    if (i > 0) sum += Math.hypot(p.x[i]! - p.x[i - 1]!, p.y[i]! - p.y[i - 1]!)
    p.s.push(sum)
  }
}

/**
 * Punktene mellom endene av en Bézier-kurve, tett nok til at de rette
 * stykkene ikke skiller seg fra kurven.
 *
 * Antallet følger av hvor krum kurven er: avviket ved jevn deling i n stykker
 * er høyst ¾ av den største andrederiverte, delt på n².
 */
function kurvepunkter(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  legg: (x: number, y: number) => void,
  toleranse = TOLERANSE,
): void {
  const krumning = Math.max(
    Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2),
    Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3),
  )
  const n = Math.min(200, Math.max(1, Math.ceil(Math.sqrt((0.75 * krumning) / toleranse))))
  for (let i = 1; i < n; i++) {
    const t = i / n
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const c = 3 * u * t * t
    const d = t * t * t
    legg(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3)
  }
}

/** Stykket som inneholder lengden s: indeksen til punktet det begynner i. */
function stykkeVed(p: Polylinje, s: number): number {
  let lav = 0
  let høy = p.s.length - 2
  while (lav < høy) {
    const midt = (lav + høy + 1) >> 1
    if (p.s[midt]! <= s) lav = midt
    else høy = midt - 1
  }
  return lav
}

/** Punktet en gitt lengde ut langs linja, og retningen linja har der. */
export function punktVed(
  p: Polylinje,
  s: number,
): { x: number; y: number; vinkel: number } {
  const total = p.s[p.s.length - 1]!
  const klemt = Math.min(Math.max(s, 0), total)
  const i = stykkeVed(p, klemt)
  const lengde = p.s[i + 1]! - p.s[i]!
  const t = lengde > 0 ? (klemt - p.s[i]!) / lengde : 0
  const dx = p.x[i + 1]! - p.x[i]!
  const dy = p.y[i + 1]! - p.y[i]!
  return { x: p.x[i]! + dx * t, y: p.y[i]! + dy * t, vinkel: Math.atan2(dy, dx) }
}

/**
 * Hvor lang bit av linja hovedretningen regnes over, i kartets millimeter.
 * Et stup kortere enn dette får én retning for alle taggene; på et lengre
 * glattes svingene ut over så mye linje.
 */
export const HOVEDRETNING_MM = 4

/**
 * Retningen taggen ved lengden `s` skal stå vinkelrett på, i radianer som
 * `punktVed`.
 *
 * Retningen er korden over en bit på `vindu` millimeter rundt taggen
 * (skjøvet inn når den ville gått forbi en ende), men bare der linja buer
 * bort fra taggene: der står taggene på innsiden av svingen og ville møttes.
 * Buer linja mot taggene, som et stup rundt en knaus med taggene utover,
 * stråler de ut fra buen, slik de skal, og står vinkelrett på stykket der
 * de står. `side` er siden taggene står på, i symbolets rom: fortegnet til
 * y i elementene (positiv y er venstre for linja, slik `tegnElementer`
 * dreier dem); 0 når den ikke er kjent, og da gjelder korden overalt.
 *
 * Svinger biten så mye at korden er under halvparten av lengden (en U),
 * betyr korden ikke noe, og retningen der taggen står, brukes som før.
 */
export function hovedretning(p: Polylinje, s: number, side = 0, vindu = HOVEDRETNING_MM): number {
  const total = p.s[p.s.length - 1]!
  const her = punktVed(p, s)
  if (total <= 0) return her.vinkel
  const bredde = Math.min(vindu, total)
  const fra = Math.min(Math.max(s - bredde / 2, 0), total - bredde)
  const a = punktVed(p, fra)
  const b = punktVed(p, fra + bredde)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const korde = Math.hypot(dx, dy)
  if (korde < bredde / 2) return her.vinkel
  if (side !== 0) {
    // Hvor midten av biten ligger i forhold til korden: på taggenes side
    // buer linja mot dem, og de stråler ut.
    const m = punktVed(p, fra + bredde / 2)
    const utbuling = (dx * (m.y - a.y) - dy * (m.x - a.x)) / korde
    if (utbuling * side > 0) return her.vinkel
  }
  return Math.atan2(dy, dx)
}

/** Legger biten av linja mellom to lengder til en bane, som en egen delbane. */
export function utdrag(p: Polylinje, fra: number, til: number, ut: Bane): void {
  const total = p.s[p.s.length - 1]!
  const a = Math.max(fra, 0)
  const b = Math.min(til, total)
  if (b <= a) return
  const start = punktVed(p, a)
  ut.push(FLYTT, start.x, start.y)
  for (let i = stykkeVed(p, a) + 1; i < p.s.length && p.s[i]! < b; i++) {
    if (p.s[i]! > a) ut.push(LINJE, p.x[i]!, p.y[i]!)
  }
  const slutt = punktVed(p, b)
  ut.push(LINJE, slutt.x, slutt.y)
}

/**
 * Hvor spisst et hjørne kan være før det skjæres av framfor å føres ut i en
 * spiss. Samme grense som PDF-en settes opp med, så kantlinjer vi regner ut
 * selv og streker leseren tegner, oppfører seg likt i samme hjørne.
 */
export const GJÆRINGSGRENSE = 4

/**
 * Linja flyttet sidelengs, positiv avstand mot venstre i tegneretningen.
 *
 * Brukes til kantlinjene på en vei. Hjørnene føres ut i en spiss, som på en
 * strek med gjæret hjørne; er hjørnet for spisst, skjæres det av med to punkter.
 * Hvert opprinnelig punkt gir ett eller to nye, og `fra` forteller hvilket
 * punkt de kom fra — det trengs for å slå av kantlinja stykkevis.
 */
export function forskyv(
  p: Polylinje,
  avstand: number,
): { x: number[]; y: number[]; fra: number[] } {
  const n = p.x.length
  const lukket = n > 2 && p.x[0] === p.x[n - 1] && p.y[0] === p.y[n - 1]
  const x: number[] = []
  const y: number[] = []
  const fra: number[] = []

  /** Enhetsnormalen til stykket som begynner i punkt i. */
  const normal = (i: number): [number, number] | null => {
    if (i < 0 || i >= n - 1) return null
    const dx = p.x[i + 1]! - p.x[i]!
    const dy = p.y[i + 1]! - p.y[i]!
    const l = Math.hypot(dx, dy)
    return l > 0 ? [-dy / l, dx / l] : null
  }

  for (let i = 0; i < n; i++) {
    let inn = normal(i - 1)
    let ut = normal(i)
    if (lukket && i === 0) inn = normal(n - 2)
    if (lukket && i === n - 1) ut = normal(0)
    const a = inn ?? ut
    const b = ut ?? inn
    if (!a || !b) continue

    const mx = a[0] + b[0]
    const my = a[1] + b[1]
    const ml = Math.hypot(mx, my)
    // Projeksjonen av gjæringsretningen på normalen: sinus til halve hjørnet.
    const sinHalv = ml > 0 ? (mx * a[0] + my * a[1]) / ml : 0
    if (ml > 0 && sinHalv >= 1 / GJÆRINGSGRENSE) {
      const k = avstand / sinHalv / ml
      x.push(p.x[i]! + mx * k)
      y.push(p.y[i]! + my * k)
      fra.push(i)
    } else {
      x.push(p.x[i]! + a[0] * avstand, p.x[i]! + b[0] * avstand)
      y.push(p.y[i]! + a[1] * avstand, p.y[i]! + b[1] * avstand)
      fra.push(i, i)
    }
  }
  return { x, y, fra }
}

/** En sirkel som fire Bézier-kurver, lagt til banen som en lukket delbane. */
export function sirkel(cx: number, cy: number, r: number, ut: Bane): void {
  // Avstanden til kontrollpunktene som gir best tilnærming til en kvartsirkel.
  const k = 0.5522847498 * r
  ut.push(
    FLYTT, cx + r, cy,
    KURVE, cx + r, cy + k, cx + k, cy + r, cx, cy + r,
    KURVE, cx - k, cy + r, cx - r, cy + k, cx - r, cy,
    KURVE, cx - r, cy - k, cx - k, cy - r, cx, cy - r,
    KURVE, cx + k, cy - r, cx + r, cy - k, cx + r, cy,
    LUKK,
  )
}

/** Delbanene i en bane hver for seg, som egne baner. */
export function enkeltbaner(bane: Bane): Bane[] {
  const ut: Bane[] = []
  for (let i = 0; i < bane.length; ) {
    const op = bane[i]!
    const tall = 1 + (op === KURVE ? 6 : op === LUKK ? 0 : 2)
    if (op === FLYTT || ut.length === 0) ut.push([])
    ut.at(-1)!.push(...bane.slice(i, i + tall))
    i += tall
  }
  return ut
}

/** Omsluttende boks for en bane. Kontrollpunktene regnes med, så boksen kan være litt romslig. */
export function omriss(bane: Bane): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    const par = op === KURVE ? 3 : op === LUKK ? 0 : 1
    for (let j = 0; j < par; j++) {
      const x = bane[i++]!
      const y = bane[i++]!
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  return { minX, minY, maxX, maxY }
}

/**
 * Om et punkt ligger inne i flata ringene avgrenser, med hull regnet som
 * utenfor: et punkt er inne når en stråle fra det krysser kanten et odde antall
 * ganger.
 */
export function innenfor(ringer: Polylinje[], x: number, y: number): boolean {
  let inne = false
  for (const r of ringer) {
    for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) {
      const yi = r.y[i]!
      const yj = r.y[j]!
      if (yi > y !== yj > y) {
        const kryss = ((r.x[j]! - r.x[i]!) * (y - yi)) / (yj - yi) + r.x[i]!
        if (x < kryss) inne = !inne
      }
    }
  }
  return inne
}

/**
 * Et tall mellom −0,5 og 0,5 som er det samme hver gang for samme rute.
 *
 * Steinet grunn tegnes med prikker strødd uregelmessig. Tilfeldigheten må være
 * den samme fra gang til gang: to utskrifter av samme kart skal være like, og
 * prikkene skal ligge likt på skjermen og arket.
 */
export function rutestøy(i: number, j: number, salt: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296 - 0.5
}
