import type { ControlKind, DescriptionBox, DescriptionEntry } from './types'

/**
 * IOF-symboler med norske navn.
 *
 * Kilde: «International Specification for Control Descriptions – 2024».
 *
 * Symbolene i kolonne C (0.1, 0.2), kolonne F (11.1) og kolonne G
 * (12.1–12.7, 12.12) er retningsbestemte: himmelretningen henger på som
 * suffiks, f.eks. "0.1S" (søndre) eller "12.4NE" (nordøstre hjørne, innside).
 *
 * Purple Pen skriver `iof-2004-ref`, og `fra2004()` løfter den opp til 2024
 * før resten av appen ser den. OCAD nummererer i dag etter 2024 selv; bare
 * OCAD-filer som faktisk er nummerert etter 2004 løftes, se `er2004Nummerert`
 * i lib/ocadCourse.ts.
 */

/**
 * Retningsadjektivene, slik NOF bøyer dem: «søndre stein», «østre side».
 * Samme form brukes i kolonne C, F og G.
 */
const COLUMN_C: Record<string, string> = {
  N: 'nordre',
  NE: 'nordøstre',
  E: 'østre',
  SE: 'sørøstre',
  S: 'søndre',
  SW: 'sørvestre',
  W: 'vestre',
  NW: 'nordvestre',
}

/** Kolonne D: selve objektet. */
const FEATURES: Record<string, string> = {
  // Landformer (ISOM 3.1)
  '1.1': 'platå',
  '1.2': 'rygg',
  '1.3': 'søkk',
  '1.4': 'jordskråning',
  '1.5': 'sandtak',
  '1.6': 'jordvoll',
  '1.7': 'erosjonskløft',
  '1.8': 'fure',
  '1.9': 'kolle',
  '1.10': 'høydepunkt',
  '1.11': 'sadel',
  '1.12': 'senkning',
  '1.13': 'grop',
  '1.14': 'hull',
  '1.15': 'bruddfelt',
  '1.16': 'maurtue',
  // Stein og berg (ISOM 3.2)
  '2.1': 'stup',
  '2.2': 'steinsøyle',
  '2.3': 'hule',
  '2.4': 'stein',
  '2.5': 'blokkfelt',
  '2.6': 'steinklynge',
  '2.7': 'steingrunn',
  '2.8': 'bart fjell',
  '2.9': 'smal passasje',
  '2.10': 'renne',
  // Vann og myr (ISOM 3.3)
  '3.1': 'sjø',
  '3.2': 'pytt',
  '3.3': 'vannhull',
  '3.4': 'bekk',
  '3.5': 'liten kanal',
  '3.6': 'smal myr',
  '3.7': 'myr',
  '3.8': 'fast mark i myr',
  '3.9': 'brønn',
  '3.10': 'kilde',
  '3.11': 'vanntank',
  // Vegetasjon (ISOM 3.4)
  '4.1': 'åpent område',
  '4.2': 'halvåpent område',
  '4.3': 'skogshjørne',
  '4.4': 'lysning',
  '4.5': 'tett skog',
  '4.6': 'linjeformet tett skog',
  '4.7': 'vegetasjonsgrense',
  '4.8': 'treklynge',
  '4.9': 'tydelig tre',
  '4.10': 'stubbe',
  // Menneskelaget (ISOM 3.5)
  '5.1': 'vei',
  '5.2': 'sti',
  '5.3': 'branngate',
  '5.4': 'bro',
  '5.5': 'kraftledning',
  '5.6': 'kraftmast',
  '5.7': 'tunnel',
  '5.8': 'steingjerde',
  '5.9': 'gjerde',
  '5.10': 'passasje',
  '5.11': 'bygning',
  '5.12': 'fast dekke',
  '5.13': 'ruin',
  '5.14': 'rørledning',
  '5.15': 'tårn',
  '5.16': 'jakttårn',
  '5.17': 'røys',
  '5.18': 'fôrkrybbe',
  '5.19': 'kullmile',
  '5.20': 'monument',
  '5.21': 'passasje i bygning',
  '5.22': 'trapp',
  '5.23': 'forbudt område',
  '5.24': 'jernbane',
  // Spesielle objekter
  '6.1': 'spesiell detalj',
  '6.2': 'spesiell detalj',
}

/** Kolonne E: utseende. */
const APPEARANCE: Record<string, string> = {
  '8.1': 'lav',
  '8.2': 'grunn',
  '8.3': 'dyp',
  '8.4': 'overvokst',
  '8.5': 'åpen',
  '8.6': 'steinet',
  '8.7': 'bløt',
  '8.8': 'sandete',
  '8.9': 'bartre',
  '8.10': 'løvtre',
  '8.11': 'nedfallen',
}

