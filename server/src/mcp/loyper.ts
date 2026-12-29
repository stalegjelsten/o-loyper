import { KIND_LABEL, spesialnumre, visningskode } from '../../../src/lib/control.ts'
import { dragoversikt } from '../../../src/lib/drag.ts'
import { erPoengløype, førsteNummer, poengForPost, poengsum } from '../../../src/lib/etikett.ts'
import {
  allePostIderILøype,
  alleVarianter,
  alleVarianterVisning,
  greinPerPost,
  harGafling,
  løypestruktur,
  type Strukturledd,
  variantantall,
} from '../../../src/lib/gafling.ts'
import { klyperI, parIRekken } from '../../../src/lib/klypeo.ts'
import { harDrag, løypetypeFor } from '../../../src/lib/loypetype.ts'
import { strekkmål } from '../../../src/lib/strekkmal.ts'
import type { Control, ControlStatus, Course, EventData } from '../../../src/lib/types.ts'

/**
 * Løypene slik en assistent får dem: kort nok til å leses, og uten å skjule at
 * en løype er gaflet, har drag eller gir poeng.
 *
 * Alt regnes med de samme hjelperne som appen, så lengdene, variantkodene og
 * dragene er de laget ser der.
 */

/** Så mange varianter listes med kode og lengde. Flere sier ingen noe. */
const MAKS_VARIANTER_UT = 40

/** Et tall, eller fra det minste til det største når det er ulikt. */
type Spenn = number | { min: number; maks: number }

export const spenn = (min: number, maks: number): Spenn => {
  const [a, b] = [Math.round(min), Math.round(maks)]
  return a === b ? a : { min: a, maks: b }
}

/**
 * Navnene postene har for folk, nøklet på id: koden, `S` og `M` for start og
 * mål (`S1`, `S2` når det er flere), ellers slaget. Er koden rettet i felt, er
 * det den som henger i skogen som gjelder, i alle verktøyene, så en post heter
 * det samme overalt.
 */
export function postnavnene(event: EventData, status: ReadonlyMap<string, ControlStatus>): Map<string, string> {
  const numre = spesialnumre(event.controls)
  const antall = (kind: Control['kind']) => event.controls.filter((c) => c.kind === kind).length
  const flere = { start: antall('start') > 1, finish: antall('finish') > 1 }
  return new Map(
    event.controls.map((c) => {
      const kode = visningskode(c, status.get(c.id))
      if (kode) return [c.id, kode]
      if (c.kind === 'start') return [c.id, flere.start ? `S${numre.get(c.id)}` : 'S']
      if (c.kind === 'finish') return [c.id, flere.finish ? `M${numre.get(c.id)}` : 'M']
      return [c.id, KIND_LABEL[c.kind]]
    }),
  )
}

/** Postene i en gaflet løype: det alle løper, med greinene der løypa deler seg. */
type Postrekke = (string | { gafling: Record<string, Postrekke> } | { sløyfer: Record<string, Postrekke> })[]

function postrekke(ledd: Strukturledd[], navn: (id: string) => string): Postrekke {
  return ledd.map((l) => {
    if (l.slag === 'post') return navn(l.postId)
    const greiner = Object.fromEntries(l.greiner.map((g) => [g.bokstav, postrekke(g.innhold, navn)]))
    return l.type === 'sløyfe' ? { sløyfer: greiner } : { gafling: greiner }
  })
}

/** Postene med kartbytte og kartvending, også i greinene. Dragene er ikke med. */
function kartbytter(l: Course, navn: (id: string) => string) {
  const steder = harGafling(l)
    ? (l.ledd ?? []).flatMap((d) => (d.kartbytte && !d.drag ? [{ id: d.postId, vending: d.vending }] : []))
    : (l.kartbytter ?? []).flatMap((k) => (k.drag ? [] : [{ id: l.controlIds[k.plass]!, vending: k.vending }]))
  const med = (vending: boolean) => [
    ...new Set(steder.filter((s) => Boolean(s.vending) === vending).map((s) => navn(s.id))),
  ]
  const [bytte, vending] = [med(false), med(true)]
  return {
    ...(bytte.length ? { kartbytte: bytte } : {}),
    ...(vending.length ? { kartvending: vending } : {}),
  }
}

