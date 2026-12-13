// @vitest-environment node
//
// Tilgangsnivåene prøves mot en ekte HTTP-server, som i `api.test.ts`: det er
// i rutene det avgjøres hvem som får gjøre hva.
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Adgang } from './adgang.ts'
import { byggRuter } from './api.ts'
import { Portvakt } from './auth.ts'
import { Brukerlager, SUPERADMIN_LEVETID_MS } from './brukere.ts'
import {
  type Innloggingsmåte,
  lesEventorOppsett,
  lesMåtenavn,
  passordmåte,
} from './innloggingsmater.ts'
import { Medlemsliste } from './medlemmer.ts'
import { Store } from './store.ts'

const KODE = 'ABCD-EFGH'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const PASSORD = 'et-passord-til-testene'
const TJENESTE = 'en-lang-nok-tjenestenokkel-til-testene'

let mappe: string
let store: Store
let server: Server
let base: string

/**
 * En innloggingsmåte for testene: brukernavnet er personen, og «admin» er
 * administrator. Står i stedet for Eventor, som testene ikke skal ringe.
 */
const prøvemåte: Innloggingsmåte = {
  id: 'prøve',
  navn: 'Prøve',
  hjelp: '',
  felt: [],
  loggInn: (svar) =>
    Promise.resolve(
      svar.passord === 'riktig'
        ? {
            slag: 'bruker' as const,
            person: {
              kilde: 'prøve',
              eksternId: svar.brukernavn,
              navn: svar.brukernavn,
              epost: null,
              rolle: svar.brukernavn === 'admin' ? ('admin' as const) : ('medlem' as const),
            },
          }
        : { slag: 'avvist' as const, status: 401, melding: 'Feil.', kode: 'feil-passord' },
    ),
}

