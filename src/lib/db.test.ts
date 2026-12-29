// jsdom har ingen IndexedDB. Denne importen legger hele API-et på globalThis,
// og må komme før idb og db.ts tas i bruk.
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Annotation } from './annotations'
import { kobleOm } from './revisions'
import type { ControlStatus, EventData } from './types'

/**
 * db.ts holder tilkoblingen i en modulvariabel, så en frisk base krever at
 * modulen lastes på nytt. Import etter nullstillingen, ikke før.
 */
async function friskDb() {
  return await import('./db')
}

beforeEach(() => {
  // Nytt lager for hver test, ellers arver de forrige tests arrangementer.
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
})

afterEach(() => {
  vi.resetModules()
})

describe('feltstatus', () => {
  const status = (controlId: string, at: string): ControlStatus => ({
    controlId,
    state: 'utsatt',
    at,
  })

  it('legger endringer i utgående kø', async () => {
    const db = await friskDb()
    await db.putStatus('ev1', status('31', '2025-01-01T00:00:00.000Z'))

    expect(await db.getStatuses('ev1')).toHaveLength(1)
    expect(await db.getOutbox('ev1')).toHaveLength(1)
  })

  it('tømmer køen for de postene som er sendt', async () => {
    const db = await friskDb()
    await db.putStatus('ev1', status('31', '2025-01-01T00:00:00.000Z'))
    await db.putStatus('ev1', status('32', '2025-01-01T00:01:00.000Z'))

    const kø = await db.getOutbox('ev1')
    await db.clearOutbox([kø[0].id!])
    expect(await db.getOutbox('ev1')).toHaveLength(1)
  })

  it('tar imot nyere endringer fra de andre i klubben', async () => {
    const db = await friskDb()
    await db.putStatus('ev1', status('31', '2025-01-01T00:00:00.000Z'))

    const endret = await db.mergeRemoteStatuses('ev1', [
      { controlId: '31', state: 'kontrollert', at: '2025-01-01T12:00:00.000Z' },
    ])

    expect(endret).toBe(1)
    expect((await db.getStatuses('ev1'))[0].state).toBe('kontrollert')
  })

  it('forkaster endringer som er eldre enn det vi alt har', async () => {
    // Uten dette kan en enhet som endelig får dekning trekke tilbake noe en
    // annen har gjort i mellomtiden.
    const db = await friskDb()
    await db.putStatus('ev1', status('31', '2025-01-01T12:00:00.000Z'))

    const endret = await db.mergeRemoteStatuses('ev1', [
      { controlId: '31', state: 'planlagt', at: '2025-01-01T06:00:00.000Z' },
    ])

    expect(endret).toBe(0)
    expect((await db.getStatuses('ev1'))[0].state).toBe('utsatt')
  })

  it('beholder en utsetting uten dekning når en senere tildeling kommer inn', async () => {
    // Kari setter ut post 31 uten dekning. Når hun synker, ligger det en
    // tildeling på serveren som er gjort etterpå, fra en kopi der posten ikke
    // var satt ut. Før skrev den over hele statusen hennes.
    const db = await friskDb()
    await db.putStatus('ev1', {
      controlId: '31',
      state: 'utsatt',
      utført: { utsatt: { by: 'Kari N.', at: '2025-01-01T10:00:00.000Z' } },
      at: '2025-01-01T10:00:00.000Z',
      by: 'Kari N.',
    })

    const endret = await db.mergeRemoteStatuses('ev1', [
      {
        controlId: '31',
        state: 'planlagt',
        tildelt: { kontrollert: 'Per O.' },
        at: '2025-01-01T10:05:00.000Z',
        by: 'Ståle G.',
        stemplet: '2025-01-01T10:05:00.000Z',
        endret: { state: '' },
      },
    ])

    expect(endret).toBe(1)
    const [lest] = await db.getStatuses('ev1')
    expect(lest.state).toBe('utsatt')
    expect(lest.utført?.utsatt?.by).toBe('Kari N.')
    expect(lest.tildelt).toEqual({ kontrollert: 'Per O.' })
  })

  it('sender en tildeling med hva som faktisk ble endret', async () => {
    // Ståle tildeler en post han ikke har ført noe på. Det som går ut, må si
    // at trinnet aldri er rørt — ellers ser tildelingen ut som en tilbakestilling.
    const db = await friskDb()
    await db.putStatus('ev1', {
      controlId: '31',
      state: 'planlagt',
      tildelt: { kontrollert: 'Per O.' },
      at: '2025-01-01T10:05:00.000Z',
      by: 'Ståle G.',
    })

    const [sendes] = await db.getOutbox('ev1')
    expect(sendes.status).toMatchObject({
      stemplet: '2025-01-01T10:05:00.000Z',
      endret: { state: '' },
    })
  })

  it('legger ikke andres endringer i vår egen utgående kø', async () => {
    const db = await friskDb()
    await db.mergeRemoteStatuses('ev1', [
      { controlId: '31', state: 'kontrollert', at: '2025-01-01T12:00:00.000Z' },
    ])
    expect(await db.getOutbox('ev1')).toHaveLength(0)
  })
})

