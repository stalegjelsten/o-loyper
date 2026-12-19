// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  autentiserMotEventor,
  EventorNede,
  hentMedlemmer,
  lesEventorPerson,
  lesPersonliste,
  liste,
  rolleFraEventor,
} from './eventor.ts'

const personXml = (id: string, roller: string[], ekstra = '', klubb = '189') => `<?xml version="1.0" encoding="utf-8"?>
<Person sex="M">
  <PersonName><Family>Nordmann</Family><Given sequence="1">Ola</Given><Given sequence="2">Kristian</Given></PersonName>
  <PersonId>${id}</PersonId>
  ${ekstra}
  <Nationality><CountryId value="578" /></Nationality>
  ${roller.map((r) => `<Role><OrganisationId>189</OrganisationId><RoleTypeId>${r}</RoleTypeId></Role>`).join('')}
  <OrganisationId>${klubb}</OrganisationId>
</Person>`

const oppsett = { organisasjonId: '189', adminRoller: ['2'], superadminPersoner: [] as string[] }

describe('tolking av Eventor-personen', () => {
  it('leser navn, id, e-post, klubb og roller', () => {
    const person = lesEventorPerson(
      personXml('4711', ['1', '3'], '<Tele mailAddress="Ola@Example.com" mobilePhoneNumber="912 34 567" />'),
    )
    expect(person).toEqual({
      personId: '4711',
      navn: 'Ola Kristian Nordmann',
      epost: 'Ola@Example.com',
      organisasjonId: '189',
      roller: [
        { organisasjonId: '189', rolletype: '1' },
        { organisasjonId: '189', rolletype: '3' },
      ],
    })
  })

  it('tar ikke klubben fra en rolle når personen står i en annen klubb', () => {
    // Rollen står før personens egen klubb i fila, og har sin egen OrganisationId.
    const person = lesEventorPerson(personXml('1', ['1'], '', '4'))
    expect(person.organisasjonId).toBe('4')
  })

  it('finner klubben inne i Organisation, og løser opp tegn som er skrevet om', () => {
    const person = lesEventorPerson(`<Person>
      <PersonName><Family>Berg &amp; Dal</Family><Given>Kari</Given></PersonName>
      <PersonId>7</PersonId>
      <Organisation><OrganisationId>189</OrganisationId><Name>HOK</Name></Organisation>
    </Person>`)
    expect(person.navn).toBe('Kari Berg & Dal')
    expect(person.organisasjonId).toBe('189')
    expect(person.epost).toBeNull()
    expect(person.roller).toEqual([])
  })

  it('kaster når svaret ikke er en person', () => {
    expect(() => lesEventorPerson('<Feil/>')).toThrow()
    expect(() => lesEventorPerson('<Person><PersonName/></Person>')).toThrow()
  })
})

describe('rollen fra Eventor', () => {
  const rolle = (roller: string[], klubb = '189') =>
    rolleFraEventor(lesEventorPerson(personXml('1', roller, '', klubb)), oppsett)

  it('gir medlem til medlemmer og admin til dem med adminrollen', () => {
    expect(rolle(['1'])).toBe('medlem')
    expect(rolle(['1', '3', '5'])).toBe('medlem')
    expect(rolle(['1', '2'])).toBe('admin')
  })

  it('slipper ikke inn en som hverken er medlem eller har en rolle i klubben', () => {
    expect(
      rolleFraEventor(lesEventorPerson(personXml('1', [], '', '4')), oppsett),
    ).toBeNull()
    expect(
      rolleFraEventor(lesEventorPerson(personXml('1', ['1'])), { ...oppsett, organisasjonId: '4' }),
    ).toBeNull()
  })

  it('slipper inn en fra en annen klubb som har fått en rolle i vår', () => {
    expect(rolle(['5'], '4')).toBe('medlem')
  })

  it('gjør personene verten har nevnt, til superadministratorer', () => {
    const person = lesEventorPerson(personXml('4711', ['1']))
    expect(rolleFraEventor(person, { ...oppsett, superadminPersoner: ['4711'] })).toBe('superadmin')
    // Men ikke en som ikke hører til klubben.
    const fremmed = lesEventorPerson(personXml('4711', [], '', '4'))
    expect(rolleFraEventor(fremmed, { ...oppsett, superadminPersoner: ['4711'] })).toBeNull()
  })
})

