/**
 * Bredden på det fargede feltet øverst til høyre i arkmalene med skråbånd.
 *
 * Skråbåndene, nordpila og teksten på hver side følger den venstre kanten av
 * feltet. Hvert objekt husker hvilke av punktene sine som gjør det
 * (`Kartobjekt.toppfelt`), så bredden kan endres etter at malen er lagt på
 * arket, uten at noe annet flyttes.
 */
import type { Kartobjekt } from './types'

export const MINSTE_TOPPFELT = 25

/** Kartmillimeter per millimeter på arket, for hvert objekt: de kan være lagt ut i ulik målestokk. */
export type ArkMm = (o: Kartobjekt) => number

/** Selve feltet: flaten der bare den venstre kanten følger med. */
const erFeltet = (o: Kartobjekt) =>
  o.art === 'flate' && o.toppfelt !== undefined && o.toppfelt.length > 0 && o.toppfelt.length < o.punkter.length

/** Bredden nederst på feltet i millimeter på arket, eller `null` når arket ikke har noe slikt felt. */
export function toppfeltbredde(objekter: Kartobjekt[], arkMm: ArkMm): number | null {
  const felt = objekter.find(erFeltet)
  if (!felt) return null
  const x = felt.punkter.map((p) => p.x)
  return Math.round(((Math.max(...x) - Math.min(...x)) / arkMm(felt)) * 10) / 10
}

/** Objektene med feltet `bredde` millimeter bredt. Høyre kant står. */
export function medToppfeltbredde(objekter: Kartobjekt[], bredde: number, arkMm: ArkMm): Kartobjekt[] {
  const nå = toppfeltbredde(objekter, arkMm)
  if (nå === null || !Number.isFinite(bredde)) return objekter
  const flytt = nå - Math.max(MINSTE_TOPPFELT, bredde)
  if (flytt === 0) return objekter
  return objekter.map((o) =>
    o.toppfelt
      ? { ...o, punkter: o.punkter.map((p, i) => (o.toppfelt!.includes(i) ? { ...p, x: p.x + flytt * arkMm(o) } : p)) }
      : o,
  )
}

/** Punktnumrene fra en fil, bare de som finnes i objektet. */
export function lesToppfelt(rå: unknown, antall: number): number[] | undefined {
  if (!Array.isArray(rå)) return undefined
  const ut = [...new Set(rå.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < antall))]
  return ut.length > 0 ? ut : undefined
}
