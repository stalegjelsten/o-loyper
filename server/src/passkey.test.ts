// @vitest-environment node
//
// Passnøklene prøves mot det ekte biblioteket og en ekte HTTP-server, med en
// nøkkel i programvare der telefonen ellers står: da er det hele veien fra
// rutene til signatursjekken som prøves, ikke en etterlikning av den.
import { createHash, createSign, generateKeyPairSync, type KeyObject, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Adgang } from './adgang.ts'
import { byggRuter } from './api.ts'
import { Portvakt } from './auth.ts'
import { Brukerlager } from './brukere.ts'
import { innloggingsside } from './innlogging.ts'
import { type Innloggingsmåte, lesMåtenavn, passordmåte } from './innloggingsmater.ts'
import { PASSKEY_FRIST_MS, Passnøkler, passkeyOppsett, UTFORDRING_LEVETID_MS } from './passkey.ts'
import { Store } from './store.ts'

const ADRESSE = 'https://loyper.example'
const PASSORD = 'et-passord-til-testene'

let mappe: string
let store: Store
let server: Server | undefined
let base: string
/** Klokka serveren går etter, så testene kan la tiden gå. */
let nå: number

const prøvemåte: Innloggingsmåte = {
  id: 'prøve',
  navn: 'Prøve',
  hjelp: '',
  felt: [],
  loggInn: (svar) =>
    Promise.resolve({
      slag: 'bruker' as const,
      person: {
        kilde: svar.kilde ?? 'prøve',
        eksternId: svar.brukernavn,
        navn: svar.brukernavn,
        epost: null,
        rolle: 'medlem' as const,
      },
    }),
}

async function start(valg: { passkey?: boolean; medPassord?: boolean } = {}) {
  const portvakt = new Portvakt(PASSORD, { bareSignering: !valg.medPassord })
  const brukere = new Brukerlager(store.db, { nå: () => nå })
  const adgang = new Adgang(portvakt, brukere, {
    måter: valg.medPassord ? [passordmåte(portvakt), prøvemåte] : [prøvemåte],
  })
  const passkey =
    valg.passkey === false
      ? undefined
      : new Passnøkler(brukere, passkeyOppsett(ADRESSE), { nå: () => nå })
  const ruter = byggRuter(store, portvakt, { adgang, passkey })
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
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-passkey-'))
  store = new Store(mappe)
  nå = Date.now()
})

afterEach(async () => {
  // Ikke alle testene starter en server.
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

async function somBruker(navn: string, kilde?: string): Promise<Hoder> {
  const svar = await be({}, 'POST', '/api/logg-inn', {
    måte: 'prøve',
    brukernavn: navn,
    ...(kilde ? { kilde } : {}),
  })
  expect(svar.status).toBe(200)
  return { cookie: svar.kapsel! }
}

// --- En passnøkkel i programvare ---------------------------------------------

const b64 = (data: Uint8Array) => Buffer.from(data).toString('base64url')
const sha256 = (data: Uint8Array | string) => createHash('sha256').update(data).digest()

/** Hodet i CBOR: hovedtypen i de tre øverste bitene, tallet etter. */
function hode(type: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(type << 5) | n])
  if (n < 256) return Buffer.from([(type << 5) | 24, n])
  return Buffer.from([(type << 5) | 25, n >> 8, n & 0xff])
}

/** Akkurat så mye CBOR som en nøkkel og en attestasjon trenger. */
function cbor(verdi: unknown): Buffer {
  if (typeof verdi === 'number') return verdi >= 0 ? hode(0, verdi) : hode(1, -1 - verdi)
  if (typeof verdi === 'string') {
    const tekst = Buffer.from(verdi, 'utf8')
    return Buffer.concat([hode(3, tekst.length), tekst])
  }
  if (verdi instanceof Uint8Array) return Buffer.concat([hode(2, verdi.length), verdi])
  if (verdi instanceof Map) {
    return Buffer.concat([
      hode(5, verdi.size),
      ...[...verdi].flatMap(([nøkkel, innhold]) => [cbor(nøkkel), cbor(innhold)]),
    ])
  }
  throw new Error('Kan ikke kode verdien.')
}

class Programnøkkel {
  id = randomBytes(16)
  #privat: KeyObject
  #offentlig: Buffer
  #brukerhåndtak: string | undefined

