import { alleVarianter, allePostIderILøype, harGafling } from './gafling'
import {
  diffCourses,
  kobleOm,
  parLøyper,
  postnavn,
  type ControlChange,
  type CourseChange,
  type RevisionDiff,
} from './revisions'
import type { Control, ControlKind, Course, EventData } from './types'

/**
 * To versjoner av løypene holdt opp mot hverandre, i kartet
 * (`components/Loypesammenligning.tsx`).
 *
 * `diffCourses` i lib/revisions.ts sier hva som er endret i fila; her blir det
 * noe å tegne: hver post med plassen den hadde og plassen den har, og
 * strekkene i én løype, merket som like, nye eller borte. Postene kjennes
 * igjen på samme måte som i endringslista (id først, så posisjon), så kartet
 * og lista aldri sier hver sin ting om samme post.
 */

/** Hva som har skjedd med en post, sett fra løypa som sammenlignes. */
export type Postart =
  | 'lik'
  | ControlChange['kind']
  /** Posten finnes i begge versjonene, men er tatt ut av løypa. */
  | 'ut'
  /** Posten fantes fra før, men er lagt inn i løypa. */
  | 'inn'

export interface Punkt {
  x: number
  y: number
}

export interface Sammenligningspost {
  /** Stabil nøkkel for lista og kartet. */
  nøkkel: string
  /** «31», «31 → 45», «Start». */
  navn: string
  art: Postart
  kind: ControlKind
  /** Plassen i den første versjonen, i kartets millimeter. */
  før?: Punkt
  /** Plassen i den andre versjonen. */
  etter?: Punkt
  /** Flyttet i terrenget, i meter. */
  flyttetM?: number
  /** Endringen fra endringslista, med beskrivelsene. */
  endring?: ControlChange
}

export type Strekkart = 'lik' | 'ny' | 'borte'

export interface Sammenligningsstrekk {
  nøkkel: string
  fra: Punkt
  til: Punkt
  art: Strekkart
}

/** En løype som kan velges: navnet, og løypa i hver versjon når den finnes. */
export interface Løypevalg {
  nøkkel: string
  navn: string
  før?: Course
  etter?: Course
}

export interface Løypesammenligning {
  poster: Sammenligningspost[]
  /** Tomt når alle postene vises: strekkene hører til en løype. */
  strekk: Sammenligningsstrekk[]
  /** Hele diffen, avgrenset til postene i løypa når en løype er valgt. */
  diff: RevisionDiff
  /** Endringen i selve løypa (rekkefølge, navn), når en løype er valgt. */
  løypeendring?: CourseChange
  /** Rammen rundt alt som tegnes, i kartets millimeter, eller null. */
  boks: { minX: number; minY: number; maxX: number; maxY: number } | null
}

/**
 * Løypene i de to versjonene, paret som i endringslista: id først, så navn.
 * Rekkefølgen er den andre versjonens, og løyper som er borte, kommer sist.
 */
export function løypevalg(før: EventData, etter: EventData): Løypevalg[] {
  const par = parLøyper(før, etter)
  const baklengs = new Map([...par].map(([a, b]) => [b, a]))
  const ut: Løypevalg[] = etter.courses.map((c) => ({
    nøkkel: `e:${c.id}`,
    navn: c.name,
    før: baklengs.get(c),
    etter: c,
  }))
  for (const c of før.courses) {
    if (!par.has(c)) ut.push({ nøkkel: `f:${c.id}`, navn: c.name, før: c })
  }
  return ut
}

/** Postene i løypa, med alle greinene i en gaflet løype. */
function posterI(løype: Course | undefined): Set<string> {
  if (!løype) return new Set()
  return new Set(harGafling(løype) ? allePostIderILøype(løype) : løype.controlIds)
}

/** Postrekkene løypa kan løpes i: én, eller én per variant med gafling. */
function rekker(event: EventData, løype: Course | undefined): string[][] {
  if (!løype) return []
  if (harGafling(løype)) {
    const varianter = alleVarianter(event, løype)
    if (varianter.length > 0) return varianter.map((v) => v.controlIds)
  }
  return [løype.controlIds]
}

/** Strekkene i løypa som par av id-er, uten dubletter. */
function strekkpar(event: EventData, løype: Course | undefined): [string, string][] {
  const sett = new Map<string, [string, string]>()
  for (const rekke of rekker(event, løype)) {
    for (let i = 1; i < rekke.length; i++) {
      const a = rekke[i - 1]!
      const b = rekke[i]!
      if (a === b) continue
      sett.set(`${a}>${b}`, [a, b])
    }
  }
  return [...sett.values()]
}

const punkt = (c: Control): Punkt => ({ x: c.x, y: c.y })

/**
 * Sammenligner to versjoner av løypefila, for alle postene (`løype` null)
 * eller for én løype.
 */
