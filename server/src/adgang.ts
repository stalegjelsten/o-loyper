import type { IncomingMessage } from 'node:http'
import {
  type Bruker,
  INGEN,
  type MinTilgang,
  type Nivå,
} from '../../src/lib/tilgang.ts'
import { lesCookie, likeHemmeligheter, ØKT_COOKIE, Portvakt } from './auth.ts'
import { BRUKERØKT_LEVETID_MS, type Brukerlager } from './brukere.ts'
import type { LagretGjestelenke } from './gjester.ts'
import { type Innloggingsmåte, passordmåte } from './innloggingsmater.ts'

/**
 * Hvem som spør, og hva de får lov til.
 *
 * Portvakta (`auth.ts`) kan passordet og signerer nøkler. Dette laget ligger
 * over og svarer på det rutene faktisk lurer på: er det en enhet med det felles
 * passordet, en bruker vi kjenner, eller en annen tjeneste — og hvilket nivå
 * har de i dette arrangementet.
 */

export type Hvem =
  /** En enhet som har skrevet det felles passordet. Vi vet ikke hvem som holder den. */
  | { slag: 'felles' }
  /** En annen tjeneste hos samme vert, som et arrangørsystem. Se `TJENESTE_NOKKEL`. */
  | { slag: 'tjeneste' }
  /**
   * En bruker serveren kjenner. `superadmin` er sann når hen er
   * superadministrator og har slått på superadmin-modus i denne økta, se
   * `settSuperadmin`.
   */
  | { slag: 'bruker'; bruker: Bruker; superadmin: boolean }
  /**
   * En med en gjestelenke til enkelte løyper. Kjennes på nøkkelen i adressen,
   * ikke på en kapsel, og gjelder bare arrangementet lenka hører til. Se
   * `gjester.ts` og `GJEST` i `api.ts`.
   */
  | { slag: 'gjest'; lenke: LagretGjestelenke }

/**
 * Om den som spør, kan laste ned kartfilene til kart fra kartarkivet, se
 * `Bruker.kartfiler`. Med det felles passordet og for en tjeneste finnes ingen
 * bruker å ta retten fra; en gjest har den aldri.
 */
export function kanLasteNedKartfiler(hvem: Hvem | null): boolean {
  if (!hvem) return false
  if (hvem.slag === 'bruker') return hvem.bruker.kartfiler
  return hvem.slag === 'felles' || hvem.slag === 'tjeneste'
}

/** Merket foran øktkoden til en bruker. Det felles passordets kode begynner på «1.». */
const BRUKERMERKE = '2.'

export interface AdgangOppsett {
  /** Måtene verten har valgt. Uten: bare det felles passordet. */
  måter?: Innloggingsmåte[]
  /** Nøkkelen en annen tjeneste viser fram i `Authorization: Bearer …`. */
  tjenestenøkkel?: string
}

export class Adgang {
  readonly måter: Innloggingsmåte[]
  #portvakt: Portvakt
  #brukere: Brukerlager
  #tjenestenøkkel: string | undefined
  #medPassord: boolean
  /**
   * Forespørsler serveren lager selv for en bruker, se `somBruker`. Nøkkelen
   * er selve objektet, så ingen forespørsel utenfra kan havne her.
   */
  #interne = new WeakMap<IncomingMessage, Bruker>()

  constructor(portvakt: Portvakt, brukere: Brukerlager, oppsett: AdgangOppsett = {}) {
    this.#portvakt = portvakt
    this.#brukere = brukere
    this.måter = oppsett.måter ?? [passordmåte(portvakt)]
    this.#tjenestenøkkel = oppsett.tjenestenøkkel || undefined
    this.#medPassord = this.måter.some((måte) => måte.id === 'passord')
  }

  /** Om verten har gitt en annen tjeneste en nøkkel (`TJENESTE_NOKKEL`). */
  get harTjeneste(): boolean {
    return this.#tjenestenøkkel !== undefined
  }

  get brukere(): Brukerlager {
    return this.#brukere
  }

