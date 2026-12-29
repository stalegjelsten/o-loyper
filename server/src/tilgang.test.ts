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
import { byggRuter, type Oppsett } from './api.ts'
import { Engangsløypelager } from './engangsloyper.ts'
import { Portvakt } from './auth.ts'
import { Brukerlager, SUPERADMIN_LEVETID_MS } from './brukere.ts'
import {
  type Innloggingsmåte,
  lesEventorOppsett,
  lesMåtenavn,
  passordmåte,
} from './innloggingsmater.ts'
import { Klokkeløplager } from './klokkelop.ts'
import { Eiendomshenter } from './eiendommer.ts'
import { GML } from '../../src/test/grunneiere.ts'
import { fraBase64, kodKlokkebit, pakkUtPuls } from '../../src/lib/lopsspor.ts'
import { lesGpx } from '../../src/lib/sporfil.ts'
import { lagJpeg } from '../../src/test/jpeg.ts'
import { Medlemsliste } from './medlemmer.ts'
import { tilKartarkiveksport } from './ruter/arkivkart.ts'
import { Store } from './store.ts'

const KODE = 'ABCD-EFGH'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const PASSORD = 'et-passord-til-testene'
const TJENESTE = 'en-lang-nok-tjenestenokkel-til-testene'

/** Det arrangørsystemet har fått beskjed om: hendelsen og arrangementet. */
let arrangementsvarsler: [string, string][] = []

let mappe: string
let store: Store
let server: Server
let base: string

