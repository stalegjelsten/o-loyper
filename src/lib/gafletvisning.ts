/**
 * Den gaflede løypa slik Poster og Spor viser den: alle gaflingene samlet.
 * `Course.controlIds` er bare den første, så den som satte ut postene etter
 * den, ville gått forbi postene i de andre greinene, og i avspillingen løp de
 * andre til poster som ikke sto i kartet.
 *
 * Følger avspillingen én løper, eller er et strekk valgt, står gaflingen det
 * gjelder fram, og resten av greinene svakt.
 */
import { type Avspillingsspor, type Avspillingsvalg, løypaTil } from './avspilling'
import { alleVarianter, alleVarianterVisning, finnVariant, harGafling, løypestruktur, type Strukturledd, variantLøype } from './gafling'
import { legNøkkel } from './legs'
import { delvisning, parIVisningen } from './loypedeler'
import type { Control, Course, EventData } from './types'

/** Postene og strekkene (`legNøkkel`) som står svakt i kartet. */
export interface Svakt {
  poster: ReadonlySet<string>
  strekk: ReadonlySet<string>
}

export interface Gafletvisning {
  /**
   * Alle postene i løypa, én gang hver, i rekkefølgen i løypa med greinene
   * etter hverandre. Gaflingen som står fram, kommer først.
   */
  poster: Control[]
  strekkPar: { fromId: string; toId: string }[]
  /** Numrene ved postene: «3/7» når gaflingene har ulikt, men bare sitt eget for gaflingen som står fram. */
  sekvens: ReadonlyMap<string, readonly number[]>
  dragstarter: ReadonlyMap<string, string[]>
  /** Det som hører til de andre gaflingene, når én står fram. */
  svakt?: Svakt
}

/**
 * Gaflingen (variantkoden) som skal stå fram i `løype`: den strekket som er
 * valgt, hører til, ellers den løperen som følges, løp. `null` når ingen er
 * valgt, eller løperen løp en annen løype.
 */
export function framhevetGafling(
  løype: Pick<Course, 'id'>,
  valg: Pick<Avspillingsvalg, 'strekk' | 'følg'> | null,
  spor: readonly Pick<Avspillingsspor, 'id' | 'passeringer'>[],
): string | null {
  if (!valg) return null
  const { strekk, følg } = valg
  const treff = strekk
    ? spor.find((s) => s.passeringer && løypaTil(s.passeringer) === strekk.løype)
    : følg
      ? spor.find((s) => s.id === følg)
      : undefined
  const p = treff?.passeringer
  return p?.løype === løype.id ? (p.gafling ?? null) : null
}

/** Postene i strukturen, én gang hver: greinene i en gafling etter hverandre, og så der de møtes. */
function postrekkefølge(ledd: readonly Strukturledd[], ut = new Set<string>()): Set<string> {
  for (const l of ledd) {
    if (l.slag === 'post') ut.add(l.postId)
    else for (const g of l.greiner) postrekkefølge(g.innhold, ut)
  }
  return ut
}

/**
 * Løypa med alle gaflingene, og gaflingen med koden `kode` framhevet. `null`
 * når løypa ikke er gaflet: da er den som den står i løypefila.
 */
export function gafletVisning(event: EventData, løype: Course, kode: string | null = null): Gafletvisning | null {
  if (!harGafling(løype)) return null
  const alle = alleVarianterVisning(event, løype)
  const perId = new Map(alle.poster.map((c) => [c.id, c]))
  const poster = [...postrekkefølge(løypestruktur(løype))].flatMap((id) => perId.get(id) ?? [])
  if (!finnVariant(event, løype, kode)) {
    return { poster, strekkPar: alle.strekkPar, sekvens: alle.sekvens, dragstarter: alle.dragstarter }
  }
  const egen = delvisning(event, variantLøype(event, løype, kode), null)
  const egne = new Map(egen.poster.map((c) => [c.id, c]))
  const egneStrekk = new Set(egen.poster.slice(1).map((c, i) => legNøkkel(egen.poster[i]!.id, c.id)))
  const nøkkel = (s: { fromId: string; toId: string }) => legNøkkel(s.fromId, s.toId)
  // Det som står fram, kommer først: trekanten i starten peker mot den neste
  // posten i lista, og der to strekk krysser, er det det seneste som kuttes.
  return {
    poster: [...egne.values(), ...poster.filter((c) => !egne.has(c.id))],
    strekkPar: [
      ...alle.strekkPar.filter((s) => egneStrekk.has(nøkkel(s))),
      ...alle.strekkPar.filter((s) => !egneStrekk.has(nøkkel(s))),
    ],
    sekvens: new Map<string, readonly number[]>([...alle.sekvens, ...egen.sekvens]),
    dragstarter: new Map([...alle.dragstarter, ...egen.dragstarter]),
    svakt: {
      poster: new Set(poster.filter((c) => !egne.has(c.id)).map((c) => c.id)),
      strekk: new Set(alle.strekkPar.map(nøkkel).filter((n) => !egneStrekk.has(n))),
    },
  }
}

/**
 * Det av løypa som ikke hører til draget `nr` (fra 0) i en intervalløype, så
 * draget står fram i kartet: i gaflingen `kode`, eller i alle når den er
 * `null`. `undefined` når løypa ikke har draget.
 */
export function utenforDraget(event: EventData, løype: Course, nr: number, kode: string | null): Svakt | undefined {
  const koder = !harGafling(løype) ? [null] : kode ? [kode] : alleVarianter(event, løype).map((v) => v.kode)
  const poster = new Set<string>()
  const strekk = new Set<string>()
  for (const k of koder) {
    const del = delvisning(event, k === null ? løype : variantLøype(event, løype, k), [nr])
    if (!del.dragvalg) continue
    for (const c of del.poster) poster.add(c.id)
    for (const [a, b] of parIVisningen(del.poster, del.hopp)) strekk.add(legNøkkel(a.id, b.id))
  }
  if (poster.size === 0) return undefined
  const alle = gafletVisning(event, løype)
  const par = alle
    ? alle.strekkPar.map((s) => legNøkkel(s.fromId, s.toId))
    : løype.controlIds.slice(1).map((id, i) => legNøkkel(løype.controlIds[i]!, id))
  return {
    poster: new Set((alle?.poster.map((c) => c.id) ?? løype.controlIds).filter((id) => !poster.has(id))),
    strekk: new Set(par.filter((n) => !strekk.has(n))),
  }
}
