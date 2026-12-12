/**
 * Hvem du er, til bruk på kommentarer, versjoner og avkryssinger.
 *
 * Rollen ligger her også, se lib/rolle.ts: den hører til personen som holder
 * telefonen, ikke til arrangementet.
 *
 * Navnet er der for at de andre i laget skal se hvem som har gjort hva. Når
 * serveren kjenner brukeren (Eventor eller en lokal bruker), kommer navnet
 * fra innloggingen (`personFraInnlogging`), og appen spør ikke. Med felles
 * passord og for en gjest skriver man det selv i `NameDialog`. Rollen velges
 * i postlista, der filteret den gir, står.
 */

import type { Rolle } from './rolle'

export interface Person {
  firstName: string
  lastName: string
  /**
   * Hva du gjør i laget, når du har sagt det. Se lib/rolle.ts.
   *
   * Valgfri: et lite løp har ingen roller, og navnet alene er nok til å
   * signere det du gjør.
   */
  rolle?: Rolle
}

/**
 * Navnet slik det vises: fornavn og forbokstaven i etternavnet.
 *
 * Kort nok til å stå på en kommentar i kartet, men entydig nok i et lag der
 * alle kjenner hverandre fra før.
 */
export function displayName(person: Person): string {
  const fornavn = person.firstName.trim()
  const etternavn = person.lastName.trim()
  if (!etternavn) return fornavn
  // Siste ledd av etternavnet: «van der Berg» blir «B.», ikke «v.».
  const siste = etternavn.split(/\s+/).at(-1) ?? etternavn
  return `${fornavn} ${siste[0].toUpperCase()}.`
}

/** Om navnet er utfylt godt nok til å kunne stå på en kommentar. */
export function isComplete(person: Person | null): person is Person {
  return Boolean(person?.firstName.trim() && person?.lastName.trim())
}

/**
 * Navnet fra innloggingen, når serveren kjenner brukeren (Eventor eller en
 * lokal bruker). Eventor gir hele navnet i ett, med fornavnene først, så det
 * siste ordet blir etternavnet. Rollen tas vare på fra den som alt er lagret.
 */
export function personFraInnlogging(navn: string, før: Person | null): Person | null {
  const ord = navn.trim().split(/\s+/).filter(Boolean)
  if (ord.length === 0) return null
  const lastName = ord.length > 1 ? (ord.at(-1) ?? '') : ''
  const firstName = (ord.length > 1 ? ord.slice(0, -1) : ord).join(' ')
  return { firstName, lastName, ...(før?.rolle ? { rolle: før.rolle } : {}) }
}

/** Om to personer har samme navn og rolle. */
export function sammePerson(a: Person | null, b: Person | null): boolean {
  return (
    a?.firstName === b?.firstName && a?.lastName === b?.lastName && a?.rolle === b?.rolle
  )
}
