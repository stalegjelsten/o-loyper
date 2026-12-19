import { randomUUID } from 'node:crypto'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'
import type { Bruker, Passnøkkel } from '../../src/lib/tilgang.ts'
import type { Brukerlager } from './brukere.ts'

/**
 * Passnøkler (passkey): innlogging med fingeren, ansiktet eller skjermlåsen.
 *
 * En passnøkkel er ikke en innloggingsmåte for seg selv, men en snarvei til en
 * bruker som alt finnes. Den som har logget inn på vanlig vis (Eventor), kan
 * legge til en nøkkel på enheten, og slipper siden å skrive passordet der.
 * Verten slår det på med `passkey` i `INNLOGGING`, ved siden av en måte som gir
 * brukere: `INNLOGGING=eventor,passkey`.
 *
 * Selve WebAuthn-sjekken (CBOR, COSE, signaturer i flere formater) gjør
 * `@simplewebauthn/server`. Det er den eneste pakka serveren har, og den er her
 * fordi en hjemmesnekret utgave av akkurat dette er feil sted å spare. Den
 * lastes først når noen bruker en passnøkkel, så en server uten passkey aldri
 * trenger at den er installert.
 *
 * To ting nøkkelen ikke gjør:
 * - Den spør ikke kilden på nytt. Medlemskapet og rollen leses bare når noen
 *   logger inn med Eventor, og derfor virker nøkkelen bare en tid etter siste
 *   slike innlogging, se `PASSKEY_FRIST_MS`.
 * - Den lager ingen bruker. En nøkkel serveren ikke kjenner, er bare avvist.
 */

export interface PasskeyOppsett {
  /** Vertsnavnet nøklene bindes til. En nøkkel laget for ett navn, virker ikke på et annet. */
  rpId: string
  /** Adressen nettleseren står på, med `https://`. Signaturen dekker den. */
  origin: string
  /** Navnet nøkkelen står under i enhetens liste. */
  navn: string
}

/**
 * Oppsettet fra adressen tjenesten bor på (`SERVER_URL`).
 *
 * Adressen må være kjent på forhånd og kan ikke leses av forespørselen: det er
 * nettopp den en falsk side ville løyet om.
 */
export function passkeyOppsett(serverUrl: string): PasskeyOppsett {
  const adresse = new URL(serverUrl)
  return { rpId: adresse.hostname, origin: adresse.origin, navn: 'Løypelegging' }
}

/** Hvor lenge en utfordring gjelder: tiden man har på å løfte fingeren til leseren. */
export const UTFORDRING_LEVETID_MS = 5 * 60_000

/**
 * Hvor lenge en passnøkkel virker etter siste innlogging hos kilden.
 *
 * Uten en frist ville en som meldte seg ut av klubben, kommet inn med nøkkelen
 * for alltid — den fornyer økta uten at noen spør Eventor. Ett år og litt til
 * dekker en sesong til den neste, og etter det er det passordet igjen.
 */
export const PASSKEY_FRIST_MS = 400 * 24 * 60 * 60 * 1000

/**
 * Kildene fristen ikke gjelder for. En lokal bruker har ingen annen kilde enn
 * denne serveren å spørre på nytt: den som skal ut, fjernes her, og da ryker
 * nøklene med.
 */
const UTEN_FRIST = new Set(['lokal'])

/** Taket på nøkler per bruker. Ingen har så mange enheter; det er et vern mot en løkke. */
const MAKS_NØKLER = 20

/**
 * Taket på utfordringer som venter på svar. Den som ber om en, trenger ikke
 * være innlogget, så lista må ikke kunne vokse uten grense.
 */
const MAKS_FLYTER = 2000

const MAKS_NAVN = 60

/** En avvisning rutene kan sende rett videre. 401 teller som et forsøk i bremsen. */
export class PasskeyFeil extends Error {
  status: number
  kode: string

  constructor(status: number, melding: string, kode: string) {
    super(melding)
    this.status = status
    this.kode = kode
  }
}

interface Flyt {
  utfordring: string
  /** Brukeren som legger til en nøkkel, eller `null` for en innlogging. */
  brukerId: string | null
  utløper: number
}

type Bibliotek = typeof import('@simplewebauthn/server')

export class Passnøkler {
  #brukere: Brukerlager
  #oppsett: PasskeyOppsett
  #nå: () => number
  #flyter = new Map<string, Flyt>()
  #bibliotek: Promise<Bibliotek> | undefined

