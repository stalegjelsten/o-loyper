/**
 * Tekst langs en linje: et layoutobjekt (`Kartobjekt.art === 'linjetekst'`)
 * der teksten følger en linje man tegner selv, punkt for punkt — langs en
 * bekk, en vei eller rundt en ring. `punkter` er linja i kartets
 * millimeter, og teksten står med grunnlinja på den.
 *
 * Linja går som en myk kurve gjennom punktene (den samme som midtlinja i en
 * korridor, `midtlinje` i `lib/korridor.ts`), med mindre objektet er
 * `kantet`. Hver bokstav står for seg, dreid etter retningen der midten av
 * den står, så PDF-en, forhåndsvisningen og kartet i Utskrift tegner det
 * samme av `glyferLangsLinje`. Går linja mot venstre, leses teksten fra den
 * andre enden, så den aldri står på hodet.
 *
 * Purple Pen har ingen tekst langs en linje. I .ppen står den som en vanlig
 * tekst i boksen rundt bokstavene (`kind="text"`), med linja i
 * `layout-text-path`, som Purple Pen lar ligge.
 */
import { midtlinje } from './korridor'
import { skriftbredde } from './trykk/skrifter'
import type { Kartobjekt, Punkt } from './types'

/** Hvor teksten står langs linja. */
export type Linjejuster = 'start' | 'midt' | 'slutt'

export const LINJEJUSTER: { verdi: Linjejuster; navn: string }[] = [
  { verdi: 'start', navn: 'Start' },
  { verdi: 'midt', navn: 'Midt' },
  { verdi: 'slutt', navn: 'Slutt' },
]

/** Sifferhøyden (mm på arket) en ny tekst langs linje får. */
export const STANDARD_LINJETEKSTHØYDE = 3

/** Én bokstav: venstre ende av grunnlinja, og dreiningen i radianer mot klokka. */
export interface Glyf {
  tegn: string
  x: number
  y: number
  vinkel: number
}

/** Linja teksten følger: kurven gjennom punktene, lest i den retningen teksten blir lesbar. */
export function tekstlinje(o: Pick<Kartobjekt, 'punkter' | 'kantet'>): Punkt[] {
  const linje = midtlinje({ punkter: o.punkter, ...(o.kantet ? { kantet: true } : {}) })
  const første = linje[0]
  const siste = linje[linje.length - 1]
  return første && siste && siste.x < første.x ? [...linje].reverse() : linje
}

/** Punktet og retningen `s` mm ut langs linja; utenfor endene går den rett fram. */
function langs(
  linje: Punkt[],
  lengder: number[],
  s: number,
): { x: number; y: number; dx: number; dy: number } {
  const n = linje.length
  let i = 1
  while (i < n - 1 && lengder[i]! < s) i++
  const a = linje[i - 1]!
  const b = linje[i]!
  const l = lengder[i]! - lengder[i - 1]!
  const dx = l > 0 ? (b.x - a.x) / l : 1
  const dy = l > 0 ? (b.y - a.y) / l : 0
  const t = s - lengder[i - 1]!
  return { x: a.x + dx * t, y: a.y + dy * t, dx, dy }
}

/**
 * Bokstavene i `tekst` lagt langs linja, med skriftstørrelsen `størrelse` i
 * kartets millimeter (y oppover). Den som tegner, setter hver bokstav med
 * venstre ende av grunnlinja i `x`, `y` og dreid `vinkel`.
 */
export function glyferLangsLinje(
  punkter: Punkt[],
  tekst: string,
  størrelse: number,
  valg: { fet?: boolean; navn?: string; juster?: Linjejuster; kantet?: boolean } = {},
): Glyf[] {
  const linje = tekstlinje({ punkter, ...(valg.kantet ? { kantet: true } : {}) })
  if (linje.length < 2 || !tekst || størrelse <= 0) return []
  const lengder = [0]
  for (let i = 1; i < linje.length; i++) {
    lengder.push(lengder[i - 1]! + Math.hypot(linje[i]!.x - linje[i - 1]!.x, linje[i]!.y - linje[i - 1]!.y))
  }
  const total = lengder[lengder.length - 1]!
  if (total <= 0) return []
  const fet = Boolean(valg.fet)
  const vidde = (t: string) => skriftbredde(t, { navn: valg.navn, fet }) * størrelse
  const bredde = vidde(tekst)
  const juster = valg.juster ?? 'start'
  let s = juster === 'midt' ? (total - bredde) / 2 : juster === 'slutt' ? total - bredde : 0
  const ut: Glyf[] = []
  for (const tegn of tekst) {
    const b = vidde(tegn)
    // Bokstaven dreies etter retningen midt på den, og står med midten på linja.
    const m = langs(linje, lengder, s + b / 2)
    if (tegn.trim()) {
      ut.push({ tegn, x: m.x - (m.dx * b) / 2, y: m.y - (m.dy * b) / 2, vinkel: Math.atan2(m.dy, m.dx) })
    }
    s += b
  }
  return ut
}

/** Skriftstørrelsen i kartets millimeter, av sifferhøyden på arket. */
export function linjetekststørrelse(o: Pick<Kartobjekt, 'skrift'>, tilKartMm: number): number {
  return ((o.skrift?.høyde ?? STANDARD_LINJETEKSTHØYDE) * tilKartMm) / 0.72
}

/**
 * Boksen rundt bokstavene, i kartets millimeter: hjørnet øverst til venstre
 * og nederst til høyre, slik en vanlig tekst står i .ppen.
 */
export function linjetekstboks(glyfer: Glyf[], størrelse: number, fet = false, navn?: string): [Punkt, Punkt] | null {
  if (glyfer.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const g of glyfer) {
    const b = skriftbredde(g.tegn, { navn, fet }) * størrelse
    const cos = Math.cos(g.vinkel)
    const sin = Math.sin(g.vinkel)
    // Hjørnene i bokstaven: fra litt under grunnlinja til toppen.
    for (const [u, v] of [[0, -0.25], [b, -0.25], [0, 0.85], [b, 0.85]] as const) {
      const vv = v * størrelse
      const x = g.x + u * cos - vv * sin
      const y = g.y + u * sin + vv * cos
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  return [
    { x: minX, y: maxY },
    { x: maxX, y: minY },
  ]
}

/** `layout-text-path` i .ppen: «x,y;x,y;…». */
export function linjeTilAttributt(punkter: Punkt[]): string {
  const tall = (v: number) => String(Math.round(v * 1000) / 1000)
  return punkter.map((p) => `${tall(p.x)},${tall(p.y)}`).join(';')
}

export function linjeFraAttributt(tekst: string): Punkt[] {
  return tekst
    .split(';')
    .map((par) => par.split(',').map(Number))
    .filter((par) => par.length === 2 && par.every(Number.isFinite))
    .map(([x, y]) => ({ x: x!, y: y! }))
}