/**
 * Kolonne F: kombinasjoner. Disse binder sammen objektene i D og E.
 * Dimensjonene 9.1–9.4 er tall, ikke navn, og bæres som fritekst.
 */
const COMBINATIONS: Record<string, string> = {
  '10.1': 'kryss',
  '10.2': 'møte',
}

/** Kolonne F: svingen, som er et tillegg og ikke binder sammen to objekter. */
const BEND = '11.1'

/**
 * Kolonne G: postenhetens plassering. Verdien er [uten retning, med retning].
 *
 * Med retning settes retningsadjektivet foran ordet i ubestemt form, slik NOF
 * skriver det: «nordøstre side», «sørøstre kant». Mangler retningen, står
 * ordet i bestemt form: «siden». Er andre ledd null, tar symbolet ingen
 * retning — 12.11 og 12.12 er begge foten, men bare den siste dreies.
 */
const LOCATIONS: Record<string, [string, string | null]> = {
  '12.1': ['siden', 'side'],
  '12.2': ['kanten', 'kant'],
  '12.3': ['delen', 'del'],
  '12.4': ['hjørnet (innsiden)', 'hjørne (innsiden)'],
  '12.5': ['hjørnet (utsiden)', 'hjørne (utsiden)'],
  '12.6': ['spissen', 'spiss'],
  '12.7': ['enden', 'ende'],
  '12.8': ['øvre del', null],
  '12.9': ['nedre del', null],
  '12.10': ['oppe på', null],
  '12.11': ['foten', null],
  '12.12': ['foten', 'fot'],
  '12.13': ['under', null],
  '12.14': ['mellom', null],
}

/** Kolonne H: annen informasjon. */
const OTHER: Record<string, string> = {
  '13.1': 'førstehjelpsstasjon',
  '13.2': 'væskepost',
  '13.3': 'bemannet post',
}

/**
 * Symboler som spenner hele raden: avstanden fra tidsstart (14.x),
 * spesialinstruksjoner (15.x) og siste strekk inn mot mål (16.x).
 */
const FULL_ROW: Record<string, string> = {
  '14.1': 'avstand fra tidsstart til startpunkt',
  '15.1': 'følg merket løype ut fra posten',
  '15.2': 'følg merket løype mellom postene',
  '15.3': 'obligatorisk kryssingspunkt',
  '15.4': 'obligatorisk passasje gjennom forbudt område',
  '15.5': 'følg merket løype til kartbytte',
  '15.6': 'kartvending',
  '16.1': 'følg merket løype til mål',
  '16.2': 'orienter til innløpet begynner, følg merket løype derfra',
  '16.3': 'orienter til mål, ingen merket løype',
}

/** Deler "0.1SE" i grunnkoden "0.1" og retningen "SE". */
function splitRef(ref: string): { base: string; dir?: string } {
  const m = /^(\d+\.\d+)([NSEW]{1,2})?$/.exec(ref.trim())
  if (!m) return { base: ref.trim() }
  return { base: m[1], dir: m[2] }
}

/**
 * Kodene som fikk nytt nummer i 2024, per kolonne. Kolonne D, E og
 * dimensjonene står uendret bortsett fra de to som er nevnt her.
 *
 * `null` betyr at symbolet er tatt ut av normen: 2004 hadde et eget merke for
 * radio-/TV-post, mens 2024 ikke har det.
 */
const REMAP_2004: Partial<Record<DescriptionBox, Record<string, string | null>>> = {
  D: { '5.23': '5.21', '5.24': '5.22' },
  E: { '5.23': '5.21', '5.24': '5.22' },
  G: {
    '11.1': '12.1',
    '11.2': '12.2',
    '11.3': '12.3',
    '11.4': '12.4',
    '11.5': '12.5',
    '11.6': '12.6',
    // 11.7 var svingen. Den flyttet til kolonne F og håndteres i fra2004().
    '11.8': '12.7',
    '11.9': '12.8',
    '11.10': '12.9',
    '11.11': '12.10',
    '11.12': '12.13',
    '11.13': '12.11',
    '11.14': '12.12',
    '11.15': '12.14',
  },
  H: { '12.1': '13.1', '12.2': '13.2', '12.3': null, '12.4': '13.3' },
  all: {
    '13.1': '15.1',
    '13.2': '15.2',
    '13.3': '15.3',
    '13.4': '15.4',
    '13.5': '15.5',
    '14.1': '16.1',
    '14.2': '16.2',
    '14.3': '16.3',
  },
}

