import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'

/**
 * Passordbeskyttelse for hele tjenesten.
 *
 * Ett passord, ingen brukernavn: laget som legger løyper er lite og kjenner
 * hverandre, og et brukerregister ville vært mer å vedlikeholde enn å hente inn.
 * Enheten som har skrevet passordet én gang, er godkjent for all bruk — det er
 * enheten som er den varige tilgangen, ikke en person.
 *
 * Godkjenningen ligger i en informasjonskapsel, ikke i en økt på serveren. Da
 * overlever den både omstart av containeren og et halvår i skogen, og serveren
 * slipper å holde orden på hvem som er inne. Kapselen er signert med en nøkkel
 * avledet av passordet, så den kan ikke lages av noen som ikke kan passordet —
 * og byttes passordet, faller alle enheter ut samtidig, som er nettopp det man
 * vil når en telefon er kommet på avveie.
 *
 * `HttpOnly` med vilje: verdien er en nøkkel, og appens eget JavaScript har
 * ingenting den skal med den. Den følger likevel med på hvert kall til vår egen
 * opprinnelse, som er den eneste appen snakker med.
 */

/** Navnet på kapselen som sier at enheten er godkjent. */
export const ØKT_COOKIE = 'loypelegging_okt'

/**
 * Hvor lenge en godkjent enhet slipper inn uten å skrive passordet på nytt.
 *
 * 400 dager er ikke et rundt tall, men taket nettleserne setter på levetiden til
 * en kapsel. Å be om mer gir ikke mer — det gir bare en verdi som stilltiende
 * kappes ned, og da er det ærligere å skrive taket.
 */
export const ØKT_LEVETID_MS = 400 * 24 * 60 * 60 * 1000

/** Vinduet feilede forsøk telles innenfor. */
const BREMS_VINDU_MS = 15 * 60 * 1000

/** Feilede forsøk én avsender får i vinduet før den må vente. */
const BREMS_PER_AVSENDER = 10

/**
 * Feilede forsøk hele tjenesten tåler i vinduet.
 *
 * Bak en omvendt proxy er avsenderen hentet fra `x-forwarded-for`, og den kan
 * settes fritt av den som kommer utenom proxyen. Uten et samlet tak ville en som
 * bytter adresse for hvert forsøk hatt fritt leide. Taket er høyt nok til at et
 * lag som stavefeiler i skogen ikke merker det.
 */
const BREMS_TOTALT = 100

/** Nøkkelen for det samlede taket. Kan ikke kollidere med en avsenderadresse. */
const ALLE = ''

export interface PortvaktOppsett {
  /** Klokka. Byttes ut i tester, som ellers måtte vente i et kvarter. */
  nå?: () => number
  /**
   * Passordet er bare en hemmelighet å signere med, ikke noe å logge inn med.
   *
   * Slik er det når verten har valgt en annen innlogging enn det felles
   * passordet (se `innloggingsmater.ts`): klokkenøklene skal fortsatt signeres
   * med noe, men ingen skal komme inn ved å kunne det.
   */
  bareSignering?: boolean
}

export class Portvakt {
  #passordHash: Buffer
  #signeringsnøkkel: Buffer | null = null
  #passord: string
  #nå: () => number
  #bareSignering: boolean
  /** Tidspunktene for feilede forsøk, per avsender og for alle under ett. */
  #feilforsøk = new Map<string, number[]>()

  constructor(passord: string, oppsett: PortvaktOppsett = {}) {
    if (!passord) {
      throw new Error('En portvakt uten passord ville sluppet inn alle.')
    }
    this.#passord = passord
    this.#passordHash = hash(passord)
    this.#nå = oppsett.nå ?? Date.now
    this.#bareSignering = oppsett.bareSignering ?? false
  }

