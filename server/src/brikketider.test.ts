// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  type Løpsløype,
  type Løpsresultat,
  brikkekobling,
  lesEventorId,
  lesEventorPerson,
  medBrikketider,
} from '../../src/lib/klokkelop.ts'
import {
  brikkeresultater,
  IkkeKoblet,
  arrangørResultatUrl,
  lagBrikkehenter,
  lagArrangørløpoppslag,
  lesResultatliste,
  lesTidspunkt,
  resultatsignatur,
  TID_HODE,
} from './brikketider.ts'
import { Klokkeløplager } from './klokkelop.ts'
import { Store } from './store.ts'
import { SIGNATUR_HODE } from './varsel.ts'

const person = (
  id: string,
  given: string,
  family: string,
  resultat: string,
) => `<PersonResult>
      <Person><Id type="NOR">${id}</Id><Name><Family>${family}</Family><Given>${given}</Given></Name></Person>
      <Organisation><Id>189</Id><Name>Heimby OK</Name></Organisation>
      ${resultat}
    </PersonResult>`

const splitter = (s: [string, number | null][]) =>
  s
    .map(([kode, tid]) =>
      tid === null
        ? `<SplitTime status="Missing"><ControlCode>${kode}</ControlCode></SplitTime>`
        : `<SplitTime><ControlCode>${kode}</ControlCode><Time>${tid}</Time></SplitTime>`,
    )
    .join('')

const LISTE = `<?xml version="1.0" encoding="UTF-8"?>
<ResultList xmlns="http://www.orienteering.org/datastandard/3.0" iofVersion="3.0" status="Complete">
  <Event><Id>19876</Id><Name>Sommercup 4</Name></Event>
  <ClassResult>
    <Class><Id>1</Id><Name>H 21</Name></Class>
    ${person(
      '4711',
      'Ola',
      'Nordmann',
      `<Result><StartTime>2026-07-29T18:00:00+02:00</StartTime><FinishTime>2026-07-29T18:25:00+02:00</FinishTime>
        <Time>1500</Time><Position>1</Position><Status>OK</Status>
        ${splitter([['31', 300], ['032', 700], ['33', 1200]])}
        <SplitTime status="Additional"><ControlCode>99</ControlCode><Time>800</Time></SplitTime>
        <OverallResult><Time>9999</Time><Status>OK</Status></OverallResult></Result>`,
    )}
    ${person(
      '4712',
      'Kari',
      'Nordmann',
      `<Result><StartTime>2026-07-29T18:02:00</StartTime><Status>MissingPunch</Status>
        ${splitter([['31', 320], ['32', null], ['33', 1300]])}</Result>`,
    )}
    ${person('4713', 'Per', 'Hansen', '<Result><Status>DidNotStart</Status></Result>')}
  </ClassResult>
  <ClassResult>
    <Class><Id>2</Id><Name>D 13</Name></Class>
    ${person(
      '4714',
      'Lise',
      'Berg',
      `<Result><StartTime>2026-07-29T18:10:00+02:00</StartTime><Time>900</Time><Status>OK</Status>
        ${splitter([['41', 400], ['42', 800]])}</Result>`,
    )}
  </ClassResult>
</ResultList>`

const LØYPE_A: Løpsløype = {
  id: 'A',
  navn: 'A',
  lengde: 3000,
  poster: [
    ['S1', 58.1, 8.0, 's'],
    ['31', 58.11, 8.0, 'p'],
    ['32', 58.12, 8.0, 'p'],
    ['33', 58.13, 8.0, 'p'],
    ['F1', 58.14, 8.0, 'm'],
  ],
  klasser: ['H21', 'D21'],
}
const LØYPE_B: Løpsløype = {
  id: 'B',
  navn: 'B',
  lengde: 2000,
  poster: [
    ['S1', 58.1, 8.0, 's'],
    ['51', 58.11, 8.0, 'p'],
    ['52', 58.12, 8.0, 'p'],
    ['F1', 58.14, 8.0, 'm'],
  ],
  klasser: ['D13'],
}

