import { harGafling } from './gafling'
import type { Kartindeks } from './kartgjenkjenning'
import { utenBuer } from './bueform'
import { banelengde, legNøkkel, legOppslag } from './legs'
import { strekkmål } from './strekkmal'
import { ledigLøypenavn, leggTilPost, medLengder, nummerert, type Løypeutkast } from './loypelegging'
import { avstandTilSti, langsStien } from './stifolging'
import type { Course, EventData, Leg, Punkt, TsjekkiskOppsett, TsjekkiskSlag } from './types'

/**
 * Tsjekkisk stafett: to løpere på hvert lag følger en sti med
 * vekslingspunkter V0, V1, V2 … Mellom to vekslingspunkter ligger en sløyfe i
 * terrenget. Den ene løper sløyfa mens den andre jogger stien til neste
 * vekslingspunkt; der veksler de og bytter roller. Ved det siste snur de, og på
 * vei tilbake løper hver av dem sløyfene den andre hadde fram.
 *
 * Løypeleggeren legger **grunnløypa**: én vanlig løype gjennom alt, der noen av
 * postene er vekslingspunkter. Av den lages løypene løperne har på kartet.
 * Hver av dem er en vanlig løype med flere starter og mål: sløyfa går fra
 * starten ved et vekslingspunkt til målet ved det neste, og strekket fra målet
 * til neste start er transporten, merket løype langs stien. Postene er de
 * samme i alle løypene; bare startene og målene er laget for dem.
 */

const NAVN: Record<TsjekkiskSlag, string> = {
  lang1: 'Lang 1',
  lang2: 'Lang 2',
  kort1: 'Kort 1',
  kort2: 'Kort 2',
}
/** Navnene når det ikke er noen kort løype. */
const NAVN_UTEN_KORT: Partial<Record<TsjekkiskSlag, string>> = { lang1: 'Løper 1', lang2: 'Løper 2' }

/** Hvem som løper hver sløyfe, i rekkefølgen én løper tar dem. */
export interface Etappe {
  /** Sløyfa, fra 0. Sløyfe i går mellom vekslingspunkt i og i + 1. */
  sløyfe: number
  /** Fra det lave vekslingspunktet til det høye. */
  fram: boolean
}

/**
 * Sløyfene løperen (0 eller 1) tar, i rekkefølge. Fram tar de annenhver, og
 * tilbake tar hver de den andre tok fram — så begge løper alle sløyfene.
 */
export function etapper(antall: number, tilbake: boolean, løper: 0 | 1): Etappe[] {
  const ut: Etappe[] = []
  for (let i = 0; i < antall; i++) if (i % 2 === løper) ut.push({ sløyfe: i, fram: true })
  if (tilbake) for (let i = antall - 1; i >= 0; i--) if (i % 2 !== løper) ut.push({ sløyfe: i, fram: false })
  return ut
}

const startpunkt = (e: Etappe) => (e.fram ? e.sløyfe : e.sløyfe + 1)
const sluttpunkt = (e: Etappe) => (e.fram ? e.sløyfe + 1 : e.sløyfe)

/** Delene grunnløypa består av. */
export interface Grunndeling {
  /** Post-id-ene ved vekslingspunktene, med starten først og målet sist. */
  punkter: string[]
  /** Postene i hver sløyfe, i rekkefølgen grunnløypa har dem. */
  sløyfer: string[][]
}

export function delGrunnløypa(løype: Course, veksling: readonly string[]): Grunndeling {
  const er = new Set(veksling)
  const ider = løype.controlIds
  const punkter = [ider[0]!]
  const sløyfer: string[][] = [[]]
  ider.slice(1, -1).forEach((id) => {
    if (er.has(id)) {
      punkter.push(id)
      sløyfer.push([])
    } else sløyfer[sløyfer.length - 1]!.push(id)
  })
  punkter.push(ider[ider.length - 1]!)
  return { punkter, sløyfer }
}

