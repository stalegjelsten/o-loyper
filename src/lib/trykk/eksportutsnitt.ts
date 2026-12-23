/**
 * Hvor mye av kartet som er med i bildene ut av appen (Livelox, og løypene
 * til kartarkivet): arket en av utskriftene har, eller et utsnitt brukeren
 * har dratt ut i kartet selv. Et eget utsnitt er bare kartet, uten ramma og
 * layouten som hører til arket.
 *
 * Valget huskes på enheten for hvert arrangement, siden utsnittet står i
 * kartets millimeter.
 */
import { lesKartkropp, type Kartkropp } from '../kartkropp'
import { lesJson, skrivJson } from '../lagring'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import { delNøkkel, utgavenøkkel, type Utskriftsutgaver } from './utgaver'
import { papirvalg, standardvalg, utskriftsoppsett, type Utskriftsoppsett, type Utskriftsvalg } from './utskriftsvalg'

/** Et ark i Utskrift: «Alle poster» (tom nøkkel), en løype, eller en utgave av en av dem. */
export interface Eksportark {
  nøkkel: string
  navn: string
}

export interface Eksportutsnitt {
  /** Nøkkelen til arket kartet til Livelox følger, eller `eget`. */
  valgt: { ark: string } | 'eget'
  /** Utsnittet som er dratt ut i kartet, også når et ark er valgt. */
  eget: Kartkropp | null
}

export const STANDARD_UTSNITT: Eksportutsnitt = { valgt: { ark: '' }, eget: null }

/** Arkene å velge blant, i rekkefølgen løypene har. Uten variantene: løypa er oversikten over dem. */
export function eksportark(event: EventData, utgaver: Utskriftsutgaver | undefined): Eksportark[] {
  const ut: Eksportark[] = []
  const brukt = new Set(event.controls.map((c) => c.id))
  const med = (nøkkel: string, navn: string) => {
    ut.push({ nøkkel, navn })
    for (const u of utgaver?.utgaver[nøkkel] ?? []) {
      ut.push({ nøkkel: utgavenøkkel(nøkkel, u.id), navn: `${navn} · ${u.navn}` })
    }
  }
  med('', 'Alle poster')
  for (const l of event.courses) if (l.controlIds.some((id) => brukt.has(id))) med(l.id, l.name)
  return ut
}

/** Det som er husket for løypene, med arkene til utgavene lagt inn under sine egne nøkler. */
export function medUtgaveark(
  husket: Record<string, Utskriftsvalg> | undefined,
  utgaver: Utskriftsutgaver | undefined,
): Record<string, Utskriftsvalg> {
  const ut = { ...husket }
  for (const [basis, liste] of Object.entries(utgaver?.utgaver ?? {})) {
    for (const u of liste) ut[utgavenøkkel(basis, u.id)] = u.valg
  }
  return ut
}

/**
 * Arket slik det står i Utskrift: det som er husket, ellers standardarket. En
 * løype eller en utgave som er borte, gir arket til «Alle poster». Null når
 * det ikke er noe å legge arket rundt.
 */
export function eksportarkoppsett(
  event: EventData,
  paatrykk: Paatrykk,
  husket: Record<string, Utskriftsvalg> | undefined,
  ark = '',
): { valg: Utskriftsvalg; oppsett: Utskriftsoppsett } | null {
  const ønsket = delNøkkel(ark).basis || null
  const finnes = ønsket === null || event.courses.some((l) => l.id === ønsket)
  const løypeId = finnes ? ønsket : null
  const h = husket?.[finnes ? ark : '']
  const gyldig = h && papirvalg(event, løypeId).includes(h.papir) ? h : undefined
  const valg: Utskriftsvalg = { ...(gyldig ?? standardvalg(event, løypeId, paatrykk)), løypeId }
  delete valg.variant
  delete valg.del
  delete valg.felt
  try {
    return { valg, oppsett: utskriftsoppsett(event, valg, paatrykk) }
  } catch {
    return null
  }
}

const LAGER = (id: string) => `eksport.utsnitt.${id}`

export function lesEksportutsnitt(id: string): Eksportutsnitt {
  const v = lesJson<{ valgt?: unknown; eget?: unknown }>(LAGER(id))
  if (!v || typeof v !== 'object') return STANDARD_UTSNITT
  let eget: Kartkropp | null = null
  try {
    eget = lesKartkropp(v.eget)
  } catch {
    // Et ødelagt utsnitt er som ingen.
  }
  const ark = (v.valgt as { ark?: unknown } | undefined)?.ark
  return { valgt: v.valgt === 'eget' && eget ? 'eget' : { ark: typeof ark === 'string' ? ark : '' }, eget }
}

export function lagreEksportutsnitt(id: string, valg: Eksportutsnitt): void {
  skrivJson(LAGER(id), valg)
}