/** Løypa, med postene under navnene de har i `navn` (`postnavnene`). */
export function løypeUt(event: EventData, l: Course, navn: (id: string) => string) {
  const type = løypetypeFor(l)
  const poengløype = erPoengløype(l)
  const varianter = harGafling(l) ? alleVarianter(event, l) : []
  const gaflet = varianter.length > 0
  const lengder = varianter.map((v) => v.lengdeM)
  const { mulige } = gaflet ? variantantall(l) : { mulige: 0 }
  const drag = harDrag(l) ? dragoversikt(event, l) : []
  const klyper = klyperI(l)
  return {
    navn: l.name,
    ...(type !== 'vanlig' ? { type } : {}),
    ...(poengløype
      ? {}
      : { lengdeM: gaflet ? spenn(Math.min(...lengder), Math.max(...lengder)) : Math.round(l.lengthM) }),
    ...(l.climbM ? { stigningM: Math.round(l.climbM) } : {}),
    ...(l.klasser?.length ? { klasser: l.klasser } : {}),
    ...(l.undertittel ? { undertittel: l.undertittel } : {}),
    poster: gaflet ? postrekke(løypestruktur(l), navn) : l.controlIds.map(navn),
    ...(gaflet
      ? {
          varianter: {
            antall: varianter.length,
            ...(mulige > varianter.length ? { avMulige: mulige } : {}),
            ...(varianter.length <= MAKS_VARIANTER_UT
              ? { lengdeM: Object.fromEntries(varianter.map((v) => [v.kode, v.lengdeM])) }
              : {}),
          },
        }
      : {}),
    ...(drag.length
      ? {
          drag: drag.map((d) => ({
            fra: d.fra.map(navn).join('/'),
            til: d.til.map(navn).join('/'),
            poster: spenn(d.poster.min, d.poster.maks),
            lengdeM: spenn(d.lengdeM.min, d.lengdeM.maks),
          })),
        }
      : {}),
    ...(poengløype
      ? {
          poeng: Object.fromEntries(
            [...new Set(l.controlIds)].flatMap((id) => {
              const p = poengForPost(l, id)
              return p === undefined ? [] : [[navn(id), p]]
            }),
          ),
          poengsum: poengsum(l, new Map(event.controls.map((c) => [c.id, c]))),
        }
      : {}),
    ...kartbytter(l, navn),
    ...(klyper.length
      ? {
          klyper: klyper.map((k) => ({
            post: navn(k.post),
            ekstrapost: navn(k.ekstra),
            ...(k.antall ? { antall: k.antall } : {}),
          })),
        }
      : {}),
  }
}

/** Løypene posten er med i, med nummeret og strekkene inn og ut. */
export function løypeneTil(event: EventData, postId: string, navn: (id: string) => string) {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  return event.courses.flatMap((l): Record<string, unknown>[] => {
    if (!allePostIderILøype(l).includes(postId)) return []
    if (erPoengløype(l)) return [{ løype: l.name, poeng: poengForPost(l, postId) ?? 0 }]

    const gaflet = harGafling(l)
    const visning = gaflet ? alleVarianterVisning(event, l) : null
    const par = visning?.strekkPar ?? parIRekken(l.controlIds)
    const numre = visning?.sekvens.get(postId) ?? (gaflet ? [] : numrene(l, postId, perId))
    const mål = strekkmål(event, l)
    const strekk = (fra: string, til: string, annen: string) => {
      const [a, b] = [perId.get(fra), perId.get(til)]
      return a && b ? [[navn(annen), Math.round((mål(a, b) * event.mapScale) / 1000)] as const] : []
    }
    const inn = Object.fromEntries(par.flatMap((p) => (p.toId === postId ? strekk(p.fromId, postId, p.fromId) : [])))
    const ut = Object.fromEntries(par.flatMap((p) => (p.fromId === postId ? strekk(postId, p.toId, p.toId) : [])))
    const grein = gaflet ? greinPerPost(l).get(postId) : undefined
    const dragene = harDrag(l) ? dragoversikt(event, l) : []
    const starter = dragene.flatMap((d, i) => (d.fra.includes(postId) ? [i + 1] : []))
    const klyper = klyperI(l)
    const ekstraEtter = klyper.filter((k) => k.ekstra === postId).map((k) => navn(k.post))
    const ekstra = klyper.filter((k) => k.post === postId).map((k) => navn(k.ekstra))
    return [
      {
        løype: l.name,
        ...(numre.length ? { nummer: numre } : {}),
        ...(grein ? { grein } : {}),
        ...(Object.keys(inn).length ? { fraM: inn } : {}),
        ...(Object.keys(ut).length ? { tilM: ut } : {}),
        ...(starter.length ? { starterDrag: starter } : {}),
        ...(ekstraEtter.length ? { klypepostEtter: ekstraEtter } : {}),
        ...(ekstra.length ? { klypepost: ekstra } : {}),
      },
    ]
  })
}

/** Numrene posten har på kartet i en løype uten gafling: flere når løypa er innom den igjen. */
function numrene(l: Course, postId: string, perId: ReadonlyMap<string, Control>): number[] {
  const ut: number[] = []
  let nr = førsteNummer(l) - 1
  for (const id of l.controlIds) {
    if (perId.get(id)?.kind !== 'normal') continue
    nr++
    if (id === postId) ut.push(nr)
  }
  return ut
}
