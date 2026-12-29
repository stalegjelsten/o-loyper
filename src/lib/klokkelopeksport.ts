/**
 * Resultatene i et klokkeløp som filer: CSV til regneark, og IOF XML 3.0
 * `ResultList` med strekktidene, som Livelox, Eventor og strekktidprogrammene
 * leser.
 *
 * Begge har det resultatlista i dialogen viser (`resultatgrupper` og
 * `sammenlign`): brikketidene går foran klokka, gaflingene av en løype er én
 * klasse, og tidene i en intervalløype er uten pausene.
 *
 * XML-en følger rekkefølgen og reglene i IOFs skjema (`IOF.xsd`): plassen står
 * bare ved `OK`, starten og målet er ikke strekktider, og en post som er
 * godkjent uten tid, er en strekktid uten `Time`.
 */
import { xml } from './iofXml.ts'
import {
  besøksrekkefølge,
  dragliste,
  erPoengløp,
  iRekkefølge,
  type Klokkeløp,
  type Løpsløype,
  type Løpsresultat,
  medBrikketider,
  navnenøkkel,
  postmerke,
  type Resultatgruppe,
  resultatgrupper,
  sammenlign,
  type Sammenlignet,
  stemplingsposter,
  strekktider,
  type Tildelt,
} from './klokkelop.ts'

export type LøpMedResultater = Pick<Klokkeløp, 'tittel' | 'løyper' | 'tildeling'> & { resultater: Løpsresultat[] }

export interface Splitt {
  kode: string
  mål: boolean
  /** Sekunder fra start. `null`: ikke tatt, eller godkjent uten tid. */
  tid: number | null
  /** Fra posten før. */
  strekk: number | null
  /** Tatt, også når tiden ikke er kjent. */
  tatt: boolean
}

export interface Rad {
  s: Sammenlignet
  /** Løypa løperen løp: gaflingen, når løypa er gaflet. */
  løype: Løpsløype
  splitter: Splitt[]
  tildelt: Tildelt | undefined
}

/**
 * Postene i rekkefølgen løypa har. I en poengløype, og når postene er tatt i
 * en annen rekkefølge, står de slik løperen tok dem, så tidene er stigende. En
 * poengløype har ingen poster som mangler.
 */
function splittene(s: Sammenlignet, løype: Løpsløype): Splitt[] {
  const r = s.resultat
  const poster = stemplingsposter(løype)
  const poeng = erPoengløp(løype)
  const fri = poeng || !iRekkefølge(r)
  const strekk = fri ? strekktider(r) : s.strekk.map((x) => x.tid)
  const tatt = (i: number) => r.tider[i] !== null || (r.godkjent?.includes(i) ?? false)
  const alle = r.tider.map((_, i) => i)
  const rekke = fri
    ? [...besøksrekkefølge(r), ...alle.filter((i) => r.tider[i] === null && (tatt(i) || !poeng))]
    : alle
  return rekke.flatMap((i) => {
    const post = poster[i]
    if (!post) return []
    return [{ kode: post[0], mål: post[3] === 'm', tid: r.tider[i]!, strekk: strekk[i] ?? null, tatt: tatt(i) }]
  })
}

/** Resultatlista, gruppe for gruppe, uten dem ingen har løpt. Brukes også av MCP på serveren. */
export function gruppene(løp: LøpMedResultater): { gruppe: Resultatgruppe; rader: Rad[] }[] {
  const tildelte = new Map<string, Tildelt[]>()
  for (const t of løp.tildeling ?? []) {
    const k = navnenøkkel(t.navn)
    tildelte.set(k, [...(tildelte.get(k) ?? []), t])
  }
  return resultatgrupper(løp.løyper, medBrikketider(løp.resultater)).flatMap((gruppe) => {
    const rader = sammenlign(gruppe.resultater, gruppe.løype, gruppe.varianter).map((s): Rad => {
      const løype = gruppe.varianter.find((v) => v.id === s.resultat.løype) ?? gruppe.løype
      const like = tildelte.get(navnenøkkel(s.resultat.navn)) ?? []
      // To med samme navn: da vet ingen hvem som er hvem.
      return { s, løype, splitter: splittene(s, løype), tildelt: like.length === 1 ? like[0] : undefined }
    })
    return rader.length > 0 ? [{ gruppe, rader }] : []
  })
}

