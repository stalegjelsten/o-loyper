/**
 * Den samme endringen på mange poster, og veien tilbake.
 *
 * På et stort løp er det sjelden én post som skal endres. En runde på tolv
 * poster er gjort, ni poster trenger bukk, fire skal ha to enheter. Her regnes
 * det ut hva hver post skal få, så postoversikten kan gjøre det i ett grep, og
 * så ett galt grep på åtti poster kan tas tilbake.
 *
 * **Bare postene som faktisk endres, er med.** Er tre av tolv alt satt ut,
 * skal ikke de tre få ny signatur og nytt tidspunkt av at noen satte resten.
 *
 * Rene funksjoner: selve skrivingen gjøres i App, der også køen til laget er.
 */
import { førUtført } from './annen'
import { ryddAvkryssinger, type Oppgave } from './oppgaver'
import { STATE_LABEL, STEG, oppgaveTekst } from './status'
import { gjøremålPå, harTagg, medOrdnet, medTagg, taggNøkkel, taggerPå } from './tagger'
import { medTildeling } from './tildeling'
import type { ControlState, ControlStatus } from './types'

export type Masseendring =
  | { slag: 'status'; state: ControlState }
  /** `ordnes`: taggen er noe som må ordnes, se `Taggføring.ordnes`. */
  | { slag: 'tagg'; navn: string; på: boolean; ordnes?: boolean }
  | { slag: 'ordnet'; navn: string; på: boolean }
  /** Uten navn frigis trinnet. */
  | { slag: 'tildel'; trinn: ControlState; navn?: string }
  | { slag: 'enheter'; antall: number }
  | { slag: 'stativ'; på: boolean }

/** Det som skal skrives på én post. */
export interface Postendring {
  controlId: string
  patch: Partial<ControlStatus>
}

export interface Endringsgrunnlag {
  statuses: ReadonlyMap<string, ControlStatus>
  steg: ControlState[]
  oppgaver: Oppgave[]
  signatur: string | undefined
  /** Tidspunktet, som ISO. */
  nå: string
}

/**
 * Feltene som følger med når en post tas til et nytt trinn.
 *
 * Alt i én endring, ikke hver for seg: to skrivinger etter hverandre leser
 * begge den samme gamle statusen, og den siste ville visket ut den første.
 */
export function statusendring(
  før: ControlStatus | undefined,
  state: ControlState,
  { steg, oppgaver, signatur, nå }: Omit<Endringsgrunnlag, 'statuses'>,
): Pick<ControlStatus, 'state' | 'utført' | 'avkrysset' | 'førProblem'> {
  return {
    state,
    // Hvem som tok posten hit. `by` på statusen kan ikke svare på det: den
    // skrives over av hver eneste endring, også av et rettet enhetstall.
    // Kontrollrunden hviler nettopp på det spørsmålet, se lib/annen.ts.
    utført: førUtført(før, state, steg, signatur, nå),
    // Et trinn som forlates, er ikke gjort lenger — og da skal ikke
    // kontrollørens hakk bli stående og si at batteriet var lest av.
    avkrysset: ryddAvkryssinger(før, state, oppgaver),
    // Trinnet posten sto på da den fikk et problem, så den kan tilbake dit når
    // det er ordnet. Se `trinnFørProblem` i lib/status.ts.
    førProblem:
      state !== 'problem'
        ? undefined
        : før?.state === 'problem'
          ? før.førProblem
          : (før?.state ?? 'planlagt'),
  }
}

/** Hva hver av postene skal få. Poster endringen ikke gjør noe med, er ikke med. */
export function masseendring(
  controlIds: Iterable<string>,
  endring: Masseendring,
  grunnlag: Endringsgrunnlag,
): Postendring[] {
  const ut: Postendring[] = []
  for (const controlId of controlIds) {
    const patch = patchFor(grunnlag.statuses.get(controlId), endring, grunnlag)
    if (patch) ut.push({ controlId, patch })
  }
  return ut
}

function patchFor(
  før: ControlStatus | undefined,
  endring: Masseendring,
  grunnlag: Endringsgrunnlag,
): Partial<ControlStatus> | null {
  const { signatur, nå } = grunnlag
  switch (endring.slag) {
    case 'status':
      if ((før?.state ?? 'planlagt') === endring.state) return null
      return statusendring(før, endring.state, grunnlag)
    case 'tagg':
      if (harTagg(taggerPå(før), endring.navn) === endring.på) return null
      return { tagger: medTagg(før, endring.navn, endring.på, signatur, nå, endring.ordnes) }
    case 'ordnet': {
      const [mål] = gjøremålPå(før, new Set([taggNøkkel(endring.navn)]))
      if (!mål || Boolean(mål.ordnet) === endring.på) return null
      return { tagger: medOrdnet(før, endring.navn, endring.på, signatur, nå) }
    }
    case 'tildel':
      if (før?.tildelt?.[endring.trinn] === endring.navn) return null
      return { tildelt: medTildeling(før, endring.trinn, endring.navn) }
    case 'enheter':
      if ((før?.enheter ?? 1) === endring.antall) return null
      return { enheter: endring.antall }
    case 'stativ':
      if ((før?.stativ ?? false) === endring.på) return null
      return { stativ: endring.på }
  }
}