  constructor(brukere: Brukerlager, oppsett: PasskeyOppsett, valg: { nå?: () => number } = {}) {
    this.#brukere = brukere
    this.#oppsett = oppsett
    this.#nå = valg.nå ?? Date.now
  }

  /**
   * Laster biblioteket. Kalles ved oppstart når passkey er slått på, så en
   * manglende installasjon stanser serveren framfor å møte første bruker.
   */
  lastInn(): Promise<Bibliotek> {
    this.#bibliotek ??= import('@simplewebauthn/server')
    return this.#bibliotek
  }

  // --- Legge til og fjerne ---------------------------------------------------

  /** Det nettleseren trenger for å lage en nøkkel til brukeren. */
  async registreringsvalg(
    bruker: Bruker,
  ): Promise<{ flyt: string; valg: PublicKeyCredentialCreationOptionsJSON }> {
    const har = this.#brukere.passnøkler(bruker.id)
    if (har.length >= MAKS_NØKLER) {
      throw new PasskeyFeil(
        409,
        'Du har for mange passnøkler. Fjern en du ikke bruker først.',
        'for-mange-passnøkler',
      )
    }
    const { generateRegistrationOptions } = await this.lastInn()
    const valg = await generateRegistrationOptions({
      rpName: this.#oppsett.navn,
      rpID: this.#oppsett.rpId,
      userName: bruker.navn,
      userDisplayName: bruker.navn,
      // Id-en vår, ikke Eventors: den kommer tilbake ved innlogging, og skal
      // ikke si noe utenfor denne serveren.
      userID: new TextEncoder().encode(bruker.id),
      // Vi trenger ikke vite hvem som har laget enheten.
      attestationType: 'none',
      // Enheten sier selv fra når den alt har en nøkkel for brukeren her.
      excludeCredentials: har.map((nøkkel) => ({ id: nøkkel.id })),
      authenticatorSelection: {
        // Nøkkelen må kunne finnes uten at brukeren sier hvem hen er først:
        // innloggingen spør ikke om noe brukernavn.
        residentKey: 'required',
        userVerification: 'preferred',
      },
    })
    return { flyt: this.#nyFlyt(valg.challenge, bruker.id), valg }
  }

  /** Tar imot nøkkelen nettleseren laget, og lagrer den på brukeren. */
  async registrer(
    bruker: Bruker,
    flytId: unknown,
    svar: unknown,
    navn: unknown,
  ): Promise<Passnøkkel> {
    const flyt = this.#taFlyt(flytId)
    if (!flyt || flyt.brukerId !== bruker.id || !erSvar(svar)) {
      throw new PasskeyFeil(400, 'Det tok for lang tid. Prøv en gang til.', 'utløpt-utfordring')
    }

    const { verifyRegistrationResponse } = await this.lastInn()
    let info
    try {
      const resultat = await verifyRegistrationResponse({
        response: svar as unknown as RegistrationResponseJSON,
        expectedChallenge: flyt.utfordring,
        expectedOrigin: this.#oppsett.origin,
        expectedRPID: this.#oppsett.rpId,
        requireUserVerification: false,
      })
      info = resultat.verified ? resultat.registrationInfo : undefined
    } catch {
      info = undefined
    }
    if (!info) {
      throw new PasskeyFeil(400, 'Passnøkkelen ble ikke godtatt.', 'ugyldig-passnøkkel')
    }
    if (this.#brukere.passnøkkel(info.credential.id)) {
      throw new PasskeyFeil(409, 'Denne passnøkkelen er alt lagt til.', 'passnøkkel-finnes')
    }
    if (this.#brukere.passnøkler(bruker.id).length >= MAKS_NØKLER) {
      throw new PasskeyFeil(400, 'Du har allerede mange passnøkler. Slett en før du legger til en ny.', 'for-mange-nøkler')
    }

    const visningsnavn =
      (typeof navn === 'string' ? navn.trim().slice(0, MAKS_NAVN) : '') || 'Passnøkkel'
    this.#brukere.nyPassnøkkel(
      {
        id: info.credential.id,
        brukerId: bruker.id,
        offentlig: info.credential.publicKey,
        teller: info.credential.counter,
        transporter: info.credential.transports ?? [],
      },
      visningsnavn,
    )
    const lagret = this.#brukere.passnøkler(bruker.id).find((n) => n.id === info.credential.id)
    if (!lagret) throw new Error('Passnøkkelen ble ikke lagret.')
    return lagret
  }

  liste(bruker: Bruker): Passnøkkel[] {
    return this.#brukere.passnøkler(bruker.id)
  }

  fjern(bruker: Bruker, id: string): boolean {
    return this.#brukere.slettPassnøkkel(bruker.id, id)
  }