/** Hvorfor løypa ikke kan være grunnløype, eller `null` når den kan. */
export function hvorforIkkeGrunnløype(event: EventData, løype: Course): string | null {
  if (løype.art === 'poeng') return 'En poengløype har ingen rekkefølge å dele i sløyfer.'
  if (harGafling(løype)) return 'Grunnløypa kan ikke være gaflet.'
  const slag = new Map(event.controls.map((c) => [c.id, c.kind]))
  const ider = løype.controlIds
  if (slag.get(ider[0] ?? '') !== 'start') return 'Grunnløypa må begynne med en start.'
  if (slag.get(ider[ider.length - 1] ?? '') !== 'finish') return 'Grunnløypa må slutte med et mål.'
  if (ider.slice(1, -1).some((id) => slag.get(id) !== 'normal')) {
    return 'Mellom starten og målet kan grunnløypa bare ha vanlige poster.'
  }
  if (new Set(ider).size !== ider.length) return 'En post står flere ganger i grunnløypa.'
  return null
}

/** Løypa oppsettet hører til, når løypa er laget av en grunnløype. */
export function grunnløypeFor(event: EventData, løypeId: string): Course | null {
  return (
    event.courses.find(
      (l) => l.id !== løypeId && l.tsjekkisk && Object.values(l.tsjekkisk.løyper).includes(løypeId),
    ) ?? null
  )
}

/** Hva som er galt med valgene, eller `null` når løypene kan lages. */
export function feilIOppsettet(løype: Course, valg: Pick<TsjekkiskOppsett, 'veksling' | 'utenKort' | 'kort'>): string | null {
  const { sløyfer } = delGrunnløypa(løype, valg.veksling)
  if (sløyfer.length < 2) return 'Merk minst ett vekslingspunkt, så det blir to sløyfer.'
  const tom = sløyfer.findIndex((s) => s.length === 0)
  if (tom >= 0) return `Sløyfe ${tom + 1} har ingen poster.`
  if (valg.kort) {
    const uten = new Set(valg.utenKort)
    const tomKort = sløyfer.findIndex((s) => s.every((id) => uten.has(id)))
    if (tomKort >= 0) return `Sløyfe ${tomKort + 1} har ingen poster i de korte løypene.`
  }
  return null
}

/** Hver `n`+1-te post er et vekslingspunkt, så hver sløyfe får `n` poster. */
export function vekslingHver(løype: Course, n: number): string[] {
  const inni = løype.controlIds.slice(1, -1)
  return inni.filter((_, i) => (i + 1) % (n + 1) === 0)
}

/**
 * Postene som ser ut til å være vekslingspunkter: de som står på en sti, når
 * ingen av sløyfene da blir tomme. Ellers tomt, så brukeren velger selv.
 */
export function foreslåVeksling(event: EventData, løype: Course, indeks: Kartindeks | undefined): string[] {
  if (!indeks) return []
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ut = løype.controlIds.slice(1, -1).filter((id) => {
    const c = perId.get(id)
    return c && avstandTilSti(indeks, c, 0.5) !== null
  })
  return ut.length > 0 && delGrunnløypa(løype, ut).sløyfer.every((s) => s.length > 0) ? ut : []
}

/**
 * Én post å ta ut av hver sløyfe til de korte løypene: den som korter inn
 * sløyfa mest. Sløyfer med færre enn tre poster står som de er.
 */
export function foreslåUtenKort(event: EventData, løype: Course, veksling: readonly string[]): string[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const { punkter, sløyfer } = delGrunnløypa(løype, veksling)
  return sløyfer.flatMap((s, i) => {
    if (s.length < 3) return []
    const lengde = (ider: string[]) =>
      banelengde([punkter[i]!, ...ider, punkter[i + 1]!].flatMap((id) => perId.get(id) ?? []))
    const uten = s.map((id) => ({ id, mm: lengde(s.filter((x) => x !== id)) }))
    return [uten.reduce((a, b) => (b.mm < a.mm ? b : a)).id]
  })
}

/** Postene som står i en løype eller i et oppsett, uten løypene i `utenom`. */
function iBrukAv(event: EventData, utenom: ReadonlySet<string>): Set<string> {
  const ut = new Set<string>()
  for (const l of event.courses) {
    if (utenom.has(l.id)) continue
    for (const id of l.controlIds) ut.add(id)
    for (const d of l.ledd ?? []) ut.add(d.postId)
  }
  return ut
}

