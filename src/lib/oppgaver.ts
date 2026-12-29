import { STEG, nesteSteg } from './status.ts'
import { harTagg, taggerPå } from './tagger.ts'
import type { Postmarkering } from './postmarkering.ts'
import type { ControlKind, ControlState, ControlStatus, Utført } from './types'

/**
 * Sjekkpunktene en oppgave består av, utover det appen allerede spør om.
 *
 * **Ordet utad er «sjekkpunkt», ordet i koden er `oppgave`.** Appen kaller
 * arbeidet en person får — utsettingen, kontrollen, innhentingen — for en
 * *oppgave*, se `OPPGAVE_LABEL` i lib/status.ts. Punktene her er noe annet: de
 * er huskelista *inne i* en slik oppgave, og heter derfor *sjekkpunkt* i alt
 * brukeren ser.
 *
 * Koden beholder `oppgave`. Navnet står i databasen og i det laget sender
 * hverandre, se lib/db.ts og lib/sync.ts, og et navnebytte der ville betydd at
 * en telefon som ennå ikke har oppdatert appen ikke fant igjen sine egne
 * punkter — midt i en sesong der lista er det som holder styr på hva som
 * gjenstår. Et ord i grensesnittet er verdt å bytte; et ord i et lagret format
 * er det ikke.
 *
 * En kontrollrunde er ikke bare «er koden riktig og henger enheten på rett
 * sted». Den er også alt løypeleggeren vet om akkurat dette løpet: at det går
 * på Emitag og at batteriet må leses av, at postbukkene er lånt og står ustøtt
 * i vind, at flagget må henges så det ses fra stien. Det er kunnskap som i dag
 * lever i en melding kvelden før — «husk å sjekke batteriet!» — og som derfor
 * huskes av noen og glemmes av andre.
 *
 * Her skrives den ned én gang, på trinnet den hører til, og så møter den den
 * som faktisk gjør arbeidet, på hver eneste post, med en rute å huke av i. Det
 * er forskjellen på en beskjed og en sjekkliste: beskjeden leses én gang og
 * blekner, sjekklista står der til noen har svart på den.
 *
 * **Oppgavene hører til arrangementet, ikke til enheten.** Det skiller dem fra
 * trinnvalget og streng modus, som er innstillinger hver enkelt setter for seg.
 * Poenget her er nettopp at løypeleggeren skal kunne be prøveløperen om noe,
 * så oppgavene deles med laget på samme vis som statuser og kommentarer.
 *
 * **Avkryssingene hører til posten**, og ligger på statusen — se
 * `ControlStatus.avkrysset`. Det er der de gjør nytte: en oppgave som er huket
 * av på post 31 sier ingenting om post 32, og det er hele grunnen til at det er
 * en liste per post framfor ett hakk per trinn.
 */

/** Én oppgave: én linje som skal gjøres på hver post, på ett trinn. */
export interface Oppgave {
  id: string
  eventId: string
  /**
   * Trinnet oppgaven hører til. Den møter den som tar en post hit — er trinnet
   * `kontrollert`, er det kontrolløren som ser den.
   */
  trinn: ControlState
  /** Selve oppgaven, som en setning: «Sjekk batterinivået på postenheten». */
  tekst: string
  /**
   * Rekkefølgen i lista.
   *
   * Et tall framfor rekkefølgen i basen: oppgavene kommer inn fra flere enheter
   * og i vilkårlig rekkefølge, og en sjekkliste som stokker om på seg selv
   * mellom to poster er en sjekkliste man begynner å lese på nytt hver gang.
   */
  n: number
  /**
   * Slaget post sjekkpunktet gjelder. Uten gjelder det alle.
   *
   * «Postbukken står stødig» har ingen mening på start, og målenheten finnes
   * bare på mål. Uten skillet får start og mål punkter som ikke passer, og
   * en liste med ett punkt som aldri kan hukes av, er en liste man slutter å
   * lese.
   */
  gjelder?: Gjelder
  /**
   * Taggen posten må ha for at sjekkpunktet skal gjelde den, se lib/tagger.ts.
   *
   * «Bruk bormaskin til bukken» hører til postene med hardt underlag, ikke
   * til alle. Med taggen blir sjekklista ulik fra post til post uten at hver
   * post må få sin egen.
   */
  tagg?: string
  /**
   * Posten sjekkpunktet gjelder alene (`Control.id`). Skrives fra postpanelet,
   * for det som bare gjelder én post: «Flagget skal henge på nordsida av
   * steinen».
   */
  post?: string
  by?: string
  at: string
  /**
   * Satt når oppgaven er fjernet, framfor at raden slettes.
   *
   * Samme grunn som for kommentarer, se lib/annotations.ts: en hard sletting
   * overlever ikke synkronisering — den andre enheten vet ingenting om at raden
   * er borte, og sender oppgaven tilbake ved neste pull.
   */
  deletedAt?: string
}

