/**
 * Valgene i utskriftsdialogen, og hva de blir til: utsnitt og ark.
 *
 * Holdt utenfor dialogen så det kan regnes på og testes uten et skjermbilde.
 * Dialogen viser det som kommer ut herfra før PDF-en lages — om løypa får plass
 * på arket, er noe man vil vite før man står ved skriveren.
 */
import { visesUtenLøype } from '../kutting'
import type { Paatrykk } from '../kartnorm'
import { vindusark, type Kartoppsett } from '../kartoppsett'
import { boks as boksRundt, hvittUtenfor, kartfaste, nøkkelhull, objekterIVisningen } from '../layoutverktoy'
import { allePostIderILøype, harGafling, variantLøype } from '../gafling'
import { ekstraposterI } from '../klypeo'
import { delErMed, delNavn, delvisning, dragnavn, løypedeler, utskriftForDel, valgteDrag } from '../loypedeler'
import type { Boks, Course, EventData, Kartobjekt, Utskrift, Delvalg } from '../types'
export type { Boks }
import { midtlinje } from '../korridor'
import type { Kartfilter } from './kartfilter'
import type { Symboljustering } from './symboljustering'
import type { Nordlinjevalg } from './nordlinjevalg'
import type { Teknikkmaske } from './teknikkmaske'
import { medKartformen, sirkelradius, type Kartform } from './dreining'
import type { Lilla } from './loypeTegner'
import type { Pergruppe, Strekgruppe } from './strektynning'
import { layoutPåArket, type Arkplass } from '../layoutPaArket'

/** Arket: som i det lagrede utsnittet, en fast størrelse, eller akkurat så stort som utsnittet. */
export type Papirvalg = 'fil' | 'a4-stående' | 'a4-liggende' | 'a3-stående' | 'a3-liggende' | 'utsnitt'

export interface Utskriftsvalg {
  /** `null` er alle postene. */
  løypeId: string | null
  /** Variantkode for en gaflet løype (f.eks. «AB»), eller `null`/utelatt. */
  variant?: string | null
  /** Del av en flerdelt løype (0 = Del 1), eller dragene som er med på arket. `null`/utelatt er hele løypa. */
  del?: Delvalg | null
  målestokk: number
  papir: Papirvalg
  lilla: Lilla
  /**
   * Midten av arket, når det er flyttet for hånd i forhåndsvisningen. Går
   * foran utsnittet fra fila og midten av løypa.
   */
  midt?: { x: number; y: number }
  /**
   * Midten av arket layouten er lagt ut på, når arket er dratt eller flyttet
   * med pilene i forhåndsvisningen. Layouten flyttes da med arket. Uten den
   * står layouten der den er lagt ut, også når `midt` er satt — som når
   * flere løyper skal på det samme arket.
   */
  lagtVed?: { x: number; y: number }
  /**
   * Hvor langt layouten er flyttet på arket i utskriften, i millimeter på
   * papiret (x mot høyre, y nedover), når kart, løype og layout er dratt
   * sammen («Alt»). Går foran det løypefila sier (`Utskrift.layoutFlytt`).
   */
  layoutFlytt?: { x: number; y: number }
  /**
   * Feltet løypa får når flere løyper deler ett ark, i millimeter. Går foran
   * arkvalget: feltet er «arket» løypa plasseres på.
   */
  felt?: { bredde: number; høyde: number }
  /**
   * Løypa får et ark for seg, også når de andre deler ark («Løyper per
   * ark»): en lang løype på et helt ark, de korte to og to. Uten felles ark
   * betyr det ingenting.
   */
  egetArk?: boolean
  /**
   * Trykket løypa har for seg selv: lilla og strektykkelsen i kartet. Uten
   * det gjelder valgene under «Trykk» for alle løypene. Settes for hele
   * løypa, med alle deler og varianter.
   */
  trykk?: Trykkvalg
}

/** Valgene under «Trykk» i utskriften. */
export interface Trykkvalg {
  lilla: Lilla
  /** Fargen på løypetrykket (CMYK), når den ikke er kartets, se lib/loypefarge.ts. */
  løypefarge?: string
  /** Strekforstørrelsen kartstrekene tynnes til, eller `null` for ren forstørrelse. */
  strek: number | null
  grupper: Strekgruppe[]
  /** Egen strekforstørrelse for enkelte grupper; de andre har `strek`. */
  perGruppe?: Pergruppe
  /** Symbolgrupper som er tatt bort, og gråtoner, se kartfilter.ts. */
  filter?: Kartfilter
  /** Golf, smultring eller blinde strekk, se teknikkmaske.ts. */
  maske?: Teknikkmaske
  /** Rotert og rundt kart, se dreining.ts. */
  form?: Kartform
  /** Strekbredder, tagger og overtrykk på enkelte symboler, se symboljustering.ts. */
  symboler?: Symboljustering
  /** Nordlinjenes farge, tetthet og klipp, se nordlinjevalg.ts. */
  nordlinjer?: Nordlinjevalg
}

/** Flere løyper på samme ark: arket, hvor mange felt, og retningen på feltene. */
export interface Samlevalg {
  ark: 'a4' | 'a3'
  antall: 2 | 3 | 4 | 6 | 8
  felt: 'stående' | 'liggende'
  /**
   * Navnet på et kartoppsett med kartvinduer. Da er feltene vinduene i
   * oppsettet, og layouten deres står én gang på arket; `antall` og `felt`
   * gjelder ikke.
   */
  oppsett?: string
}

/** Arket flere løyper deler, i millimeter, og rutenettet av felt på det. */
export interface Samleark {
  bredde: number
  høyde: number
  kolonner: number
  rader: number
  /**
   * Kartvinduene fra et kartoppsett, i millimeter fra arkets nedre venstre
   * hjørne. Går foran rutenettet.
   */
  vinduer?: Boks[]
  /**
   * Layouten som står én gang på hvert ark: det som er felles, og det som
   * hører til hvert vindu. Løypenes egen layout er ikke med.
   */
  layout?: { felles: Kartobjekt[]; perVindu: Kartobjekt[][] }
}

/**
 * Arket et kartoppsett med kartvinduer gir, på A4 eller A3. Arket ligger
 * som oppsettet er laget for, og ellers liggende.
 */