  constructor() {
    const par = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    this.#privat = par.privateKey
    const jwk = par.publicKey.export({ format: 'jwk' })
    // COSE-nøkkel: EC2, ES256, P-256, x og y.
    this.#offentlig = cbor(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')],
      ]),
    )
  }

  #klientdata(type: string, utfordring: string, origin: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge: utfordring, origin, crossOrigin: false }))
  }

  /** Svaret på `navigator.credentials.create`. */
  lag(valg: any, origin = ADRESSE) {
    this.#brukerhåndtak = valg.user.id
    const data = Buffer.concat([
      sha256(valg.rp.id),
      Buffer.from([0x45]), // til stede, verifisert, med nøkkeldata
      Buffer.alloc(4), // telleren
      Buffer.alloc(16), // aaguid
      Buffer.from([0, this.id.length]),
      this.id,
      this.#offentlig,
    ])
    return {
      id: b64(this.id),
      rawId: b64(this.id),
      type: 'public-key',
      response: {
        clientDataJSON: b64(this.#klientdata('webauthn.create', valg.challenge, origin)),
        attestationObject: b64(
          cbor(
            new Map<string, unknown>([
              ['fmt', 'none'],
              ['attStmt', new Map()],
              ['authData', data],
            ]),
          ),
        ),
        transports: ['internal'],
      },
      clientExtensionResults: {},
    }
  }

  /** Svaret på `navigator.credentials.get`. */
  signer(valg: any, origin = ADRESSE) {
    const klientdata = this.#klientdata('webauthn.get', valg.challenge, origin)
    const data = Buffer.concat([sha256(valg.rpId), Buffer.from([0x05]), Buffer.alloc(4)])
    const signatur = createSign('sha256')
      .update(Buffer.concat([data, sha256(klientdata)]))
      .sign(this.#privat)
    return {
      id: b64(this.id),
      rawId: b64(this.id),
      type: 'public-key',
      response: {
        clientDataJSON: b64(klientdata),
        authenticatorData: b64(data),
        signature: b64(signatur),
        userHandle: this.#brukerhåndtak,
      },
      clientExtensionResults: {},
    }
  }
}

/** Legger en ny nøkkel til brukeren, slik appen gjør det. */
async function leggTil(hoder: Hoder, navn = 'Telefonen'): Promise<Programnøkkel> {
  const nøkkel = new Programnøkkel()
  const valg = await be(hoder, 'POST', '/api/passkey/registrer/valg', {})
  expect(valg.status).toBe(200)
  const svar = await be(hoder, 'POST', '/api/passkey/registrer', {
    flyt: valg.body.flyt,
    svar: nøkkel.lag(valg.body.valg),
    navn,
  })
  expect(svar.status).toBe(200)
  return nøkkel
}

/** Logger inn med nøkkelen fra en enhet som ikke er inne. */
async function loggInnMed(nøkkel: Programnøkkel, origin = ADRESSE) {
  const valg = await be({}, 'POST', '/api/passkey/logg-inn/valg', {})
  expect(valg.status).toBe(200)
  return be({}, 'POST', '/api/passkey/logg-inn', {
    flyt: valg.body.flyt,
    svar: nøkkel.signer(valg.body.valg, origin),
  })
}

describe('passnøkler', () => {
  it('lar en innlogget bruker legge til en nøkkel og siden logge inn med den', async () => {
    await start()
    const kari = await somBruker('kari')
    const nøkkel = await leggTil(kari, '  Karis telefon  ')

    const liste = await be(kari, 'GET', '/api/passkey')
    expect(liste.body.nøkler).toMatchObject([
      { id: b64(nøkkel.id), navn: 'Karis telefon', sistBrukt: null },
    ])

    const inn = await loggInnMed(nøkkel)
    expect(inn.status).toBe(200)
    expect(inn.body.bruker).toMatchObject({ navn: 'kari', rolle: 'medlem' })

    // Økta fra nøkkelen er en vanlig brukerøkt.
    const økt = await be({ cookie: inn.kapsel! }, 'GET', '/api/okt')
    expect(økt.body).toMatchObject({ innlogget: true, passkey: true, bruker: { navn: 'kari' } })
    const etter = await be(kari, 'GET', '/api/passkey')
    expect(etter.body.nøkler[0].sistBrukt).toBeTypeOf('number')
  })

  it('binder nøkkelen til adressen og vertsnavnet verten har satt', async () => {
    await start()
    const valg = await be(await somBruker('kari'), 'POST', '/api/passkey/registrer/valg', {})
    expect(valg.body.valg.rp).toEqual({ id: 'loyper.example', name: 'Løypelegging' })
    expect(valg.body.valg.authenticatorSelection.residentKey).toBe('required')
    expect(passkeyOppsett('http://localhost:8080')).toMatchObject({
      rpId: 'localhost',
      origin: 'http://localhost:8080',
    })
  })

  it('avviser en signatur som er laget for en annen adresse', async () => {
    await start()
    const nøkkel = await leggTil(await somBruker('kari'))
    const svar = await loggInnMed(nøkkel, 'https://loyper.example.lureri.no')
    expect(svar.status).toBe(401)
    expect(svar.kapsel).toBeNull()
  })

  it('avviser en nøkkel serveren ikke kjenner', async () => {
    await start()
    const svar = await loggInnMed(new Programnøkkel())
    expect(svar.status).toBe(401)
    expect(svar.body.code).toBe('ukjent-passnøkkel')
  })

  it('godtar hver utfordring én gang, og bare en stund', async () => {
    await start()
    const nøkkel = await leggTil(await somBruker('kari'))

    const valg = await be({}, 'POST', '/api/passkey/logg-inn/valg', {})
    const svar = nøkkel.signer(valg.body.valg)
    expect((await be({}, 'POST', '/api/passkey/logg-inn', { flyt: valg.body.flyt, svar })).status).toBe(200)
    // Det samme svaret en gang til er et opptak, ikke en innlogging.
    const igjen = await be({}, 'POST', '/api/passkey/logg-inn', { flyt: valg.body.flyt, svar })
    expect(igjen.status).toBe(400)

    const sen = await be({}, 'POST', '/api/passkey/logg-inn/valg', {})
    nå += UTFORDRING_LEVETID_MS + 1000
    const forSent = await be({}, 'POST', '/api/passkey/logg-inn', {
      flyt: sen.body.flyt,
      svar: nøkkel.signer(sen.body.valg),
    })
    expect(forSent.body.code).toBe('utløpt-utfordring')
  })

  it('lar ikke én bruker fullføre registreringen en annen begynte', async () => {
    await start()
    const kari = await somBruker('kari')
    const ola = await somBruker('ola')
    const valg = await be(kari, 'POST', '/api/passkey/registrer/valg', {})
    const svar = await be(ola, 'POST', '/api/passkey/registrer', {
      flyt: valg.body.flyt,
      svar: new Programnøkkel().lag(valg.body.valg),
    })
    expect(svar.status).toBe(400)
    expect((await be(ola, 'GET', '/api/passkey')).body.nøkler).toEqual([])
  })

  it('fjerner en nøkkel, men bare for den som eier den', async () => {
    await start()
    const kari = await somBruker('kari')
    const ola = await somBruker('ola')
    const nøkkel = await leggTil(kari)
    const id = b64(nøkkel.id)

    expect((await be(ola, 'DELETE', `/api/passkey/${id}`)).status).toBe(404)
    expect((await loggInnMed(nøkkel)).status).toBe(200)

    expect((await be(kari, 'DELETE', `/api/passkey/${id}`)).status).toBe(200)
    expect((await loggInnMed(nøkkel)).status).toBe(401)
  })

  it('slutter å virke når det er lenge siden brukeren logget inn hos kilden', async () => {
    await start()
    const nøkkel = await leggTil(await somBruker('kari'))

    nå += PASSKEY_FRIST_MS - 60_000
    // En innlogging med nøkkelen flytter ikke fristen.
    expect((await loggInnMed(nøkkel)).status).toBe(200)

    nå += 120_000
    const svar = await loggInnMed(nøkkel)
    expect(svar.status).toBe(403)
    expect(svar.body.code).toBe('for-lenge-siden')

    // En vanlig innlogging gir nøkkelen et nytt år.
    await somBruker('kari')
    expect((await loggInnMed(nøkkel)).status).toBe(200)
  })

  it('har ingen frist for en lokal bruker, som ikke har noen kilde å spørre på nytt', async () => {
    await start()
    const nøkkel = await leggTil(await somBruker('kari', 'lokal'))
    nå += PASSKEY_FRIST_MS * 3
    expect((await loggInnMed(nøkkel)).status).toBe(200)
  })

  it('er ikke for en enhet med det felles passordet', async () => {
    await start({ medPassord: true })
    const inn = await be({}, 'POST', '/api/logg-inn', { måte: 'passord', passord: PASSORD })
    const svar = await be({ cookie: inn.kapsel! }, 'POST', '/api/passkey/registrer/valg', {})
    expect(svar.status).toBe(403)
    expect(svar.body.code).toBe('ingen-bruker')
  })

  it('krever innlogging for å legge til og se nøkler', async () => {
    await start()
    expect((await be({}, 'GET', '/api/passkey')).status).toBe(401)
    expect((await be({}, 'POST', '/api/passkey/registrer/valg', {})).status).toBe(401)
  })

  it('svarer at det ikke er slått på når verten ikke har valgt det', async () => {
    await start({ passkey: false })
    expect((await be({}, 'GET', '/api/okt')).body.passkey).toBe(false)
    const svar = await be({}, 'POST', '/api/passkey/logg-inn/valg', {})
    expect(svar.status).toBe(404)
    expect(svar.body.code).toBe('passkey-av')
  })
})

describe('oppsettet for passnøkler', () => {
  it('godtar passkey ved siden av en annen måte', () => {
    expect(lesMåtenavn('eventor, passkey')).toEqual(['eventor', 'passkey'])
  })

  it('viser knappen på innloggingssida bare når det er slått på', () => {
    expect(innloggingsside(undefined, true)).toContain('Logg inn med passnøkkel')
    expect(innloggingsside()).not.toContain('Logg inn med passnøkkel')
  })
})