/**
 * Lager løypene av grunnløypa, eller oppdaterer dem som alt er laget.
 *
 * Løypene og startene og målene som finnes fra før, beholder id-ene sine, så
 * feltarbeid og layout som henger på dem, står. Knekk som er lagt på
 * transporten for hånd, står også, med mindre vekslingspunktet er flyttet
 * eller `nySti` er satt.
 */
export function lagTsjekkisk(
  inn: Løypeutkast,
  grunnId: string,
  valg: Pick<TsjekkiskOppsett, 'veksling' | 'utenKort' | 'tilbake' | 'kort'>,
  { indeks, nySti = false }: { indeks?: Kartindeks; nySti?: boolean } = {},
): Løypeutkast {
  const grunn = inn.event.courses.find((l) => l.id === grunnId)
  if (!grunn || hvorforIkkeGrunnløype(inn.event, grunn) || feilIOppsettet(grunn, valg)) return inn
  const før = grunn.tsjekkisk
  const { punkter, sløyfer } = delGrunnløypa(grunn, valg.veksling)

  // --- Starten og målet ved hvert vekslingspunkt ---
  let utkast = inn
  const flyttet = new Set<string>()
  const finn = (id: string | undefined) => utkast.event.controls.find((c) => c.id === id)
  const sett = (kind: 'start' | 'finish', gammel: string | undefined, p: Punkt): string => {
    const finnes = finn(gammel)
    if (finnes?.kind !== kind) {
      const ny = leggTilPost(utkast, kind, { x: p.x, y: p.y })
      utkast = ny.utkast
      return ny.id
    }
    if (finnes.x !== p.x || finnes.y !== p.y) {
      flyttet.add(finnes.id)
      utkast = {
        ...utkast,
        event: {
          ...utkast.event,
          controls: utkast.event.controls.map((c) => (c === finnes ? { ...c, x: p.x, y: p.y } : c)),
        },
      }
    }
    return finnes.id
  }
  const steder = punkter.map((id, i) => {
    const post = finn(id)!
    const gammel = før?.punkter.find((p) => p.post === id)
    return {
      post: id,
      // Grunnløypas egen start og eget mål er de samme punktene.
      start: i === 0 ? id : sett('start', gammel?.start, post),
      mål: i === punkter.length - 1 ? id : sett('finish', gammel?.mål, post),
      x: post.x,
      y: post.y,
    }
  })

  // --- Løypene ---
  const uten = new Set(valg.utenKort)
  const slagene: TsjekkiskSlag[] = valg.kort ? ['lang1', 'lang2', 'kort1', 'kort2'] : ['lang1', 'lang2']
  let courses = [...utkast.event.courses]
  let sisteLøype = utkast.sisteLøype
  const løyper: TsjekkiskOppsett['løyper'] = {}
  const nye: string[] = []
  const rekker: string[][] = []
  /** Paret i grunnløypa hvert strekk i sløyfene er laget av, i samme retning. */
  const opphav = new Map<string, { fra: string; til: string; frem: boolean }>()
  const transport = new Map<string, { fraId: string; tilId: string; fra: number; til: number }>()
  for (const slag of slagene) {
    const kort = slag.startsWith('kort')
    const løper = slag.endsWith('1') ? 0 : 1
    const rekke: string[] = []
    let forrige: Etappe | null = null
    for (const e of etapper(sløyfer.length, valg.tilbake, løper)) {
      const a = startpunkt(e)
      const b = sluttpunkt(e)
      const iSløyfa = sløyfer[e.sløyfe]!.filter((id) => !kort || !uten.has(id))
      const poster = e.fram ? iSløyfa : [...iSløyfa].reverse()
      const del = [steder[a]!.start, ...poster, steder[b]!.mål]
      const grunnpar = [steder[a]!.post, ...poster, steder[b]!.post]
      for (let i = 1; i < del.length; i++) {
        opphav.set(legNøkkel(del[i - 1]!, del[i]!), {
          fra: grunnpar[e.fram ? i - 1 : i]!,
          til: grunnpar[e.fram ? i : i - 1]!,
          frem: e.fram,
        })
      }
      if (forrige) {
        const fra = sluttpunkt(forrige)
        const [fraId, tilId] = [steder[fra]!.mål, steder[a]!.start]
        transport.set(legNøkkel(fraId, tilId), { fraId, tilId, fra, til: a })
      }
      rekke.push(...del)
      forrige = e
    }
    rekker.push(rekke)
    const gammelId = før?.løyper[slag]
    if (gammelId && courses.some((l) => l.id === gammelId)) {
      courses = courses.map((l) => (l.id === gammelId ? { ...l, controlIds: rekke } : l))
      løyper[slag] = gammelId
      continue
    }
    const id = String(++sisteLøype)
    const ønsket = (!valg.kort && NAVN_UTEN_KORT[slag]) || NAVN[slag]
    const ny: Course = {
      id,
      name: ledigLøypenavn({ ...utkast.event, courses }, ønsket),
      controlIds: rekke,
      lengthM: 0,
      ...(grunn.utskrift ? { utskrift: grunn.utskrift } : {}),
      ...(grunn.beskrivelsesmodus ? { beskrivelsesmodus: grunn.beskrivelsesmodus } : {}),
      ...(grunn.lengdemåling ? { lengdemåling: grunn.lengdemåling } : {}),
    }
    løyper[slag] = id
    nye.push(id)
    // Rett etter grunnløypa og dem som alt er laget av den.
    const laget = new Set([grunnId, ...Object.values(løyper)])
    const plass = courses.reduce((p, l, i) => (laget.has(l.id) ? i + 1 : p), 0)
    courses.splice(plass, 0, ny)
  }
  // Løyper som ikke skal være med lenger (de korte), går ut.
  const beholdt = new Set(Object.values(løyper))
  const ut = new Set(Object.values(før?.løyper ?? {}).filter((id) => !beholdt.has(id)))

  // --- Strekkene ---
  const legs = new Map(
    (utkast.event.legs ?? []).filter((l) => !l.courseId).map((l) => [legNøkkel(l.fromId, l.toId), l]),
  )
  const grunnlegs = legOppslag(utkast.event.legs ?? [], grunnId)
  for (const [nøkkel, o] of opphav) {
    const g = grunnlegs.get(legNøkkel(o.fra, o.til))
    if (!g || g.bends.length === 0) continue
    const [fromId, toId] = nøkkel.split('\0') as [string, string]
    // Fram mellom to poster er det grunnløypas eget strekk.
    if (g.fromId === fromId && g.toId === toId) continue
    const gammel = legs.get(nøkkel)
    legs.set(nøkkel, {
      ...(gammel ?? { merking: 'ingen' as const }),
      fromId,
      toId,
      bends: o.frem ? [...g.bends] : [...g.bends].reverse(),
    })
  }
  const stier = new Map<number, Punkt[]>()
  const stien = (i: number): Punkt[] => {
    let s = stier.get(i)
    if (!s) stier.set(i, (s = (indeks && langsStien(indeks, steder[i]!, steder[i + 1]!)) ?? []))
    return s
  }
  for (const [nøkkel, t] of transport) {
    const gammel = legs.get(nøkkel)
    const står = gammel && gammel.merking === 'hele' && !nySti && !flyttet.has(t.fraId) && !flyttet.has(t.tilId)
    if (står) continue
    const frem = t.til > t.fra
    const vei = stien(Math.min(t.fra, t.til))
    legs.set(nøkkel, {
      fromId: t.fraId,
      toId: t.tilId,
      bends: frem ? [...vei] : [...vei].reverse(),
      merking: 'hele',
    })
  }

  // --- Oppsettet, og det som ikke er i bruk lenger ---
  const oppsett: TsjekkiskOppsett = {
    veksling: punkter.slice(1, -1),
    utenKort: valg.utenKort.filter((id) => sløyfer.some((s) => s.includes(id))),
    tilbake: valg.tilbake,
    kort: valg.kort,
    punkter: steder.map(({ post, start, mål }) => ({ post, start, mål })),
    løyper,
  }
  courses = courses
    .filter((l) => !ut.has(l.id))
    .map((l) => (l.id === grunnId ? { ...l, tsjekkisk: oppsett } : l))
  // Uten veien tilbake er det ikke start og mål ved alle punktene.
  const iBruk = new Set([...rekker.flat(), ...iBrukAv({ ...utkast.event, courses }, beholdt)])
  const laget = new Set([...steder, ...(før?.punkter ?? [])].flatMap((p) => [p.start, p.mål]))
  const borte = new Set([...laget].filter((id) => !iBruk.has(id)))
  const event = utkast.event
  const arv = <T extends { løyper?: string[] }>(ting: T): T | null => {
    if (!ting.løyper) return ting
    const l = ting.løyper.filter((id) => !ut.has(id))
    if (l.length === 0) return null
    return { ...ting, løyper: l.includes(grunnId) ? [...l, ...nye] : l }
  }
  const finnes = <T,>(t: T | null): t is T => t !== null
  return {
    ...utkast,
    sisteLøype,
    event: medLengder({
      ...event,
      controls: event.controls.filter((c) => !borte.has(c.id)),
      courses: nummerert(courses),
      legs: [
        ...legs.values(),
        ...(event.legs ?? []).filter((l) => l.courseId),
      ].filter((l) => !borte.has(l.fromId) && !borte.has(l.toId) && !(l.courseId && ut.has(l.courseId))),
      ...(event.symboler ? { symboler: event.symboler.map(arv).filter(finnes) } : {}),
      ...(event.objekter ? { objekter: event.objekter.map(arv).filter(finnes) } : {}),
    }),
  }
}