/** Slagene post et sjekkpunkt kan være avgrenset til, se `Oppgave.gjelder`. */
export type Gjelder = 'post' | 'start' | 'mål'

/** Hva et sjekkpunkt er avgrenset til i oppsettet: et slag post eller en tagg. */
export interface Avgrensning {
  gjelder?: Gjelder
  tagg?: string
}

export const GJELDER: Gjelder[] = ['post', 'start', 'mål']

/** Valget slik det står i oppsettet. `alle` er at feltet mangler. */
export const GJELDER_NAVN: Record<Gjelder | 'alle', string> = {
  alle: 'Alle',
  post: 'Poster',
  start: 'Start',
  mål: 'Mål',
}

/**
 * Posten det spørres for: slaget, id-en og taggene den har.
 *
 * Bare slaget (`ControlKind`) går også an. Da er det en liste for poster i
 * alminnelighet — klokka får en slik — og punktene som gjelder en tagg eller
 * én bestemt post, er ikke med.
 */
export interface Postinfo {
  kind?: ControlKind
  controlId?: string
  tagger?: readonly string[]
}

export type Hvilken = ControlKind | Postinfo

/** Det sjekklista trenger å vite om en post, fra posten og statusen. */
export function postinfo(
  control: { id: string; kind: ControlKind },
  status: ControlStatus | undefined,
): Postinfo {
  return { kind: control.kind, controlId: control.id, tagger: taggerPå(status) }
}

/**
 * Om sjekkpunktet gjelder denne posten.
 *
 * Uten post (`hvilken` mangler) gjelder alt: det er oppsettet og opptellingene
 * som spør slik, og de skal se hele lista. Alt som verken er start eller mål
 * — også kartbytte og passeringspunkt — regnes som post.
 */
export function gjelderFor(oppgave: Oppgave, hvilken: Hvilken | undefined): boolean {
  if (hvilken === undefined) return true
  const info: Postinfo = typeof hvilken === 'string' ? { kind: hvilken } : hvilken
  if (oppgave.post && oppgave.post !== info.controlId) return false
  if (oppgave.tagg && !harTagg(info.tagger, oppgave.tagg)) return false
  const kind = info.kind
  if (!oppgave.gjelder || !kind) return true
  if (oppgave.gjelder === 'start') return kind === 'start'
  if (oppgave.gjelder === 'mål') return kind === 'finish'
  return kind !== 'start' && kind !== 'finish'
}

/**
 * Oppgavene som kan ha sjekkpunkter.
 *
 * Hele stigen utenom `planlagt`. Det trinnet er der posten står før noen har
 * rørt den — det er ikke arbeid noen gjør, og en oppgave der ville aldri hatt
 * noen å møte. `problem` ligger utenfor stigen av samme grunn: det er en
 * beskjed om at noe må ordnes, ikke et stykke arbeid med en oppskrift.
 */
export const OPPGAVETRINN: ControlState[] = STEG.filter((s) => s !== 'planlagt')

/**
 * Hvem oppgavene på trinnet møter, i overskriften over lista.
 *
 * «Kontrolløren skal» framfor «Oppgaver for kontrollert». Den som skriver lista
 * skriver til en person, ikke til et trinn i en stige, og setningen skal minne
 * om det: det er lettere å komme på at prøveløperen bør se etter noe, enn å
 * komme på hva som hører hjemme under et statusnavn.
 */
export const OPPGAVE_EIER: Partial<Record<ControlState, string>> = {
  sjekket: 'Den som sjekker postplassen skal',
  merket: 'Den som merker skal',
  'merke-kontrollert': 'Den som kontrollerer merkinga skal',
  utsatt: 'Den som setter ut skal',
  kontrollert: 'Kontrolløren skal',
  prøveløpt: 'Prøveløperen skal',
  innhentet: 'Den som henter inn skal',
}

