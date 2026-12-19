import {
  clearOutbox,
  countOutbox,
  getGeorefMedSynk,
  getOutbox,
  merkGeorefSendt,
  mergeRemoteAnnotations,
  mergeRemoteOppgaver,
  mergeRemoteStatuses,
  merkVedleggsfilSendt,
  settDeltGeoref,
  usendteVedleggsfiler,
} from './db'
import { velgGeorefsynk, type DeltGeoref } from './georefsynk'
import type { OutboxItem } from './db'
import type { Annotation } from './annotations'
import type { Oppgave } from './oppgaver'
import * as server from './server'
import type { ServerConfig } from './server'
import type { ControlStatus } from './types'

/**
 * Kobling mot en delt tjeneste.
 *
 * Alt arbeid i appen går mot IndexedDB først, slik at den virker uten dekning
 * i skogen. Denne adapteren er kun broen ut til de andre i laget, og holdes
 * bevisst liten så backend-valget kan endres uten at resten av appen berøres.
 */
export interface SyncAdapter {
  readonly id: string
  readonly label: string
  /** Henter alle kjente statuser for arrangementet. */
  pull(shareCode: string): Promise<ControlStatus[]>
  /** Sender lokale endringer. Skal være idempotent. Utelatt når enheten bare leser. */
  push?(shareCode: string, statuses: ControlStatus[]): Promise<void>
  /**
   * Kommentarer i kartet. Utelatt av backender som ikke støtter dem, slik at en
   * backend som bare kan status fortsatt kan brukes til det.
   */
  pullAnnotations?(shareCode: string): Promise<Annotation[]>
  pushAnnotations?(shareCode: string, annotations: Annotation[]): Promise<void>
  /**
   * Oppgavene laget gir hverandre, se lib/oppgaver.ts. Utelatt av backender som
   * ikke har dem, på samme vis som kommentarene over.
   */
  pullOppgaver?(shareCode: string): Promise<Oppgave[]>
  pushOppgaver?(shareCode: string, oppgaver: Oppgave[]): Promise<void>
  /**
   * Den gjeldende georefereringen, se lib/georefsynk.ts. `pushGeoref` svarer
   * med den som gjelder etter sendingen.
   */
  /** Fila til et bilde eller lydklipp på en kommentar, se lib/vedlegg.ts. */
  pushVedlegg?(shareCode: string, id: string, fil: Blob): Promise<void>
  pullGeoref?(shareCode: string): Promise<DeltGeoref | null>
  pushGeoref?(shareCode: string, delt: DeltGeoref): Promise<DeltGeoref>
}

/**
 * Vår egen server. Se server/ og Dockerfile.
 *
 * Dette er valget for den som hoster selv, og den eneste backenden som tar
 * kommentarer og versjoner i tillegg til status.
 */
export function serverAdapter(config: ServerConfig): SyncAdapter {
  return {
    id: 'server',
    label: 'Egen server',
    pull: (kode) => server.hentStatuser(config, kode),
    push: async (kode, statuser) => {
      await server.sendStatuser(config, kode, statuser)
    },
    pullAnnotations: (kode) => server.hentAnnotasjoner(config, kode),
    pushAnnotations: async (kode, annotasjoner) => {
      await server.sendAnnotasjoner(config, kode, annotasjoner)
    },
    pullOppgaver: (kode) => server.hentOppgaver(config, kode),
    pushOppgaver: async (kode, oppgaver) => {
      await server.sendOppgaver(config, kode, oppgaver)
    },
    pushVedlegg: (kode, id, fil) => server.sendVedlegg(config, kode, id, fil),
    pullGeoref: (kode) => server.hentGeoref(config, kode),
    pushGeoref: (kode, delt) => server.sendGeoref(config, kode, delt),
  }
}

export type SyncPhase = 'av' | 'klar' | 'synker' | 'feil'

export interface SyncState {
  phase: SyncPhase
  /** Endringer som venter på å bli delt. */
  pending: number
  lastSync?: string
  message?: string
}

