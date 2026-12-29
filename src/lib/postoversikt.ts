/**
 * Oversikten over alle postene i arrangementet, samlet på én rad hver.
 *
 * Det er den lista man trenger når man ikke står i skogen: når bilen skal
 * pakkes, når enhetene skal programmeres, og når noen spør «hvor langt er
 * dere?». Den svarer på noe kartet ikke gjør — kartet viser én post om gangen,
 * mens dette er alle sammen samtidig, med kodene under hverandre der to like
 * koder er umulige å overse.
 *
 * Rene funksjoner, uten React og uten filhåndtering: det som skal skrives ut
 * eller ut i et regneark må kunne regnes ut og prøves for seg. Selve filene
 * bygges i lib/eksport.ts.
 */

import { sammePerson } from './annen'
import { mineTrinn } from './tildeling'
import { erNotat, erÅpen, type Annotation } from './annotations'
import { kortKode, spesialnumre, visningskode } from './control'
import { allePostIderILøype } from './gafling'
import { beskrivPost } from './merking'
import { gjøremålPå, gjøremålstagger, taggerPå, type Gjøremål } from './tagger'
import { harGlemteSjekkpunkter, type Oppgave } from './oppgaver'
import {
  merkeFor,
  sjekkMotRegister,
  type Kodemerke,
  type Postregister,
  type Registersjekk,
} from './postregister'
import { brukerEnheter, type Postmarkering } from './postmarkering'
import { STATE_LABEL, STEG, erUtsatt, nesteSteg } from './status'
import type { Control, ControlKind, ControlState, ControlStatus, EventData } from './types'

/** Én post, slik den står i oversikten. */
export interface OversiktRad {
  controlId: string
  kind: ControlKind
  /** Koden som gjelder nå — feltets, ikke løypefilas, om de er ulike. */
  kode: string
  /** Sann når koden er endret i felt, med det løypefila sa. */
  varKode?: string
  /** Løypene posten inngår i, i den rekkefølgen løypene står i fila. */
  løyper: string[]
  beskrivelse: string
  state: ControlState
  statusTekst: string
  /** Antall stemplingsenheter. Én når ingen har sagt noe annet, null i et løp uten enheter. */
  enheter: number
  stativ: boolean
  /** Taggene på posten, se lib/tagger.ts. */
  tagger: string[]
  /**
   * Taggene som er noe som må ordnes før løpet («Trenger bukk»), og hvem som
   * har ordnet dem. De står også i `tagger`.
   */
  gjøremål: Gjøremål[]
  /** Hvem som sist gjorde noe med posten, og når. */
  av?: string
  når?: string
  /**
   * Kontrolltrinnene som ble gjort av den som gjorde arbeidet selv.
   *
   * Et faktum om posten, ikke en regel — det regnes ut uansett hva
   * arrangementet krever, se lib/annen.ts. Poenget med en kontrollrunde er at
   * det er noen andre som ser, og en post der samme person både satte ut og
   * kontrollerte, har ikke hatt den runden. Det er ikke synlig noe annet sted:
   * i postpanelet står bare siste endring, og i kartet er posten grønn.
   */
  sammePerson: ControlState[]
  /**
   * Hvem som har ansvar for hvilke trinn, som ferdig lesbare par.
   *
   * Tatt med i raden framfor å slås opp i statusen igjen ute i tabellen: den
   * som fordeler arbeid vil se hele fordelingen ved siden av hverandre, og det
   * er nettopp det denne lista er til for.
   */
  ansvar: { trinn: ControlState; navn: string }[]
  /** Trinnene på denne posten som venter på deg. */
  mine: ControlState[]
  /**
   * Trinnet som står for tur, og hvem som har fått det. Mangler på en post som
   * er ferdig, og på en med problem.
   */
  neste?: { trinn: ControlState; navn?: string }
  /** Posten er tatt videre med sjekkpunkter som ikke er huket av, se lib/oppgaver.ts. */
  glemteSjekkpunkter: boolean
  /** Kommentarer som venter på at noen gjør noe. */
  åpne: number
  notat: string[]
  /**
   * Sann når en annen post i arrangementet har samme kode.
   *
   * To poster med samme kode er ikke en smakssak: løperen stempler den ene og
   * får den andre godkjent, eller motsatt. Det er nesten umulig å se i kartet,
   * og helt tydelig i en liste sortert på kode — som er halve grunnen til at
   * denne oversikten finnes.
   */
  duplikat: boolean
  /**
   * Hva postregisteret sier om koden, når det er noe å si: enheten har et
   * åpent avvik, koden står ikke i registeret, eller enheten er opptatt.
   * Mangler når koden er i orden, og når arrangementet ikke har noe register.
   */
  register?: Kodemerke
}