describe('opprydding', () => {
  it('sletter alt som hører til arrangementet', async () => {
    const db = await friskDb()
    const ev = await db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-06-01',
      event: {
        title: 'Sommercup',
        mapFile: 'heimby.ocd',
        mapScale: 10000,
        controls: [],
        courses: [],
      },
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'heimby.ocd',
      mapBuffer: new ArrayBuffer(64),
    })

    await db.putStatus(ev.id, {
      controlId: 'pp:1',
      state: 'utsatt',
      at: '2026-06-01T10:00:00.000Z',
    })
    await db.saveGeoref(ev.id, {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 0,
      northing: 0,
      scale: 10000,
      grivation: 0,
    })
    await db.lagreVisning({
      eventId: ev.id,
      view: 'kart',
      listefane: 'poster',
      courseId: 'alle',
      område: 'layout',
      utsnitt: null,
    })
    expect(await db.hentVisning(ev.id)).toMatchObject({ område: 'layout' })
    await db.deleteEvent(ev.id)

    expect(await db.hentVisning(ev.id)).toBeNull()
    expect(await db.getEvent(ev.id)).toBeUndefined()
    expect(await db.getMap(ev.mapRevId)).toBeUndefined()
    expect(await db.getStatuses(ev.id)).toHaveLength(0)
    expect(await db.getGeoref(ev.id)).toBeUndefined()
  })
})

