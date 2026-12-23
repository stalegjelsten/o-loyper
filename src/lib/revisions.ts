import type { Kartendringer } from './kartobjekt'
import { symbolText } from './iof'
import { filId, kildeformat, type Kildeformat } from './postid'
import { erUtsatt } from './status'
import type {
  Control,
  ControlStatus,
  Course,
  DescriptionBox,
  DescriptionEntry,
  EventData,
  Rasterplassering,
} from './types'

/**
 * Versjoner av løypefila og bakgrunnskartet.
 *
 * Et arrangement lever lenger enn én fil: løypeleggeren flytter poster etter
 * befaring, kartet rettes, og de som skal sette ut må vite hva som er endret
 * siden sist. Hver opplasting blir derfor stående som en revisjon, og
 * arrangementet peker på den som gjelder nå.
 */

interface BaseRevision {
  id: string
  eventId: string
  /** Løpenummer innenfor sin egen art, fra 1 og oppover. */
  n: number
  /** Filnavnet slik brukeren lastet det opp. */
  fileName: string
  /** Hvem som lastet opp, hvis vedkommende har skrevet inn navnet sitt. */
  by?: string
  at: string
  /** Løypeleggerens egen forklaring: «flyttet 12 og 14 etter befaring». */
  note?: string
  /**
   * Satt når versjonen ble laget av endringer gjort i appen framfor lastet opp
   * som fil. Uten feltet kom versjonen fra en fil, slik alle gjorde før.
   *
   * Fila finnes like fullt: feltrettelsene skrives inn i den fila versjonen ble
   * laget fra, og `fileName` arves derfra — det er samme fil, med noen
   * koordinater og koder rettet, se lib/tilbakeskriving.ts. Feltet sier bare
   * hvor rettelsene kom fra, og gjør at lista kan si «Endret i appen» framfor et
   * filnavn ingen lastet opp.
   */
  source?: 'app'
}

/** En versjon av løypefila, med ferdig parset innhold. */
export interface CourseRevision extends BaseRevision {
  kind: 'løype'
  event: EventData
}

/** En versjon av bakgrunnskartet. Selve fila ligger i `maps`-lageret. */
export interface MapRevision extends BaseRevision {
  kind: 'kart'
  byteLength: number
  /**
   * Hvor bildet ligger i kartrommet, når kartet er et bilde framfor en
   * OCAD-fil. Et bilde vet ikke selv hvor i verden det hører hjemme, så dette
   * er georefereringen brukeren gjorde ved opplasting. Se lib/rasterkart.ts.
   */
  raster?: Rasterplassering
  /**
   * Det versjonen endret i forhold til kartversjonen den bygger på, når den
   * ble laget i kartredigereren. Grunnlaget for rapporten til karttegneren.
   */
  endringer?: Kartendringer
  /**
   * Id-en til kartet i kartarkivet versjonen kom fra, så klubbens
   * fargeoppsett anbefalt for det kan vises først (`lib/klubbfarger.ts`).
   * Følger med til laget med versjonen, og til versjoner som lages av den i
   * kartredigereren.
   */
  arkivkart?: string
  /**
   * Låst uansett retten til kartfilene (`lib/kartfilrett.ts`): kartet til en
   * engangsløype (`StoredEvent.engangsløype`), som brukeren får bare for å
   * legge løypa.
   */
  låst?: true
}

export type Revision = CourseRevision | MapRevision

/**
 * Om versjonen er en OCAD-fil appen har skrevet i: en kartversjon fra
 * kartredigereren, eller en OCAD-løypefil med endringer fra løypeleggeren
 * eller feltet. Slike filer er til feltarbeid og utskrift, ikke nye
 * originalfiler (se components/OriginalfilVarsel.tsx).
 */
export function erOcadSkrevetAvAppen(revision: Revision): boolean {
  if (!/\.ocd$/i.test(revision.fileName)) return false
  return revision.source === 'app' || (revision.kind === 'kart' && !!revision.endringer)
}

/** Det arrangementet heter og når det går, som filnavn bygges av. */
export interface EventNaming {
  title: string
  /** Løpsdato som `ÅÅÅÅ-MM-DD`. */
  eventDate: string
}

/**
 * Tegn som ikke hører hjemme i et filnavn.
 *
 * De ni første er ulovlige på Windows. Firkanttegnet er lovlig, men blir et
 * fragmentskille i en adresse og må siteres i et skall — og et løpsnavn som
 * «Sommercup #4» havner nettopp i begge deler når fila skal deles videre.
 */
