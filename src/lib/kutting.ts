/**
 * Kutting: en kortere løype på samme kart som en lengre.
 *
 * To klasser kan dele kart når den korte går den lange løypa, men hopper over
 * noen av postene. Hoppet tegnes som en egen forbindelseslinje i en annen
 * farge — oftest blå — fra posten der kuttet begynner til posten der det
 * slutter. Løperne i den korte klassen følger den blå linja; de andre følger
 * den lilla.
 *
 * Kuttet er et påtrykk (`Kartsymbol` med `art: 'kutt'`), lagt i løypa det
 * gjelder. Punktene er linja slik den er tegnet, fra midten av den første
 * posten til midten av den siste, med eventuelle knekk imellom. Som en vanlig
 * forbindelseslinje stopper den et stykke fra ringen (`kuttlinje`). I .ppen
 * står det som en farget linje (`kind="line"` med `layout-cut="true"`), så
 * Purple Pen viser det likt.
 */
import { KUTTFARGE } from './kartsymboler'
import { courseLength } from './ppen'
import type { Control, Course, Kartsymbol, Leg, Punkt } from './types'

export { KUTTFARGE }

/** Fargen kuttet tegnes i, som Purple Pen-farge. */
export function kuttfarge(s: Pick<Kartsymbol, 'farge'>): string {
  return s.farge ?? KUTTFARGE
}

/**
 * Om påtrykket vises der ingen løype er valgt («Alle poster»). En kutting
 * hører til løypa den er lagt inn i, og står aldri på oversikten over alle
 * postene: der ville den sett ut som en del av postnettet.
 */
export function visesUtenLøype(s: Pick<Kartsymbol, 'art'>): boolean {
  return s.art !== 'kutt'
}

/** Posten et endepunkt av kuttet står i, når det står innenfor ringen til en. */
export function postVed(
  p: Punkt,
  poster: readonly Control[],
  posisjon: (c: Control) => Punkt,
  radius: (c: Control) => number,
): Control | null {
  let best: Control | null = null
  let bestAvstand = Infinity
  for (const c of poster) {
    const q = posisjon(c)
    const d = Math.hypot(q.x - p.x, q.y - p.y)
    if (d <= radius(c) && d < bestAvstand) {
      best = c
      bestAvstand = d
    }
  }
  return best
}

/**
 * Linja slik den tegnes: der den begynner eller slutter i en post, går den
 * fra midten av posten og stopper `kutt(post)` fra den, som strekkene gjør.
 * Punkter inne i ringen — et knekk tett ved posten, eller det samme punktet
 * flere ganger når kuttingen avsluttes med dobbeltklikk i posten — hoppes
 * over: linja kortes inn der den går ut av ringen. Er linja for kort til å
 * synes mellom ringene, kommer en tom liste tilbake.
 */
export function kuttlinje(
  punkter: readonly Punkt[],
  poster: readonly Control[],
  posisjon: (c: Control) => Punkt,
  kutt: (c: Control) => number,
): Punkt[] {
  let linje = utenDoble(punkter)
  if (linje.length < 2) return []
  const kortInn = (l: Punkt[]): Punkt[] => {
    const post = postVed(l[0]!, poster, posisjon, kutt)
    if (!post) return l
    return utAvRingen(l, posisjon(post), kutt(post))
  }
  linje = kortInn(linje)
  if (linje.length < 2) return []
  linje = kortInn(linje.reverse()).reverse()
  return linje.length < 2 ? [] : linje
}

/** Punktene uten et punkt som står oppå det forrige. */
export function utenDoble(punkter: readonly Punkt[]): Punkt[] {
  const ut: Punkt[] = []
  for (const p of punkter) {
    const forrige = ut.at(-1)
    if (!forrige || Math.hypot(p.x - forrige.x, p.y - forrige.y) > 1e-6) ut.push({ ...p })
  }
  return ut
}