type Utfall = 'ok' | 'ute' | 'for sent' | 'ikke i mål' | 'mangler post' | 'fri rekkefølge'

/** Det samme som står i dialogen der plassen mangler. */
export function utfall({ s, løype }: Rad): Utfall {
  const r = s.resultat
  if (s.status === 'ok') return 'ok'
  if (s.status === 'underveis') return 'ute'
  if (s.poeng?.forSent) return 'for sent'
  if (!r.ferdig || erPoengløp(løype) || r.tider.at(-1) == null) return 'ikke i mål'
  return iRekkefølge(r) ? 'mangler post' : 'fri rekkefølge'
}

// --- CSV --------------------------------------------------------------------------

const to = (n: number) => String(n).padStart(2, '0')

/** «0:45:12». Uten timene ville et regneark lest «45:12» som 45 timer og 12 minutter. */
export function regnearktid(sekunder: number | null | undefined): string {
  if (sekunder === null || sekunder === undefined) return ''
  const s = Math.max(0, Math.round(sekunder))
  return `${Math.floor(s / 3600)}:${to(Math.floor((s % 3600) / 60))}:${to(s % 60)}`
}

const dato = (d: Date) => `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())}`
const klokke = (d: Date) => `${to(d.getHours())}:${to(d.getMinutes())}:${to(d.getSeconds())}`
/** Starten som tidspunkt, eller `null` når den ikke er kjent. */
const starten = (r: Løpsresultat) => (r.start > 0 ? new Date(r.start * 1000) : null)

export const UTFALL: Record<Utfall, string> = {
  ok: 'Godkjent',
  ute: 'Ute',
  'for sent': 'For sent i mål',
  'ikke i mål': 'Ikke i mål',
  'mangler post': 'Mangler post',
  'fri rekkefølge': 'Fri rekkefølge',
}

export const KILDER = { eventor: 'Brikke (Eventor)', fil: 'Spor fra fil', klokke: 'Klokke' }

/** Hvordan tidene er kommet til, med postene det gjelder: «Stemplet for hånd (31, 34)». */
export function merknader({ s, løype }: Rad): string {
  const r = s.resultat
  const poster = stemplingsposter(løype)
  const per = new Map<string, string[]>()
  const legg = (tekst: string, i: number) =>
    per.set(tekst, [...(per.get(tekst) ?? []), poster[i]?.[3] === 'm' ? 'mål' : (poster[i]?.[0] ?? '')])
  r.tider.forEach((_, i) => {
    const merke = postmerke(r, i)
    if (merke) legg(merke.tekst, i)
  })
  s.strekk.forEach((x, i) => x.hjelp && legg('Hjelp på klokka fram til', i))
  return [
    ...(r.valgtGafling && r.gafling ? [`Valgte ${r.valgtGafling} på klokka, men sporet viser ${r.gafling.kode}`] : []),
    ...[...per].map(([tekst, koder]) => `${tekst} (${koder.join(', ')})`),
  ].join('; ')
}

/**
 * Resultatene som tabell, overskriften først: én rad per løper, med strekktiden
 * og tiden så langt ved hver post bak. Kolonner ingen har noe i, er ikke med.
 */
