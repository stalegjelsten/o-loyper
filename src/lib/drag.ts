/**
 * Dragene i en intervalløype: hvor de begynner og slutter, og hvor lange de er.
 *
 * Står for seg selv, uten resten av `loypedeler.ts`, så serveren også kan
 * regne dem (MCP, `server/src/mcp/loyper.ts`). Endelsene i importene står med
 * vilje: Node leser fila rett, og gjetter ikke på `.ts`.
 */
import { alleVarianter, lengdeFor } from './gafling.ts'
import { strekkmål } from './strekkmal.ts'
import type { Course, EventData } from './types.ts'

/** Et drag i en intervalløype. */
export interface Drag {
  /** Første og siste plass i `course.controlIds`. */
  fra: number
  til: number
  lengdeM: number
  /** Antall vanlige poster løperen tar i draget, med den det slutter på. */
  poster: number
}

/**
 * Dragene i en løype, delt der det er en start- og stopp-post, og ved
 * kartbytter. En løype uten start- og stopp-poster har ingen.
 */
export function dragILøypa(event: EventData, løype: Course): Drag[] {
  const plasser = (løype.kartbytter ?? []).filter((k) => k.drag).map((k) => k.plass)
  if (plasser.length === 0) return []
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const ider = løype.controlIds
  const mål = strekkmål(event, løype)
  const andre = (løype.kartbytter ?? []).filter((k) => !k.drag).map((k) => k.plass)
  const egne = ider.flatMap((id, i) => (perId.get(id)?.kind === 'map-exchange' ? [i] : []))
  const kanter = [...new Set([0, ...plasser, ...andre, ...egne, ider.length - 1])]
    .filter((p) => p >= 0 && p < ider.length)
    .sort((a, b) => a - b)
  return kanter.slice(1).map((til, i) => {
    const fra = kanter[i]!
    return {
      fra,
      til,
      lengdeM: lengdeFor(ider.slice(fra, til + 1), perId, event.mapScale, mål),
      poster: ider.slice(fra + 1, til + 1).filter((id) => perId.get(id)?.kind === 'normal').length,
    }
  })
}

/** Et drag i alle variantene av en løype: postene det går mellom, og fra det minste til det største. */
export interface Dragspenn {
  /** Post-id-ene draget begynner og slutter på; flere når variantene er ulike. */
  fra: string[]
  til: string[]
  poster: { min: number; maks: number }
  lengdeM: { min: number; maks: number }
}

/**
 * Dragene i løypa, slått sammen over variantene når den er gaflet: drag 1 i
 * alle, så drag 2. Med `variantKode` bare dragene i den varianten.
 */
export function dragoversikt(event: EventData, løype: Course, variantKode?: string | null): Dragspenn[] {
  const varianter = alleVarianter(event, løype).filter((v) => !variantKode || v.kode === variantKode)
  const løyper: Course[] =
    varianter.length > 0
      ? varianter.map((v) => ({ ...løype, controlIds: v.controlIds, kartbytter: v.kartbytter }))
      : [løype]
  const ut: Dragspenn[] = []
  for (const l of løyper) {
    dragILøypa(event, l).forEach((d, i) => {
      const fra = l.controlIds[d.fra]!
      const til = l.controlIds[d.til]!
      const s = ut[i]
      if (!s) {
        ut[i] = {
          fra: [fra],
          til: [til],
          poster: { min: d.poster, maks: d.poster },
          lengdeM: { min: d.lengdeM, maks: d.lengdeM },
        }
        return
      }
      if (!s.fra.includes(fra)) s.fra.push(fra)
      if (!s.til.includes(til)) s.til.push(til)
      s.poster = { min: Math.min(s.poster.min, d.poster), maks: Math.max(s.poster.maks, d.poster) }
      s.lengdeM = { min: Math.min(s.lengdeM.min, d.lengdeM), maks: Math.max(s.lengdeM.maks, d.lengdeM) }
    })
  }
  return ut
}

/** «2», eller «2–3» når variantene er ulike. */
const spenntekst = (min: string, maks: string) => (min === maks ? min : `${min}–${maks}`)

/** Lengden på et drag til skjermen: «0,45 km», eller «1,12–1,30 km» når variantene er ulike. */
export function draglengde(d: Dragspenn): string {
  const km = (m: number) => (m / 1000).toFixed(2).replace('.', ',')
  return `${spenntekst(km(d.lengdeM.min), km(d.lengdeM.maks))} km`
}

/** Antall poster i et drag: «3», eller «2–3». */
export const dragposter = (d: Dragspenn): string => spenntekst(String(d.poster.min), String(d.poster.maks))

/** Raden under en start- og stopp-post når den står med tekst: «Drag 2 · 1,2 km». */
export function dragtekst(drag: readonly Drag[], plass: number): string {
  const i = drag.findIndex((d) => d.fra === plass)
  if (i < 0) return 'Nytt drag'
  return `Drag ${i + 1} · ${(drag[i]!.lengdeM / 1000).toFixed(1).replace('.', ',')} km`
}