describe('automatisk opprydding av gamle arrangementer', () => {
  const NÅ = new Date('2026-07-30T09:00:00.000Z')

  const tomLøype = (): EventData => ({
    title: 'Heimby-løpet',
    mapFile: 'kart.ocd',
    mapScale: 10000,
    controls: [],
    courses: [],
  })

  /**
   * Et arrangement med to versjoner av hver art, der versjon 2 er tatt i bruk.
   *
   * Å sette pekerne er det `byttRevisjon` i App.tsx gjør etter en opplasting.
   * Uten det ville versjon 1 fortsatt vært i bruk, og da skal den beholdes.
   */
  async function medToVersjoner(
    db: Awaited<ReturnType<typeof friskDb>>,
    eventDate: string,
  ) {
    const stored = await db.createEvent({
      title: 'Heimby-løpet',
      eventDate,
      event: tomLøype(),
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'kart.ocd',
      mapBuffer: new ArrayBuffer(16),
    })

    const løype2 = await db.addCourseRevision(stored.id, {
      fileName: 'løyper v02.ppen',
      event: tomLøype(),
      buffer: new ArrayBuffer(8),
      note: 'Flyttet 12 etter befaring',
    })
    const kart2 = await db.addMapRevision(stored.id, {
      fileName: 'kart v02.ocd',
      buffer: new ArrayBuffer(16),
    })
    await db.saveEvent({
      ...stored,
      courseRevId: løype2.id,
      mapRevId: kart2.id,
    })

    return { stored, løype2, kart2 }
  }

  it('sletter filene til de gamle versjonene', async () => {
    const db = await friskDb()
    const { stored, løype2, kart2 } = await medToVersjoner(db, '2024-06-01')

    expect(await db.pruneOldEventFiles(NÅ)).toEqual({ events: 1, files: 2 })
    expect(await db.getCourseFile(stored.courseRevId)).toBeUndefined()
    expect(await db.getMap(stored.mapRevId)).toBeUndefined()
    // Nyeste av hver art står igjen, så arrangementet kan åpnes og lastes ned.
    expect(await db.getCourseFile(løype2.id)).toBeDefined()
    expect(await db.getMap(kart2.id)).toBeDefined()
  })

  it('beholder historikken selv om filene går', async () => {
    const db = await friskDb()
    const { stored } = await medToVersjoner(db, '2024-06-01')
    await db.pruneOldEventFiles(NÅ)

    const revisjoner = await db.listRevisions(stored.id)
    expect(revisjoner).toHaveLength(4)
    expect(
      revisjoner.find((r) => r.kind === 'løype' && r.n === 2)?.note,
    ).toBe('Flyttet 12 etter befaring')
  })

  it('lar et arrangement som ikke er ett år gammelt være', async () => {
    const db = await friskDb()
    const { stored } = await medToVersjoner(db, '2026-06-01')

    expect(await db.pruneOldEventFiles(NÅ)).toEqual({ events: 0, files: 0 })
    expect(await db.getMap(stored.mapRevId)).toBeDefined()
  })

  it('beholder filene til versjonene som er i bruk', async () => {
    // Her er versjon 1 fortsatt tatt i bruk. Slettes kartet den peker på, kan
    // arrangementet ikke åpnes i det hele tatt.
    const db = await friskDb()
    const stored = await db.createEvent({
      title: 'Heimby-løpet',
      eventDate: '2024-06-01',
      event: tomLøype(),
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'kart.ocd',
      mapBuffer: new ArrayBuffer(16),
    })
    const kart2 = await db.addMapRevision(stored.id, {
      fileName: 'kart v02.ocd',
      buffer: new ArrayBuffer(16),
    })

    expect((await db.pruneOldEventFiles(NÅ)).files).toBe(0)
    expect(await db.getMap(stored.mapRevId)).toBeDefined()
    expect(await db.getMap(kart2.id)).toBeDefined()
  })

  it('rører ikke et arrangement som bare har én versjon av hver art', async () => {
    const db = await friskDb()
    await db.createEvent({
      title: 'Heimby-løpet',
      eventDate: '2020-06-01',
      event: tomLøype(),
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'kart.ocd',
      mapBuffer: new ArrayBuffer(16),
    })

    expect(await db.pruneOldEventFiles(NÅ)).toEqual({ events: 0, files: 0 })
  })

  it('tar bort nedlastingen for versjonene som er ryddet', async () => {
    const db = await friskDb()
    const { stored, løype2, kart2 } = await medToVersjoner(db, '2024-06-01')
    await db.pruneOldEventFiles(NÅ)

    const nedlastbare = await db.listDownloadable(stored.id)
    expect([...nedlastbare].sort()).toEqual([kart2.id, løype2.id].sort())
  })

  it('svarer på om en revisjon har fil uten å lese den', async () => {
    const db = await friskDb()
    const { stored, kart2 } = await medToVersjoner(db, '2024-06-01')
    const gammeltKart = (await db.getRevision(stored.mapRevId))!
    await db.pruneOldEventFiles(NÅ)

    expect(await db.hasRevisionFile(gammeltKart)).toBe(false)
    expect(await db.hasRevisionFile((await db.getRevision(kart2.id))!)).toBe(true)
  })

  it('gjør ingenting andre gang', async () => {
    const db = await friskDb()
    await medToVersjoner(db, '2024-06-01')

    expect((await db.pruneOldEventFiles(NÅ)).files).toBe(2)
    expect(await db.pruneOldEventFiles(NÅ)).toEqual({ events: 0, files: 0 })
  })

  it('tåler en base uten arrangementer', async () => {
    const db = await friskDb()
    expect(await db.pruneOldEventFiles(NÅ)).toEqual({ events: 0, files: 0 })
  })
})