describe('resultatlista fra Eventor', () => {
  it('leser løperne, klassen, starten, tiden og strekktidene, uten stemplinger utenfor løypa', () => {
    const løpere = lesResultatliste(LISTE)
    expect(løpere.map((l) => l.navn)).toEqual(['Ola Nordmann', 'Kari Nordmann', 'Per Hansen', 'Lise Berg'])
    const [ola, kari] = løpere
    expect(ola).toMatchObject({ personId: '4711', klasse: 'H 21' })
    expect(ola.løp[0]).toEqual({
      dato: '2026-07-29',
      start: Date.parse('2026-07-29T16:00:00Z'),
      tid: 1500,
      status: 'OK',
      splitter: [
        { kode: '31', tid: 300 },
        { kode: '032', tid: 700 },
        { kode: '33', tid: 1200 },
      ],
    })
    // Uten tid i løpet tas den ikke fra et strekk. Uten sone er det norsk tid.
    expect(kari.løp[0]).toMatchObject({ tid: null, status: 'MissingPunch', start: Date.parse('2026-07-29T16:02:00Z') })
    expect(kari.løp[0].splitter[1]).toEqual({ kode: '32', tid: null })
  })

  it('tåler navnerom foran elementene og avviser noe som ikke er en resultatliste', () => {
    const medPrefiks = LISTE.replace(/<(\/?)(\w)/g, '<$1iof:$2').replace('<iof:?xml', '<?xml')
    expect(lesResultatliste(medPrefiks)).toHaveLength(4)
    expect(() => lesResultatliste('<StartList></StartList>')).toThrow()
  })

  it('leser tidspunkter uten sone som norsk tid, også om vinteren', () => {
    expect(lesTidspunkt('2026-01-10T12:00:00')).toBe(Date.parse('2026-01-10T11:00:00Z'))
    expect(lesTidspunkt('2026-07-10T12:00:00')).toBe(Date.parse('2026-07-10T10:00:00Z'))
  })
})

describe('brikketidene i klokkeløpet', () => {
  const nå = 1_800_000_000_000
  const { resultater, utenLøype } = brikkeresultater([LØYPE_A, LØYPE_B], lesResultatliste(LISTE), {
    dato: '2026-07-29',
    nå,
  })

  it('fører hver løper i løypa med de samme postkodene, med klassen slik løypa skriver den', () => {
    const ola = resultater.find((r) => r.navn === 'Ola Nordmann')
    expect(ola).toEqual({
      id: 'eventor-4711',
      navn: 'Ola Nordmann',
      klubb: 'Heimby OK',
      eventorPerson: '4711',
      løype: 'A',
      løypenavn: 'A',
      klasse: 'H21',
      start: Date.parse('2026-07-29T16:00:00Z') / 1000,
      tider: [300, 700, 1200, 1500],
      manuelle: [],
      ferdig: true,
      oppdatert: nå,
      kilde: 'eventor',
    })
  })

  it('gir ingen tid i mål for den som ikke er godkjent, og hopper over den som ikke startet', () => {
    const kari = resultater.find((r) => r.navn === 'Kari Nordmann')!
    expect(kari.tider).toEqual([320, null, 1300, null])
    expect(resultater.some((r) => r.navn === 'Per Hansen')).toBe(false)
  })

  it('bruker klassen og antall poster når kodene ikke stemmer, og teller resten', () => {
    // D 13 har 41 og 42 i Eventor, 51 og 52 i løypa: rettet i skogen.
    expect(resultater.find((r) => r.navn === 'Lise Berg')).toMatchObject({ løype: 'B', klasse: 'D13', tider: [400, 800, 900] })
    expect(utenLøype).toBe(0)
    const utenKlasse = brikkeresultater([{ ...LØYPE_B, klasser: [] }], lesResultatliste(LISTE), { dato: null, nå })
    expect(utenKlasse.resultater).toHaveLength(0)
    expect(utenKlasse.utenLøype).toBe(3)
  })
})