export function arkMedVinduer(ark: 'a4' | 'a3', oppsett: Kartoppsett): Samleark {
  const [kort, lang] = ark === 'a3' ? [297, 420] : [210, 297]
  const stående = oppsett.ark ? oppsett.ark.høyde > oppsett.ark.bredde : false
  const mål = stående ? { bredde: kort, høyde: lang } : { bredde: lang, høyde: kort }
  const v = vindusark(oppsett, mål)
  let nr = 0
  const medId = (objekter: Omit<Kartobjekt, 'id'>[]): Kartobjekt[] =>
    objekter.map((o) => ({ ...o, id: `ark-${++nr}` }))
  return {
    ...mål,
    kolonner: v.vinduer.length,
    rader: 1,
    vinduer: v.vinduer,
    layout: { felles: medId(v.felles), perVindu: v.perVindu.map(medId) },
  }
}

/** Hvor mange løyper (eller deler) ett ark har plass til. */
export function perArk(ark: Samleark): number {
  return ark.vinduer?.length || ark.kolonner * ark.rader
}

/** Et ark i utskriften når løypene deler ark: et felles ark, eller én løype på et ark for seg. */
export interface Arkfordeling {
  /** Løypa står alene på arket, med arket sitt eget valg. */
  eget: boolean
  /** Sidene på arket (indekser i rekkefølgen løypene kom), i feltenes rekkefølge. */
  sider: number[]
}

/**
 * Hvilke løyper som havner på hvilket ark. Løypene med eget ark får ett hver;
 * de andre fyller de felles arkene i rekkefølge, `perArk` på hvert. Arkene
 * står der den første løypa på dem står i rekkefølgen, så en lang løype
 * mellom to korte kommer etter arket de to deler.
 */
export function arkfordeling(egne: boolean[], perArk: number): Arkfordeling[] {
  const ut: Arkfordeling[] = []
  let åpent: Arkfordeling | null = null
  for (const [i, eget] of egne.entries()) {
    if (eget) {
      ut.push({ eget: true, sider: [i] })
      continue
    }
    if (!åpent || åpent.sider.length >= perArk) {
      åpent = { eget: false, sider: [] }
      ut.push(åpent)
    }
    åpent.sider.push(i)
  }
  return ut
}

/**
 * Rutene valgene gir, og om arket ligger eller står. Stående ruter ligger side
 * om side på et liggende ark, og liggende over hverandre på et stående; med
 * fire ruter har de samme retning som arket.
 */
export function rutenett({ antall, felt }: Pick<Samlevalg, 'antall' | 'felt'>): {
  kolonner: number
  rader: number
  stående: boolean
} {
  const [lange, korte] = { 2: [2, 1], 3: [3, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2] }[antall] as [number, number]
  const iStående = felt === 'stående'
  return {
    ...(iStående ? { kolonner: lange, rader: korte } : { kolonner: korte, rader: lange }),
    stående: antall === 4 ? iStående : !iStående,
  }
}

/** Arket og rutenettet valgene gir. */
export function samleark(valg: Samlevalg): Samleark {
  const [kort, lang] = valg.ark === 'a3' ? [297, 420] : [210, 297]
  const { stående, ...ruter } = rutenett(valg)
  return { ...(stående ? { bredde: kort, høyde: lang } : { bredde: lang, høyde: kort }), ...ruter }
}

/**
 * Størrelsen på felt nummer `i` (i rekkefølgen løypene fyller arkene), i
 * millimeter. I et rutenett er alle like store.
 */
export function feltstørrelse(ark: Samleark, i = 0): { bredde: number; høyde: number } {
  const v = ark.vinduer?.length ? ark.vinduer[i % ark.vinduer.length]! : null
  if (v) return { bredde: v.maxX - v.minX, høyde: v.maxY - v.minY }
  return { bredde: ark.bredde / ark.kolonner, høyde: ark.høyde / ark.rader }
}

/**
 * Hvor felt nummer `i` står: hvilket ark, og nedre venstre hjørne i millimeter
 * fra arkets nedre venstre hjørne. Feltene fylles fra venstre mot høyre, og
 * ovenfra og ned.
 */
export function feltplass(ark: Samleark, i: number): { ark: number; x: number; y: number } {
  if (ark.vinduer?.length) {
    const v = ark.vinduer[i % ark.vinduer.length]!
    return { ark: Math.floor(i / ark.vinduer.length), x: v.minX, y: v.minY }
  }
  const perArk = ark.kolonner * ark.rader
  const k = i % perArk
  const felt = feltstørrelse(ark)
  return {
    ark: Math.floor(i / perArk),
    x: (k % ark.kolonner) * felt.bredde,
    y: ark.høyde - (Math.floor(k / ark.kolonner) + 1) * felt.høyde,
  }
}

/** «2 ruter på A4 (A5)» og liknende, til valget og overskriften. */
export function samlenavn(valg: Pick<Samlevalg, 'ark' | 'antall'>): string {
  const nr = { 2: 1, 3: null, 4: 2, 6: null, 8: 3 }[valg.antall]
  // Tre og seks ruter har ikke noe A-format, bare mål.
  const { bredde, høyde } = feltstørrelse(samleark({ ...valg, felt: 'stående' }))
  const mål = nr === null ? `${Math.round(bredde)} × ${Math.round(høyde)} mm` : `A${(valg.ark === 'a3' ? 3 : 4) + nr}`
  return `${valg.antall} ruter på ${valg.ark.toUpperCase()} (${mål})`
}

export interface Utskriftsoppsett {
  /** Den delen av kartet som kommer med, i kartets millimeter. */
  utsnitt: Boks
  /** Arket i millimeter. */
  papir: { bredde: number; høyde: number }
  /** Hvor stor løypa med layout blir på arket, i millimeter, med luft rundt. */
  innhold: { bredde: number; høyde: number }
  /**
   * Hvor stor løypa selv er på arket, i millimeter: postene, knekkene og
   * spesialsymbolene, uten layout og uten luft. `null` uten løype.
   */
  løype: { bredde: number; høyde: number } | null
  /**
   * Plassen løypa har på arket, i millimeter: innenfor det skriveren når, og
   * innenfor hullet i et hvitt felt som dekker alt utenfor ramma.
   */
  plass: { bredde: number; høyde: number }
  /** Om layouten dekker alt utenfor ei ramme med hvitt, så plassen er innenfor den. */
  ramme: boolean
  /** Om løypa holder seg innenfor `plass`. */
  løypaPasser: boolean
  /** Om layouten holder seg innenfor arket. */
  layoutPasser: boolean
  /** Om løypa og layouten får plass på arket. */
  passer: boolean
  /** Om kartet er rundt, så det er sirkelen løypa må holde seg innenfor (`medKartform`). */
  rundt?: boolean
}

