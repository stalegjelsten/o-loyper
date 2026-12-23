import { randomUUID } from 'node:crypto'
import {
  type Annotation,
  live,
  medEndring,
  typeAv,
} from '../../../src/lib/annotations.ts'
import { erGyldigNøkkel } from '../../../src/lib/deling.ts'
import { STATE_LABEL } from '../../../src/lib/status.ts'
import {
  type Bruker,
  type MinTilgang,
  type MittArrangement,
  NIVÅNAVN,
  retterFor,
} from '../../../src/lib/tilgang.ts'
import type { Control, ControlStatus, EventData } from '../../../src/lib/types.ts'
import { displayName, personFraInnlogging } from '../../../src/lib/user.ts'
import type { Apikall } from './intern.ts'
import type { Koblingsrad } from './lager.ts'

/**
 * Verktøyene MCP gir en assistent.
 *
 * Hvert verktøy er kall på API-et som brukeren (`intern.ts`), så tilgangen
 * sjekkes av rutene, arrangement for arrangement, slik den gjør for appen:
 * med Innsyn kan assistenten lese, med Felt også kommentere, og i et
 * arrangement brukeren ikke er med i, ingenting. Det verktøyene selv
 * avgjør, er bare om koblingen får skrive (`skriver`), som brukeren valgte
 * da hen godtok assistenten.
 *
 * Med vilje ingen verktøy som fører status på postene: trinnene har regler
 * appen holder (streng modus, «må gjøres av en annen», trinnoppsettet), og
 * de hører til den som står ved posten.
 */

export interface Verktøykontekst {
  api: Apikall
  bruker: Bruker
  kobling: Koblingsrad
}

export interface Verktøy {
  navn: string
  tittel: string
  beskrivelse: string
  /** Endrer noe. Bare med i en kobling brukeren har gitt skriving. */
  skriver: boolean
  /** JSON Schema for argumentene. */
  skjema: Record<string, unknown>
  kjør: (args: Record<string, unknown>, k: Verktøykontekst) => Promise<unknown>
}

/** En feil assistenten skal få lese, som en melding og ikke som et brudd i protokollen. */
export class Verktøyfeil extends Error {}

const KODE = {
  type: 'string',
  description: 'Delingsnøkkelen til arrangementet, som «ABCD-EFGH» (fra mine_arrangementer).',
}

/** Henter fra API-et, eller kaster med meldingen serveren ga. */
async function hent<T>(api: Apikall, metode: string, sti: string, kropp?: unknown): Promise<T> {
  const svar = await api(metode, sti, kropp)
  if (svar.status >= 400) {
    const data = svar.data as { error?: unknown } | null
    throw new Verktøyfeil(
      typeof data?.error === 'string' ? data.error : `Serveren svarte ${svar.status}.`,
    )
  }
  return svar.data as T
}

function kodeFra(args: Record<string, unknown>): string {
  const kode = typeof args.kode === 'string' ? args.kode.trim().toUpperCase() : ''
  if (!erGyldigNøkkel(kode)) throw new Verktøyfeil('Ugyldig delingsnøkkel. Hent den med mine_arrangementer.')
  return kode
}

function tekstFra(args: Record<string, unknown>, navn: string, maks: number): string {
  const verdi = typeof args[navn] === 'string' ? (args[navn] as string).trim() : ''
  if (!verdi) throw new Verktøyfeil(`«${navn}» mangler.`)
  if (verdi.length > maks) throw new Verktøyfeil(`«${navn}» kan være høyst ${maks} tegn.`)
  return verdi
}

const sti = (kode: string, rest = '') => `/api/events/${encodeURIComponent(kode)}${rest}`

interface Arrangement {
  id: string
  shareCode: string
  title: string
  eventDate: string
  courseRevId: string | null
  moduler: string[] | null
  kartinfo: Record<string, unknown> | null
}

/** Løypefila arrangementet bruker nå, eller `null` når det ikke har noen. */
async function løypefil(api: Apikall, kode: string, a: Arrangement): Promise<EventData | null> {
  if (!a.courseRevId) return null
  const rev = await hent<{ kind: string; event?: EventData }>(
    api,
    'GET',
    sti(kode, `/revisions/${encodeURIComponent(a.courseRevId)}`),
  )
  return rev.kind === 'løype' && rev.event ? rev.event : null
}

/** Navnet en post har for folk: koden, eller S og M for start og mål. */
function postnavn(c: Control | undefined, status?: ControlStatus): string {
  if (!c) return '?'
  if (status?.code) return status.code
  if (c.code) return c.code
  return c.kind === 'start' ? 'S' : c.kind === 'finish' ? 'M' : c.id
}

