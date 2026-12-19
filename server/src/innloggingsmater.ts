import type { Innloggingsvalg } from '../../src/lib/tilgang.ts'
import type { Portvakt } from './auth.ts'
import type { Innlogget } from './brukere.ts'
import type { Lokalbrukere } from './lokale.ts'
import {
  autentiserMotEventor,
  EVENTOR_URL,
  EventorNede,
  type EventorOppsett,
  liste,
  rolleFraEventor,
} from './eventor.ts'

/**
 * Innloggingsmåtene: hver klubb som setter opp sin egen server, velger selv.
 *
 * En måte er en liten modul som tar det brukeren skrev i skjemaet, og svarer
 * med hvem det er — eller at det ikke gikk. Alt annet (kapselen, økta,
 * bremsen mot gjetting, tilgangsnivåene) er felles og ligger utenfor, så en ny
 * måte er én fil her og én linje i `MÅTER` under.
 *
 * Verten velger med `INNLOGGING` i `.env`, for eksempel `INNLOGGING=eventor`.
 * Uten variabelen gjelder `passord`, som er slik tjenesten alltid har virket.
 *
 * To slags svar:
 * - `felles`: enheten er godkjent, men serveren vet ikke hvem som bruker den.
 *   Alle som er inne, kan alt. Det er det felles passordet.
 * - `bruker`: en person serveren kjenner igjen neste gang. Da gjelder
 *   tilgangsnivåene i hvert arrangement, se `src/lib/tilgang.ts`.
 */

export type Innloggingssvar =
  | { slag: 'felles' }
  | { slag: 'bruker'; person: Innlogget }
  /** `status` 401 teller som et feilet forsøk i bremsen; andre gjør det ikke. */
  | { slag: 'avvist'; status: number; melding: string; kode: string }

export interface Innloggingsmåte extends Innloggingsvalg {
  loggInn(svar: Record<string, string>): Promise<Innloggingssvar>
}

/** Det felles passordet, se `auth.ts`. */
export function passordmåte(portvakt: Portvakt): Innloggingsmåte {
  return {
    id: 'passord',
    navn: 'Passord',
    hjelp: 'Skriv passordet én gang. Denne enheten blir husket etterpå.',
    felt: [
      {
        navn: 'passord',
        etikett: 'Passord',
        type: 'password',
        autocomplete: 'current-password',
      },
    ],
    loggInn: (svar) =>
      Promise.resolve(
        portvakt.sjekkPassord(svar.passord ?? '')
          ? { slag: 'felles' }
          : { slag: 'avvist', status: 401, melding: 'Feil passord.', kode: 'feil-passord' },
      ),
  }
}

/** Eventor-brukeren, se `eventor.ts`. */
export function eventormåte(
  oppsett: EventorOppsett,
  hent: typeof fetch = fetch,
): Innloggingsmåte {
  return {
    id: 'eventor',
    navn: 'Eventor',
    hjelp: 'Logg inn med brukeren du har i Eventor. Passordet lagres ikke her.',
    felt: [
      {
        navn: 'brukernavn',
        etikett: 'Brukernavn i Eventor',
        type: 'text',
        autocomplete: 'username',
      },
      {
        navn: 'passord',
        etikett: 'Passord',
        type: 'password',
        autocomplete: 'current-password',
      },
    ],
    async loggInn(svar) {
      const brukernavn = (svar.brukernavn ?? '').trim()
      const passord = svar.passord ?? ''
      if (!brukernavn || !passord) {
        return {
          slag: 'avvist',
          status: 401,
          melding: 'Skriv brukernavn og passord.',
          kode: 'feil-passord',
        }
      }

      let person
      try {
        person = await autentiserMotEventor(oppsett, brukernavn, passord, hent)
      } catch (feil) {
        if (!(feil instanceof EventorNede)) throw feil
        // Ikke brukerens feil, og skal ikke telle som et gjett.
        return { slag: 'avvist', status: 502, melding: feil.message, kode: 'eventor-nede' }
      }
      if (!person) {
        return {
          slag: 'avvist',
          status: 401,
          melding: 'Feil brukernavn eller passord.',
          kode: 'feil-passord',
        }
      }

      const rolle = rolleFraEventor(person, oppsett)
      if (!rolle) {
        return {
          slag: 'avvist',
          status: 403,
          melding: 'Du er ikke medlem av klubben denne tjenesten er satt opp for.',
          kode: 'ikke-i-klubben',
        }
      }
      return {
        slag: 'bruker',
        person: {
          kilde: 'eventor',
          eksternId: person.personId,
          navn: person.navn || brukernavn,
          epost: person.epost,
          rolle,
        },
      }
    },
  }
}