const FASTE: Record<string, { bredde: number; høyde: number }> = {
  'a4-stående': { bredde: 210, høyde: 297 },
  'a4-liggende': { bredde: 297, høyde: 210 },
  'a3-stående': { bredde: 297, høyde: 420 },
  'a3-liggende': { bredde: 420, høyde: 297 },
}

export const PAPIRNAVN: Record<Papirvalg, string> = {
  fil: 'Det lagrede utsnittet',
  'a4-stående': 'A4 stående',
  'a4-liggende': 'A4 liggende',
  'a3-stående': 'A3 stående',
  'a3-liggende': 'A3 liggende',
  utsnitt: 'Tilpasset utsnittet',
}

/** Luft rundt løypa når arket lages etter den, i millimeter på arket. */
const LUFT_MM = 15
/** Det en vanlig skriver ikke klarer å trykke på langs kanten, i millimeter. */
const SKRIVERKANT_MM = 5
/** Hvor langt layouten kan gå utenfor arket før det sies fra, i millimeter på arket. */
const LAYOUTSLINGRING_MM = 1

function løypa(event: EventData, løypeId: string | null): Course | null {
  return løypeId === null ? null : (event.courses.find((c) => c.id === løypeId) ?? null)
}

/** Utskriftsoppsettet løypefila har for løypa (eller delen), eller for alle postene. */
function fraFil(event: EventData, løypeId: string | null, del?: Delvalg | null) {
  return utskriftForDel(event, løypeId, del)
}

/** Papirvalgene som gir mening for løypa: det lagrede utsnittet bare når løypa har et. */
export function papirvalg(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
): Papirvalg[] {
  const faste: Papirvalg[] = ['a4-liggende', 'a4-stående', 'a3-liggende', 'a3-stående', 'utsnitt']
  return fraFil(event, løypeId, del)?.område ? ['fil', ...faste] : faste
}

/**
 * Valgene dialogen åpner med: det løypefila sier, og ellers A4 i den retningen
 * løypa ligger.
 */
export function standardvalg(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  del?: Delvalg | null,
): Utskriftsvalg {
  const fil = fraFil(event, løypeId, del)
  const målestokk = fil?.målestokk ?? paatrykk.utskriftsmålestokk
  const valg: Utskriftsvalg = {
    løypeId,
    ...(del !== undefined && del !== null ? { del } : {}),
    målestokk,
    papir: 'a4-liggende',
    lilla: 'under',
  }
  if (event.blandLilla === false) valg.lilla = 'over'
  if (fil?.område) return { ...valg, papir: 'fil' }

  const boks = omPåtrykket(event, løypeId, del)
  if (boks && boks.maxY - boks.minY > boks.maxX - boks.minX) valg.papir = 'a4-stående'
  return valg
}

/**
 * Boksen rundt alt som hører til løypa (eller en del av den): postene,
 * knekkene, spesialsymbolene og layouten. `null` når det ikke er noe å trykke.
 */
export function omPåtrykket(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
  variant?: string | null,
): Boks | null {
  return samlet([omLøypa(event, løypeId, del, variant), omLayouten(event, løypeId, del)])
}

/**
 * Midten et ark uten plassering legges over: midt i boksen rundt løypa og
 * layouten som står fast i kartet. Layout som følger arket (med `arkmidt`),
 * er ikke med: den står der arket står, og var den med, flyttet arket seg
 * hver gang et hvitt felt eller en tekst på arket ble dratt. `null` når det
 * ikke er noe å trykke.
 */
export function standardArkmidt(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
  variant?: string | null,
): { x: number; y: number } | null {
  const fast = event.objekter?.some((o) => o.arkmidt)
    ? { ...event, objekter: event.objekter.filter((o) => !o.arkmidt) }
    : event
  const b =
    samlet([omLøypa(event, løypeId, del, variant), omLayouten(fast, løypeId, del)]) ??
    omPåtrykket(event, løypeId, del, variant)
  return b ? midten(b) : null
}

/**
 * Boksen rundt postene, knekkene og spesialsymbolene i løypa — det som må
 * være innenfor arket. Layouten er ikke med: den er lagt på arket, og står
 * der arket står.
 */
export function omLøypa(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
  variant?: string | null,
): Boks | null {
  const punkter = løypepunkter(event, løypeId, del, variant)
  return punkter.length > 0 ? boksRundt(punkter) : null
}

/** Punktene `omLøypa` legger boksen rundt: postene, knekkene, symbolene og korridorene. */
export function løypepunkter(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
  variant?: string | null,
): { x: number; y: number }[] {
  const løype = løypa(event, løypeId)
  const effektiv = løype && variant && harGafling(løype) ? variantLøype(event, løype, variant) : løype
  const visning = effektiv && !(harGafling(løype) && !variant) ? delvisning(event, effektiv, del) : null
  const med = !løype
    ? null
    : harGafling(løype) && !variant
      ? new Set(allePostIderILøype(løype))
      : visning
        ? new Set([
            ...visning.poster.map((c) => c.id),
            ...(visning.ekstraMål ? [visning.ekstraMål.id] : []),
            ...ekstraposterI(løype, visning.poster.map((c) => c.id)),
          ])
        : null
  const gjelderSymbol = (løyper?: string[], deler?: Record<string, number[]>) => {
    if (!løype) return true
    if (løyper && !løyper.includes(løype.id)) return false
    return delErMed(deler?.[løype.id], del)
  }

  const punkter: { x: number; y: number }[] = []
  for (const c of event.controls) if (!med || med.has(c.id)) punkter.push(c)
  for (const leg of event.legs ?? []) {
    if (med && med.has(leg.fromId) && med.has(leg.toId)) punkter.push(...leg.bends)
  }
  for (const s of event.symboler ?? []) {
    if ((løype || visesUtenLøype(s)) && gjelderSymbol(s.løyper, s.deler)) punkter.push(...s.punkter)
  }
  // En korridor ligger på kartet, og er en del av løypa — eller hele løypa,
  // når den ikke har poster.
  for (const o of objekterIVisningen(event.objekter, løypeId, del)) {
    if (o.art !== 'korridor') continue
    const halv = Math.max(0, ...(o.bredder ?? [])) / 2
    for (const q of midtlinje(o)) {
      punkter.push({ x: q.x - halv, y: q.y - halv }, { x: q.x + halv, y: q.y + halv })
    }
  }
  return punkter
}