describe('streng modus', () => {
  /** Et nytt arrangement, til å se hva sikringen står på når det opprettes. */
  async function nyttArrangement(db: Awaited<ReturnType<typeof friskDb>>) {
    return db.createEvent({
      title: 'Heimby-løpet',
      eventDate: '2026-08-01',
      event: {
        title: 'Heimby-løpet',
        mapFile: 'kart.ocd',
        mapScale: 10000,
        controls: [],
        courses: [],
      },
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'kart.ocd',
      mapBuffer: new ArrayBuffer(16),
    })
  }

  it('følger arrangementet, ikke enheten', async () => {
    // To arrangementer i samme telefon skal kunne ha hver sin sikring: et
    // kretsløp vil ha den, en treningsløype vil helst slippe.
    const db = await friskDb()
    const kretsløp = await nyttArrangement(db)
    await db.saveEvent({ ...kretsløp, strengModus: false })

    const trening = await nyttArrangement(db)

    expect((await db.getEvent(kretsløp.id))?.strengModus).toBe(false)
    expect((await db.getEvent(trening.id))?.strengModus).toBe(true)
  })
})

describe('småting', () => {
  it('husker verdier på tvers av oppslag', async () => {
    const db = await friskDb()
    await db.setMeta('navn', 'Ståle')
    expect(await db.getMeta<string>('navn')).toBe('Ståle')
    expect(await db.getMeta('finnes-ikke')).toBeUndefined()
  })

  it('sorterer arrangementer med det sist endrede først', async () => {
    const db = await friskDb()
    const base = { eventDate: '2025-08-01', courseRevId: 'c', mapRevId: 'm', controlCount: 0 }
    await db.saveEvent({
      ...base,
      id: 'a',
      title: 'A',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    })
    await db.saveEvent({
      ...base,
      id: 'b',
      title: 'B',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-06-01T00:00:00.000Z',
    })

    expect((await db.listEvents()).map((e) => e.id)).toEqual(['b', 'a'])
  })
})

describe('kommentarer fra de andre i klubben', () => {
  const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
    id: 'a1',
    eventId: 'ev1',
    geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
    text: 'For tett her',
    at: '2026-08-22T10:00:00.000Z',
    status: 'åpen',
    replies: [],
    ...over,
  })
  const svar = (at: string, text: string) => ({ at, text, by: 'Kari N.' })

  it('tar imot en nyere utgave', async () => {
    const db = await friskDb()
    await db.putAnnotation(kommentar())

    const endret = await db.mergeRemoteAnnotations('ev1', [
      kommentar({ status: 'løst', at: '2026-08-22T12:00:00.000Z' }),
    ])

    expect(endret).toBe(1)
    expect((await db.listAnnotations('ev1'))[0].status).toBe('løst')
  })

  it('lar vår egen utgave stå når den som kommer inn er eldre', async () => {
    const db = await friskDb()
    await db.putAnnotation(kommentar({ text: 'Vår', at: '2026-08-22T12:00:00.000Z' }))

    const endret = await db.mergeRemoteAnnotations('ev1', [
      kommentar({ text: 'Gammel' }),
    ])

    expect(endret).toBe(0)
    expect((await db.listAnnotations('ev1'))[0].text).toBe('Vår')
  })

  it('tar imot et svar selv om utgaven ikke er nyere enn vår', async () => {
    // Kari svarte uten dekning klokka elleve. Vi redigerte klokka tolv og
    // sendte først. Serveren flettet svaret hennes inn uten å flytte
    // tidspunktet, så det som kommer tilbake er like nytt som vårt — og ble
    // tidligere forkastet, med svaret.
    const db = await friskDb()
    const vår = kommentar({ text: 'Vår', at: '2026-08-22T12:00:00.000Z' })
    await db.putAnnotation(vår)

    const endret = await db.mergeRemoteAnnotations('ev1', [
      { ...vår, replies: [svar('2026-08-22T11:00:00.000Z', 'Flytter den')] },
    ])

    expect(endret).toBe(1)
    const [lagret] = await db.listAnnotations('ev1')
    expect(lagret.text).toBe('Vår')
    expect(lagret.replies.map((r) => r.text)).toEqual(['Flytter den'])
  })

  it('mister ikke et svar vi har når en nyere utgave kommer inn uten det', async () => {
    const db = await friskDb()
    await db.putAnnotation(
      kommentar({ replies: [svar('2026-08-22T10:30:00.000Z', 'Enig')] }),
    )

    await db.mergeRemoteAnnotations('ev1', [
      kommentar({ status: 'løst', at: '2026-08-22T12:00:00.000Z' }),
    ])

    const [lagret] = await db.listAnnotations('ev1')
    expect(lagret.status).toBe('løst')
    expect(lagret.replies.map((r) => r.text)).toEqual(['Enig'])
  })

  it('tar imot en sletting selv om vi har redigert senere', async () => {
    const db = await friskDb()
    const vår = kommentar({ text: 'Vår', at: '2026-08-22T12:00:00.000Z' })
    await db.putAnnotation(vår)

    const endret = await db.mergeRemoteAnnotations('ev1', [
      { ...vår, deletedAt: '2026-08-22T11:00:00.000Z' },
    ])

    expect(endret).toBe(1)
    expect(await db.listAnnotations('ev1')).toHaveLength(0)
  })

  it('teller ikke en utgave vi alt har som en endring', async () => {
    const db = await friskDb()
    const vår = kommentar({ replies: [svar('2026-08-22T10:30:00.000Z', 'Enig')] })
    await db.putAnnotation(vår)
    expect(await db.mergeRemoteAnnotations('ev1', [vår])).toBe(0)
  })

  it('stempler en sletting så den når laget, og husker når lappen ble skrevet', async () => {
    const db = await friskDb()
    await db.putAnnotation(kommentar())
    await db.deleteAnnotation('a1')

    const sendt = (await db.getOutbox('ev1')).at(-1)!.annotation!
    expect(sendt.deletedAt).toBeDefined()
    expect(sendt.at > '2026-08-22T10:00:00.000Z').toBe(true)
    expect(sendt.skrevet).toBe('2026-08-22T10:00:00.000Z')
  })
})