  /**
   * Er dette passordet?
   *
   * Sammenlikner hashene, ikke tekstene: `timingSafeEqual` krever like lange
   * buffere, og hvor langt to passord er like skal ikke kunne leses av hvor lang
   * tid svaret tok.
   */
  sjekkPassord(kandidat: string): boolean {
    if (this.#bareSignering) return false
    return timingSafeEqual(hash(kandidat), this.#passordHash)
  }

  /** Verdien som gjør en enhet godkjent. */
  nyØktkode(): string {
    const kropp = `1.${this.#nå()}`
    return `${kropp}.${this.#signatur(kropp)}`
  }

  /** Er koden laget av oss, og fortsatt fersk nok? */
  erGyldigØktkode(kode: string | undefined): boolean {
    if (!kode || this.#bareSignering) return false
    const deler = kode.split('.')
    if (deler.length !== 3 || deler[0] !== '1') return false

    const utstedt = Number(deler[1])
    if (!Number.isFinite(utstedt)) return false
    // Bare øvre grense: en kode datert fram i tid kan uansett ingen andre enn vi
    // ha laget, og et serverur som er stilt tilbake skal ikke stenge laget ute.
    if (this.#nå() - utstedt > ØKT_LEVETID_MS) return false

    return likeHemmeligheter(this.#signatur(`${deler[0]}.${deler[1]}`), deler[2])
  }

  /** Kommer denne forespørselen fra en godkjent enhet? */
  erGodkjent(req: IncomingMessage): boolean {
    return this.erGyldigØktkode(lesCookie(req.headers.cookie, ØKT_COOKIE))
  }

  /**
   * `Set-Cookie`-verdien som godkjenner enheten.
   *
   * `Secure` settes bare når forespørselen faktisk kom over HTTPS. TLS termineres
   * utenfor (se `server/src/index.ts`), og på en ren HTTP-adresse i lokalnettet
   * ville en `Secure`-kapsel blitt kastet av nettleseren uten et ord — og
   * innloggingen sett ut som at den ikke virket.
   */
  øktCookie(sikker: boolean): string {
    return Portvakt.kapsel(this.nyØktkode(), ØKT_LEVETID_MS, sikker)
  }

  /** `Set-Cookie` for en øktverdi, enten den er en enhet eller en bruker. */
  static kapsel(verdi: string, levetidMs: number, sikker: boolean): string {
    return [
      `${ØKT_COOKIE}=${verdi}`,
      'Path=/',
      `Max-Age=${Math.floor(levetidMs / 1000)}`,
      'HttpOnly',
      // Lax framfor Strict: en delelenke åpnes gjerne fra en melding, og med
      // Strict ville den første forespørselen kommet uten kapsel og endt på
      // innloggingssida for en enhet som alt er godkjent.
      'SameSite=Lax',
      ...(sikker ? ['Secure'] : []),
    ].join('; ')
  }

  /** `Set-Cookie`-verdien som tar godkjenningen fra enheten igjen. */
  static glemCookie(sikker: boolean): string {
    return [
      `${ØKT_COOKIE}=`,
      'Path=/',
      'Max-Age=0',
      'HttpOnly',
      'SameSite=Lax',
      ...(sikker ? ['Secure'] : []),
    ].join('; ')
  }

  // --- Klokker ---------------------------------------------------------------

  /**
   * Nøkkelen en klokke slipper inn med.
   *
   * En Garmin-klokke har hverken tastatur til passordet eller et sted å ha en
   * kapsel, så den får en nøkkel den sender i `Authorization` på hvert kall.
   * Nøkkelen er signert som øktkoden, og faller derfor sammen med de andre når
   * passordet byttes — men den er bundet til ett arrangement, og gir ikke
   * adgang til noe annet. En klokke som mistes i skogen, har da ikke med seg
   * hele tjenesten.
   *
   * Navnet ligger i nøkkelen framfor på serveren: det er signaturen til den som
   * koblet klokka, og det som settes på postene hen krysser av. Uten et
   * register over klokker er det ingenting å rydde i, og ingenting som kan
   * komme i utakt med nøkkelen.
   */
  nyKlokkenøkkel(shareCode: string, navn: string): string {
    const kropp = `k1.${shareCode}.${this.#nå()}.${Buffer.from(navn, 'utf8').toString('base64url')}`
    return `${kropp}.${this.#signatur(kropp)}`
  }

  /** Arrangementet og navnet en klokkenøkkel gjelder, eller `null`. */
  lesKlokkenøkkel(
    nøkkel: string | undefined,
  ): { shareCode: string; navn: string } | null {
    if (!nøkkel) return null
    const deler = nøkkel.split('.')
    if (deler.length !== 5 || deler[0] !== 'k1') return null

    const utstedt = Number(deler[2])
    if (!Number.isFinite(utstedt)) return null
    if (this.#nå() - utstedt > ØKT_LEVETID_MS) return null

    if (!likeHemmeligheter(this.#signatur(deler.slice(0, 4).join('.')), deler[4])) {
      return null
    }
    return {
      shareCode: deler[1],
      navn: Buffer.from(deler[3], 'base64url').toString('utf8'),
    }
  }

  /** Klokka forespørselen kom fra, lest av `Authorization: Bearer …`. */
  klokkeFor(req: IncomingMessage): { shareCode: string; navn: string } | null {
    const treff = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')
    return this.lesKlokkenøkkel(treff?.[1])
  }

  /**
   * Nøkkelen en klokke får når den tastes inn koden til et klokkeløp, se
   * `klokkelop.ts`. Den gir bare løypene i løpet og å melde resultatet til
   * løperen `løper` — ikke noe i arrangementet.
   */
  nyLøpsnøkkel(løpId: string, løper: string, navn: string): string {
    const kropp = `l1.${løpId}.${løper}.${this.#nå()}.${Buffer.from(navn, 'utf8').toString('base64url')}`
    return `${kropp}.${this.#signatur(kropp)}`
  }

  løpFor(req: IncomingMessage): { løpId: string; løper: string; navn: string } | null {
    const nøkkel = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (!nøkkel) return null
    const deler = nøkkel.split('.')
    if (deler.length !== 6 || deler[0] !== 'l1') return null
    const utstedt = Number(deler[3])
    if (!Number.isFinite(utstedt) || this.#nå() - utstedt > ØKT_LEVETID_MS) return null
    if (!likeHemmeligheter(this.#signatur(deler.slice(0, 5).join('.')), deler[5])) {
      return null
    }
    return {
      løpId: deler[1],
      løper: deler[2],
      navn: Buffer.from(deler[4], 'base64url').toString('utf8'),
    }
  }

  // --- Brems mot gjetting ----------------------------------------------------

  /**
   * Hvor lenge avsenderen må vente, i millisekunder. Null når den kan prøve.
   *
   * Passordet er langt nok til at gjetting uansett er håpløst, men en brems
   * koster lite og holder loggen ren.
   */
  sperretI(avsender: string): number {
    return Math.max(
      this.#sperretI(avsender, BREMS_PER_AVSENDER),
      this.#sperretI(ALLE, BREMS_TOTALT),
    )
  }

  registrerFeil(avsender: string) {
    if (this.#feilforsøk.size > 1000) {
      const grense = this.#nå() - BREMS_VINDU_MS
      for (const [k, tider] of this.#feilforsøk) {
        if (k === ALLE) continue
        if (!tider.some((t) => t > grense)) this.#feilforsøk.delete(k)
      }
      // Fortsatt over taket: kast eldste avsender så forfalskede IP-er ikke fyller minnet.
      for (const k of this.#feilforsøk.keys()) {
        if (this.#feilforsøk.size <= 1000) break
        if (k !== ALLE) this.#feilforsøk.delete(k)
      }
    }
    for (const nøkkel of [avsender, ALLE]) {
      this.#feilforsøk.set(nøkkel, [...this.#ferske(nøkkel), this.#nå()])
    }
  }

  /** Riktig passord nullstiller bremsen for avsenderen. */
  glemFeil(avsender: string) {
    this.#feilforsøk.delete(avsender)
  }

  #sperretI(nøkkel: string, tak: number): number {
    const ferske = this.#ferske(nøkkel)
    if (ferske.length < tak) return 0
    // Det eldste forsøket som fortsatt teller, avgjør når det slipper ut av
    // vinduet — og dermed når det er plass til et forsøk til.
    return ferske[ferske.length - tak] + BREMS_VINDU_MS - this.#nå()
  }

  #ferske(nøkkel: string): number[] {
    const grense = this.#nå() - BREMS_VINDU_MS
    const ferske = (this.#feilforsøk.get(nøkkel) ?? []).filter((t) => t > grense)
    // Skriv tilbake med en gang: uten dette ville lista vokst for en avsender
    // som prøver i det uendelige, siden ingen andre rydder i den.
    if (ferske.length > 0) this.#feilforsøk.set(nøkkel, ferske)
    else this.#feilforsøk.delete(nøkkel)
    return ferske
  }

  // --- Signering -------------------------------------------------------------

  #signatur(kropp: string): string {
    return createHmac('sha256', this.#nøkkel()).update(kropp).digest('base64url')
  }

  /**
   * Signeringsnøkkelen, avledet av passordet.
   *
   * `scrypt` framfor en ren hash: kommer en øktkode på avveie, er den eneste
   * veien videre å gjette passordet og se om signaturen stemmer, og scrypt gjør
   * hvert gjett dyrt. Avledes først når den trengs, og bare én gang — den koster
   * en snau tidel av et sekund, og det er ingen grunn til å bruke den på en
   * server som ennå ikke har fått en eneste forespørsel.
   */
  #nøkkel(): Buffer {
    this.#signeringsnøkkel ??= scryptSync(this.#passord, 'loypelegging-okt', 32)
    return this.#signeringsnøkkel
  }
}

function hash(tekst: string): Buffer {
  return createHash('sha256').update(tekst, 'utf8').digest()
}

export function likeHemmeligheter(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  if (x.length !== y.length) return false
  return timingSafeEqual(x, y)
}

/** Verdien til én kapsel fra et `Cookie`-hode, eller `undefined`. */
export function lesCookie(
  hode: string | undefined,
  navn: string,
): string | undefined {
  if (!hode) return undefined
  for (const bit of hode.split(';')) {
    const skille = bit.indexOf('=')
    if (skille < 0) continue
    if (bit.slice(0, skille).trim() !== navn) continue
    return bit.slice(skille + 1).trim()
  }
  return undefined
}

/**
 * Hvem som spør, så langt vi kan vite det.
 *
 * Bak én eller flere omvendte proxier har alle forespørsler proxyens adresse,
 * og `x-forwarded-for` skiller enhetene fra hverandre. Vi teller `antallProxier`
 * hopp fra høyre (standard 1), slik at en klient ikke kan forfalske adressen
 * ved å sende sitt eget `x-forwarded-for`-hode foran det proxyen legger til.
 * Med `antallProxier = 0` stoler vi ikke på hodet i det hele tatt.
 */
export function klientadresse(req: IncomingMessage, antallProxier = 1): string {
  if (antallProxier > 0) {
    const videresendt = req.headers['x-forwarded-for']
    const rå = Array.isArray(videresendt) ? videresendt.join(',') : videresendt
    const adresser = rå
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (adresser && adresser.length > 0) {
      const indeks = Math.max(0, adresser.length - antallProxier)
      return adresser[indeks]
    }
  }
  return req.socket.remoteAddress || 'ukjent'
}

/** Kom forespørselen over HTTPS? Se `Portvakt.øktCookie`. */
export function erSikker(req: IncomingMessage, antallProxier = 1): boolean {
  if (antallProxier > 0) {
    const protokoll = req.headers['x-forwarded-proto']
    const rå = Array.isArray(protokoll) ? protokoll.join(',') : protokoll
    const verdier = rå
      ?.split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (verdier && verdier.length > 0) {
      const indeks = Math.max(0, verdier.length - antallProxier)
      return verdier[indeks] === 'https'
    }
  }
  return 'encrypted' in req.socket
}
