/**
 * Det klokka trenger som serveren ikke kan regne ut selv.
 *
 * En Garmin-klokke som skal vise vei til postene, må ha dem som bredde- og
 * lengdegrad. Løypefila har dem i kartmillimeter, og veien derfra til WGS84
 * går gjennom georefereringen — som bare finnes på enheten: den leses ut av
 * kartfila eller måles inn i felt, og serveren har hverken kartprojeksjoner
 * eller noen avhengigheter å regne dem med (se `Dockerfile`).
 *
 * Telefonen som kobler klokka, regner derfor ut posisjonene og laster dem opp
 * som et «klokkeoppsett». Serveren legger på det som lever — status og rettede
 * koder — hver gang klokka spør, se `server/src/klokke.ts`.
 *
 * Trinnene følger med av samme grunn: hvilke trinn arrangementet bruker, står i
 * enhetens egen base, og uten dem ville en utsetting fra klokka ført opp trinn
 * laget har slått av.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */
import { posisjon } from './control.ts'
import { ALLE_STATUSER } from './status.ts'
import type { Control, ControlState, ControlStatus } from './types.ts'

/** Én post, der den står nå. */
export interface Klokkepunkt {
  id: string
  lat: number
  lon: number
}

export interface Klokkeoppsett {
  /** Trinnene arrangementet bruker, se `aktiveSteg` i lib/status.ts. */
  steg: ControlState[]
  punkter: Klokkepunkt[]
}

/** Flere poster enn noe løp har. Et tak, så en kropp ikke kan vokse fritt. */
const MAKS_PUNKTER = 2000

/**
 * Sju desimaler er om lag en centimeter. Mer er støy fra flyttallene, og gjør
 * bare at to utregninger av samme post ser forskjellige ut.
 */
const rund = (grader: number) => Math.round(grader * 1e7) / 1e7

/**
 * Posisjonene til postene, slik de står nå.
 *
 * Ringer som er dratt på plass i felt, følger med: klokka skal lede dit posten
 * faktisk skal henge, ikke dit løypefila trodde. `tilWgs84` er georefereringen,
 * gitt inn som en funksjon så modulen slipper å dra med seg kartprojeksjonene
 * — se `mmToWgs84` i lib/geo.ts.
 */
export function byggKlokkeoppsett(
  controls: Control[],
  statuses: Map<string, ControlStatus>,
  steg: ControlState[],
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
): Klokkeoppsett {
  const punkter: Klokkepunkt[] = []
  for (const control of controls) {
    const p = posisjon(control, statuses.get(control.id))
    const { lat, lon } = tilWgs84(p.x, p.y)
    if (!erBredde(lat) || !erLengde(lon)) continue
    punkter.push({ id: control.id, lat: rund(lat), lon: rund(lon) })
  }
  return { steg, punkter }
}

/** Oppsettet fra en kropp, eller `null` når det ikke er et oppsett. */
export function lesKlokkeoppsett(rå: unknown): Klokkeoppsett | null {
  if (!rå || typeof rå !== 'object') return null
  const { steg, punkter } = rå as { steg?: unknown; punkter?: unknown }
  if (!Array.isArray(steg) || !Array.isArray(punkter)) return null
  if (punkter.length > MAKS_PUNKTER) return null

  const lest: Klokkepunkt[] = []
  for (const p of punkter as unknown[]) {
    if (!p || typeof p !== 'object') return null
    const { id, lat, lon } = p as Record<string, unknown>
    if (typeof id !== 'string' || !id || id.length > 100) return null
    if (!erBredde(lat) || !erLengde(lon)) return null
    lest.push({ id, lat, lon })
  }
  return {
    steg: (steg as unknown[]).filter(erStatus),
    punkter: lest,
  }
}

/** Om en verdi er en av statusene en post kan ha. */
export function erStatus(verdi: unknown): verdi is ControlState {
  return (ALLE_STATUSER as unknown[]).includes(verdi)
}

function erBredde(verdi: unknown): verdi is number {
  return typeof verdi === 'number' && Number.isFinite(verdi) && Math.abs(verdi) <= 90
}

function erLengde(verdi: unknown): verdi is number {
  return typeof verdi === 'number' && Number.isFinite(verdi) && Math.abs(verdi) <= 180
}
