/**
 * Utgaver og utskriftsinnstillinger: det som lar den samme løypa skrives ut
 * på flere måter — i 1:10 000 med vanlige streker til noen, og i 1:7 500 med
 * tynnere streker til andre — uten å stille alt inn på nytt hver gang.
 *
 * To ting holdes fra hverandre, etter hvem de hører til:
 *
 * - En **utgave** hører til løypa (varianten, delen): et ark til, med sin
 *   egen målestokk, størrelse og plassering. Hovedutgaven er arket som står
 *   i løypefila og det som huskes ved siden av; utgavene her kommer i
 *   tillegg, står i løypelista under løypa, og krysses av hver for seg — så
 *   flere utgaver av samme løype kan skrives ut i samme PDF. En utgave rører
 *   verken løypefila eller påtrykket på arrangementet.
 * - **Utskriftsinnstillinger** er trykket (lilla, strektykkelse, kartinnhold,
 *   maskering, dreining) og kartpåtrykket under et navn. De lagres bare når
 *   brukeren ber om det, og brukes enten for alle løypene («Bruk») eller av
 *   en enkelt utgave, som da tegnes med dem uten at noe annet endres.
 *
 * Trykket som gjelder alle løypene akkurat nå, huskes for seg (`trykk`), så
 * det står likt neste gang arrangementet åpnes.
 *
 * Utgavene og innstillingene deles med laget gjennom serveren
 * (`delteUtgaver`, `medDelte`, delteUtgaver.ts); `trykk` og `aktiv` er
 * arbeidet på enheten, og blir der.
 */
import { rensLøypefarge } from '../loypefarge'
import type { Paatrykk } from '../kartnorm'
import { dragnavn } from '../loypedeler'
import type { EventData } from '../types'
import { rensKartform } from './dreining'
import { rensKartfilter } from './kartfilter'
import { rensMaske } from './teknikkmaske'
import { rensSymboljustering } from './symboljustering'
import { rensNordlinjevalg } from './nordlinjevalg'
import {
  aktivProfil,
  sammePåtrykk,
  valgFraProfil,
  type Profilinnhold,
  type Profilpaatrykk,
  type Utskriftsprofiler,
} from './utskriftsprofil'
import type { Trykkvalg, Utskriftsvalg } from './utskriftsvalg'
import type { DelteUtgaver } from './delteUtgaver'

/** Trykket og kartpåtrykket under et navn. */
export interface Utskriftsinnstilling extends Trykkvalg {
  id: string
  navn: string
  /** Kartpåtrykket: symbolstørrelse, norm, strekbredde og luft ved ringen. */
  paatrykk?: Profilpaatrykk
}

/** Et ark til for en løype (variant, del). */
export interface Utgave {
  /** Felles for utgaver som er laget samlet for flere løyper. */
  id: string
  navn: string
  /** Arket, målestokken og plasseringen — og trykket, når utgaven har sitt eget. */
  valg: Utskriftsvalg
  /** Id-en til innstillingene utgaven tegnes med. Uten den gjelder det som gjelder alle. */
  innstilling?: string
}

/** Det arrangementet husker om utgaver og innstillinger (`StoredEvent.utskriftsutgaver`). */
export interface Utskriftsutgaver {
  /** Utgavene per løype, med samme nøkkel som utskriftsvalgene (`id`, `id@var`, `id#del`, `''`). */
  utgaver: Record<string, Utgave[]>
  innstillinger: Utskriftsinnstilling[]
  /** Innstillingene som sist ble brukt for alle løypene, eller lagret. */
  aktiv?: string
  /** Trykket som gjelder alle løypene nå. */
  trykk?: Trykkvalg
}

export const INGEN_UTGAVER: Utskriftsutgaver = { utgaver: {}, innstillinger: [] }

const SKILLE = '~'
const UTGAVE_ID = /^u[a-z0-9]+$/

/** Nøkkelen til en utgave av løypa med nøkkelen `basis`. */
export const utgavenøkkel = (basis: string, id: string) => `${basis}${SKILLE}${id}`

/** Løypas nøkkel og utgavens id, når nøkkelen gjelder en utgave. */
export function delNøkkel(n: string): { basis: string; utgave: string | null } {
  const i = n.lastIndexOf(SKILLE)
  if (i < 0 || !UTGAVE_ID.test(n.slice(i + 1))) return { basis: n, utgave: null }
  return { basis: n.slice(0, i), utgave: n.slice(i + 1) }
}