/** Overskriften over sjekklista i postpanelet: «Før posten er kontrollert». */
export const OPPGAVE_OVERSKRIFT: Partial<Record<ControlState, string>> = {
  sjekket: 'Før postplassen er sjekket',
  merket: 'Før merkinga er satt opp',
  'merke-kontrollert': 'Før merkinga er kontrollert',
  utsatt: 'Før posten er satt ut',
  kontrollert: 'Før posten er kontrollert',
  prøveløpt: 'Før posten er prøveløpt',
  innhentet: 'Før posten er hentet inn',
}

/** Et forslag, og hva som må stå ute på postene for at det skal passe. Uten: alltid. */
type Forslag = string | { tekst: string; for: readonly Postmarkering[] }

const MED_ENHET: readonly Postmarkering[] = ['ekt', 'emitag']

/**
 * Forslag til oppgaver, per trinn.
 *
 * En tom liste med en pluss-knapp er en liste ingen fyller ut. Den som setter
 * opp arrangementet vet godt hva kontrolløren bør se etter, men kommer ikke
 * på det stående foran et tomt felt — og de tingene som glemmes er de samme
 * fra løp til løp: batteriet, flagget, at bukken står stødig.
 *
 * Forslagene er tekst som legges inn og kan endres etterpå, ikke egne
 * oppgaver med egen mening. Da slipper resten av appen å skille på hvor en
 * oppgave kom fra.
 *
 * Hva som er verdt å se etter, kommer an på hva som står ute: batteriet leses
 * av på en emiTag-enhet, og et merkebånd har verken flagg eller bukk. Hent dem
 * med `forslagFor`.
 */
const ALLE_FORSLAG: Partial<Record<ControlState, Forslag[]>> = {
  sjekket: [
    'Detaljen finnes og stemmer med postbeskrivelsen',
    { tekst: 'Det er noe å feste enheten i', for: MED_ENHET },
    { tekst: 'Det er noe å feste merkebåndet i', for: ['merkebånd'] },
    'Posten er å komme til fra alle kanter',
  ],
  merket: ['Merkinga er tett nok til å følges i regn og skumring'],
  'merke-kontrollert': ['Merkinga henger, og fører hele veien fram'],
  utsatt: [
    { tekst: 'Postflagget henger godt, og ses fra den siden løperen kommer', for: MED_ENHET },
    { tekst: 'Postbukken står stødig', for: MED_ENHET },
    { tekst: 'Enheten er festet så den ikke kan tas med', for: MED_ENHET },
    { tekst: 'Merkebåndet henger godt, og ses fra den siden løperen kommer', for: ['merkebånd'] },
  ],
  kontrollert: [
    { tekst: 'Batterinivået på postenheten er lest av', for: ['emitag'] },
    { tekst: 'Enheten piper og blinker ved stempling', for: ['emitag'] },
    { tekst: 'Enheten er prøvd med en EKT-brikke', for: ['ekt'] },
    { tekst: 'Postflagget henger godt', for: MED_ENHET },
    { tekst: 'Postbukken står stødig', for: MED_ENHET },
    { tekst: 'Merkebåndet henger på riktig detalj', for: ['merkebånd'] },
  ],
  prøveløpt: [
    'Posten lar seg finne fra løypa, ikke bare fra koordinatene',
    'Innløpet til posten er likt fra alle veivalg',
  ],
  // Innhentingen er den ene runden der det som glemmes ikke er en post, men en
  // gjenstand: snitsla blir hengende, og bukken blir stående til neste år.
  innhentet: [
    { tekst: 'Enheten og postflagget er med tilbake', for: MED_ENHET },
    { tekst: 'Postbukken eller stativet er tatt med', for: MED_ENHET },
    { tekst: 'Merkebåndet på posten er tatt ned', for: ['merkebånd'] },
    'Merkinga fram til posten er tatt ned',
  ],
}

/**
 * Forslagene på trinnet som passer det som står ute på postene. Uten svar på
 * hva det er, er de som for emiTag, som de alltid har vært.
 */
export function forslagFor(
  trinn: ControlState,
  postmarkering: Postmarkering | null | undefined,
): string[] {
  const m = postmarkering ?? 'emitag'
  return (ALLE_FORSLAG[trinn] ?? []).flatMap((f) =>
    typeof f === 'string' ? [f] : f.for.includes(m) ? [f.tekst] : [],
  )
}

/** Oppgavene som fortsatt gjelder: de slettede utelatt. */
export function live(oppgaver: Oppgave[]): Oppgave[] {
  return oppgaver.filter((o) => !o.deletedAt)
}

