import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync, StatementSync } from 'node:sqlite'
import { type Bruker, type Invitasjon, lesRolle } from '../../src/lib/tilgang.ts'
import type { Brukerlager, Innlogget } from './brukere.ts'

/**
 * Lokale brukere: brukernavn og passord som bor på denne serveren.
 *
 * For klubber som ikke bruker Eventor. Verten slår det på med `lokal` i
 * `INNLOGGING`. Ingen kan registrere seg selv: en bruker blir til ved at en
 * administrator lager en invitasjonslenke, og mottakeren velger navn,
 * brukernavn og passord på sida lenka åpner (`invitasjonsside.ts`). Slik
 * trenger serveren verken e-post eller en åpen registrering å passe på.
 *
 * Den første administratoren kommer fra en lenke serveren skriver i loggen ved
 * oppstart, så lenge ingen administrator finnes (`oppstartslenke`).
 *
 * Et glemt passord løses på samme vis: administratoren lager en lenke for
 * brukeren, og den som åpner den, setter et nytt. Uten e-post finnes det ingen
 * annen vei som ikke er en bakdør.
 *
 * Brukeren selv — navnet, rollen, øktene, tilgangene, passnøklene — ligger i
 * `brukere.ts` som for alle andre, med kilden `lokal`. Her ligger bare det som
 * er særegent: brukernavnet, passordet og invitasjonene.
 */

const SKJEMA = `
create table if not exists lokale_brukere (
  bruker_id  text primary key references brukere (id) on delete cascade,
  -- Små bokstaver, så «Kari» og «kari» er samme bruker.
  brukernavn text not null unique,
  -- scrypt med eget salt, se «hashPassord». Aldri passordet selv.
  passord    text not null,
  endret     integer not null
);

-- En lenke som gir en ny bruker, eller et nytt passord til en som finnes.
-- Bare hashen av koden står her, som for øktene. Raden slettes når lenka brukes.
create table if not exists invitasjoner (
  id        text primary key,
  kode_hash text not null unique,
  rolle     text not null,
  -- Satt når lenka gjelder passordet til en bruker som finnes.
  bruker_id text references brukere (id) on delete cascade,
  -- En bruker-id, eller «oppstart» for lenka serveren lager selv.
  laget_av  text not null,
  opprettet integer not null,
  utloper   integer not null
);
`

export const KILDE = 'lokal'

/** Hvor lenge en invitasjon gjelder. Lenge nok til en som leser e-post i helga. */
export const INVITASJON_LEVETID_MS = 14 * 24 * 60 * 60 * 1000

export const MIN_PASSORD = 8
const MAKS_PASSORD = 200
const MAKS_NAVN = 80
/** Bokstaver, tall og tegnene en e-postadresse har: brukernavnet kan godt være den. */
const BRUKERNAVN = /^[a-z0-9æøå._@+-]{3,64}$/

const OPPSTART = 'oppstart'

/** En avvisning rutene kan sende rett videre. 401 teller som et forsøk i bremsen. */
export class Lokalfeil extends Error {
  status: number
  kode: string

  constructor(status: number, melding: string, kode: string) {
    super(melding)
    this.status = status
    this.kode = kode
  }
}

/** Det invitasjonssida trenger å vite om lenka. */
export type Invitasjonsinnhold =
  | { slag: 'ny'; rolle: Bruker['rolle'] }
  | { slag: 'passord'; navn: string; brukernavn: string }

export class Lokalbrukere {
  #db: DatabaseSync
  #brukere: Brukerlager
  #nå: () => number
  #stmt: Record<
    | 'påNavn'
    | 'påId'
    | 'ny'
    | 'settPassord'
    | 'alle'
    | 'settRolle'
    | 'slettØkter'
    | 'slettBruker'
    | 'nyInvitasjon'
    | 'invitasjon'
    | 'invitasjoner'
    | 'slettInvitasjon'
    | 'slettInvitasjonerFra'
    | 'ryddInvitasjoner',
    StatementSync
  >

