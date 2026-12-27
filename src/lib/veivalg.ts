/**
 * Veivalgene på strekkene, og lengden og stigningen som måles langs dem.
 *
 * Et strekk har to veier ved siden av streken i løypetrykket:
 *
 * - **Beste veivalg** tegner løypeleggeren. Stigningen regnes langs det (IOF
 *   16.4: «along the shortest sensible route»).
 * - **Korteste lovlige vei** regnes av kartet (hinderkart.ts), utenom det som
 *   ikke kan eller får passeres. Lengden måles langs den når løypa er satt til
 *   det (`Course.lengdemåling`; IOF 16.3: rett linje «deviating for, and only
 *   for, physically impassable obstructions …, prohibited areas and marked
 *   routes»).
 *
 * Begge hører til postparet (`EventData.veivalg`), så løyper som deler et strekk,
 * deler veien. Har en løype egne forbudte områder, får den sin egen lovlige vei.
 * Knekkpunktene er lagret, ikke lengden: flyttes en post, følger enden av veien
 * med, og lengden er omtrent riktig til veien er regnet på nytt. Hva veien er
 * regnet av, står i `grunnlag`, så appen ser når den er utdatert.
 *
 * Alt som måler et strekk, skal gå gjennom `strekkmål` i strekkmal.ts.
 */
import { allePostIderILøype, alleVarianter, harGafling } from './gafling.ts'
import { legNøkkel, legOppslag } from './legs.ts'
import { erHeltMerket, erMerket, strekkmål, veioppslag } from './strekkmal.ts'
import type { Control, Course, EventData, Kartsymbol, LovligVei, Punkt, Veivalg } from './types.ts'

/**
 * Høynes når reglene for søket endres. Den står sammen med kartet i merket: som
 * et nytt kart gir en ny regel en annen lengde uten at løypa er rørt, og da skal
 * brukeren si fra (`Veistatus` `kart`).
 */
const REGLER = 2

// --- Det en lovlig vei er regnet av -----------------------------------------

/** Påtrykket som stenger eller åpner. */
const HINDERSYMBOLER = new Set<Kartsymbol['art']>([
  'forbudt-område',
  'farlig-område',
  'stengt-område',
  'forbudt-grense',
  'kryssingspunkt',
  'kryssingsseksjon',
])

const hindersymboler = (event: Pick<EventData, 'symboler'>, løypeId: string) =>
  (event.symboler ?? []).filter(
    (s) => HINDERSYMBOLER.has(s.art) && s.punkter.length > 0 && (!s.løyper?.length || s.løyper.includes(løypeId)),
  )

/**
 * Om løypa har egne hindre, som andre løyper med de samme strekkene ikke har.
 * Da lagres de lovlige veiene for løypa for seg.
 */
export function harEgneHindre(event: Pick<EventData, 'symboler'>, løypeId: string): boolean {
  return hindersymboler(event, løypeId).some((s) => s.løyper?.length)
}

/** Kryssingspunktene i løypa: posten man må innom, og påtrykket. */
const kryssingsposter = (event: Pick<EventData, 'controls'>, løype: Course): Control[] => {
  const iLøypa = new Set(allePostIderILøype(løype))
  return event.controls.filter((c) => c.kind === 'crossing-point' && iLøypa.has(c.id))
}

/** Påtrykket i løypa slik søket trenger det (`Løypehindre` i hinderkart.ts). */
export function løypehindre(event: EventData, løype: Course) {
  const symboler = hindersymboler(event, løype.id)
  return {
    flater: symboler
      .filter((s) => (s.art === 'forbudt-område' || s.art === 'farlig-område' || s.art === 'stengt-område') && s.punkter.length > 2)
      .map((s) => [s.punkter, ...(s.hull ?? [])]),
    grenser: symboler.filter((s) => s.art === 'forbudt-grense').map((s) => s.punkter),
    // Åpningen i symbolet går opp og ned når det ikke er dreid.
    kryssinger: [
      ...symboler.filter((s) => s.art === 'kryssingspunkt').map((s) => ({ punkt: s.punkter[0]!, vinkel: (s.vinkel ?? 0) + 90 })),
      ...kryssingsposter(event, løype).map((c) => ({ punkt: { x: c.x, y: c.y }, vinkel: (c.orientation ?? 0) + 90 })),
    ],
    seksjoner: symboler.filter((s) => s.art === 'kryssingsseksjon').map((s) => s.punkter),
  }
}