/**
 * Hvor mange stemplingsenheter en post skal ha.
 *
 * Standarden er én. Den står her, ett sted, framfor som en `?? 1` spredt utover
 * oversikten, eksporten og postpanelet — tre steder som kunne blitt uenige om
 * hva en post uten svar betyr.
 */
export function enheterPå(status: ControlStatus | undefined): number {
  return status?.enheter ?? 1
}

/** Tallene nederst: det man trenger for å pakke bilen og vite hvor det står. */
export interface Oversiktssum {
  poster: number
  enheter: number
  stativ: number
  utsatt: number
  /**
   * Poster der et kontrolltrinn ble gjort av den som gjorde arbeidet selv.
   *
   * Telles per post, ikke per trinn: spørsmålet er hvor mange poster som ikke
   * har hatt to par øyne på seg, og en post der samme person både merket,
   * merkekontrollerte, satte ut og kontrollerte, er én slik post — ikke to.
   */
  sammePerson: number
  åpne: number
  /** Gjøremålene på postene til sammen, og hvor mange av dem som er ordnet. */
  gjøremål: number
  ordnet: number
  /** Kodene som brukes av mer enn én post. */
  duplikater: string[]
}

export interface OversiktArg {
  event: EventData
  statuses: Map<string, ControlStatus>
  annotations: Annotation[]
  /**
   * Postene som skal med. Uten dette tas alle postene i arrangementet med —
   * det er hele poenget med en oversikt over kodene som brukes.
   */
  controls?: Control[]
  /** Din egen signatur, så dine egne trinn kan merkes. Uten den merkes ingen. */
  signatur?: string
  /** Arrangementets stige, se lib/status.ts. Uten den regnes hele. */
  steg?: ControlState[]
  /** Sjekkpunktene laget har skrevet, se lib/oppgaver.ts. */
  oppgaver?: Oppgave[]
  /** Postregisteret fra arrangørsystemet, når arrangementet har et. */
  register?: Postregister | null
  /** Hva som står ute på postene. Uten enheter er det ingen å telle, se lib/postmarkering.ts. */
  postmarkering?: Postmarkering | null
}

/**
 * Kodene i arrangementet holdt opp mot postregisteret.
 *
 * Bare vanlige poster: start, mål og passeringspunkter har ingen postenhet med
 * kode, og ville ellers stått som «ikke i registeret» i hvert eneste
 * arrangement. Koden er den som gjelder nå, feltets framfor løypefilas.
 */
export function registersjekk(
  register: Postregister,
  controls: Control[],
  statuses: Map<string, ControlStatus>,
): Registersjekk {
  return sjekkMotRegister(
    register,
    controls
      .filter((c) => c.kind === 'normal')
      .map((c) => visningskode(c, statuses.get(c.id))),
  )
}

/**
 * Bygger oversikten, sortert på kode.
 *
 * Kodene sorteres som tall der de er tall, ellers som ord. «31» skal komme før
 * «100», og det gjør den ikke i en vanlig tekstsortering. Poster uten kode —
 * start, mål, passeringspunkter — havner til slutt: de har ingen kode å slå
 * opp, og lista er sortert for å slås opp i.
 */