/**
 * En innloggingsmåte for testene: brukernavnet er personen, «admin» er
 * administrator og «sjef» superadministrator. Står i stedet for Eventor, som testene ikke skal ringe.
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
              rolle:
                svar.brukernavn === 'sjef'
                  ? ('superadmin' as const)
                  : svar.brukernavn === 'admin'
                    ? ('admin' as const)
                    : ('medlem' as const),
            },
          }
        : { slag: 'avvist' as const, status: 401, melding: 'Feil.', kode: 'feil-passord' },
    ),
}

async function start(
  måter: (portvakt: Portvakt) => Innloggingsmåte[],
  bareSignering = true,
  medlemmer?: Medlemsliste,
  eiendommer?: Eiendomshenter,
  ekstra: Oppsett = {},
) {
  const portvakt = new Portvakt(PASSORD, { bareSignering })
  const adgang = new Adgang(portvakt, new Brukerlager(store.db, { nå: () => Date.now() + framover }), {
    måter: måter(portvakt),
    tjenestenøkkel: TJENESTE,
  })
  arrangementsvarsler = []
  const ruter = byggRuter(store, portvakt, {
    adgang,
    medlemmer,
    eiendommer,
    varsleArrangement: (hendelse, eventId) => arrangementsvarsler.push([hendelse, eventId]),
    ...ekstra,
  })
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

/** Logger inn som superadministrator og slår på superadmin-modus i økta. */
async function somSuperadmin(): Promise<Hoder> {
  const admin = await somBruker('sjef')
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

  it('lar en superadministrator være som alle andre til superadmin-modus er slått på', async () => {
    const admin = await somBruker('sjef')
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

  it('nekter andre enn en superadministrator superadmin-modus', async () => {
    const svar = await be(per, 'POST', '/api/superadmin', { på: true })
    expect(svar.status).toBe(403)
    expect(svar.body.code).toBe('ikke-superadmin')
    // Heller ikke en administrator: hen skal ikke se løypene i andres løp.
    const admin = await somBruker('admin')
    expect((await be(admin, 'POST', '/api/superadmin', { på: true })).status).toBe(403)
    expect((await be(admin, 'GET', '/api/okt')).body.superadmin).toEqual({ kan: false, til: null })
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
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

  it('gir nivået fra tjenesten uansett rolle, og slipper ikke en administrator inn uten', async () => {
    await sendFolk([{ eksternId: 'kari', navn: 'Kari Nordmann', nivå: 'løypelegger' }])

    // En administrator som ikke står i lista fra tjenesten, ser ikke løypene.
    const admin = await somBruker('admin')
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'GET', '/api/arrangementer')).body.arrangementer[0]).toMatchObject({
      nivå: null,
      folk: [expect.objectContaining({ navn: 'Kari Nordmann', nivå: 'løypelegger' })],
    })

    // Kari gjøres til administrator før hun har logget inn: nivået i løpet er
    // fortsatt det tjenesten ga, og rollen står klar ved innloggingen.
    const kariId = (await liste()).folk[0]!.brukerId
    expect((await be(admin, 'PUT', `/api/brukere/${kariId}`, { rolle: 'admin' })).status).toBe(200)
    const kari = await somBruker('kari')
    expect((await be(kari, 'GET', '/api/okt')).body.bruker).toMatchObject({ id: kariId, rolle: 'admin' })
    expect((await be(kari, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('løypelegger')

    // Og en som er administrator, får nivået tjenesten gir, som alle andre.
    await sendFolk([
      { eksternId: 'kari', navn: 'Kari Nordmann', nivå: 'løypelegger' },
      { eksternId: 'admin', navn: 'admin', nivå: 'felt' },
    ])
    expect((await be(admin, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('felt')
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

  it('merker treningene i lista etter trinnoppsettet laget deler', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    await lagArrangement(kari)
    expect((await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0].trening).toBe(
      undefined,
    )
    const satt = await be(kari, 'PUT', `/api/events/${KODE}`, {
      trinnoppsett: { steg: ['planlagt', 'utsatt', 'innhentet'], kontrollAvAnnen: [] },
    })
    expect(satt.status).toBe(200)
    expect((await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0].trening).toBe(
      true,
    )
  })

  it('tar med serien i lista', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    await lagArrangement(kari)
    expect((await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0].serie).toBe(
      undefined,
    )
    await be(kari, 'PUT', `/api/events/${KODE}`, { serie: 'KM-helga' })
    expect((await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0].serie).toBe(
      'KM-helga',
    )
  })

  it('husker når navnet eller datoen ble endret, og bare da', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    await lagArrangement(kari)
    const iLista = async () =>
      (await be(kari, 'GET', '/api/mine-arrangementer')).body.arrangementer[0]
    const { title, eventDate } = (await be(kari, 'GET', `/api/events/${KODE}`)).body

    // Det samme navnet om igjen, og andre felt, er ikke et navnebytte.
    const likt = await be(kari, 'PUT', `/api/events/${KODE}`, { title, eventDate, serie: 'KM' })
    expect(likt.body.navnEndret).toBeNull()
    expect((await iLista()).navnEndret).toBeUndefined()

    const byttet = await be(kari, 'PUT', `/api/events/${KODE}`, { title: 'Nytt navn' })
    expect(byttet.body.navnEndret).toEqual(expect.any(String))
    expect(await iLista()).toMatchObject({
      title: 'Nytt navn',
      navnEndret: byttet.body.navnEndret,
    })
    // Et annet felt etterpå lar tidspunktet stå.
    const etter = await be(kari, 'PUT', `/api/events/${KODE}`, { serie: 'NM' })
    expect(etter.body.navnEndret).toBe(byttet.body.navnEndret)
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

  it('viser en superadministrator alt på serveren, men bare i superadmin-modus', async () => {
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

    // Til vanlig ser superadministratoren bare sitt eget, som alle andre.
    const admin = await somBruker('sjef')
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

  it('sier til eieren at løpet er privat, til noen andre slipper inn', async () => {
    await start(() => [prøvemåte], true, klubben())
    const kari = await somBruker('kari')
    await be(kari, 'POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'Sommercup',
      eventDate: '2026-07-01',
      privat: true,
    })
    const privat = async () => (await be(kari, 'GET', `/api/events/${KODE}/tilgang`)).body.privat
    expect(await privat()).toBe(true)

    // En lenke til enkelte løyper slipper noen inn, også når nøkkelen ikke gjør det.
    const lenke = await be(kari, 'POST', `/api/events/${KODE}/gjestelenker`, {
      navn: 'Løypekontroll',
      modus: 'visning',
      løyper: [{ id: 'l1', navn: 'A' }],
    })
    expect(lenke.status).toBe(201)
    expect(await privat()).toBeUndefined()
    await be(kari, 'DELETE', `/api/events/${KODE}/gjestelenker/${lenke.body.id}`)
    expect(await privat()).toBe(true)

    await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'felt' })
    expect(await privat()).toBeUndefined()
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

describe('roller på tjenesten', () => {
  const idTil = async (hoder: Hoder) => (await be(hoder, 'GET', '/api/okt')).body.bruker.id as string

  it('lar en administrator utnevne administratorer, og rollen står etter ny innlogging', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const kari = await somBruker('kari')
    const kariId = await idTil(kari)

    expect((await be(kari, 'GET', '/api/brukere')).status).toBe(403)
    expect((await be(kari, 'PUT', `/api/brukere/${kariId}`, { rolle: 'admin' })).status).toBe(403)

    const liste = await be(admin, 'PUT', `/api/brukere/${kariId}`, { rolle: 'admin' })
    expect(liste.status).toBe(200)
    expect(liste.body.brukere.find((b: any) => b.id === kariId)).toMatchObject({
      rolle: 'admin',
      fraKilde: 'medlem',
      kilde: 'prøve',
    })
    // Innloggingen sier fortsatt «medlem», men det som er gitt her, står.
    const kariIgjen = await somBruker('kari')
    expect((await be(kariIgjen, 'GET', '/api/okt')).body.bruker).toMatchObject({
      rolle: 'admin',
      kartarkiv: true,
    })
    expect((await be(kariIgjen, 'GET', '/api/brukere')).status).toBe(200)

    // Og kan tas bort igjen.
    await be(admin, 'PUT', `/api/brukere/${kariId}`, { rolle: 'medlem' })
    expect((await be(kariIgjen, 'GET', '/api/okt')).body.bruker.rolle).toBe('medlem')
    expect((await be(kariIgjen, 'GET', '/api/brukere')).status).toBe(403)
  })

  it('lar ingen røre superadministratoren eller rollen innloggingen gir', async () => {
    await start(() => [prøvemåte])
    const sjef = await somBruker('sjef')
    const admin = await somBruker('admin')
    const sjefId = await idTil(sjef)
    const adminId = await idTil(admin)

    expect((await be(sjef, 'GET', '/api/okt')).body.bruker).toMatchObject({
      rolle: 'superadmin',
      kartarkiv: true,
    })
    for (const endring of [{ rolle: 'medlem' }, { rolle: 'admin' }, { kartarkiv: false }]) {
      const svar = await be(admin, 'PUT', `/api/brukere/${sjefId}`, endring)
      expect(svar.status).toBe(403)
      expect(svar.body.code).toBe('superadmin')
    }
    expect((await be(admin, 'PUT', `/api/brukere/${adminId}`, { rolle: 'superadmin' })).status).toBe(400)
    // Den som er administrator gjennom innloggingen, kan ikke settes ned her.
    const ned = await be(sjef, 'PUT', `/api/brukere/${adminId}`, { rolle: 'medlem' })
    expect(ned.status).toBe(409)
    expect(ned.body.code).toBe('rolle-fra-kilde')
    expect((await be(sjef, 'GET', '/api/okt')).body.bruker.rolle).toBe('superadmin')
  })

  it('legger inn et medlem før første innlogging, så det som gis, står klart', async () => {
    const medlemmer = new Medlemsliste('prøve', () =>
      Promise.resolve([{ eksternId: 'nora', navn: 'Nora Ny' }]),
    )
    await start(() => [prøvemåte], true, medlemmer)
    const admin = await somBruker('admin')

    expect((await be(admin, 'POST', '/api/brukere', { eksternId: 'ukjent' })).status).toBe(400)
    const liste = await be(admin, 'POST', '/api/brukere', { eksternId: 'nora' })
    expect(liste.status).toBe(201)
    expect(liste.body.medlemsliste).toBe(true)
    const nora = liste.body.brukere.find((b: any) => b.navn === 'Nora Ny')
    expect(nora).toMatchObject({ rolle: 'medlem', kartarkiv: false, sistInne: null })
    await be(admin, 'PUT', `/api/brukere/${nora.id}`, { kartarkiv: true })

    const inne = await somBruker('nora')
    expect((await be(inne, 'GET', '/api/okt')).body.bruker).toMatchObject({
      id: nora.id,
      rolle: 'medlem',
      kartarkiv: true,
    })
  })
})

describe('administratorene og arrangementene', () => {
  let eier: Hoder
  let admin: Hoder

  beforeEach(async () => {
    await start(() => [prøvemåte])
    eier = await somBruker('eier')
    expect((await lagArrangement(eier)).status).toBe(201)
    await be(eier, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })
    admin = await somBruker('admin')
  })

  it('viser at arrangementet finnes og hvem som har tilgang, men ikke innholdet', async () => {
    expect((await be(eier, 'GET', '/api/arrangementer')).status).toBe(403)

    const svar = await be(admin, 'GET', '/api/arrangementer')
    expect(svar.status).toBe(200)
    expect(svar.body.arrangementer).toEqual([
      expect.objectContaining({
        id: EVENT_ID,
        title: 'Sommercup',
        nivå: null,
        bedt: false,
        folk: [expect.objectContaining({ navn: 'eier', nivå: 'eier' })],
      }),
    ])
    // Nøkkelen kunne sluppet hen inn gjennom delelenka, og er aldri med.
    expect(JSON.stringify(svar.body)).not.toContain(KODE)
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])
  })

  it('lar administratoren be om tilgang, og eieren svare', async () => {
    const bedt = await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/foresporsel`, {
      melding: 'Skal sjekke bakgrunnskartet',
    })
    expect(bedt.status).toBe(201)
    expect(bedt.body.arrangementer[0].bedt).toBe(true)
    // Å be er ikke å få.
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(eier, 'POST', `/api/arrangementer/${EVENT_ID}/foresporsel`, {})).status).toBe(403)

    const hosEier = await be(eier, 'GET', '/api/tilgangsforesporsler')
    expect(hosEier.body.forespørsler).toEqual([
      expect.objectContaining({
        shareCode: KODE,
        title: 'Sommercup',
        navn: 'admin',
        melding: 'Skal sjekke bakgrunnskartet',
      }),
    ])
    // Andre får ikke spørsmålet, og kan ikke svare på det.
    expect((await be(admin, 'GET', '/api/tilgangsforesporsler')).body.forespørsler).toEqual([])
    const { brukerId } = hosEier.body.forespørsler[0]
    const sti = `/api/events/${KODE}/tilgangsforesporsler/${brukerId}`
    expect((await be(admin, 'POST', sti, { nivå: 'eier' })).status).toBe(403)

    const gitt = await be(eier, 'POST', sti, { nivå: 'innsyn' })
    expect(gitt.status).toBe(200)
    expect(gitt.body.forespørsler).toEqual([])
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(200)
    expect((await be(admin, 'GET', '/api/arrangementer')).body.arrangementer[0]).toMatchObject({
      nivå: 'innsyn',
      bedt: false,
    })
    // Den som alt er inne, har ingenting å be om.
    expect(
      (await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/foresporsel`, {})).body.code,
    ).toBe('har-tilgang')
    expect((await be(eier, 'POST', sti, { nivå: 'innsyn' })).status).toBe(404)
  })

  it('slipper ikke administratoren inn når eieren avslår', async () => {
    await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/foresporsel`, {})
    const { brukerId } = (await be(eier, 'GET', '/api/tilgangsforesporsler')).body.forespørsler[0]
    const avslått = await be(eier, 'POST', `/api/events/${KODE}/tilgangsforesporsler/${brukerId}`, {})
    expect(avslått.body.forespørsler).toEqual([])
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'GET', '/api/arrangementer')).body.arrangementer[0].bedt).toBe(false)
  })

  it('legger et slettet arrangement i papirkurven, der det ikke finnes for noen', async () => {
    expect((await be(eier, 'POST', `/api/events/${KODE}/revisions`, løype)).status).toBeLessThan(300)
    store.skrivFil(løype.id, Buffer.from('løyper'))

    expect((await be(eier, 'DELETE', `/api/arrangementer/${EVENT_ID}`)).status).toBe(403)
    const svar = await be(admin, 'DELETE', `/api/arrangementer/${EVENT_ID}`)
    expect(svar.status).toBe(200)
    expect(svar.body.arrangementer).toEqual([])
    expect(svar.body.papirkurv).toEqual([
      expect.objectContaining({ id: EVENT_ID, title: 'Sommercup', slettetAv: 'admin' }),
    ])
    // Arrangørsystemet får beskjed, så koblingen der kan ryddes bort.
    expect(arrangementsvarsler).toEqual([['slettet', EVENT_ID]])

    // Borte for alle, også eieren, men ingenting er slettet ennå.
    expect((await be(eier, 'GET', `/api/events/${KODE}`)).status).toBe(404)
    expect((await be(eier, 'GET', `/api/events/${KODE}/tilgang`)).status).toBe(404)
    expect((await be(eier, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])
    expect((await be(eier, 'GET', '/api/tilgangsforesporsler')).body.forespørsler).toEqual([])
    expect(store.harFil(løype.id)).toBe(true)
    expect((await be(admin, 'DELETE', `/api/arrangementer/${EVENT_ID}`)).status).toBe(404)
    // En enhet som har løpet, kan ikke dele det på nytt over det som ligger der.
    const påNytt = await lagArrangement(eier)
    expect(påNytt.status).toBe(409)
    expect(påNytt.body.code).toBe('i-papirkurven')
  })

  it('lar eieren legge arrangementet i papirkurven', async () => {
    // Administratoren står ikke i tilgangslista, og kommer ikke til med denne ruta.
    expect((await be(admin, 'DELETE', `/api/events/${KODE}`)).status).toBe(403)
    const svar = await be(eier, 'DELETE', `/api/events/${KODE}`)
    expect(svar.status).toBe(200)
    expect(arrangementsvarsler).toEqual([['slettet', EVENT_ID]])
    expect((await be(eier, 'GET', `/api/events/${KODE}`)).status).toBe(404)
    expect((await be(eier, 'GET', '/api/mine-arrangementer')).body.arrangementer).toEqual([])
    expect((await be(eier, 'DELETE', `/api/events/${KODE}`)).status).toBe(404)
    expect((await be(admin, 'GET', '/api/arrangementer')).body.papirkurv).toEqual([
      expect.objectContaining({ id: EVENT_ID, slettetAv: 'eier' }),
    ])
    expect((await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/gjenopprett`)).status).toBe(200)
    expect((await be(eier, 'GET', `/api/events/${KODE}`)).status).toBe(200)
  })

  it('gjenoppretter arrangementet slik det var', async () => {
    expect((await be(eier, 'POST', `/api/events/${KODE}/revisions`, løype)).status).toBeLessThan(300)
    store.skrivFil(løype.id, Buffer.from('løyper'))
    await be(admin, 'DELETE', `/api/arrangementer/${EVENT_ID}`)

    const sti = `/api/arrangementer/${EVENT_ID}/gjenopprett`
    expect((await be(eier, 'POST', sti)).status).toBe(403)
    const svar = await be(admin, 'POST', sti)
    expect(svar.status).toBe(200)
    expect(svar.body.papirkurv).toEqual([])
    expect(svar.body.arrangementer).toEqual([
      expect.objectContaining({
        id: EVENT_ID,
        folk: [expect.objectContaining({ navn: 'eier', nivå: 'eier' })],
      }),
    ])
    expect(arrangementsvarsler).toEqual([
      ['slettet', EVENT_ID],
      ['gjenopprettet', EVENT_ID],
    ])

    expect((await be(eier, 'GET', `/api/events/${KODE}`)).status).toBe(200)
    expect((await be(eier, 'GET', `/api/events/${KODE}/tilgang`)).body.nivå).toBe('eier')
    expect(store.lesFil(løype.id)?.toString()).toBe('løyper')
    // Administratoren er fortsatt utenfor.
    expect((await be(admin, 'GET', `/api/events/${KODE}`)).status).toBe(403)
    expect((await be(admin, 'POST', sti)).status).toBe(404)
  })

  it('sletter for godt det som har ligget i papirkurven i 30 dager', async () => {
    expect((await be(eier, 'POST', `/api/events/${KODE}/revisions`, løype)).status).toBeLessThan(300)
    store.skrivFil(løype.id, Buffer.from('løyper'))
    await be(admin, 'DELETE', `/api/arrangementer/${EVENT_ID}`)
    const døgn = 24 * 60 * 60 * 1000

    expect(store.tømPapirkurven(Date.now() + 29 * døgn)).toBe(0)
    expect(store.harFil(løype.id)).toBe(true)
    expect(store.tømPapirkurven(Date.now() + 31 * døgn)).toBe(1)
    expect(store.harFil(løype.id)).toBe(false)
    expect(store.papirkurv()).toEqual([])
    expect((await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/gjenopprett`)).status).toBe(404)
    // Nå er id-en og nøkkelen ledige igjen.
    expect((await lagArrangement(eier)).status).toBe(201)
  })

  it('skjuler klokkeløpene i et arrangement som ligger i papirkurven', async () => {
    const klokkeløp = new Klokkeløplager(store.db)
    store.db
      .prepare(
        `insert into klokkelop (id, event_id, kode, tittel, radius, loyper, opprettet, utloper)
         values ('lop1', ?, '123456', 'Treningsløp', 20, '[]', 1, 9999999999999)`,
      )
      .run(EVENT_ID)
    expect(klokkeløp.alle()).toHaveLength(1)
    await be(admin, 'DELETE', `/api/arrangementer/${EVENT_ID}`)
    expect(klokkeløp.alle()).toEqual([])
    expect(klokkeløp.finn('lop1')).toBeNull()
    await be(admin, 'POST', `/api/arrangementer/${EVENT_ID}/gjenopprett`)
    expect(klokkeløp.alle()).toHaveLength(1)
  })
})

describe('pulsen i løpssporene', () => {
  const t0 = Date.UTC(2026, 11, 1, 10)
  /** Fram og tilbake gjennom løypa, med pulsen fra 140 og oppover. */
  const gpx = () => {
    const steder: number[] = []
    for (let i = -3; i <= 25; i++) steder.push(59.9 + i * 0.0001)
    for (let i = 24; i >= -2; i--) steder.push(59.9 + i * 0.0001)
    const punkter = steder.map(
      (lat, i) =>
        `<trkpt lat="${lat.toFixed(6)}" lon="10.700000"><time>${new Date(t0 + i * 5000).toISOString()}</time>` +
        `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${140 + i}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`,
    )
    // Oppvarmingen tre timer før er ikke en del av løpet, og heller ikke pulsen fra den.
    const før = `<trkpt lat="59.950000" lon="10.700000"><time>${new Date(t0 - 3 * 3600_000).toISOString()}</time><extensions><gpxtpx:hr>99</gpxtpx:hr></extensions></trkpt>`
    return `<gpx version="1.1"><trk><trkseg>${før}${punkter.join('')}</trkseg></trk></gpx>`
  }

  it('gis til laget, og i publikumsavspillingen bare til løperen selv', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    const per = await somBruker('per')
    expect((await lagArrangement(kari)).status).toBe(201)
    const løp = (
      await be(kari, 'POST', `/api/events/${KODE}/klokkelop`, {
        tittel: 'Trening',
        radius: 20,
        dager: 7,
        offentlig: true,
        visningFra: Date.now() - 1000,
        løyper: [
          {
            id: 'A',
            navn: 'A',
            lengde: 2300,
            poster: [
              ['S1', 59.9, 10.7, 's'],
              ['31', 59.901, 10.7, 'p'],
              ['32', 59.902, 10.7, 'p'],
              ['F1', 59.9, 10.7, 'm'],
            ],
          },
        ],
      })
    ).body as { kode: string }
    for (const navn of ['Per', 'Ola']) {
      const svar = await fetch(`${base}/api/lop/${løp.kode}/spor?l=0&navn=${navn}&filnavn=${navn}.gpx`, {
        method: 'POST',
        headers: kari,
        body: gpx(),
      })
      expect(svar.status).toBe(200)
    }
    const iLøpet = async (hoder: Hoder, nøkkel: string) => {
      const liste = (await be(hoder, 'GET', `/api/events/${nøkkel}/lopsspor`)).body as { id: string; navn: string }[]
      const ut: Record<string, [number, number][] | null> = {}
      for (const s of liste) {
        const { puls } = (await be(hoder, 'GET', `/api/events/${nøkkel}/lopsspor/${s.id}`)).body
        ut[s.navn] = puls ? pakkUtPuls(fraBase64(puls)) : null
      }
      return ut
    }

    // Den som er i arrangementet: alle, lest av fila, og bare fra selve løpet.
    const laget = await iLøpet(kari, KODE)
    expect(laget.Per![0]).toEqual([t0, 140])
    expect(laget.Ola).toHaveLength(laget.Per!.length)
    // Lest én gang og husket: det samme neste gang.
    expect(await iLøpet(kari, KODE)).toEqual(laget)

    // Publikum får sporene uten pulsen.
    const { nøkkel } = (await be({}, 'POST', `/api/lop/${løp.kode}/visning`)).body
    expect(await iLøpet({}, nøkkel)).toEqual({ Per: null, Ola: null })
    // Løperen selv, logget inn, får sin egen.
    expect(await iLøpet(per, nøkkel)).toEqual({ Per: laget.Per, Ola: null })
  })

  it('kommer fra klokka med bitene av sporet, og gis til de samme', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    const per = await somBruker('per')
    await lagArrangement(kari)
    const løp = (
      await be(kari, 'POST', `/api/events/${KODE}/klokkelop`, {
        tittel: 'Trening',
        radius: 20,
        dager: 7,
        offentlig: true,
        visningFra: Date.now() - 1000,
        løyper: [
          {
            id: 'A',
            navn: 'A',
            lengde: 2300,
            poster: [
              ['S1', 59.9, 10.7, 's'],
              ['31', 59.901, 10.7, 'p'],
              ['F1', 59.9, 10.7, 'm'],
            ],
          },
        ],
      })
    ).body as { kode: string }
    const { nokkel } = (await be({}, 'POST', '/api/klokke/koble', { kode: løp.kode, navn: 'Per' })).body
    const klokka = { authorization: `Bearer ${nokkel}` }
    const punkt = (s: number): [number, number, number] => [59.9 + s * 0.00001, 10.7, t0 + s * 1000]
    const første = kodKlokkebit(1, [punkt(0), punkt(5)], [[t0, 121], [t0 + 5000, 125]])
    const andre = kodKlokkebit(1, [punkt(10), punkt(15)], [[t0 + 10_000, 130]])
    // Den andre biten først, og den første to ganger.
    for (const bit of [andre, første, første]) {
      expect((await be(klokka, 'POST', '/api/klokke/lop/spor', bit)).status).toBe(200)
    }
    const alt = [[t0, 121], [t0 + 5000, 125], [t0 + 10_000, 130]]

    const [spor] = (await be(kari, 'GET', `/api/events/${KODE}/lopsspor`)).body as { id: string }[]
    const pulsen = async (hoder: Hoder, nøkkel: string, etter = '') => {
      const { puls } = (await be(hoder, 'GET', `/api/events/${nøkkel}/lopsspor/${spor.id}${etter}`)).body
      return puls ? pakkUtPuls(fraBase64(puls)) : null
    }
    expect(await pulsen(kari, KODE)).toEqual(alt)
    // Underveis hentes bare det som er kommet til.
    expect(await pulsen(kari, KODE, `?etter=${t0 + 5000}`)).toEqual([[t0 + 10_000, 130]])

    const { nøkkel } = (await be({}, 'POST', `/api/lop/${løp.kode}/visning`)).body
    expect(await pulsen({}, nøkkel)).toBeNull()
    expect(await pulsen({}, nøkkel, `?etter=${t0}`)).toBeNull()
    expect(await pulsen(per, nøkkel)).toEqual(alt)
  })

  it('legges til et løp klokka alt har sendt, fra fila på resultatsida, uten en rad til', async () => {
    await start(() => [prøvemåte])
    const kari = await somBruker('kari')
    const per = await somBruker('per')
    await lagArrangement(kari)
    const løyper = ['A', 'B'].map((id) => ({
      id,
      navn: id,
      lengde: 2300,
      poster: [
        ['S1', 59.9, 10.7, 's'],
        ['31', 59.901, 10.7, 'p'],
        ['F1', 59.9, 10.7, 'm'],
      ],
    }))
    const løp = (
      await be(kari, 'POST', `/api/events/${KODE}/klokkelop`, {
        tittel: 'Trening',
        radius: 20,
        dager: 7,
        offentlig: true,
        visningFra: Date.now() - 1000,
        løyper,
      })
    ).body as { id: string; kode: string }
    // Klokka sendte løpet uten puls, fra GPX-ens femte sekund, med navnet «Løper».
    const { nokkel } = (await be({}, 'POST', '/api/klokke/koble', { kode: løp.kode, navn: 'Per' })).body
    const klokka = { authorization: `Bearer ${nokkel}` }
    const fil = gpx()
    const punkter = lesGpx(fil).filter(([, , t]) => t >= t0 + 15_000 && t <= t0 + 250_000)
    await be(klokka, 'POST', '/api/klokke/lop', { n: 1, l: 0, st: t0 / 1000 + 20, t: [45, 200], m: [], f: true })
    await be(klokka, 'POST', '/api/klokke/lop/spor', kodKlokkebit(1, punkter))

    const last = async (ekstra: string, kropp = fil, hoder: Hoder = per) => {
      const svar = await fetch(`${base}/api/lop/${løp.kode}/spor?l=1&navn=Per&filnavn=per.gpx${ekstra}`, {
        method: 'POST',
        headers: hoder,
        body: kropp,
      })
      return { status: svar.status, body: (await svar.json()) as any }
    }
    const rader = async () =>
      ((await be(kari, 'GET', `/api/events/${KODE}/klokkelop`)).body as any[])[0].resultater as { id: string; kilde?: string }[]
    const sporene = async () => (await be(kari, 'GET', `/api/events/${KODE}/lopsspor`)).body as { id: string; kilde: string }[]
    const pulsen = async (hoder: Hoder, nøkkel: string) => {
      const [s] = (await be(hoder, 'GET', `/api/events/${nøkkel}/lopsspor`)).body as { id: string }[]
      const { puls } = (await be(hoder, 'GET', `/api/events/${nøkkel}/lopsspor/${s.id}`)).body
      return puls ? pakkUtPuls(fraBase64(puls)) : null
    }
    const [rad] = await rader()

    // Sida spør først: ingenting er lagret, selv om feil løype sto valgt.
    const spørsmål = await last('')
    expect(spørsmål.status).toBe(409)
    expect(spørsmål.body).toMatchObject({ code: 'samme-løp', samme: { id: rad.id, navn: 'Per', løype: 'A', start: t0 + 15_000 } })
    expect(await rader()).toHaveLength(1)
    expect(await pulsen(kari, KODE)).toBeNull()

    // Ja: bare pulsen fra løpet, ikke fra oppvarmingen, og ingen rad eller noe spor til.
    expect(await last(`&puls=${rad.id}`)).toEqual({ status: 200, body: { ok: true, puls: punkter.length } })
    expect(await rader()).toEqual([rad])
    expect(await sporene()).toHaveLength(1)
    const puls = (await pulsen(kari, KODE))!
    expect(puls[0]).toEqual([t0 + 15_000, 143])
    expect(puls).toHaveLength(punkter.length)
    // Den samme fila igjen endrer ingenting.
    await last(`&puls=${rad.id}`)
    expect(await pulsen(kari, KODE)).toEqual(puls)
    // Publikum får den ikke, men løperen selv.
    const { nøkkel } = (await be({}, 'POST', `/api/lop/${løp.kode}/visning`)).body
    expect(await pulsen({}, nøkkel)).toBeNull()
    expect(await pulsen(per, nøkkel)).toEqual(puls)

    // En fil fra et annet løp kan ikke legges til, og heller ikke uten innlogging.
    const senere = fil.replace(/<time>([^<]+)/g, (_, t: string) => `<time>${new Date(Date.parse(t) + 60_000).toISOString()}`)
    expect((await last(`&puls=${rad.id}`, senere)).body.code).toBe('ikke-samme-løp')
    expect((await last('&puls=finnes-ikke')).status).toBe(422)
    expect((await last(`&puls=${rad.id}`, fil.replace(/<extensions>.*?<\/extensions>/g, ''))).body.code).toBe('ingen-puls')
    expect((await last(`&puls=${rad.id}`, fil, {})).status).toBe(401)

    // Nei: en egen rad, som før. Uten puls i fila spør den ikke.
    expect((await last('&ny=1')).body.resultat).toMatchObject({ kilde: 'fil', løype: 'B' })
    expect(await rader()).toHaveLength(2)
    expect((await last('', fil.replace(/<extensions>.*?<\/extensions>/g, ''))).status).toBe(200)
    expect(await rader()).toHaveLength(3)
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
      superadminPersoner: [],
      url: 'https://e.test',
    })
    // Superadministratorene pekes ut i miljøet, også under det gamle navnet.
    expect(
      lesEventorOppsett({
        EVENTOR_API_KEY: 'n',
        EVENTOR_ORGANISATION_ID: '189',
        EVENTOR_SUPERADMIN_PERSONER: '4711',
        EVENTOR_ADMIN_PERSONER: '4712, 4711',
      }).superadminPersoner,
    ).toEqual(['4711', '4712'])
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

  it('er bare for administratorene til kartet legges ut og brukeren har fått kartarkivet', async () => {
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
    // Å være innlogget er ikke nok: en administrator må ha gitt kartarkivet.
    expect((await be(medlem, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })).status).toBe(404)
    const kari = (await be(medlem, 'GET', '/api/okt')).body.bruker
    expect(kari.kartarkiv).toBe(false)
    expect((await be(medlem, 'PUT', `/api/brukere/${kari.id}`, { kartarkiv: true })).status).toBe(403)
    expect((await be(admin, 'PUT', `/api/brukere/${kari.id}`, { kartarkiv: true })).status).toBe(200)
    expect((await be(medlem, 'GET', '/api/okt')).body.bruker.kartarkiv).toBe(true)
    expect((await be(medlem, 'GET', '/api/kartarkiv')).body.kart).toHaveLength(1)
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })).status).toBe(200)

    expect((await be(medlem, 'DELETE', `/api/kartarkiv/${id}`)).status).toBe(403)
    expect((await be(admin, 'DELETE', `/api/kartarkiv/${id}`)).body.kart).toEqual([])
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: admin })).status).toBe(404)
  })

  it('kan gis til enkelte brukere, som ser og bruker kartet uten å kunne endre det', async () => {
    const medlemmer = new Medlemsliste('prøve', async () => [
      { eksternId: 'kari', navn: 'kari' },
      { eksternId: 'per', navn: 'per' },
    ])
    await start(() => [prøvemåte], true, medlemmer)
    const admin = await somBruker('admin')
    const kari = await somBruker('kari')
    const ola = await somBruker('ola')
    const idTil = async (h: Hoder) => (await be(h, 'GET', '/api/okt')).body.bruker.id as string
    const kariId = await idTil(kari)
    const olaId = await idTil(ola)
    const ider = async (h: Hoder) =>
      (await be(h, 'GET', '/api/kartarkiv')).body.kart.map((k: { id: string }) => k.id)
    const hentFil = (h: Hoder, id: string) =>
      fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: h })

    const id = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=k.ocd&synlig=privat'))).body.id
    await lastOpp(admin, medOmriss('navn=Annet&filnavn=a.ocd'))
    const sti = `/api/kartarkiv/${id}/mottakere`

    // Bare en administrator søker og gir.
    expect((await be(kari, 'GET', '/api/kartarkiv/mottakere?q=per')).status).toBe(403)
    expect((await be(kari, 'PUT', sti, { gi: [{ brukerId: kariId }] })).status).toBe(403)
    const søk = async (q: string) =>
      (await be(admin, 'GET', `/api/kartarkiv/mottakere?q=${q}`)).body.treff
    // Kari har logget inn og står én gang; per er bare i medlemslista.
    expect(await søk('kari')).toEqual([{ brukerId: kariId, navn: 'kari' }])
    expect(await søk('per')).toEqual([{ eksternId: 'per', navn: 'per' }])

    // En ukjent gir ingen halv endring.
    const feil = await be(admin, 'PUT', sti, { gi: [{ brukerId: kariId }, { brukerId: 'tull' }] })
    expect(feil.status).toBe(400)
    expect(await ider(kari)).toEqual([])

    const gitt = await be(admin, 'PUT', sti, { gi: [{ brukerId: kariId }, { eksternId: 'per' }] })
    expect(gitt.status).toBe(200)
    const rad = gitt.body.kart.find((k: { id: string }) => k.id === id)
    expect(rad.mottakere.map((m: { navn: string }) => m.navn)).toEqual(['kari', 'per'])

    const hos = (await be(kari, 'GET', '/api/kartarkiv')).body
    expect(hos.kanStyre).toBe(false)
    expect(hos.kart).toHaveLength(1)
    expect(hos.kart[0]).toMatchObject({ id, deltMedMeg: true, privatForNavn: 'admin' })
    // Hvem andre som har fått kartet, sies ikke.
    expect(hos.kart[0]).not.toHaveProperty('mottakere')
    expect(hos.kart[0]).not.toHaveProperty('deltMed')
    // Uten kartarkivet er fila bare til bruk i appen.
    const fil = await hentFil(kari, id)
    expect(fil.status).toBe(200)
    expect(fil.headers.get('content-disposition')).toBeNull()
    expect(await ider(ola)).toEqual([])
    expect((await hentFil(ola, id)).status).toBe(404)
    // Per har det ved første innlogging.
    expect(await ider(await somBruker('per'))).toEqual([id])

    // En administrator som har fått kartet, kan heller ikke endre det.
    await be(admin, 'PUT', `/api/brukere/${olaId}`, { rolle: 'admin' })
    const olaAdmin = await somBruker('ola')
    expect((await be(olaAdmin, 'PUT', sti, { gi: [{ brukerId: olaId }] })).status).toBe(404)
    await be(admin, 'PUT', sti, { gi: [{ brukerId: olaId }] })
    const hosOla = (await be(olaAdmin, 'GET', '/api/kartarkiv')).body.kart
    expect(hosOla.find((k: { id: string }) => k.id === id)).toMatchObject({ bareSe: true })
    expect((await be(olaAdmin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'privat' })).status).toBe(403)
    expect((await be(olaAdmin, 'PUT', sti, { ta: [kariId] })).status).toBe(403)
    expect((await be(olaAdmin, 'DELETE', `/api/kartarkiv/${id}`)).status).toBe(403)
    expect((await lastOpp(olaAdmin, medOmriss('filnavn=ny.ocd'), 'PUT', `/api/kartarkiv/${id}/fil`)).status).toBe(403)

    // En fil uten georeferering slipper ikke inn på et kart andre har fått.
    expect((await lastOpp(admin, 'filnavn=ny.ocd', 'PUT', `/api/kartarkiv/${id}/fil`)).status).toBe(400)

    await be(admin, 'PUT', sti, { ta: [kariId] })
    expect(await ider(kari)).toEqual([])
    expect((await hentFil(kari, id)).status).toBe(404)

    // Et kart uten omriss kan ikke gis til noen.
    const uten = (await lastOpp(admin, 'navn=Skisse&filnavn=s.ocd')).body.id
    const nei = await be(admin, 'PUT', `/api/kartarkiv/${uten}/mottakere`, { gi: [{ brukerId: kariId }] })
    expect(nei.status).toBe(400)
  })

  it('har private kart som bare den ene administratoren ser', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const kari = await somBruker('kari')
    const kariId = (await be(kari, 'GET', '/api/okt')).body.bruker.id as string
    expect((await be(admin, 'PUT', `/api/brukere/${kariId}`, { rolle: 'admin' })).status).toBe(200)
    const kariAdmin = await somBruker('kari')

    const lagt = await lastOpp(admin, medOmriss('navn=Mitt&filnavn=mitt.ocd&synlig=privat'))
    expect(lagt.status).toBe(201)
    expect(lagt.body.synlig).toBe('privat')
    const id = lagt.body.id as string
    // Også et kart som ikke er georeferert, kan være privat.
    const uten = await lastOpp(admin, 'navn=Uten&filnavn=uten.ocd&synlig=privat')
    expect(uten.body.synlig).toBe('privat')

    expect((await be(admin, 'GET', '/api/kartarkiv')).body.kart).toHaveLength(2)
    expect((await be(kariAdmin, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
    expect((await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: kariAdmin })).status).toBe(404)
    expect((await be(kariAdmin, 'PUT', `/api/kartarkiv/${id}`, { navn: 'Tatt' })).status).toBe(404)
    expect((await be(kariAdmin, 'DELETE', `/api/kartarkiv/${id}`)).status).toBe(404)
    expect(
      (await lastOpp(kariAdmin, medOmriss(`navn=Del&filnavn=del.ocd&utsnittAv=${id}`))).status,
    ).toBe(400)

    // Lagt ut for administratorene ser Kari det; gjør hun det privat, er det hennes.
    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'admin' })).status).toBe(200)
    expect((await be(kariAdmin, 'GET', '/api/kartarkiv')).body.kart).toHaveLength(1)
    expect((await be(kariAdmin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'privat' })).status).toBe(200)
    expect((await be(admin, 'GET', '/api/kartarkiv')).body.kart.map((k: any) => k.navn)).toEqual(['Uten'])
    expect((await be(kariAdmin, 'GET', '/api/kartarkiv')).body.kart).toMatchObject([
      { id, synlig: 'privat', privatFor: kariId },
    ])

    // Superadmin-modus ser de private kartene, med navnet, og kan rydde dem bort.
    const superadmin = await somSuperadmin()
    expect((await be(superadmin, 'POST', '/api/superadmin', { på: false })).status).toBe(200)
    expect((await be(superadmin, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
    expect((await be(superadmin, 'POST', '/api/superadmin', { på: true })).status).toBe(200)
    const alle = (await be(superadmin, 'GET', '/api/kartarkiv')).body.kart
    expect(alle.find((k: any) => k.id === id)).toMatchObject({ privatForNavn: 'kari' })
    expect((await be(superadmin, 'DELETE', `/api/kartarkiv/${id}`)).status).toBe(200)
    expect((await be(kariAdmin, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
  })

  it('henter eiendommene fra Kartverket og tar vare på grunneierne', async () => {
    let spurt = 0
    const henter = new Eiendomshenter({
      fetch: (async () => {
        spurt++
        return new Response(GML)
      }) as unknown as typeof fetch,
    })
    await start(() => [prøvemåte], true, undefined, henter)
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    // Den som ikke ser kartarkivet, får ikke bruke serveren til å spørre Kartverket.
    expect((await be(medlem, 'POST', '/api/kartarkiv/eiendommer', { omriss: OMRISS })).status).toBe(403)
    expect(spurt).toBe(0)
    const svar = await be(admin, 'POST', '/api/kartarkiv/eiendommer', { omriss: OMRISS })
    expect(svar.status).toBe(200)
    expect(svar.body.eiendommer.map((e: { nøkkel: string }) => e.nøkkel)).toEqual(['3201-44/3/0/0'])

    const id = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).body.id as string
    const eiendom = svar.body.eiendommer[0]
    const endret = await be(admin, 'PUT', `/api/kartarkiv/${id}`, {
      grunneiere: [{ ...eiendom, teiger: undefined, eier: 'Ola Nordmann', kontakt: '', merknad: '' }],
    })
    expect(endret.body.kart[0].grunneiere).toEqual([
      expect.objectContaining({ nøkkel: '3201-44/3/0/0', eier: 'Ola Nordmann', bruksnavn: 'Nordre Haugen & Co' }),
    ])
    // Teigene tas ikke vare på, bare eiendommen.
    expect(endret.body.kart[0].grunneiere[0].teiger).toBeUndefined()
  })

  it('gir den som bare kan bruke kartene, fila til appen, men ikke til nedlasting', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    const id = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd&synlig=alle'))).body
      .id as string
    const kari = (await be(medlem, 'GET', '/api/okt')).body.bruker
    // Uten kartarkivet er det ingen kartfiler å laste ned.
    expect((await be(medlem, 'GET', '/api/okt')).body.kartfiler).toBe(false)
    expect((await be(admin, 'GET', '/api/okt')).body.kartfiler).toBe(true)

    // De som alt hadde kartarkivet, kan laste ned som før.
    await be(admin, 'PUT', `/api/brukere/${kari.id}`, { kartarkiv: true })
    expect((await be(medlem, 'GET', '/api/okt')).body).toMatchObject({
      kartfiler: true,
      bruker: { kartarkiv: true, kartfiler: true },
    })
    const full = await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })
    expect(full.headers.get('content-disposition')).toContain('kolsas.ocd')

    expect((await be(admin, 'PUT', `/api/brukere/${kari.id}`, { kartfiler: 'ja' })).status).toBe(400)
    expect((await be(medlem, 'PUT', `/api/brukere/${kari.id}`, { kartfiler: true })).status).toBe(403)
    const liste = await be(admin, 'PUT', `/api/brukere/${kari.id}`, { kartfiler: false })
    expect(liste.body.brukere.find((b: { id: string }) => b.id === kari.id)).toMatchObject({
      kartarkiv: true,
      kartfiler: false,
    })
    expect((await be(medlem, 'GET', '/api/okt')).body).toMatchObject({
      kartfiler: false,
      bruker: { kartarkiv: true, kartfiler: false },
    })
    // Appen får fila for å tegne kartet, men uten filnavn, og nettleseren skal
    // ikke ta vare på den.
    const bruk = await fetch(`${base}/api/kartarkiv/${id}/fil`, { headers: medlem })
    expect(bruk.status).toBe(200)
    expect(new Uint8Array(await bruk.arrayBuffer())).toEqual(OCAD)
    expect(bruk.headers.get('content-disposition')).toBeNull()
    expect(bruk.headers.get('cache-control')).toContain('no-store')
    expect(bruk.headers.get('etag')).toBeNull()
  })

  it('tar inn et kart uten georeferering bare for administratorene', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    const kari = (await be(medlem, 'GET', '/api/okt')).body.bruker
    await be(admin, 'PUT', `/api/brukere/${kari.id}`, { kartarkiv: true })
    // Også om det bes om at alle skal se det.
    const uten = await lastOpp(admin, 'navn=Kolsås&filnavn=kolsas.ocd&synlig=alle')
    expect(uten.status).toBe(201)
    expect(uten.body).toMatchObject({ omriss: null, synlig: 'admin' })
    const id = uten.body.id as string
    expect((await be(medlem, 'GET', '/api/kartarkiv')).body.kart).toEqual([])
    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'alle' })).body.code).toBe(
      'ikke-georeferert',
    )

    // Georeferert i kartarkivet: den nye fila har et omriss, og kartet kan gis til andre.
    const georeferert = await lastOpp(admin, medOmriss('filnavn=kolsas.ocd'), 'PUT', `/api/kartarkiv/${id}/fil`)
    expect(georeferert.status).toBe(200)
    expect(georeferert.body.kart[0].omriss).toEqual(OMRISS)
    expect((await be(admin, 'PUT', `/api/kartarkiv/${id}`, { synlig: 'alle' })).status).toBe(200)
    expect((await be(medlem, 'GET', '/api/kartarkiv')).body.kart).toHaveLength(1)
    // Et kart andre ser, får ikke en fil uten georeferering.
    const tilbake = await lastOpp(admin, 'filnavn=kolsas.ocd', 'PUT', `/api/kartarkiv/${id}/fil`)
    expect(tilbake.body.code).toBe('ikke-georeferert')
  })

  it('avviser et omriss som ikke kan stemme', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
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

  it('lar bare en administrator endre klubbprofilen', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const medlem = await somBruker('kari')
    expect((await be(medlem, 'PUT', '/api/klubbprofil', { kortnavn: 'HOK' })).status).toBe(403)
    expect((await be(medlem, 'DELETE', '/api/klubbprofil')).status).toBe(403)
    expect((await be(admin, 'PUT', '/api/klubbprofil', { kortnavn: 'HOK' })).body.kanStyre).toBe(true)
    expect((await be(medlem, 'GET', '/api/klubbprofil')).body).toMatchObject({
      profil: { kortnavn: 'HOK' },
      kanStyre: false,
    })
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

  it('tar vare på utsnitt, annen klubb, bruksavtale og merknader', async () => {
    await start(() => [prøvemåte])
    const admin = await somBruker('admin')
    const stor = (await lastOpp(admin, medOmriss('navn=Kolsås&filnavn=kolsas.ocd'))).body.id as string
    const lite = await lastOpp(
      admin,
      medOmriss(`navn=Kolsås nord&filnavn=nord.ocd&utsnittAv=${stor}&bruksavtale=1`),
    )
    expect(lite.status).toBe(201)
    // En bruksavtale uten «annen klubb» (fra en eldre app) er en annen klubbs kart.
    expect(lite.body).toMatchObject({ utsnittAv: stor, annenEier: true, bruksavtale: true, merknader: '' })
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
      annenEier: true,
      bruksavtale: false,
      utsnittAv: stor,
    })

    // Uten en annen eier forsvinner avtalen også.
    await be(admin, 'PUT', `/api/kartarkiv/${id}`, { bruksavtale: true })
    const egen = await be(admin, 'PUT', `/api/kartarkiv/${id}`, { annenEier: false })
    expect(egen.body.kart.find((k: { id: string }) => k.id === id)).toMatchObject({
      annenEier: false,
      bruksavtale: false,
    })
    const uten = await lastOpp(admin, medOmriss('navn=Fossum&filnavn=fossum.ocd&annenEier=1'))
    expect(uten.body).toMatchObject({ annenEier: true, bruksavtale: false })
    expect((await be(admin, 'DELETE', `/api/kartarkiv/${uten.body.id}`)).status).toBe(200)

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
    // Et kartarkiv utenfor appen får normen som tekst, slaget og kartopplysningene til velgeren.
    expect(tilKartarkiveksport({ ...annet.body.kart[0], kartinfo: { karteier: ' HOK ', utgitt: '', arbeid: [] } })).toMatchObject({
      norm: 'Skolekart',
      slag: 'annet',
      kartinfo: { karteier: 'HOK' },
    })
    const ukjent = await be(admin, 'PUT', `/api/kartarkiv/${id}`, { norm: null })
    expect(ukjent.body.kart[0]).toMatchObject({ norm: null })
  })

  it('er stengt for den som ikke er logget inn', async () => {
    await start(() => [prøvemåte])
    expect((await be({}, 'GET', '/api/kartarkiv')).status).toBe(401)
  })
})

describe('kartarkivet og engangsløypene for et kartarkiv utenfor appen', () => {
  const OCAD = new Uint8Array([0xad, 0x0c, 0x12, 0x00, 1, 2, 3, 4])
  const OMRISS = [
    [10.48, 59.91],
    [10.52, 59.91],
    [10.52, 59.93],
    [10.48, 59.93],
  ]
  const HJØRNER = { nw: [59.93, 10.48], ne: [59.93, 10.52], se: [59.91, 10.52], sw: [59.91, 10.48] }
  const JPEG = Buffer.from(lagJpeg(3000, 2000))
  const TJENESTEN: Hoder = { authorization: `Bearer ${TJENESTE}` }
  const LØYPER = [
    {
      id: '1',
      navn: 'Kort',
      lengde: 1800,
      poengloep: false,
      poster: [
        ['S1', 59.92, 10.49, 's'],
        ['31', 59.921, 10.495, 'p'],
        ['F1', 59.922, 10.5, 'm'],
      ],
      bilde: { bredde: 3000, hoyde: 2000, hjorner: HJØRNER },
    },
  ]

  /** Laster opp bildet av en løype i en engangsløype, som appen gjør. */
  const lastOppBilde = async (hoder: Hoder, id: string, løype: string, jpeg: Uint8Array, type = 'image/jpeg') => {
    const svar = await fetch(`${base}/api/engangsloyper/${id}/bilder/${løype}`, {
      method: 'PUT',
      headers: { ...hoder, 'Content-Type': type },
      body: new Blob([jpeg as Uint8Array<ArrayBuffer>]),
    })
    const tekst = await svar.text()
    return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
  }
  /** Bildet slik kartarkivet henter det. */
  const hentBilde = (id: string, fil: string, hoder: Hoder = TJENESTEN) =>
    fetch(`${base}/api/tjeneste/engangsloyper/${id}/bilder/${fil}`, { headers: hoder })

  /** Som `prøvemåte`, men brukerne kommer fra Eventor, med brukernavnet som personen. */
  const eventormåte: Innloggingsmåte = {
    ...prøvemåte,
    loggInn: async (svar) => {
      const ut = await prøvemåte.loggInn(svar)
      return ut.slag === 'bruker' ? { ...ut, person: { ...ut.person, kilde: 'eventor' } } : ut
    },
  }

  const lastOpp = async (hoder: Hoder, navn: string, synlig: string) => {
    const q = new URLSearchParams({ navn, filnavn: `${navn}.ocd`, synlig, omriss: JSON.stringify(OMRISS) })
    const svar = await fetch(`${base}/api/kartarkiv?${q}`, {
      method: 'POST',
      headers: { ...hoder, 'Content-Type': 'application/octet-stream' },
      body: new Blob([OCAD]),
    })
    expect(svar.status).toBe(201)
    return ((await svar.json()) as { id: string }).id
  }

  /** Starter med Eventor-brukere, et utlagt kart og et som bare administratorene ser. */
  async function medKart(medlemmer?: Medlemsliste) {
    await start(() => [eventormåte], true, medlemmer, undefined, {
      engangsløyper: new Engangsløypelager(store.db, { nå: () => Date.now() + framover }),
    })
    const admin = await somBruker('admin')
    const utlagt = await lastOpp(admin, 'Kolsås', 'alle')
    const skjult = await lastOpp(admin, 'Hemmelig', 'admin')
    /** Gir brukeren en rett i appen, som en administrator gjør i Brukere. */
    const gi = async (hoder: Hoder, endring: Record<string, unknown>) => {
      const id = (await be(hoder, 'GET', '/api/okt')).body.bruker.id as string
      expect((await be(admin, 'PUT', `/api/brukere/${id}`, endring)).status).toBe(200)
    }
    return { admin, utlagt, skjult, gi }
  }

  it('gir en person kartene hen ser i kartarkivet i appen, uten bilder', async () => {
    const { utlagt, skjult, gi } = await medKart()
    const liste = (person: string, hoder = TJENESTEN) => be(hoder, 'GET', `/api/tjeneste/eventor/${person}/kartarkiv`)

    // Uten medlemsliste er et medlem en som har vært innom med Eventor. Det
    // er ikke nok: kartene følger retten til kartarkivet i appen.
    expect((await liste('4711')).body).toEqual({ kart: [] })
    const kari = await somBruker('4711')
    expect((await liste('4711')).body).toEqual({ kart: [] })
    await gi(kari, { kartarkiv: true })
    expect((await liste('4711')).body).toEqual({
      kart: [
        {
          id: utlagt,
          navn: 'Kolsås',
          beskrivelse: '',
          malestokk: null,
          omriss: OMRISS,
          norm: '',
          slag: 'annet',
          kartinfo: {},
          annenEier: false,
          utsnittAv: null,
          lagtTil: expect.any(Number),
        },
      ],
    })
    expect((await liste('47x11')).body).toEqual({ kart: [] })
    // En administrator ser også kartene som bare er for administratorene.
    const per = await somBruker('4720')
    await gi(per, { rolle: 'admin' })
    expect((await liste('4720')).body.kart.map((k: { id: string }) => k.id).sort()).toEqual([utlagt, skjult].sort())
    // Bare tjenesten.
    expect((await liste('4711', kari)).status).toBe(403)
    expect((await liste('4711', {})).status).toBe(401)


    // Bakgrunnsbildene fra før finnes ikke lenger.
    expect((await be(TJENESTEN, 'GET', `/api/tjeneste/eventor/4711/kartarkiv/${utlagt}/bilde.jpg`)).status).toBe(404)
  })

  it('slår opp medlemskapet i medlemslista når den finnes', async () => {
    const medlemmer = new Medlemsliste('eventor', () => Promise.resolve([{ eksternId: '4713', navn: 'Per' }]))
    const { gi } = await medKart(medlemmer)
    await gi(await somBruker('4711'), { kartarkiv: true })
    const liste = (person: string) => be(TJENESTEN, 'GET', `/api/tjeneste/eventor/${person}/kartarkiv`)
    // I lista, men aldri innom: ingen rett i appen, så ingen kart.
    expect((await liste('4713')).body.kart).toEqual([])
    await gi(await somBruker('4713'), { kartarkiv: true })
    expect((await liste('4713')).body.kart).toHaveLength(1)
    // Retten til kartarkivet, men ikke i lista (gått ut av klubben): ingen kart.
    expect((await liste('4711')).body.kart).toEqual([])
  })

  it('lar kartarkivet bestille, hente og slette en engangsløype for et medlem', async () => {
    const { admin, utlagt, skjult, gi } = await medKart()
    const kari = await somBruker('4711')
    const ola = await somBruker('4712')
    // Uten retten til kartarkivet: ingen engangsløype.
    const uten = { kart: utlagt, tittel: 'x', tilbake: 'https://kart.example.org/' }
    expect((await be(TJENESTEN, 'POST', '/api/tjeneste/eventor/4711/engangsloyper', uten)).status).toBe(404)
    // Kari får bare bruke kartene, ikke laste dem ned.
    await gi(kari, { kartarkiv: true, kartfiler: false })
    const bestill = (person: string, kropp: unknown, hoder = TJENESTEN) =>
      be(hoder, 'POST', `/api/tjeneste/eventor/${person}/engangsloyper`, kropp)
    const gyldig = { kart: utlagt, tittel: 'Intervaller', tilbake: 'https://kart.example.org/tilbake?x=1' }

    expect((await bestill('4711', gyldig, kari)).status).toBe(403)
    expect((await bestill('4711', { ...gyldig, tilbake: 'javascript:alert(1)' })).status).toBe(400)
    expect((await bestill('4711', { ...gyldig, tilbake: '/relativ' })).status).toBe(400)
    expect((await bestill('4711', { ...gyldig, tilbake: `https://kart.example.org/${'x'.repeat(500)}` })).status).toBe(400)
    expect((await bestill('4711', { ...gyldig, tittel: 'x'.repeat(201) })).status).toBe(400)
    expect((await bestill('4711', { ...gyldig, kart: skjult })).status).toBe(404)
    expect((await bestill('9999', gyldig)).status).toBe(404)
    expect((await bestill('4711', { ...gyldig, kart: 'finnes-ikke' })).status).toBe(404)

    const bestilt = await bestill('4711', gyldig)
    expect(bestilt.status).toBe(201)
    const id = bestilt.body.id as string
    expect(id).toMatch(/^[\w-]{22}$/)
    expect(bestilt.body).toEqual({ id, sti: `/engangsloype/${id}` })
    // Uten tittel får den navnet på kartet.
    expect((await be(kari, 'GET', `/api/engangsloyper/${(await bestill('4711', { ...gyldig, tittel: ' ' })).body.id}`)).body.tittel).toBe('Kolsås')

    // Bare personen selv ser bestillingen, og kan sende løypene.
    expect((await be(ola, 'GET', `/api/engangsloyper/${id}`)).status).toBe(404)
    // Heller ikke en administrator.
    expect((await be(admin, 'GET', `/api/engangsloyper/${id}`)).status).toBe(404)
    expect((await be(TJENESTEN, 'GET', `/api/engangsloyper/${id}`)).status).toBe(404)
    expect((await be(ola, 'PUT', `/api/engangsloyper/${id}/loyper`, { loyper: LØYPER })).status).toBe(404)
    expect((await be(kari, 'GET', `/api/engangsloyper/${id}`)).body).toEqual({
      id,
      kart: utlagt,
      tittel: 'Intervaller',
      tilbake: gyldig.tilbake,
      sendt: false,
    })

    // Kari får bare bruke kartene: fila til kartet hun skal legge løypa på er låst.
    const fil = await fetch(`${base}/api/kartarkiv/${utlagt}/fil`, { headers: kari })
    expect(fil.status).toBe(200)
    expect(fil.headers.get('cache-control')).toBe('private, no-store')
    expect(fil.headers.get('content-disposition')).toBeNull()
    expect(new Uint8Array(await fil.arrayBuffer())).toEqual(OCAD)
    expect((await fetch(`${base}/api/kartarkiv/${utlagt}/fil`, { headers: ola })).status).toBe(404)
    expect((await fetch(`${base}/api/kartarkiv/${skjult}/fil`, { headers: kari })).status).toBe(404)

    const hent = () => be(TJENESTEN, 'GET', `/api/tjeneste/engangsloyper/${id}`)
    expect((await be(kari, 'GET', `/api/tjeneste/engangsloyper/${id}`)).status).toBe(403)
    expect((await hent()).body).toEqual({ id, kart: utlagt, tittel: 'Intervaller', sendt: false, loyper: [] })

    // Det som ikke kan være løyper, avvises.
    const send = (loyper: unknown) => be(kari, 'PUT', `/api/engangsloyper/${id}/loyper`, { loyper })
    expect((await send(null)).status).toBe(400)
    expect((await send([{ ...LØYPER[0], poster: [['31', Number.NaN, 10, 'p']] }])).status).toBe(400)
    expect((await send([{ ...LØYPER[0], poster: [['31', 59.9, 10.5, 'x']] }])).status).toBe(400)
    expect((await send([{ ...LØYPER[0], poster: [['31', 91, 10.5, 'p']] }])).status).toBe(400)
    expect((await send(Array.from({ length: 51 }, () => LØYPER[0]))).status).toBe(400)
    expect((await send([{ ...LØYPER[0], poster: Array.from({ length: 201 }, () => LØYPER[0]!.poster[1]) }])).status).toBe(400)
    expect((await send([{ ...LØYPER[0], bilde: undefined }])).status).toBe(400)
    expect((await send([{ ...LØYPER[0], id: 'a.b' }])).status).toBe(400)
    // Uten bildet lastet opp.
    expect((await send(LØYPER)).body.code).toBe('mangler-bilde')

    // Bildet: bare personen selv, bare et JPEG, og ikke for stort.
    expect((await lastOppBilde(ola, id, '1', JPEG)).status).toBe(404)
    expect((await lastOppBilde(TJENESTEN, id, '1', JPEG)).status).toBe(404)
    expect((await lastOppBilde(kari, id, '1', JPEG, 'image/png')).status).toBe(415)
    expect((await lastOppBilde(kari, id, '1', new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).status).toBe(400)
    expect((await lastOppBilde(kari, id, '1', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).status).toBe(400)
    expect((await lastOppBilde(kari, id, '1', lagJpeg(8193, 10))).status).toBe(400)
    expect((await lastOppBilde(kari, id, '1', lagJpeg(8000, 8000))).status).toBe(400)
    expect((await lastOppBilde(kari, id, 'a.b', JPEG)).status).toBe(400)
    const forStort = new Uint8Array(25 * 1024 * 1024 + 1)
    forStort.set(JPEG)
    expect((await lastOppBilde(kari, id, '1', forStort)).status).toBe(413)
    // Størrelsen leses av fila, og må stemme med den løypene oppgir.
    expect((await lastOppBilde(kari, id, '1', lagJpeg(3000, 1999))).body).toEqual({ bredde: 3000, hoyde: 1999 })
    expect((await send(LØYPER)).body.code).toBe('feil-bildestorrelse')
    expect((await lastOppBilde(kari, id, '1', JPEG)).body).toEqual({ bredde: 3000, hoyde: 2000 })
    // Hjørner som ikke kan være et kart.
    const vidt = { ...HJØRNER, ne: [59.93, 11.2] }
    expect((await send([{ ...LØYPER[0], bilde: { ...LØYPER[0]!.bilde, hjorner: vidt } }])).status).toBe(400)

    expect((await send(LØYPER)).status).toBe(204)
    expect((await be(kari, 'GET', `/api/engangsloyper/${id}`)).body.sendt).toBe(true)
    expect((await hent()).body).toEqual({ id, kart: utlagt, tittel: 'Intervaller', sendt: true, loyper: LØYPER })

    // Kartarkivet henter bildet med tjenestenøkkelen, og bare med den.
    const bilde = await hentBilde(id, '1.jpg')
    expect(bilde.status).toBe(200)
    expect(bilde.headers.get('content-type')).toBe('image/jpeg')
    expect(bilde.headers.get('cache-control')).toBe('no-store')
    expect(Buffer.from(await bilde.arrayBuffer())).toEqual(JPEG)
    expect((await hentBilde(id, '1.jpg', kari)).status).toBe(403)
    expect((await hentBilde(id, '1.jpg', {})).status).toBe(401)
    expect((await hentBilde(id, '2.jpg')).status).toBe(404)
    expect((await hentBilde(id, '1')).status).toBe(404)
    expect((await hentBilde('abcdefghijklmnopqrstuv', '1.jpg')).status).toBe(404)

    // Sendes løypene på nytt uten løype 1, forsvinner bildet av den.
    expect((await lastOppBilde(kari, id, 'kart', JPEG)).status).toBe(200)
    const heleKartet = { id: 'kart', navn: '', lengde: 0, poengloep: false, poster: [], bilde: LØYPER[0]!.bilde }
    expect((await send([heleKartet])).status).toBe(204)
    expect((await hent()).body.loyper).toEqual([heleKartet])
    expect((await hentBilde(id, '1.jpg')).status).toBe(404)
    expect((await hentBilde(id, 'kart.jpg')).status).toBe(200)
    expect(store.db.prepare('select loype from engangsbilder where engangs_id = ?').all(id)).toEqual([
      { loype: 'kart' },
    ])

    // Kartarkivet sletter den når den er hentet; et nytt forsøk går også.
    expect((await be(kari, 'DELETE', `/api/tjeneste/engangsloyper/${id}`)).status).toBe(403)
    expect((await be(TJENESTEN, 'DELETE', `/api/tjeneste/engangsloyper/${id}`)).status).toBe(204)
    expect((await be(TJENESTEN, 'DELETE', `/api/tjeneste/engangsloyper/${id}`)).status).toBe(204)
    expect((await hent()).status).toBe(404)
    expect((await be(kari, 'GET', `/api/engangsloyper/${id}`)).status).toBe(404)
    // Bildene er slettet med den.
    expect((await hentBilde(id, 'kart.jpg')).status).toBe(404)
    expect(store.db.prepare('select count(*) as n from engangsbilder').get()).toEqual({ n: 0 })
  })

  it('tar høyst femti bilder i en engangsløype', async () => {
    const { utlagt, gi } = await medKart()
    const kari = await somBruker('4711')
    await gi(kari, { kartarkiv: true })
    const id = (
      await be(TJENESTEN, 'POST', '/api/tjeneste/eventor/4711/engangsloyper', {
        kart: utlagt,
        tilbake: 'https://kart.example.org/',
      })
    ).body.id as string
    const liten = lagJpeg(2, 1)
    for (let i = 0; i < 50; i++) expect((await lastOppBilde(kari, id, `l${i}`, liten)).status).toBe(200)
    expect((await lastOppBilde(kari, id, 'l50', liten)).body.code).toBe('for-mange-bilder')
    // Et nytt bilde av en løype som har et, går.
    expect((await lastOppBilde(kari, id, 'l0', liten)).status).toBe(200)
  })

  it('tar imot sporet og stemplingene på et arkivkart', async () => {
    const { utlagt, gi } = await medKart()
    const kari = await somBruker('4711')
    await gi(kari, { kartarkiv: true })
    const t0 = 1_750_000_000_000
    const spor = [
      [59.9, 10.5, t0],
      [59.901, 10.501, t0 + 60_000],
    ]
    const stemplinger = {
      klokkeavvik: -5,
      poster: [
        { kode: '', art: 's', t: t0 },
        { kode: '31', art: 'p', t: t0 + 30_000 },
        { kode: '', art: 'm', t: t0 + 60_000 },
      ],
    }
    const felles = { kart: utlagt, tittel: 'Trening', tilbake: 'https://kart.example.org/' }
    const bestill = (kropp: unknown) => be(TJENESTEN, 'POST', '/api/tjeneste/eventor/4711/engangsloyper', kropp)
    expect((await bestill({ ...felles, spor: 'nei' })).body.code).toBe('ugyldig-spor')
    expect((await bestill({ ...felles, stemplinger })).body.code).toBe('ugyldige-stemplinger')
    const id = (await bestill({ ...felles, spor, stemplinger })).body.id as string
    const bestilling = (await be(kari, 'GET', `/api/engangsloyper/${id}`)).body
    expect(bestilling.kart).toBe(utlagt)
    expect(bestilling.egetKart).toBeUndefined()
    expect(bestilling.spor).toEqual(spor)
    expect(bestilling.stemplinger.poster).toHaveLength(3)
    // Klokkeavviket personen ender på, følger løypene tilbake til kartarkivet.
    expect((await lastOppBilde(kari, id, '1', JPEG)).status).toBe(200)
    expect((await be(kari, 'PUT', `/api/engangsloyper/${id}/loyper`, { loyper: LØYPER, klokkeavvik: -12 })).status).toBe(204)
    expect((await be(TJENESTEN, 'GET', `/api/tjeneste/engangsloyper/${id}`)).body.klokkeavvik).toBe(-12)
    // Uten spor er bestillingen som før.
    const uten = (await bestill(felles)).body.id as string
    expect((await be(kari, 'GET', `/api/engangsloyper/${uten}`)).body.spor).toBeUndefined()
  })

  it('sletter en engangsløype etter et døgn, og tar fila fra personen igjen', async () => {
    const { utlagt, gi } = await medKart()
    const kari = await somBruker('4711')
    await gi(kari, { kartarkiv: true })
    const bestilt = await be(TJENESTEN, 'POST', '/api/tjeneste/eventor/4711/engangsloyper', {
      kart: utlagt,
      tittel: 'Sprint',
      tilbake: 'http://localhost:8080/kart',
    })
    const id = bestilt.body.id as string
    // Retten tas fra henne etter bestillingen: fila får hun da bare gjennom engangsløypa.
    await gi(kari, { kartarkiv: false })
    framover = 23 * 60 * 60 * 1000
    expect((await be(kari, 'GET', `/api/engangsloyper/${id}`)).status).toBe(200)
    expect((await fetch(`${base}/api/kartarkiv/${utlagt}/fil`, { headers: kari })).status).toBe(200)
    expect((await lastOppBilde(kari, id, '1', JPEG)).status).toBe(200)
    expect((await be(kari, 'PUT', `/api/engangsloyper/${id}/loyper`, { loyper: LØYPER })).status).toBe(204)
    expect((await hentBilde(id, '1.jpg')).status).toBe(200)
    framover = 25 * 60 * 60 * 1000
    expect((await be(kari, 'GET', `/api/engangsloyper/${id}`)).status).toBe(404)
    expect((await be(TJENESTEN, 'GET', `/api/tjeneste/engangsloyper/${id}`)).status).toBe(404)
    expect((await hentBilde(id, '1.jpg')).status).toBe(404)
    expect(store.db.prepare('select count(*) as n from engangsbilder').get()).toEqual({ n: 0 })
    expect((await fetch(`${base}/api/kartarkiv/${utlagt}/fil`, { headers: kari })).status).toBe(404)
    expect((await be(TJENESTEN, 'GET', '/api/tjeneste/engangsloyper/ikke-en-id')).status).toBe(404)
  })

  it('tar imot en engangsløype på eget kart, med fila, sporet og stemplingene', async () => {
    await medKart()
    const T0 = Date.UTC(2019, 5, 1, 10)
    const spor = [
      [59.92, 10.49, T0],
      [59.921, 10.495, T0 + 60_000],
      [59.922, 10.5, T0 + 120_000],
    ]
    const stemplinger = {
      poster: [
        { kode: '', art: 's', t: T0 },
        { kode: '31', art: 'p', t: T0 + 55_000 },
        { kode: '', art: 'm', t: T0 + 118_000 },
      ],
      klokkeavvik: 5,
    }
    const bilde = { format: 'bilde', hjorner: HJØRNER, malestokk: 10000 }
    const bestill = (person: string, kropp: Record<string, unknown>) =>
      be(TJENESTEN, 'POST', `/api/tjeneste/eventor/${person}/engangsloyper`, {
        tittel: 'Gammelt løp',
        tilbake: 'https://kart.example.org/kart/1/loype',
        ...kropp,
      })
    // Personen må ha vært innom som bruker, men trenger ikke kartarkivet.
    expect((await bestill('4711', { egetKart: bilde })).status).toBe(404)
    const kari = await somBruker('4711')
    expect((await bestill('4711', { egetKart: { ...bilde, malestokk: 3 } })).status).toBe(400)
    expect((await bestill('4711', { egetKart: bilde, spor: [spor[1], spor[0]] })).status).toBe(400)
    // Stemplinger uten spor kan ikke settes noe sted.
    expect((await bestill('4711', { egetKart: bilde, stemplinger })).status).toBe(400)
    expect((await bestill('4711', { egetKart: { format: 'mapant', malestokk: 10000 } })).status).toBe(400)

    // Auto: bare som sannhetsverdi, og bare med stemplingene å legge postene etter.
    expect((await bestill('4711', { egetKart: bilde, auto: 'ja' })).status).toBe(400)
    const utenStempl = (await bestill('4711', { egetKart: bilde, spor, auto: true })).body.id as string
    expect((await be(kari, 'GET', `/api/engangsloyper/${utenStempl}`)).body.auto).toBeUndefined()
    const medAuto = (await bestill('4711', { egetKart: bilde, spor, stemplinger, auto: true })).body.id as string
    expect((await be(kari, 'GET', `/api/engangsloyper/${medAuto}`)).body.auto).toBe(true)

    expect((await bestill('4711', { egetKart: bilde, loypenavn: 42 })).status).toBe(400)
    expect((await bestill('4711', { egetKart: bilde, loypenavn: 'x'.repeat(101) })).status).toBe(400)
    const bestilt = await bestill('4711', { egetKart: bilde, spor, stemplinger, loypenavn: ' H45 ' })
    expect(bestilt.status).toBe(201)
    const id = bestilt.body.id as string
    const lesBestilling = () => be(kari, 'GET', `/api/engangsloyper/${id}`)
    expect((await lesBestilling()).body).toEqual({
      id,
      kart: '',
      tittel: 'Gammelt løp',
      tilbake: 'https://kart.example.org/kart/1/loype',
      sendt: false,
      loypenavn: 'H45',
      egetKart: bilde,
      harKart: false,
      spor,
      stemplinger,
    })
    expect((await fetch(`${base}/api/engangsloyper/${id}/kart`, { headers: kari })).status).toBe(404)

    // Kartfila fra kartarkivet: bare tjenesten, og bare det kartet sier.
    const lastOppKart = (fil: Uint8Array, hoder: Hoder = TJENESTEN) =>
      fetch(`${base}/api/tjeneste/engangsloyper/${id}/kart`, {
        method: 'PUT',
        headers: { ...hoder, 'Content-Type': 'application/octet-stream' },
        body: new Blob([fil as Uint8Array<ArrayBuffer>]),
      })
    expect((await lastOppKart(JPEG, kari)).status).toBe(403)
    expect((await lastOppKart(OCAD)).status).toBe(415)
    expect((await lastOppKart(JPEG)).status).toBe(204)
    expect((await lesBestilling()).body.harKart).toBe(true)
    const fil = await fetch(`${base}/api/engangsloyper/${id}/kart`, { headers: kari })
    expect(fil.status).toBe(200)
    expect(fil.headers.get('content-type')).toBe('image/jpeg')
    expect(fil.headers.get('cache-control')).toBe('private, no-store')
    expect(Buffer.from(await fil.arrayBuffer()).equals(JPEG)).toBe(true)
    const ola = await somBruker('4712')
    expect((await fetch(`${base}/api/engangsloyper/${id}/kart`, { headers: ola })).status).toBe(404)

    // Løypene kommer tilbake med klokkeavviket.
    expect((await lastOppBilde(kari, id, '1', JPEG)).status).toBe(200)
    const send = (klokkeavvik: unknown) =>
      be(kari, 'PUT', `/api/engangsloyper/${id}/loyper`, { loyper: LØYPER, klokkeavvik })
    expect((await send(99_999)).status).toBe(400)
    expect((await send(-12)).status).toBe(204)
    expect((await be(TJENESTEN, 'GET', `/api/tjeneste/engangsloyper/${id}`)).body).toMatchObject({
      sendt: true,
      kart: '',
      klokkeavvik: -12,
    })

    // En OCAD-fil, og MapAnt uten fil.
    const ocad = (await bestill('4711', { egetKart: { format: 'ocad' } })).body.id as string
    const oppOcad = await fetch(`${base}/api/tjeneste/engangsloyper/${ocad}/kart`, {
      method: 'PUT',
      headers: { ...TJENESTEN, 'Content-Type': 'application/octet-stream' },
      body: new Blob([OCAD as Uint8Array<ArrayBuffer>]),
    })
    expect(oppOcad.status).toBe(204)
    const mapant = (await bestill('4711', { egetKart: { format: 'mapant', malestokk: 7500 }, spor })).body.id as string
    expect((await be(kari, 'GET', `/api/engangsloyper/${mapant}`)).body.harKart).toBe(true)
    const oppMapant = await fetch(`${base}/api/tjeneste/engangsloyper/${mapant}/kart`, {
      method: 'PUT',
      headers: { ...TJENESTEN, 'Content-Type': 'application/octet-stream' },
      body: new Blob([JPEG as Uint8Array<ArrayBuffer>]),
    })
    expect(oppMapant.status).toBe(404)

    // Kartfila slettes med bestillingen.
    expect((await be(TJENESTEN, 'DELETE', `/api/tjeneste/engangsloyper/${ocad}`)).status).toBe(204)
    expect(store.db.prepare('select count(*) as n from engangskart').get()).toEqual({ n: 1 })
  })
})
