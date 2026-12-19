// @vitest-environment node
//
// De lokale brukerne prøves gjennom rutene, mot en ekte HTTP-server: det er
// der det avgjøres hvem som får invitere, og hva en lenke gir.
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Adgang } from './adgang.ts'
import { byggRuter } from './api.ts'
import { Portvakt } from './auth.ts'
import { Brukerlager } from './brukere.ts'
import { lesMåtenavn, lokalmåte } from './innloggingsmater.ts'
import { invitasjonsside } from './invitasjonsside.ts'
import { INVITASJON_LEVETID_MS, Lokalbrukere } from './lokale.ts'
import { Store } from './store.ts'

let mappe: string
let store: Store
let server: Server | undefined
let base: string
let lokale: Lokalbrukere
/** Klokka serveren går etter, så testene kan la tiden gå. */
let nå: number

async function start(valg: { medLokale?: boolean } = {}) {
  const portvakt = new Portvakt('et-passord-til-testene', { bareSignering: true })
  const brukere = new Brukerlager(store.db, { nå: () => nå })
  lokale = new Lokalbrukere(store.db, brukere, { nå: () => nå })
  const adgang = new Adgang(portvakt, brukere, { måter: [lokalmåte(lokale)] })
  const ruter = byggRuter(store, portvakt, {
    adgang,
    lokale: valg.medLokale === false ? undefined : lokale,
  })
  const ny = createServer((req, res) => {
    void (async () => {
      if (!(await ruter.håndter(req, res))) res.writeHead(404).end()
    })()
  })
  server = ny
  await new Promise<void>((ok) => ny.listen(0, '127.0.0.1', ok))
  const adresse = ny.address()
  base = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}`
}

beforeEach(() => {
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-lokale-'))
  store = new Store(mappe)
  nå = Date.now()
})

afterEach(async () => {
  const kjører = server
  server = undefined
  if (kjører) await new Promise<void>((ok) => kjører.close(() => ok()))
  store.close()
  rmSync(mappe, { recursive: true, force: true })
})

type Hoder = Record<string, string>

async function be(
  hoder: Hoder,
  metode: string,
  sti: string,
  kropp?: unknown,
): Promise<{ status: number; body: any; kapsel: string | null }> {
  const svar = await fetch(`${base}${sti}`, {
    method: metode,
    headers: { ...hoder, ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(kropp !== undefined ? { body: JSON.stringify(kropp) } : {}),
  })
  const tekst = await svar.text()
  return {
    status: svar.status,
    body: tekst ? JSON.parse(tekst) : null,
    kapsel: svar.headers.get('set-cookie')?.split(';')[0] ?? null,
  }
}

const PASSORD = 'riktig hest batteri'

/** Den første administratoren, laget med lenka fra oppstarten. */
async function førsteAdmin(): Promise<Hoder> {
  const kode = lokale.oppstartslenke()
  expect(kode).toBeTypeOf('string')
  const svar = await be({}, 'POST', `/api/invitasjon/${kode}`, {
    navn: 'Astrid Admin',
    brukernavn: 'astrid',
    passord: PASSORD,
  })
  expect(svar.status).toBe(200)
  return { cookie: svar.kapsel! }
}

/** En administrator inviterer, og mottakeren lager brukeren sin. */
async function inviter(admin: Hoder, brukernavn: string, rolle: 'medlem' | 'admin' = 'medlem') {
  const laget = await be(admin, 'POST', '/api/brukere/invitasjoner', { rolle })
  expect(laget.status).toBe(201)
  const svar = await be({}, 'POST', `/api/invitasjon/${laget.body.kode}`, {
    navn: `${brukernavn[0].toUpperCase()}${brukernavn.slice(1)} Hansen`,
    brukernavn,
    passord: PASSORD,
  })
  expect(svar.status).toBe(200)
  return { hoder: { cookie: svar.kapsel! } as Hoder, id: svar.body.bruker.id as string, kode: laget.body.kode as string }
}

const loggInn = (brukernavn: string, passord: string) =>
  be({}, 'POST', '/api/logg-inn', { måte: 'lokal', brukernavn, passord })

describe('den første administratoren', () => {
  it('lages med lenka fra oppstarten, som slutter å finnes når noen er inne', async () => {
    await start()
    const admin = await førsteAdmin()

    const økt = await be(admin, 'GET', '/api/okt')
    expect(økt.body).toMatchObject({
      innlogget: true,
      lokale: true,
      egetPassord: true,
      bruker: { navn: 'Astrid Admin', rolle: 'superadmin', kartarkiv: true },
    })
    expect(lokale.oppstartslenke()).toBeNull()
  })

  it('har bare én lenke ute om gangen', async () => {
    await start()
    const første = lokale.oppstartslenke()!
    const andre = lokale.oppstartslenke()!
    expect(lokale.invitasjon(første)).toBeNull()
    expect(lokale.invitasjon(andre)).toEqual({ slag: 'ny', rolle: 'superadmin' })
    // Og den står ikke i lista en administrator ser: den er ikke noens å trekke.
    expect(lokale.invitasjoner()).toEqual([])
  })
})

describe('invitasjoner', () => {
  it('gir en ny bruker som kan logge inn med brukernavn og passord', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')

    expect((await be(kari.hoder, 'GET', '/api/okt')).body.bruker).toMatchObject({
      navn: 'Kari Hansen',
      rolle: 'medlem',
    })
    // Store og små bokstaver i brukernavnet er det samme.
    const inn = await loggInn('  KARI ', PASSORD)
    expect(inn.status).toBe(200)
    expect(inn.body.bruker.id).toBe(kari.id)
    expect((await loggInn('kari', 'feil passord')).status).toBe(401)
    expect((await loggInn('finnes-ikke', PASSORD)).status).toBe(401)
  })

  it('gjelder én gang', async () => {
    await start()
    const kari = await inviter(await førsteAdmin(), 'kari')
    const igjen = await be({}, 'POST', `/api/invitasjon/${kari.kode}`, {
      navn: 'En annen',
      brukernavn: 'annen',
      passord: PASSORD,
    })
    expect(igjen.status).toBe(401)
    expect(igjen.body.code).toBe('ugyldig-invitasjon')
  })

  it('går ut etter to uker, og kan trekkes før det', async () => {
    await start()
    const admin = await førsteAdmin()
    const gammel = (await be(admin, 'POST', '/api/brukere/invitasjoner', { rolle: 'medlem' })).body
    const trukket = (await be(admin, 'POST', '/api/brukere/invitasjoner', { rolle: 'medlem' })).body

    const liste = await be(admin, 'DELETE', `/api/brukere/invitasjoner/${trukket.invitasjon.id}`)
    expect(liste.body.invitasjoner.map((i: any) => i.id)).toEqual([gammel.invitasjon.id])
    expect(lokale.invitasjon(trukket.kode)).toBeNull()

    nå += INVITASJON_LEVETID_MS + 1000
    expect(lokale.invitasjon(gammel.kode)).toBeNull()
    const svar = await be({}, 'POST', `/api/invitasjon/${gammel.kode}`, {
      navn: 'Sen',
      brukernavn: 'sen',
      passord: PASSORD,
    })
    expect(svar.status).toBe(401)
  })

  it('sier fra om et opptatt brukernavn og et for kort passord uten å bruke opp lenka', async () => {
    await start()
    const admin = await førsteAdmin()
    const { kode } = (await be(admin, 'POST', '/api/brukere/invitasjoner', {})).body
    const prøv = (kropp: object) => be({}, 'POST', `/api/invitasjon/${kode}`, kropp)

    expect((await prøv({ navn: 'Ny', brukernavn: 'ASTRID', passord: PASSORD })).body.code).toBe(
      'opptatt-brukernavn',
    )
    expect((await prøv({ navn: 'Ny', brukernavn: 'ny', passord: 'kort' })).body.code).toBe(
      'for-kort-passord',
    )
    expect((await prøv({ navn: 'Ny', brukernavn: 'a b', passord: PASSORD })).body.code).toBe(
      'ugyldig-brukernavn',
    )
    expect((await prøv({ navn: ' ', brukernavn: 'ny', passord: PASSORD })).body.code).toBe(
      'mangler-navn',
    )
    expect((await prøv({ navn: 'Ny', brukernavn: 'ny@klubben.no', passord: PASSORD })).status).toBe(200)
  })

  it('kan bare lages og ses av en administrator', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')

    expect((await be(kari.hoder, 'GET', '/api/brukere')).status).toBe(403)
    expect((await be(kari.hoder, 'POST', '/api/brukere/invitasjoner', { rolle: 'admin' })).status).toBe(403)
    expect((await be({}, 'GET', '/api/brukere')).status).toBe(401)

    const liste = await be(admin, 'GET', '/api/brukere')
    expect(liste.body.brukere.map((b: any) => [b.brukernavn, b.rolle])).toEqual([
      ['astrid', 'superadmin'],
      ['kari', 'medlem'],
    ])
    // Passordene er aldri med.
    expect(JSON.stringify(liste.body)).not.toMatch(/scrypt|passord/)
  })
})

describe('passordet', () => {
  it('settes på nytt med en lenke fra administratoren, og logger ut de gamle øktene', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')

    const lenke = await be(admin, 'POST', '/api/brukere/invitasjoner', { brukerId: kari.id })
    expect(lenke.body.invitasjon).toMatchObject({ brukerId: kari.id, navn: 'Kari Hansen' })
    expect(lokale.invitasjon(lenke.body.kode)).toEqual({
      slag: 'passord',
      navn: 'Kari Hansen',
      brukernavn: 'kari',
    })

    const svar = await be({}, 'POST', `/api/invitasjon/${lenke.body.kode}`, {
      passord: 'et helt nytt passord',
    })
    expect(svar.status).toBe(200)
    expect(svar.body.bruker.id).toBe(kari.id)

    expect((await be(kari.hoder, 'GET', '/api/okt')).body.innlogget).toBe(false)
    expect((await loggInn('kari', PASSORD)).status).toBe(401)
    expect((await loggInn('kari', 'et helt nytt passord')).status).toBe(200)
  })

  it('byttes av brukeren selv, som må kunne det gamle', async () => {
    await start()
    const admin = await førsteAdmin()

    const feil = await be(admin, 'POST', '/api/passord', { gammelt: 'gjetter', nytt: 'noe nytt og langt' })
    // 400, ikke 401: appen skal ikke tro at økta er borte.
    expect(feil.status).toBe(400)
    expect(feil.body.code).toBe('feil-passord')

    const kort = await be(admin, 'POST', '/api/passord', { gammelt: PASSORD, nytt: 'kort' })
    expect(kort.body.code).toBe('for-kort-passord')

    expect((await be(admin, 'POST', '/api/passord', { gammelt: PASSORD, nytt: 'noe nytt og langt' })).status).toBe(200)
    expect((await loggInn('astrid', 'noe nytt og langt')).status).toBe(200)
    expect((await loggInn('astrid', PASSORD)).status).toBe(401)
  })
})

describe('å styre brukerne', () => {
  it('gir og tar administratorrollen, og logger brukeren ut når den endres', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')

    const liste = await be(admin, 'PUT', `/api/brukere/${kari.id}`, { rolle: 'admin' })
    expect(liste.body.brukere.find((b: any) => b.id === kari.id).rolle).toBe('admin')
    expect((await be(kari.hoder, 'GET', '/api/okt')).body.innlogget).toBe(false)

    const inn = await loggInn('kari', PASSORD)
    expect(inn.body.bruker.rolle).toBe('admin')
    expect((await be({ cookie: inn.kapsel! }, 'GET', '/api/brukere')).status).toBe(200)
  })

  it('lar ingen endre eller fjerne superadministratoren', async () => {
    await start()
    const admin = await førsteAdmin()
    const meg = (await be(admin, 'GET', '/api/okt')).body.bruker.id
    // En administrator som er invitert, kan alt annet enn dette.
    const lenke = await be(admin, 'POST', '/api/brukere/invitasjoner', { rolle: 'admin' })
    const inn = await be({}, 'POST', `/api/invitasjon/${lenke.body.kode}`, {
      navn: 'Nils Ny',
      brukernavn: 'nils',
      passord: PASSORD,
    })
    const nils = { cookie: inn.kapsel! }
    expect(inn.body.bruker).toMatchObject({ rolle: 'admin', kartarkiv: true })

    for (const hoder of [admin, nils]) {
      const ned = await be(hoder, 'PUT', `/api/brukere/${meg}`, { rolle: 'medlem' })
      expect(ned.status).toBe(403)
      expect(ned.body.code).toBe('superadmin')
      expect((await be(hoder, 'DELETE', `/api/brukere/${meg}`)).body.code).toBe('superadmin')
    }
    // Ingen kan gjøres til superadministrator herfra, heller ikke med en lenke.
    expect(
      (await be(nils, 'PUT', `/api/brukere/${inn.body.bruker.id}`, { rolle: 'superadmin' })).status,
    ).toBe(400)
    const forsøk = await be(nils, 'POST', '/api/brukere/invitasjoner', { rolle: 'superadmin' })
    expect(forsøk.body.invitasjon.rolle).toBe('medlem')
    // Men en administrator kan settes ned igjen.
    const liste = await be(admin, 'PUT', `/api/brukere/${inn.body.bruker.id}`, { rolle: 'medlem' })
    expect(liste.body.brukere.map((b: any) => [b.brukernavn, b.rolle])).toEqual([
      ['astrid', 'superadmin'],
      ['nils', 'medlem'],
    ])
  })

  it('fjerner en bruker med øktene hens', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')

    const liste = await be(admin, 'DELETE', `/api/brukere/${kari.id}`)
    expect(liste.body.brukere.map((b: any) => b.brukernavn)).toEqual(['astrid'])
    expect((await be(kari.hoder, 'GET', '/api/okt')).body.innlogget).toBe(false)
    expect((await loggInn('kari', PASSORD)).status).toBe(401)
    // Brukernavnet er ledig igjen.
    await inviter(admin, 'kari')
  })
})

describe('oppsettet for lokale brukere', () => {
  it('er en innloggingsmåte verten kan velge, også sammen med passnøkler', () => {
    expect(lesMåtenavn('lokal,passkey')).toEqual(['lokal', 'passkey'])
  })

  it('svarer at det ikke er slått på når verten ikke har valgt det', async () => {
    await start({ medLokale: false })
    expect((await be({}, 'GET', '/api/okt')).body.lokale).toBe(false)
    const svar = await be({}, 'POST', '/api/invitasjon/abc', { passord: PASSORD })
    expect(svar.body.code).toBe('lokale-av')
  })

  it('viser riktig skjema på invitasjonssida', () => {
    const ny = invitasjonsside('kode-1', { slag: 'ny', rolle: 'admin' })
    expect(ny).toContain('invitert som administrator')
    expect(ny).toContain('name="brukernavn"')
    expect(ny).toContain('"kode-1"')

    const passord = invitasjonsside('kode-2', {
      slag: 'passord',
      navn: 'Kari <Hansen>',
      brukernavn: 'kari',
    })
    expect(passord).toContain('Velg et nytt passord for Kari &lt;Hansen&gt;')
    expect(passord).not.toContain('id="navn"')

    expect(invitasjonsside('kode-3', null)).toContain('gjelder ikke lenger')
  })

  it('logger ut andre økter ved passordbytte, men beholder økta som byttet, og avviser cross-site POST', async () => {
    await start()
    const admin = await førsteAdmin()
    const kari = await inviter(admin, 'kari')
    const økt2 = await loggInn('kari', PASSORD)
    expect(økt2.status).toBe(200)
    const annenEnhet = { cookie: økt2.kapsel! }

    // Cross-site POST avvises av CSRF-vakten.
    const csrf = await be(
      { ...kari.hoder, 'sec-fetch-site': 'cross-site' },
      'POST',
      '/api/passord',
      { gammelt: PASSORD, nytt: 'nytt hemmelig passord' },
    )
    expect(csrf.status).toBe(403)
    expect(csrf.body.code).toBe('feil-opprinnelse')

    const bytt = await be(kari.hoder, 'POST', '/api/passord', {
      gammelt: PASSORD,
      nytt: 'nytt hemmelig passord',
    })
    expect(bytt.status).toBe(200)
    // Egen økt lever videre, den andre enheten er logget ut.
    expect((await be(kari.hoder, 'GET', '/api/okt')).body.innlogget).toBe(true)
    expect((await be(annenEnhet, 'GET', '/api/okt')).body.innlogget).toBe(false)
  })
})