const HIMMEL: Record<string, Punkt> = {
  N: { x: 0, y: 1 },
  NE: { x: 1, y: 1 },
  E: { x: 1, y: 0 },
  SE: { x: 1, y: -1 },
  S: { x: 0, y: -1 },
  SW: { x: -1, y: -1 },
  W: { x: -1, y: 0 },
  NW: { x: -1, y: 1 },
}

/**
 * Hvilken side av detaljen posten står på, når postbeskrivelsen sier det (kolonne G).
 *
 * Retningen er den hjørnet peker. Et utvendig hjørne peker ut mot løperen, men
 * et innvendig (12.4) peker inn i bygningen, så løperen står på motsatt side.
 */
export function postside(c: Pick<Control, 'descriptions'>): Punkt | undefined {
  const g = c.descriptions.find((d) => d.box === 'G')?.ref
  const m = g && /^(12\.\d+)([NSEW]{1,2})$/.exec(g.trim())
  const retning = m ? HIMMEL[m[2]!] : undefined
  return retning && m![1] === '12.4' ? { x: 0 - retning.x, y: 0 - retning.y } : retning
}

/** Et kort merke for en tekst (cyrb53). */
function merke(tekst: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/**
 * Et kort merke for en kartversjon, likt på alle enhetene i laget. Id-en må
 * være med: størrelsen på fila er den samme når en mur slettes eller flyttes i
 * kartredigereren, siden objektet bare merkes i indeksen eller skrives der det sto.
 */
export function kartmerke(versjon: { id: string; byteLength: number }): string {
  return merke(`${versjon.id}|${versjon.byteLength}`)
}

const hundredel = (v: number) => Math.round(v * 100)
const punkttall = (p: Punkt) => `${hundredel(p.x)},${hundredel(p.y)}`

/**
 * Merket for det en lovlig vei er regnet av: kartet og reglene foran punktumet, og bak det
 * postene, merkingen og påtrykket i nærheten av strekket. Umerkede strekk har
 * det samme merket begge veier.
 */
export function strekkgrunnlag(event: EventData, løype: Course, kart: string): (fra: Control, til: Control) => string {
  const legs = legOppslag(event.legs ?? [], løype.id)
  const hindre = [
    ...hindersymboler(event, løype.id).map((s) => ({
      punkter: s.punkter,
      tekst: [s.art, ...s.punkter.map(punkttall), ...(s.hull ?? []).flatMap((h) => ['h', ...h.map(punkttall)]), Math.round(s.vinkel ?? 0)].join(' '),
    })),
    ...kryssingsposter(event, løype).map((c) => ({
      punkter: [c],
      tekst: `x ${punkttall(c)} ${Math.round(c.orientation ?? 0)}`,
    })),
  ].map((h) => ({
    tekst: h.tekst,
    minX: Math.min(...h.punkter.map((p) => p.x)),
    minY: Math.min(...h.punkter.map((p) => p.y)),
    maxX: Math.max(...h.punkter.map((p) => p.x)),
    maxY: Math.max(...h.punkter.map((p) => p.y)),
  }))
  const ende = (c: Control) => {
    const s = postside(c)
    return `${punkttall(c)}${s ? `/${s.x},${s.y}` : ''}`
  }
  return (fra, til) => {
    const leg = legs.get(legNøkkel(fra.id, til.id))
    const merket = erMerket(leg)
    const luft = Math.max(20, Math.hypot(til.x - fra.x, til.y - fra.y))
    const nær = hindre
      .filter(
        (h) =>
          h.maxX >= Math.min(fra.x, til.x) - luft &&
          h.minX <= Math.max(fra.x, til.x) + luft &&
          h.maxY >= Math.min(fra.y, til.y) - luft &&
          h.minY <= Math.max(fra.y, til.y) + luft,
      )
      .map((h) => h.tekst)
      .sort()
    const ender = merket ? [ende(fra), ende(til)] : [ende(fra), ende(til)].sort()
    const merking = merket ? [leg!.merking, ...leg!.bends.map(punkttall), leg!.merkeSkille ? punkttall(leg!.merkeSkille) : ''] : []
    return `${kart}-${REGLER}.${merke([...ender, ...merking, ...nær].join('|'))}`
  }
}

/** Postparene løypa går mellom, i alle variantene, i den rekkefølgen de kommer. */
export function løypepar(event: EventData, løype: Course): (readonly [Control, Control])[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const rekker = harGafling(løype) ? alleVarianter(event, løype).map((v) => v.controlIds) : [løype.controlIds]
  const sett = new Set<string>()
  const ut: (readonly [Control, Control])[] = []
  for (const ider of rekker) {
    for (let i = 1; i < ider.length; i++) {
      const nøkkel = legNøkkel(ider[i - 1]!, ider[i]!)
      if (sett.has(nøkkel)) continue
      sett.add(nøkkel)
      const a = perId.get(ider[i - 1]!)
      const b = perId.get(ider[i]!)
      if (a && b && a.id !== b.id) ut.push([a, b])
    }
  }
  return ut
}

/**
 * Hvordan det står til med den lovlige veien på et strekk: `mangler` og
 * `endret` (en post, påtrykket eller merkingen er endret) regnes på nytt av seg
 * selv mens løypa legges; `kart` er at kartet er et annet, og da må
 * løypeleggeren si fra, siden lengden kan endre seg uten at løypa er rørt.
 */
/** Et strekk slik det teller i lengden på løypa. */
export interface Strekklengde {
  fra: Control
  til: Control
  /** Langs streken i løypa. */
  luftM: number
  /** Slik løypa måles. */
  måltM: number
  /** Veien går utenom noe, rett fram, langs merkingen, finnes ikke, eller er ikke regnet. */
  slag: 'omvei' | 'rett' | 'merket' | 'ingen' | 'mangler'
  /** Veien er tegnet for hånd. */
  egen: boolean
}

/**
 * Strekkene lengden er summen av, i den rekkefølgen de løpes. Målt med det samme
 * som lengden (`strekkmål`), så tallene er de som faktisk er brukt. I en gaflet
 * løype er hvert strekk med én gang.
 */
export function strekklengder(event: EventData, løype: Course): Strekklengde[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const par = harGafling(løype)
    ? løypepar(event, løype)
    : løype.controlIds.slice(1).flatMap((id, i) => {
        const fra = perId.get(løype.controlIds[i]!)
        const til = perId.get(id)
        return fra && til ? [[fra, til] as const] : []
      })
  const legs = legOppslag(event.legs ?? [], løype.id)
  const veier = veioppslag(event, løype.id)
  const målt = strekkmål(event, løype)
  const luft = strekkmål(event, { id: løype.id })
  const meter = event.mapScale / 1000
  return par.map(([fra, til]) => {
    const vei = veier.lovlig(fra.id, til.id)
    const slag = erHeltMerket(legs.get(legNøkkel(fra.id, til.id)), til)
      ? 'merket'
      : !vei
        ? 'mangler'
        : vei.ingen
          ? 'ingen'
          : vei.punkter.length === 0
            ? 'rett'
            : 'omvei'
    return {
      fra,
      til,
      luftM: luft(fra, til) * meter,
      måltM: målt(fra, til) * meter,
      slag,
      egen: slag !== 'merket' && Boolean(vei?.egen),
    }
  })
}

export type Veistatus = 'fersk' | 'mangler' | 'endret' | 'kart'

export function veistatus(vei: LovligVei | undefined, ventet: string): Veistatus {
  if (!vei) return 'mangler'
  if (vei.grunnlag === ventet) return 'fersk'
  return vei.grunnlag.split('.')[1] === ventet.split('.')[1] ? 'kart' : 'endret'
}

export interface Strekkvei {
  fra: Control
  til: Control
  /** Merket hele veien: måles langs merkingen, og trenger ingen lovlig vei. */
  merket: boolean
  status: Veistatus
  /** Merket veien skal få når den regnes nå. */
  grunnlag: string
  vei?: LovligVei
}

/** Strekkene i løypa med den lovlige veien og om den er fersk. */
export function lovligeStrekk(event: EventData, løype: Course, kart: string): Strekkvei[] {
  const legs = legOppslag(event.legs ?? [], løype.id)
  const grunnlag = strekkgrunnlag(event, løype, kart)
  const veier = veioppslag(event, løype.id)
  return løypepar(event, løype).map(([fra, til]) => {
    const vei = veier.lovlig(fra.id, til.id)
    const ventet = grunnlag(fra, til)
    const merket = erHeltMerket(legs.get(legNøkkel(fra.id, til.id)), til)
    return { fra, til, merket, status: merket ? 'fersk' : veistatus(vei, ventet), grunnlag: ventet, ...(vei ? { vei } : {}) }
  })
}

// --- Endringer --------------------------------------------------------------

const erTomt = (v: Veivalg) => v.beste === undefined && v.lovlig === undefined

/** Lista med ett strekk endret. Et strekk uten noe igjen tas bort. */
function medStrekk(
  event: EventData,
  fromId: string,
  toId: string,
  courseId: string | undefined,
  endring: (v: Veivalg) => Veivalg,
): EventData {
  const liste = event.veivalg ?? []
  const i = liste.findIndex((v) => v.fromId === fromId && v.toId === toId && v.courseId === courseId)
  const ny = endring(liste[i] ?? { fromId, toId, ...(courseId ? { courseId } : {}) })
  const ut = [...liste]
  if (i >= 0) {
    if (erTomt(ny)) ut.splice(i, 1)
    else ut[i] = ny
  } else if (!erTomt(ny)) ut.push(ny)
  else return event
  const { veivalg: _g, ...resten } = event
  return ut.length > 0 ? { ...resten, veivalg: ut } : resten
}

/** Setter det beste veivalget på et strekk, eller tar det bort med `null`. */
export function medBesteVei(event: EventData, fraId: string, tilId: string, punkter: Punkt[] | null): EventData {
  let ut = event
  // Gjaldt veivalget fra det motsatte strekket her, er det det som endres:
  // ellers ble det gamle stående under det nye, eller kom fram igjen.
  const har = (a: string, b: string) => event.veivalg?.some((v) => v.fromId === a && v.toId === b && v.beste)
  if (!har(fraId, tilId) && har(tilId, fraId)) {
    ut = medStrekk(event, tilId, fraId, undefined, ({ beste: _g, ...v }) => v)
  }
  return medStrekk(ut, fraId, tilId, undefined, ({ beste: _g, ...v }) => (punkter ? { ...v, beste: punkter } : v))
}

/** De lovlige veiene som er regnet for løypa, lagt inn. `vei` er `null` når det ikke finnes noen. */
export function medLovligeVeier(
  event: EventData,
  løype: Course,
  veier: readonly { fraId: string; tilId: string; vei: Pick<LovligVei, 'punkter' | 'egen'> | null; grunnlag: string }[],
): EventData {
  const courseId = harEgneHindre(event, løype.id) ? løype.id : undefined
  let ut = event
  for (const { fraId, tilId, vei, grunnlag } of veier) {
    const lovlig: LovligVei = vei
      ? { punkter: vei.punkter, grunnlag, ...(vei.egen ? { egen: true as const } : {}) }
      : { punkter: [], grunnlag, ingen: true }
    ut = medStrekk(ut, fraId, tilId, courseId, (v) => ({ ...v, lovlig }))
  }
  return ut
}

/** Tar bort den lovlige veien på et strekk, så den blir regnet på nytt. */
export function utenLovligVei(event: EventData, løype: Course, fraId: string, tilId: string): EventData {
  let ut = event
  for (const [a, b] of [[fraId, tilId], [tilId, fraId]] as const) {
    for (const courseId of [undefined, løype.id]) {
      ut = medStrekk(ut, a, b, courseId, ({ lovlig: _g, ...v }) => v)
    }
  }
  return ut
}

/**
 * Veivalgene uten dem til strekk ingen løype går lenger. Gjøres når løypene
 * skrives til fil, så et strekk som bare er borte et øyeblikk, ikke mister dem.
 */
export function ryddVeivalg(event: EventData): EventData {
  if (!event.veivalg) return event
  const ibruk = new Map<string, Set<string>>()
  for (const løype of event.courses) {
    for (const [a, b] of løypepar(event, løype)) {
      for (const nøkkel of [legNøkkel(a.id, b.id), legNøkkel(b.id, a.id)]) {
        const løyper = ibruk.get(nøkkel)
        if (løyper) løyper.add(løype.id)
        else ibruk.set(nøkkel, new Set([løype.id]))
      }
    }
  }
  const igjen = event.veivalg.filter((v) => {
    const løyper = ibruk.get(legNøkkel(v.fromId, v.toId))
    return løyper && (!v.courseId || løyper.has(v.courseId))
  })
  if (igjen.length === event.veivalg.length) return event
  const { veivalg: _g, ...resten } = event
  return igjen.length > 0 ? { ...resten, veivalg: igjen } : resten
}

/** Veivalgene med andre id-er på postene (og løypene), som når en fil gjøres om. */
export function medVeivalgIder(
  veivalg: readonly Veivalg[],
  post: (id: string) => string,
  løype: (id: string) => string = (id) => id,
): Veivalg[] {
  const sett = new Set<string>()
  const ut: Veivalg[] = []
  for (const v of veivalg) {
    const ny: Veivalg = { ...v, fromId: post(v.fromId), toId: post(v.toId), ...(v.courseId ? { courseId: løype(v.courseId) } : {}) }
    const nøkkel = `${ny.courseId ?? ''}|${legNøkkel(ny.fromId, ny.toId)}`
    if (ny.fromId === ny.toId || sett.has(nøkkel)) continue
    sett.add(nøkkel)
    ut.push(ny)
  }
  return ut
}

/**
 * Veien med færre punkter, høyst `mm` fra den hele (Douglas–Peucker). En lovlig
 * vei runder hvert hjørne med flere punkter; som utgangspunkt for et veivalg
 * skal den være til å dra i.
 */
export function grovere(bane: readonly Punkt[], mm = 0.3): Punkt[] {
  if (bane.length < 3) return bane.map(({ x, y }) => ({ x, y }))
  const a = bane[0]!
  const b = bane[bane.length - 1]!
  const l = Math.hypot(b.x - a.x, b.y - a.y)
  let lengst = 0
  let i = 0
  bane.forEach((p, k) => {
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l)))
    const d = Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y))
    if (d > lengst) {
      lengst = d
      i = k
    }
  })
  if (lengst <= mm) return [a, b].map(({ x, y }) => ({ x, y }))
  return [...grovere(bane.slice(0, i + 1), mm).slice(0, -1), ...grovere(bane.slice(i), mm)]
}