export interface SyncResult {
  pushed: number
  merged: number
  pushedAnnotations: number
  mergedAnnotations: number
  pushedOppgaver: number
  mergedOppgaver: number
  /** Om en annen enhets georeferering er tatt i bruk her. */
  georefEndret: boolean
}

/**
 * Kjører én synkronisering: sender det som ligger i kø, og henter inn
 * endringer fra andre.
 *
 * Køen tømmes først etter at sendingen har gått gjennom, slik at ingenting
 * går tapt om nettet forsvinner midt i — verre enn å sende noe to ganger,
 * som serveren uansett håndterer.
 */
export async function syncNow(
  adapter: SyncAdapter,
  eventId: string,
  shareCode: string,
): Promise<SyncResult> {
  // Filene først, så de er på plass når kommentaren som viser til dem kommer
  // fram hos de andre.
  if (adapter.pushVedlegg) await sendVedleggsfiler(adapter, eventId, shareCode)

  const køet = await getOutbox(eventId)

  const statuser = sisteStatusPerPost(køet)
  const annotasjoner = sisteAnnotasjonPerId(køet)
  const oppgaver = sisteOppgavePerId(køet)

  // Kan ikke backenden ta status, kommentarer eller oppgaver, blir de stående i kø
  // framfor å forkastes: får brukeren tilgang eller bytter tjeneste senere, skal de fortsatt komme fram.
  const kanStatus = Boolean(adapter.push)
  const kanKommentarer = Boolean(adapter.pushAnnotations)
  const kanOppgaver = Boolean(adapter.pushOppgaver)

  const sendinger: Promise<void>[] = []
  if (kanStatus && statuser.length > 0) sendinger.push(adapter.push!(shareCode, statuser))
  if (kanKommentarer && annotasjoner.length > 0) {
    sendinger.push(adapter.pushAnnotations!(shareCode, annotasjoner))
  }
  if (kanOppgaver && oppgaver.length > 0) {
    sendinger.push(adapter.pushOppgaver!(shareCode, oppgaver))
  }
  if (sendinger.length > 0) await Promise.all(sendinger)

  const åSlette = køet
    .filter((q) =>
      q.annotation ? kanKommentarer : q.oppgave ? kanOppgaver : kanStatus,
    )
    .map((q) => q.id)
    .filter((id): id is number => id !== undefined)
  if (åSlette.length > 0) await clearOutbox(åSlette)

  // Hent status, kommentarer og oppgaver parallelt for lavere ventetid over mobilnett.
  const [fjerne, fjerneKommentarer, fjerneOppgaver] = await Promise.all([
    adapter.pull(shareCode),
    adapter.pullAnnotations ? adapter.pullAnnotations(shareCode) : Promise.resolve([]),
    adapter.pullOppgaver ? adapter.pullOppgaver(shareCode) : Promise.resolve([]),
  ])

  const [merged, mergedAnnotations, mergedOppgaver] = await Promise.all([
    fjerne.length > 0 ? mergeRemoteStatuses(eventId, fjerne) : Promise.resolve(0),
    fjerneKommentarer.length > 0
      ? mergeRemoteAnnotations(eventId, fjerneKommentarer)
      : Promise.resolve(0),
    fjerneOppgaver.length > 0
      ? mergeRemoteOppgaver(eventId, fjerneOppgaver)
      : Promise.resolve(0),
  ])

  const georefEndret = adapter.pullGeoref
    ? await synkGeoref(adapter, eventId, shareCode)
    : false

  return {
    pushed: statuser.length,
    merged,
    pushedAnnotations: kanKommentarer ? annotasjoner.length : 0,
    mergedAnnotations,
    pushedOppgaver: kanOppgaver ? oppgaver.length : 0,
    mergedOppgaver,
    georefEndret,
  }
}

/**
 * Sender filene til vedleggene som er tatt her og ikke sendt ennå.
 *
 * En fil som blir avvist (for stor, feil type) skal ikke stoppe resten av
 * synken; den blir liggende og prøves igjen neste gang. Uten dekning feiler
 * synken uansett på kallene etter.
 */
