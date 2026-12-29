/**
 * Hvor langt et strekk er: det ene stedet som vet om lengden i løypa måles langs
 * strekene eller langs korteste lovlige vei (`Course.lengdemåling`, se
 * veivalg.ts). Buene rundt poster et strekk går gjennom, er bare tegning og
 * regnes aldri med (`utenBuer`). Står for seg selv, så både variantene (gafling.ts) og veivalgene
 * kan bruke det.
 */
import { utenBuer } from './bueform.ts'
import { banelengde, legNøkkel, legOppslag, strekklengdeMm } from './legs.ts'
import type { Avvistvei, Control, Course, EventData, Leg, LovligVei, Punkt, Veialternativ, Veivalg } from './types.ts'

/**
 * Om strekket er merket hele veien, så løperne følger merkingen og ikke velger
 * vei selv. Målbeskrivelsen kan si det alene, som i filer fra Purple Pen
 * (samme regel som `strekkmerking` i merking.ts).
 */
export function erHeltMerket(leg: Leg | undefined, til: Pick<Control, 'kind' | 'descriptions'>): boolean {
  if (leg && leg.merking !== 'ingen') return leg.merking === 'hele' || !leg.merkeSkille
  return (
    til.kind === 'finish' &&
    Boolean(til.descriptions.find((d) => d.box === 'all')?.ref.startsWith('16.1'))
  )
}

type Ende = Pick<Control, 'id' | 'x' | 'y'>

export interface Veioppslag {
  /** Veivalgene fra den ene posten til den andre, når noen har satt dem. */
  valg: (fraId: string, tilId: string) => Veialternativ[] | undefined
  /** Forslagene som er avvist på strekket. */
  avvist: (fraId: string, tilId: string) => Avvistvei[]
  /** Knekkpunktene i det beste veivalget: det som er merket, ellers det korteste. */
  beste: (fra: Ende, til: Ende) => Punkt[] | undefined
  lovlig: (fraId: string, tilId: string) => LovligVei | undefined
}

const snudd = <T>(liste: readonly T[]): T[] => [...liste].reverse()

/** Om noe av strekket er merket i terrenget. */
export const erMerket = (leg: Leg | undefined) => Boolean(leg && leg.merking !== 'ingen')

/** Veivalgene som er lagret. Det ene fra før det kunne være flere, er en vei tegnet for hånd. */
export const valgene = (v: Pick<Veivalg, 'valg' | 'beste'>): Veialternativ[] | undefined =>
  v.valg ?? (v.beste && [{ via: v.beste, punkter: v.beste, grunnlag: '', rett: true, best: true }])

/** Plassen til det beste veivalget: det som er merket, ellers det korteste. -1 når det ikke er noen. */
export function besteValg(fra: Pick<Ende, 'x' | 'y'>, til: Pick<Ende, 'x' | 'y'>, valg: readonly Veialternativ[]): number {
  const merket = valg.findIndex((v) => v.best)
  if (merket >= 0 || valg.length === 0) return merket
  const lengder = valg.map((v) => banelengde([fra, ...v.punkter, til]))
  return lengder.indexOf(Math.min(...lengder))
}

/** Et veivalg løpt andre veien. */
export const snuddValg = <V extends Avvistvei>(v: V): V => ({ ...v, via: snudd(v.via), punkter: snudd(v.punkter) })

/**
 * Slår opp veiene for en løype. Et strekk uten sin egen vei får den fra det
 * samme strekket løpt andre veien — bortsett fra en vei på et strekk som er
 * merket, siden merkingen bare gjelder den ene retningen.
 */
export function veioppslag(event: Pick<EventData, 'veivalg' | 'legs'>, løypeId?: string): Veioppslag {
  const valg = new Map<string, Veialternativ[]>()
  const avvist = new Map<string, Avvistvei[]>()
  const lovlig = new Map<string, LovligVei>()
  for (const v of event.veivalg ?? []) {
    if (v.courseId && v.courseId !== løypeId) continue
    const nøkkel = legNøkkel(v.fromId, v.toId)
    const her = valgene(v)
    if (her && (v.courseId || !valg.has(nøkkel))) valg.set(nøkkel, her)
    if (v.avvist && (v.courseId || !avvist.has(nøkkel))) avvist.set(nøkkel, v.avvist)
    if (v.lovlig && (v.courseId || !lovlig.has(nøkkel))) lovlig.set(nøkkel, v.lovlig)
  }
  if (valg.size === 0 && avvist.size === 0 && lovlig.size === 0) {
    return { valg: () => undefined, avvist: () => [], beste: () => undefined, lovlig: () => undefined }
  }
  const legs = legOppslag(event.legs ?? [], løypeId)
  const finnValg = (fra: string, til: string) =>
    valg.get(legNøkkel(fra, til)) ?? valg.get(legNøkkel(til, fra))?.map(snuddValg)
  return {
    valg: finnValg,
    avvist: (fra, til) => avvist.get(legNøkkel(fra, til)) ?? avvist.get(legNøkkel(til, fra))?.map(snuddValg) ?? [],
    beste: (fra, til) => {
      const her = finnValg(fra.id, til.id)
      return her?.[besteValg(fra, til, her)]?.punkter
    },
    lovlig: (fra, til) => {
      const her = lovlig.get(legNøkkel(fra, til))
      if (her) return her
      const motsatt = lovlig.get(legNøkkel(til, fra))
      if (!motsatt || erMerket(legs.get(legNøkkel(fra, til))) || erMerket(legs.get(legNøkkel(til, fra)))) return undefined
      return { ...motsatt, punkter: snudd(motsatt.punkter) }
    },
  }
}

/**
 * Lengden på et strekk, i kartets millimeter. Får `courseLength` og de andre
 * som måler, denne i stedet for strekkene, følger de måten løypa måles på.
 */
export type Strekkmål = (fra: Control, til: Control) => number

/**
 * Hvor langt et strekk i løypa er, i kartets millimeter: langs streken, eller
 * langs korteste lovlige vei når løypa måles slik. Et strekk som er merket hele
 * veien, løpes langs merkingen, og ett uten lovlig vei måles som streken.
 */
export function strekkmål(
  event: Pick<EventData, 'veivalg' | 'legs' | 'controls'>,
  løype: Pick<Course, 'id' | 'lengdemåling'> | undefined,
): Strekkmål {
  const legs = legOppslag(event.legs ?? [], løype?.id)
  const langsStreken: Strekkmål = (a, b) =>
    strekklengdeMm(a, b, utenBuer(legs.get(legNøkkel(a.id, b.id)), event.controls))
  if (løype?.lengdemåling !== 'lovlig' || !event.veivalg?.length) return langsStreken
  const veier = veioppslag(event, løype.id)
  return (a, b) => {
    const leg = legs.get(legNøkkel(a.id, b.id))
    if (erHeltMerket(leg, b)) return langsStreken(a, b)
    const vei = veier.lovlig(a.id, b.id)
    return vei && !vei.ingen ? banelengde([a, ...vei.punkter, b]) : langsStreken(a, b)
  }
}