export const nyUtgaveId = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Utgaven nøkkelen gjelder, om noen. */
export function utgaveFor(alle: Utskriftsutgaver, n: string): Utgave | null {
  const { basis, utgave } = delNøkkel(n)
  if (!utgave) return null
  return alle.utgaver[basis]?.find((u) => u.id === utgave) ?? null
}

/** Alle nøklene: hver løype fulgt av utgavene sine. */
export function medUtgavenøkler(basisnøkler: string[], alle: Utskriftsutgaver): string[] {
  return basisnøkler.flatMap((n) => [n, ...(alle.utgaver[n] ?? []).map((u) => utgavenøkkel(n, u.id))])
}

/** Et navn som ikke er i bruk blant løypas utgaver: «1:7 500», «1:7 500 (2)» … */
export function ledigUtgavenavn(ønsket: string, utgaver: Utgave[], unntatt?: string): string {
  const grunn = ønsket.trim() || 'Utgave'
  const brukt = new Set(utgaver.filter((u) => u.id !== unntatt).map((u) => u.navn))
  if (!brukt.has(grunn)) return grunn
  for (let i = 2; ; i++) {
    const navn = `${grunn} (${i})`
    if (!brukt.has(navn)) return navn
  }
}

/** Valget slik det lagres: feltet på et felles ark følger av «Løyper per ark», ikke av utgaven. */
function lagringsvalg(v: Utskriftsvalg): Utskriftsvalg {
  const { felt: _, ...uten } = v
  return uten
}

/** En ny utgave for hver av løypene, med samme id og (så langt det går) samme navn. */
export function medNyeUtgaver(
  alle: Utskriftsutgaver,
  navn: string,
  løyper: { basis: string; valg: Utskriftsvalg }[],
  id = nyUtgaveId(),
): Utskriftsutgaver {
  const utgaver = { ...alle.utgaver }
  for (const { basis, valg } of løyper) {
    const fra = utgaver[basis] ?? []
    utgaver[basis] = [...fra, { id, navn: ledigUtgavenavn(navn, fra), valg: lagringsvalg(valg) }]
  }
  return { ...alle, utgaver }
}

/** Utgaven med nøkkelen `n` endret. Finnes den ikke, kommer det samme tilbake. */
export function medEndretUtgave(alle: Utskriftsutgaver, n: string, endring: Partial<Omit<Utgave, 'id'>>): Utskriftsutgaver {
  const { basis, utgave } = delNøkkel(n)
  const fra = alle.utgaver[basis]
  if (!utgave || !fra?.some((u) => u.id === utgave)) return alle
  return {
    ...alle,
    utgaver: {
      ...alle.utgaver,
      [basis]: fra.map((u) => {
        if (u.id !== utgave) return u
        const neste: Utgave = { ...u, ...endring }
        if (endring.valg) neste.valg = lagringsvalg(endring.valg)
        if (endring.navn !== undefined) neste.navn = ledigUtgavenavn(endring.navn, fra, u.id)
        if ('innstilling' in endring && !endring.innstilling) delete neste.innstilling
        return neste
      }),
    },
  }
}

/** Uten utgaven med nøkkelen `n`. */
export function utenUtgave(alle: Utskriftsutgaver, n: string): Utskriftsutgaver {
  const { basis, utgave } = delNøkkel(n)
  const fra = alle.utgaver[basis]
  if (!utgave || !fra) return alle
  const igjen = fra.filter((u) => u.id !== utgave)
  const { [basis]: _, ...andre } = alle.utgaver
  return { ...alle, utgaver: igjen.length > 0 ? { ...andre, [basis]: igjen } : andre }
}

/** Navnene på utgavene som finnes, i den rekkefølgen de først står. Sidene dragene er fordelt på, er ikke med. */
export function utgavenavn(alle: Utskriftsutgaver): string[] {
  return [
    ...new Set(
      Object.values(alle.utgaver).flatMap((l) => l.flatMap((u) => (sideAvUtgave(u.id) === null ? [u.navn] : []))),
    ),
  ]
}