  constructor(db: DatabaseSync, brukere: Brukerlager, valg: { nå?: () => number } = {}) {
    this.#db = db
    this.#brukere = brukere
    this.#nå = valg.nå ?? Date.now
    db.exec(SKJEMA)
    this.#stmt = {
      påNavn: db.prepare(
        `select l.bruker_id, l.passord, b.ekstern_id, b.navn, b.rolle
         from lokale_brukere l join brukere b on b.id = l.bruker_id
         where l.brukernavn = ?`,
      ),
      påId: db.prepare(
        `select l.bruker_id, l.brukernavn, l.passord, b.navn, b.rolle
         from lokale_brukere l join brukere b on b.id = l.bruker_id
         where l.bruker_id = ?`,
      ),
      ny: db.prepare(
        'insert into lokale_brukere (bruker_id, brukernavn, passord, endret) values (?, ?, ?, ?)',
      ),
      settPassord: db.prepare(
        'update lokale_brukere set passord = ?, endret = ? where bruker_id = ?',
      ),
      alle: db.prepare(
        `select l.bruker_id, l.brukernavn, b.navn, b.rolle, b.sist_inne
         from lokale_brukere l join brukere b on b.id = l.bruker_id
         order by b.navn collate nocase`,
      ),
      // Tabellene under er `brukere.ts` sine. De røres her fordi rollen til en
      // lokal bruker ikke har noen annen kilde enn denne serveren.
      settRolle: db.prepare('update brukere set rolle = ? where id = ?'),
      slettØkter: db.prepare('delete from okter where bruker_id = ?'),
      slettBruker: db.prepare('delete from brukere where id = ?'),
      nyInvitasjon: db.prepare(
        `insert into invitasjoner (id, kode_hash, rolle, bruker_id, laget_av, opprettet, utloper)
         values (?, ?, ?, ?, ?, ?, ?)`,
      ),
      invitasjon: db.prepare('select * from invitasjoner where kode_hash = ? and utloper > ?'),
      invitasjoner: db.prepare(
        `select i.*, b.navn as bruker_navn from invitasjoner i
         left join brukere b on b.id = i.bruker_id
         where i.utloper > ? order by i.opprettet desc`,
      ),
      slettInvitasjon: db.prepare('delete from invitasjoner where id = ?'),
      slettInvitasjonerFra: db.prepare('delete from invitasjoner where laget_av = ?'),
      ryddInvitasjoner: db.prepare('delete from invitasjoner where utloper <= ?'),
    }
  }

  // --- Logge inn -------------------------------------------------------------

  /** Personen bak brukernavnet og passordet, eller `null` når de ikke stemmer. */
  async sjekk(brukernavn: string, passord: string): Promise<Innlogget | null> {
    const rad = this.#stmt.påNavn.get(brukernavn.trim().toLowerCase()) as
      | Record<string, unknown>
      | undefined
    // Regnes ut også når brukeren ikke finnes: svartiden skal ikke si hvilke
    // brukernavn som er i bruk.
    const stemmer = await sammePassord(passord, (rad?.passord as string | undefined) ?? NARR)
    if (!rad || !stemmer) return null
    return {
      kilde: KILDE,
      eksternId: rad.ekstern_id as string,
      // Navnet og rollen bor her, så det som «kommer fra kilden», er det som
      // alt står: `Brukerlager.taImot` skriver dem tilbake uendret.
      navn: rad.navn as string,
      epost: null,
      rolle: lesRolle(rad.rolle),
    }
  }

  erLokal(brukerId: string): boolean {
    return this.#stmt.påId.get(brukerId) !== undefined
  }

  /** Bytter passordet til en som kan det gamle, og logger ut andre aktive økter. */
  async byttPassord(
    brukerId: string,
    gammelt: unknown,
    nytt: unknown,
    beholdØkt?: string,
  ): Promise<void> {
    const rad = this.#stmt.påId.get(brukerId) as Record<string, unknown> | undefined
    if (!rad) {
      throw new Lokalfeil(404, 'Brukeren din har ikke passordet sitt her.', 'ikke-lokal')
    }
    if (typeof gammelt !== 'string' || !(await sammePassord(gammelt, rad.passord as string))) {
      throw new Lokalfeil(401, 'Det gamle passordet stemmer ikke.', 'feil-passord')
    }
    const hash = await hashPassord(lesPassord(nytt))
    this.#brukere.samlet(() => {
      this.#stmt.settPassord.run(hash, this.#nå(), brukerId)
      this.#brukere.slettAndreØkter(brukerId, beholdØkt)
    })
  }

  // --- Invitasjoner ----------------------------------------------------------

  /** Sletter invitasjonene som er gått ut. Gir hvor mange. */
  ryddInvitasjoner(): number {
    return Number(this.#stmt.ryddInvitasjoner.run(this.#nå()).changes)
  }

  /**
   * Lager en lenke: for en ny bruker med rollen, eller — med `brukerId` — for
   * at en bruker som finnes, skal sette et nytt passord. Koden finnes bare i
   * svaret; den som mister lenka, må få en ny.
   */
  lagInvitasjon(valg: {
    rolle?: Bruker['rolle']
    brukerId?: string
    lagetAv: string
  }): { invitasjon: Invitasjon; kode: string } {
    let rolle: Bruker['rolle'] = lesRolle(valg.rolle)
    let navn: string | null = null
    if (valg.brukerId) {
      const rad = this.#stmt.påId.get(valg.brukerId) as Record<string, unknown> | undefined
      if (!rad) throw new Lokalfeil(404, 'Fant ikke brukeren.', 'ukjent-bruker')
      rolle = lesRolle(rad.rolle)
      navn = rad.navn as string
    }
    const nå = this.#nå()
    this.#stmt.ryddInvitasjoner.run(nå)
    const kode = randomBytes(24).toString('base64url')
    const id = randomUUID()
    const utløper = nå + INVITASJON_LEVETID_MS
    this.#stmt.nyInvitasjon.run(id, hash(kode), rolle, valg.brukerId ?? null, valg.lagetAv, nå, utløper)
    return {
      kode,
      invitasjon: { id, rolle, brukerId: valg.brukerId ?? null, navn, opprettet: nå, utløper },
    }
  }

  /** Hva lenka gjelder, eller `null` når den er brukt, trukket eller gått ut. */
  invitasjon(kode: string): Invitasjonsinnhold | null {
    const rad = this.#stmt.invitasjon.get(hash(kode), this.#nå()) as
      | Record<string, unknown>
      | undefined
    if (!rad) return null
    if (!rad.bruker_id) return { slag: 'ny', rolle: lesRolle(rad.rolle) }
    const bruker = this.#stmt.påId.get(rad.bruker_id as string) as
      | Record<string, unknown>
      | undefined
    return bruker
      ? { slag: 'passord', navn: bruker.navn as string, brukernavn: bruker.brukernavn as string }
      : null
  }

  /**
   * Bruker lenka: lager brukeren, eller setter det nye passordet. Lenka er
   * brukt opp etterpå. Kaster `Lokalfeil` når noe ikke holder.
   */
  async taImot(
    kode: string,
    svar: { navn?: unknown; brukernavn?: unknown; passord?: unknown },
  ): Promise<Bruker> {
    const ugyldig = () =>
      new Lokalfeil(
        401,
        'Lenka gjelder ikke lenger. Be om en ny av den som sendte den.',
        'ugyldig-invitasjon',
      )
    const rad = this.#stmt.invitasjon.get(hash(kode), this.#nå()) as
      | Record<string, unknown>
      | undefined
    if (!rad) throw ugyldig()

    const passord = await hashPassord(lesPassord(svar.passord))
    const nå = this.#nå()

    if (rad.bruker_id) {
      const brukerId = rad.bruker_id as string
      const bruker = this.#brukere.finnBruker(brukerId)
      if (!bruker || !this.erLokal(brukerId)) throw ugyldig()
      return this.#brukere.samlet(() => {
        // Lenka kan være brukt mens passordet ble regnet ut.
        if (this.#stmt.slettInvitasjon.run(rad.id as string).changes === 0) throw ugyldig()
        this.#stmt.settPassord.run(passord, nå, brukerId)
        // Den som har glemt passordet, kan like gjerne ha mistet det.
        this.#stmt.slettØkter.run(brukerId)
        return bruker
      })
    }

    const navn = typeof svar.navn === 'string' ? svar.navn.trim().slice(0, MAKS_NAVN) : ''
    if (!navn) throw new Lokalfeil(400, 'Skriv navnet ditt.', 'mangler-navn')
    const brukernavn =
      typeof svar.brukernavn === 'string' ? svar.brukernavn.trim().toLowerCase() : ''
    if (!BRUKERNAVN.test(brukernavn)) {
      throw new Lokalfeil(
        400,
        'Brukernavnet må være 3–64 tegn: bokstaver, tall, punktum, bindestrek eller en e-postadresse.',
        'ugyldig-brukernavn',
      )
    }
    if (this.#stmt.påNavn.get(brukernavn)) {
      throw new Lokalfeil(409, 'Brukernavnet er opptatt. Velg et annet.', 'opptatt-brukernavn')
    }

    return this.#brukere.samlet(() => {
      if (this.#stmt.slettInvitasjon.run(rad.id as string).changes === 0) throw ugyldig()
      const bruker = this.#brukere.taImot({
        kilde: KILDE,
        eksternId: randomUUID(),
        navn,
        epost: null,
        rolle: lesRolle(rad.rolle),
      })
      this.#stmt.ny.run(bruker.id, brukernavn, passord, nå)
      return bruker
    })
  }

  trekkInvitasjon(id: string): boolean {
    return this.#stmt.slettInvitasjon.run(id).changes > 0
  }

  /**
   * En lenke for den første administratoren, eller `null` når det alt finnes
   * en. Kalles ved oppstart, og lenka skrives i loggen: den som kan lese den,
   * styrer alt serveren har, og blir derfor superadministrator — rollen de
   * andre administratorene ikke kan endre eller fjerne. Lenka fra forrige
   * oppstart trekkes, så det aldri ligger flere slike ute.
   */
  oppstartslenke(): string | null {
    if (this.antallAdminer() > 0) return null
    this.#stmt.slettInvitasjonerFra.run(OPPSTART)
    return this.lagInvitasjon({ rolle: 'superadmin', lagetAv: OPPSTART }).kode
  }

  // --- Styre brukerne --------------------------------------------------------

  /** Brukernavnene til de lokale brukerne, på bruker-id. */
  brukernavn(): Map<string, string> {
    return new Map(
      (this.#stmt.alle.all() as { bruker_id: string; brukernavn: string }[]).map((rad) => [
        rad.bruker_id,
        rad.brukernavn,
      ]),
    )
  }

  /** Lenkene som ikke er brukt ennå. */
  invitasjoner(): Invitasjon[] {
    return (this.#stmt.invitasjoner.all(this.#nå()) as Record<string, unknown>[])
      // Oppstartslenka står i loggen, ikke i lista: den er ikke noens å trekke.
      .filter((rad) => rad.laget_av !== OPPSTART)
      .map((rad) => ({
        id: rad.id as string,
        rolle: lesRolle(rad.rolle),
        brukerId: (rad.bruker_id as string | null) ?? null,
        navn: (rad.bruker_navn as string | null) ?? null,
        opprettet: rad.opprettet as number,
        utløper: rad.utloper as number,
      }))
  }

  /** Alle lokale brukere, slik medlemssøket vil ha dem (se `medlemmer.ts`). */
  medlemmer(): { eksternId: string; navn: string }[] {
    return (
      this.#db
        .prepare(
          `select b.ekstern_id, b.navn from lokale_brukere l
           join brukere b on b.id = l.bruker_id`,
        )
        .all() as { ekstern_id: string; navn: string }[]
    ).map((rad) => ({ eksternId: rad.ekstern_id, navn: rad.navn }))
  }

  /** Alle administratorer, uansett kilde: det er nok at det finnes én. */
  antallAdminer(): number {
    return this.#brukere.antallAdminer()
  }

  /**
   * Gir eller tar administratorrollen. Brukeren logges ut der hen er inne.
   * En superadministrator kan ikke endres her, og ingen kan gjøres til en.
   */
  settRolle(brukerId: string, rolle: 'admin' | 'medlem') {
    const rad = this.#stmt.påId.get(brukerId) as Record<string, unknown> | undefined
    if (!rad) throw new Lokalfeil(404, 'Fant ikke brukeren.', 'ukjent-bruker')
    if (rad.rolle === 'superadmin') throw superadminFeil()
    if (rad.rolle === rolle) return
    if (rad.rolle === 'admin') this.#krevEnAdminTil()
    this.#brukere.samlet(() => {
      this.#stmt.settRolle.run(rolle, brukerId)
      // En gammel økt skal ikke bære med seg rollen som var, se `taImot` i brukere.ts.
      this.#stmt.slettØkter.run(brukerId)
    })
  }

  /** Sletter brukeren, med øktene, passnøklene og tilgangene hens. */
  fjern(brukerId: string) {
    const rad = this.#stmt.påId.get(brukerId) as Record<string, unknown> | undefined
    if (!rad) throw new Lokalfeil(404, 'Fant ikke brukeren.', 'ukjent-bruker')
    if (rad.rolle === 'superadmin') throw superadminFeil()
    if (rad.rolle === 'admin') this.#krevEnAdminTil()
    this.#stmt.slettBruker.run(brukerId)
  }

  /** Den siste administratoren kan ikke fjernes: da kom ingen inn for å lage en ny. */
  #krevEnAdminTil() {
    if (this.antallAdminer() <= 1) {
      throw new Lokalfeil(
        409,
        'Dette er den eneste administratoren. Gjør en annen til administrator først.',
        'siste-admin',
      )
    }
  }
}