/** Tar bort løypene som er laget av grunnløypa, med startene og målene deres. */
export function fjernTsjekkisk(utkast: Løypeutkast, grunnId: string): Løypeutkast {
  const event = utkast.event
  const oppsett = event.courses.find((l) => l.id === grunnId)?.tsjekkisk
  if (!oppsett) return utkast
  const ut = new Set(Object.values(oppsett.løyper))
  const courses = event.courses
    .filter((l) => !ut.has(l.id))
    .map((l) => {
      if (l.id !== grunnId) return l
      const { tsjekkisk: _t, ...resten } = l
      return resten
    })
  const iBruk = iBrukAv({ ...event, courses }, new Set())
  const borte = new Set(oppsett.punkter.flatMap((p) => [p.start, p.mål]).filter((id) => !iBruk.has(id)))
  const utenLøypene = <T extends { løyper?: string[] }>(ting: T[]): T[] =>
    ting.flatMap((t) => {
      if (!t.løyper) return [t]
      const l = t.løyper.filter((id) => !ut.has(id))
      return l.length > 0 ? [l.length === t.løyper.length ? t : { ...t, løyper: l }] : []
    })
  return {
    ...utkast,
    event: medLengder({
      ...event,
      controls: event.controls.filter((c) => !borte.has(c.id)),
      courses: nummerert(courses),
      ...(event.legs
        ? {
            legs: event.legs.filter(
              (l) => !borte.has(l.fromId) && !borte.has(l.toId) && !(l.courseId && ut.has(l.courseId)),
            ),
          }
        : {}),
      ...(event.symboler ? { symboler: utenLøypene(event.symboler) } : {}),
      ...(event.objekter ? { objekter: utenLøypene(event.objekter) } : {}),
    }),
  }
}