/**
 * Boksen rundt layouten som vises med løypa (eller delen): tekst, rammer,
 * hvite felt, bilder og hjørnet av postbeskrivelsen. Med `utenHvitt` er
 * vanlige hvite felt ikke med — de kan gå ut over kanten av arket uten at
 * noe går tapt, bare hullet i et nøkkelhull teller.
 */
export function omLayouten(
  event: EventData,
  løypeId: string | null,
  del?: Delvalg | null,
  utenHvitt = false,
): Boks | null {
  const punkter: { x: number; y: number }[] = []
  const vises = objekterIVisningen(event.objekter, løypeId, del)
  // Hvite felt som dekker terreng, ligger på kartet og kan gjerne gå utenfor arket.
  const påKartet = kartfaste(vises, løypeId)
  for (const o of vises) {
    if (påKartet.has(o.id)) continue
    const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter)?.indre : undefined
    if (utenHvitt && o.art === 'whiteout' && !hull) continue
    // Postbeskrivelsen har bare hjørnet og rutestørrelsen; hvor stor den
    // blir, avhenger av løypa, og er ikke med her.
    // Et hvitt felt som dekker alt utenfor et område, går ut til kanten av
    // hele kartet. Det er hullet som er kartet som skal vises; resten er
    // hvitt uansett og trenger ikke plass på arket.
    punkter.push(...(hull ?? o.punkter))
  }
  return punkter.length > 0 ? boksRundt(punkter) : null
}

/**
 * Hullet kartet vises gjennom, når layouten har hvite felt som dekker alt
 * utenfor et område. Med flere slike felt er det bare der hullene overlapper
 * at kartet synes. `null` uten slike felt.
 */
export function kartvinduet(event: EventData, løypeId: string | null, del?: Delvalg | null): Boks | null {
  let ut: Boks | null = null
  for (const o of objekterIVisningen(event.objekter, løypeId, del)) {
    const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter)?.indre : undefined
    if (!hull) continue
    const b = boksRundt(hull)
    ut = ut
      ? {
          minX: Math.max(ut.minX, b.minX),
          minY: Math.max(ut.minY, b.minY),
          maxX: Math.min(ut.maxX, b.maxX),
          maxY: Math.min(ut.maxY, b.maxY),
        }
      : b
  }
  return ut
}

function samlet(bokser: (Boks | null)[]): Boks | null {
  let ut: Boks | null = null
  for (const b of bokser) {
    if (!b) continue
    ut = ut
      ? {
          minX: Math.min(ut.minX, b.minX),
          minY: Math.min(ut.minY, b.minY),
          maxX: Math.max(ut.maxX, b.maxX),
          maxY: Math.max(ut.maxY, b.maxY),
        }
      : b
  }
  return ut
}

/** Midten av en boks. */
function midten(b: Boks): { x: number; y: number } {
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }
}

/**
 * Den delen av kartet et ark dekker når det står med midten i `midt`, i
 * kartets millimeter.
 */
export function arkutsnitt(
  midt: { x: number; y: number },
  papir: { bredde: number; høyde: number },
  forstørrelse: number,
): Boks {
  const halvB = papir.bredde / forstørrelse / 2
  const halvH = papir.høyde / forstørrelse / 2
  return { minX: midt.x - halvB, minY: midt.y - halvH, maxX: midt.x + halvB, maxY: midt.y + halvH }
}

/** Kanten skriveren ikke når, i kartets millimeter når arket forstørres så mye. */
export function skriverkant(forstørrelse: number): number {
  return SKRIVERKANT_MM / forstørrelse
}

/**
 * Utskriftsoppsettet som lagres når arket er plassert for hånd i kartet:
 * utsnittet arket dekker, arket og målestokken. Samme form som Purple Pen
 * lagrer i `<print-area>`, så fila åpnes med det samme utsnittet der.
 */
export function plassertUtskrift(
  midt: { x: number; y: number },
  papir: { bredde: number; høyde: number },
  målestokk: number,
  paatrykk: Paatrykk,
): Utskrift {
  return {
    område: arkutsnitt(midt, papir, paatrykk.kartmålestokk / målestokk),
    ark: { bredde: papir.bredde, høyde: papir.høyde },
    målestokk,
  }
}

/**
 * Hvor langt layouten står flyttet på arket: fra utskriften, ellers fra
 * løypefila. Bare på et ark med fast størrelse; et ark laget etter innholdet
 * og et felt på et felles ark har ingen.
 */
export function layoutFlyttFor(event: EventData, valg: Utskriftsvalg): { x: number; y: number } | null {
  if (valg.papir === 'utsnitt' || valg.felt) return null
  const f = valg.layoutFlytt ?? fraFil(event, valg.løypeId, valg.del)?.layoutFlytt
  return f && (f.x !== 0 || f.y !== 0) ? f : null
}

/**
 * Arket layouten legges på, med layouten flyttet på papiret: den legges på
 * et tenkt ark med midten forskjøvet, så den står `flytt` millimeter fra der
 * den ellers ville stått. Layout uten merket ark regnes som lagt ut på det
 * virkelige arket, og flyttes like langt.
 */
export function medLayoutFlytt(ark: Arkplass, flytt: { x: number; y: number } | null | undefined): Arkplass {
  if (!flytt || (flytt.x === 0 && flytt.y === 0)) return ark
  const k = ark.målestokk / ark.kartmålestokk
  return {
    ...ark,
    midt: { x: ark.midt.x + flytt.x * k, y: ark.midt.y - flytt.y * k },
    lagtVed: ark.lagtVed ?? ark.midt,
  }
}