/** Norsk navn på symboler 2024 tok ut, så informasjonen ikke går tapt. */
const UTGATT_2004: Record<string, string> = { 'H:12.3': 'radio- eller TV-post' }

/**
 * Symboler 2024 la til, og som 2004-nummereringen derfor ikke har noe navn på.
 *
 * 2024 la til to symboler: jernbanen i kolonne D og kartvendingen som radsymbol.
 * Jernbanen fanges av rundturen i `til2004()` — 2004-nummeret 5.24 betyr trapp,
 * så å skrive tallet ville byttet symbol. Kartvendingen har ingen 2004-forgjenger
 * å kollidere med, og må derfor stå her.
 */
const UTEN_2004 = new Set(['all:15.6'])

/** Oppslagene i REMAP_2004, snudd. Symboler 2024 tok ut har ingen vei tilbake. */
function inverter(tabell: Record<string, string | null>): Record<string, string> {
  const ut: Record<string, string> = {}
  for (const [gammel, ny] of Object.entries(tabell)) {
    if (ny !== null) ut[ny] = gammel
  }
  return ut
}

const TIL_2004 = Object.fromEntries(
  Object.entries(REMAP_2004).map(([box, tabell]) => [box, inverter(tabell ?? {})]),
) as Partial<Record<DescriptionBox, Record<string, string>>>

/**
 * Løfter postbeskrivelsen fra 2004-nummereringen filene bruker, opp til
 * 2024-normen. Arbeider på hele raden fordi svingen (2004 11.7, kolonne G)
 * flyttet til kolonne F som 11.1.
 */
export function fra2004(entries: DescriptionEntry[]): DescriptionEntry[] {
  const opptatt = new Set(entries.map((e) => e.box))

  return entries.map((entry) => {
    if (!entry.ref) return entry
    const { base, dir } = splitRef(entry.ref)
    const suffiks = dir ?? ''

    // Svingen flytter kolonne, men bare hvis kolonne F er ledig. Er den
    // opptatt av et kryss eller møtepunkt, lar vi den stå — da er beskrivelsen
    // uansett noe annet enn det vi kan tolke trygt.
    if (entry.box === 'G' && base === '11.7') {
      if (!opptatt.has('F')) return { ...entry, box: 'F', ref: `11.1${suffiks}` }
      return entry
    }

    const ny = REMAP_2004[entry.box]?.[base]
    if (ny === undefined) return entry
    if (ny === null) {
      // Symbolet finnes ikke lenger. Behold ordet som fritekst.
      const navn = UTGATT_2004[`${entry.box}:${base}`]
      return navn ? { ...entry, ref: '', text: entry.text ?? navn } : entry
    }
    return { ...entry, ref: `${ny}${suffiks}` }
  })
}

/** En beskrivelsesrad på vei tilbake til fila, med det som ikke kunne skrives. */
export interface Rad2004 {
  /** Kolonnene med 2004-nummerering, klare til å skrives inn i løypefila. */
  entries: DescriptionEntry[]
  /**
   * Kolonner som ikke kan uttrykkes i 2004-nummereringen. De skal stå urørt i
   * fila — og den som skriver bør si hvilke det ble, ellers tror løypeleggeren
   * at hele beskrivelsen er oppdatert.
   */
  urørt: DescriptionBox[]
}

/**
 * Senker postbeskrivelsen fra 2024-normen ned til 2004-nummereringen, slik at
 * den kan skrives tilbake i fila den kom fra. Motsatt vei av `fra2004()`.
 *
 * Veien tilbake er delvis tapende, og det er ikke tapet som er farlig, men de
 * stille forvekslingene: 2024-nummeret 5.23 i kolonne D er forbudt område,
 * mens 2004-nummeret 5.23 er gjennomgang i bygning. Skrev vi tallet rått,
 * ville løypeleggeren fått en annen beskrivelse enn den som er godkjent i felt,
 * uten at noe så galt ut.
 *
 * Prøven er derfor rundturen: en kolonne skrives bare når `fra2004()` leser
 * kandidaten tilbake til akkurat det den kom fra. Kolonner som ikke består,
 * står urørt og meldes i `urørt`.
 *
 * Gjelder Purple Pen-filer, som nummererer etter 2004 (`iof-2004-ref`). OCAD
 * bruker 2018-nummereringen, som er den samme som 2024 for de kolonnene vi
 * skriver — den skal ikke gjennom her.
 */