async function sendVedleggsfiler(
  adapter: SyncAdapter,
  eventId: string,
  shareCode: string,
): Promise<void> {
  for (const fil of await usendteVedleggsfiler(eventId)) {
    try {
      await adapter.pushVedlegg!(shareCode, fil.id, fil.blob)
      await merkVedleggsfilSendt(fil.id)
    } catch (feil) {
      console.warn('[synk] vedlegget ble ikke sendt', fil.id, feil)
    }
  }
}

/**
 * Sender georefereringen som er laget her, eller tar i bruk den en annen enhet
 * har lagret senere. Gir `true` når den lokale er byttet ut.
 */
async function synkGeoref(
  adapter: SyncAdapter,
  eventId: string,
  shareCode: string,
): Promise<boolean> {
  const [{ georef: lokal, synk }, fjern] = await Promise.all([
    getGeorefMedSynk(eventId),
    adapter.pullGeoref!(shareCode),
  ])
  const valg = velgGeorefsynk(synk, Boolean(lokal), fjern, new Date().toISOString())
  if (valg.t === 'send') {
    if (!adapter.pushGeoref) return false
    const gjeldende = await adapter.pushGeoref(shareCode, {
      georef: lokal ?? null,
      at: valg.at,
    })
    await merkGeorefSendt(eventId, valg.at)
    // Serveren tar bare imot den nyeste. Var en annen enhet først med en
    // nyere, er det den som gjelder.
    if (gjeldende.at === valg.at) {
      // En rad fra før delingen har ingen `endret` å merke; nå får den det.
      if (!synk) await settDeltGeoref(eventId, gjeldende)
      return false
    }
    await settDeltGeoref(eventId, gjeldende)
    return true
  }
  if (valg.t === 'hent') {
    await settDeltGeoref(eventId, valg.delt)
    return true
  }
  return false
}

/** Bare siste endring per post trenger å sendes. */
function sisteStatusPerPost(køet: OutboxItem[]): ControlStatus[] {
  const nyeste = new Map<string, ControlStatus>()
  for (const item of køet) {
    const status = item.status
    if (!status) continue
    const eksisterende = nyeste.get(status.controlId)
    if (!eksisterende || (status.at ?? '') >= (eksisterende.at ?? '')) {
      nyeste.set(status.controlId, status)
    }
  }
  return [...nyeste.values()]
}

/**
 * Bare siste utgave per kommentar trenger å sendes.
 *
 * Svarene er samlet opp lokalt underveis, så den siste utgaven inneholder alle
 * de tidligere — og serveren fletter uansett svar framfor å velge mellom dem.
 */
function sisteAnnotasjonPerId(køet: OutboxItem[]): Annotation[] {
  const nyeste = new Map<string, Annotation>()
  for (const item of køet) {
    const annotasjon = item.annotation
    if (!annotasjon) continue
    const eksisterende = nyeste.get(annotasjon.id)
    if (!eksisterende || annotasjon.at >= eksisterende.at) {
      nyeste.set(annotasjon.id, annotasjon)
    }
  }
  return [...nyeste.values()]
}

/**
 * Bare siste utgave per oppgave trenger å sendes.
 *
 * En oppgave som er skrevet om tre ganger før dekningen kom tilbake, er én
 * oppgave med én gjeldende tekst — de to mellomutgavene er ingen i laget tjent
 * med å se.
 */
function sisteOppgavePerId(køet: OutboxItem[]): Oppgave[] {
  const nyeste = new Map<string, Oppgave>()
  for (const item of køet) {
    const oppgave = item.oppgave
    if (!oppgave) continue
    const eksisterende = nyeste.get(oppgave.id)
    if (!eksisterende || oppgave.at >= eksisterende.at) {
      nyeste.set(oppgave.id, oppgave)
    }
  }
  return [...nyeste.values()]
}

/** Antall endringer som venter på å bli delt. */
export async function pendingCount(eventId: string): Promise<number> {
  const [køAntall, filer] = await Promise.all([
    countOutbox(eventId),
    usendteVedleggsfiler(eventId),
  ])
  return køAntall + filer.length
}