/** Utsnittet og arket valgene gir. Kaster når det ikke er noe å trykke. */
export function utskriftsoppsett(
  event: EventData,
  valg: Utskriftsvalg,
  paatrykk: Paatrykk,
): Utskriftsoppsett {
  const forstørrelse = paatrykk.kartmålestokk / valg.målestokk
  const fil = fraFil(event, valg.løypeId, valg.del)
  const påtrykk = omPåtrykket(event, valg.løypeId, valg.del, valg.variant)
  const område = fil?.område
  if (!påtrykk && !område) {
    throw new Error('Det er ingen poster å skrive ut.')
  }

  // Løypa med luft rundt. Uten løype er det bare utsnittet fra fila.
  const luft = LUFT_MM / forstørrelse
  const medLuft = (b: Boks): Boks => ({
    minX: b.minX - luft,
    minY: b.minY - luft,
    maxX: b.maxX + luft,
    maxY: b.maxY + luft,
  })
  const rundt: Boks = påtrykk ? medLuft(påtrykk) : område!
  const størrelse = (b: Boks) => ({
    bredde: (b.maxX - b.minX) * forstørrelse,
    høyde: (b.maxY - b.minY) * forstørrelse,
  })
  const kjerne = omLøypa(valg.felt ? utenFellesSymboler(event, valg) : event, valg.løypeId, valg.del, valg.variant)
  const løype = kjerne ? størrelse(kjerne) : null
  /**
   * Layouten lagt på arket med midten i `midt`, i målestokken det skrives ut
   * i. Uten `papir` er arket laget etter innholdet, og bare målestokken følges.
   */
  const påArket = (midt: { x: number; y: number }, papir?: { bredde: number; høyde: number }) => {
    const vanlig = valg.felt ? vanligPapir(event, valg, paatrykk) : null
    const ark: Arkplass = {
      midt,
      // Et ark laget etter innholdet har ingen plass layouten følger.
      ...(papir && valg.midt && valg.lagtVed ? { lagtVed: valg.lagtVed } : {}),
      målestokk: valg.målestokk,
      kartmålestokk: paatrykk.kartmålestokk,
      ...(papir ? { papir } : {}),
      ...(vanlig ? { vanligPapir: vanlig } : {}),
    }
    return layoutPåArket(
      event,
      valg.løypeId,
      valg.del,
      papir ? medLayoutFlytt(ark, layoutFlyttFor(event, valg)) : ark,
      paatrykk.utskriftsmålestokk,
    )
  }

  if (valg.papir === 'utsnitt' && !valg.felt) {
    // Arket lages etter løypa og layouten. Layouten som er lagt ut for en
    // annen målestokk, skaleres om midten først; arket står likt rundt den.
    const midt = valg.midt ?? standardArkmidt(event, valg.løypeId, valg.del, valg.variant) ?? midten(rundt)
    const alt = omPåtrykket(påArket(midt), valg.løypeId, valg.del, valg.variant)
    const r = alt ? medLuft(alt) : rundt
    const innhold = valg.midt
      ? størrelse(r)
      : {
          bredde: 2 * Math.max(r.maxX - midt.x, midt.x - r.minX) * forstørrelse,
          høyde: 2 * Math.max(r.maxY - midt.y, midt.y - r.minY) * forstørrelse,
        }
    const utsnitt = arkutsnitt(midt, innhold, forstørrelse)
    const passer = !valg.midt || innenfor(alt, utsnitt, 0)
    return {
      utsnitt,
      papir: innhold,
      innhold,
      løype,
      plass: innhold,
      ramme: false,
      løypaPasser: !valg.midt || innenfor(kjerne, utsnitt, 0),
      layoutPasser: passer,
      passer,
    }
  }
  const innhold = størrelse(rundt)

  const papir = valg.felt
    ? valg.felt
    : valg.papir === 'fil'
      ? (fil?.ark ?? (område ? størrelse(område) : innhold))
      : FASTE[valg.papir]!
  // Arket fylles helt: utsnittet er et ark-stort vindu over kartet. Har
  // løypa et plassert utsnitt — i Purple Pen eller her — står arket der, også
  // når et annet ark eller en annen målestokk er valgt. Ellers står det midt
  // over løypa.
  const utsnitt = arkutsnitt(
    valg.midt ??
      (område && !stårBedreMidtPåLøypa(event, valg, område, kjerne, forstørrelse)
        ? midten(område)
        : valg.felt && kjerne
          ? midten(kjerne)
          : (standardArkmidt(event, valg.løypeId, valg.del, valg.variant) ?? midten(rundt))),
    papir,
    forstørrelse,
  )

  // Løypa får plass når postene, knekkene og symbolene holder seg innenfor
  // det skriveren når — og innenfor ramma, når layouten dekker alt utenfor
  // den med hvitt. Lufta rundt kan gjerne gå utenfor.
  const kant = skriverkant(forstørrelse)
  const skrivbart: Boks = {
    minX: utsnitt.minX + kant,
    minY: utsnitt.minY + kant,
    maxX: utsnitt.maxX - kant,
    maxY: utsnitt.maxY - kant,
  }
  const lagt = påArket(midten(utsnitt), papir)
  const vindu = kartvinduet(lagt, valg.løypeId, valg.del)
  const grense: Boks = vindu
    ? {
        minX: Math.max(skrivbart.minX, vindu.minX),
        minY: Math.max(skrivbart.minY, vindu.minY),
        maxX: Math.min(skrivbart.maxX, vindu.maxX),
        maxY: Math.min(skrivbart.maxY, vindu.maxY),
      }
    : skrivbart
  const plass = {
    bredde: Math.max(0, grense.maxX - grense.minX) * forstørrelse,
    høyde: Math.max(0, grense.maxY - grense.minY) * forstørrelse,
  }
  const løypaPasser = innenfor(kjerne, grense, 0)
  // Layouten er lagt på arket, og står der helt ut til kanten. Går den
  // utenfor, er den lagt for et annet ark eller en annen målestokk — eller
  // arket er flyttet fra den. Litt avrunding får gå. Et hvitt felt kan gå ut
  // over kanten; papiret kutter det.
  const layoutPasser = innenfor(omLayouten(lagt, valg.løypeId, valg.del, true), utsnitt, -LAYOUTSLINGRING_MM / forstørrelse)
  return {
    utsnitt,
    papir,
    innhold,
    løype,
    plass,
    ramme: vindu !== null,
    løypaPasser,
    layoutPasser,
    passer: løypaPasser && layoutPasser,
  }
}

/**
 * Arrangementet uten symbolene som ikke er løypas egne. Ei rute på et felles
 * ark er liten, og et forbudt område som gjelder alle løypene, kan ligge langt
 * unna draget: det skal verken trekke ruta bort fra postene eller gi en
 * advarsel om at løypa ikke får plass.
 */
