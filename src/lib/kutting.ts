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
import { KUTTFARGE, LAYOUTFARGER } from './kartsymboler'
import { courseLength } from './ppen'
import { strekkmål, type Strekkmål } from './strekkmal'
import type { Control, Course, EventData, Kartsymbol, Leg, Punkt } from './types'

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
  /** Hele løypa uten kuttet, regnet på samme måte. */
  helM: number
  /** Hvor mye kortere løypa blir med kuttet (`helM - løypelengdeM`). */
  spartM: number
}

/**
 * Hva et kutt gjør med en løype: posten det begynner og slutter ved, postene
 * det hopper over, og lengden. `null` når en av endene ikke står i en post i
 * løypa, eller kuttet går baklengs. Med `strekkmål` for løypa måles den slik
 * løypa er satt til (lib/strekkmal.ts).
 */
export function kuttinfo(
  kutt: Pick<Kartsymbol, 'punkter'>,
  løype: Course,
  perId: ReadonlyMap<string, Control>,
  posisjon: (c: Control) => Punkt,
  radius: (c: Control) => number,
  kartmålestokk: number,
  legs: Leg[] | ReadonlyMap<string, Leg> | Strekkmål,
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
  legs: Leg[] | ReadonlyMap<string, Leg> | Strekkmål,
  fra: Control,
  til: Control,
): Kuttinfo {
  const ids = løype.controlIds
  const lengdeM = kuttlengdeM(punkter, kartmålestokk)
  const hel = courseLength(ids, perId as Map<string, Control>, kartmålestokk, legs)
  const kuttetBort = courseLength(ids.slice(i, j + 1), perId as Map<string, Control>, kartmålestokk, legs)
  const løypelengdeM = Math.max(0, hel - kuttetBort + lengdeM)
  return {
    fra: { post: fra, indeks: i },
    til: { post: til, indeks: j },
    hopperOver: ids.slice(i + 1, j).flatMap((id) => perId.get(id) ?? []),
    lengdeM,
    løypelengdeM,
    helM: hel,
    spartM: hel - løypelengdeM,
  }
}

/** Kuttingene i én farge: én kortere løype, der løperne tar alle kuttene i fargen. */
export interface Kuttgruppe {
  /** Purple Pen-fargen, som `kuttfarge`. */
  farge: string
  /** «Blå», «Grønn» … eller «Egen farge 1» for en farge utenfor lista. */
  navn: string
  /** Kuttene i fargen som har begge endene i en post i løypa, i løypas rekkefølge. */
  kutt: Kuttinfo[]
  /** Løypa med alle kuttene i fargen, eller `null` når to av dem overlapper. */
  lengdeM: number | null
  spartM: number
}

/** To eller flere farger tatt sammen: en klasse som tar alle kuttene i dem. */
export interface Kuttkombinasjon {
  farger: string[]
  /** Navnene med «+» imellom, i fargenes rekkefølge: «Blå+Grønn». */
  navn: string
  /** `null` når kutt i fargene overlapper, så ingen kan løpe dem sammen. */
  lengdeM: number | null
  spartM: number
}

export interface Kuttoversikt {
  /** Løypa uten kutting: lengden i løypefila (`$(CourseLength)`). */
  helM: number
  grupper: Kuttgruppe[]
  /** Alle kombinasjoner av to eller flere farger, de med færrest farger først. */
  kombinasjoner: Kuttkombinasjon[]
  /** Kutt i løypa som ikke har begge endene i en post, og ikke er regnet med. */
  uregnet: number
}

/** Kombinasjonene regnes bare ut for så mange farger (2^n − 1 rader). */
const MEST_KOMBINERTE_FARGER = 5

/**
 * Om to kutt går over noe av den samme løypa. Et kutt som slutter i posten
 * det neste begynner i, overlapper ikke.
 */
export function overlapper(a: Kuttinfo, b: Kuttinfo): boolean {
  return a.fra.indeks < b.til.indeks && b.fra.indeks < a.til.indeks
}

/** Hva kuttene sparer sammen, eller `null` når to av dem overlapper. */
function spartSammen(kutt: readonly Kuttinfo[]): number | null {
  for (let i = 0; i < kutt.length; i++) {
    for (let j = i + 1; j < kutt.length; j++) if (overlapper(kutt[i]!, kutt[j]!)) return null
  }
  return kutt.reduce((sum, k) => sum + k.spartM, 0)
}

/**
 * Kuttingene i en løype, gruppert etter farge. Hver farge er én kortere
 * løype; to farger sammen er en klasse som tar begge. Lengdene regnes fra
 * lengden i løypefila (`Course.lengthM`) minus det kuttene sparer, så de
 * står likt med `$(CourseLength)`.
 */
