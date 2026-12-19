/**
 * Retten til å laste ned kartfilene til kart fra kartarkivet (`Bruker.kartfiler`).
 *
 * En administrator kan gi en bruker kartarkivet med bare bruk: brukeren kan
 * legge løyper på kartene og skrive ut PDF-er, men skal ikke få OCAD-fila. For
 * en slik bruker er en kartversjon fra kartarkivet (`MapRevision.arkivkart`,
 * også de som er laget av den i kartredigereren) **låst**:
 *
 * - Fila lagres ikke på enheten. Den holdes i minnet her (de siste
 *   `MAKS_I_MINNET`), og `db.getMap` henter den fra serveren igjen når den
 *   mangler: fra løpet når det er delt, ellers fra kartarkivet
 *   (`settKartfilhenter`, satt i App).
 * - Appen tilbyr den ikke: «Last ned» i Versjoner og råfilene i Eksport står
 *   ikke for den, og kartredigereren lager ingen ny kartversjon av den.
 *
 * Fila må likevel til nettleseren for at kartet skal kunne tegnes, så dette
 * stenger ikke for den som leter i nettleserens utviklerverktøy. Serveren
 * sender den uten filnavn og med `no-store`, så nettleseren ikke tar vare på
 * den heller.
 *
 * Retten kommer fra serveren (`Økt.kartfiler`), og huskes på enheten til
 * neste gang appen starter uten dekning. Uten at den er kjent, er den av.
 */
import { useSyncExternalStore } from 'react'
import type { Revision } from './revisions'

const NØKKEL = 'kartfiler'

/** Så mange låste kartfiler holdes i minnet. Et OCAD-kart er gjerne 10–20 MB. */
export const MAKS_I_MINNET = 3

let rett = lesHusket()
const lyttere = new Set<() => void>()

function lesHusket(): boolean {
  try {
    return globalThis.localStorage?.getItem(NØKKEL) === '1'
  } catch {
    return false
  }
}

/** Om den som bruker appen, kan laste ned kartfilene fra kartarkivet. */
export function harKartfilrett(): boolean {
  return rett
}

/** Setter retten slik serveren oppga den. */
export function settKartfilrett(ny: boolean) {
  try {
    globalThis.localStorage?.setItem(NØKKEL, ny ? '1' : '0')
  } catch {
    // Privat modus: retten gjelder til appen lukkes.
  }
  if (ny === rett) return
  rett = ny
  for (const lytt of lyttere) lytt()
}

/** Retten, for en komponent som skal tegnes på nytt når den endres. */
export function useKartfilrett(): boolean {
  return useSyncExternalStore(
    (lytt) => {
      lyttere.add(lytt)
      return () => lyttere.delete(lytt)
    },
    () => rett,
  )
}

/** Om versjonen er et kart fra kartarkivet, uansett hvem som spør. */
export function erArkivkart(rev: Pick<Revision, 'kind'> & { arkivkart?: string }): boolean {
  return rev.kind === 'kart' && Boolean(rev.arkivkart)
}

/**
 * Om fila til versjonen er låst for den som bruker appen: et kart fra
 * kartarkivet, uten retten til å laste det ned.
 */
export function erLåst(
  rev: Pick<Revision, 'kind'> & { arkivkart?: string; låst?: true },
  medRett = rett,
): boolean {
  return erArkivkart(rev) && (!medRett || rev.låst === true)
}

/** Id-ene til versjonene som er låst, se `erLåst`. */
export function låsteVersjoner(
  revisjoner: readonly Revision[],
  medRett = rett,
): Set<string> {
  return new Set(revisjoner.filter((r) => erLåst(r, medRett)).map((r) => r.id))
}

// --- Fila i minnet -----------------------------------------------------------

export interface Minnefil {
  id: string
  name: string
  buffer: ArrayBuffer
}

const iMinnet = new Map<string, Minnefil>()

/** Legger fila i minnet, og slipper den eldste når det er for mange. */
export function leggIMinnet(fil: Minnefil) {
  iMinnet.delete(fil.id)
  iMinnet.set(fil.id, fil)
  while (iMinnet.size > MAKS_I_MINNET) iMinnet.delete(iMinnet.keys().next().value!)
}

/**
 * Fila fra minnet, som en kopi: den som leser, kan overføre bufferet til en
 * arbeider, slik den kan med det IndexedDB gir.
 */
export function fraMinnet(id: string): Minnefil | undefined {
  const fil = iMinnet.get(id)
  if (!fil) return undefined
  // Den sist brukte står sist, og slippes sist.
  iMinnet.delete(id)
  iMinnet.set(id, fil)
  return { ...fil, buffer: fil.buffer.slice(0) }
}

export function iMinnetHar(id: string): boolean {
  return iMinnet.has(id)
}

export function glemIMinnet(id: string) {
  iMinnet.delete(id)
}

/** Alle filene i minnet, til de kan lagres på enheten når retten kommer. */
export function alleIMinnet(): Minnefil[] {
  return [...iMinnet.values()]
}

// --- Henting fra serveren ----------------------------------------------------

/**
 * Henter fila til en låst versjon fra serveren. `kode` er delingsnøkkelen til
 * løpet når det er delt. Gir `undefined` når fila ikke kan hentes noe sted.
 */
export type Kartfilhenter = (
  rev: Revision,
  kode: string | undefined,
) => Promise<ArrayBuffer | undefined>

let henter: Kartfilhenter | null = null
const underveis = new Map<string, Promise<ArrayBuffer | undefined>>()

export function settKartfilhenter(ny: Kartfilhenter | null) {
  henter = ny
}

/** Henter fila én gang, også når mange spør samtidig (kartet, mørket, utskriften). */
export function hentFraServeren(
  rev: Revision,
  kode: string | undefined,
): Promise<ArrayBuffer | undefined> {
  const pågår = underveis.get(rev.id)
  if (pågår) return pågår
  if (!henter) return Promise.resolve(undefined)
  const p = henter(rev, kode).finally(() => underveis.delete(rev.id))
  underveis.set(rev.id, p)
  return p
}

/** Feilmeldingen når en låst kartfil ikke kunne hentes. */
export const LÅST_UTEN_NETT =
  'Kartet er fra kartarkivet, og lagres ikke på enheten. Koble til nettet, så hentes det fra tjenesten.'
