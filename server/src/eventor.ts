/**
 * Innlogging mot Eventor, orienteringsforbundets medlemssystem.
 *
 * Brukernavnet og passordet er de samme som på eventor.orientering.no. De
 * sendes videre til Eventor sammen med klubbens API-nøkkel, og lagres aldri
 * her: det vi tar vare på, er hvem Eventor sa at det var. Samme flyt som i
 * arrangørsystemet, så en person er samme bruker i begge appene.
 *
 * Svaret er XML. Det leses med noen få mønstre framfor en XML-tolker: serveren
 * har ingen avhengigheter (se `store.ts`), og `Person` fra Eventor er liten og
 * har stått stille i årevis.
 */

import type { Rolle } from '../../src/lib/tilgang.ts'

/** En person slik Eventor beskriver dem i `authenticatePerson`. */
export interface EventorPerson {
  personId: string
  navn: string
  epost: string | null
  /** Klubben personen er medlem av. */
  organisasjonId: string | null
  /** Rollene personen har, per klubb. Rolletypene har ingen navn i API-et. */
  roller: { organisasjonId: string; rolletype: string }[]
}

export interface EventorOppsett {
  /** Klubbens API-nøkkel, fra Eventor under Administrasjon → Innstillinger. */
  nøkkel: string
  /** Klubbens organisasjons-id i Eventor. Bare medlemmer der slipper inn. */
  organisasjonId: string
  /** Rolletypene som gjør en til administrator her. */
  adminRoller: string[]
  /**
   * Person-id-er som er superadministratorer: de som eier tjenesten. Rollen
   * kommer herfra og kan ikke endres i appen.
   */
  superadminPersoner: string[]
  url: string
}

export const EVENTOR_URL = 'https://eventor.orientering.no'

/** Eventor svarte ikke, eller svarte med en feil som ikke handler om passordet. */
export class EventorNede extends Error {}

export function utenEntiteter(tekst: string): string {
  const tegn = (kode: number, rå: string) =>
    Number.isInteger(kode) && kode >= 0 && kode <= 0x10ffff ? String.fromCodePoint(kode) : rå
  return tekst
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (rå, n: string) => tegn(Number(n), rå))
    .replace(/&#x([0-9a-f]+);/gi, (rå, n: string) => tegn(parseInt(n, 16), rå))
    .replace(/&amp;/g, '&')
}

/** Innholdet i hvert element med dette navnet, i rekkefølge. */
export function elementer(xml: string, navn: string): string[] {
  const mønster = new RegExp(`<${navn}(?:\\s[^>]*)?>([\\s\\S]*?)</${navn}>`, 'g')
  return [...xml.matchAll(mønster)].map((treff) => treff[1])
}

export function tekst(xml: string, navn: string): string | null {
  const første = elementer(xml, navn)[0]
  if (første === undefined) return null
  return utenEntiteter(første.replace(/<[^>]*>/g, '')).trim() || null
}

function attributt(xml: string, element: string, navn: string): string | null {
  const mønster = new RegExp(`<${element}\\s[^>]*?\\b${navn}="([^"]*)"`)
  const treff = mønster.exec(xml)
  return treff ? utenEntiteter(treff[1]).trim() || null : null
}

/** Leser `Person` fra svaret til `authenticatePerson`. */
export function lesEventorPerson(xml: string): EventorPerson {
  const person = elementer(xml, 'Person')[0]
  if (person === undefined) throw new Error('Svaret fra Eventor inneholdt ingen person.')

  const roller = elementer(person, 'Role').flatMap((rolle) => {
    const organisasjonId = tekst(rolle, 'OrganisationId')
    const rolletype = tekst(rolle, 'RoleTypeId')
    return organisasjonId && rolletype ? [{ organisasjonId, rolletype }] : []
  })
  // Rollene har sine egne `OrganisationId`. Uten dem står bare personens egen
  // klubb igjen, enten rett på personen eller inne i `Organisation`.
  const utenRoller = person.replace(/<Role(?:\s[^>]*)?>[\s\S]*?<\/Role>/g, '')

  const personId = tekst(utenRoller, 'PersonId')
  if (!personId) throw new Error('Svaret fra Eventor inneholdt ingen person.')

  const navn = elementer(utenRoller, 'PersonName')[0] ?? ''
  const fornavn = elementer(navn, 'Given')
    .map((del) => utenEntiteter(del).trim())
    .filter(Boolean)
  return {
    personId,
    navn: [...fornavn, tekst(navn, 'Family')].filter(Boolean).join(' '),
    epost: attributt(utenRoller, 'Tele', 'mailAddress'),
    organisasjonId: tekst(utenRoller, 'OrganisationId'),
    roller,
  }
}

