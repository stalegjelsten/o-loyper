/**
 * Hvor langt et strekk er: det ene stedet som vet om lengden i løypa måles langs
 * strekene eller langs korteste lovlige vei (`Course.lengdemåling`, se
 * veivalg.ts). Står for seg selv, så både variantene (gafling.ts) og veivalgene
 * kan bruke det.
 */
import { banelengde, legNøkkel, legOppslag, strekklengdeMm } from './legs.ts'
import type { Control, Course, EventData, Leg, LovligVei, Punkt } from './types.ts'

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

export interface Veioppslag {
  /** Knekkpunktene i det beste veivalget fra den ene posten til den andre. */
  beste: (fraId: string, tilId: string) => Punkt[] | undefined
  lovlig: (fraId: string, tilId: string) => LovligVei | undefined
}

const snudd = <T>(liste: readonly T[]): T[] => [...liste].reverse()

/** Om noe av strekket er merket i terrenget. */
export const erMerket = (leg: Leg | undefined) => Boolean(leg && leg.merking !== 'ingen')

/**
 * Slår opp veiene for en løype. Et strekk uten sin egen vei får den fra det
 * samme strekket løpt andre veien — bortsett fra en lovlig vei på et strekk som
 * er merket, siden merkingen bare gjelder den ene retningen.
 */
export function veioppslag(event: Pick<EventData, 'veivalg' | 'legs'>, løypeId?: string): Veioppslag {
  const beste = new Map<string, Punkt[]>()
  const lovlig = new Map<string, LovligVei>()
  for (const v of event.veivalg ?? []) {
    const nøkkel = legNøkkel(v.fromId, v.toId)
    if (v.beste) beste.set(nøkkel, v.beste)
    if (!v.lovlig || (v.courseId && v.courseId !== løypeId)) continue
    if (v.courseId || !lovlig.has(nøkkel)) lovlig.set(nøkkel, v.lovlig)
  }
  if (beste.size === 0 && lovlig.size === 0) return { beste: () => undefined, lovlig: () => undefined }
  const legs = legOppslag(event.legs ?? [], løypeId)
  return {
    beste: (fra, til) => {
      const her = beste.get(legNøkkel(fra, til))
      if (her) return her
      const motsatt = beste.get(legNøkkel(til, fra))
      return motsatt && snudd(motsatt)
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
  event: Pick<EventData, 'veivalg' | 'legs'>,
  løype: Pick<Course, 'id' | 'lengdemåling'> | undefined,
): Strekkmål {
  const legs = legOppslag(event.legs ?? [], løype?.id)
  const langsStreken: Strekkmål = (a, b) => strekklengdeMm(a, b, legs.get(legNøkkel(a.id, b.id)))
  if (løype?.lengdemåling !== 'lovlig' || !event.veivalg?.length) return langsStreken
  const veier = veioppslag(event, løype.id)
  return (a, b) => {
    const leg = legs.get(legNøkkel(a.id, b.id))
    if (erHeltMerket(leg, b)) return langsStreken(a, b)
    const vei = veier.lovlig(a.id, b.id)
    return vei && !vei.ingen ? banelengde([a, ...vei.punkter, b]) : langsStreken(a, b)
  }
}