  // --- Logge inn -------------------------------------------------------------

  /**
   * Det nettleseren trenger for å be om en nøkkel. Uten liste over hvilke:
   * enheten viser dem den har for denne adressen, og brukeren velger.
   */
  async innloggingsvalg(): Promise<{ flyt: string; valg: PublicKeyCredentialRequestOptionsJSON }> {
    const { generateAuthenticationOptions } = await this.lastInn()
    const valg = await generateAuthenticationOptions({
      rpID: this.#oppsett.rpId,
      userVerification: 'preferred',
    })
    return { flyt: this.#nyFlyt(valg.challenge, null), valg }
  }

  /** Sjekker signaturen, og gir brukeren nøkkelen hører til. Kaster `PasskeyFeil` ellers. */
  async loggInn(flytId: unknown, svar: unknown): Promise<Bruker> {
    const flyt = this.#taFlyt(flytId)
    if (!flyt || flyt.brukerId !== null || !erSvar(svar)) {
      throw new PasskeyFeil(400, 'Det tok for lang tid. Prøv en gang til.', 'utløpt-utfordring')
    }
    const avvist = () =>
      new PasskeyFeil(
        401,
        'Passnøkkelen er ikke kjent her. Logg inn på vanlig vis.',
        'ukjent-passnøkkel',
      )

    const nøkkel = this.#brukere.passnøkkel(svar.id)
    if (!nøkkel) throw avvist()

    const { verifyAuthenticationResponse } = await this.lastInn()
    let nyTeller: number
    try {
      const resultat = await verifyAuthenticationResponse({
        response: svar as unknown as AuthenticationResponseJSON,
        expectedChallenge: flyt.utfordring,
        expectedOrigin: this.#oppsett.origin,
        expectedRPID: this.#oppsett.rpId,
        credential: {
          id: nøkkel.id,
          publicKey: new Uint8Array(nøkkel.offentlig),
          counter: nøkkel.teller,
          transports: nøkkel.transporter,
        },
        requireUserVerification: false,
      })
      if (!resultat.verified) throw avvist()
      nyTeller = resultat.authenticationInfo.newCounter
    } catch {
      throw avvist()
    }

    const bruker = this.#brukere.finnBruker(nøkkel.brukerId)
    if (!bruker) throw avvist()
    const sistInne = this.#brukere.sistInne(bruker.id) ?? 0
    const harFrist = !UTEN_FRIST.has(this.#brukere.kilde(bruker.id) ?? '')
    if (harFrist && this.#nå() - sistInne > PASSKEY_FRIST_MS) {
      // Riktig nøkkel, så det teller ikke som et gjett (403, ikke 401).
      throw new PasskeyFeil(
        403,
        'Det er lenge siden du logget inn med passord. Gjør det én gang, så virker passnøkkelen igjen.',
        'for-lenge-siden',
      )
    }
    this.#brukere.passnøkkelBrukt(nøkkel.id, nyTeller)
    return bruker
  }

  // --- Utfordringer ----------------------------------------------------------
  //
  // I minnet: de lever i minutter, og en omstart midt i en innlogging koster
  // bare et nytt trykk.

  #nyFlyt(utfordring: string, brukerId: string | null): string {
    const nå = this.#nå()
    for (const [id, flyt] of this.#flyter) {
      if (flyt.utløper <= nå) this.#flyter.delete(id)
    }
    // Fortsatt fullt: de eldste ryker. En `Map` husker rekkefølgen de kom i.
    while (this.#flyter.size >= MAKS_FLYTER) {
      const eldste = this.#flyter.keys().next().value
      if (eldste === undefined) break
      this.#flyter.delete(eldste)
    }
    const id = randomUUID()
    this.#flyter.set(id, { utfordring, brukerId, utløper: nå + UTFORDRING_LEVETID_MS })
    return id
  }

  /** Henter utfordringen og sletter den: hver gjelder ett forsøk. */
  #taFlyt(id: unknown): Flyt | null {
    if (typeof id !== 'string') return null
    const flyt = this.#flyter.get(id)
    if (!flyt) return null
    this.#flyter.delete(id)
    return flyt.utløper > this.#nå() ? flyt : null
  }
}

/** Det minste et svar fra nettleseren må ha for at det er verdt å sjekke. */
function erSvar(svar: unknown): svar is { id: string; response: object } {
  if (!svar || typeof svar !== 'object') return false
  const s = svar as Record<string, unknown>
  return typeof s.id === 'string' && !!s.response && typeof s.response === 'object'
}