function utenFellesSymboler(event: EventData, valg: Utskriftsvalg): EventData {
  const id = valg.løypeId
  if (id === null || !event.symboler?.length) return event
  const egne = event.symboler.filter(
    (s) =>
      s.løyper?.includes(id) &&
      (event.courses.length === 1 || s.løyper.length < event.courses.length) &&
      (valg.del == null || (Boolean(s.deler?.[id]?.length) && delErMed(s.deler?.[id], valg.del))),
  )
  return { ...event, symboler: egne }
}

/**
 * Om ei rute på et felles ark skal stå midt på løypa i stedet for der arket i
 * løypefila har midten. Arket i fila er plassert for et helt ark; i ei lita
 * rute faller postene lett utenfor. Et drag som ikke har fått sitt eget
 * utsnitt, har bare arvet arket til hele løypa, og står alltid midt på.
 */
function stårBedreMidtPåLøypa(
  event: EventData,
  valg: Utskriftsvalg,
  område: Boks,
  kjerne: Boks | null,
  forstørrelse: number,
): boolean {
  if (!valg.felt || !kjerne) return false
  const l = løypa(event, valg.løypeId)
  if (l && Array.isArray(valg.del)) return Boolean(valgteDrag(event, variantLøype(event, l, valg.variant), valg.del))
  if (l && typeof valg.del === 'number' && !l.delUtskrift?.[valg.del]) {
    if (løypedeler(event, variantLøype(event, l, valg.variant))[valg.del]?.drag) return true
  }
  const kant = skriverkant(forstørrelse)
  const iRuta = (midt: { x: number; y: number }) => innenfor(kjerne, arkutsnitt(midt, valg.felt!, forstørrelse), kant)
  return !iRuta(midten(område)) && iRuta(midten(kjerne))
}

/**
 * Den største målestokken blant `målestokker` der løypa får plass på arket
 * (eller i feltet) når den står midt på — og midten den da må ha. Bare
 * målestokker som er like store som eller mindre enn den valgte er med: dette
 * er et forslag til den som har en løype som ikke får plass, ikke en
 * forstørring. `null` når ingen av dem passer.
 */
export function passendeMålestokk(
  event: EventData,
  valg: Utskriftsvalg,
  paatrykk: Paatrykk,
  målestokker: number[],
): { målestokk: number; midt: { x: number; y: number } } | null {
  // Et ark som lages etter løypa, passer alltid.
  if (valg.papir === 'utsnitt' && !valg.felt) return null
  const påtrykk = omPåtrykket(event, valg.løypeId, valg.del, valg.variant)
  if (!påtrykk) return null
  const kjerne = valg.felt ? omLøypa(utenFellesSymboler(event, valg), valg.løypeId, valg.del, valg.variant) : null
  const midt = kjerne
    ? midten(kjerne)
    : (standardArkmidt(event, valg.løypeId, valg.del, valg.variant) ?? midten(påtrykk))
  const mulige = [...new Set(målestokker)].filter((m) => m >= valg.målestokk).sort((a, b) => a - b)
  for (const målestokk of mulige) {
    if (utskriftsoppsett(event, { ...valg, målestokk, midt }, paatrykk).løypaPasser) return { målestokk, midt }
  }
  return null
}

/**
 * Valgene for løypa `til` med den samme målestokken, det samme arket og den
 * samme plasseringen som `fra` har.
 *
 * Løyper som deler ramme og layout, skal stå på det samme arket; å sentrere
 * hver løype på seg selv skyver rammen ut av arket. Arket flyttes derfor med
 * også når en løype går utenfor — det sier statusen fra, og den løypa kan
 * dras på plass for seg.
 */
export function sammeArk(
  event: EventData,
  fra: Utskriftsvalg,
  til: string | null,
  paatrykk: Paatrykk,
  /** Lilla-valget og annet som ikke handler om arket, beholdes herfra. */
  tilValg: Utskriftsvalg = standardvalg(event, til, paatrykk),
): Utskriftsvalg {
  const kilde = utskriftsoppsett(event, fra, paatrykk)
  const papir = papirFor(event, til, fra.papir, kilde.papir, tilValg.del)
  const ny: Utskriftsvalg = {
    ...tilValg,
    løypeId: til,
    målestokk: fra.målestokk,
    papir,
    midt: undefined,
    lagtVed: undefined,
    layoutFlytt: undefined,
  }
  // «Tilpasset utsnittet» er laget etter hver løype; der er det ingen felles plassering.
  if (papir === 'utsnitt') return ny
  return { ...ny, midt: arkmidt(kilde) }
}

/** Arket `til` kan få som er likest arket `fra` har. */
function papirFor(
  event: EventData,
  til: string | null,
  fraPapir: Papirvalg,
  størrelse: { bredde: number; høyde: number },
  del?: Delvalg | null,
): Papirvalg {
  const mulige = papirvalg(event, til, del)
  if (fraPapir !== 'fil' && mulige.includes(fraPapir)) return fraPapir
  // Arket fra fila er ofte et vanlig A4 eller A3; da står det i lista.
  const fast = (Object.keys(FASTE) as Papirvalg[]).find(
    (p) => Math.abs(FASTE[p]!.bredde - størrelse.bredde) < 1 && Math.abs(FASTE[p]!.høyde - størrelse.høyde) < 1,
  )
  if (fast) return fast
  if (mulige.includes('fil')) return 'fil'
  return størrelse.bredde >= størrelse.høyde ? 'a4-liggende' : 'a4-stående'
}

/** Om påtrykket holder seg innenfor utsnittet, med en kant inn fra sidene. */
function innenfor(påtrykk: Boks | null, utsnitt: Boks, kant: number): boolean {
  return (
    !påtrykk ||
    (påtrykk.minX >= utsnitt.minX + kant - 1e-6 &&
      påtrykk.maxX <= utsnitt.maxX - kant + 1e-6 &&
      påtrykk.minY >= utsnitt.minY + kant - 1e-6 &&
      påtrykk.maxY <= utsnitt.maxY - kant + 1e-6)
  )
}

/**
 * Oppsettet med plass-sjekken gjort for et kart som er dreid, speilvendt
 * eller rundt: løypa ligger da et annet sted på arket enn i kartet, og et
 * rundt kart har bare plass til den inne i sirkelen. Et ark som lages etter
 * løypa, er som før.
 */