describe('oppgavene laget gir hverandre', () => {
  const oppgave = (id: string, at: string, over = {}) => ({
    id,
    eventId: 'ev1',
    trinn: 'kontrollert' as const,
    tekst: 'Batterinivået på postenheten er lest av',
    n: 0,
    at,
    ...over,
  })

  it('legger nye oppgaver i utgående kø, så laget får dem', async () => {
    const db = await friskDb()
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))

    expect(await db.listOppgaver('ev1')).toHaveLength(1)
    expect(await db.getOutbox('ev1')).toHaveLength(1)
  })

  it('fjerner en oppgave med en gravstein, ikke ved å slette raden', async () => {
    // En hard sletting overlever ikke synkronisering: de andre enhetene vet
    // ingenting om at raden er borte, og sender oppgaven tilbake.
    const db = await friskDb()
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))
    await db.deleteOppgave('o1')

    expect(await db.listOppgaver('ev1')).toHaveLength(0)
    // To køposter: den som la den til, og den som fjernet den igjen.
    expect(await db.getOutbox('ev1')).toHaveLength(2)
    expect((await db.getOutbox('ev1'))[1].oppgave?.deletedAt).toBeTruthy()
  })

  it('tar imot nyere oppgaver fra de andre i klubben', async () => {
    const db = await friskDb()
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))

    const endret = await db.mergeRemoteOppgaver('ev1', [
      oppgave('o1', '2026-08-22T12:00:00.000Z', { tekst: 'Sjekk batteriet' }),
    ])

    expect(endret).toBe(1)
    expect((await db.listOppgaver('ev1'))[0].tekst).toBe('Sjekk batteriet')
  })

  it('forkaster oppgaver som er eldre enn det vi alt har', async () => {
    const db = await friskDb()
    await db.putOppgave(oppgave('o1', '2026-08-22T12:00:00.000Z'))

    const endret = await db.mergeRemoteOppgaver('ev1', [
      oppgave('o1', '2026-08-22T06:00:00.000Z', { tekst: 'Gammel tekst' }),
    ])

    expect(endret).toBe(0)
    expect((await db.listOppgaver('ev1'))[0].tekst).not.toBe('Gammel tekst')
  })

  it('tar imot en fjerning selv om vi har skrevet om oppgaven senere', async () => {
    // Serveren lar fjerningen stå og beholder vårt tidspunkt, så utgaven som
    // kommer tilbake er like ny som vår. Uten dette ble oppgaven stående her,
    // og bare her.
    const db = await friskDb()
    const vår = oppgave('o1', '2026-08-22T12:00:00.000Z', { tekst: 'Omskrevet' })
    await db.putOppgave(vår)

    const endret = await db.mergeRemoteOppgaver('ev1', [
      { ...vår, deletedAt: '2026-08-22T11:00:00.000Z' },
    ])

    expect(endret).toBe(1)
    expect(await db.listOppgaver('ev1')).toHaveLength(0)
  })

  it('legger ikke andres oppgaver i vår egen utgående kø', async () => {
    const db = await friskDb()
    await db.mergeRemoteOppgaver('ev1', [
      oppgave('o1', '2026-08-22T10:00:00.000Z'),
    ])
    expect(await db.getOutbox('ev1')).toHaveLength(0)
  })

  it('holder arrangementene fra hverandre', async () => {
    const db = await friskDb()
    await db.putOppgave(oppgave('o1', '2026-08-22T10:00:00.000Z'))
    await db.putOppgave(
      oppgave('o2', '2026-08-22T10:00:00.000Z', { eventId: 'ev2' }),
    )

    expect(await db.listOppgaver('ev1')).toHaveLength(1)
    expect(await db.listOppgaver('ev2')).toHaveLength(1)
  })
})