/** Linja fra der den første gang går ut av sirkelen rundt `midt`, eller tom om den aldri gjør det. */
function utAvRingen(linje: Punkt[], midt: Punkt, r: number): Punkt[] {
  const avstand = (p: Punkt) => Math.hypot(p.x - midt.x, p.y - midt.y)
  const k = linje.findIndex((p) => avstand(p) > r)
  if (k < 1) return k === 0 ? linje : []
  // a er inne i sirkelen, b utenfor: finn t i [0, 1] der |a + t(b - a) - midt| = r.
  const a = linje[k - 1]!
  const b = linje[k]!
  const dx = b.x - a.x
  const dy = b.y - a.y
  const fx = a.x - midt.x
  const fy = a.y - midt.y
  const A = dx * dx + dy * dy
  const B = 2 * (fx * dx + fy * dy)
  const C = fx * fx + fy * fy - r * r
  const t = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A)
  return [{ x: a.x + t * dx, y: a.y + t * dy }, ...linje.slice(k)]
}

/** Lengden av kuttet i meter, langs linja som tegnet, fra midte til midte. */
export function kuttlengdeM(punkter: readonly Punkt[], kartmålestokk: number): number {
  let mm = 0
  for (let i = 1; i < punkter.length; i++) {
    mm += Math.hypot(punkter[i]!.x - punkter[i - 1]!.x, punkter[i]!.y - punkter[i - 1]!.y)
  }
  return Math.round((mm * kartmålestokk) / 1000)
}

/** Hvor i løypa kuttet begynner og slutter, og hvor lang løypa blir med det. */
export interface Kuttinfo {
  /** Posten kuttet begynner ved, og plassen i løypa (0 er start). */
  fra: { post: Control; indeks: number }
  til: { post: Control; indeks: number }
  /** Postene det hopper over, i løypas rekkefølge. */
  hopperOver: Control[]
  /** Kuttets egen lengde i meter. */
  lengdeM: number
  /** Hele løypa med kuttet i stedet for postene det hopper over. */
  løypelengdeM: number
}

/**
 * Hva et kutt gjør med en løype: posten det begynner og slutter ved, postene
 * det hopper over, og lengden. `null` når en av endene ikke står i en post i
 * løypa, eller kuttet går baklengs.
 */
export function kuttinfo(
  kutt: Pick<Kartsymbol, 'punkter'>,
  løype: Course,
  perId: ReadonlyMap<string, Control>,
  posisjon: (c: Control) => Punkt,
  radius: (c: Control) => number,
  kartmålestokk: number,
  legs: Leg[] | ReadonlyMap<string, Leg>,
): Kuttinfo | null {
  if (kutt.punkter.length < 2) return null
  const poster = løype.controlIds.flatMap((id) => perId.get(id) ?? [])
  const a = postVed(kutt.punkter[0]!, poster, posisjon, radius)
  const b = postVed(kutt.punkter.at(-1)!, poster, posisjon, radius)
  if (!a || !b || a.id === b.id) return null
  // Står en post flere ganger i løypa, gjelder den første gangen etter `fra`.
  let i = løype.controlIds.indexOf(a.id)
  let j = løype.controlIds.indexOf(b.id, i + 1)
  if (j < 0) {
    // Tegnet baklengs: fra posten løypa kommer til sist.
    j = løype.controlIds.indexOf(a.id, løype.controlIds.indexOf(b.id) + 1)
    i = løype.controlIds.indexOf(b.id)
    if (j < 0 || i < 0) return null
    return lagInfo(løype, perId, i, j, kutt.punkter, kartmålestokk, legs, b, a)
  }
  if (i < 0) return null
  return lagInfo(løype, perId, i, j, kutt.punkter, kartmålestokk, legs, a, b)
}

function lagInfo(
  løype: Course,
  perId: ReadonlyMap<string, Control>,
  i: number,
  j: number,
  punkter: readonly Punkt[],
  kartmålestokk: number,
  legs: Leg[] | ReadonlyMap<string, Leg>,
  fra: Control,
  til: Control,
): Kuttinfo {
  const ids = løype.controlIds
  const lengdeM = kuttlengdeM(punkter, kartmålestokk)
  const hel = courseLength(ids, perId as Map<string, Control>, kartmålestokk, legs)
  const kuttetBort = courseLength(ids.slice(i, j + 1), perId as Map<string, Control>, kartmålestokk, legs)
  return {
    fra: { post: fra, indeks: i },
    til: { post: til, indeks: j },
    hopperOver: ids.slice(i + 1, j).flatMap((id) => perId.get(id) ?? []),
    lengdeM,
    løypelengdeM: Math.max(0, hel - kuttetBort + lengdeM),
  }
}