describe('innlogging mot Eventor', () => {
  const eventor = { nøkkel: 'hemmelig', url: 'https://eventor.test' }

  it('sender nøkkelen, brukernavnet og passordet som hoder', async () => {
    let sett: { url: string; hoder: Record<string, string> } | undefined
    const hent = ((url: string, init: RequestInit) => {
      sett = { url, hoder: init.headers as Record<string, string> }
      return Promise.resolve(new Response(personXml('4711', ['1']), { status: 200 }))
    }) as unknown as typeof fetch

    const person = await autentiserMotEventor(eventor, 'ola', 'blåbærsyltetøy', hent)
    expect(person?.personId).toBe('4711')
    expect(sett?.url).toBe('https://eventor.test/api/authenticatePerson')
    expect(sett?.hoder).toMatchObject({
      ApiKey: 'hemmelig',
      Username: 'ola',
      Password: 'blåbærsyltetøy',
    })
  })

  it('gir null når Eventor ikke godtar passordet', async () => {
    const hent = (() => Promise.resolve(new Response('', { status: 403 }))) as unknown as typeof fetch
    expect(await autentiserMotEventor(eventor, 'ola', 'feil', hent)).toBeNull()
  })

  it('spør ikke Eventor når tegnene ikke kan stå i et hode', async () => {
    let spurt = false
    const hent = (() => {
      spurt = true
      return Promise.resolve(new Response('', { status: 200 }))
    }) as unknown as typeof fetch
    expect(await autentiserMotEventor(eventor, 'ola', 'pass\r\nX-Ekstra: 1', hent)).toBeNull()
    expect(await autentiserMotEventor(eventor, 'ola', 'passord€', hent)).toBeNull()
    expect(spurt).toBe(false)
  })

  it('skiller at Eventor er nede fra feil passord', async () => {
    const nede = (() => Promise.resolve(new Response('', { status: 503 }))) as unknown as typeof fetch
    await expect(autentiserMotEventor(eventor, 'ola', 'x', nede)).rejects.toBeInstanceOf(EventorNede)
    const brutt = (() => Promise.reject(new Error('nett'))) as unknown as typeof fetch
    await expect(autentiserMotEventor(eventor, 'ola', 'x', brutt)).rejects.toBeInstanceOf(EventorNede)
  })
})

describe('liste', () => {
  it('deler på komma og kaster tomme ledd', () => {
    expect(liste(' 2, 5 ,,')).toEqual(['2', '5'])
    expect(liste(undefined)).toEqual([])
  })
})

describe('medlemslista fra Eventor', () => {
  const liste = `<?xml version="1.0" encoding="utf-8"?><PersonList>${personXml('1', [])}${personXml('2', ['2']).replace('Ola', 'Åse').replace('<?xml version="1.0" encoding="utf-8"?>', '')}</PersonList>`

  it('leser id og navn på hvert medlem', () => {
    expect(lesPersonliste(liste.replace(/<\?xml[^>]*\?>/g, ''))).toEqual([
      { eksternId: '1', navn: 'Ola Kristian Nordmann' },
      { eksternId: '2', navn: 'Åse Kristian Nordmann' },
    ])
    expect(() => lesPersonliste('<Feil/>')).toThrow()
  })

  it('henter lista for klubben med API-nøkkelen, og sier fra når Eventor svikter', async () => {
    const kall: string[] = []
    const medlemmer = await hentMedlemmer(
      { nøkkel: 'n', url: 'https://eventor.test', organisasjonId: '189' },
      (async (url: string) => {
        kall.push(url)
        return new Response(liste.replace(/<\?xml[^>]*\?>/g, ''))
      }) as unknown as typeof fetch,
    )
    expect(kall).toEqual(['https://eventor.test/api/persons/organisations/189'])
    expect(medlemmer).toHaveLength(2)

    await expect(
      hentMedlemmer(
        { nøkkel: 'n', url: 'https://eventor.test', organisasjonId: '189' },
        (async () => new Response('<PersonList></PersonList>')) as unknown as typeof fetch,
      ),
    ).rejects.toBeInstanceOf(EventorNede)
  })
})