export function resultattabell(løp: LøpMedResultater): string[][] {
  const grupper = gruppene(løp)
  const drag = new Map(
    grupper.flatMap(({ gruppe }) =>
      (dragliste(gruppe.resultater, gruppe.varianter) ?? []).map((d) => [d.resultat.id, d.drag] as const),
    ),
  )
  const antallDrag = Math.max(0, ...[...drag.values()].map((d) => d.length))
  const kolonner: [navn: string, verdi: (rad: Rad, gruppe: Resultatgruppe) => string, valgfri?: true][] = [
    ['Klasse', (_, g) => g.navn],
    ['Løype', ({ løype }) => løype.gafling?.navn ?? løype.navn],
    ['Gafling', ({ løype }) => løype.gafling?.kode ?? '', true],
    ['Plass', ({ s }) => String(s.plass ?? '')],
    ['Startnr', ({ tildelt }) => tildelt?.startnr ?? '', true],
    ['Navn', ({ s }) => s.resultat.navn],
    ['Klubb', ({ s }) => s.resultat.klubb ?? '', true],
    ['Lag', ({ tildelt }) => tildelt?.lag ?? '', true],
    ['Status', (rad) => UTFALL[utfall(rad)]],
    ['Poengsum', ({ s }) => (s.poeng ? String(s.poeng.sum) : ''), true],
    ['Trekk', ({ s }) => (s.poeng ? String(s.poeng.trekk) : ''), true],
    ['Tid', ({ s }) => regnearktid(s.tid)],
    ['Etter', ({ s }) => (s.poeng ? '' : regnearktid(s.bak))],
    [
      'Start',
      ({ s }) => {
        const d = starten(s.resultat)
        return d ? `${dato(d)} ${klokke(d)}` : ''
      },
    ],
    ...Array.from({ length: antallDrag }, (_, i): (typeof kolonner)[number] => [
      `Drag ${i + 1}`,
      ({ s }) => regnearktid(drag.get(s.resultat.id)?.[i]?.tid),
    ]),
    ['Kilde', ({ s: { resultat: r } }) => KILDER[r.kilde ?? 'klokke'] + (r.spor ? ' og spor' : '')],
    ['Merknad', merknader, true],
  ]
  const rader = grupper.flatMap(({ gruppe, rader }) => rader.map((rad) => ({ rad, gruppe })))
  const med = kolonner.filter(([, verdi, valgfri]) => !valgfri || rader.some(({ rad, gruppe }) => verdi(rad, gruppe)))
  const flest = Math.max(0, ...rader.map(({ rad }) => rad.splitter.length))
  return [
    [
      ...med.map(([navn]) => navn),
      ...Array.from({ length: flest }, (_, i) => [`Post ${i + 1}`, `Strekk ${i + 1}`, `Tid ${i + 1}`]).flat(),
    ],
    ...rader.map(({ rad, gruppe }) => [
      ...med.map(([, verdi]) => verdi(rad, gruppe)),
      ...Array.from({ length: flest }, (_, i) => {
        const p = rad.splitter[i]
        return p ? [p.mål ? 'Mål' : p.kode, regnearktid(p.strekk), regnearktid(p.tid)] : ['', '', '']
      }).flat(),
    ]),
  ]
}

// --- IOF XML ----------------------------------------------------------------------

const IOF_STATUS: Record<Utfall, string> = {
  ok: 'OK',
  ute: 'Active',
  'for sent': 'OverTime',
  'ikke i mål': 'DidNotFinish',
  'mangler post': 'MissingPunch',
  // Alle postene er tatt, men ikke slik løypa sier.
  'fri rekkefølge': 'MissingPunch',
}

/** «2026-12-27T17:06:05+01:00»: lokal tid med sonen, så den er rett også der sonen ikke leses. */
function isotid(d: Date): string {
  const sone = -d.getTimezoneOffset()
  const n = Math.abs(sone)
  return `${dato(d)}T${klokke(d)}${sone < 0 ? '-' : '+'}${to(Math.floor(n / 60))}:${to(n % 60)}`
}

/** Etternavnet er det siste ordet, som på resultatsida. Med ett ord er det fornavnet. */
function navnedeler(navn: string): { for: string; etter: string } {
  const ord = navn.trim().split(/\s+/)
  const etter = ord.length > 1 ? ord.pop()! : ''
  return { for: ord.join(' '), etter }
}

/** Ett element med tekst, eller ingenting når den er tom. */
const el = (inn: number, navn: string, verdi: string | number | null | undefined): string[] =>
  verdi === null || verdi === undefined || verdi === ''
    ? []
    : [`${'  '.repeat(inn)}<${navn}>${xml(String(verdi))}</${navn}>`]

function iofLøype(l: Løpsløype, inn: number): string[] {
  const luft = '  '.repeat(inn)
  return [
    `${luft}<Course>`,
    ...el(inn + 1, 'Name', l.navn),
    ...el(inn + 1, 'CourseFamily', l.gafling?.navn),
    ...(l.lengde > 0 && !erPoengløp(l) ? el(inn + 1, 'Length', l.lengde) : []),
    ...el(inn + 1, 'NumberOfControls', l.poster.filter((p) => p[3] === 'p').length),
    `${luft}</Course>`,
  ]
}

