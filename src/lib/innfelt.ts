/**
 * Innfelt kart: et lite område av kartet i større målestokk, i en egen ramme
 * på det samme arket — mikroorientering.
 *
 * I mikro-O går en del av løypa i et lite område med mange poster tett i tett.
 * På kartet i 1:10 000 ville ringene ligget oppå hverandre, så området tegnes
 * en gang til i 1:5 000 ved siden av. Postene løperen både kommer til og går fra
 * inne i området, står bare der. Posten hen kommer inn på, og den hen går ut
 * fra, står begge steder, så det er lett å se hvor det ene kartet tar over
 * for det andre.
 *
 * Det innfelte kartet er en ramme (`Kartobjekt.art === 'ramme'`) med et
 * kartutsnitt (`innfelt`): midten av området og målestokken. Ramma står på
 * arket som annen layout, og størrelsen på området følger av den: like mange
 * millimeter på arket, i den andre målestokken. I Purple Pen er det en vanlig
 * ramme. Tegningen er i `lib/trykk/loypePdf.ts` og `lib/trykk/innfeltTegner.ts`.
 *
 * Alt er i kartets millimeter, som resten av layouten.
 */
import { kurveIKartet, kurvelinje, kurveTilAttributt } from './kurvemaske'
import { avrundetRektangel, boks } from './layoutverktoy'
import type { Boks, Kartobjekt, Kurvepunkt, Punkt } from './types'

/** Målestokkene et innfelt kart kan velges i, den største først. */
export const INNFELT_MÅLESTOKKER = [1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000]

/** Luften mellom ramma og kanten av arket når det innfelte kartet legges ut, i millimeter på arket. */
const KANT_MM = 10
/** Så mye av arket kan et nytt innfelt kart ta, i hver retning. */
const STØRSTE_ANDEL = 0.6

/** Ei ramme med et innfelt kart i. */
export type Innfeltramme = Kartobjekt & { innfelt: NonNullable<Kartobjekt['innfelt']> }

export function erInnfelt(o: Kartobjekt): o is Innfeltramme {
  return o.art === 'ramme' && o.innfelt !== undefined && o.innfelt.målestokk > 0 && o.punkter.length >= 2
}

/** Området det innfelte kartet viser, som en boks rundt midten av det. */
export function områdeboks(o: Innfeltramme, utskriftsmålestokk: number): Boks {
  const r = boks(o.punkter)
  const k = o.innfelt.målestokk / utskriftsmålestokk
  const b = ((r.maxX - r.minX) * k) / 2
  const h = ((r.maxY - r.minY) * k) / 2
  const { x, y } = o.innfelt.midt
  return { minX: x - b, minY: y - h, maxX: x + b, maxY: y + h }
}

/**
 * Omrisset av ramma på arket: kurven den er formet med, eller et rektangel med
 * de runde hjørnene. `arkMm` er kartmillimeter per millimeter på arket.
 */
export function rammeomriss(o: Innfeltramme, arkMm: number): Punkt[] {
  const kurve = kurveIKartet(o)
  if (kurve) return kurvelinje(kurve)
  const r = boks(o.punkter)
  return avrundetRektangel(r.minX, r.minY, r.maxX, r.maxY, (o.linje?.hjørne ?? 0) * arkMm, 12).slice(0, -1)
}

/**
 * Omrisset av området i kartet: ramma krympet til kartets målestokk rundt
 * midten av området.
 */
export function områdeomriss(o: Innfeltramme, utskriftsmålestokk: number, kartmålestokk: number): Punkt[] {
  const r = boks(o.punkter)
  const [cx, cy] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2]
  const k = o.innfelt.målestokk / utskriftsmålestokk
  return rammeomriss(o, utskriftsmålestokk / kartmålestokk).map((p) => ({
    x: o.innfelt.midt.x + (p.x - cx) * k,
    y: o.innfelt.midt.y + (p.y - cy) * k,
  }))
}

/** Om punktet er inne i flaten (partall-ulik). */
export function iOmriss(omriss: readonly Punkt[], p: Punkt): boolean {
  let inne = false
  for (let i = 0, j = omriss.length - 1; i < omriss.length; j = i++) {
    const [a, b] = [omriss[i]!, omriss[j]!]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inne = !inne
  }
  return inne
}

/**
 * Postene som bare står i et innfelt kart: de som ligger i et av områdene, og
 * som løypa både kommer til fra og går videre til en post i det samme
 * området. `par` er strekkene i løypa. Uten strekk (poengløyper og «Alle
 * poster») er det ingen.
 */
export function mikroposter(
  poster: readonly (Punkt & { id: string; kind: string })[],
  par: readonly { fromId: string; toId: string }[],
  områder: readonly (readonly Punkt[])[],
): Set<string> {
  const ut = new Set<string>()
  if (områder.length === 0 || par.length === 0) return ut
  const inn = new Map<string, string[]>()
  const videre = new Map<string, string[]>()
  const legg = (m: Map<string, string[]>, id: string, annen: string) => {
    const l = m.get(id)
    if (l) l.push(annen)
    else m.set(id, [annen])
  }
  for (const { fromId, toId } of par) {
    legg(videre, fromId, toId)
    legg(inn, toId, fromId)
  }
  for (const omriss of områder) {
    const i = new Set(poster.filter((c) => iOmriss(omriss, c)).map((c) => c.id))
    for (const c of poster) {
      if (c.kind !== 'normal' || !i.has(c.id)) continue
      const før = inn.get(c.id) ?? []
      const etter = videre.get(c.id) ?? []
      if (før.length > 0 && etter.length > 0 && [...før, ...etter].every((id) => i.has(id))) ut.add(c.id)
    }
  }
  return ut
}