/**
 * Postene som er kommet lenger enn trinnet, og som derfor ville blitt tatt
 * tilbake av å settes til det.
 *
 * «Satt ut» på hele lista er noe man gjør når utsettingen er ferdig. De fire
 * som alt er kontrollert, skal ikke miste kontrollen sin uten at noen har bedt
 * om det.
 */
export function kommetLenger(
  controlIds: Iterable<string>,
  state: ControlState,
  statuses: ReadonlyMap<string, ControlStatus>,
): string[] {
  const til = STEG.indexOf(state)
  if (til < 0) return []
  return [...controlIds].filter(
    (id) => STEG.indexOf(statuses.get(id)?.state ?? 'planlagt') > til,
  )
}

/** Kvitteringen: hva som ble gjort, og på hvor mange poster. */
export function kvittering(endring: Masseendring, endret: number, valgt: number): string {
  if (endret === 0) {
    return valgt === 1 ? 'Ingen endring: posten var slik fra før.' : 'Ingen endring: postene var slik fra før.'
  }
  const poster = endret === 1 ? '1 post' : `${endret} poster`
  const resten = valgt - endret
  const tillegg = resten > 0 ? ` (${resten} uendret)` : ''
  return `${hva(endring)}: ${poster}${tillegg}.`
}

function hva(endring: Masseendring): string {
  switch (endring.slag) {
    case 'status':
      return `Satt til «${STATE_LABEL[endring.state]}»`
    case 'tagg':
      return endring.på ? `Tagget «${endring.navn}»` : `Tok av «${endring.navn}»`
    case 'ordnet':
      return `«${endring.navn}» ${endring.på ? 'er ordnet' : 'er ikke ordnet'}`
    case 'tildel':
      return endring.navn
        ? `«${oppgaveTekst(endring.trinn)}» gitt til ${endring.navn}`
        : `«${oppgaveTekst(endring.trinn)}» er frigitt`
    case 'enheter':
      return endring.antall === 1 ? '1 stemplingsenhet' : `${endring.antall} stemplingsenheter`
    case 'stativ':
      return endring.på ? 'Med stativ eller fot' : 'Uten stativ eller fot'
  }
}

/** Postene slik de sto før en masseendring, og det endringen skrev. */
export type Angrepunkt = { controlId: string; før: ControlStatus | undefined; patch: Partial<ControlStatus> }[]

export function angrepunkt(
  endringer: Postendring[],
  statuses: ReadonlyMap<string, ControlStatus>,
): Angrepunkt {
  return endringer.map(({ controlId, patch }) => ({ controlId, før: statuses.get(controlId), patch }))
}

/** Feltene der hver oppføring lever sitt eget liv, som i lib/statusflett.ts. */
const OPPSLAG = ['tagger', 'tildelt', 'avkrysset'] as const

/**
 * Tar tilbake en masseendring.
 *
 * Bare det endringen selv skrev, og bare der det fortsatt står: har noen i
 * laget tatt en av postene videre i mellomtida, er det deres endring som
 * gjelder, og den skal ikke viskes ut av at jeg angrer min.
 */
export function angre(
  punkt: Angrepunkt,
  statuses: ReadonlyMap<string, ControlStatus>,
): Postendring[] {
  const ut: Postendring[] = []
  for (const { controlId, før, patch } of punkt) {
    const nå = statuses.get(controlId)
    const tilbake: Partial<ControlStatus> = {}

    // Trinnet, hvem som tok den dit og hakkene hører sammen.
    if (patch.state !== undefined) {
      if (nå?.state !== patch.state) continue
      Object.assign(tilbake, {
        state: før?.state ?? 'planlagt',
        utført: før?.utført,
        førProblem: før?.førProblem,
      })
    }
    if ('enheter' in patch && nå?.enheter === patch.enheter) tilbake.enheter = før?.enheter
    if ('stativ' in patch && nå?.stativ === patch.stativ) tilbake.stativ = før?.stativ

    for (const felt of OPPSLAG) {
      if (!(felt in patch)) continue
      const oppslag = angreOppslag(før?.[felt], patch[felt], nå?.[felt])
      if (oppslag) (tilbake as Record<string, unknown>)[felt] = oppslag.verdi
    }
    if (Object.keys(tilbake).length > 0) ut.push({ controlId, patch: tilbake })
  }
  return ut
}

/** Oppslaget med bare oppføringene endringen rørte, satt tilbake. Null når det ikke er noe å gjøre. */
function angreOppslag(
  før: object | undefined,
  etter: object | undefined,
  nå: object | undefined,
): { verdi: Record<string, unknown> | undefined } | null {
  const a = (før ?? {}) as Record<string, unknown>
  const b = (etter ?? {}) as Record<string, unknown>
  const neste = { ...(nå as Record<string, unknown> | undefined) }
  let rørt = false
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (likt(a[k], b[k]) || !likt(neste[k], b[k])) continue
    if (a[k] === undefined) delete neste[k]
    else neste[k] = a[k]
    rørt = true
  }
  return rørt ? { verdi: Object.keys(neste).length > 0 ? neste : undefined } : null
}

function likt(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