export function kuttoversikt(
  event: Pick<EventData, 'controls' | 'symboler' | 'legs' | 'veivalg' | 'mapScale'>,
  løype: Course,
  kartmålestokk = event.mapScale,
  /** Hvor nær midten av posten en ende må stå. Verktøyet setter dem midt i. */
  radius: (c: Control) => number = () => 1,
): Kuttoversikt {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const mål = strekkmål(event, løype)
  const perFarge = new Map<string, Kuttinfo[]>()
  let uregnet = 0
  for (const s of event.symboler ?? []) {
    if (s.art !== 'kutt' || (s.løyper && s.løyper.length > 0 && !s.løyper.includes(løype.id))) continue
    const info = kuttinfo(s, løype, perId, (c) => c, radius, kartmålestokk, mål)
    if (!info) {
      uregnet++
      continue
    }
    const farge = kuttfarge(s)
    perFarge.set(farge, [...(perFarge.get(farge) ?? []), info])
  }
  const helM = løype.lengthM > 0 ? løype.lengthM : courseLength(løype.controlIds, perId, kartmålestokk, mål)
  const lengde = (spart: number | null) => (spart === null ? null : Math.max(0, helM - spart))

  // Fargene i lista først, i den rekkefølgen, så de egne i den de ble tegnet.
  const plass = (f: string) => {
    const i = LAYOUTFARGER.findIndex((l) => l.farge === f)
    return i < 0 ? LAYOUTFARGER.length : i
  }
  const farger = [...perFarge.keys()].sort((a, b) => plass(a) - plass(b))
  let egne = 0
  const grupper: Kuttgruppe[] = farger.map((farge) => {
    const kutt = perFarge.get(farge)!.sort((a, b) => a.fra.indeks - b.fra.indeks)
    const spart = spartSammen(kutt)
    return {
      farge,
      navn: LAYOUTFARGER.find((l) => l.farge === farge)?.navn ?? `Egen farge ${++egne}`,
      kutt,
      lengdeM: lengde(spart),
      spartM: spart ?? 0,
    }
  })

  const kombinasjoner: Kuttkombinasjon[] = []
  const n = Math.min(grupper.length, MEST_KOMBINERTE_FARGER)
  for (let maske = 1; maske < 1 << n; maske++) {
    const med = grupper.filter((_, i) => maske & (1 << i))
    if (med.length < 2) continue
    const spart = spartSammen(med.flatMap((g) => g.kutt))
    kombinasjoner.push({
      farger: med.map((g) => g.farge),
      navn: med.map((g) => g.navn).join('+'),
      lengdeM: lengde(spart),
      spartM: spart ?? 0,
    })
  }
  kombinasjoner.sort((a, b) => a.farger.length - b.farger.length)
  return { helM, grupper, kombinasjoner, uregnet }
}

/**
 * Teksten `$(CutLength)` blir: lengden i km med kuttene i fargene `valg`
 * nevner — navn («Grønn»), Purple Pen-farger («0,1,1,0») eller flere med «+»
 * imellom («Blå+Rød»). Uten valg er det blå (`KUTTFARGE`), og har løypa ingen
 * blå kutting, lengden uten. Tom tekst når en farge mangler eller kuttene
 * overlapper.
 */
export function kuttlengdeTekst(
  event: Pick<EventData, 'controls' | 'symboler' | 'legs' | 'veivalg' | 'mapScale'>,
  løype: Course,
  valg?: string,
): string {
  const oversikt = kuttoversikt(event, løype)
  const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',')
  const deler = (valg ?? '').split('+').map((d) => d.trim().toLowerCase()).filter(Boolean)
  if (deler.length === 0) {
    const blå = oversikt.grupper.find((g) => g.farge === KUTTFARGE)
    if (!blå) return km(oversikt.helM)
    return blå.lengdeM === null ? '' : km(blå.lengdeM)
  }
  const med = deler.map((d) =>
    oversikt.grupper.find((g) => g.navn.toLowerCase() === d || g.farge.replace(/\s/g, '') === d.replace(/\s/g, '')),
  )
  if (med.some((g) => !g)) return ''
  const spart = spartSammen(med.flatMap((g) => g!.kutt))
  return spart === null ? '' : km(Math.max(0, oversikt.helM - spart))
}

/** Plassholderen for lengden med kuttene i en gruppe eller kombinasjon. */
export function kuttmakro(navn: string, farger: readonly string[]): string {
  return farger.length === 1 && farger[0] === KUTTFARGE ? '$(CutLength)' : `$(CutLength:${navn})`
}
