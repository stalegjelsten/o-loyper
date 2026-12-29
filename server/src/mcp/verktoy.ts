import { randomUUID } from 'node:crypto'
import {
  type Annotation,
  live,
  medEndring,
  typeAv,
} from '../../../src/lib/annotations.ts'
import { type Arkivhjørner, lesArkivhjørner, lesMmboks, mmTilWgs84 } from '../../../src/lib/arkivkart.ts'
import { endretKode, erEndretBeskrivelse, erFlyttet, KIND_LABEL, posisjon } from '../../../src/lib/control.ts'
import { erGyldigNøkkel } from '../../../src/lib/deling.ts'
import { describeControl, KOLONNE_NAVN, symbolText } from '../../../src/lib/iof.ts'
import { avkryssetAv, forTrinn, type Oppgave, postinfo } from '../../../src/lib/oppgaver.ts'
import { type Postmarkering, postmarkeringsnavn } from '../../../src/lib/postmarkering.ts'
import { ALLE_STATUSER, aktiveSteg, nesteSteg, STATE_LABEL, STEG, trinnFørProblem } from '../../../src/lib/status.ts'
import { gjøremålPå, gjøremålstagger, taggerPå } from '../../../src/lib/tagger.ts'
import {
  type Bruker,
  type MinTilgang,
  type MittArrangement,
  NIVÅNAVN,
  retterFor,
} from '../../../src/lib/tilgang.ts'
import type { Trinnoppsett } from '../../../src/lib/trinnoppsett.ts'
import type { Control, ControlState, ControlStatus, EventData } from '../../../src/lib/types.ts'
import { displayName, personFraInnlogging } from '../../../src/lib/user.ts'
import type { Apikall } from './intern.ts'
import type { Koblingsrad } from './lager.ts'
import { løypeneTil, løypeUt, postnavnene } from './loyper.ts'
import { løpUt, type LøpMedResultater, resultaterUt } from './resultater.ts'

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
 *
 * Svarene er data, ikke tekst til brukeren, og skal være korte: alt som
 * sendes, leses av assistenten hver gang. Et verktøy som kan gi mye, gir en
 * oppsummering og tar resten med når noen ber om det.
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

/** Et valgfritt søk: teksten, eller `undefined` når den mangler eller er tom. */
const valgfri = (verdi: unknown): string | undefined => (typeof verdi === 'string' && verdi.trim() ? verdi.trim() : undefined)

const sti = (kode: string, rest = '') => `/api/events/${encodeURIComponent(kode)}${rest}`