// --- Dragene i en intervalløype, fordelt på sider ----------------------------------

/** Så mange sider kan dragene i en løype fordeles på. */
export const MAKS_DRAGSIDER = 6
const SIDE_ID = /^uside([1-9])$/

/** Id-en til utgaven som er side `side` (fra 1) når dragene er fordelt på flere ark. */
export const dragsideId = (side: number) => `uside${side}`

/** Hvilken side en utgave er, eller `null` når den er en vanlig utgave. */
export function sideAvUtgave(id: string): number | null {
  const m = SIDE_ID.exec(id)
  return m ? Number(m[1]) : null
}

/**
 * Siden hvert drag i løypa står på, fra 1, og 0 for dem som ikke er med.
 * `null` når dragene ikke er fordelt.
 */
export function dragfordeling(alle: Utskriftsutgaver, basis: string, antall: number): number[] | null {
  const sider = (alle.utgaver[basis] ?? []).filter((u) => sideAvUtgave(u.id) !== null)
  if (sider.length === 0) return null
  return Array.from({ length: antall }, (_, d) => {
    const u = sider.find((s) => Array.isArray(s.valg.del) && s.valg.del.includes(d))
    return u ? sideAvUtgave(u.id)! : 0
  })
}

/** Dragene delt på to sider, med like mange på hver så langt det går. */
export const halvtOmHalvt = (antall: number): number[] =>
  Array.from({ length: antall }, (_, d) => (d < Math.ceil(antall / 2) ? 1 : 2))

/**
 * Fordeler dragene i løypa på sider: én utgave for hver side som har noen
 * drag. En side som finnes fra før, beholder arket sitt; en ny får det
 * `lagValg` gir.
 */
export function medDragfordeling(
  alle: Utskriftsutgaver,
  basis: string,
  fordeling: readonly number[],
  lagValg: () => Utskriftsvalg,
): Utskriftsutgaver {
  const fra = alle.utgaver[basis] ?? []
  const sider: Utgave[] = []
  for (let side = 1; side <= MAKS_DRAGSIDER; side++) {
    const del = fordeling.flatMap((s, d) => (s === side ? [d] : []))
    if (del.length === 0) continue
    const id = dragsideId(side)
    const gammel = fra.find((u) => u.id === id)
    sider.push({
      ...gammel,
      id,
      navn: `Side ${side} · ${dragnavn(del).toLowerCase()}`,
      valg: { ...lagringsvalg(gammel?.valg ?? lagValg()), del },
    })
  }
  const neste = [...sider, ...fra.filter((u) => sideAvUtgave(u.id) === null)]
  const { [basis]: _, ...andre } = alle.utgaver
  return { ...alle, utgaver: neste.length > 0 ? { ...andre, [basis]: neste } : andre }
}

// --- Innstillinger ---------------------------------------------------------------

/** Bare trykket i innstillingene, uten navnet og påtrykket. */
export function trykkFra(i: Trykkvalg): Trykkvalg {
  const filter = rensKartfilter(i.filter)
  const maske = rensMaske(i.maske)
  const form = rensKartform(i.form)
  const symboler = rensSymboljustering(i.symboler)
  const nordlinjer = rensNordlinjevalg(i.nordlinjer)
  const løypefarge = rensLøypefarge(i.løypefarge)
  return {
    lilla: i.lilla,
    ...(løypefarge ? { løypefarge } : {}),
    strek: i.strek,
    grupper: [...i.grupper],
    ...(i.perGruppe && Object.keys(i.perGruppe).length > 0 ? { perGruppe: { ...i.perGruppe } } : {}),
    ...(filter ? { filter } : {}),
    ...(maske ? { maske } : {}),
    ...(form ? { form } : {}),
    ...(symboler ? { symboler } : {}),
    ...(nordlinjer ? { nordlinjer } : {}),
  }
}

/** Nøklene sortert, så rekkefølgen de ble satt i, ikke teller. */
function ordnet(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordnet)
  if (!v || typeof v !== 'object') return v
  const o = v as Record<string, unknown>
  return Object.fromEntries(
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => [k, ordnet(o[k])]),
  )
}