export function sammenlignLøyper(
  før: EventData,
  etter: EventData,
  løype: Løypevalg | null,
): Løypesammenligning {
  const hel = diffCourses(før, etter)
  const { flyttet } = kobleOm(før, etter)
  const etterPerId = new Map(etter.controls.map((c) => [c.id, c]))
  const førPerId = new Map(før.controls.map((c) => [c.id, c]))

  /** Den samme posten i den andre versjonen, når den finnes. */
  const framover = (id: string): string | undefined => {
    const ny = flyttet.get(id)
    if (ny) return ny
    return etterPerId.has(id) ? id : undefined
  }
  const bakover = new Map<string, string>()
  for (const c of før.controls) {
    const ny = framover(c.id)
    if (ny) bakover.set(ny, c.id)
  }

  const endringFør = new Map<string, ControlChange>()
  const endringEtter = new Map<string, ControlChange>()
  for (const e of hel.controls) {
    if (e.before) endringFør.set(e.before.id, e)
    if (e.after) endringEtter.set(e.after.id, e)
  }

  const iFør = løype ? posterI(løype.før) : new Set(før.controls.map((c) => c.id))
  const iEtter = løype ? posterI(løype.etter) : new Set(etter.controls.map((c) => c.id))

  const poster: Sammenligningspost[] = []
  const sett = new Set<string>()

  for (const c of før.controls) {
    if (!iFør.has(c.id)) continue
    const nyId = framover(c.id)
    const ny = nyId ? etterPerId.get(nyId) : undefined
    const endring = endringFør.get(c.id)
    if (ny && iEtter.has(ny.id)) {
      sett.add(ny.id)
      poster.push({
        nøkkel: `${c.id}>${ny.id}`,
        navn: endring?.label ?? postnavn(ny),
        art: endring?.kind ?? 'lik',
        kind: ny.kind,
        før: punkt(c),
        etter: punkt(ny),
        flyttetM: endring?.movedM,
        endring,
      })
    } else if (ny) {
      // Står fortsatt i fila, men ikke i denne løypa.
      poster.push({
        nøkkel: `${c.id}>`,
        navn: postnavn(ny),
        art: 'ut',
        kind: c.kind,
        før: punkt(c),
      })
    } else {
      poster.push({
        nøkkel: `${c.id}>`,
        navn: postnavn(c),
        art: 'fjernet',
        kind: c.kind,
        før: punkt(c),
        endring,
      })
    }
  }

  for (const c of etter.controls) {
    if (!iEtter.has(c.id) || sett.has(c.id)) continue
    const gammel = bakover.get(c.id)
    poster.push({
      nøkkel: `>${c.id}`,
      navn: postnavn(c),
      art: gammel && førPerId.has(gammel) ? 'inn' : 'ny',
      kind: c.kind,
      etter: punkt(c),
      endring: endringEtter.get(c.id),
    })
  }

  const strekk: Sammenligningsstrekk[] = []
  if (løype) {
    const etterStrekk = strekkpar(etter, løype.etter)
    const etterNøkler = new Set(etterStrekk.map(([a, b]) => `${a}>${b}`))
    const førNøkler = new Set<string>()
    for (const [a, b] of strekkpar(før, løype.før)) {
      const na = framover(a)
      const nb = framover(b)
      const nøkkel = na && nb ? `${na}>${nb}` : null
      if (nøkkel) førNøkler.add(nøkkel)
      if (nøkkel && etterNøkler.has(nøkkel)) continue
      const pa = førPerId.get(a)
      const pb = førPerId.get(b)
      if (pa && pb) strekk.push({ nøkkel: `f:${a}>${b}`, fra: punkt(pa), til: punkt(pb), art: 'borte' })
    }
    for (const [a, b] of etterStrekk) {
      const pa = etterPerId.get(a)
      const pb = etterPerId.get(b)
      if (!pa || !pb) continue
      strekk.push({
        nøkkel: `e:${a}>${b}`,
        fra: punkt(pa),
        til: punkt(pb),
        art: førNøkler.has(`${a}>${b}`) ? 'lik' : 'ny',
      })
    }
  }

  const relevant = (e: ControlChange) =>
    (e.before && iFør.has(e.before.id)) || (e.after && iEtter.has(e.after.id))
  const diff: RevisionDiff = løype
    ? {
        controls: hel.controls.filter(relevant),
        courses: hel.courses.filter(
          (c) =>
            (løype.før && c.before === løype.før) || (løype.etter && c.after === løype.etter),
        ),
        scaleChange: hel.scaleChange,
      }
    : hel

  return {
    poster,
    strekk,
    diff,
    løypeendring: løype ? diff.courses[0] : undefined,
    boks: boksRundt(poster),
  }
}

function boksRundt(poster: Sammenligningspost[]): Løypesammenligning['boks'] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of poster) {
    for (const q of [p.før, p.etter]) {
      if (!q) continue
      minX = Math.min(minX, q.x)
      minY = Math.min(minY, q.y)
      maxX = Math.max(maxX, q.x)
      maxY = Math.max(maxY, q.y)
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null
}

/** Postene som er endret, med det som haster øverst: flyttet, borte, nye … */
export function endredePoster(s: Løypesammenligning): Sammenligningspost[] {
  return s.poster
    .filter((p) => p.art !== 'lik')
    .sort(
      (a, b) =>
        ARTREKKEFØLGE.indexOf(a.art) - ARTREKKEFØLGE.indexOf(b.art) ||
        a.navn.localeCompare(b.navn, 'nb', { numeric: true }),
    )
}

const ARTREKKEFØLGE: Postart[] = [
  'flyttet',
  'fjernet',
  'ut',
  'ny',
  'inn',
  'omnummerert',
  'beskrivelse',
  'lik',
]

/** Navnet på arten i lista og forklaringen. */
export const POSTARTNAVN: Record<Postart, string> = {
  lik: 'Uendret',
  flyttet: 'Flyttet',
  fjernet: 'Fjernet',
  ny: 'Ny',
  omnummerert: 'Ny kode',
  beskrivelse: 'Beskrivelse',
  ut: 'Ut av løypa',
  inn: 'Inn i løypa',
}

/** «12 poster · 5,4 km», uten start og mål, til panelet. */
export function løypetekst(løype: Course | undefined, event: EventData): string {
  if (!løype) return 'finnes ikke'
  const km = (løype.lengthM / 1000).toLocaleString('nb-NO', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const slag = new Map(event.controls.map((c) => [c.id, c.kind]))
  const poster = new Set(
    løype.controlIds.filter((id) => {
      const k = slag.get(id)
      return k !== 'start' && k !== 'finish'
    }),
  ).size
  return `${poster} poster · ${km} km`
}