export function til2004(entries: DescriptionEntry[]): Rad2004 {
  // Svingen sto i kolonne G i 2004. Er G opptatt av en plassering, er det ikke
  // plass til den, og kolonne F må stå som den står.
  const gOpptatt = entries.some((e) => e.box === 'G')

  const urørt = new Set<DescriptionBox>()
  let kandidater: { box: DescriptionBox; ned: DescriptionEntry }[] = []

  for (const entry of entries) {
    const ned = senk(entry, gOpptatt)
    if (ned) kandidater.push({ box: entry.box, ned })
    else urørt.add(entry.box)
  }

  // Én kolonne som stryker på rundturen kan endre svaret for de andre, siden
  // fra2004() flytter svingen bare når kolonne F er ledig. Derfor gjentas
  // prøven til den står stille; antallet kolonner er øvre grense for runder.
  for (let runde = 0; runde <= entries.length; runde++) {
    const lest = new Map(
      fra2004(kandidater.map((k) => k.ned)).map((e) => [e.box, e]),
    )
    const stryk = kandidater.filter(
      (k) => !likeVerdi(lest.get(k.box), entries.find((e) => e.box === k.box)),
    )
    if (stryk.length === 0) break

    for (const k of stryk) urørt.add(k.box)
    kandidater = kandidater.filter((k) => !stryk.includes(k))
  }

  return {
    entries: kandidater.map((k) => k.ned),
    urørt: [...urørt].sort(),
  }
}

/** Én kolonne ned til 2004-nummerering, eller null når den ikke kan skrives. */
function senk(
  entry: DescriptionEntry,
  gOpptatt: boolean,
): DescriptionEntry | null {
  // Fritekst står i fila som den er, uansett nummerering.
  if (!entry.ref) return entry

  const { base, dir } = splitRef(entry.ref)
  const suffiks = dir ?? ''
  if (UTEN_2004.has(`${entry.box}:${base}`)) return null

  if (entry.box === 'F' && base === BEND) {
    if (gOpptatt) return null
    return { ...entry, box: 'G', ref: `11.7${suffiks}` }
  }

  const gammel = TIL_2004[entry.box]?.[base]
  return gammel ? { ...entry, ref: `${gammel}${suffiks}` } : entry
}

function likeVerdi(
  a: DescriptionEntry | undefined,
  b: DescriptionEntry | undefined,
): boolean {
  if (!a || !b) return false
  return a.ref === b.ref && (a.text ?? '') === (b.text ?? '')
}

/** Norsk tekst for én kolonne. Returnerer null hvis koden er ukjent. */
export function symbolText(entry: DescriptionEntry): string | null {
  if (entry.text) return entry.text
  const { base, dir } = splitRef(entry.ref)

  switch (entry.box) {
    case 'C': {
      if (base === '0.3') return 'øvre'
      if (base === '0.4') return 'nedre'
      if (base === '0.5') return 'midtre'
      // 0.1 er rette himmelretninger, 0.2 er de diagonale.
      return dir ? (COLUMN_C[dir] ?? null) : null
    }
    case 'D':
      return FEATURES[base] ?? null
    case 'E':
      // Kolonne E kan også holde et annet objekt, ved kombinasjonsbeskrivelser.
      return APPEARANCE[base] ?? FEATURES[base] ?? null
    case 'F': {
      // 9.1–9.4 er dimensjoner og bæres som fritekst, ikke som symbolnummer.
      if (base === BEND) return dir ? `${COLUMN_C[dir] ?? dir} sving` : 'svingen'
      return COMBINATIONS[base] ?? null
    }
    case 'G': {
      const loc = LOCATIONS[base]
      if (!loc) return null
      const [utenRetning, medRetning] = loc
      if (!medRetning || !dir) return utenRetning
      return `${COLUMN_C[dir] ?? dir} ${medRetning}`
    }
    case 'H':
      return OTHER[base] ?? null
    case 'all':
      return FULL_ROW[base] ?? null
    default:
      return null
  }
}

/** «Mellom» i kolonne G, 2024-nummerering. */
const MELLOM = '12.14'

/**
 * Flertall av objektnavnet, til bruk i «mellom to …». Bare de formene vi
 * faktisk trenger; norsk flertall er ikke regelrett nok til å utledes trygt.
 */