/**
 * Oppgavene på ett trinn, i den rekkefølgen de skal leses.
 *
 * `n` først, tidspunktet som reserve. To enheter kan ha lagt til hver sin
 * oppgave uten å se hverandre og gitt dem samme `n`; da er den som ble skrevet
 * først den som står øverst, og lista ser lik ut på begge telefonene.
 */
export function forTrinn(
  oppgaver: Oppgave[],
  trinn: ControlState,
  /** Posten det spørres for, eller bare slaget. Uten: alle punktene på trinnet. */
  hvilken?: Hvilken,
): Oppgave[] {
  return live(oppgaver)
    .filter((o) => o.trinn === trinn && gjelderFor(o, hvilken))
    .sort((a, b) => a.n - b.n || a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
}

/** Neste ledige plass i lista på et trinn. */
export function nesteN(oppgaver: Oppgave[], trinn: ControlState): number {
  return forTrinn(oppgaver, trinn).reduce((høyest, o) => Math.max(høyest, o.n + 1), 0)
}

/** Trinnene som faktisk har oppgaver, i stigens egen rekkefølge. */
export function trinnMedOppgaver(oppgaver: Oppgave[]): ControlState[] {
  return OPPGAVETRINN.filter((t) => forTrinn(oppgaver, t).length > 0)
}

/** Om oppgaven er huket av på denne posten. */
export function erAvkrysset(
  status: ControlStatus | undefined,
  oppgaveId: string,
): boolean {
  return Boolean(status?.avkrysset?.[oppgaveId])
}

/** Hvem som huket av oppgaven på denne posten, og når. */
export function avkryssetAv(
  status: ControlStatus | undefined,
  oppgaveId: string,
): Utført | undefined {
  return status?.avkrysset?.[oppgaveId]
}

/** Oppgavene på trinnet som ennå ikke er huket av på denne posten. */
export function gjenstår(
  oppgaver: Oppgave[],
  status: ControlStatus | undefined,
  trinn: ControlState,
  hvilken?: Hvilken,
): Oppgave[] {
  return forTrinn(oppgaver, trinn, hvilken).filter((o) => !erAvkrysset(status, o.id))
}

/**
 * `avkrysset` etter at én oppgave er huket av eller av igjen.
 *
 * Signaturen skrives med, av samme grunn som `utført` på statusen finnes:
 * spørsmålet «hvem så på dette» er hele poenget med en kontrollrunde, og et
 * hakk uten navn svarer ikke på det. Er signaturen ukjent — appen er ikke satt
 * opp med navn ennå — føres hakket likevel, for et hakk uten navn er fortsatt
 * bedre enn ingen hukommelse om at oppgaven ble gjort.
 */
/**
 * `avkrysset` etter at flere punkter er huket av i ett trykk («Alt sjekket»).
 *
 * Ett regnestykke framfor ett kall per punkt: hvert kall leser statusen slik
 * den sto, og det siste ville visket ut de andre.
 */
export function medAvkryssinger(
  status: ControlStatus | undefined,
  oppgaveIder: string[],
  signatur: string | undefined,
  nå: string,
): Record<string, Utført> | undefined {
  const fra = { ...(status?.avkrysset ?? {}) }
  for (const id of oppgaveIder) if (!fra[id]) fra[id] = { by: signatur ?? '', at: nå }
  return Object.keys(fra).length > 0 ? fra : undefined
}

export function medAvkryssing(
  status: ControlStatus | undefined,
  oppgaveId: string,
  på: boolean,
  signatur: string | undefined,
  nå: string,
): Record<string, Utført> | undefined {
  const fra = { ...(status?.avkrysset ?? {}) }
  if (på) fra[oppgaveId] = { by: signatur ?? '', at: nå }
  else delete fra[oppgaveId]
  return Object.keys(fra).length > 0 ? fra : undefined
}

/**
 * `avkrysset` etter at posten er satt til et nytt trinn.
 *
 * Speiler `førUtført` i lib/annen.ts, og av samme grunn: **et trinn som
 * forlates, er ikke gjort lenger.** Den som angrer kontrollen fordi den viste
 * seg å ikke være gjort, skal ikke finne kontrollørens hakk stående når
 * kontrollen tas om igjen — da ville sjekklista sagt at batteriet var lest av,
 * uten at noen hadde lest det.
 *
 * Bare hakk på trinn *over* det nye ryddes. Hakkene på trinnet posten står på
 * og under blir stående: de hører til arbeid som fortsatt er gjort.
 *
 * Oppgaver appen ikke kjenner igjen — de kom inn fra en enhet som har hentet
 * dem, denne har ikke synket ennå — blir stående urørt. Å rydde bort et hakk
 * fordi vi ikke vet hva det gjelder, ville vært å slette andres arbeid på et
 * grunnlag som forsvinner ved neste synkronisering.
 *
 * `problem` rører ingenting: en post kan ha et problem uten at det som er gjort
 * på den blir ugjort.
 */
export function ryddAvkryssinger(
  status: ControlStatus | undefined,
  mål: ControlState,
  oppgaver: Oppgave[],
): Record<string, Utført> | undefined {
  const fra = status?.avkrysset
  if (!fra || mål === 'problem') return fra

  const til = STEG.indexOf(mål)
  if (til < 0) return fra

  const trinnFor = new Map(oppgaver.map((o) => [o.id, o.trinn]))
  const neste: Record<string, Utført> = {}
  for (const [id, hake] of Object.entries(fra)) {
    const trinn = trinnFor.get(id)
    if (trinn && STEG.indexOf(trinn) > til) continue
    neste[id] = hake
  }

  return Object.keys(neste).length > 0 ? neste : undefined
}

/**
 * Trinnet sjekklista i postpanelet skal vise.
 *
 * Arbeidet som står for tur er det som gjelder: står posten på «satt ut», er
 * det kontrollørens liste man trenger å se. Er alt gjort — posten er prøveløpt,
 * eller trinnet som står for tur har ingen oppgaver — faller den tilbake på
 * trinnet posten står på, slik at det går an å se hva som ble huket av.
 *
 * `null` når det ikke er noe å vise. De aller fleste arrangementer har ingen
 * oppgaver i det hele tatt, og da skal postpanelet se ut akkurat som før.
 */
export function sjekklisteTrinn(
  state: ControlState,
  steg: ControlState[],
  oppgaver: Oppgave[],
  hvilken?: Hvilken,
): ControlState | null {
  const neste = nesteSteg(state, steg)
  if (neste && forTrinn(oppgaver, neste, hvilken).length > 0) return neste
  if (forTrinn(oppgaver, state, hvilken).length > 0) return state
  return null
}

/**
 * Setningen som møter den som krysser av med oppgaver igjen.
 *
 * Antallet står i den, framfor bare «du har oppgaver igjen»: forskjellen på én
 * og fire er forskjellen på et lite trykk til og en tur tilbake til posten.
 */
export function gjenstårTekst(antall: number, trinn: ControlState): string {
  const eier = OPPGAVE_EIER[trinn] ?? 'Den som gjør denne oppgaven skal'
  const hva =
    antall === 1
      ? '1 sjekkpunkt er ikke huket av'
      : `${antall} sjekkpunkter er ikke huket av`
  return `${hva}. ${eier} gjøre dem på hver post.`
}

/**
 * Om posten er tatt til et trinn med sjekkpunkter stående igjen.
 *
 * Måles bare på trinn posten faktisk har nådd. En post som ikke er kontrollert
 * ennå, har ikke glemt kontrollørens oppgaver; den venter bare på kontrolløren.
 */
export function harGlemteSjekkpunkter(
  oppgaver: Oppgave[],
  status: ControlStatus | undefined,
  /** Slaget posten er, så punkter for bare start eller mål ikke regnes med på resten. */
  kind: ControlKind | undefined,
): boolean {
  if (!status?.utført) return false
  return trinnMedOppgaver(oppgaver).some(
    (t) =>
      status.utført?.[t] &&
      gjenstår(oppgaver, status, t, {
        kind,
        controlId: status.controlId,
        tagger: taggerPå(status),
      }).length > 0,
  )
}

/**
 * Hvor mange poster som er tatt til et trinn med oppgaver stående igjen.
 *
 * Står i postoversikten, som er lista man ser på kvelden før løpet, mens det
 * ennå er tid til å sende noen ut. I postpanelet ville tallet kommet for sent
 * og til feil person — den som står ved posten ser sin egen liste der.
 */
export function posterMedGjenstående(
  oppgaver: Oppgave[],
  statuser: ControlStatus[],
  /** Slaget til hver post. Taggene og id-en leses av statusen. */
  slag?: (controlId: string) => ControlKind | undefined,
): number {
  return statuser.filter((s) => harGlemteSjekkpunkter(oppgaver, s, slag?.(s.controlId))).length
}