export function medKartform(
  event: EventData,
  valg: Utskriftsvalg,
  oppsett: Utskriftsoppsett,
  form: Kartform | undefined,
  paatrykk: Paatrykk,
): Utskriftsoppsett {
  if (!form || (!form.grader && !form.speilet && !form.rundt)) return oppsett
  if (valg.papir === 'utsnitt' && !valg.felt) return oppsett
  const punkter = løypepunkter(event, valg.løypeId, valg.del, valg.variant)
  if (punkter.length === 0) return oppsett
  const midt = midten(oppsett.utsnitt)
  const tilKartMm = valg.målestokk / paatrykk.kartmålestokk
  const påArk = punkter.map((p) => medKartformen(p, form, midt))
  let løypaPasser: boolean
  if (form.rundt) {
    const r = sirkelradius(oppsett.utsnitt, form, tilKartMm)
    løypaPasser = påArk.every((p) => Math.hypot(p.x - midt.x, p.y - midt.y) <= r + 1e-6)
  } else if (form.grader) {
    løypaPasser = innenfor(boksRundt(påArk), oppsett.utsnitt, SKRIVERKANT_MM * tilKartMm)
  } else {
    // Bare speilvendt: arket og ramma er like på begge sider av midten.
    løypaPasser = oppsett.løypaPasser
  }
  return {
    ...oppsett,
    løypaPasser,
    passer: løypaPasser && oppsett.layoutPasser,
    ...(form.rundt ? { rundt: true } : {}),
  }
}

/**
 * Arket slik det ligger i kartet, i kartets millimeter: like stort som
 * papiret, med midten midt i utsnittet. Utsnittet kan være mindre enn arket
 * når fila har et område som er mindre enn papiret; da står det midt på.
 */
export function arkIKartet(oppsett: Utskriftsoppsett, forstørrelse: number): Boks {
  return arkutsnitt(midten(oppsett.utsnitt), oppsett.papir, forstørrelse)
}

/**
 * Arrangementet slik det skrives ut med valgene: layouten som er lagt ut for
 * en annen målestokk, er skalert om midten av arket, så den står på samme
 * sted på papiret.
 */
export function layoutForUtskrift(
  event: EventData,
  valg: Utskriftsvalg,
  oppsett: Utskriftsoppsett,
  paatrykk: Paatrykk,
  /** Kartet dreies på arket, se `kartfaste`. */
  dreid = false,
): EventData {
  return layoutPåArket(
    event,
    valg.løypeId,
    valg.del,
    arkplass(event, valg, oppsett, paatrykk),
    paatrykk.utskriftsmålestokk,
    dreid,
  )
}

/**
 * Arket layouten legges på med valgene: midten og målestokken, og arket —
 * eller feltet — når det har en fast størrelse.
 */
function arkplass(
  event: EventData,
  valg: Utskriftsvalg,
  oppsett: Utskriftsoppsett,
  paatrykk: Paatrykk,
): Arkplass {
  const fast = valg.papir !== 'utsnitt' || !!valg.felt
  const vanlig = valg.felt ? vanligPapir(event, valg, paatrykk) : null
  const ark: Arkplass = {
    midt: midten(oppsett.utsnitt),
    ...(fast && valg.midt && valg.lagtVed ? { lagtVed: valg.lagtVed } : {}),
    målestokk: valg.målestokk,
    kartmålestokk: paatrykk.kartmålestokk,
    ...(fast ? { papir: oppsett.papir } : {}),
    ...(vanlig ? { vanligPapir: vanlig } : {}),
  }
  return fast ? medLayoutFlytt(ark, layoutFlyttFor(event, valg)) : ark
}

/**
 * Arket løypa skrives ut på når den står alene: det valgte arket uten
 * feltet. `null` når det lages etter innholdet.
 */
function vanligPapir(
  event: EventData,
  valg: Utskriftsvalg,
  paatrykk: Paatrykk,
): { bredde: number; høyde: number } | null {
  if (valg.papir === 'utsnitt') return null
  if (valg.papir !== 'fil') return FASTE[valg.papir]!
  const fil = fraFil(event, valg.løypeId, valg.del)
  if (fil?.ark) return fil.ark
  const område = fil?.område
  if (!område) return null
  const f = paatrykk.kartmålestokk / valg.målestokk
  return { bredde: (område.maxX - område.minX) * f, høyde: (område.maxY - område.minY) * f }
}

/**
 * Arket layouten legges på i løypeleggeren: det samme arket utskriften
 * åpner med for løypa, som `gjeldendeArkramme`. `null` når det ikke er noe å
 * trykke.
 */
export function gjeldendeArkplass(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): Arkplass | null {
  if (!omPåtrykket(event, løypeId, del) && !fraFil(event, løypeId, del)?.område) return null
  const v =
    valg && papirvalg(event, løypeId, del).includes(valg.papir)
      ? valg
      : standardvalg(event, løypeId, paatrykk, del)
  // Layouten redigeres her der den er lagt ut; et ark som bare er flyttet i
  // utskriften, drar den ikke med seg.
  const utenLagtVed = { ...v, lagtVed: undefined }
  return arkplass(event, utenLagtVed, utskriftsoppsett(event, utenLagtVed, paatrykk), paatrykk)
}

/** Valgene som gjelder for løypa: de fra utskriften når de fortsatt kan velges, ellers det fila sier. */
function gjeldendeValg(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): Utskriftsvalg {
  return valg && papirvalg(event, løypeId, del).includes(valg.papir)
    ? valg
    : standardvalg(event, løypeId, paatrykk, del)
}

/**
 * Arket flyttet så midten står i `midt`, i samme målestokk og på samme ark:
 * utsnittet som lagres i løypefila, og hvor langt arket flyttes i kartet.
 * Layouten må flyttes like langt for å bli stående på arket. `null` når det
 * ikke er noe å trykke.
 */
export function arkMedMidt(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  midt: { x: number; y: number },
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): { utskrift: Utskrift; dx: number; dy: number } | null {
  if (!omPåtrykket(event, løypeId, del) && !fraFil(event, løypeId, del)?.område) return null
  const v = gjeldendeValg(event, løypeId, paatrykk, valg, del)
  const oppsett = utskriftsoppsett(event, v, paatrykk)
  const før = arkmidt(oppsett)
  const plassert = plassertUtskrift(midt, oppsett.papir, v.målestokk, paatrykk)
  // En løype som følger standardmålestokken, skal fortsette med det.
  const følgerStandard = !fraFil(event, løypeId, del)?.målestokk && v.målestokk === paatrykk.utskriftsmålestokk
  const { målestokk: _m, ...utenMålestokk } = plassert
  // Layouten som er flyttet på arket, står like langt flyttet på det nye.
  const flytt = layoutFlyttFor(event, v)
  const utskrift = følgerStandard ? utenMålestokk : plassert
  return {
    utskrift: flytt ? { ...utskrift, layoutFlytt: { ...flytt } } : utskrift,
    dx: midt.x - før.x,
    dy: midt.y - før.y,
  }
}