describe('feltdata gjennom et programbytte', () => {
  const post = (id: string, code: string, x: number, y: number) => ({
    id,
    kind: 'normal' as const,
    code,
    x,
    y,
    descriptions: [],
  })

  /** Samme to poster, navngitt slik hvert av programmene gjør det. */
  const ppen: EventData = {
    title: 'Sommercup',
    mapFile: 'heimby.ocd',
    mapScale: 10000,
    controls: [post('pp:11', '31', 200, 200), post('pp:12', '32', 200, 300)],
    courses: [],
  }
  const ocad: EventData = {
    ...ppen,
    controls: [post('ocad:31', '31', 200, 200), post('ocad:32', '32', 200, 300)],
  }

  async function medPpenVersjon(db: typeof import('./db')) {
    return db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-08-29',
      event: ppen,
      courseFileName: 'sommercup.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'heimby.ocd',
      mapBuffer: new ArrayBuffer(8),
    })
  }

  it('flytter avkryssing og kommentar over på de nye id-ene', async () => {
    const db = await friskDb()
    const ev = await medPpenVersjon(db)

    await db.putStatus(ev.id, {
      controlId: 'pp:11',
      state: 'utsatt',
      at: '2026-08-20T10:00:00.000Z',
      by: 'Ståle G.',
    })
    await db.putAnnotation({
      id: 'a1',
      eventId: ev.id,
      geometry: { kind: 'lapp', at: { x: 200, y: 200 } },
      text: 'Hengt litt lavt',
      controlId: 'pp:11',
      at: '2026-08-20T10:00:00.000Z',
      status: 'åpen',
      replies: [],
    })

    const { flyttet } = kobleOm(ppen, ocad)
    const flyttetAntall = await db.flyttFeltdata(ev.id, flyttet)

    expect(flyttetAntall).toEqual({ statuser: 1, kommentarer: 1 })
    const statuser = await db.getStatuses(ev.id)
    expect(statuser.map((s) => s.controlId)).toEqual(['ocad:31'])
    expect(statuser[0].state).toBe('utsatt')
    expect((await db.listAnnotations(ev.id))[0].controlId).toBe('ocad:31')
  })

  it('lar en post som er tatt ut av løypa beholde det som er skrevet om den', async () => {
    const db = await friskDb()
    const ev = await medPpenVersjon(db)
    await db.putStatus(ev.id, { controlId: 'pp:99', state: 'utsatt' })

    await db.flyttFeltdata(ev.id, kobleOm(ppen, ocad).flyttet)

    expect((await db.getStatuses(ev.id)).map((s) => s.controlId)).toEqual(['pp:99'])
  })

  it('rører ingenting når ingen poster byttet id', async () => {
    const db = await friskDb()
    const ev = await medPpenVersjon(db)
    await db.putStatus(ev.id, { controlId: 'pp:11', state: 'utsatt' })

    expect(await db.flyttFeltdata(ev.id, new Map())).toEqual({
      statuser: 0,
      kommentarer: 0,
    })
    expect((await db.getStatuses(ev.id)).map((s) => s.controlId)).toEqual(['pp:11'])
  })

  it('oversetter status som kommer inn fra en som går med forrige versjon', async () => {
    // Den i skogen har ennå ikke byttet, og krysser av på Purple Pen-id-en.
    // Uten oversettelsen ville arbeidet landet på en post ingen kjenner.
    const db = await friskDb()
    const ev = await medPpenVersjon(db)
    const ny = await db.addCourseRevision(ev.id, {
      fileName: 'sommercup.ocd',
      event: ocad,
      buffer: new ArrayBuffer(8),
    })
    await db.saveEvent({ ...ev, courseRevId: ny.id })

    const endret = await db.mergeRemoteStatuses(ev.id, [
      {
        controlId: 'pp:12',
        state: 'utsatt',
        at: '2026-08-21T10:00:00.000Z',
        by: 'Kari',
      },
    ])

    expect(endret).toBe(1)
    expect((await db.getStatuses(ev.id)).map((s) => s.controlId)).toEqual(['ocad:32'])
  })

  it('lar status på en post løypa kjenner passere urørt', async () => {
    const db = await friskDb()
    const ev = await medPpenVersjon(db)

    await db.mergeRemoteStatuses(ev.id, [
      { controlId: 'pp:11', state: 'utsatt', at: '2026-08-21T10:00:00.000Z' },
    ])

    expect((await db.getStatuses(ev.id)).map((s) => s.controlId)).toEqual(['pp:11'])
  })
})