/**
 * Rollen personen får her, eller `null` når hen ikke hører til klubben.
 *
 * En rolle i klubben teller som å høre til, også uten medlemskap der: en
 * løypelegger lånt fra naboklubben kan få en rolle i Eventor og slippe inn.
 */
export function rolleFraEventor(
  person: EventorPerson,
  oppsett: Pick<EventorOppsett, 'organisasjonId' | 'adminRoller' | 'superadminPersoner'>,
): Rolle | null {
  const typer = person.roller
    .filter((rolle) => rolle.organisasjonId === oppsett.organisasjonId)
    .map((rolle) => rolle.rolletype)
  if (typer.length === 0 && person.organisasjonId !== oppsett.organisasjonId) return null
  if (oppsett.superadminPersoner.includes(person.personId)) return 'superadmin'
  return typer.some((type) => oppsett.adminRoller.includes(type)) ? 'admin' : 'medlem'
}

/**
 * Sjekker brukernavn og passord mot Eventor. `null` når Eventor ikke godtar dem.
 *
 * `hent` kan byttes ut i tester, som ikke skal ringe Eventor.
 */
export async function autentiserMotEventor(
  oppsett: Pick<EventorOppsett, 'nøkkel' | 'url'>,
  brukernavn: string,
  passord: string,
  hent: typeof fetch = fetch,
): Promise<EventorPerson | null> {
  // Eventor tar dem som HTTP-hoder, og et hode kan bare ha tegn opp til U+00FF.
  // Æ, ø og å går; et passord med noe mer eksotisk kan uansett ikke være riktig.
  if (/[^ -~ -ÿ]/.test(brukernavn + passord)) return null

  let svar: Response
  try {
    svar = await hent(`${oppsett.url}/api/authenticatePerson`, {
      headers: {
        ApiKey: oppsett.nøkkel,
        Username: brukernavn,
        Password: passord,
        Accept: 'application/xml',
      },
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new EventorNede('Fikk ikke kontakt med Eventor. Prøv igjen om litt.')
  }
  if (svar.status >= 500) {
    throw new EventorNede(`Eventor svarte med en feil (${svar.status}). Prøv igjen om litt.`)
  }
  if (!svar.ok) return null
  try {
    return lesEventorPerson(await svar.text())
  } catch {
    throw new EventorNede('Fikk et uventet svar fra Eventor. Prøv igjen om litt.')
  }
}

/** En kommadelt liste fra miljøet, uten tomme ledd. */
export function liste(rå: string | undefined): string[] {
  return (rå ?? '')
    .split(',')
    .map((del) => del.trim())
    .filter(Boolean)
}

/** Et medlem i klubben, slik lista over medlemmer gir dem. */
export interface Medlem {
  eksternId: string
  navn: string
}

/**
 * Leser `PersonList` fra `GET /api/persons/organisations/{id}`: alle
 * medlemmene i klubben. Bare id og navn tas vare på — det er alt som trengs for
 * å gi noen tilgang, og ingenting mer skal ligge i minnet her.
 */
export function lesPersonliste(xml: string): Medlem[] {
  if (!/<PersonList[\s>]/.test(xml)) {
    throw new Error('Svaret fra Eventor inneholdt ingen personliste.')
  }
  return elementer(xml, 'Person').flatMap((person) => {
    try {
      const lest = lesEventorPerson(`<Person>${person}</Person>`)
      return lest.navn ? [{ eksternId: lest.personId, navn: lest.navn }] : []
    } catch {
      return []
    }
  })
}

/**
 * Alle medlemmene i klubben, hentet med klubbens API-nøkkel (uten noens
 * passord). Kaster `EventorNede` når Eventor ikke svarer, eller gir en tom
 * liste — det er nesten sikkert en feil der, ikke en klubb uten medlemmer.
 */
export async function hentMedlemmer(
  oppsett: Pick<EventorOppsett, 'nøkkel' | 'url' | 'organisasjonId'>,
  hent: typeof fetch = fetch,
): Promise<Medlem[]> {
  let svar: Response
  try {
    svar = await hent(
      `${oppsett.url}/api/persons/organisations/${encodeURIComponent(oppsett.organisasjonId)}`,
      {
        headers: { ApiKey: oppsett.nøkkel, Accept: 'application/xml' },
        signal: AbortSignal.timeout(15_000),
      },
    )
  } catch {
    throw new EventorNede('Fikk ikke kontakt med Eventor. Prøv igjen om litt.')
  }
  if (!svar.ok) {
    throw new EventorNede(`Eventor svarte med en feil (${svar.status}). Prøv igjen om litt.`)
  }
  let medlemmer: Medlem[]
  try {
    medlemmer = lesPersonliste(await svar.text())
  } catch {
    throw new EventorNede('Fikk et uventet svar fra Eventor. Prøv igjen om litt.')
  }
  if (medlemmer.length === 0) throw new EventorNede('Eventor ga en tom medlemsliste.')
  return medlemmer
}