// --- Stigningen -------------------------------------------------------------

/** Hvilken vei stigningen på et strekk regnes langs. */
export type Stigningsvei = 'beste' | 'merket' | 'lovlig' | 'rett'

/**
 * Banen stigningen på et strekk regnes langs: det beste veivalget når det er
 * tegnet, ellers merkingen, den korteste lovlige veien eller streken.
 * `regnet` er lovlige veier som er regnet uten å være lagret i løypa.
 */
export function stigningsbane(
  event: EventData,
  løype: Course,
  regnet?: (fra: Control, til: Control) => Punkt[] | null | undefined,
): (fra: Control, til: Control) => { bane: Punkt[]; langs: Stigningsvei } {
  const legs = legOppslag(event.legs ?? [], løype.id)
  const veier = veioppslag(event, løype.id)
  return (fra, til) => {
    const medEnder = (punkter: readonly Punkt[]) => [{ x: fra.x, y: fra.y }, ...punkter, { x: til.x, y: til.y }]
    const beste = veier.beste(fra.id, til.id)
    if (beste) return { bane: medEnder(beste), langs: 'beste' }
    const leg = legs.get(legNøkkel(fra.id, til.id))
    if (erHeltMerket(leg, til)) return { bane: medEnder(leg?.bends ?? []), langs: 'merket' }
    const lagret = veier.lovlig(fra.id, til.id)
    const lovlig = regnet?.(fra, til) ?? (lagret && !lagret.ingen ? lagret.punkter : undefined)
    if (lovlig) return { bane: medEnder(lovlig), langs: 'lovlig' }
    return { bane: medEnder(leg?.bends ?? []), langs: 'rett' }
  }
}

