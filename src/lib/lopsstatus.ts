/**
 * Statuslinja på løpskortene på startsida: hvor langt utsettingen er kommet i
 * et løp som kommer, og om noe står igjen i skogen etter et løp som har vært.
 *
 * Kortet har plass til én ting, og hva som er viktigst, avhenger av når løpet
 * er. Før løpet er det utsettingen («18 av 32 satt ut»), etter at innhentingen
 * har begynt — og alltid etter løpsdagen — er det postene som står ute. Hele
 * stigen med sjekket, merket og prøveløpt hører til postlista.
 *
 * Tallene er fra statusene på enheten, så de er så ferske som sist løpet ble
 * åpnet og synket her. Ren modul, uten React.
 */
import { antallNådd, erUtsatt, tellStatuser } from './status.ts'
import type { ControlState, ControlStatus } from './types'

export interface Løpsstatus {
  /** Postene i løpet (`StoredEvent.controlCount`). */
  total: number
  /** Postene som har vært satt ut: står ute nå eller er hentet inn. */
  utsatt: number
  /** Postene som står i skogen nå, også de med problem som sto ute. */
  ute: number
  /** Postene som er hentet inn. */
  innhentet: number
  /** Postene med problem. */
  problem: number
  /** Om løpet bruker trinnet «Hentet inn». Uten det vet appen ikke hva som er hentet. */
  medInnhenting: boolean
}

/** Om posten står i skogen: satt ut og ikke hentet inn, også med problem. */
function står(s: Pick<ControlStatus, 'state' | 'førProblem'>): boolean {
  if (s.state === 'problem') return s.førProblem !== undefined && erUtsatt(s.førProblem)
  return erUtsatt(s.state)
}

/**
 * Teller statusene i et løp. `poster` er id-ene til postene i løypeversjonen
 * som gjelder, eller bare antallet når id-ene ikke er for hånden. `steg` er
 * trinnene løpet bruker (`aktiveSteg`).
 *
 * En post uten status er planlagt. Statuser for poster som ikke er i løypefila
 * lenger, ligger igjen — også under id-ene postene hadde før appen ga dem
 * `pp:` foran — og telles ikke når id-ene er gitt. Med bare antallet holdes
 * tallene innenfor det.
 */
export function løpsstatus(
  statuser: readonly Pick<ControlStatus, 'controlId' | 'state' | 'førProblem'>[],
  poster: number | readonly string[],
  steg: readonly ControlState[],
): Løpsstatus | null {
  const ider = typeof poster === 'number' ? null : new Set(poster)
  const total = typeof poster === 'number' ? poster : (ider?.size ?? 0)
  if (total <= 0) return null
  const unike = [
    ...new Map(
      statuser.filter((s) => !ider || ider.has(s.controlId)).map((s) => [s.controlId, s]),
    ).values(),
  ]
  const tall = tellStatuser(unike.map((s) => s.state))
  const maks = (n: number) => Math.min(n, total)
  return {
    total,
    utsatt: maks(antallNådd(tall, 'utsatt')),
    ute: maks(unike.filter(står).length),
    innhentet: maks(tall.innhentet),
    problem: maks(tall.problem),
    medInnhenting: steg.includes('innhentet'),
  }
}

export type Statustone = 'nøytral' | 'ok' | 'advarsel' | 'fare'

/** Det kortet viser: én setning, en tone og, mens det settes ut, en andel til linja. */
export interface Statuslinje {
  tekst: string
  tone: Statustone
  /** Andelen satt ut, mellom 0 og 1; bare mens utsettingen pågår. */
  andel?: number
  /** «2 med problem», når noen har det. */
  problem?: string
}

function poster(n: number): string {
  return n === 1 ? '1 post' : `${n} poster`
}

/** Hele dager fra `fra` til `til`, begge `ÅÅÅÅ-MM-DD`. */
function dagerMellom(fra: string, til: string): number | null {
  const a = Date.parse(`${fra}T00:00:00Z`)
  const b = Date.parse(`${til}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / 86_400_000)
}

/**
 * Linja på kortet til et løp, eller `null` når det ikke er noe å si (et løp
 * som har vært uten at noe ble satt ut, eller uten «Hentet inn» som trinn).
 *
 * `løpsdato` og `iDag` er `ÅÅÅÅ-MM-DD`; et løp uten dato regnes som kommende.
 */
export function statuslinje(
  status: Løpsstatus,
  løpsdato: string,
  iDag: string,
): Statuslinje | null {
  const dager = løpsdato ? dagerMellom(iDag, løpsdato) : null
  const vært = dager !== null && dager < 0
  const problem = status.problem > 0 ? `${status.problem} med problem` : undefined
  const medProblem = <T extends Statuslinje>(l: T): T => (problem ? { ...l, problem } : l)

  // Etter løpet, eller når innhentingen har begynt: det som står ute.
  if (status.medInnhenting && (vært || status.innhentet > 0)) {
    if (status.ute > 0) {
      return medProblem({
        tekst: `${poster(status.ute)} står ute`,
        tone: vært ? 'fare' : 'advarsel',
      })
    }
    if (status.utsatt > 0) return medProblem({ tekst: 'Alt hentet inn', tone: 'ok' })
  }
  if (vært) return problem ? { tekst: problem, tone: 'fare' } : null

  if (status.utsatt >= status.total) {
    return medProblem({ tekst: `Alle ${status.total} satt ut`, tone: 'ok' })
  }
  const snart = dager !== null && dager <= 1
  return medProblem({
    tekst:
      status.utsatt === 0
        ? 'Ingen poster satt ut ennå'
        : `${status.utsatt} av ${status.total} satt ut`,
    tone: snart ? 'advarsel' : 'nøytral',
    andel: status.utsatt / status.total,
  })
}