describe('det som vises', () => {
  const r = (id: string, navn: string, kilde?: 'fil' | 'eventor', løype = 'A'): Løpsresultat => ({
    id,
    navn,
    løype,
    løypenavn: løype,
    start: 1,
    tider: [1],
    manuelle: [],
    ferdig: true,
    oppdatert: 1,
    ...(kilde ? { kilde } : {}),
  })

  it('slår sammen klokka og brikka for samme løper i samme løype, og merker at sporet finnes', () => {
    const vist = medBrikketider([
      r('klokke', 'ola  nordmann'),
      r('eventor-1', 'Ola Nordmann', 'eventor'),
      r('eventor-2', 'Kari Nordmann', 'eventor'),
      r('fil-1', 'Kari Nordmann', 'fil', 'B'),
    ])
    expect(vist.map((x) => [x.id, x.spor ?? false])).toEqual([
      ['eventor-1', true],
      ['eventor-2', false],
      ['fil-1', false],
    ])
  })

  it('kobler klokker som bare heter «Løper» til brikketidene på starten og postene', () => {
    const { resultater: brikke } = brikkeresultater([LØYPE_A], lesResultatliste(LISTE), { dato: '2026-07-29', nå: 1 })
    const ola = brikke.find((b) => b.navn === 'Ola Nordmann')!
    const kari = brikke.find((b) => b.navn === 'Kari Nordmann')!
    const klokke = (id: string, start: number, tider: (number | null)[]): Løpsresultat => ({
      ...r(id, 'Løper'),
      start,
      tider,
    })
    const alle = [
      ...brikke,
      // Ola, et par sekunder fra brikka ved hver post.
      klokke('k1', ola.start + 5, [295, 702, 1190, 1490]),
      // Kari, uten mål på brikka: starten og to poster er nok.
      klokke('k2', kari.start + 3, [318, 650, 1302, 1550]),
      // En som løp samme løype en time senere.
      klokke('k3', ola.start + 3600, [300, 700, 1200, 1500]),
      // En som bare stemplet mål: for lite å kjenne igjen.
      klokke('k4', ola.start, [null, null, null, 1500]),
    ]
    const kobling = brikkekobling(alle)
    expect(kobling.get('k1')?.navn).toBe('Ola Nordmann')
    expect(kobling.get('k2')?.navn).toBe('Kari Nordmann')
    expect(kobling.has('k3')).toBe(false)
    expect(kobling.has('k4')).toBe(false)
    const vist = medBrikketider(alle)
    expect(vist.map((x) => x.id).sort()).toEqual(['eventor-4711', 'eventor-4712', 'k3', 'k4'])
    expect(vist.find((x) => x.id === 'eventor-4711')?.spor).toBe(true)
  })

  it('gir hver løper med brikke høyst én klokke, den som passer best', () => {
    const { resultater: brikke } = brikkeresultater([LØYPE_A], lesResultatliste(LISTE), { dato: '2026-07-29', nå: 1 })
    const ola = brikke.find((b) => b.navn === 'Ola Nordmann')!
    const nær = { ...r('nær', 'Løper'), start: ola.start, tider: [300, 700, 1200, 1500] }
    const litt = { ...r('litt', 'Løper'), start: ola.start + 20, tider: [320, 720, 1220, 1520] }
    const kobling = brikkekobling([...brikke, litt, nær])
    expect(kobling.has('nær')).toBe(true)
    expect(kobling.has('litt')).toBe(false)
  })

  describe('i en fellesstart, der løperne følger hverandre tett', () => {
    const start = 1_785_000_000
    const løp = (id: string, navn: string, bak: number, kilde?: 'eventor' | 'fil'): Løpsresultat => ({
      ...r(id, navn, kilde),
      start,
      tider: [300 + bak, 700 + bak, 1200 + bak, 1500 + bak],
    })
    const kari = løp('b1', 'Kari Nordmann', 0, 'eventor')
    const vist = (...alle: Løpsresultat[]) => medBrikketider(alle).map((x) => x.id)

    it('lar en med et annet navn stå for seg, også når hen med brikke ikke har klokke', () => {
      expect(vist(kari, løp('k1', 'Kari Nordmann', 2), løp('k2', 'Per Lie', 8))).toEqual(['b1', 'k2'])
      expect(vist(kari, løp('k2', 'Per Lie', 8))).toEqual(['b1', 'k2'])
      // Samme etternavn er ikke samme løper.
      expect(vist(kari, løp('k2', 'Per Nordmann', 1))).toEqual(['b1', 'k2'])
    })

    it('tar ikke en klokke uten navn for å være løperen som alt har sin egen klokke', () => {
      expect(vist(kari, løp('k1', 'Kari Nordmann', 2), løp('k2', 'Løper', 8))).toEqual(['b1', 'k2'])
    })

    it('kjenner igjen løperen på et kortere navn, og på navnet uten norske bokstaver', () => {
      expect(vist(kari, løp('k1', 'Kari N', 3))).toEqual(['b1'])
      expect(vist(kari, løp('k1', 'nordmann, kari', 3))).toEqual(['b1'])
      expect(vist({ ...kari, navn: 'Bjørn Åge Sæther' }, løp('k1', 'Bjorn Saether', 3))).toEqual(['b1'])
    })

    it('slår sammen klokka og fila til den samme løperen', () => {
      expect(vist(kari, løp('k1', 'Løper', 2), løp('f1', 'Kari Nordmann', 3, 'fil'))).toEqual(['b1'])
    })
  })

  it('kobler på person-id-en i Eventor før navnet, og skiller like navn på klubben', () => {
    const brikkerad = (id: string, navn: string, klubb: string, person: string): Løpsresultat => ({
      ...r(id, navn, 'eventor'),
      klubb,
      eventorPerson: person,
    })
    const brikke = [
      brikkerad('b1', 'Ola Nordmann', 'Heimby OK', '101'),
      brikkerad('b2', 'Ola Nordmann', 'Heimby OK', '102'),
      brikkerad('b3', 'Kari Nordmann', 'Heimby OK', '201'),
      brikkerad('b4', 'Kari Nordmann', 'IL Imås', '202'),
    ]
    const kobling = brikkekobling([
      ...brikke,
      // Feil navn på klokka, men person-id-en avgjør.
      { ...r('k1', 'Løper'), eventorPerson: '102' },
      // To med samme navn i samme klubb, uten person-id: ingen gjetning.
      { ...r('k2', 'Ola Nordmann'), klubb: 'Heimby OK' },
      // Samme navn i to klubber: klubben avgjør.
      { ...r('k3', 'kari nordmann'), klubb: 'IL  Imås' },
      // Samme navn, men en annen person-id enn begge: ikke hen.
      { ...r('k4', 'Kari Nordmann'), eventorPerson: '999' },
      // Person-id-en i en annen løype teller ikke.
      { ...r('k5', 'Løper', undefined, 'B'), eventorPerson: '101' },
    ])
    expect(kobling.get('k1')?.id).toBe('b2')
    expect(kobling.has('k2')).toBe(false)
    expect(kobling.get('k3')?.id).toBe('b4')
    expect(kobling.has('k4')).toBe(false)
    expect(kobling.has('k5')).toBe(false)
  })

  it('leser person-id-en i Eventor bare som tall', () => {
    expect(lesEventorPerson(' 4711 ')).toBe('4711')
    expect(lesEventorPerson(4711)).toBe('4711')
    expect(lesEventorPerson('004711')).toBe('4711')
    expect(lesEventorPerson('0')).toBeNull()
    expect(lesEventorPerson('47a1')).toBeNull()
    expect(lesEventorPerson('')).toBeNull()
    expect(lesEventorPerson(undefined)).toBeNull()
  })

  it('leser løpet i Eventor fra lenka eller tallet', () => {
    expect(lesEventorId('https://eventor.orientering.no/Events/Show/19876')).toBe('19876')
    expect(lesEventorId('https://eventor.orientering.no/Events/ResultList?eventId=19876&groupBy=EventClass')).toBe('19876')
    expect(lesEventorId(' 19876 ')).toBe('19876')
    expect(lesEventorId('https://example.com/Events/Show/19876')).toBeNull()
    expect(lesEventorId('løpet')).toBeNull()
  })
})