describe('varig lagring', () => {
  const sett = (storage: unknown) =>
    Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })

  afterEach(() => {
    delete (navigator as { storage?: unknown }).storage
  })

  it('ber om varig lagring når den ikke alt er det', async () => {
    const persist = vi.fn(async () => true)
    sett({ persisted: async () => false, persist })
    const { beOmVarigLagring } = await import('./db')
    expect(await beOmVarigLagring()).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('spør ikke på nytt når lagringen alt er varig', async () => {
    const persist = vi.fn(async () => true)
    sett({ persisted: async () => true, persist })
    const { beOmVarigLagring } = await import('./db')
    expect(await beOmVarigLagring()).toBe(true)
    expect(persist).not.toHaveBeenCalled()
  })

  it('tåler en nettleser uten, og en som feiler', async () => {
    const { beOmVarigLagring } = await import('./db')
    sett(undefined)
    expect(await beOmVarigLagring()).toBe(false)
    sett({
      persist: async () => {
        throw new Error('nei')
      },
    })
    expect(await beOmVarigLagring()).toBe(false)
  })
})

describe('kart fra kartarkivet uten retten til kartfilene', () => {
  const tomLøype = (): EventData => ({
    title: 'Kolsåsløpet',
    mapFile: 'kolsas.ocd',
    mapScale: 10000,
    controls: [],
    courses: [],
  })

  async function medArkivkart(rett: boolean) {
    const db = await friskDb()
    const kartfilrett = await import('./kartfilrett')
    kartfilrett.settKartfilrett(rett)
    const stored = await db.createEvent({
      title: 'Kolsåsløpet',
      eventDate: '2026-06-01',
      event: tomLøype(),
      courseFileName: 'løyper.ppen',
      courseBuffer: new ArrayBuffer(8),
      mapFileName: 'kolsas.ocd',
      mapBuffer: new Uint8Array([1, 2, 3]).buffer,
      arkivkart: 'k1',
    })
    const rå = await openDB('controlcheck')
    const lagret = await rå.get('maps', stored.mapRevId)
    rå.close()
    return { db, kartfilrett, stored, lagret }
  }

  it('lagrer ikke fila på enheten, men holder den i minnet', async () => {
    const { db, stored, lagret } = await medArkivkart(false)
    expect(lagret).toBeUndefined()
    const kart = await db.getMap(stored.mapRevId)
    expect(new Uint8Array(kart!.buffer)).toEqual(new Uint8Array([1, 2, 3]))
    expect(await db.listDownloadable(stored.id)).toContain(stored.mapRevId)
  })

  it('henter fila fra serveren igjen når den ikke er i minnet', async () => {
    const { db, kartfilrett, stored } = await medArkivkart(false)
    kartfilrett.glemIMinnet(stored.mapRevId)
    const henter = vi.fn(async () => new Uint8Array([9]).buffer)
    kartfilrett.settKartfilhenter(henter)
    expect(new Uint8Array((await db.getMap(stored.mapRevId))!.buffer)).toEqual(new Uint8Array([9]))
    expect(henter).toHaveBeenCalledTimes(1)
    // Nå ligger den i minnet.
    await db.getMap(stored.mapRevId)
    expect(henter).toHaveBeenCalledTimes(1)

    kartfilrett.glemIMinnet(stored.mapRevId)
    kartfilrett.settKartfilhenter(async () => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
    await expect(db.getMap(stored.mapRevId)).rejects.toThrow(kartfilrett.LÅST_UTEN_NETT)
    kartfilrett.settKartfilhenter(null)
  })

  it('lagrer fila som før med retten, og rydder den bort når retten tas', async () => {
    const { db, stored, lagret } = await medArkivkart(true)
    expect(lagret).toBeDefined()
    // Det som er regnet ut av kartet, er kartet i ny form, og følger fila.
    const ferdige = await import('./ferdigkart')
    const mørke = { minX: 0, maxY: 1, celle: 1, kolonner: 1, rader: 1, verdi: new Uint8Array([7]) }
    await ferdige.huskFerdigMørke(stored.mapRevId, mørke, async () => true)
    await ferdige.huskFerdigMørke('et annet kart', mørke, async () => true)
    await db.ryddKartfilerEtterRett(false)
    expect(await ferdige.finnFerdigMørke(stored.mapRevId)).toBeNull()
    expect((await ferdige.finnFerdigMørke('et annet kart'))?.kolonner).toBe(1)
    const rå = await openDB('controlcheck')
    expect(await rå.get('maps', stored.mapRevId)).toBeUndefined()
    rå.close()
    // Den åpne fila står i minnet, så kartet kan vises videre.
    expect(await db.getMap(stored.mapRevId)).toBeDefined()
    await db.ryddKartfilerEtterRett(true)
    const igjen = await openDB('controlcheck')
    expect(await igjen.get('maps', stored.mapRevId)).toBeDefined()
    igjen.close()
  })
})

describe('utkast som ikke er lagret som versjon', () => {
  it('har ett per versjon, så et nytt aldri skriver over et annet', async () => {
    const db = await friskDb()
    await db.skrivUtkast('kartutkast', 'ev1', 'v1', { a: 1 })
    await db.skrivUtkast('kartutkast', 'ev1', 'v2', { a: 2 })
    expect(await db.lesUtkast('kartutkast', 'ev1', 'v1')).toEqual({ a: 1 })
    expect(await db.lesUtkast('kartutkast', 'ev1', 'v2')).toEqual({ a: 2 })
    expect(await db.lesUtkast('løypeutkast', 'ev1', 'v1')).toBeNull()

    await db.skrivUtkast('kartutkast', 'ev1', 'v1', { a: 3 })
    expect(await db.lesAlleUtkast('kartutkast', 'ev1')).toEqual([
      { rev: 'v1', utkast: { a: 3 } },
      { rev: 'v2', utkast: { a: 2 } },
    ])
  })

  it('tar bort bare det som gjelder versjonen, og det som er flyttet fra andre', async () => {
    const db = await friskDb()
    await db.skrivUtkast('kartutkast', 'ev1', 'v1', { a: 1 })
    await db.skrivUtkast('kartutkast', 'ev1', 'v2', { a: 2 })
    await db.skrivUtkast('kartutkast', 'ev1', 'v2', null)
    expect(await db.lesAlleUtkast('kartutkast', 'ev1')).toEqual([{ rev: 'v1', utkast: { a: 1 } }])

    await db.skrivUtkast('kartutkast', 'ev1', 'v3', { a: 3 }, { flyttetFra: ['v1'] })
    expect(await db.lesAlleUtkast('kartutkast', 'ev1')).toEqual([{ rev: 'v3', utkast: { a: 3 } }])
  })

  it('leser utkastet en eldre utgave av appen lagret', async () => {
    const db = await friskDb()
    await db.setMeta('løypeutkast:ev1', { rev: 'v1', utkast: { a: 1 } })
    expect(await db.lesUtkast('løypeutkast', 'ev1', 'v1')).toEqual({ a: 1 })
  })
})
