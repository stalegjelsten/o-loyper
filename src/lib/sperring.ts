/**
 * Sperring: et sperret vegvalg, tegnet slik det er vanlig i Norge — en tykk
 * grense som ikke skal krysses (707) der sperringa står i terrenget, og et
 * belte med forbudt område (709, krysskravert) bak den, på høyre side i
 * retningen streken er tegnet. Grensa viser hvor sperringa er; skraveringa
 * viser tydelig at vegvalget er ulovlig.
 *
 * De to er vanlige påtrykksymboler, så Purple Pen og kvalitetskontrollen ser
 * dem som de er. Grensa har `sperrebelte` (bredden, i kartets millimeter), og
 * flata `sperring` (id-en til grensa). `medSperringer` holder flata i takt med
 * grensa: den regnes av linja hver gang påtrykket endres, følger løypene til
 * grensa, forsvinner med grensa og lages når en grense med belte mangler den.
 */
import type { Kartsymbol, Punkt } from './types'

/** Standard bredde på beltet, i millimeter på arket. */
export const STANDARD_SPERREBELTE_MM = 3

/** Breddene panelet tilbyr, i millimeter på arket. */
export const SPERREBELTER_MM = [2, 3, 4, 6] as const

/**
 * Hvor langt et hjørne får stikke ut før det kuttes: som `miterlimit`. En
 * krapp sving gir ellers en spiss langt ut i terrenget.
 */
const SPISSGRENSE = 2.5

/**
 * Beltet på høyre side av linja, `bredde` ut (kartets millimeter): linja selv
 * og den forskjøvne linja tilbake, som én lukket ring.
 */
export function sperrebelte(linje: readonly Punkt[], bredde: number): Punkt[] {
  const punkter = utenDoble(linje)
  if (punkter.length < 2 || !(bredde > 0)) return []
  // Høyre side av (dx, dy) med y oppover (nord) er (dy, -dx).
  const normaler = punkter.slice(1).map((b, i) => {
    const a = punkter[i]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    return { x: (b.y - a.y) / l, y: -(b.x - a.x) / l }
  })
  const ut: Punkt[] = []
  punkter.forEach((p, i) => {
    const før = normaler[i - 1]
    const etter = normaler[i]
    if (!før || !etter) {
      const n = (før ?? etter)!
      ut.push({ x: p.x + n.x * bredde, y: p.y + n.y * bredde })
      return
    }
    const sum = { x: før.x + etter.x, y: før.y + etter.y }
    const l = Math.hypot(sum.x, sum.y)
    const cos = l > 1e-9 ? (sum.x * før.x + sum.y * før.y) / l : 0
    if (cos > 1 / SPISSGRENSE) {
      const k = bredde / (l * cos)
      ut.push({ x: p.x + sum.x * k, y: p.y + sum.y * k })
    } else {
      // For krapt: kutt hjørnet med de to normalene hver for seg.
      ut.push(
        { x: p.x + før.x * bredde, y: p.y + før.y * bredde },
        { x: p.x + etter.x * bredde, y: p.y + etter.y * bredde },
      )
    }
  })
  return [...punkter, ...ut.reverse()]
}

/** Om symbolet er grensa i en sperring. */
export const erSperring = (s: Kartsymbol): boolean =>
  s.art === 'forbudt-grense' && (s.sperrebelte ?? 0) > 0

/**
 * Påtrykket med beltene i takt med grensene, eller `null` når alt står
 * riktig. `nyId` gir id til et belte som mangler.
 */
export function medSperringer(
  symboler: readonly Kartsymbol[],
  nyId: () => string,
): Kartsymbol[] | null {
  const grenser = new Map<string, Kartsymbol>()
  for (const s of symboler) {
    if (s.id && erSperring(s) && utenDoble(s.punkter).length >= 2) grenser.set(s.id, s)
  }
  if (grenser.size === 0 && !symboler.some((s) => s.sperring !== undefined)) return null

  let endret = false
  const harBelte = new Set<string>()
  const ut: Kartsymbol[] = []
  for (const s of symboler) {
    if (s.sperring === undefined) {
      ut.push(s)
      continue
    }
    const grense = grenser.get(s.sperring)
    // Grensa er borte, eller beltet er en kopi: et belte hører til én grense.
    if (!grense || harBelte.has(s.sperring)) {
      endret = true
      continue
    }
    harBelte.add(s.sperring)
    const ønsket = belteFor(grense, s.id)
    if (likeBelter(s, ønsket)) ut.push(s)
    else {
      ut.push(ønsket)
      endret = true
    }
  }
  // Grenser uten belte får det rett foran seg, så det ligger under streken.
  for (const [id, grense] of grenser) {
    if (harBelte.has(id)) continue
    ut.splice(ut.indexOf(grense), 0, belteFor(grense, nyId()))
    endret = true
  }
  return endret ? ut : null
}

function belteFor(grense: Kartsymbol, id: string | undefined): Kartsymbol {
  const belte: Kartsymbol = {
    art: 'forbudt-område',
    punkter: sperrebelte(grense.punkter, grense.sperrebelte!),
    sperring: grense.id!,
  }
  if (id) belte.id = id
  if (grense.løyper) belte.løyper = grense.løyper
  if (grense.deler) belte.deler = grense.deler
  return belte
}

function likeBelter(a: Kartsymbol, b: Kartsymbol): boolean {
  return (
    a.art === b.art &&
    !a.hull &&
    JSON.stringify(a.punkter) === JSON.stringify(b.punkter) &&
    JSON.stringify(a.løyper ?? null) === JSON.stringify(b.løyper ?? null) &&
    JSON.stringify(a.deler ?? null) === JSON.stringify(b.deler ?? null)
  )
}

function utenDoble(linje: readonly Punkt[]): Punkt[] {
  const ut: Punkt[] = []
  for (const p of linje) {
    const forrige = ut.at(-1)
    if (!forrige || Math.hypot(p.x - forrige.x, p.y - forrige.y) > 1e-6) ut.push(p)
  }
  return ut
}