/**
 * Merket for det stigningen er regnet av: veien på hvert strekk, i rekkefølge,
 * og georefereringen. Et strekk uten tegnet veivalg er med på det den lovlige
 * veien regnes av, så merket er det samme om den er regnet eller ikke.
 */
export function stigningsgrunnlag(event: EventData, løype: Course, kart: string, georef: string): string {
  const legs = legOppslag(event.legs ?? [], løype.id)
  const veier = veioppslag(event, løype.id)
  const grunnlag = strekkgrunnlag(event, løype, kart)
  const deler = løypepar(event, løype).map(([fra, til]) => {
    const beste = veier.beste(fra.id, til.id)
    if (beste) return ['b', fra, ...beste, til].map((p) => (typeof p === 'string' ? p : punkttall(p))).join(' ')
    const leg = legs.get(legNøkkel(fra.id, til.id))
    return `${grunnlag(fra, til)} ${(leg?.bends ?? []).map(punkttall).join(' ')}`
  })
  return merke([georef, ...deler].join('|'))
}

/** Om stigningen i løypa er regnet av høydemodellen, skrevet av noen, eller mangler. */
export function stigningskilde(løype: Pick<Course, 'climbM' | 'regnetStigning'>): 'regnet' | 'skrevet' | null {
  if (!løype.climbM) return null
  return løype.regnetStigning && avrundetStigning(løype.regnetStigning.m) === løype.climbM ? 'regnet' : 'skrevet'
}