describe('kildene', () => {
  it('spør arrangørsystemet ved siden av pinget, signert med tidspunktet', async () => {
    const kall: { url: string; hoder: Record<string, string> }[] = []
    const henter = lagBrikkehenter({
      arrangør: { varselUrl: 'http://arrangor:8080/api/loypelegging/varsel', hemmelighet: 'hemmelig' },
      nå: () => 1234,
      fetch: (async (url: URL, init: RequestInit) => {
        kall.push({ url: String(url), hoder: init.headers as Record<string, string> })
        return Response.json({ xml: LISTE, eventorId: '19876', dato: '2026-07-29' })
      }) as unknown as typeof fetch,
    })!
    expect(await henter('ev-1', null)).toEqual({ xml: LISTE, eventorId: '19876', dato: '2026-07-29', kilde: 'arrangør' })
    expect(kall[0].url).toBe('http://arrangor:8080/api/loypelegging/resultater/ev-1')
    expect(kall[0].hoder[SIGNATUR_HODE]).toBe(resultatsignatur('hemmelig', 'ev-1', 1234))
    expect(kall[0].hoder[TID_HODE]).toBe('1234')
    // Løpet verten har limt inn, går med.
    await henter('ev-1', '555')
    expect(kall[1].url).toBe('http://arrangor:8080/api/loypelegging/resultater/ev-1?eventorId=555')
  })

  it('slår opp løpet i Eventor i arrangørsystemet uten å hente resultatene', async () => {
    const kall: string[] = []
    const slå = lagArrangørløpoppslag({
      arrangør: { varselUrl: 'http://k/api/loypelegging/varsel', hemmelighet: 'h' },
      nå: () => 1,
      fetch: (async (url: URL) => {
        kall.push(String(url))
        return String(url).endsWith('/ev-1')
          ? Response.json({ eventorId: '25192', url: 'https://eventor.orientering.no/Events/Show/25192', lop: 'Heimby-cupen 3', dato: '2026-12-10' })
          : Response.json({ feil: 'Ikke koblet.' }, { status: 404 })
      }) as unknown as typeof fetch,
    })!
    expect(await slå('ev-1')).toEqual({
      eventorId: '25192',
      url: 'https://eventor.orientering.no/Events/Show/25192',
      løp: 'Heimby-cupen 3',
      dato: '2026-12-10',
    })
    expect(kall[0]).toBe('http://k/api/loypelegging/eventorlop/ev-1')
    expect(await slå('ev-2')).toEqual({ feil: 'Ikke koblet.' })
    expect(lagArrangørløpoppslag({})).toBeUndefined()
  })

  it('sier fra når arrangementet ikke er koblet i arrangørsystemet', async () => {
    const henter = lagBrikkehenter({
      arrangør: { varselUrl: 'http://k/api/loypelegging/varsel', hemmelighet: 'h' },
      fetch: (async () => Response.json({ feil: 'Ikke koblet.' }, { status: 404 })) as unknown as typeof fetch,
    })!
    await expect(henter('ev-1', null)).rejects.toBeInstanceOf(IkkeKoblet)
  })

  it('går rett til Eventor når løpet er oppgitt og serveren har en nøkkel', async () => {
    const kall: string[] = []
    const henter = lagBrikkehenter({
      arrangør: { varselUrl: 'http://k/api/loypelegging/varsel', hemmelighet: 'h' },
      eventor: { nøkkel: 'nøkkel', url: 'https://eventor.test' },
      fetch: (async (url: string) => {
        kall.push(String(url))
        return new Response(LISTE)
      }) as unknown as typeof fetch,
    })!
    expect((await henter('ev-1', '19876')).kilde).toBe('eventor')
    expect(kall).toEqual(['https://eventor.test/api/results/event/iofxml?eventId=19876&includeSplitTimes=true'])
    expect(arrangørResultatUrl('http://k/api/loypelegging/varsel', 'a b')).toBe('http://k/api/loypelegging/resultater/a%20b')
    expect(lagBrikkehenter({})).toBeUndefined()
  })
})