export function postoversikt(arg: OversiktArg): OversiktRad[] {
  const { event, statuses, annotations } = arg
  const controls = arg.controls ?? event.controls

  const iLøyper = new Map<string, string[]>()
  for (const løype of event.courses) {
    for (const id of allePostIderILøype(løype)) {
      const liste = iLøyper.get(id)
      if (liste) {
        if (!liste.includes(løype.name)) liste.push(løype.name)
      } else iLøyper.set(id, [løype.name])
    }
  }

  const lapper = new Map<string, Annotation[]>()
  for (const a of annotations) {
    if (!a.controlId) continue
    const liste = lapper.get(a.controlId)
    if (liste) liste.push(a)
    else lapper.set(a.controlId, [a])
  }

  const brukt = new Map<string, number>()
  for (const c of controls) {
    const kode = visningskode(c, statuses.get(c.id))
    if (kode) brukt.set(kode, (brukt.get(kode) ?? 0) + 1)
  }

  // Start og mål får S1 og F1 der fila ikke gir dem en kode, se lib/control.ts.
  const numre = spesialnumre(controls)

  const medEnheter = brukerEnheter(arg.postmarkering)
  const steg = arg.steg ?? STEG
  const gjøremål = gjøremålstagger(statuses.values())
  const sjekk = arg.register
    ? registersjekk(arg.register, controls, statuses)
    : undefined

  const rader = controls.map((control): OversiktRad => {
    const status = statuses.get(control.id)
    const state = status?.state ?? 'planlagt'
    const mine = lapper.get(control.id) ?? []
    const kode = visningskode(control, status)
    const neste = nesteSteg(state, steg)

    return {
      controlId: control.id,
      kind: control.kind,
      kode: kortKode(control, status, numre.get(control.id)),
      varKode:
        status?.code && status.code !== control.code
          ? (control.code ?? undefined)
          : undefined,
      løyper: iLøyper.get(control.id) ?? [],
      beskrivelse: beskrivPost(event, control, status?.descriptions ?? control.descriptions),
      state,
      statusTekst: STATE_LABEL[state],
      enheter: medEnheter ? enheterPå(status) : 0,
      stativ: status?.stativ ?? false,
      tagger: taggerPå(status),
      gjøremål: gjøremålPå(status, gjøremål),
      av: status?.by,
      når: status?.at,
      sammePerson: sammePerson(status),
      ansvar: STEG.filter((s) => status?.tildelt?.[s]).map((s) => ({
        trinn: s,
        navn: status!.tildelt![s]!,
      })),
      mine: mineTrinn(status, arg.signatur, steg),
      neste: neste && { trinn: neste, navn: status?.tildelt?.[neste] },
      glemteSjekkpunkter: harGlemteSjekkpunkter(arg.oppgaver ?? [], status, control.kind),
      åpne: mine.filter(erÅpen).length,
      notat: mine.filter(erNotat).map((a) => a.text),
      duplikat: Boolean(kode && (brukt.get(kode) ?? 0) > 1),
      register:
        sjekk && control.kind === 'normal' ? merkeFor(sjekk, kode) : undefined,
    }
  })

  return rader.sort(påKode)
}

function påKode(a: OversiktRad, b: OversiktRad): number {
  const na = Number(a.kode)
  const nb = Number(b.kode)
  const aTall = a.kode !== '' && Number.isFinite(na)
  const bTall = b.kode !== '' && Number.isFinite(nb)

  if (aTall && bTall) return na - nb
  // Tallkodene først: de er postene, og det er dem lista er til for.
  if (aTall !== bTall) return aTall ? -1 : 1
  return a.kode.localeCompare(b.kode, 'nb')
}

export function oppsummer(rader: OversiktRad[]): Oversiktssum {
  const duplikater = [
    ...new Set(rader.filter((r) => r.duplikat).map((r) => r.kode)),
  ].sort((a, b) => a.localeCompare(b, 'nb'))

  return {
    poster: rader.length,
    enheter: rader.reduce((sum, r) => sum + r.enheter, 0),
    stativ: rader.filter((r) => r.stativ).length,
    utsatt: rader.filter((r) => erUtsatt(r.state)).length,
    sammePerson: rader.filter((r) => r.sammePerson.length > 0).length,
    åpne: rader.reduce((sum, r) => sum + r.åpne, 0),
    gjøremål: rader.reduce((sum, r) => sum + r.gjøremål.length, 0),
    ordnet: rader.reduce((sum, r) => sum + r.gjøremål.filter((g) => g.ordnet).length, 0),
    duplikater,
  }
}