/** Om to trykk er like. */
export function sammeTrykk(a: Trykkvalg | undefined, b: Trykkvalg | undefined): boolean {
  if (!a || !b) return a === b
  const kjerne = (t: Trykkvalg) => {
    const r = trykkFra(t)
    return JSON.stringify(ordnet({ ...r, grupper: [...r.grupper].sort() }))
  }
  return kjerne(a) === kjerne(b)
}

/**
 * Om innstillingene svarer til det som står nå. Innstillinger uten påtrykk
 * (eller når påtrykket ikke er kjent her) sammenliknes bare på trykket.
 */
export function sammeInnstilling(
  i: Utskriftsinnstilling,
  trykk: Trykkvalg,
  paatrykk: Profilpaatrykk | undefined,
): boolean {
  if (!sammeTrykk(i, trykk)) return false
  return !i.paatrykk || !paatrykk || sammePåtrykk(i.paatrykk, paatrykk)
}

/** Et navn som ikke er i bruk blant innstillingene. */
export function ledigInnstillingsnavn(ønsket: string, liste: Utskriftsinnstilling[], unntatt?: string): string {
  const grunn = ønsket.trim() || 'Innstillinger'
  const brukt = new Set(liste.filter((p) => p.id !== unntatt).map((p) => p.navn))
  if (!brukt.has(grunn)) return grunn
  for (let i = 2; ; i++) {
    const navn = `${grunn} (${i})`
    if (!brukt.has(navn)) return navn
  }
}

