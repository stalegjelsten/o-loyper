import { STEG, nesteSteg } from './status'
import type { Annotation } from './annotations'
import type { ControlState, ControlStatus } from './types'

/**
 * Hvem som har ansvar for hva.
 *
 * Et lite løp fordeler ingenting: den som er ute tar postene i den rekkefølgen
 * som passer, og appen skal ikke be om noe annet. Et større løp gjør det
 * motsatte — «du tar nordre del, Jens prøveløper A-løypa» — og da lever
 * fordelingen i dag i en meldingstråd, der den ikke er til å slå opp i når man
 * står i skogen og lurer på om post 34 var ens egen.
 *
 * **Tildelingen går på trinn, ikke på post.** Det er slik arbeidet faktisk
 * fordeles: prøveløperen får prøveløping på åtte poster, ikke åtte poster i sin
 * helhet, og den som henter inn er sjelden den som satte ut. En tildeling per
 * post ville tvunget de tre-fire rollene på en post inn i ett navn.
 *
 * **Ingenting er obligatorisk.** En post uten tildeling er en post hvem som
 * helst kan ta, og det er den vanlige tilstanden. Tildelingen markerer og
 * filtrerer; den sperrer aldri, og appen spør aldri om den.
 */

/** Hvem som har ansvar for et trinn på denne posten, når noen har det. */
export function tildeltTil(
  status: ControlStatus | undefined,
  trinn: ControlState,
): string | undefined {
  return status?.tildelt?.[trinn]
}

/**
 * `tildelt` etter at et trinn er gitt til noen — eller frigitt.
 *
 * `undefined` som navn fjerner tildelingen. Et tomt objekt blir til
 * `undefined`, så en status som ikke har noen tildelinger igjen heller ikke
 * bærer et tomt felt rundt til resten av laget.
 */
export function medTildeling(
  status: ControlStatus | undefined,
  trinn: ControlState,
  navn: string | undefined,
): Partial<Record<ControlState, string>> | undefined {
  const neste = { ...status?.tildelt }
  if (navn) neste[trinn] = navn
  else delete neste[trinn]
  return Object.keys(neste).length > 0 ? neste : undefined
}

/**
 * Trinnene på denne posten som er dine, og som ennå ikke er gjort.
 *
 * At trinnet gjenstår er hele poenget. En prøveløper som har prøveløpt post 31
 * skal se lista si sju igjen, ikke åtte — ellers måtte hen holde regnskapet i
 * hodet, som er nettopp det tildelingen skulle spare hen for. Tildelingen
 * slettes derimot ikke når trinnet gjøres: den er svaret på «hvem hadde
 * ansvaret», og det spørsmålet overlever at arbeidet er utført.
 *
 * Målt mot arrangementets egen stige: et trinn som er slått av kan ingen gjøre,
 * og skal ikke stå igjen som noe som venter på deg.
 */
export function mineTrinn(
  status: ControlStatus | undefined,
  signatur: string | undefined,
  steg: ControlState[],
): ControlState[] {
  if (!signatur) return []
  const nå = status?.state ?? 'planlagt'
  return steg.filter(
    (s) => status?.tildelt?.[s] === signatur && gjenstår(s, nå),
  )
}

/**
 * Om et trinn ennå ikke er nådd på en post som står på `nå`.
 *
 * `problem` ligger utenfor stigen, og da gjenstår alt: en post som må ordnes er
 * ikke ferdig med noe som helst, og den som har den skal fortsatt se den.
 */
function gjenstår(trinn: ControlState, nå: ControlState): boolean {
  const i = STEG.indexOf(nå)
  if (i < 0) return true
  return STEG.indexOf(trinn) > i
}

/** Om posten har minst ett trinn som venter på deg. */
export function erMin(
  status: ControlStatus | undefined,
  signatur: string | undefined,
  steg: ControlState[],
): boolean {
  return mineTrinn(status, signatur, steg).length > 0
}

/**
 * Trinnet du bør ta neste gang du står ved denne posten.
 *
 * Er det du som har ansvaret for neste trinn, er det åpenbart det. Er du tildelt
 * noe lenger fram — prøveløping på en post som ennå ikke er satt ut — er svaret
 * fortsatt det trinnet, for det er det du venter på; men det er ikke din tur
 * ennå, og lista sier det med «venter på utsetting».
 */
export function mittNesteTrinn(
  status: ControlStatus | undefined,
  signatur: string | undefined,
  steg: ControlState[],
): ControlState | undefined {
  return mineTrinn(status, signatur, steg)[0]
}