/** Stigningen slik den oppgis på postbeskrivelsen, til nærmeste fem meter. */
export function avrundetStigning(m: number): number {
  return Math.round(m / 5) * 5
}

// --- I .ppen ----------------------------------------------------------------

const tall = (v: number) => String(Math.round(v * 100) / 100)
const punkttekst = (punkter: readonly Punkt[]) => punkter.map((p) => `${tall(p.x)},${tall(p.y)}`).join(' ')

function lesPunkter(tekst: string): Punkt[] | null {
  if (!tekst.trim()) return []
  const ut: Punkt[] = []
  for (const del of tekst.trim().split(/\s+/)) {
    const [x, y] = del.split(',').map(Number)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    ut.push({ x: x!, y: y! })
  }
  return ut
}

/** `layout-best-route`: punktene, eller `-` når det beste er rett fram. */
export function besteTilAttributt(punkter: readonly Punkt[]): string {
  return punkttekst(punkter) || '-'
}

export function besteFraAttributt(verdi: string | null): Punkt[] | undefined {
  if (!verdi?.trim()) return undefined
  return verdi.trim() === '-' ? [] : (lesPunkter(verdi) ?? undefined)
}

/**
 * `layout-legal-route`: én vei per løype som har sin egen, og én for alle, skilt
 * med `;`. Hver er «løype:grunnlag:slag:punkter», der løypa er tom for alle og
 * slaget er `n` når det ikke finnes noen vei og `h` når den er tegnet for hånd.
 */