/** Det som står nå, lagret som nye innstillinger og tatt i bruk. */
export function medNyInnstilling(
  alle: Utskriftsutgaver,
  navn: string,
  trykk: Trykkvalg,
  paatrykk: Profilpaatrykk | undefined,
): Utskriftsutgaver {
  const id = `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return {
    ...alle,
    innstillinger: [
      ...alle.innstillinger,
      { ...trykkFra(trykk), id, navn: ledigInnstillingsnavn(navn, alle.innstillinger), ...(paatrykk ? { paatrykk } : {}) },
    ],
    aktiv: id,
  }
}

/** Innstillingene med id-en oppdatert til det som står nå. Navnet blir stående. */
export function medOppdatertInnstilling(
  alle: Utskriftsutgaver,
  id: string,
  trykk: Trykkvalg,
  paatrykk: Profilpaatrykk | undefined,
): Utskriftsutgaver {
  return {
    ...alle,
    innstillinger: alle.innstillinger.map((i) =>
      i.id === id ? { ...trykkFra(trykk), id, navn: i.navn, ...(paatrykk ? { paatrykk } : {}) } : i,
    ),
  }
}

/** Uten innstillingene. Utgaver som brukte dem, følger det som gjelder alle igjen. */
export function utenInnstilling(alle: Utskriftsutgaver, id: string): Utskriftsutgaver {
  const { aktiv: _, ...uten } = alle
  return {
    ...(alle.aktiv === id ? uten : alle),
    innstillinger: alle.innstillinger.filter((i) => i.id !== id),
    utgaver: Object.fromEntries(
      Object.entries(alle.utgaver).map(([k, l]) => [
        k,
        l.map((u) => {
          if (u.innstilling !== id) return u
          const { innstilling: __, ...utgave } = u
          return utgave
        }),
      ]),
    ),
  }
}

/** Innstillingene som er i bruk for alle løypene, om noen. */
export function aktivInnstilling(alle: Utskriftsutgaver): Utskriftsinnstilling | null {
  return alle.innstillinger.find((i) => i.id === alle.aktiv) ?? null
}

/** Innstillingene utgaven med nøkkelen `n` tegnes med, om den har valgt noen. */
export function innstillingFor(alle: Utskriftsutgaver, n: string): Utskriftsinnstilling | null {
  const id = utgaveFor(alle, n)?.innstilling
  return (id && alle.innstillinger.find((i) => i.id === id)) || null
}

/**
 * Påtrykket slik innstillingene vil ha det. Kartets målestokk og
 * standardmålestokken hører ikke til innstillingene, og blir stående.
 */
export function paatrykkMed(p: Paatrykk, i: Profilpaatrykk | undefined): Paatrykk {
  if (!i) return p
  return {
    kartmålestokk: p.kartmålestokk,
    utskriftsmålestokk: p.utskriftsmålestokk,
    modus: i.felles.modus ?? p.modus,
    ...(i.felles.norm ? { norm: i.felles.norm } : {}),
    ...(i.felles.størrelser ? { størrelser: i.felles.størrelser } : {}),
    ...(i.felles.strekluft !== undefined ? { strekluft: i.felles.strekluft } : {}),
    ...(i.felles.nummeromriss !== undefined ? { nummeromriss: i.felles.nummeromriss } : {}),
    ...(i.perLøype ? { perLøype: i.perLøype } : {}),
  }
}

// --- Fra de gamle utskriftsoppsettene ---------------------------------------------

const innstillingAv = (p: Profilinnhold & { id: string; navn: string }): Utskriftsinnstilling => ({
  ...trykkFra({
    lilla: p.lilla,
    strek: p.strek,
    grupper: p.grupper,
    ...(p.perGruppe ? { perGruppe: p.perGruppe } : {}),
    ...(p.filter ? { filter: p.filter } : {}),
    ...(p.maske ? { maske: p.maske } : {}),
    ...(p.form ? { form: p.form } : {}),
  }),
  id: p.id,
  navn: p.navn,
  ...(p.paatrykk ? { paatrykk: p.paatrykk } : {}),
})

/**
 * De gamle utskriftsoppsettene (`StoredEvent.utskriftsprofiler`) som utgaver
 * og innstillinger. Hvert oppsett blir innstillinger med samme navn.
 * Oppsettet som var i bruk, er det som står på skjermen, og blir
 * hovedutgaven; arkene i de andre blir utgaver med oppsettets navn, som
 * bruker innstillingene derfra.
 */
export function fraProfiler(
  event: EventData,
  gamle: Utskriftsprofiler,
  basisnøkler: string[],
  ref: (n: string) => { løypeId: string | null; variant?: string | null; del?: number | null },
  paatrykk: Paatrykk,
): Utskriftsutgaver {
  const aktiv = aktivProfil(gamle)
  const utgaver: Record<string, Utgave[]> = {}
  for (const p of gamle.liste) {
    if (p.id === aktiv?.id) continue
    for (const n of basisnøkler) {
      const ark = p.løyper[n]
      if (!ark) continue
      const { valg } = valgFraProfil(event, ref(n), ark, p.lilla, paatrykk, false)
      // Arket i fila er hovedutgavens; en utgave har sitt eget.
      if (valg.papir === 'fil') continue
      const fra = utgaver[n] ?? []
      utgaver[n] = [...fra, { id: `u${p.id}`, navn: ledigUtgavenavn(p.navn, fra), valg: lagringsvalg(valg), innstilling: p.id }]
    }
  }
  return {
    utgaver,
    innstillinger: gamle.liste.map(innstillingAv),
    ...(aktiv ? { aktiv: aktiv.id, trykk: trykkFra(innstillingAv(aktiv)) } : {}),
  }
}

// --- Det som deles med laget -------------------------------------------------------

/**
 * Det som deles av det enheten har, se delteUtgaver.ts. Alltid et objekt,
 * også når det er tomt: tomt er «laget har ingen utgaver», mens `null` på
 * serveren er at ingen har sendt noe ennå.
 */
export function delteUtgaver(u: Utskriftsutgaver | undefined): DelteUtgaver {
  const utgaver = Object.fromEntries(Object.entries(u?.utgaver ?? {}).filter(([, l]) => l.length > 0))
  return { utgaver, innstillinger: u?.innstillinger ?? [] }
}

/**
 * Lagets utgaver og innstillinger lagt inn i det enheten har. Arbeidet på
 * enheten — trykket som står nå — blir stående.
 */
export function medDelte(lokal: Utskriftsutgaver | undefined, delt: DelteUtgaver | null): Utskriftsutgaver {
  // Serveren har sjekket formen; det som ligger dypere, renses der det brukes.
  const d = (delt ?? INGEN_UTGAVER) as unknown as Pick<Utskriftsutgaver, 'utgaver' | 'innstillinger'>
  const { aktiv, ...resten } = lokal ?? INGEN_UTGAVER
  return {
    ...resten,
    utgaver: d.utgaver,
    innstillinger: d.innstillinger,
    // Innstillinger laget har slettet, er ikke lenger i bruk her.
    ...(aktiv && d.innstillinger.some((i) => i.id === aktiv) ? { aktiv } : {}),
  }
}