describe('lagringen', () => {
  let mappe: string
  let store: Store
  beforeEach(() => {
    mappe = mkdtempSync(join(tmpdir(), 'brikketider-'))
    store = new Store(mappe)
    store.opprettArrangement({ id: 'ev-1', shareCode: 'ABCD-EFGH', title: 'Løp', eventDate: '2026-07-29' })
  })
  afterEach(() => {
    store.close()
    rmSync(mappe, { recursive: true, force: true })
  })

  it('bytter ut brikketidene, lar klokka stå, og gir avspillingen brikketidene', () => {
    const lager = new Klokkeløplager(store.db, { nå: () => 1000 })
    const løp = lager.opprett(
      'ev-1',
      {
        tittel: 'Løp',
        radius: 20,
        dager: 1,
        løyper: [LØYPE_A],
        hjelp: true,
        visningFra: null,
        opplasting: 'klubb',
        offentlig: true,
      },
      () => false,
    )
    const klokke = lager.meld(løp, 'klokke-1', 'Ola Nordmann', {
      n: 0,
      l: 0,
      st: 1_785_340_810,
      t: [310, 720, 1190, 1490],
      m: [],
      h: [],
      f: true,
    })!
    const { resultater } = brikkeresultater([LØYPE_A], lesResultatliste(LISTE), { dato: '2026-07-29', nå: 1000 })
    const henting = { hentet: 1000, kilde: 'arrangør' as const, eventorId: '19876', antall: resultater.length, utenLøype: 0 }
    lager.settBrikketider(løp.id, resultater, henting)
    lager.settBrikketider(løp.id, resultater.slice(0, 1), henting)
    expect(lager.resultater(løp.id).map((r) => r.id).sort()).toEqual(['eventor-4711', 'klokke-1'])
    expect(lager.finn(løp.id)?.brikketider).toEqual(henting)

    const passeringer = lager.passeringer(løp.id, klokke.id)!
    const start = Date.parse('2026-07-29T16:00:00Z')
    expect(passeringer.kilde).toBe('brikke')
    expect(passeringer.navn).toBe('Ola Nordmann')
    expect(passeringer.tider).toEqual([start, start + 300_000, start + 700_000, start + 1_200_000, start + 1_500_000])

    expect(lager.settEventorId('ev-1', løp.id, '555')?.eventorId).toBe('555')
    expect(lager.settEventorId('ev-2', løp.id, '555')).toBeNull()
  })

  it('beholder rettelsene til verten når brikketidene hentes på nytt', () => {
    const lager = new Klokkeløplager(store.db, { nå: () => 1000 })
    const løp = lager.opprett(
      'ev-1',
      { tittel: 'Løp', radius: 20, dager: 1, løyper: [LØYPE_A], hjelp: true, visningFra: null, opplasting: 'klubb', offentlig: true },
      () => false,
    )
    const { resultater } = brikkeresultater([LØYPE_A], lesResultatliste(LISTE), { dato: '2026-07-29', nå: 1000 })
    const henting = { hentet: 1000, kilde: 'arrangør' as const, eventorId: '19876', antall: resultater.length, utenLøype: 0 }
    lager.settBrikketider(løp.id, resultater, henting)
    const kari = resultater.find((x) => x.navn === 'Kari Nordmann')!
    expect(kari.tider.at(-1)).toBeNull()
    lager.rett(løp.id, kari.id, { navn: 'Kari N. Nordmann', tider: [...kari.tider.slice(0, -1), 1555] }, () => null)
    lager.settBrikketider(løp.id, resultater, henting)
    const etter = lager.resultat(løp.id, kari.id)!
    expect(etter).toMatchObject({ navn: 'Kari N. Nordmann', rettet: [kari.tider.length - 1] })
    expect(etter.tider.at(-1)).toBe(1555)
    // Slettet kommer raden tilbake med den neste hentingen, uten rettelsene.
    lager.slettResultat(løp.id, kari.id)
    expect(lager.resultat(løp.id, kari.id)).toBeNull()
    lager.settBrikketider(løp.id, resultater, henting)
    expect(lager.resultat(løp.id, kari.id)).toEqual(kari)
  })
})