/** Målestokken et nytt innfelt kart får: dobbelt så stort som arket, eller det nærmeste som får plass. */
export function foreslåttMålestokk(
  område: { bredde: number; høyde: number },
  papir: { bredde: number; høyde: number },
  utskriftsmålestokk: number,
  kartmålestokk: number,
): number {
  const får = INNFELT_MÅLESTOKKER.filter(
    (m) =>
      m < utskriftsmålestokk &&
      (område.bredde * kartmålestokk) / m <= papir.bredde * STØRSTE_ANDEL &&
      (område.høyde * kartmålestokk) / m <= papir.høyde * STØRSTE_ANDEL,
  )
  const halv = utskriftsmålestokk / 2
  const nærmest = får.sort((a, b) => Math.abs(a - halv) - Math.abs(b - halv))[0]
  return nærmest ?? INNFELT_MÅLESTOKKER.filter((m) => m < utskriftsmålestokk).at(-1) ?? utskriftsmålestokk
}

/**
 * Der et nytt innfelt kart legges på arket: i hjørnet der det dekker færrest av
 * postene, og helst ikke området selv. Gir to motstående hjørner av ramma.
 */
export function plassPåArket(
  område: Boks,
  målestokk: number,
  ark: Boks,
  utskriftsmålestokk: number,
  kartmålestokk: number,
  poster: readonly Punkt[],
): [Punkt, Punkt] {
  const k = utskriftsmålestokk / målestokk
  const b = (område.maxX - område.minX) * k
  const h = (område.maxY - område.minY) * k
  const luft = (KANT_MM * utskriftsmålestokk) / kartmålestokk
  const venstre = ark.minX + luft
  const høyre = Math.max(venstre, ark.maxX - luft - b)
  const nede = ark.minY + luft
  const oppe = Math.max(nede, ark.maxY - luft - h)
  const plasser = [
    [høyre, oppe],
    [venstre, oppe],
    [høyre, nede],
    [venstre, nede],
  ] as const
  const pris = ([x, y]: readonly [number, number]) => {
    const dekket = poster.filter((p) => p.x > x && p.x < x + b && p.y > y && p.y < y + h).length
    const bredde = Math.min(område.maxX, x + b) - Math.max(område.minX, x)
    const høyde = Math.min(område.maxY, y + h) - Math.max(område.minY, y)
    return dekket + (bredde > 0 && høyde > 0 ? 100 : 0)
  }
  const [x, y] = plasser.reduce((best, p) => (pris(p) < pris(best) ? p : best))
  return [
    { x, y: y + h },
    { x: x + b, y },
  ]
}

/** Ramma i en ny målestokk: området er det samme, så ramma vokser eller krymper om midten. */
export function medMålestokk(o: Innfeltramme, målestokk: number): Innfeltramme {
  const r = boks(o.punkter)
  const [cx, cy] = [(r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2]
  const k = o.innfelt.målestokk / målestokk
  return {
    ...o,
    punkter: o.punkter.map((p) => ({ x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k })),
    innfelt: { ...o.innfelt, målestokk },
  }
}

/** Formen på ramma: et rektangel, en oval, eller en kurve gjennom punktene brukeren har satt. */
export type Rammeform = 'firkant' | 'oval' | 'egen'

/** Håndtaket som gjør fire punkter til en ellipse, som del av halve bredden. */
const KAPPA = 0.5522847498

/** Ovalen i enhetsruta til ramma, mot klokka fra høyre. */
const OVAL: Kurvepunkt[] = [
  { x: 1, y: 0.5, hx: 0, hy: KAPPA / 2 },
  { x: 0.5, y: 1, hx: -KAPPA / 2, hy: 0 },
  { x: 0, y: 0.5, hx: 0, hy: -KAPPA / 2 },
  { x: 0.5, y: 0, hx: KAPPA / 2, hy: 0 },
]
/** Hjørnene i ramma som punkter å forme videre. */
const HJØRNER: Kurvepunkt[] = [
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: 0, y: 0 },
]

/** Formen ramma har nå. En oval man drar i punktene på, er en egen form. */
export function rammeform(o: Innfeltramme): Rammeform {
  if (!o.kurve) return 'firkant'
  return o.kartform && kurveTilAttributt(o.kurve) === kurveTilAttributt(OVAL) ? 'oval' : 'egen'
}

/** Det som endres på ramma når den får en ny form. En egen form begynner med den som står. */
export function medRammeform(o: Innfeltramme, form: Rammeform): Pick<Kartobjekt, 'kurve' | 'kartform'> {
  if (form === 'firkant') return { kurve: undefined, kartform: undefined }
  if (form === 'oval') return { kurve: OVAL, kartform: true }
  return { kurve: o.kurve ?? HJØRNER, kartform: undefined }
}