/** Brukeren med brukernavn og passord på denne serveren, se `lokale.ts`. */
export function lokalmåte(lokale: Lokalbrukere): Innloggingsmåte {
  return {
    id: 'lokal',
    navn: 'Bruker',
    hjelp:
      'Logg inn med brukeren du har her. Har du ingen, ber du den som styrer tjenesten om en invitasjon.',
    felt: [
      { navn: 'brukernavn', etikett: 'Brukernavn', type: 'text', autocomplete: 'username' },
      {
        navn: 'passord',
        etikett: 'Passord',
        type: 'password',
        autocomplete: 'current-password',
      },
    ],
    async loggInn(svar) {
      const person = await lokale.sjekk(svar.brukernavn ?? '', svar.passord ?? '')
      return person
        ? { slag: 'bruker', person }
        : {
            slag: 'avvist',
            status: 401,
            melding: 'Feil brukernavn eller passord.',
            kode: 'feil-passord',
          }
    },
  }
}

/**
 * Måtene verten kan velge mellom. En ny måte legges til her.
 *
 * `passkey` står i lista, men er ikke en måte med et skjema: den er en snarvei
 * til en bruker en av de andre måtene har gitt, se `passkey.ts`.
 */
export const MÅTER = ['passord', 'eventor', 'lokal', 'passkey'] as const

/** Måtene som gir brukere serveren kjenner igjen — det en passnøkkel må ha å feste seg til. */
export const GIR_BRUKERE: readonly Måtenavn[] = ['eventor', 'lokal']

export type Måtenavn = (typeof MÅTER)[number]

/**
 * Leser `INNLOGGING`. Kaster med en beskjed verten kan gjøre noe med.
 *
 * Tom eller utelatt gir `passord`. En ukjent måte stanser oppstarten framfor å
 * bli hoppet over: en skrivefeil skal ikke stille gi en annen innlogging enn
 * den verten trodde hen satte opp.
 */
export function lesMåtenavn(rå: string | undefined): Måtenavn[] {
  const navn = liste(rå).map((del) => del.toLowerCase())
  if (navn.length === 0) return ['passord']
  for (const ett of navn) {
    if (!(MÅTER as readonly string[]).includes(ett)) {
      throw new Error(
        `INNLOGGING: «${ett}» er ikke en innloggingsmåte. Velg blant: ${MÅTER.join(', ')}.`,
      )
    }
  }
  return [...new Set(navn)] as Måtenavn[]
}

/** Oppsettet for Eventor fra miljøet. Kaster når noe verten må fylle inn, mangler. */
export function lesEventorOppsett(miljø: Record<string, string | undefined>): EventorOppsett {
  const nøkkel = miljø.EVENTOR_API_KEY?.trim()
  const organisasjonId = miljø.EVENTOR_ORGANISATION_ID?.trim()
  if (!nøkkel || !organisasjonId) {
    throw new Error(
      'INNLOGGING=eventor trenger EVENTOR_API_KEY og EVENTOR_ORGANISATION_ID. Se «.env.eksempel».',
    )
  }
  const adminRoller = liste(miljø.EVENTOR_ADMIN_ROLES)
  return {
    nøkkel,
    organisasjonId,
    // Rolletype 2 er den de som administrerer klubben i Eventor, har.
    adminRoller: adminRoller.length > 0 ? adminRoller : ['2'],
    // `EVENTOR_ADMIN_PERSONER` er navnet fra før administratorene kunne
    // utnevnes i appen. De som står der, er de verten selv har pekt ut.
    superadminPersoner: [
      ...new Set([
        ...liste(miljø.EVENTOR_SUPERADMIN_PERSONER),
        ...liste(miljø.EVENTOR_ADMIN_PERSONER),
      ]),
    ],
    url: miljø.EVENTOR_URL?.trim().replace(/\/+$/, '') || EVENTOR_URL,
  }
}

/** Det innloggingssida trenger om en måte: alt unntatt selve innloggingen. */
export function somValg(måte: Innloggingsmåte): Innloggingsvalg {
  return { id: måte.id, navn: måte.navn, hjelp: måte.hjelp, felt: måte.felt }
}