/** Posten med koden (eller id-en), sett med kodene laget har rettet i felt. */
function finnPost(
  event: EventData,
  statuser: ControlStatus[],
  post: string,
): { control: Control; status: ControlStatus | undefined } {
  const ønsket = post.trim().toUpperCase()
  const status = new Map(statuser.map((s) => [s.controlId, s]))
  const treff = event.controls.filter((c) => {
    const s = status.get(c.id)
    return (
      c.id === post.trim() ||
      postnavn(c, s).toUpperCase() === ønsket ||
      (c.code ?? '').toUpperCase() === ønsket
    )
  })
  if (treff.length === 0) throw new Verktøyfeil(`Fant ingen post «${post}» i løypefila.`)
  if (treff.length > 1) throw new Verktøyfeil(`Flere poster heter «${post}». Bruk id-en fra poststatus.`)
  return { control: treff[0], status: status.get(treff[0].id) }
}

const signatur = (bruker: Bruker) => {
  const person = personFraInnlogging(bruker.navn, null)
  return person ? displayName(person) : bruker.navn
}

function kommentarUt(a: Annotation, poster: Map<string, string>) {
  return {
    id: a.id,
    type: typeAv(a),
    status: a.status,
    tekst: a.text,
    post: a.controlId ? (poster.get(a.controlId) ?? a.controlId) : null,
    gjelderKartet: a.kategori === 'kart',
    av: a.by ?? null,
    skrevet: a.skrevet ?? a.at,
    svar: a.replies.map((r) => ({ tekst: r.text, av: r.by ?? null, når: r.at })),
  }
}