/** Om grunnløypa er endret slik at løypene bør lages på nytt. */
export function erUtdatert(utkast: Løypeutkast, grunnId: string): boolean {
  const grunn = utkast.event.courses.find((l) => l.id === grunnId)
  if (!grunn?.tsjekkisk) return false
  const o = grunn.tsjekkisk
  if (hvorforIkkeGrunnløype(utkast.event, grunn) || feilIOppsettet(grunn, o)) return true
  const ny = lagTsjekkisk(utkast, grunnId, o).event
  const bilde = (e: EventData) =>
    JSON.stringify([
      Object.values(o.løyper).map((id) => e.courses.find((l) => l.id === id)?.controlIds ?? null),
      o.punkter.map((p) =>
        [p.start, p.mål].map((id) => {
          const c = e.controls.find((x) => x.id === id)
          return c ? [c.x, c.y] : null
        }),
      ),
    ])
  return bilde(ny) !== bilde(utkast.event)
}

export interface Lengdefordeling {
  /** Det løperen orienterer, i meter. */
  orientering: number
  /** Transporten som står i løypa, mellom sløyfene. */
  transport: number
  /** Joggingen langs stien før den første og etter den siste sløyfa, som ikke står på kartet. */
  utenom: number
  poster: number
}

export interface Sløyfelengde {
  lang: number
  kort: number
  sti: number
  poster: number
  posterKort: number
}

