import type { ControlState } from './types'

/**
 * Framdriften en post går gjennom, fra planlagt til prøveløpt.
 *
 * Trinnene er arbeidet et arrangement faktisk består av, i den rekkefølgen det
 * gjøres — og av ulike folk:
 *
 * - **Planlagt** — posten finnes i løypefila, og ingen har vært på stedet ennå.
 * - **Sjekket** — noen har vært på postplassen og sett at den holder: at
 *   detaljen finnes, at den er den beskrivelsen sier, og at det går an å henge
 *   en enhet der.
 * - **Merket** — snitslinga eller merkinga fram til posten er satt opp.
 * - **Merke kontrollert** — en annen enn den som merket har gått strekket og
 *   sett at merkinga henger og fører dit den skal.
 * - **Satt ut** — enheten henger i skogen.
 * - **Post kontrollert** — en annen enn den som satte ut har vært innom og sett
 *   at koden og stedet stemmer. Hele poenget med en kontrollrunde er at det er
 *   noen andre som ser.
 * - **Prøveløpt** — en prøveløper har funnet posten fra løypa, ikke fra en
 *   liste med koordinater. Det er den siste sjekken, og den eneste som fanger
 *   posten som står helt riktig, men bak et stup ingen kommer opp.
 * - **Hentet inn** — enheten er tatt ned igjen etter løpet. Det er det ene
 *   trinnet som skjer *etter* at løpet er over, og det eneste som betyr at
 *   posten ikke lenger står i skogen — se `erUtsatt`.
 *
 * Rekkefølgen her er den ene kilden til framdriften: lister, knapper og
 * opptellinger leser den herfra framfor å skrive den ned på nytt. Det gjelder
 * også når et arrangement har slått av noen av trinnene, se `aktiveSteg` —
 * rekkefølgen er den samme, det er bare færre trinn i den.
 *
 * `problem` står med vilje utenfor. Det er ikke et trinn på veien, men en
 * beskjed om at noe må ordnes, og en post med problem regnes ikke som satt ut
 * uansett hvor langt den var kommet.
 */
export const STEG: ControlState[] = [
  'planlagt',
  'sjekket',
  'merket',
  'merke-kontrollert',
  'utsatt',
  'kontrollert',
  'prøveløpt',
  'innhentet',
]

/**
 * Trinnene som ikke kan slås av.
 *
 * `planlagt` er der posten står før noen har rørt den — uten det trinnet ville
 * en ny post ikke hatt noen status i det hele tatt. `utsatt` er selve saken:
 * det er dette spørsmålet appen finnes for å svare på, og både opptellingen av
 * hva som gjenstår og varselet om flyttede poster hviler på at trinnet finnes,
 * se `erUtsatt`.
 */
export const FASTE_STEG: ControlState[] = ['planlagt', 'utsatt']

/** Alle statuser en post kan ha, med problem først: det haster mest. */
export const ALLE_STATUSER: ControlState[] = ['problem', ...STEG]

/** Statusen som norsk ord, til lister, knapper og opplesing. */
export const STATE_LABEL: Record<ControlState, string> = {
  planlagt: 'Planlagt',
  sjekket: 'Sjekket',
  merket: 'Merket',
  'merke-kontrollert': 'Merke kontrollert',
  utsatt: 'Satt ut',
  kontrollert: 'Post kontrollert',
  prøveløpt: 'Prøveløpt',
  innhentet: 'Hentet inn',
  problem: 'Problem',
}