  /** Hvem forespørselen kommer fra, eller `null` når den ikke er godkjent. */
  hvem(req: IncomingMessage): Hvem | null {
    const intern = this.#interne.get(req)
    // Aldri superadmin-modus: den hører til økta i en nettleser.
    if (intern) return { slag: 'bruker', bruker: intern, superadmin: false }

    const bærer = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (bærer && this.#tjenestenøkkel && likeHemmeligheter(bærer, this.#tjenestenøkkel)) {
      return { slag: 'tjeneste' }
    }

    const kode = lesCookie(req.headers.cookie, ØKT_COOKIE)
    if (!kode) return null
    if (kode.startsWith(BRUKERMERKE)) {
      const øktkode = kode.slice(BRUKERMERKE.length)
      const bruker = this.#brukere.brukerForØkt(øktkode)
      if (!bruker) return null
      // Rollen sjekkes hver gang, ikke bare da modusen ble slått på. Bare en
      // superadministrator har modusen: en administrator ser at
      // arrangementene finnes, men ikke inn i dem (se `ruter/tilgang.ts`).
      const superadmin =
        bruker.rolle === 'superadmin' && this.#brukere.superadminTil(øktkode) !== null
      return { slag: 'bruker', bruker, superadmin }
    }
    // En kapsel fra det felles passordet gjelder bare så lenge verten har det
    // som innloggingsmåte. Uten sjekken ville en enhet som ble godkjent før
    // verten byttet til brukere, fortsatt vært eier av alt.
    return this.#medPassord && this.#portvakt.erGyldigØktkode(kode)
      ? { slag: 'felles' }
      : null
  }

  /**
   * Merker en forespørsel serveren har laget selv (MCP, se `mcp/intern.ts`)
   * som brukerens. Den går så gjennom de samme rutene og den samme
   * tilgangssjekken som om brukeren selv hadde spurt fra appen.
   */
  somBruker(req: IncomingMessage, bruker: Bruker): void {
    this.#interne.set(req, bruker)
  }

  erGodkjent(req: IncomingMessage): boolean {
    return this.hvem(req) !== null
  }

  /** Øktkoden (uten brukermerke) fra kapselen i forespørselen, om det er en brukerøkt. */
  øktkode(req: IncomingMessage): string | undefined {
    const kode = lesCookie(req.headers.cookie, ØKT_COOKIE)
    return kode?.startsWith(BRUKERMERKE) ? kode.slice(BRUKERMERKE.length) : undefined
  }