function iofLøper(rad: Rad, original: Løpsresultat | undefined): string[] {
  const { s, løype, splitter, tildelt } = rad
  const r = s.resultat
  const hva = utfall(rad)
  const { for: fornavn, etter } = navnedeler(r.navn)
  const start = starten(r)
  // Klokkeslettet i mål er det virkelige, også når tiden er uten pauser.
  const iMål = løype.poster.at(-1)?.[3] === 'm' ? (original ?? r).tider.at(-1) : null
  return [
    '    <PersonResult>',
    '      <Person>',
    ...(r.eventorPerson ? [`        <Id type="Eventor">${xml(r.eventorPerson)}</Id>`] : []),
    '        <Name>',
    // Skjemaet krever begge, også når den ene er tom.
    `          <Family>${xml(etter)}</Family>`,
    `          <Given>${xml(fornavn)}</Given>`,
    '        </Name>',
    '      </Person>',
    ...(r.klubb ? ['      <Organisation>', ...el(4, 'Name', r.klubb), '      </Organisation>'] : []),
    '      <Result>',
    ...el(4, 'BibNumber', tildelt?.startnr),
    ...el(4, 'StartTime', start && isotid(start)),
    ...el(4, 'FinishTime', start && iMål != null ? isotid(new Date((r.start + iMål) * 1000)) : null),
    ...el(4, 'Time', s.tid),
    ...(s.poeng ? [] : el(4, 'TimeBehind', s.bak)),
    ...el(4, 'Position', s.plass),
    ...el(4, 'Status', IOF_STATUS[hva]),
    ...(s.poeng ? [`        <Score type="Points">${s.poeng.sum}</Score>`] : []),
    ...(løype.gafling ? iofLøype(løype, 4) : []),
    ...splitter.flatMap((p) => {
      // Den som er ute, har ikke bommet på posten ennå.
      if (p.mål || (!p.tatt && hva === 'ute')) return []
      return [
        p.tatt ? '        <SplitTime>' : '        <SplitTime status="Missing">',
        ...el(5, 'ControlCode', p.kode),
        ...(p.tatt ? el(5, 'Time', p.tid) : []),
        '        </SplitTime>',
      ]
    }),
    '      </Result>',
    '    </PersonResult>',
  ]
}

/** Resultatene som IOF XML 3.0 `ResultList`, én klasse per gruppe i resultatlista. */
export function resultatXml(løp: LøpMedResultater, laget: Date): string {
  const grupper = gruppene(løp)
  const original = new Map(løp.resultater.map((r) => [r.id, r]))
  const starter = grupper.flatMap(({ rader }) => rader.map((x) => x.s.resultat.start)).filter((t) => t > 0)
  const ute = grupper.some(({ rader }) => rader.some((x) => x.s.status === 'underveis'))
  const brukt = new Set<string>()
  const linjer = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<ResultList xmlns="http://www.orienteering.org/datastandard/3.0"',
    '            xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    // Med noen ute er lista et øyeblikksbilde.
    `            iofVersion="3.0" createTime="${isotid(laget)}" creator="O-løyper" status="${ute ? 'Snapshot' : 'Complete'}">`,
    '  <Event>',
    ...el(2, 'Name', løp.tittel),
  ]
  if (starter.length > 0) {
    const første = new Date(starter.reduce((a, b) => Math.min(a, b)) * 1000)
    linjer.push('    <StartTime>', ...el(3, 'Date', dato(første)), '    </StartTime>')
  }
  linjer.push('  </Event>')
  for (const { gruppe, rader } of grupper) {
    // Den samme klassen i to løyper er to klasser i lista.
    const { løype } = gruppe
    const navn = brukt.has(gruppe.navn) ? `${gruppe.navn} (${løype.gafling?.navn ?? løype.navn})` : gruppe.navn
    brukt.add(navn)
    linjer.push(
      '  <ClassResult>',
      '    <Class>',
      ...el(3, 'Name', navn),
      '    </Class>',
      // Er løypa gaflet, står gaflingen ved hver løper.
      ...(løype.gafling ? [] : iofLøype(løype, 2)),
      ...rader.flatMap((rad) => iofLøper(rad, original.get(rad.s.resultat.id))),
      '  </ClassResult>',
    )
  }
  linjer.push('</ResultList>', '')
  return linjer.join('\n')
}