export const VERKTØY: Verktøy[] = [
  {
    navn: 'hvem_er_jeg',
    tittel: 'Hvem er jeg',
    beskrivelse:
      'Brukeren assistenten er koblet til, rollen på tjenesten, og om koblingen kan skrive. ' +
      'Tilgangen gjelder arrangement for arrangement: se nivået i mine_arrangementer.',
    skriver: false,
    skjema: { type: 'object', properties: {} },
    kjør: async (_args, { api, kobling }) => {
      const økt = await hent<{ bruker: Bruker | null; kartfiler: boolean }>(api, 'GET', '/api/okt')
      return {
        navn: økt.bruker?.navn ?? null,
        rolle: økt.bruker?.rolle ?? null,
        kartarkiv: økt.bruker?.kartarkiv ?? false,
        koblingen: kobling.skrive ? 'lese og skrive kommentarer' : 'bare lese',
        nivåer: Object.fromEntries(
          (['innsyn', 'felt', 'løypelegger', 'eier'] as const).map((n) => [NIVÅNAVN[n], retterFor(n)]),
        ),
      }
    },
  },
  {
    navn: 'mine_arrangementer',
    tittel: 'Mine arrangementer',
    beskrivelse:
      'Arrangementene (løp, treninger og kart) brukeren har tilgang til, med delingsnøkkelen ' +
      '(«kode») de andre verktøyene trenger, datoen og brukerens nivå i hvert.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        sok: { type: 'string', description: 'Bare arrangementer med dette i navnet eller serien.' },
      },
    },
    kjør: async (args, { api }) => {
      const svar = await hent<{ arrangementer: MittArrangement[] }>(api, 'GET', '/api/mine-arrangementer')
      const søk = typeof args.sok === 'string' ? args.sok.trim().toLowerCase() : ''
      return svar.arrangementer
        .filter((a) => !søk || `${a.title} ${a.serie ?? ''}`.toLowerCase().includes(søk))
        .sort((a, b) => b.eventDate.localeCompare(a.eventDate))
        .map((a) => ({
          kode: a.shareCode,
          tittel: a.title,
          dato: a.eventDate || null,
          nivå: NIVÅNAVN[a.nivå],
          rettigheter: retterFor(a.nivå),
          ...(a.trening ? { trening: true } : {}),
          ...(a.serie ? { serie: a.serie } : {}),
          ...(a.status ? { status: a.status } : {}),
        }))
    },
  },
  {
    navn: 'les_arrangement',
    tittel: 'Les arrangement',
    beskrivelse:
      'Ett arrangement: navn, dato, brukerens nivå, kartopplysningene og løypene i versjonen ' +
      'som er i bruk (lengde, stigning, klasser og postkodene i rekkefølge). En gaflet løype ' +
      'viser bare den første varianten.',
    skriver: false,
    skjema: { type: 'object', properties: { kode: KODE }, required: ['kode'] },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const tilgang = await hent<MinTilgang>(api, 'GET', sti(kode, '/tilgang'))
      const event = await løypefil(api, kode, a)
      const poster = new Map(event?.controls.map((c) => [c.id, c]) ?? [])
      return {
        kode: a.shareCode,
        tittel: a.title,
        dato: a.eventDate || null,
        nivå: NIVÅNAVN[tilgang.nivå],
        rettigheter: retterFor(tilgang.nivå),
        moduler: a.moduler,
        kartinfo: a.kartinfo,
        løyper: event
          ? event.courses.map((l) => ({
              navn: l.name,
              lengdeM: Math.round(l.lengthM),
              ...(l.climbM ? { stigningM: Math.round(l.climbM) } : {}),
              ...(l.klasser?.length ? { klasser: l.klasser } : {}),
              poster: l.controlIds.map((id) => postnavn(poster.get(id))),
            }))
          : [],
        antallPoster: event?.controls.filter((c) => c.kind === 'normal').length ?? 0,
      }
    },
  },
  {
    navn: 'poststatus',
    tittel: 'Poststatus',
    beskrivelse:
      'Hvor langt hver post er kommet (planlagt, satt ut, kontrollert, hentet inn, problem …), ' +
      'hvem som sist endret den, og taggene. Uten «post»: alle postene.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        post: { type: 'string', description: 'Postkoden, som «31». Uten: alle postene.' },
      },
      required: ['kode'],
    },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const statuser = await hent<ControlStatus[]>(api, 'GET', sti(kode, '/status'))
      const event = await løypefil(api, kode, a)
      if (!event) return { poster: [], merknad: 'Arrangementet har ingen løypefil ennå.' }
      const status = new Map(statuser.map((s) => [s.controlId, s]))
      const kontroller =
        typeof args.post === 'string' && args.post.trim()
          ? [finnPost(event, statuser, args.post).control]
          : event.controls
      return {
        poster: kontroller.map((c) => {
          const s = status.get(c.id)
          const tilstand = s?.state ?? 'planlagt'
          return {
            id: c.id,
            post: postnavn(c, s),
            ...(s?.code && c.code && s.code !== c.code ? { kodeIFila: c.code } : {}),
            trinn: STATE_LABEL[tilstand],
            tilstand,
            ...(s?.by ? { sistEndretAv: s.by, sistEndret: s.at ?? null } : {}),
            ...(s?.tagger && Object.keys(s.tagger).length ? { tagger: Object.keys(s.tagger) } : {}),
          }
        }),
      }
    },
  },
  {
    navn: 'kommentarer',
    tittel: 'Kommentarer',
    beskrivelse:
      'Kommentarene og notatene laget har skrevet i arrangementet, med svarene. Til vanlig ' +
      'bare de åpne; «alle» tar med de løste.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        alle: { type: 'boolean', description: 'Ta med løste kommentarer.' },
        post: { type: 'string', description: 'Bare kommentarene på denne posten.' },
      },
      required: ['kode'],
    },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const [alle, statuser, event] = await Promise.all([
        hent<Annotation[]>(api, 'GET', sti(kode, '/annotations')),
        hent<ControlStatus[]>(api, 'GET', sti(kode, '/status')),
        løypefil(api, kode, a),
      ])
      const status = new Map(statuser.map((s) => [s.controlId, s]))
      const poster = new Map(event?.controls.map((c) => [c.id, postnavn(c, status.get(c.id))]) ?? [])
      const postId =
        typeof args.post === 'string' && args.post.trim() && event
          ? finnPost(event, statuser, args.post).control.id
          : null
      return live(alle)
        .filter((k) => args.alle === true || k.status === 'åpen')
        .filter((k) => !postId || k.controlId === postId)
        .sort((x, y) => y.at.localeCompare(x.at))
        .map((k) => kommentarUt(k, poster))
    },
  },
  {
    navn: 'kartarkiv',
    tittel: 'Kartarkivet',
    beskrivelse:
      'Kartene i kartarkivet på tjenesten som brukeren ser: navn, norm, målestokk, ' +
      'ekvidistanse, karteier og hvem som har laget dem. Tomt for den som hverken har fått kartarkivet eller enkelte kart.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: { sok: { type: 'string', description: 'Bare kart med dette i navnet eller kartnavnet.' } },
    },
    kjør: async (args, { api }) => {
      const svar = await hent<{
        kart: {
          id: string
          navn: string
          beskrivelse: string
          norm: string | null
          normAnnet: string
          målestokk: number | null
          annenEier?: boolean
          bruksavtale: boolean
          kartinfo: Record<string, unknown> | null
          utsnittAv: string | null
        }[]
      }>(api, 'GET', '/api/kartarkiv')
      const søk = typeof args.sok === 'string' ? args.sok.trim().toLowerCase() : ''
      return svar.kart
        .filter((k) => !søk || `${k.navn} ${String(k.kartinfo?.navn ?? '')}`.toLowerCase().includes(søk))
        .map((k) => ({
          id: k.id,
          navn: k.navn,
          ...(k.beskrivelse ? { beskrivelse: k.beskrivelse } : {}),
          norm: k.norm === 'annet' ? k.normAnnet || 'annet' : k.norm,
          målestokk: k.målestokk,
          ...(k.annenEier || k.bruksavtale ? { annenKlubbsKart: true } : {}),
          ...(k.bruksavtale ? { bruksavtale: true } : {}),
          ...(k.utsnittAv ? { utsnittAv: k.utsnittAv } : {}),
          kartinfo: k.kartinfo,
        }))
    },
  },
  {
    navn: 'skriv_kommentar',
    tittel: 'Skriv kommentar',
    beskrivelse:
      'Skriver en kommentar (eller et notat) på en post, i brukerens navn. Krever nivået Felt ' +
      'i arrangementet. Spør brukeren før du skriver.',
    skriver: true,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        post: { type: 'string', description: 'Postkoden, som «31», eller S/M for start og mål.' },
        tekst: { type: 'string', description: 'Kommentaren, høyst 2000 tegn.' },
        notat: { type: 'boolean', description: 'Et notat (uten status) framfor en kommentar som skal løses.' },
        gjelderKartet: {
          type: 'boolean',
          description: 'Kommentaren gjelder bakgrunnskartet, og følger med i rapporten til karttegneren.',
        },
      },
      required: ['kode', 'post', 'tekst'],
    },
    kjør: async (args, { api, bruker }) => {
      const kode = kodeFra(args)
      const tekst = tekstFra(args, 'tekst', 2000)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const event = await løypefil(api, kode, a)
      if (!event) throw new Verktøyfeil('Arrangementet har ingen løypefil å kommentere på.')
      const statuser = await hent<ControlStatus[]>(api, 'GET', sti(kode, '/status'))
      const { control, status } = finnPost(event, statuser, String(args.post ?? ''))
      const nå = new Date().toISOString()
      const kommentar: Annotation = {
        id: randomUUID(),
        eventId: a.id,
        geometry: { kind: 'lapp', at: status?.adjusted ?? { x: control.x, y: control.y } },
        text: tekst,
        type: args.notat === true ? 'notat' : 'kommentar',
        ...(args.gjelderKartet === true ? { kategori: 'kart' as const } : {}),
        controlId: control.id,
        ...(a.courseRevId ? { revisionId: a.courseRevId } : {}),
        by: signatur(bruker),
        at: nå,
        skrevet: nå,
        status: 'åpen',
        replies: [],
      }
      await hent(api, 'POST', sti(kode, '/annotations'), [kommentar])
      return { id: kommentar.id, post: postnavn(control, status), skrevetAv: kommentar.by }
    },
  },
  {
    navn: 'svar_pa_kommentar',
    tittel: 'Svar på kommentar',
    beskrivelse:
      'Svarer på en kommentar i brukerens navn, og kan merke den løst (eller åpne den igjen). ' +
      'Krever nivået Felt i arrangementet. Spør brukeren før du skriver.',
    skriver: true,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        id: { type: 'string', description: 'Id-en til kommentaren, fra kommentarer.' },
        tekst: { type: 'string', description: 'Svaret, høyst 2000 tegn. Kan stå tomt når bare statusen endres.' },
        status: { type: 'string', enum: ['åpen', 'løst'], description: 'Ny status på kommentaren.' },
      },
      required: ['kode', 'id'],
    },
    kjør: async (args, { api, bruker }) => {
      const kode = kodeFra(args)
      const tekst = typeof args.tekst === 'string' ? args.tekst.trim() : ''
      if (tekst.length > 2000) throw new Verktøyfeil('Svaret kan være høyst 2000 tegn.')
      const status = args.status === 'åpen' || args.status === 'løst' ? args.status : undefined
      if (!tekst && !status) throw new Verktøyfeil('Skriv et svar eller en ny status.')
      const alle = await hent<Annotation[]>(api, 'GET', sti(kode, '/annotations'))
      const før = live(alle).find((k) => k.id === args.id)
      if (!før) throw new Verktøyfeil('Fant ingen kommentar med den id-en.')
      if (status && typeAv(før) === 'notat') throw new Verktøyfeil('Et notat har ingen status.')
      const nå = new Date().toISOString()
      const etter = medEndring(
        før,
        {
          ...(tekst ? { replies: [...før.replies, { text: tekst, by: signatur(bruker), at: nå }] } : {}),
          ...(status ? { status } : {}),
        },
        nå,
      )
      await hent(api, 'POST', sti(kode, '/annotations'), [etter])
      return { id: etter.id, status: etter.status, svar: etter.replies.length }
    },
  },
]