interface Arrangement {
  id: string
  shareCode: string
  title: string
  eventDate: string
  courseRevId: string | null
  moduler: string[] | null
  postmarkering?: Postmarkering | null
  kartinfo: Record<string, unknown> | null
  trinnoppsett?: Trinnoppsett | null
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

/** Postene i arrangementet: løypefila, statusene, og navnene postene har. */
interface Poster {
  event: EventData
  status: ReadonlyMap<string, ControlStatus>
  navn: (id: string) => string
}

/** Løypefila med statusene, eller `null` når arrangementet ikke har noen løypefil. */
async function hentPoster(api: Apikall, kode: string, a: Arrangement): Promise<Poster | null> {
  const [event, statuser] = await Promise.all([
    løypefil(api, kode, a),
    hent<ControlStatus[]>(api, 'GET', sti(kode, '/status')),
  ])
  if (!event) return null
  const status = new Map(statuser.map((s) => [s.controlId, s]))
  const navnene = postnavnene(event, status)
  return { event, status, navn: (id) => navnene.get(id) ?? id }
}

/** Det folk også kaller en start eller et mål uten kode. */
const ANDRE_NAVN: Partial<Record<Control['kind'], RegExp>> = {
  start: /^(S|START)\d*$/,
  finish: /^(M|F|MÅL)\d*$/,
}

/**
 * Posten med navnet (eller id-en). Koden som henger i skogen, går foran den
 * løypefila har: er to koder byttet om, er «31» den posten det står 31 på.
 */
function finnPost({ event, navn }: Poster, post: string): Control {
  const ønsket = post.trim().toUpperCase()
  if (!ønsket) throw new Verktøyfeil('«post» mangler.')
  const nummer = /\d+$/.exec(ønsket)?.[0]
  const forsøk: ((c: Control) => boolean)[] = [
    (c) => c.id === post.trim(),
    (c) => navn(c.id).toUpperCase() === ønsket,
    (c) => (c.code ?? '').toUpperCase() === ønsket,
    (c) =>
      !c.code &&
      Boolean(ANDRE_NAVN[c.kind]?.test(ønsket)) &&
      // Er det bare én start, heter den «S», og «S1» er den samme.
      (!nummer || navn(c.id).endsWith(nummer) || (nummer === '1' && navn(c.id).length === 1)),
  ]
  for (const passer of forsøk) {
    const treff = event.controls.filter(passer)
    if (treff.length === 1) return treff[0]!
    if (treff.length > 1) {
      const hvilke = treff.map((c) => (navn(c.id).toUpperCase() === ønsket ? c.id : navn(c.id)))
      throw new Verktøyfeil(`Flere poster heter «${post}»: bruk ${hvilke.join(' eller ')}.`)
    }
  }
  throw new Verktøyfeil(`Fant ingen post «${post}» i løypefila.`)
}

/**
 * Hvor posten står, i WGS84, regnet med hjørnene til arkivkartet appen tegner.
 * Serveren har ikke kartfilas georeferering, så uten arkivkartet, eller for en
 * post utenfor det, er svaret `null`.
 */
async function finnSted(api: Apikall, kode: string, p: { x: number; y: number }) {
  const svar = await api('GET', sti(kode, '/arkivkart'))
  if (svar.status !== 200) return null
  const data = svar.data as { omrade?: unknown; hjorner?: unknown }
  const område = lesMmboks(data.omrade)
  const hjørner: Arkivhjørner | null = lesArkivhjørner(data.hjorner)
  if (!område || !hjørner) return null
  if (p.x < område.minX || p.x > område.maxX || p.y < område.minY || p.y > område.maxY) return null
  const { lat, lon } = mmTilWgs84({ område, hjørner }, p.x, p.y)
  return { lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) }
}

/** Trinnene løpet bruker, etter oppsettet klubben deler. */
const stegI = (a: Arrangement) => aktiveSteg(a.trinnoppsett?.steg)

const signatur = (bruker: Bruker) => {
  const person = personFraInnlogging(bruker.navn, null)
  return person ? displayName(person) : bruker.navn
}

/** Hvem som har ansvaret for hvert trinn på posten, eller `null` når ingen har det. */
function ansvarUt(s: ControlStatus | undefined): Record<string, string> | null {
  const ansvar = STEG.flatMap((t) => (s?.tildelt?.[t] ? [[STATE_LABEL[t], s.tildelt[t]] as const] : []))
  return ansvar.length ? Object.fromEntries(ansvar) : null
}