/**
 * Om trinnet er ditt og klart til å gjøres nå.
 *
 * Klart betyr at det er posten sitt neste trinn: en prøveløper kan ikke
 * prøveløpe en post ingen har satt ut. Uten skillet ville «mine poster» sendt
 * folk ut til poster ingen kan gjøre noe med ennå.
 */
export function klarForMeg(
  status: ControlStatus | undefined,
  signatur: string | undefined,
  steg: ControlState[],
): boolean {
  const mitt = mittNesteTrinn(status, signatur, steg)
  if (!mitt) return false
  return nesteSteg(status?.state ?? 'planlagt', steg) === mitt
}

/**
 * Navnene appen har sett i dette arrangementet, sortert.
 *
 * Det finnes ingen brukerliste — adgangen går gjennom delingsnøkkelen, og navnet
 * ligger på enheten, se lib/user.ts. Men alle som har gjort noe har satt
 * signaturen sin på det, og det er godt nok til å slippe å taste et navn på
 * nytt for hver post. Den som ennå ikke har gjort noe — en prøveløper som skal
 * få postene sine før hen har åpnet appen — må tastes inn én gang, og dukker
 * opp i lista fra da av.
 *
 * Ditt eget navn er alltid med. Du har kanskje ikke gjort noe ennå, men du er
 * utvilsomt en av dem som kan få en post.
 */
export function kjenteNavn(kilder: {
  statuses: Iterable<ControlStatus>
  annotations?: Iterable<Annotation>
  signatur?: string
}): string[] {
  const navn = new Set<string>()
  if (kilder.signatur) navn.add(kilder.signatur)

  for (const status of kilder.statuses) {
    if (status.by) navn.add(status.by)
    for (const gjort of Object.values(status.utført ?? {})) {
      if (gjort?.by) navn.add(gjort.by)
    }
    for (const til of Object.values(status.tildelt ?? {})) {
      if (til) navn.add(til)
    }
  }

  for (const lapp of kilder.annotations ?? []) {
    if (lapp.by) navn.add(lapp.by)
    for (const svar of lapp.replies ?? []) {
      if (svar.by) navn.add(svar.by)
    }
  }

  return [...navn].sort((a, b) => a.localeCompare(b, 'nb'))
}

/** Det én person har fått på ett trinn. */
export interface Personoppgave {
  trinn: ControlState
  /** Postene trinnet er gitt på. */
  antall: number
  /** Av dem: de som ennå ikke har nådd trinnet. */
  igjen: number
}

/** Alt én person har fått, til oversikten over hvem som har hva. */
export interface Personfordeling {
  navn: string
  trinn: Personoppgave[]
  /** Postene personen har minst ett trinn på, til å velge dem ut med ett trykk. */
  poster: string[]
}

/**
 * Hvem som har fått hva, per person.
 *
 * Svaret på spørsmålet den som fordeler stiller kvelden før: har alle fått noe,
 * og har noen fått for mye? Tildelingene ligger på postene, se `tildelt` på
 * statusen — her snus de, så de kan leses per navn framfor per post.
 *
 * `igjen` måles mot stigen på samme måte som `mineTrinn`, så tallet her er det
 * samme som personen selv ser i lista si. Trinn arrangementet har slått av,
 * telles ikke: det er tildelinger ingen kan gjøre noe med.
 *
 * `controlIds` begrenser til postene oversikten viser. Uten den telles alt.
 */
export function fordelingPerPerson(
  statuses: Iterable<ControlStatus>,
  steg: ControlState[],
  controlIds?: ReadonlySet<string>,
): Personfordeling[] {
  const perNavn = new Map<
    string,
    { trinn: Map<ControlState, Personoppgave>; poster: Set<string> }
  >()

  for (const status of statuses) {
    if (!status.tildelt) continue
    if (controlIds && !controlIds.has(status.controlId)) continue
    const nå = status.state ?? 'planlagt'
    for (const trinn of steg) {
      const navn = status.tildelt[trinn]
      if (!navn) continue
      let person = perNavn.get(navn)
      if (!person) {
        person = { trinn: new Map(), poster: new Set() }
        perNavn.set(navn, person)
      }
      let oppgave = person.trinn.get(trinn)
      if (!oppgave) {
        oppgave = { trinn, antall: 0, igjen: 0 }
        person.trinn.set(trinn, oppgave)
      }
      oppgave.antall++
      if (gjenstår(trinn, nå)) oppgave.igjen++
      person.poster.add(status.controlId)
    }
  }

  return [...perNavn.entries()]
    .map(([navn, { trinn, poster }]) => ({
      navn,
      trinn: steg.flatMap((s) => trinn.get(s) ?? []),
      poster: [...poster],
    }))
    .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
}