/**
 * Midten arket må ha for at løypa skal stå midt i kartet på arket: midt i
 * hullet i layouten når et hvitt felt dekker alt utenfor ramma, ellers midt
 * på arket. `null` uten poster.
 */
export function midtPåLøypa(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): { x: number; y: number } | null {
  const løypa = omLøypa(event, løypeId, del)
  if (!løypa) return null
  const v = gjeldendeValg(event, løypeId, paatrykk, valg, del)
  const oppsett = utskriftsoppsett(event, v, paatrykk)
  const ark = midten(oppsett.utsnitt)
  const vindu = kartvinduet(layoutForUtskrift(event, v, oppsett, paatrykk), løypeId, del)
  // Hvor langt kartet på arket står fra midten av arket.
  const forskyvning = vindu ? { x: midten(vindu).x - ark.x, y: midten(vindu).y - ark.y } : { x: 0, y: 0 }
  const m = midten(løypa)
  return { x: m.x - forskyvning.x, y: m.y - forskyvning.y }
}

/**
 * Arrangementet med hvite felt som dekker alt utenfor ramma, kuttet ved
 * kanten av arket. Til forhåndsvisningen: på papiret er det ingenting utenfor
 * arket å dekke, og kartet rundt viser hvor arket kan dras.
 */
export function hvittBarePåArket(event: EventData, ark: Boks): EventData {
  let endret = false
  const objekter = (event.objekter ?? []).map((o) => {
    const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter) : null
    if (!hull) return o
    endret = true
    return { ...o, punkter: hvittUtenfor(hull.indre, boksRundt([...hull.indre, { x: ark.minX, y: ark.minY }, { x: ark.maxX, y: ark.maxY }])) }
  })
  return endret ? { ...event, objekter } : event
}

/** Midten av arket. */
export function arkmidt(oppsett: Utskriftsoppsett): { x: number; y: number } {
  return midten(oppsett.utsnitt)
}

/** Filnavnet når flere løyper samles i én PDF. */
export function samletFilnavn(tittel: string, antall: number): string {
  const navn = `${tittel} ${antall} løyper`
  return `${navn.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()}.pdf`
}

/**
 * Arket løypa skrives ut på slik det står nå: utsnittet utskriftsdialogen
 * åpner med, i målestokken og på arket fila har eller som passer løypa.
 * `null` når det ikke er noe å trykke.
 */
export function gjeldendeArk(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  /** Valgene fra utskriften, når de er endret der. */
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): Boks | null {
  if (!omPåtrykket(event, løypeId, del) && !fraFil(event, løypeId, del)?.område) return null
  const v =
    valg && papirvalg(event, løypeId, del).includes(valg.papir)
      ? valg
      : standardvalg(event, løypeId, paatrykk, del)
  return utskriftsoppsett(event, v, paatrykk).utsnitt
}

/**
 * Arket som i `gjeldendeArk`, og hvor mange kartmillimeter én millimeter på
 * arket er i målestokken det skrives ut i. Et kartoppsett plasseres med
 * dette, så det passer på arket uansett målestokk.
 */
export function gjeldendeArkramme(
  event: EventData,
  løypeId: string | null,
  paatrykk: Paatrykk,
  valg?: Utskriftsvalg,
  del?: Delvalg | null,
): { ark: Boks; tilKartMm: number } | null {
  if (!omPåtrykket(event, løypeId, del) && !fraFil(event, løypeId, del)?.område) return null
  const v =
    valg && papirvalg(event, løypeId, del).includes(valg.papir)
      ? valg
      : standardvalg(event, løypeId, paatrykk, del)
  return { ark: utskriftsoppsett(event, v, paatrykk).utsnitt, tilKartMm: v.målestokk / paatrykk.kartmålestokk }
}

/**
 * Det alle arkene dekker til sammen: hver løype (og del av flerdelte løyper)
 * på sitt ark, og alle postene når det ikke er noen løyper.
 */
export function alleArk(event: EventData, paatrykk: Paatrykk): Boks | null {
  const sider: { id: string | null; del?: number }[] =
    event.courses.length > 0
      ? event.courses.flatMap((c) => {
          const deler = løypedeler(event, c)
          return deler.length > 1 && !deler[0]!.drag
            ? deler.map((d) => ({ id: c.id, del: d.del }))
            : [{ id: c.id }]
        })
      : [{ id: null }]
  let ut: Boks | null = null
  for (const { id, del } of sider) {
    const b = gjeldendeArk(event, id, paatrykk, undefined, del)
    if (!b) continue
    ut = ut
      ? {
          minX: Math.min(ut.minX, b.minX),
          minY: Math.min(ut.minY, b.minY),
          maxX: Math.max(ut.maxX, b.maxX),
          maxY: Math.max(ut.maxY, b.maxY),
        }
      : b
  }
  return ut
}

/** Filnavnet PDF-en lastes ned under. */
export function pdfFilnavn(tittel: string, event: EventData, valg: Utskriftsvalg): string {
  const løype = løypa(event, valg.løypeId)
  const base =
    løype && harGafling(løype) ? `${løype.name} ${valg.variant || 'alle gaflinger'}` : løype?.name
  const deler = løype ? løypedeler(event, variantLøype(event, løype, valg.variant)) : []
  const antall = deler.length || 1
  const løypeNavn = !base
    ? 'Alle poster'
    : Array.isArray(valg.del)
      ? `${base} – ${dragnavn(valg.del)}`
    : typeof valg.del === 'number' && antall > 1
      ? delNavn(base, valg.del, antall, deler[0]?.drag)
      : base
  const navn = `${tittel} ${løypeNavn} 1-${valg.målestokk}`
  // Tegn filsystemer ikke tar, byttes ut; resten får stå, også æ, ø og å.
  return `${navn.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()}.pdf`
}