function flertall(ord: string): string {
  const unntak: Record<string, string> = {
    høydepunkt: 'høydepunkt',
    stup: 'stup',
    tre: 'trær',
    'særpreget tre': 'særpregede trær',
    hus: 'hus',
    gjerde: 'gjerder',
    myr: 'myrer',
    kolle: 'koller',
  }
  if (ord in unntak) return unntak[ord]
  if (ord.endsWith('e')) return `${ord}r`
  return `${ord}er`
}

const BOX_ORDER: DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']

/**
 * Hva hver kolonne i postbeskrivelsen betyr, etter normen.
 *
 * Bokstavene alene sier ingenting for den som ikke kan beskrivelsesarket
 * utenat, og ute i skogen er det få som gjør det. Kolonne A og B står med for
 * ordens skyld; appen viser bare C–H, siden A og B er postnummer og postkode.
 */
export const KOLONNE_NAVN: Record<DescriptionBox, string> = {
  A: 'Postnummer',
  B: 'Postkode',
  C: 'Hvilket av flere like',
  D: 'Objektet',
  E: 'Utseende',
  F: 'Mål, kombinasjon eller sving',
  G: 'Postenhetens plassering',
  H: 'Annen informasjon',
  all: 'Gjelder hele raden',
}

/** Samme kolonner med korte navn, til overskriftene i rutenettet. */
export const KOLONNE_KORT: Record<DescriptionBox, string> = {
  A: 'Nr.',
  B: 'Kode',
  C: 'Hvilken',
  D: 'Objekt',
  E: 'Utseende',
  F: 'Mål/komb.',
  G: 'Plassering',
  H: 'Annet',
  all: 'Hele raden',
}

/** Fallback-navn når posten ikke har egne beskrivelseskolonner. */
const KIND_NAMES: Partial<Record<ControlKind, string>> = {
  start: 'Start',
  finish: 'Mål',
  'crossing-point': 'Passeringspunkt',
  'map-exchange': 'Kartbytte',
  'map-issue': 'Kartutdeling',
}

/**
 * Setter sammen kolonnene til én lesbar norsk postbeskrivelse,
 * f.eks. «søndre stein, nordøstsiden» eller «sti/sti-kryss».
 */
export function describeControl(
  entries: DescriptionEntry[],
  kind: ControlKind = 'normal',
): string {
  const byBox = new Map(entries.map((e) => [e.box, e]))
  const textFor = (b: DescriptionBox) => {
    const e = byBox.get(b)
    return e ? symbolText(e) : null
  }

  const fBase = splitRef(byBox.get('F')?.ref ?? '').base
  const fText = textFor('F')
  // Kryss og møtepunkt binder sammen objektene i D og E; svingen gjør ikke det.
  const combination = fBase in COMBINATIONS ? fText : null
  const bend = fBase === BEND ? fText : null
  const d = textFor('D')
  const e = textFor('E')

  // «Mellom» hører til de to objektene i D og E, og leses naturlig først:
  // «mellom to høydepunkt», ikke «høydepunkt, høydepunkt, mellom».
  const gBase = splitRef(byBox.get('G')?.ref ?? '').base
  if (gBase === MELLOM && d && e) {
    const mellom = d === e ? `mellom to ${flertall(d)}` : `mellom ${d} og ${e}`
    const samlet = [textFor('C'), mellom, bend, textFor('H')]
      .filter(Boolean)
      .join(', ')
    return samlet.charAt(0).toUpperCase() + samlet.slice(1)
  }

  let core: string
  if (combination && d && e) {
    // D og E er da de to objektene som krysser eller møtes.
    core = d === e ? `${d}/${d}-${combination}` : `${d}/${e}-${combination}`
  } else {
    core = [d, e].filter(Boolean).join(', ')
  }

  const parts = [textFor('C'), core, bend, textFor('G'), textFor('H')].filter(
    (p): p is string => Boolean(p),
  )

  const text = parts.join(', ')
  if (text) return text.charAt(0).toUpperCase() + text.slice(1)

  // Start og mål har sjelden egne kolonner, men kan ha et radsymbol (16.x).
  const named = KIND_NAMES[kind]
  const fullRow = textFor('all')
  if (named) return fullRow ? `${named} – ${fullRow}` : named
  if (fullRow) return fullRow.charAt(0).toUpperCase() + fullRow.slice(1)

  // Heller vise de rå kodene enn å påstå at posten er ubeskrevet.
  const raw = BOX_ORDER.map((b) => byBox.get(b)?.ref)
    .filter(Boolean)
    .join(' ')
  return raw || 'Ingen beskrivelse'
}

/** Kolonnene i visningsrekkefølge, for rutenettet i postbeskrivelsen. */
export { BOX_ORDER }