export function lovligTilAttributt(veier: readonly { courseId?: string; vei: LovligVei }[]): string {
  return [...veier]
    .sort((a, b) => ((a.courseId ?? '') < (b.courseId ?? '') ? -1 : 1))
    .map(({ courseId, vei }) => [courseId ?? '', vei.grunnlag, vei.ingen ? 'n' : vei.egen ? 'h' : '', punkttekst(vei.punkter)].join(':'))
    .join(';')
}

export function lovligFraAttributt(verdi: string | null): { courseId?: string; vei: LovligVei }[] {
  return (verdi ?? '').split(';').flatMap((del) => {
    const [løype, grunnlag, slag, punkter] = del.split(':')
    const lest = punkter === undefined ? null : lesPunkter(punkter)
    if (!grunnlag || !lest) return []
    return [
      {
        ...(løype ? { courseId: løype } : {}),
        vei: { punkter: lest, grunnlag, ...(slag === 'n' ? { ingen: true as const } : slag === 'h' ? { egen: true as const } : {}) },
      },
    ]
  })
}

/** Veivalgene samlet per strekk i fila, som attributtene på `<leg>`. */
export function veivalgPerStrekk(
  veivalg: readonly Veivalg[] | undefined,
): Map<string, { fromId: string; toId: string; beste: string; lovlig: string }> {
  const per = new Map<string, Veivalg[]>()
  for (const v of veivalg ?? []) {
    const nøkkel = legNøkkel(v.fromId, v.toId)
    per.set(nøkkel, [...(per.get(nøkkel) ?? []), v])
  }
  return new Map(
    [...per].map(([nøkkel, liste]) => {
      const beste = liste.find((v) => v.beste)?.beste
      return [
        nøkkel,
        {
          fromId: liste[0]!.fromId,
          toId: liste[0]!.toId,
          beste: beste ? besteTilAttributt(beste) : '',
          lovlig: lovligTilAttributt(liste.flatMap((v) => (v.lovlig ? [{ ...(v.courseId ? { courseId: v.courseId } : {}), vei: v.lovlig }] : []))),
        },
      ]
    }),
  )
}

/** Alt om veivalgene som én tekst, til å se om de er endret. */
export function veivalgtekst(event: Pick<EventData, 'veivalg'>): string {
  return [...veivalgPerStrekk(event.veivalg)]
    .map(([nøkkel, v]) => `${nøkkel}\t${v.beste}\t${v.lovlig}`)
    .sort()
    .join('\n')
}