async function start(
  måter: (portvakt: Portvakt) => Innloggingsmåte[],
  bareSignering = true,
  medlemmer?: Medlemsliste,
) {
  const portvakt = new Portvakt(PASSORD, { bareSignering })
  const adgang = new Adgang(portvakt, new Brukerlager(store.db, { nå: () => Date.now() + framover }), {
    måter: måter(portvakt),
    tjenestenøkkel: TJENESTE,
  })
  const ruter = byggRuter(store, portvakt, { adgang, medlemmer })
  server = createServer((req, res) => {
    void (async () => {
      if (!(await ruter.håndter(req, res))) res.writeHead(404).end()
    })()
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const adresse = server.address()
  base = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}`
  return portvakt
}

beforeEach(() => {
  framover = 0
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-tilgang-'))
  store = new Store(mappe)
})

afterEach(async () => {
  await new Promise<void>((ok) => server.close(() => ok()))
  store.close()
  rmSync(mappe, { recursive: true, force: true })
})

type Hoder = Record<string, string>

/** Hvor langt fram klokka til brukerlageret er stilt, i millisekunder. */
let framover = 0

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

/** Logger inn som en bruker, og gir hodene de neste kallene skal ha. */
async function somBruker(navn: string): Promise<Hoder> {
  const svar = await be({}, 'POST', '/api/logg-inn', {
    måte: 'prøve',
    brukernavn: navn,
    passord: 'riktig',
  })
  expect(svar.status).toBe(200)
  return { cookie: svar.kapsel! }
}

/** Logger inn som administrator og slår på superadmin-modus i økta. */
async function somSuperadmin(): Promise<Hoder> {
  const admin = await somBruker('admin')
  expect((await be(admin, 'POST', '/api/superadmin', { på: true })).status).toBe(200)
  return admin
}

const lagArrangement = (hoder: Hoder) =>
  be(hoder, 'POST', '/api/events', {
    id: EVENT_ID,
    shareCode: KODE,
    title: 'Sommercup',
    eventDate: '2026-07-01',
  })

const løype = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  eventId: EVENT_ID,
  kind: 'løype' as const,
  n: 1,
  fileName: 'sommercup.ppen',
  at: '2026-07-01T10:00:00.000Z',
}
const kart = { ...løype, id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', kind: 'kart' as const, fileName: 'kart.ocd' }

describe('innlogging som bruker', () => {
  it('gir en økt som kjennes igjen, og som tas bort ved utlogging', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')

    const økt = await be(kari, 'GET', '/api/okt')
    expect(økt.body).toMatchObject({ innlogget: true, bruker: { navn: 'kari', rolle: 'medlem' } })
    expect(økt.body.måter).toEqual([{ id: 'prøve', navn: 'Prøve', hjelp: '', felt: [] }])

    expect((await be(kari, 'POST', '/api/logg-ut')).status).toBe(200)
    // Kapselen er den samme, men økta er borte på serveren.
    expect((await be(kari, 'GET', '/api/okt')).body.innlogget).toBe(false)
    expect((await be(kari, 'GET', '/api/konfig')).status).toBe(401)
  })

  it('avviser feil passord og en måte verten ikke har valgt', async () => {
    await start(() => [prøvemåte])
    const feil = await be({}, 'POST', '/api/logg-inn', { måte: 'prøve', brukernavn: 'kari', passord: 'galt' })
    expect(feil.status).toBe(401)
    expect(feil.kapsel).toBeNull()
    const ukjent = await be({}, 'POST', '/api/logg-inn', { måte: 'passord', passord: PASSORD })
    expect(ukjent.status).toBe(400)
    expect(ukjent.body.code).toBe('ukjent-måte')
  })

  it('ber en app fra før måtene om å laste sida på nytt', async () => {
    // Den eldre appen sender bare passordet, uten måte, og har ikke noe
    // brukernavnfelt å fylle ut.
    await start(() => [prøvemåte])
    const gammel = await be({}, 'POST', '/api/logg-inn', { passord: PASSORD })
    expect(gammel.status).toBe(400)
    expect(gammel.body.code).toBe('last-på-nytt')
    expect(gammel.body.error).toContain('Prøve')
    expect(gammel.body.error).toContain('Last sida inn på nytt')
    expect(gammel.kapsel).toBeNull()
  })

  it('slipper ikke inn en enhet med det felles passordets kapsel når passordet ikke er en måte', async () => {
    // Enheten ble godkjent mens passordet gjaldt. Så byttet verten innlogging.
    const gammel = `loypelegging_okt=${new Portvakt(PASSORD).nyØktkode()}`
    await start(() => [prøvemåte])
    expect((await be({ cookie: gammel }, 'GET', '/api/konfig')).status).toBe(401)
  })

  it('lar det felles passordet være eier av alt når verten har valgt begge', async () => {
    await start((portvakt) => [prøvemåte, passordmåte(portvakt)], false)
    const inn = await be({}, 'POST', '/api/logg-inn', { måte: 'passord', passord: PASSORD })
    expect(inn.status).toBe(200)
    const enhet = { cookie: inn.kapsel! }
    await lagArrangement(enhet)
    const tilgang = await be(enhet, 'GET', `/api/events/${KODE}/tilgang`)
    expect(tilgang.body).toEqual({ nivå: 'eier', styrt: false, bruker: null })
  })
})

describe('nivåer i et arrangement', () => {
  let eier: Hoder
  let per: Hoder

  beforeEach(async () => {
    await start(() => [prøvemåte])
    eier = await somBruker('kari')
    per = await somBruker('per')
    expect((await lagArrangement(eier)).status).toBe(201)
  })

  const settNivå = async (navn: string, nivå: string) => {
    const liste = await be(eier, 'GET', `/api/events/${KODE}/tilganger`)
    const rad = liste.body.folk.find((f: { navn: string }) => f.navn === navn)
    return be(eier, 'PUT', `/api/events/${KODE}/tilganger`, {
      folk: [{ brukerId: rad.brukerId, nivå }],
    })
  }

  it('gjør den som deler arrangementet, til eier', async () => {
    const tilgang = await be(eier, 'GET', `/api/events/${KODE}/tilgang`)
    expect(tilgang.body).toMatchObject({ nivå: 'eier', styrt: true, bruker: { navn: 'kari' } })
  })

  it('gir den som kommer med delelenka, felt — og skriver dem i lista', async () => {
    expect((await be(per, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('felt')
    const liste = await be(eier, 'GET', `/api/events/${KODE}/tilganger`)
    expect(liste.body).toEqual({
      lenkenivå: 'felt',
      folk: [
        { brukerId: expect.any(String), navn: 'kari', nivå: 'eier' },
        { brukerId: expect.any(String), navn: 'per', nivå: 'felt' },
      ],
    })
  })

  it('lar felt føre poster, men ikke røre løypene, kartet eller tilgangene', async () => {
    const status = await be(per, 'POST', `/api/events/${KODE}/status`, [])
    expect(status.status).not.toBe(403)

    for (const [metode, sti, kropp] of [
      ['POST', `/api/events/${KODE}/revisions`, løype],
      ['POST', `/api/events/${KODE}/revisions`, kart],
      ['PUT', `/api/events/${KODE}/georef`, {}],
      ['GET', `/api/events/${KODE}/tilganger`, undefined],
      ['PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'løypelegger' }],
    ] as const) {
      const svar = await be(per, metode, sti, kropp)
      expect(svar.status, `${metode} ${sti}`).toBe(403)
      expect(svar.body.code).toBe('mangler-rett')
    }
  })

  it('lar innsyn lese, men ikke føre noe', async () => {
    await be(per, 'GET', `/api/events/${KODE}/tilgang`)
    expect((await settNivå('per', 'innsyn')).status).toBe(200)

    expect((await be(per, 'GET', `/api/events/${KODE}`)).status).toBe(200)
    expect((await be(per, 'GET', `/api/events/${KODE}/status`)).status).toBe(200)
    expect((await be(per, 'POST', `/api/events/${KODE}/status`, [])).status).toBe(403)
    expect((await be(per, 'POST', `/api/events/${KODE}/annotations`, [])).status).toBe(403)
    expect((await be(per, 'POST', `/api/events/${KODE}/klokke/koblingskode`, { navn: 'Per' })).status).toBe(403)
  })

  it('lar løypeleggeren lage versjoner og flytte peket', async () => {
    await be(per, 'GET', `/api/events/${KODE}/tilgang`)
    await settNivå('per', 'løypelegger')

    expect((await be(per, 'POST', `/api/events/${KODE}/revisions`, løype)).status).toBe(201)
    const etter = await be(per, 'PUT', `/api/events/${KODE}`, { courseRevId: løype.id, title: 'Høstcup' })
    expect(etter.body).toMatchObject({ courseRevId: løype.id, title: 'Høstcup' })
    // Men tilgangene er eierens.
    expect((await be(per, 'GET', `/api/events/${KODE}/tilganger`)).status).toBe(403)
  })

  it('lar feltene den som spør ikke har rett til, stå — uten å avvise synken', async () => {
    await be(eier, 'POST', `/api/events/${KODE}/revisions`, løype)
    await be(eier, 'PUT', `/api/events/${KODE}`, { courseRevId: løype.id })

    // En telefon med et gammelt bilde av arrangementet synker hele greia.
    const svar = await be(per, 'PUT', `/api/events/${KODE}`, {
      title: 'Feil navn',
      courseRevId: null,
      controlCount: 99,
    })
    expect(svar.status).toBe(200)
    expect(svar.body).toMatchObject({ title: 'Sommercup', courseRevId: løype.id, controlCount: 0 })
  })

  it('stenger ute den som er fjernet, også med delelenka', async () => {
    await be(per, 'GET', `/api/events/${KODE}/tilgang`)
    await settNivå('per', 'ingen')

    const svar = await be(per, 'GET', `/api/events/${KODE}`)
    expect(svar.status).toBe(403)
    expect(svar.body.code).toBe('ingen-tilgang')
  })

  it('slipper ingen nye inn når delelenka er stengt', async () => {
    const satt = await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    expect(satt.body.lenkenivå).toBe('ingen')
    expect((await be(per, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    // Og han er ikke skrevet i lista av forsøket.
    expect((await be(eier, 'GET', `/api/events/${KODE}/tilganger`)).body.folk).toHaveLength(1)
  })

  it('lar ikke arrangementet miste den siste eieren', async () => {
    const svar = await settNivå('kari', 'felt')
    expect(svar.status).toBe(409)
    expect(svar.body.code).toBe('siste-eier')
    expect((await be(eier, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('eier')

    // Med en eier til går det.
    await be(per, 'GET', `/api/events/${KODE}/tilgang`)
    await settNivå('per', 'eier')
    expect((await settNivå('kari', 'felt')).status).toBe(200)
  })

  it('avviser ukjente brukere og nivåer', async () => {
    for (const folk of [
      [{ brukerId: 'finnes-ikke', nivå: 'felt' }],
      [{ brukerId: 'x', nivå: 'sjef' }],
    ]) {
      expect((await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { folk })).status).toBe(400)
    }
    expect(
      (await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'eier' })).status,
    ).toBe(400)
  })

  it('lar en administrator være som alle andre til superadmin-modus er slått på', async () => {
    const admin = await somBruker('admin')
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'GET', '/api/okt')).body.superadmin).toEqual({ kan: true, til: null })

    const svar = await be(admin, 'POST', '/api/superadmin', { på: true })
    expect(svar.status).toBe(200)
    expect(svar.body.til).toBeGreaterThan(Date.now())
    expect((await be(admin, 'GET', '/api/okt')).body.superadmin).toEqual({
      kan: true,
      til: svar.body.til,
    })
    expect((await be(admin, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('eier')
    expect((await be(admin, 'GET', `/api/events/${KODE}/tilganger`)).status).toBe(200)

    expect((await be(admin, 'POST', '/api/superadmin', { på: false })).body.til).toBeNull()
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
  })

  it('holder superadmin-modusen til økta den ble slått på i', async () => {
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    await somSuperadmin()
    const annenNettleser = await somBruker('admin')
    expect((await be(annenNettleser, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(annenNettleser, 'GET', '/api/okt')).body.superadmin.til).toBeNull()
  })

  it('slår superadmin-modusen av selv når tida er ute', async () => {
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    const admin = await somSuperadmin()
    framover = SUPERADMIN_LEVETID_MS - 60_000
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(200)
    framover = SUPERADMIN_LEVETID_MS + 60_000
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'GET', '/api/okt')).body.superadmin).toEqual({ kan: true, til: null })
  })

  it('nekter andre enn en administrator superadmin-modus', async () => {
    const svar = await be(per, 'POST', '/api/superadmin', { på: true })
    expect(svar.status).toBe(403)
    expect(svar.body.code).toBe('ikke-admin')
    expect((await be(per, 'GET', '/api/okt')).body.superadmin).toEqual({ kan: false, til: null })
    expect((await be({}, 'POST', '/api/superadmin', { på: true })).status).toBe(401)
  })

  it('slipper en annen tjeneste inn som eier med tjenestenøkkelen', async () => {
    const tjeneste = { authorization: `Bearer ${TJENESTE}` }
    expect((await be(tjeneste, 'GET', `/api/events/${KODE}/tilgang`)).body).toEqual({
      nivå: 'eier',
      styrt: false,
      bruker: null,
    })
    expect((await be({ authorization: 'Bearer feil-nokkel' }, 'GET', `/api/events/${KODE}`)).status).toBe(401)
  })
})

describe('tilganger fra en annen tjeneste', () => {
  const tjeneste = { authorization: `Bearer ${TJENESTE}` }
  const STI = `/api/events/${KODE}/tilganger/tjeneste`
  const sendFolk = (folk: { eksternId: string; navn: string; nivå: string }[]) =>
    be(tjeneste, 'PUT', STI, { kilde: 'prøve', folk })
  const liste = async () =>
    (await be(tjeneste, 'GET', `/api/events/${KODE}/tilganger`)).body as {
      lenkenivå: string
      folk: { brukerId: string; navn: string; nivå: string }[]
    }

  beforeEach(async () => {
    await start(() => [prøvemåte])
    // Tjenesten oppretter arrangementet selv, slik arrangørsystemet gjør.
    expect((await lagArrangement(tjeneste)).status).toBe(201)
  })

  it('gir tilgang til en som ikke har logget inn ennå, og stenger delelenka', async () => {
    expect((await sendFolk([{ eksternId: 'kari', navn: 'Kari Nordmann', nivå: 'løypelegger' }])).body).toEqual({ folk: 1 })
    expect(await liste()).toMatchObject({
      lenkenivå: 'ingen',
      folk: [{ navn: 'Kari Nordmann', nivå: 'løypelegger' }],
    })

    // Hun logger inn først nå, og er samme bruker.
    const kari = await somBruker('kari')
    expect((await be(kari, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('løypelegger')
    // Per står ikke i lista, og lenka er stengt.
    const per = await somBruker('per')
    expect((await be(per, 'GET', `/api/events/${KODE}`)).status).toBe(403)
  })

  it('tar tilgangen fra den som ikke står i lista lenger, og følger et nytt nivå', async () => {
    await sendFolk([
      { eksternId: 'kari', navn: 'Kari', nivå: 'løypelegger' },
      { eksternId: 'per', navn: 'Per', nivå: 'felt' },
    ])
    await sendFolk([{ eksternId: 'per', navn: 'Per', nivå: 'innsyn' }])

    expect((await liste()).folk).toEqual([{ brukerId: expect.any(String), navn: 'Per', nivå: 'innsyn' }])
    const kari = await somBruker('kari')
    expect((await be(kari, 'GET', `/api/events/${KODE}`)).status).toBe(403)
  })

  it('lar stå det eieren har satt for hånd', async () => {
    await sendFolk([{ eksternId: 'per', navn: 'Per', nivå: 'felt' }])
    const per = (await liste()).folk[0]
    const eier = await somSuperadmin()
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, {
      lenkenivå: 'innsyn',
      folk: [{ brukerId: per.brukerId, nivå: 'løypelegger' }],
    })

    // Neste sending sier felt igjen, og til og med at han er ute.
    await sendFolk([{ eksternId: 'per', navn: 'Per', nivå: 'felt' }])
    await sendFolk([])
    expect(await liste()).toMatchObject({
      lenkenivå: 'innsyn',
      folk: [{ navn: 'Per', nivå: 'løypelegger' }],
    })
  })

  it('tar over den som kom inn med delelenka', async () => {
    await be(tjeneste, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'felt' })
    const per = await somBruker('per')
    expect((await be(per, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('felt')

    await sendFolk([{ eksternId: 'per', navn: 'Per', nivå: 'innsyn' }])
    expect((await be(per, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('innsyn')
  })

  it('er bare for tjenesten, ikke for en eier som er logget inn', async () => {
    const admin = await somBruker('admin')
    const svar = await be(admin, 'PUT', STI, { kilde: 'prøve', folk: [] })
    expect(svar.status).toBe(403)
  })

  it('avviser en liste den ikke kan lese, uten å endre noe', async () => {
    await sendFolk([{ eksternId: 'per', navn: 'Per', nivå: 'felt' }])
    for (const kropp of [
      { folk: [] },
      { kilde: 'prøve' },
      { kilde: 'prøve', folk: [{ eksternId: 'kari', navn: 'Kari', nivå: 'ingen' }] },
      { kilde: 'prøve', folk: [{ eksternId: 'a b', navn: 'Kari', nivå: 'felt' }] },
      { kilde: 'prøve', folk: [{ eksternId: 'kari', navn: ' ', nivå: 'felt' }] },
    ]) {
      expect((await be(tjeneste, 'PUT', STI, kropp)).status).toBe(400)
    }
    expect((await liste()).folk).toHaveLength(1)
  })
})

describe('arrangementene følger brukeren', () => {
  const klubben = () =>
    new Medlemsliste('prøve', () =>
      Promise.resolve([
        { eksternId: 'ola', navn: 'Ola Nordmann' },
        { eksternId: 'kari', navn: 'Kari Nordmann' },
        { eksternId: 'åse', navn: 'Åse Bakken' },
      ]),
    )

  it('lister arrangementene brukeren har tilgang til, ikke andres', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    const per = await somBruker('per')
    expect((await lagArrangement(kari)).status).toBe(201)

    const mine = await be(kari, 'GET', '/api/mine-arrangementer')
    expect(mine.body).toEqual({
      styrt: true,
      arrangementer: [
        expect.objectContaining({
          id: EVENT_ID,
          shareCode: KODE,
          title: 'Sommercup',
          nivå: 'eier',
          delt: true,
        }),
      ],
    })
    expect((await be(per, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])

    // Med delelenka kommer det i lista til per også.
    await be(per, 'GET', `/api/events/${KODE}/tilgang`)
    const hans = await be(per, 'GET', '/api/mine-arrangementer')
    expect(hans.body.arrangementer).toEqual([expect.objectContaining({ nivå: 'felt' })])
  })

  it('teller utsettingen i arrangementene i lista', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    await lagArrangement(kari)
    // Uten poster er det ingenting å telle.
    expect((await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0].status).toBe(
      undefined,
    )

    expect((await be(kari, 'PUT', `/api/events/${KODE}`, { controlCount: 4 })).status).toBe(200)
    await be(kari, 'POST', `/api/events/${KODE}/status`, [
      { controlId: 'a', state: 'utsatt', at: '2026-07-01T09:00:00.000Z' },
      { controlId: 'b', state: 'innhentet', at: '2026-07-01T09:00:00.000Z' },
      { controlId: 'c', state: 'problem', førProblem: 'utsatt', at: '2026-07-01T09:00:00.000Z' },
    ])
    const svar = await be(kari, 'GET', '/api/mine-arrangementer')
    expect(svar.body.arrangementer[0].status).toEqual({
      total: 4,
      utsatt: 2,
      ute: 2,
      innhentet: 1,
      problem: 1,
      medInnhenting: true,
    })

    // Med en løypeversjon telles bare postene i den: statuser for poster som
    // er tatt ut av løypefila, ligger igjen og skal ikke telle.
    const rev = {
      ...løype,
      event: { controls: [{ id: 'a' }, { id: 'b' }] },
    }
    expect((await be(kari, 'POST', `/api/events/${KODE}/revisions`, rev)).status).toBe(201)
    expect(
      (await be(kari, 'PUT', `/api/events/${KODE}`, { courseRevId: løype.id })).status,
    ).toBe(200)
    const etter = await be(kari, 'GET', '/api/mine-arrangementer')
    expect(etter.body.arrangementer[0].status).toMatchObject({
      total: 2,
      utsatt: 2,
      ute: 1,
      problem: 0,
    })
  })

  it('viser en administrator alt på serveren, men bare i superadmin-modus', async () => {
    // Et arrangement fra tida med felles passord: ingen eier, ingen i lista.
    await start((portvakt) => [passordmåte(portvakt), prøvemåte], false)
    const inn = await be({}, 'POST', '/api/logg-inn', { måte: 'passord', passord: PASSORD })
    expect((await lagArrangement({ cookie: inn.kapsel! })).status).toBe(201)
    // Og ett en annen bruker har lagret uten å dele.
    const kari = await somBruker('kari')
    await be(kari, 'POST', '/api/events', {
      id: '22222222-2222-4222-8222-222222222222',
      shareCode: 'WXYZ-WXYZ',
      title: 'Karis utkast',
      eventDate: '2026-08-01',
      privat: true,
    })

    // Til vanlig ser administratoren bare sitt eget, som alle andre.
    const admin = await somBruker('admin')
    expect((await be(admin, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])

    await be(admin, 'POST', '/api/superadmin', { på: true })
    const svar = await be(admin, 'GET', '/api/mine-arrangementer')
    expect(svar.body.arrangementer).toHaveLength(2)
    expect(svar.body.arrangementer).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: EVENT_ID, nivå: 'eier', delt: true }),
        expect.objectContaining({ title: 'Karis utkast', nivå: 'eier', delt: false }),
      ]),
    )
    // Et vanlig medlem ser det fortsatt ikke før hen har fått lenka.
    const per = await somBruker('per')
    expect((await be(per, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])
  })

  it('gir det felles passordet en tom liste', async () => {
    await start((portvakt) => [passordmåte(portvakt)], false)
    const inn = await be({}, 'POST', '/api/logg-inn', { passord: PASSORD })
    const svar = await be({ cookie: inn.kapsel! }, 'GET', '/api/mine-arrangementer')
    expect(svar.body).toEqual({ styrt: false, arrangementer: [] })
  })

  it('lagrer et arrangement uten å dele det: nøkkelen slipper ingen inn', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    const per = await somBruker('per')
    const laget = await be(kari, 'POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'Sommercup',
      eventDate: '2026-07-01',
      privat: true,
    })
    expect(laget.status).toBe(201)

    expect((await be(kari, 'GET', `/api/events/${KODE}`)).status).toBe(200)
    expect((await be(per, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    const mine = await be(kari, 'GET', '/api/mine-arrangementer')
    expect(mine.body.arrangementer).toEqual([expect.objectContaining({ delt: false })])

    // Åpner eieren nøkkelen, er det delt.
    await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'felt' })
    expect((await be(per, 'GET', `/api/events/${KODE}`)).status).toBe(200)
  })

  it('søker i medlemslista, og gir et medlem tilgang før hen har vært innom', async () => {
    await start(() => [prøvemåte], true, klubben())
    const kari = await somBruker('kari')
    await be(kari, 'POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'Sommercup',
      eventDate: '2026-07-01',
      privat: true,
    })

    const søk = await be(kari, 'GET', `/api/medlemmer?q=${encodeURIComponent('nord')}`)
    expect(søk.body).toEqual({
      tilgjengelig: true,
      medlemmer: [
        { eksternId: 'kari', navn: 'Kari Nordmann' },
        { eksternId: 'ola', navn: 'Ola Nordmann' },
      ],
    })
    expect((await be(kari, 'GET', `/api/medlemmer?q=${encodeURIComponent('ås')}`)).body.medlemmer)
      .toEqual([{ eksternId: 'åse', navn: 'Åse Bakken' }])

    const gitt = await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, {
      folk: [{ eksternId: 'ola', navn: 'Noe annet', nivå: 'løypelegger' }],
    })
    expect(gitt.status).toBe(200)
    expect(gitt.body.folk).toContainEqual({
      brukerId: expect.any(String),
      navn: 'Ola Nordmann',
      nivå: 'løypelegger',
    })

    // Første innlogging finner tilgangen som står klar.
    const ola = await somBruker('ola')
    expect((await be(ola, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('løypelegger')
    expect((await be(ola, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([
      expect.objectContaining({ id: EVENT_ID, nivå: 'løypelegger', delt: false }),
    ])
  })

  it('avviser en som ikke står i medlemslista', async () => {
    await start(() => [prøvemåte], true, klubben())
    const kari = await somBruker('kari')
    await lagArrangement(kari)
    const svar = await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, {
      folk: [{ eksternId: 'fremmed', nivå: 'felt' }],
    })
    expect(svar.status).toBe(400)
  })

  it('sier fra når det ikke finnes noen medlemsliste', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    expect((await be(kari, 'GET', '/api/medlemmer?q=ola')).body).toEqual({
      tilgjengelig: false,
      medlemmer: [],
    })
  })
})

describe('oppsettet fra miljøet', () => {
  beforeEach(async () => {
    await start(() => [prøvemåte])
  })

  it('gir passord når ingenting er valgt, og stanser på en ukjent måte', () => {
    expect(lesMåtenavn(undefined)).toEqual(['passord'])
    expect(lesMåtenavn(' Eventor, passord ')).toEqual(['eventor', 'passord'])
    expect(() => lesMåtenavn('eventor,bankid')).toThrow(/bankid/)
  })

  it('krever nøkkel og klubb for Eventor, og har rolletype 2 som administrator', () => {
    expect(() => lesEventorOppsett({})).toThrow(/EVENTOR_API_KEY/)
    expect(
      lesEventorOppsett({ EVENTOR_API_KEY: 'n', EVENTOR_ORGANISATION_ID: '189', EVENTOR_URL: 'https://e.test/' }),
    ).toEqual({
      nøkkel: 'n',
      organisasjonId: '189',
      adminRoller: ['2'],
      adminPersoner: [],
      url: 'https://e.test',
    })
  })
})

describe('kartarkivet', () => {
  /** En OCAD-fil, så langt serveren bryr seg: bare bytene. */
  const OCAD = new Uint8Array([0xad, 0x0c, 0x12, 0x00, 1, 2, 3, 4])
  /** Et kart på et par kilometer ved Kolsås. */
  const OMRISS = [
    [10.48, 59.91],
    [10.52, 59.91],
    [10.52, 59.93],
    [10.48, 59.93],
  ]
  const medOmriss = (q: string, omriss: unknown = OMRISS) =>
    `${q}&omriss=${encodeURIComponent(JSON.stringify(omriss))}`

  const lastOpp = async (hoder: Hoder, spørring: string, metode = 'POST', sti = '/api/kartarkiv') => {
    const svar = await fetch(`${base}${sti}?${spørring}`, {
      method: metode,
      headers: { ...hoder, 'Content-Type': 'application/octet-stream' },
      body: new Blob([OCAD]),
    })
    return { status: svar.status, body: await svar.json() }
  }

  it('er bare for administratorene til kartet settes til alle innloggede', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')

    expect((await lastOpp(medlem, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).status).toBe(403)

    const lagt = await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=..%2Fkolsas.ocd'))
    expect(lagt.status).toBe(201)
    expect(lagt.body).toMatchObject({
      navn: 'Kolsås',
      filnavn: 'kolsas.ocd',
      synlig: 'admin',
      omriss: OMRISS,
    })
    const id = lagt.body.id as string

    const adminliste = await be(admin, 'GET', '/api/kartarkiv')
    expect(adminliste.body.kanStyre).toBe(true)
    expect(adminliste.body.kart.map((k: { id: string }) => k.id)).toEqual([id])

    const medlemsliste = await be(medlem, 'GET', '/api/kartarkiv')
    expect(medlemsliste.body).toEqual({ kart: [], kanStyre: false })
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })).status).toBe(404)

    const fil = await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: admin })
    expect(fil.status).toBe(200)
    expect(new Uint8Array(await fil.arrayBuffer())).toEqual(OCAD)

    expect((await be(medlem, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'alle' })).status).toBe(403)
    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'alle' })).status).toBe(200)
    expect((await be(medlem, 'GET', '/api/kartarkiv')).body.kart).toHaveLength(1)
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })).status).toBe(200)

    expect((await be(medlem, 'DELETE', `/api/kartarkiv/${id}`)).status).toBe(403)
    expect((await be(admin, 'DELETE', `/api/kartarkiv/${id}`)).body.kart).toEqual([])
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: admin })).status).toBe(404)
  })

  it('tar bare inn kart som er georeferert', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const uten = await lastOpp(admin, 'navn=Kolsås&filnavn=kolsas.ocd')
    expect(uten.status).toBe(400)
    expect(uten.body.code).toBe('ikke-georeferert')
    // Over hele Sør-Norge: feil sone eller feil målestokk.
    const forStort = await lastOpp(
      admin,
      medOmriss('navn=Kolsås&filnavn=kolsas.ocd', [
        [5, 58],
        [12, 58],
        [12, 63],
        [5, 63],
      ]),
    )
    expect(forStort.status).toBe(400)
    expect((await be(admin, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
  })

  it('endrer navn, filnavn og kartopplysninger, og bytter fila', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const id = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).body.id

    const endret = await be(admin, 'PUT', `/api/kartarkiv/${id}`, {
      navn: 'Kolsås sør',
      filnavn: 'kolsas-sor',
      kartinfo: { navn: 'Kolsås', ekvidistanse: '5', karteier: 'HOK' },
    })
    expect(endret.status).toBe(200)
    expect(endret.body.kart[0]).toMatchObject({
      navn: 'Kolsås sør',
      // Etternavnet beholdes når det nye navnet mangler et.
      filnavn: 'kolsas-sor.ocd',
      kartinfo: { navn: 'Kolsås', ekvidistanse: '5', karteier: 'HOK' },
    })

    const nyttOmriss = OMRISS.map(([lon, lat]) => [lon + 0.01, lat])
    const byttet = await lastOpp(
      admin,
      medOmriss('filnavn=kolsas-2026.ocd', nyttOmriss),
      'PUT',
      `/api/kartarkiv/${id}/fil`,
    )
    expect(byttet.status).toBe(200)
    expect(byttet.body.kart[0]).toMatchObject({ filnavn: 'kolsas-2026.ocd', omriss: nyttOmriss })
  })

  it('gir klubbens fargeoppsett til alle innloggede, og knytter dem til kart', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    const oppsett = {
      navn: 'Klubbhuset',
      beskrivelse: 'HP-skriveren',
      justering: { '3': { styrke: 0.6 } },
      fargenavn: { '3': 'Gul' },
    }

    expect((await be(medlem, 'POST', '/api/klubbfarger', oppsett)).status).toBe(403)
    expect((await be(admin, 'POST', '/api/klubbfarger', { navn: 'Tomt', justering: {} })).status).toBe(400)
    const lagret = await be(admin, 'POST', '/api/klubbfarger', oppsett)
    expect(lagret.status).toBe(201)
    const fid = lagret.body.id as string
    expect(lagret.body.kanStyre).toBe(true)

    const sett = await be(medlem, 'GET', '/api/klubbfarger')
    expect(sett.body.kanStyre).toBe(false)
    expect(sett.body.oppsett).toMatchObject([{ id: fid, ...oppsett, kart: [] }])

    // Anbefalt for et kart: settes fra kartarkivet, og står på oppsettet.
    const kid = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).body.id as string
    const anbefalt = await be(admin, 'PUT', `/api/kartarkiv/${kid}`, { fargeoppsett: [fid, 'ukjent'] })
    expect(anbefalt.body.kart[0].fargeoppsett).toEqual([fid])
    expect((await be(admin, 'GET', '/api/klubbfarger')).body.oppsett[0].kart).toEqual([kid])

    expect((await be(medlem, 'PUT', `/api/klubbfarger/${fid}`, { navn: 'Mitt' })).status).toBe(403)
    const endret = await be(admin, 'PUT', `/api/klubbfarger/${fid}`, { navn: 'Klubbhuset 2' })
    expect(endret.body.oppsett[0]).toMatchObject({ navn: 'Klubbhuset 2', kart: [kid] })

    // Et kart som tas ut av arkivet, tas ut av oppsettene.
    await be(admin, 'DELETE', `/api/kartarkiv/${kid}`)
    expect((await be(admin, 'GET', '/api/klubbfarger')).body.oppsett[0].kart).toEqual([])

    expect((await be(medlem, 'DELETE', `/api/klubbfarger/${fid}`)).status).toBe(403)
    expect((await be(admin, 'DELETE', `/api/klubbfarger/${fid}`)).body.oppsett).toEqual([])
    expect((await be(admin, 'DELETE', `/api/klubbfarger/${fid}`)).status).toBe(404)
  })

  it('gir klubbens logoer til alle innloggede, og lar administratoren styre dem', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    const logo = { navn: 'Banken', slag: 'sponsor', format: 'png', data: 'iVBORw0KGgo=', forhold: 0.5 }

    expect((await be(medlem, 'POST', '/api/klubblogoer', logo)).status).toBe(403)
    expect((await be(admin, 'POST', '/api/klubblogoer', { ...logo, data: '' })).status).toBe(400)
    expect((await be(admin, 'POST', '/api/klubblogoer', { ...logo, slag: 'ukjent' })).status).toBe(400)
    const lagret = await be(admin, 'POST', '/api/klubblogoer', logo)
    expect(lagret.status).toBe(201)
    const id = lagret.body.id as string
    expect(lagret.body.kanStyre).toBe(true)

    const sett = await be(medlem, 'GET', '/api/klubblogoer')
    expect(sett.body.kanStyre).toBe(false)
    expect(sett.body.logoer).toMatchObject([{ id, ...logo }])

    expect((await be(medlem, 'PUT', `/api/klubblogoer/${id}`, { navn: 'Mitt' })).status).toBe(403)
    const endret = await be(admin, 'PUT', `/api/klubblogoer/${id}`, { navn: 'Sparebanken', slag: 'klubb' })
    expect(endret.body.logoer[0]).toMatchObject({ navn: 'Sparebanken', slag: 'klubb', data: logo.data })

    expect((await be(medlem, 'DELETE', `/api/klubblogoer/${id}`)).status).toBe(403)
    expect((await be(admin, 'DELETE', `/api/klubblogoer/${id}`)).body.logoer).toEqual([])
    expect((await be(admin, 'DELETE', `/api/klubblogoer/${id}`)).status).toBe(404)
  })

  it('tar kartopplysningene med ved opplastingen', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const info = encodeURIComponent(
      JSON.stringify({
        karteier: 'Bækkelagets SK',
        ekvidistanse: '5',
        arbeid: [{ type: 'synfaring', person: 'Ola Nordmann' }],
        arbeidPåArket: true,
      }),
    )
    const lagt = await lastOpp(admin, medOmriss(`navn=Kolsås&filnavn=kolsas.ocd&kartinfo=${info}`))
    expect(lagt.status).toBe(201)
    expect(lagt.body.kartinfo).toMatchObject({ karteier: 'Bækkelagets SK', ekvidistanse: '5' })
    // Om arbeidet trykkes på arket, velger hvert løp selv.
    expect(lagt.body.kartinfo.arbeidPåArket).toBeUndefined()

    const ødelagt = await lastOpp(admin, medOmriss('navn=Kolsås&kartinfo=%7Bikke'))
    expect(ødelagt.status).toBe(400)
    const liste = await be(admin, 'GET', '/api/kartarkiv')
    expect(liste.body.kart).toHaveLength(1)
  })

  it('tar vare på utsnitt, bruksavtale og merknader', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const stor = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).body.id as string
    const lite = await lastOpp(
      admin,
      medOmriss(`navn=Kolsås nord&filnavn=nord.ocd&utsnittAv=${stor}&bruksavtale=1`),
    )
    expect(lite.status).toBe(201)
    expect(lite.body).toMatchObject({ utsnittAv: stor, bruksavtale: true, merknader: '' })
    const id = lite.body.id as string

    expect((await lastOpp(admin, medOmriss('navn=X&utsnittAv=finnes-ikke'))).status).toBe(400)
    // Ikke av seg selv, og ikke i ring.
    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { utsnittAv: id })).status).toBe(400)
    expect((await be(admin, 'PUT', `/api/kartarkiv/${stor}`, { utsnittAv: id })).status).toBe(400)

    const endret = await be(admin, 'PUT', `/api/kartarkiv/${id}`, {
      merknader: '  Avtale med Fossum IF til 2027.\nKontakt: Kari  ',
      bruksavtale: false,
    })
    expect(endret.status).toBe(200)
    expect(endret.body.kart.find((k: { id: string }) => k.id === id)).toMatchObject({
      merknader: 'Avtale med Fossum IF til 2027.\nKontakt: Kari',
      bruksavtale: false,
      utsnittAv: stor,
    })

    // Tas det store kartet ut, står utsnittet videre for seg.
    expect((await be(admin, 'DELETE', `/api/kartarkiv/${stor}`)).status).toBe(200)
    const liste = await be(admin, 'GET', '/api/kartarkiv')
    expect(liste.body.kart).toHaveLength(1)
    expect(liste.body.kart[0]).toMatchObject({ id, utsnittAv: null })
  })

  it('tar vare på normen og målestokken', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const lagt = await lastOpp(
      admin,
      medOmriss('navn=Sentrum&filnavn=sentrum.ocd&norm=issprom2019&malestokk=4000'),
    )
    expect(lagt.status).toBe(201)
    expect(lagt.body).toMatchObject({ norm: 'issprom2019', målestokk: 4000, normAnnet: '' })
    const id = lagt.body.id as string

    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { norm: 'isom1990' })).status).toBe(400)
    const annet = await be(admin, 'PUT', `/api/kartarkiv/${id}`, {
      norm: 'annet',
      normAnnet: '  Skolekart ',
    })
    expect(annet.body.kart[0]).toMatchObject({ norm: 'annet', normAnnet: 'Skolekart' })
    const ukjent = await be(admin, 'PUT', `/api/kartarkiv/${id}`, { norm: null })
    expect(ukjent.body.kart[0]).toMatchObject({ norm: null })
  })

  it('er stengt for den som ikke er logget inn', async () => {
    await start(() => [prøvemåte])
    expect((await be({}, 'GET', '/api/kartarkiv')).status).toBe(401)
  })
})