  /**
   * Logger inn med en av måtene, og gir `Set-Cookie`-verdien når det gikk.
   *
   * Bremsen mot gjetting står utenfor (se `/api/logg-inn`): den er lik for alle
   * måtene, og skal ikke kunne glemmes av en ny.
   */
  async loggInn(
    måteId: string | undefined,
    svar: Record<string, string>,
    sikker: boolean,
  ): Promise<
    | { ok: true; kapsel: string; bruker: Bruker | null }
    | { ok: false; status: number; melding: string; kode: string }
  > {
    // Uten oppgitt måte gjelder den første: en klient fra før måtene fantes,
    // sender bare passordet.
    const måte = måteId ? this.måter.find((m) => m.id === måteId) : this.måter[0]
    if (!måteId && måte && måte.id !== 'passord') {
      // En app fra før måtene viser bare et passordfelt, og kan ikke logge inn
      // på en vert som har valgt noe annet. Uten dette fikk den «Skriv
      // brukernavn og passord» under et skjema uten brukernavn.
      return {
        ok: false,
        status: 400,
        melding: `Innloggingen er endret til ${måte.navn}. Last sida inn på nytt for å logge inn.`,
        kode: 'last-på-nytt',
      }
    }
    if (!måte) {
      return {
        ok: false,
        status: 400,
        melding: 'Ukjent innloggingsmåte.',
        kode: 'ukjent-måte',
      }
    }

    const resultat = await måte.loggInn(svar)
    if (resultat.slag === 'avvist') {
      return {
        ok: false,
        status: resultat.status,
        melding: resultat.melding,
        kode: resultat.kode,
      }
    }
    if (resultat.slag === 'felles') {
      return { ok: true, kapsel: this.#portvakt.øktCookie(sikker), bruker: null }
    }
    const bruker = this.#brukere.taImot(resultat.person)
    const kode = this.#brukere.nyØkt(bruker.id)
    return {
      ok: true,
      kapsel: Portvakt.kapsel(BRUKERMERKE + kode, BRUKERØKT_LEVETID_MS, sikker),
      bruker,
    }
  }

  /**
   * En ny økt for en bruker som alt er kjent, og `Set-Cookie`-verdien for den.
   *
   * For innlogging som ikke går gjennom en av måtene — en passnøkkel beviser
   * hvem det er, men spør ikke kilden på nytt. Navnet, rollen og `sist_inne`
   * står derfor urørt, se `passkey.ts`.
   */
  øktFor(bruker: Bruker, sikker: boolean): string {
    const kode = this.#brukere.nyØkt(bruker.id)
    return Portvakt.kapsel(BRUKERMERKE + kode, BRUKERØKT_LEVETID_MS, sikker)
  }

  /**
   * Slår superadmin-modus på eller av i økta til den som spør, og gir når den
   * går ut. `null` når den er av — eller når den som spør, ikke er en
   * superadministrator og derfor ikke kan slå den på.
   */
  settSuperadmin(req: IncomingMessage, på: boolean): number | null {
    const kode = lesCookie(req.headers.cookie, ØKT_COOKIE)
    if (!kode?.startsWith(BRUKERMERKE)) return null
    const øktkode = kode.slice(BRUKERMERKE.length)
    const bruker = this.#brukere.brukerForØkt(øktkode)
    if (!bruker || (på && bruker.rolle !== 'superadmin')) return null
    return this.#brukere.settSuperadmin(øktkode, på)
  }

  /** Når superadmin-modusen til den som spør, går ut, eller `null` når den er av. */
  superadminTil(req: IncomingMessage): number | null {
    const kode = lesCookie(req.headers.cookie, ØKT_COOKIE)
    if (!kode?.startsWith(BRUKERMERKE)) return null
    return this.#brukere.superadminTil(kode.slice(BRUKERMERKE.length))
  }

  /** Tar økta fra den som spør. Kapselen slettes av den som kaller. */
  loggUt(req: IncomingMessage) {
    const kode = lesCookie(req.headers.cookie, ØKT_COOKIE)
    if (kode?.startsWith(BRUKERMERKE)) {
      this.#brukere.slettØkt(kode.slice(BRUKERMERKE.length))
    }
  }

  /**
   * Nivået den som spør, har i arrangementet. `null` er ingen tilgang.
   *
   * - Det felles passordet og andre tjenester er eiere overalt, slik det var
   *   før nivåene fantes.
   * - En superadministrator i superadmin-modus er eier overalt: noen må kunne
   *   rydde i et arrangement der eieren er borte. Uten modusen er hen som
   *   alle andre, se `settSuperadmin`. En administrator har ikke modusen, og
   *   kommer bare inn der hen står i tilgangslista: løypene skal kunne holdes
   *   hemmelige også for den som styrer tjenesten og selv skal løpe.
   * - Ellers gjelder det som står på brukeren i tilgangslista.
   * - Står brukeren ikke der, gir delelenka nivået eieren har valgt for den, og
   *   brukeren skrives inn i lista. Å kunne nøkkelen er det samme som å ha fått
   *   lenka, og etter første besøk kan eieren se og endre hvem det var.
   */
  nivå(hvem: Hvem, eventId: string): Nivå | null {
    if (hvem.slag === 'gjest') {
      if (hvem.lenke.eventId !== eventId) return null
      return hvem.lenke.modus === 'kontroll' ? 'felt' : 'innsyn'
    }
    if (hvem.slag !== 'bruker') return 'eier'
    if (hvem.superadmin) return 'eier'

    const satt = this.#brukere.nivå(eventId, hvem.bruker.id)
    if (satt !== null) return satt === INGEN ? null : satt

    const fraLenka = this.#brukere.lenkenivå(eventId)
    if (fraLenka === INGEN) return null
    this.#brukere.settNivå(eventId, hvem.bruker.id, fraLenka, 'lenke')
    return fraLenka
  }

  /** Det appen får vite om tilgangen til den som spør. */
  minTilgang(hvem: Hvem, nivå: Nivå): MinTilgang {
    if (hvem.slag === 'gjest') {
      return {
        nivå,
        styrt: true,
        bruker: null,
        gjest: {
          modus: hvem.lenke.modus,
          navn: hvem.lenke.navn,
          ...(hvem.lenke.løpId ? { løp: true } : {}),
        },
      }
    }
    return {
      nivå,
      styrt: hvem.slag === 'bruker',
      bruker: hvem.slag === 'bruker' ? hvem.bruker : null,
    }
  }
}