const UGYLDIGE_TEGN = /[/\\:*?"<>|#]/g

/**
 * Navnet en revisjon lastes ned under.
 *
 * Formen er dato, arrangement, hva slags fil og versjonsnummer:
 * `2026-07-29 Sommercup 4 løyper v01.ppen`. Datoen først gjør at filene
 * sorterer seg selv kronologisk i nedlastingsmappa, og versjonsnummeret gjør
 * at to utgaver av samme løype ikke overskriver hverandre.
 */
export function revisionFileName(
  revision: Revision,
  event: EventNaming,
  /** Filendelsen, med punktum. Hentes fra fila som ble lastet opp. */
  extension: string,
): string {
  const hva = revision.kind === 'løype' ? 'løyper' : 'bakgrunnskart'
  const versjon = `v${String(revision.n).padStart(2, '0')}`
  return `${medDato(event.eventDate, fileNameSafe(event.title))} ${hva} ${versjon}${extension}`
}

/**
 * Navnet med datoen foran, når det er en. Et kart uten løp har ingen dato
 * (`StoredEvent.kartprosjekt`), og skal ikke få et mellomrom først i navnet.
 */
export function medDato(eventDate: string, navn: string): string {
  return eventDate ? `${eventDate} ${navn}` : navn
}

/** Fjerner det som ikke kan stå i et filnavn, og strammer opp mellomrommene. */
export function fileNameSafe(tekst: string): string {
  return tekst.replace(UGYLDIGE_TEGN, '').replace(/\s+/g, ' ').trim()
}

/** Filendelsen fra et opplastet filnavn, med punktum. Tom når den mangler. */
export function extensionOf(fileName: string): string {
  const punktum = fileName.lastIndexOf('.')
  // Et punktum først i navnet er en skjult fil, ikke en endelse.
  if (punktum <= 0) return ''
  return fileName.slice(punktum).toLowerCase()
}

/**
 * Under denne avstanden er forskjellen avrunding i fila, ikke en flytting
 * noen har gjort. OCAD lagrer hundredels millimeter, så et par enheter fram
 * eller tilbake sier ingenting om terrenget.
 */
const FLYTTEGRENSE_M = 1

/**
 * To poster som ikke fant hverandre på id, men står nærmere hverandre enn
 * dette, er nesten sikkert samme post med ny kode. Grensen er satt lavere enn
 * en postring er stor på kartet, slik at to ekte naboposter ikke slås sammen.
 */
const OMNUMMERERT_GRENSE_M = 5

export type ControlChangeKind =
  | 'ny'
  | 'fjernet'
  | 'flyttet'
  | 'omnummerert'
  | 'beskrivelse'

/** Én endret kolonne i postbeskrivelsen. */
export interface DescriptionChange {
  box: DescriptionBox
  /** Lesbar tekst, eller undefined hvis kolonnen var tom. */
  from?: string
  to?: string
}

export interface ControlChange {
  kind: ControlChangeKind
  /** Posten slik den var. Mangler for nye poster. */
  before?: Control
  /** Posten slik den er nå. Mangler for fjernede poster. */
  after?: Control
  /** Postkoden å vise i lista — fra ny versjon når den finnes. */
  label: string
  /** Flytteavstand i terrenget, i meter. */
  movedM?: number
  descriptions?: DescriptionChange[]
}

export interface CourseChange {
  kind: 'ny' | 'fjernet' | 'endret'
  name: string
  before?: Course
  after?: Course
  /** Kort forklaring på hva som er annerledes: «22 poster, var 21». */
  summary: string
}

export interface RevisionDiff {
  controls: ControlChange[]
  courses: CourseChange[]
  /**
   * Ulik målestokk mellom versjonene. Da betyr de samme millimeterne et annet
   * sted i terrenget, og avstandene under kan ikke stoles på.
   */
  scaleChange?: { from: number; to: number }
}

/**
 * Sammenlikner to versjoner av løypefila.
 *
 * Poster kobles først på id. I Purple Pen er id-en programmets egen og ligger
 * fast; i OCAD er den postkoden, så en omnummerering ville sett ut som at én
 * post forsvant og en annen kom til. Derfor pares det som blir til overs på
 * avstand, og treffene merkes som omnummerert framfor å bli borte i støyen.
 */
export function diffCourses(before: EventData, after: EventData): RevisionDiff {
  const mapScale = after.mapScale || before.mapScale || 10000

  const førPerId = new Map(before.controls.map((c) => [c.id, c]))
  const etterPerId = new Map(after.controls.map((c) => [c.id, c]))

  const changes: ControlChange[] = []
  const uparetFør: Control[] = []
  const uparetEtter: Control[] = []

  for (const før of before.controls) {
    const etter = etterPerId.get(før.id)
    if (etter) {
      const endring = sammenlikn(før, etter, mapScale)
      if (endring) changes.push(endring)
    } else {
      uparetFør.push(før)
    }
  }
  for (const etter of after.controls) {
    if (!førPerId.has(etter.id)) uparetEtter.push(etter)
  }

  const paret = parPåAvstand(uparetFør, uparetEtter, mapScale)
  for (const { før, etter } of paret.pairs) {
    // Koden er ny uansett, så her er det alltid noe å vise — også når posten
    // står på samme sted med samme beskrivelse.
    const endring = sammenlikn(før, etter, mapScale)
    changes.push({
      kind: endring?.kind === 'flyttet' ? 'flyttet' : 'omnummerert',
      before: før,
      after: etter,
      label: `${postnavn(før)} → ${postnavn(etter)}`,
      movedM: endring?.movedM,
      descriptions: endring?.descriptions,
    })
  }

  for (const før of paret.leftoverBefore) {
    changes.push({ kind: 'fjernet', before: før, label: postnavn(før) })
  }
  for (const etter of paret.leftoverAfter) {
    changes.push({ kind: 'ny', after: etter, label: postnavn(etter) })
  }

  return {
    controls: changes.sort(sorterEndringer),
    // Løypene sammenliknes på postene sine, og de har byttet navn der de er
    // omnummerert eller fila har byttet program. Uten oversettelsen ville hver
    // eneste løype sett ut som om den hadde fått ny rekkefølge.
    courses: diffCourseList(
      before,
      after,
      new Map(paret.pairs.map((p) => [p.før.id, p.etter.id])),
    ),
    scaleChange:
      before.mapScale !== after.mapScale
        ? { from: before.mapScale, to: after.mapScale }
        : undefined,
  }
}

/**
 * Postene i den nye løypa, sett fra den gamle: gammel id → ny id.
 *
 * Feltarbeidet henger på post-id-en — avkryssinger, tildelinger, justerte
 * posisjoner, kommentarer. Når løypeleggeren bytter program, får hver post ny
 * id (se lib/postid.ts), og uten dette ville alt sammen blitt liggende igjen på
 * navn ingen løype lenger bruker. Posten står på samme sted i skogen; det er
 * bare fila som har begynt å kalle den noe annet.
 *
 * Pareringen er den samme som endringslista bruker: id først, så posisjon for
 * det som blir til overs. To utgaver av den regelen ville før eller siden sagt
 * forskjellige ting om samme post — og da ville lista si «omnummerert» mens
 * feltdataene forsvant.
 *
 * Bare postene som faktisk bytter id står i kartet. Er ingenting endret — en ny
 * versjon av samme fil — er det tomt, og ingenting skal røres.
 */
export interface Omkobling {
  /** Gammel post-id → ny. Bare for postene som byttet id. */
  flyttet: Map<string, string>
  /**
   * Postene som ikke fant seg igjen. Feltdataene deres blir stående der de er:
   * en post som er tatt ut av løypa er ikke noe vi kan gjette et nytt navn på,
   * og det som er skrevet om den er verdt å ta vare på.
   */
  forsvunnet: Control[]
}

export function kobleOm(før: EventData, etter: EventData): Omkobling {
  const mapScale = etter.mapScale || før.mapScale || 10000

  const etterIder = new Set(etter.controls.map((c) => c.id))
  const førIder = new Set(før.controls.map((c) => c.id))
  const paret = parPåAvstand(
    før.controls.filter((c) => !etterIder.has(c.id)),
    etter.controls.filter((c) => !førIder.has(c.id)),
    mapScale,
  )

  return {
    flyttet: new Map(paret.pairs.map((p) => [p.før.id, p.etter.id])),
    forsvunnet: paret.leftoverBefore,
  }
}

/**
 * Hvordan den nye løypefila kjenner igjen postene i den som gjelder nå.
 *
 * Vises før en versjon tas i bruk. Til vanlig er svaret uinteressant — samme
 * program, samme id-er, alt sitter der det satt. Det er byttet av program som
 * er verdt en beskjed: da heter hver eneste post noe nytt, og postene finnes
 * bare igjen på hvor de står i terrenget. Det går nesten alltid bra, men «nesten
 * alltid» er ikke noe man skal oppdage etterpå, med en post som plutselig står
 * uten avkryssingene sine.
 */
export interface Gjenkjenning {
  /** Satt når den nye fila er laget i et annet program enn den som gjelder. */
  formatbytte?: { fra: Kildeformat; til: Kildeformat }
  /** Poster som fant seg igjen på posisjon, og som feltarbeidet følger med. */
  omkoblet: number
  /**
   * Poster det er gjort arbeid på, som ikke finnes igjen i den nye løypa.
   *
   * Bare de som bærer noe. En post ingen har rørt, forsvinner uten at noen
   * mister noe, og hører ikke hjemme i et varsel om hva som går tapt.
   */
  mister: Control[]
}

export function gjenkjenning(
  før: EventData,
  etter: EventData,
  statuses: Map<string, ControlStatus>,
): Gjenkjenning {
  const { flyttet, forsvunnet } = kobleOm(før, etter)
  const fra = kildeformat(før)
  const til = kildeformat(etter)

  return {
    formatbytte: fra === til ? undefined : { fra, til },
    omkoblet: flyttet.size,
    mister: forsvunnet.filter((c) => bærerFeltarbeid(statuses.get(c.id))),
  }
}

/**
 * Om det er gjort noe på posten som ville vært synd å miste.
 *
 * «Planlagt» uten annet er utgangspunktet alle poster står i, og er ingenting.
 * Alt annet er noen som har vært ute, dratt en ring på plass, rettet en kode
 * eller tatt på seg en jobb.
 */
export function bærerFeltarbeid(status?: ControlStatus): boolean {
  if (!status) return false
  return (
    status.state !== 'planlagt' ||
    Boolean(status.adjusted) ||
    Boolean(status.code) ||
    Boolean(status.descriptions) ||
    Object.keys(status.utført ?? {}).length > 0 ||
    Object.keys(status.avkrysset ?? {}).length > 0 ||
    Object.keys(status.tildelt ?? {}).length > 0
  )
}

/** Endringen mellom to poster vi vet er den samme, eller null om intet er endret. */
function sammenlikn(
  før: Control,
  etter: Control,
  mapScale: number,
): ControlChange | null {
  const movedM = (Math.hypot(etter.x - før.x, etter.y - før.y) * mapScale) / 1000
  const flyttet = movedM >= FLYTTEGRENSE_M
  const descriptions = diffDescriptions(før.descriptions, etter.descriptions)

  if (!flyttet && descriptions.length === 0) return null

  return {
    // En flyttet post krever at noen går ut i skogen igjen; en endret
    // beskrivelse gjør ikke det. Derfor veier flyttingen tyngst.
    kind: flyttet ? 'flyttet' : 'beskrivelse',
    before: før,
    after: etter,
    label: postnavn(etter),
    movedM: flyttet ? movedM : undefined,
    descriptions: descriptions.length > 0 ? descriptions : undefined,
  }
}

/**
 * Parer poster som ble til overs, nærmeste par først.
 *
 * Grådig og med én runde: hver post kan bare pares én gang, og et par låses
 * så snart det er valgt. Det gir samme svar uansett hvilken rekkefølge postene
 * sto i fila, som er det man vil ha når to versjoner skal sammenliknes.
 */
function parPåAvstand(
  førListe: Control[],
  etterListe: Control[],
  mapScale: number,
): {
  pairs: { før: Control; etter: Control }[]
  leftoverBefore: Control[]
  leftoverAfter: Control[]
} {
  const kandidater: { før: Control; etter: Control; m: number }[] = []
  for (const før of førListe) {
    for (const etter of etterListe) {
      const m = (Math.hypot(etter.x - før.x, etter.y - før.y) * mapScale) / 1000
      if (m <= OMNUMMERERT_GRENSE_M) kandidater.push({ før, etter, m })
    }
  }
  kandidater.sort((a, b) => a.m - b.m)

  const brukt = new Set<Control>()
  const pairs: { før: Control; etter: Control }[] = []
  for (const k of kandidater) {
    if (brukt.has(k.før) || brukt.has(k.etter)) continue
    brukt.add(k.før)
    brukt.add(k.etter)
    pairs.push({ før: k.før, etter: k.etter })
  }

  return {
    pairs,
    // Det som ble paret skal ikke også telles som fjernet eller nytt.
    leftoverBefore: førListe.filter((c) => !brukt.has(c)),
    leftoverAfter: etterListe.filter((c) => !brukt.has(c)),
  }
}

function diffDescriptions(
  før: DescriptionEntry[],
  etter: DescriptionEntry[],
): DescriptionChange[] {
  const førPerBoks = new Map(før.map((d) => [d.box, d]))
  const etterPerBoks = new Map(etter.map((d) => [d.box, d]))
  const bokser = [...new Set([...førPerBoks.keys(), ...etterPerBoks.keys()])]

  const endringer: DescriptionChange[] = []
  for (const box of bokser) {
    const a = førPerBoks.get(box)
    const b = etterPerBoks.get(box)
    if (a?.ref === b?.ref && a?.text === b?.text) continue
    endringer.push({ box, from: lesbar(a), to: lesbar(b) })
  }
  return endringer.sort((a, b) => a.box.localeCompare(b.box))
}

function lesbar(entry: DescriptionEntry | undefined): string | undefined {
  if (!entry) return undefined
  // symbolText tar fritekst-varianten selv; ref er siste utvei for koder vi
  // ikke har norsk ord for, og den er fortsatt bedre enn en tom rute.
  return symbolText(entry) || entry.ref || undefined
}

/**
 * Parer løypene i to versjoner: id først, så navn for det som blir til overs.
 *
 * Løypas id er programmets eget navn på den — rekkefølgen i Purple Pen, hodet i
 * parameterstrengen i OCAD — og den følger ikke med når fila byttes fra det ene
 * programmet til det andre. Verre: to helt ulike løyper kan begge hete «1». Er
 * ikke versjonene fra samme program, sier id-en derfor ingenting, og navnet —
 * klassene som løper løypa — er det eneste som er igjen å kjenne den på.
 */
export function parLøyper(before: EventData, after: EventData): Map<Course, Course> {
  const par = new Map<Course, Course>()
  const ledige = new Set(after.courses)

  if (kildeformat(before) === kildeformat(after)) {
    const perId = new Map(after.courses.map((c) => [c.id, c]))
    for (const før of before.courses) {
      const etter = perId.get(før.id)
      if (!etter || !ledige.has(etter)) continue
      par.set(før, etter)
      ledige.delete(etter)
    }
  }

  for (const før of before.courses) {
    if (par.has(før)) continue
    const etter = [...ledige].find((c) => c.name === før.name)
    if (!etter) continue
    par.set(før, etter)
    ledige.delete(etter)
  }

  return par
}

function diffCourseList(
  before: EventData,
  after: EventData,
  /** Postene som byttet id mellom versjonene: gammel → ny. */
  flyttet: Map<string, string>,
): CourseChange[] {
  const par = parLøyper(before, after)
  const parede = new Set(par.values())
  const endringer: CourseChange[] = []

  for (const før of before.courses) {
    const etter = par.get(før)
    if (!etter) {
      endringer.push({
        kind: 'fjernet',
        name: før.name,
        before: før,
        summary: `${før.controlIds.length} poster`,
      })
      continue
    }
    const sammeRekkefølge =
      før.controlIds.length === etter.controlIds.length &&
      før.controlIds.every(
        (id, i) => (flyttet.get(id) ?? id) === etter.controlIds[i],
      )
    const sammeKlyper = klypetekst(før, (id) => flyttet.get(id) ?? id) === klypetekst(etter)
    if (sammeRekkefølge && sammeKlyper && før.name === etter.name) continue

    endringer.push({
      kind: 'endret',
      name: etter.name,
      before: før,
      after: etter,
      summary: oppsummerLøype(før, etter, sammeRekkefølge, sammeKlyper),
    })
  }

  for (const etter of after.courses) {
    if (parede.has(etter)) continue
    endringer.push({
      kind: 'ny',
      name: etter.name,
      after: etter,
      summary: `${etter.controlIds.length} poster · ${km(etter.lengthM)}`,
    })
  }

  return endringer
}

/** Klypene i klype-O-løypa, uavhengig av rekkefølgen de ble lagt inn i. */
function klypetekst(løype: Course, id: (id: string) => string = (i) => i): string {
  return (løype.klyper ?? [])
    .map((k) => `${id(k.post)}>${id(k.ekstra)}:${k.antall ?? ''}`)
    .sort()
    .join(';')
}

function oppsummerLøype(
  før: Course,
  etter: Course,
  sammeRekkefølge: boolean,
  sammeKlyper: boolean,
): string {
  const deler: string[] = []
  if (før.name !== etter.name) deler.push(`het «${før.name}»`)
  if (før.controlIds.length !== etter.controlIds.length) {
    deler.push(`${etter.controlIds.length} poster, var ${før.controlIds.length}`)
  } else if (!sammeRekkefølge || sammeKlyper) {
    deler.push('samme antall poster, ny rekkefølge')
  }
  if (!sammeKlyper) deler.push('klypepostene endret')
  if (Math.abs(etter.lengthM - før.lengthM) >= 50) {
    deler.push(`${km(etter.lengthM)}, var ${km(før.lengthM)}`)
  }
  return deler.join(' · ')
}

function km(m: number): string {
  return `${(m / 1000).toFixed(1)} km`
}

export function postnavn(control: Control): string {
  if (control.code) return control.code
  if (control.kind === 'start') return 'Start'
  if (control.kind === 'finish') return 'Mål'
  // Siste utvei for en post uten kode — et passeringspunkt eller et kartbytte.
  // Uten prefikset: appens id-rom er ikke noe brukeren skal se, se lib/postid.ts.
  return filId(control.id)
}

/** Det som krever at noen går ut i skogen, skal stå øverst. */
const REKKEFØLGE: Record<ControlChangeKind, number> = {
  flyttet: 0,
  ny: 1,
  fjernet: 2,
  omnummerert: 3,
  beskrivelse: 4,
}

function sorterEndringer(a: ControlChange, b: ControlChange): number {
  const orden = REKKEFØLGE[a.kind] - REKKEFØLGE[b.kind]
  if (orden !== 0) return orden
  // Innenfor samme art: lengste flytting først, ellers etter postkode.
  if (a.movedM !== undefined && b.movedM !== undefined) return b.movedM - a.movedM
  return a.label.localeCompare(b.label, 'nb', { numeric: true })
}

/**
 * Endringer som rammer poster noen alt har vært ute og satt.
 *
 * Dette er hele poenget med å sammenlikne versjoner: en post som er krysset av
 * som utsatt, men som løypeleggeren har flyttet eller fjernet siden, står nå
 * feil i skogen. Ingen andre steder i appen ville det blitt oppdaget.
 */
export function fieldImpact(
  diff: RevisionDiff,
  statuses: Map<string, ControlStatus>,
): ControlChange[] {
  return diff.controls.filter((endring) => {
    if (endring.kind !== 'flyttet' && endring.kind !== 'fjernet') return false
    const state = endring.before && statuses.get(endring.before.id)?.state
    return state !== undefined && erUtsatt(state)
  })
}

/** Én linje som oppsummerer diffen, til knapper og overskrifter. */
export function summarize(diff: RevisionDiff): string {
  if (diff.controls.length === 0 && diff.courses.length === 0) {
    return 'Ingen endringer i postene'
  }
  const antall = (kind: ControlChangeKind) =>
    diff.controls.filter((c) => c.kind === kind).length

  const deler: string[] = []
  const flyttet = antall('flyttet')
  const nye = antall('ny')
  const fjernet = antall('fjernet')
  const beskrivelse = antall('beskrivelse')
  const omnummerert = antall('omnummerert')

  if (flyttet) deler.push(`${flyttet} flyttet`)
  if (nye) deler.push(`${nye} ny${nye === 1 ? '' : 'e'}`)
  if (fjernet) deler.push(`${fjernet} fjernet`)
  if (beskrivelse) deler.push(`${beskrivelse} endret beskrivelse`)
  // Egen del: en post som har fått ny kode har ikke fått ny beskrivelse, og
  // det er koden den som programmerer enhetene må få med seg.
  if (omnummerert) deler.push(`${omnummerert} omnummerert`)
  if (diff.courses.length) {
    deler.push(
      `${diff.courses.length} løype${diff.courses.length === 1 ? '' : 'r'} endret`,
    )
  }
  return deler.join(' · ')
}