/**
 * Oppgaven som det den ber om, til bruk der arbeidet gis til en person.
 *
 * **Tida i ordet er forskjellen.** `STATE_LABEL` står i fortid — «Satt ut»,
 * «Post kontrollert» — fordi den svarer på hva som er gjort. En oppgave er
 * ikke gjort ennå, og står derfor i bydeform: «Sett ut post», «Kontroller
 * post». Jens får ikke «Satt ut», han får beskjed om å sette ut posten.
 *
 * Det er også det som skiller de to nedtrekkene i postoversikten fra
 * hverandre. Med de samme ordene i begge var det ene ikke til å skille fra det
 * andre — og de gjør stikk motsatte ting: det ene slår fast at arbeidet er
 * unnagjort, det andre ber noen om å gjøre det.
 *
 * Oppgavene sier hva som skal gjøres med hva, ikke bare handlingen: «Sjekk
 * merkebånd» og «Kontroller post» er to ulike runder i skogen, og «Sjekk» og
 * «Kontroll» alene ville vært til å blande.
 *
 * `planlagt` og `problem` står ikke her. Planlagt er der posten står før noen
 * har rørt den — det er løypeleggerens eget arbeid, og ikke noe som deles ut.
 * Problem er en beskjed om at noe må ordnes, ikke et stykke arbeid med en
 * oppskrift.
 */
export const OPPGAVE_LABEL: Partial<Record<ControlState, string>> = {
  sjekket: 'Sjekk postplassering',
  merket: 'Sett ut merkebånd',
  'merke-kontrollert': 'Sjekk merkebånd',
  utsatt: 'Sett ut post',
  kontrollert: 'Kontroller post',
  prøveløpt: 'Prøveløp post',
  innhentet: 'Ta inn post',
}

/** Oppgavenavnet, med statusnavnet som reserve for et trinn uten eget. */
export function oppgaveTekst(state: ControlState): string {
  return OPPGAVE_LABEL[state] ?? STATE_LABEL[state]
}

/**
 * Én setning om hva trinnet betyr, til dialogen der de slås av og på.
 *
 * Trinnene heter det laget kaller dem, og de navnene er korte fordi de brukes
 * mellom folk som allerede vet hva de driver med. Den som skal velge hvilke av
 * dem arrangementet skal ha, trenger setningen bak navnet.
 */
export const STATE_FORKLARING: Record<ControlState, string> = {
  planlagt: 'Posten står i løypefila, og ingen har vært på stedet ennå.',
  sjekket: 'Noen har vært på postplassen og sett at den holder.',
  merket: 'Snitslinga eller merkinga fram til posten er satt opp.',
  'merke-kontrollert':
    'En annen har gått strekket og sett at merkinga fører dit den skal.',
  utsatt: 'Enheten henger i skogen.',
  kontrollert: 'En annen enn den som satte ut har sett at kode og sted stemmer.',
  prøveløpt: 'En prøveløper har funnet posten fra løypa.',
  innhentet: 'Enheten er tatt ned igjen etter løpet.',
  problem: 'Noe må ordnes før posten er i orden.',
}

/**
 * Stigen slik den gjelder for ett arrangement.
 *
 * Ikke alle arrangementer har alt arbeidet. Et løp uten merking har ingen bruk
 * for «merket» og «merke kontrollert», og da skal ikke den som setter ut måtte
 * trykke seg forbi to trinn som aldri kommer til å skje. Trinn som er slått av
 * forsvinner fra knappene og fra opptellingen, og stigen går rett fra trinnet
 * før til trinnet etter.
 *
 * De faste trinnene blir med uansett hva som står i lista, se `FASTE_STEG`.
 */
export function aktiveSteg(valgte: ControlState[] | undefined): ControlState[] {
  if (!valgte) return [...STEG]
  return STEG.filter((s) => FASTE_STEG.includes(s) || valgte.includes(s))
}

/** Statusen som en av dagens, med ukjente verdier lest som planlagt. */
export function normaliserState(state: string | undefined): ControlState {
  if (!state) return 'planlagt'
  return ALLE_STATUSER.includes(state as ControlState)
    ? (state as ControlState)
    : // Noe vi ikke kjenner er tryggest å lese som «ikke gjort». Da blir posten
      // stående i lista som noe som gjenstår, framfor å bli borte i en gruppe
      // ingen ser på.
      'planlagt'
}

/**
 * Knappeteksten for å sette en status.
 *
 * Skrevet ut framfor utledet av `STATE_LABEL`: «Merk som utsatt» er det
 * løypeleggere sier, mens «Merk som satt ut» ville vært maskinens setning.
 */
