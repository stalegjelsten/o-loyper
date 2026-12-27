/**
 * Det veivalgsarbeideren får å regne på, bygget av løypa, og svaret satt sammen
 * igjen. Alt her er rene funksjoner; arbeidet er i veivalg.worker.ts.
 */
import { alleVarianter, harGafling } from './gafling'
import { banelengde, legNøkkel, legOppslag, projiser, utsnitt } from './legs'
import type { Strekkstigning } from './stigning'
import type { Strekkoppgave } from './veivalg.worker'
import { løypepar, postside, stigningsbane, type Stigningsvei, type Strekkvei } from './veivalg'
import type { Control, Course, EventData, Punkt } from './types'

/** Strekkene som skal regnes. Er en del av strekket merket, ligger den fast. */
export function veioppgaver(event: EventData, løype: Course, strekk: readonly Strekkvei[]): Strekkoppgave[] {
  const legs = legOppslag(event.legs ?? [], løype.id)
  const ende = (c: Control) => {
    const side = postside(c)
    return { punkt: { x: c.x, y: c.y }, ...(side ? { side } : {}) }
  }
  return strekk
    .filter((s) => !s.merket)
    .map(({ fra, til }) => {
      const oppgave: Strekkoppgave = { id: legNøkkel(fra.id, til.id), fra: ende(fra), til: ende(til) }
      const leg = legs.get(oppgave.id)
      if (!leg?.merkeSkille || (leg.merking !== 'første-del' && leg.merking !== 'siste-del')) return oppgave
      const bane = [oppgave.fra.punkt, ...leg.bends, oppgave.til.punkt]
      const { langs } = projiser(bane, leg.merkeSkille)
      return {
        ...oppgave,
        merket:
          leg.merking === 'første-del'
            ? { ende: 'fra' as const, bane: utsnitt(bane, 0, langs) }
            : { ende: 'til' as const, bane: utsnitt(bane, langs, banelengde(bane)) },
      }
    })
}

/** Banene stigningen regnes langs, og hvilke av dem hver variant går, i rekkefølge. */
export interface Stigningsoppsett {
  par: { fra: Control; til: Control; bane: Punkt[]; langs: Stigningsvei }[]
  rekker: number[][]
}

export function stigningsoppsett(
  event: EventData,
  løype: Course,
  regnet?: (fra: Control, til: Control) => Punkt[] | null | undefined,
): Stigningsoppsett {
  const bane = stigningsbane(event, løype, regnet)
  const par = løypepar(event, løype).map(([fra, til]) => ({ fra, til, ...bane(fra, til) }))
  const plass = new Map(par.map((p, i) => [legNøkkel(p.fra.id, p.til.id), i]))
  const rekker = (harGafling(løype) ? alleVarianter(event, løype).map((v) => v.controlIds) : [løype.controlIds]).map((ider) =>
    ider.slice(1).flatMap((id, i) => plass.get(legNøkkel(ider[i]!, id)) ?? []),
  )
  return { par, rekker }
}

export interface Løypestigning {
  /** Stigningen i hele meter; i en gaflet løype midt mellom variantene. */
  m: number
  /** Den minste og største varianten, når de er ulike. */
  spenn?: { min: number; maks: number }
  strekk: { fraId: string; tilId: string; langs: Stigningsvei; lengdeM: number; opp: number; ned: number }[]
  /** Strekkene det er tegnet et veivalg på, eller som er merket, og hvor mange det er. */
  medVeivalg: number
  /** Merket for det den er regnet av (`stigningsgrunnlag`). */
  grunnlag: string
}

/** Svaret fra arbeideren, per strekk og for løypa. */
export function løypestigning(
  { par, rekker }: Stigningsoppsett,
  varianter: readonly Strekkstigning[][],
  målestokk: number,
  grunnlag: string,
): Løypestigning {
  const summer = varianter.map((v) => v.reduce((s, x) => s + x.opp, 0))
  const snitt = summer.length > 0 ? summer.reduce((a, b) => a + b, 0) / summer.length : 0
  const min = Math.round(Math.min(...summer))
  const maks = Math.round(Math.max(...summer))
  // Et strekk i flere varianter kan få litt ulik del av en bakke som går over posten.
  const perPar = par.map(() => ({ opp: 0, ned: 0, n: 0 }))
  rekker.forEach((rekke, v) =>
    rekke.forEach((i, k) => {
      const s = varianter[v]?.[k]
      if (!s) return
      perPar[i]!.opp += s.opp
      perPar[i]!.ned += s.ned
      perPar[i]!.n++
    }),
  )
  return {
    m: Math.round(snitt),
    ...(summer.length > 1 && min !== maks ? { spenn: { min, maks } } : {}),
    strekk: par.map((p, i) => ({
      fraId: p.fra.id,
      tilId: p.til.id,
      langs: p.langs,
      lengdeM: Math.round((banelengde(p.bane) * målestokk) / 1000),
      opp: Math.round(perPar[i]!.opp / Math.max(1, perPar[i]!.n)),
      ned: Math.round(perPar[i]!.ned / Math.max(1, perPar[i]!.n)),
    })),
    medVeivalg: par.filter((p) => p.langs === 'beste' || p.langs === 'merket').length,
    grunnlag,
  }
}