function kommentarUt(a: Annotation, navn: (id: string) => string) {
  return {
    id: a.id,
    type: typeAv(a),
    status: a.status,
    tekst: a.text,
    post: a.controlId ? navn(a.controlId) : null,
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
      'som er i bruk: lengde, stigning, klasser og postkodene i rekkefølge. I en gaflet løype ' +
      'deler «poster» seg der løypa gjør det: i «gafling» løper hver løper én av greinene, i ' +
      '«sløyfer» (sommerfugl) løper alle hver sløyfe, i ulik rekkefølge, og er innom posten ' +
      'foran mellom dem. «varianter» har lengden per variantkode. En intervalløype har «drag» ' +
      '(start- og stopp-postene), en poengløype «poeng» per post, og klype-O «klyper». Et tall ' +
      'som er ulikt mellom variantene, står som {min, maks}.',
    skriver: false,
    skjema: { type: 'object', properties: { kode: KODE }, required: ['kode'] },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const tilgang = await hent<MinTilgang>(api, 'GET', sti(kode, '/tilgang'))
      const poster = await hentPoster(api, kode, a)
      return {
        kode: a.shareCode,
        tittel: a.title,
        dato: a.eventDate || null,
        nivå: NIVÅNAVN[tilgang.nivå],
        rettigheter: retterFor(tilgang.nivå),
        moduler: a.moduler,
        ...(a.postmarkering ? { postmarkering: postmarkeringsnavn(a.postmarkering) } : {}),
        kartinfo: a.kartinfo,
        løyper: poster?.event.courses.map((l) => løypeUt(poster.event, l, poster.navn)) ?? [],
        antallPoster: poster?.event.controls.filter((c) => c.kind === 'normal').length ?? 0,
      }
    },
  },
  {
    navn: 'poststatus',
    tittel: 'Poststatus',
    beskrivelse:
      'Hvor langt postene er kommet (planlagt, satt ut, kontrollert, hentet inn, problem …): ' +
      'postene på hvert trinn, hvem som tok dem dit, taggene, og kodene som er endret i felt. ' +
      '«måOrdnes» er taggene som er gjøremål før løpet («Trenger bukk»), og postene der de ' +
      'gjenstår eller er ordnet. «trinn» er trinnene løpet bruker. Med «detaljer» en rad per post, også med hvem som har ' +
      'ansvaret. Alt om én post står i les_post.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        detaljer: { type: 'boolean', description: 'En rad per post i stedet for oppsummeringen.' },
      },
      required: ['kode'],
    },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const poster = await hentPoster(api, kode, a)
      if (!poster) return { antall: 0, merknad: 'Arrangementet har ingen løypefil ennå.' }
      const { event, status, navn } = poster
      const tilstand = (c: Control): ControlState => status.get(c.id)?.state ?? 'planlagt'
      const felles = { antall: event.controls.length, trinn: stegI(a).map((t) => STATE_LABEL[t]) }
      const gjøremål = gjøremålstagger(status.values())

      if (args.detaljer === true) {
        return {
          ...felles,
          poster: event.controls.map((c) => {
            const s = status.get(c.id)
            const tagger = taggerPå(s)
            const måOrdnes = gjøremålPå(s, gjøremål)
            const ansvar = ansvarUt(s)
            const endret = endretKode(c, s)
            return {
              id: c.id,
              post: navn(c.id),
              ...(endret ? { kodeIFila: endret } : {}),
              tilstand: tilstand(c),
              ...(s?.by ? { sistEndretAv: s.by, sistEndret: s.at ?? null } : {}),
              ...(ansvar ? { ansvar } : {}),
              ...(tagger.length ? { tagger } : {}),
              ...(måOrdnes.length
                ? { måOrdnes: måOrdnes.map((g) => ({ navn: g.navn, ordnet: Boolean(g.ordnet) })) }
                : {}),
            }
          }),
        }
      }

      const tagger = new Map<string, string[]>()
      const måOrdnes = new Map<string, { gjenstår: string[]; ordnet: string[] }>()
      for (const c of event.controls) {
        const s = status.get(c.id)
        for (const t of taggerPå(s)) tagger.set(t, [...(tagger.get(t) ?? []), navn(c.id)])
        for (const g of gjøremålPå(s, gjøremål)) {
          const poster = måOrdnes.get(g.navn) ?? { gjenstår: [], ordnet: [] }
          poster[g.ordnet ? 'ordnet' : 'gjenstår'].push(navn(c.id))
          måOrdnes.set(g.navn, poster)
        }
      }
      const endrede = event.controls.flatMap((c) => {
        const fila = endretKode(c, status.get(c.id))
        return fila ? [{ post: navn(c.id), kodeIFila: fila }] : []
      })
      const sist = [...status.values()].filter((s) => s.at).sort((x, y) => y.at!.localeCompare(x.at!))[0]
      return {
        ...felles,
        status: ALLE_STATUSER.flatMap((t) => {
          const her = event.controls.filter((c) => tilstand(c) === t)
          if (her.length === 0) return []
          const av: Record<string, number> = {}
          for (const c of her) {
            const hvem = status.get(c.id)?.utført?.[t]?.by
            if (hvem) av[hvem] = (av[hvem] ?? 0) + 1
          }
          return [
            {
              tilstand: t,
              trinn: STATE_LABEL[t],
              antall: her.length,
              poster: her.map((c) => navn(c.id)),
              ...(Object.keys(av).length ? { av } : {}),
            },
          ]
        }),
        ...(tagger.size ? { tagger: Object.fromEntries(tagger) } : {}),
        ...(måOrdnes.size ? { måOrdnes: Object.fromEntries(måOrdnes) } : {}),
        ...(endrede.length ? { endretKode: endrede } : {}),
        ...(sist ? { sistEndret: { post: navn(sist.controlId), av: sist.by ?? null, når: sist.at } } : {}),
      }
    },
  },
  {
    navn: 'les_post',
    tittel: 'Les post',
    beskrivelse:
      'Alt om én post: postbeskrivelsen (som tekst, og kolonnene C–H på beskrivelsesarket), hvor ' +
      'den står, løypene den er med i (nummeret, og meter fra posten før og til posten etter), ' +
      'hvem som har gjort hvert trinn og når, hvem som har ansvaret, sjekklista med det som er ' +
      'huket av, taggene og det som må ordnes, utstyret og de åpne kommentarene. Det som er rettet i felt, gjelder; ' +
      '«iFila» er det løypefila har. «sted» mangler når kartet ikke er georeferert på serveren.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        post: {
          type: 'string',
          description: 'Postkoden, som «31», S eller M for start og mål (S1, S2 når det er flere), eller id-en.',
        },
      },
      required: ['kode', 'post'],
    },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const ønsket = tekstFra(args, 'post', 100)
      const a = await hent<Arrangement>(api, 'GET', sti(kode))
      const poster = await hentPoster(api, kode, a)
      if (!poster) throw new Verktøyfeil('Arrangementet har ingen løypefil ennå.')
      const { event, navn } = poster
      const c = finnPost(poster, ønsket)
      const s = poster.status.get(c.id)
      const plass = posisjon(c, s)
      const [oppgaver, kommentarer, sted] = await Promise.all([
        hent<Oppgave[]>(api, 'GET', sti(kode, '/oppgaver')),
        hent<Annotation[]>(api, 'GET', sti(kode, '/annotations')),
        finnSted(api, kode, plass),
      ])

      const steg = stegI(a)
      const tilstand = s?.state ?? 'planlagt'
      const beskrivelser = s?.descriptions ?? c.descriptions
      const kolonner = Object.fromEntries(
        beskrivelser.flatMap((d) => {
          const tekst = symbolText(d) ?? d.ref
          return tekst ? [[d.box === 'all' ? 'hele raden' : `${d.box} (${KOLONNE_NAVN[d.box]})`, tekst]] : []
        }),
      )
      const endret = endretKode(c, s)
      const iFila = {
        ...(endret ? { kode: endret } : {}),
        ...(erEndretBeskrivelse(c, s) ? { beskrivelse: describeControl(c.descriptions, c.kind) } : {}),
        ...(erFlyttet(c, s)
          ? { flyttetM: Math.round((Math.hypot(plass.x - c.x, plass.y - c.y) * event.mapScale) / 1000) }
          : {}),
      }
      const neste = nesteSteg(tilstand, steg)
      const utført = [...STEG, 'problem' as const].flatMap((t) => {
        const u = s?.utført?.[t]
        return u ? [{ trinn: STATE_LABEL[t], av: u.by, når: u.at }] : []
      })
      const ansvar = ansvarUt(s)
      const sjekkliste = steg.flatMap((t) => {
        const punkter = forTrinn(oppgaver, t, postinfo(c, s)).map((o) => {
          const gjort = avkryssetAv(s, o.id)
          return { punkt: o.tekst, gjort: gjort ? { av: gjort.by, når: gjort.at } : false }
        })
        return punkter.length ? [{ trinn: STATE_LABEL[t], punkter }] : []
      })
      const tagger = taggerPå(s)
      const måOrdnes = gjøremålPå(s, gjøremålstagger(poster.status.values()))
      const åpne = live(kommentarer).filter((k) => k.controlId === c.id && k.status === 'åpen')
      return {
        id: c.id,
        post: navn(c.id),
        ...(c.kind !== 'normal' ? { slag: KIND_LABEL[c.kind] } : {}),
        beskrivelse: describeControl(beskrivelser, c.kind),
        ...(Object.keys(kolonner).length ? { kolonner } : {}),
        ...(sted ? { sted } : {}),
        ...(Object.keys(iFila).length ? { iFila } : {}),
        løyper: løypeneTil(event, c.id, navn),
        tilstand,
        trinn: STATE_LABEL[tilstand],
        ...(tilstand === 'problem' ? { førProblemet: STATE_LABEL[trinnFørProblem(s, steg)] } : {}),
        ...(neste ? { nesteTrinn: STATE_LABEL[neste] } : {}),
        ...(utført.length ? { utført } : {}),
        ...(ansvar ? { ansvar } : {}),
        ...(s?.by ? { sistEndretAv: s.by, sistEndret: s.at ?? null } : {}),
        ...(sjekkliste.length ? { sjekkliste } : {}),
        ...(tagger.length ? { tagger } : {}),
        ...(måOrdnes.length
          ? {
              måOrdnes: måOrdnes.map((g) => ({
                navn: g.navn,
                ordnet: g.ordnet ? { av: g.ordnet.by, når: g.ordnet.at } : false,
              })),
            }
          : {}),
        ...(s?.enheter !== undefined ? { enheter: s.enheter } : {}),
        ...(s?.stativ !== undefined ? { stativ: s.stativ } : {}),
        ...(åpne.length ? { kommentarer: åpne.map((k) => kommentarUt(k, navn)) } : {}),
      }
    },
  },
  {
    navn: 'kommentarer',
    tittel: 'Kommentarer',
    beskrivelse:
      'Kommentarene og notatene klubben har skrevet i arrangementet, med svarene. Til vanlig ' +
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
      const [alle, poster] = await Promise.all([
        hent<Annotation[]>(api, 'GET', sti(kode, '/annotations')),
        hentPoster(api, kode, a),
      ])
      const postId =
        typeof args.post === 'string' && args.post.trim() && poster ? finnPost(poster, args.post).id : null
      return live(alle)
        .filter((k) => args.alle === true || k.status === 'åpen')
        .filter((k) => !postId || k.controlId === postId)
        .sort((x, y) => y.at.localeCompare(x.at))
        .map((k) => kommentarUt(k, poster?.navn ?? ((id) => id)))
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
    navn: 'klokkelop',
    tittel: 'Klokkeløp',
    beskrivelse:
      'Resultatene fra løpene med klokka i et arrangement: plass, tid, tiden bak og poster som ' +
      'mangler, klasse for klasse, og tiden på hvert drag i en intervalløype. Har arrangementet ' +
      'flere løp, gir verktøyet lista over dem til du velger ett med «lop». Strekktidene (med ' +
      'plassen og tiden bak på strekket) er med når du ber om dem, eller søker etter en løper. ' +
      'Tidene i en intervalløype er uten pausene. Krever nivået Eier i arrangementet.',
    skriver: false,
    skjema: {
      type: 'object',
      properties: {
        kode: KODE,
        lop: { type: 'string', description: 'Løpskoden på seks sifre, eller noe av navnet på løpet.' },
        klasse: { type: 'string', description: 'Bare klassene eller løypene med dette i navnet.' },
        loper: { type: 'string', description: 'Bare løperne med dette i navnet.' },
        strekk: { type: 'boolean', description: 'Ta med strekktidene for alle. Kan bli langt.' },
      },
      required: ['kode'],
    },
    kjør: async (args, { api }) => {
      const kode = kodeFra(args)
      const alle = await hent<LøpMedResultater[]>(api, 'GET', sti(kode, '/klokkelop'))
      const nå = Date.now()
      if (alle.length === 0) return { løp: [], merknad: 'Arrangementet har ingen løp med klokka.' }
      const søk = valgfri(args.lop)
      const treff = søk
        ? alle.filter((l) => l.kode === søk.replace(/\s/g, '') || l.tittel.toLowerCase().includes(søk.toLowerCase()))
        : alle
      if (treff.length === 0) {
        throw new Verktøyfeil(`Fant ikke løpet «${søk}». Løpene er: ${alle.map((l) => `${l.tittel} (${l.kode})`).join(', ')}.`)
      }
      if (treff.length > 1) {
        return { løp: treff.map((l) => løpUt(l, nå)), merknad: 'Velg ett av løpene med «lop» for å få resultatene.' }
      }
      const løp = treff[0]!
      const løper = valgfri(args.loper)
      const klasse = valgfri(args.klasse)
      const klasser = resultaterUt(løp, { løper, klasse, strekk: args.strekk === true || Boolean(løper) })
      return {
        løp: løpUt(løp, nå),
        klasser,
        ...(klasser.length === 0
          ? { merknad: løper || klasse ? 'Ingen resultater passer til søket.' : 'Ingen har løpt ennå.' }
          : {}),
      }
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
      const poster = await hentPoster(api, kode, a)
      if (!poster) throw new Verktøyfeil('Arrangementet har ingen løypefil å kommentere på.')
      const control = finnPost(poster, typeof args.post === 'string' ? args.post : '')
      const nå = new Date().toISOString()
      const kommentar: Annotation = {
        id: randomUUID(),
        eventId: a.id,
        geometry: { kind: 'lapp', at: posisjon(control, poster.status.get(control.id)) },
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
      return { id: kommentar.id, post: poster.navn(control.id), skrevetAv: kommentar.by }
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