const MERK: Record<ControlState, string> = {
  planlagt: 'Tilbake til planlagt',
  sjekket: 'Merk som sjekket',
  merket: 'Merk som merket',
  'merke-kontrollert': 'Merk merkinga kontrollert',
  utsatt: 'Merk som utsatt',
  kontrollert: 'Merk som kontrollert',
  prøveløpt: 'Merk som prøveløpt',
  innhentet: 'Merk som hentet inn',
  problem: 'Problem',
}

/**
 * Teksten for å ta ett trinn tilbake.
 *
 * Ett trinn, ikke helt til start: den som har prøveløpt en post og ser at
 * kontrollen ikke var gjort, skal ikke måtte krysse av posten som utsatt på
 * nytt for å rette det.
 */
const ANGRE: Record<ControlState, string> = {
  planlagt: 'Angre',
  sjekket: 'Angre sjekk',
  merket: 'Angre merking',
  'merke-kontrollert': 'Angre merkekontroll',
  utsatt: 'Angre utsetting',
  kontrollert: 'Angre kontroll',
  prøveløpt: 'Angre prøveløping',
  innhentet: 'Angre innhenting',
  problem: 'Angre',
}

export function merkTekst(state: ControlState): string {
  return MERK[state]
}

export function angreTekst(state: ControlState): string {
  return ANGRE[state]
}

/**
 * Om posten står ute i skogen.
 *
 * Trinnene fra utsatt og oppover betyr at enheten henger der — helt til noen
 * henter den inn igjen. **Innhentet er derfor unntaket i rekka**, og det er det
 * eneste trinnet som er det: stigen måler ellers hvor langt fram arbeidet er
 * kommet, mens innhentingen tar posten ut av skogen igjen. Uten unntaket ville
 * opptellingen sagt «40 av 40 satt ut» om et løp der alt var ryddet.
 *
 * Det er dette spørsmålet både opptellingen «satt ut», knappene i postpanelet
 * og varselet om flyttede poster i versjonsdialogen bygger på — og de skal
 * svare likt, også når det kommer et nytt trinn på stigen.
 *
 * Måles mot hele stigen, ikke mot arrangementets egen: et trinn som er slått av
 * flytter ikke hvor i rekken utsettingen ligger, og en post som står på et
 * avslått trinn skal telles der den faktisk er.
 *
 * Kartet spør ikke om dette: der har hvert trinn sin egen farge, se
 * STATE_COLORS i lib/postsymbol.ts.
 */
export function erUtsatt(state: ControlState): boolean {
  if (state === 'innhentet') return false
  const i = STEG.indexOf(state)
  return i >= STEG.indexOf('utsatt')
}

/**
 * Trinnet etter dette, eller undefined når posten er ferdig.
 *
 * `steg` er stigen som gjelder for arrangementet. Står posten på et trinn som
 * er slått av — det ble krysset av før noen skrudde det av, eller det kom inn
 * fra en i laget som har trinnet på — hoppes det fram til det første aktive
 * trinnet etter. Alternativet ville vært en post uten vei videre.
 */
export function nesteSteg(
  state: ControlState,
  steg: ControlState[] = STEG,
): ControlState | undefined {
  const i = STEG.indexOf(state)
  // Problem ligger ikke på stigen, og har derfor ikke noe neste trinn.
  if (i < 0) return undefined
  return steg.find((s) => STEG.indexOf(s) > i)
}

/** Trinnet før dette, eller undefined når posten står på det første. */
export function forrigeSteg(
  state: ControlState,
  steg: ControlState[] = STEG,
): ControlState | undefined {
  const i = STEG.indexOf(state)
  if (i <= 0) return undefined
  return [...steg].reverse().find((s) => STEG.indexOf(s) < i)
}

