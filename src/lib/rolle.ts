import { nesteSteg } from './status.ts'
import type { ControlState, ControlStatus } from './types.ts'

/**
 * Hva du gjør i laget: postutsetter, kontrollør, prøveløper …
 *
 * Rollen er det samme som tildelingen sier om én post, sagt om hele løpet på
 * én gang. «Jeg setter ut i dag» betyr at hver post som står klar til å settes
 * ut, er noe for deg — med mindre noen andre har fått akkurat den. Uten rollen
 * måtte hver eneste post vært tildelt for at lista skulle kunne vise «det du
 * skal gjøre», og det er nettopp det et lite løp ikke gidder.
 *
 * Rollen ligger på enheten sammen med navnet, se lib/user.ts. Den er ingen
 * tillatelse: en kontrollør kan fortsatt krysse av for utsetting, og appen
 * spør ikke om rollen før noe gjøres. Den filtrerer, akkurat som tildelingen.
 */
export type Rolle =
  | 'løypelegger'
  | 'merker'
  | 'postutsetter'
  | 'kontrollør'
  | 'prøveløper'
  | 'innhenter'

export interface Rolleinfo {
  id: Rolle
  navn: string
  /** Trinnene rollen gjør, i stigens rekkefølge. */
  trinn: ControlState[]
}

/**
 * Rollene, i den rekkefølgen arbeidet gjøres.
 *
 * Løypeleggeren sjekker postplassene: det er hen som har vært der først og
 * vet hva som skulle stå der. Kontrolløren tar begge kontrollene, for det er
 * samme slags runde — en annen enn den som gjorde arbeidet går og ser.
 */
export const ROLLER: Rolleinfo[] = [
  { id: 'løypelegger', navn: 'Løypelegger', trinn: ['sjekket'] },
  { id: 'merker', navn: 'Merker', trinn: ['merket'] },
  { id: 'postutsetter', navn: 'Postutsetter', trinn: ['utsatt'] },
  {
    id: 'kontrollør',
    navn: 'Kontrollør',
    trinn: ['merke-kontrollert', 'kontrollert'],
  },
  { id: 'prøveløper', navn: 'Prøveløper', trinn: ['prøveløpt'] },
  { id: 'innhenter', navn: 'Innhenter', trinn: ['innhentet'] },
]

const ROLLE_MAP = new Map(ROLLER.map((r) => [r.id, r]))

/** Rollen slik den står lagret, eller undefined når verdien ikke er en rolle. */
export function lesRolle(verdi: unknown): Rolle | undefined {
  return typeof verdi === 'string' && ROLLE_MAP.has(verdi as Rolle)
    ? (verdi as Rolle)
    : undefined
}

export function rolleinfo(rolle: Rolle | undefined): Rolleinfo | undefined {
  return rolle ? ROLLE_MAP.get(rolle) : undefined
}

export function rollenavn(rolle: Rolle | undefined): string | undefined {
  return rolleinfo(rolle)?.navn
}

/**
 * Trinnene rollen har i dette arrangementet.
 *
 * Et trinn arrangementet har slått av, kan ingen gjøre. En merker på et løp
 * uten merking har derfor ingenting å gjøre her — og lista skal ikke late som
 * noe annet.
 */
export function rolletrinn(
  rolle: Rolle | undefined,
  steg: ControlState[],
): ControlState[] {
  const info = rolleinfo(rolle)
  if (!info) return []
  return info.trinn.filter((s) => steg.includes(s))
}

/**
 * Om posten står klar for et trinn rollen din gjør.
 *
 * Bare postens **neste** trinn teller. Tildelingen viser også det som ligger
 * lenger fram, for den er et løfte om én bestemt post; rollen gjelder alle
 * postene, og en prøveløper som fikk se hver post som ennå ikke er satt ut,
 * ville fått hele løpet i lista si.
 *
 * Er trinnet gitt til en annen, er posten ikke din: tildelingen er det mer
 * presise av de to, og den vinner. Er det gitt til deg, er den det åpenbart.
 */
export function klarForRollen(
  status: ControlStatus | undefined,
  rolle: Rolle | undefined,
  steg: ControlState[],
  signatur: string | undefined,
): boolean {
  const mine = rolletrinn(rolle, steg)
  if (mine.length === 0) return false
  const neste = nesteSteg(status?.state ?? 'planlagt', steg)
  if (!neste || !mine.includes(neste)) return false
  const til = status?.tildelt?.[neste]
  return !til || til === signatur
}
