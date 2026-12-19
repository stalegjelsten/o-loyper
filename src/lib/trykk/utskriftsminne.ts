/**
 * Utskriftsvalgene per arrangement, husket i nettleseren.
 *
 * Et ark som er dratt på plass i forhåndsvisningen, skal stå der neste gang
 * også — ikke bare til siden lastes på nytt. iOS kaster appen ut av minnet
 * når telefonen ligger låst, og da var plasseringen borte. Det som er lagret
 * i løypefila, går foran; dette er det som ikke er lagret der.
 */
import { lesJson, skrivJson } from '../lagring'
import type { Utskriftsvalg } from './utskriftsvalg'

const NØKKEL = 'loypelegging.utskriftsvalg'
/** Så mange arrangementer huskes; de eldste glemmes først. */
const MAKS = 20

type Minne = Record<string, Record<string, Utskriftsvalg>>

const tall = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Ett valg, eller `null` når det ikke ser riktig ut. */
function lesValg(v: unknown): Utskriftsvalg | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (!(o.løypeId === null || typeof o.løypeId === 'string')) return null
  if (!tall(o.målestokk) || o.målestokk <= 0) return null
  if (typeof o.papir !== 'string') return null
  const papirer = ['fil', 'a4-stående', 'a4-liggende', 'a3-stående', 'a3-liggende', 'utsnitt']
  if (!papirer.includes(o.papir)) return null
  const lilla = o.lilla === 'over' || o.lilla === 'blandet' ? o.lilla : 'under'
  const punkt = (v: unknown) => {
    const m = v as Record<string, unknown> | undefined
    return m && typeof m === 'object' && tall(m.x) && tall(m.y) ? { x: m.x, y: m.y } : undefined
  }
  const midt = punkt(o.midt)
  const lagtVed = midt ? punkt(o.lagtVed) : undefined
  const layoutFlytt = punkt(o.layoutFlytt)
  return {
    løypeId: o.løypeId,
    målestokk: o.målestokk,
    papir: o.papir as Utskriftsvalg['papir'],
    lilla,
    ...(midt ? { midt } : {}),
    ...(lagtVed ? { lagtVed } : {}),
    ...(layoutFlytt ? { layoutFlytt } : {}),
    ...(o.egetArk === true ? { egetArk: true } : {}),
  }
}

function lesAlt(): Minne {
  const v = lesJson<unknown>(NØKKEL)
  return v && typeof v === 'object' ? (v as Minne) : {}
}

/** Valgene som er husket for arrangementet, eller `undefined`. */
export function lesUtskriftsvalg(eventId: string): Record<string, Utskriftsvalg> | undefined {
  const rå = lesAlt()[eventId]
  if (!rå || typeof rå !== 'object') return undefined
  const ut: Record<string, Utskriftsvalg> = {}
  for (const [k, v] of Object.entries(rå)) {
    const valg = lesValg(v)
    if (valg) ut[k] = valg
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

/** Husker valgene. Går det ikke — privat vindu, full lagring — glemmes de bare. */
export function lagreUtskriftsvalg(eventId: string, valg: Record<string, Utskriftsvalg>): void {
  const { [eventId]: _gammel, ...andre } = lesAlt()
  // Sist brukt står sist, så de eldste kan tas bort.
  const beholdt = Object.entries(andre).slice(-(MAKS - 1))
  skrivJson(NØKKEL, { ...Object.fromEntries(beholdt), [eventId]: valg })
}