/**
 * Trinnet en post med problem går tilbake til når problemet er ordnet.
 *
 * Problem ligger utenfor stigen, og sier ingenting om hvor langt posten var
 * kommet. Uten dette måtte «Fjern problem» sette den til planlagt, og en post
 * som var satt ut og kontrollert, mistet framdriften sin fordi flagget hang
 * skjevt. `førProblem` er trinnet den sto på; for en status fra før feltet
 * fantes, er det øverste trinnet noen har ført som gjort (`utført`).
 *
 * Er trinnet siden slått av, brukes det nærmeste under som arrangementet har.
 */
export function trinnFørProblem(
  status: { førProblem?: ControlState; utført?: Partial<Record<ControlState, unknown>> } | undefined,
  steg: ControlState[] = STEG,
): ControlState {
  const husket =
    status?.førProblem ??
    [...STEG].reverse().find((s) => status?.utført?.[s]) ??
    'planlagt'
  const i = STEG.indexOf(husket)
  if (i <= 0) return 'planlagt'
  return [...steg].reverse().find((s) => STEG.indexOf(s) <= i) ?? 'planlagt'
}

/** Hvor mange poster som står på hver status. Nuller for dem ingen står på. */
export function tellStatuser(
  states: ControlState[],
): Record<ControlState, number> {
  const tall = Object.fromEntries(ALLE_STATUSER.map((s) => [s, 0])) as Record<
    ControlState,
    number
  >
  for (const state of states) tall[state]++
  return tall
}

/**
 * Hvor mange poster som har kommet minst så langt.
 *
 * Trinnene er en stige, og den som er prøveløpt har åpenbart også vært merket.
 * En opptelling som bare talte dem som står nøyaktig på trinnet, ville sagt
 * «merket: 0» om et arrangement der alt er satt ut — sant om hvor postene står
 * akkurat nå, men ikke svar på det man spurte om, som er hvor mye av arbeidet
 * som er gjort.
 *
 * Poster med problem teller ikke med. De er tatt ut av rekken til noen har
 * ordnet det, og skal ikke se ut som framdrift.
 */
export function antallNådd(
  tall: Record<ControlState, number>,
  state: ControlState,
): number {
  const fra = STEG.indexOf(state)
  if (fra < 0) return 0
  return STEG.slice(fra).reduce((sum, s) => sum + tall[s], 0)
}

/** Ett trinn i oppsummeringen: hvor mange som har nådd det, av hvor mange. */
export interface Framdrift {
  state: ControlState
  nådd: number
  total: number
  /** Andelen som har nådd trinnet, mellom 0 og 1. Ingen poster gir 0. */
  andel: number
}

/**
 * Framdriften per trinn, til oppsummeringen i postlista.
 *
 * `planlagt` er ikke med: alle poster er planlagt, og en linje som alltid står
 * på hundre prosent er en linje som ikke sier noe. Trinn som er slått av er
 * heller ikke med — men et trinn noen faktisk står på tas med likevel, ellers
 * ville de postene forsvunnet ut av oppsummeringen uten spor.
 */
export function framdrift(
  tall: Record<ControlState, number>,
  aktive: ControlState[] = STEG,
): Framdrift[] {
  const total = ALLE_STATUSER.reduce((sum, s) => sum + tall[s], 0)
  return STEG.filter(
    (s) => s !== 'planlagt' && (aktive.includes(s) || tall[s] > 0),
  ).map((state) => {
    const nådd = antallNådd(tall, state)
    return { state, nådd, total, andel: total > 0 ? nådd / total : 0 }
  })
}

/**
 * Statusene som skal ha hver sin gruppe i postlista.
 *
 * Problem først, så stigen. Et trinn som er slått av blir med når noen står på
 * det: postene skal være å finne, ikke bare telles — ellers ville en post som
 * ble krysset av som «merket» rett før trinnet ble slått av, blitt borte fra
 * lista uten at noen hadde gjort noe med den.
 */
export function synligeStatuser(
  tall: Record<ControlState, number>,
  aktive: ControlState[] = STEG,
): ControlState[] {
  return ALLE_STATUSER.filter(
    (s) => s === 'problem' || aktive.includes(s) || tall[s] > 0,
  )
}