/** Lengdene, regnet av løypene slik de er laget. */
export function tsjekkiskeLengder(
  event: EventData,
  grunn: Course,
): { løyper: { løype: Course; lengde: Lengdefordeling }[]; sløyfer: Sløyfelengde[] } | null {
  const o = grunn.tsjekkisk
  if (!o) return null
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const legs = legOppslag(event.legs ?? [])
  const mål = strekkmål(event, grunn)
  const meter = (mm: number) => (mm * event.mapScale) / 1000
  const strekk = (a: string, b: string) => {
    const fra = perId.get(a)
    const til = perId.get(b)
    return fra && til ? meter(mål(fra, til)) : 0
  }
  const { sløyfer } = delGrunnløypa(grunn, o.veksling)
  const uten = new Set(o.utenKort)
  // Stien mellom to punkter er transporten som er lagt der, i den retningen som finnes.
  const sti = (i: number): number => {
    const [a, b] = [o.punkter[i]!, o.punkter[i + 1]!]
    const leg = utenBuer(legs.get(legNøkkel(a.mål, b.start)) ?? legs.get(legNøkkel(b.mål, a.start)), event.controls)
    const [p, q] = [perId.get(a.post), perId.get(b.post)]
    return p && q ? meter(banelengde([p, ...(leg ? retning(leg, a.mål) : []), q])) : 0
  }
  const retning = (leg: Leg, fra: string) => (leg.fromId === fra ? leg.bends : [...leg.bends].reverse())
  const stier = sløyfer.map((_, i) => sti(i))
  const rekkelengde = (ider: string[]) => ider.slice(1).reduce((s, id, i) => s + strekk(ider[i]!, id), 0)

  const løyper = (Object.entries(o.løyper) as [TsjekkiskSlag, string][]).flatMap(([slag, id]) => {
    const løype = event.courses.find((l) => l.id === id)
    if (!løype) return []
    let orientering = 0
    let transport = 0
    løype.controlIds.slice(1).forEach((til, i) => {
      const fra = løype.controlIds[i]!
      if (perId.get(fra)?.kind === 'finish') transport += strekk(fra, til)
      else orientering += strekk(fra, til)
    })
    const rekke = etapper(sløyfer.length, o.tilbake, slag.endsWith('1') ? 0 : 1)
    const første = startpunkt(rekke[0]!)
    const siste = sluttpunkt(rekke[rekke.length - 1]!)
    const slutt = o.tilbake ? 0 : sløyfer.length
    const mellom = (a: number, b: number) =>
      stier.slice(Math.min(a, b), Math.max(a, b)).reduce((s, m) => s + m, 0)
    return [
      {
        løype,
        lengde: {
          orientering,
          transport,
          utenom: mellom(0, første) + mellom(siste, slutt),
          poster: løype.controlIds.filter((x) => perId.get(x)?.kind === 'normal').length,
        },
      },
    ]
  })
  return {
    løyper,
    sløyfer: sløyfer.map((s, i) => {
      const ender = (ider: string[]) => rekkelengde([o.punkter[i]!.post, ...ider, o.punkter[i + 1]!.post])
      const kort = s.filter((id) => !uten.has(id))
      return { lang: ender(s), kort: ender(kort), sti: stier[i]!, poster: s.length, posterKort: kort.length }
    }),
  }
}