/** Rollen til en superadministrator kommer fra oppsettet på serveren. */
export function superadminFeil(): Lokalfeil {
  return new Lokalfeil(
    403,
    'En superadministrator kan ikke endres eller fjernes i appen.',
    'superadmin',
  )
}

// --- Passord -----------------------------------------------------------------

function lesPassord(rå: unknown): string {
  if (typeof rå !== 'string' || rå.length < MIN_PASSORD || rå.length > MAKS_PASSORD) {
    throw new Lokalfeil(400, `Passordet må ha minst ${MIN_PASSORD} tegn.`, 'for-kort-passord')
  }
  return rå
}

const NØKKELLENGDE = 32

function avled(passord: string, salt: Buffer): Promise<Buffer> {
  return new Promise((ok, feil) => {
    // Standardkostnaden i Node (N = 16384): noen titalls millisekunder på en
    // Raspberry Pi, og dyrt nok til at en kopi av basen ikke er en passordliste.
    scrypt(passord, salt, NØKKELLENGDE, (err, nøkkel) => (err ? feil(err) : ok(nøkkel)))
  })
}

/** `scrypt:<salt>:<nøkkel>`, begge base64url. Formatet står først, så det kan byttes. */
export async function hashPassord(passord: string): Promise<string> {
  const salt = randomBytes(16)
  const nøkkel = await avled(passord, salt)
  return `scrypt:${salt.toString('base64url')}:${nøkkel.toString('base64url')}`
}

export async function sammePassord(passord: string, lagret: string): Promise<boolean> {
  const [format, salt, nøkkel] = lagret.split(':')
  if (format !== 'scrypt' || !salt || !nøkkel) return false
  const fasit = Buffer.from(nøkkel, 'base64url')
  const prøvd = await avled(passord, Buffer.from(salt, 'base64url'))
  return fasit.length === prøvd.length && timingSafeEqual(fasit, prøvd)
}

/** Et passord ingen har, til å regne mot når brukernavnet ikke finnes. */
const NARR = `scrypt:${Buffer.alloc(16).toString('base64url')}:${Buffer.alloc(NØKKELLENGDE).toString('base64url')}`

function hash(kode: string): string {
  return createHash('sha256').update(kode, 'utf8').digest('hex')
}
