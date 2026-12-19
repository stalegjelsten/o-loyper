// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  erSikker,
  klientadresse,
  lesCookie,
  Portvakt,
  ØKT_LEVETID_MS,
} from './auth.ts'

const PASSORD = 'hei-hei-hei'

/** En forespørsel så langt portvakta bryr seg om den. */
function forespørsel(
  hoder: Record<string, string | string[]> = {},
  kryptert = false,
) {
  return {
    headers: hoder,
    socket: kryptert ? { encrypted: true, remoteAddress: '10.0.0.1' } : { remoteAddress: '10.0.0.1' },
  } as unknown as Parameters<Portvakt['erGodkjent']>[0]
}

/** En portvakt med et ur som står stille til det flyttes. */
function medUr(passord = PASSORD) {
  let nå = 1_700_000_000_000
  const portvakt = new Portvakt(passord, { nå: () => nå })
  return { portvakt, gåFram: (ms: number) => (nå += ms) }
}

describe('passord', () => {
  it('kjenner igjen sitt eget passord', () => {
    const portvakt = new Portvakt(PASSORD)
    expect(portvakt.sjekkPassord(PASSORD)).toBe(true)
  })

  it('avviser alt annet, også prefikser og tom tekst', () => {
    const portvakt = new Portvakt(PASSORD)
    for (const gjett of ['', 'hei', `${PASSORD} `, `${PASSORD}k`, 'HEI-HEI-HEI']) {
      expect(portvakt.sjekkPassord(gjett)).toBe(false)
    }
  })

  it('nekter å bli laget uten passord', () => {
    // En portvakt med tomt passord ville sluppet inn alle som ikke skrev noe.
    expect(() => new Portvakt('')).toThrow()
  })
})

describe('øktkoder', () => {
  it('godtar en kode den selv har laget', () => {
    const portvakt = new Portvakt(PASSORD)
    expect(portvakt.erGyldigØktkode(portvakt.nyØktkode())).toBe(true)
  })

  it('godtar ikke en kode signert med et annet passord', () => {
    // Dette er hele grunnen til at et passordbytte kaster ut alle enhetene.
    const fremmed = new Portvakt('et annet passord')
    expect(new Portvakt(PASSORD).erGyldigØktkode(fremmed.nyØktkode())).toBe(
      false,
    )
  })

  it('godtar ikke en kode som er tuklet med', () => {
    const portvakt = new Portvakt(PASSORD)
    const [utgave, utstedt, signatur] = portvakt.nyØktkode().split('.')

    // Et utstedelsestidspunkt flyttet fram ville forlenget levetiden.
    expect(portvakt.erGyldigØktkode(`${utgave}.${Number(utstedt) + 1}.${signatur}`)).toBe(false)
    expect(portvakt.erGyldigØktkode(`${utgave}.${utstedt}.${signatur}x`)).toBe(false)
    expect(portvakt.erGyldigØktkode(`2.${utstedt}.${signatur}`)).toBe(false)
  })

  it('godtar ikke søppel', () => {
    const portvakt = new Portvakt(PASSORD)
    for (const kode of [undefined, '', 'noe', '1.2', '1.ikke-et-tall.abc']) {
      expect(portvakt.erGyldigØktkode(kode)).toBe(false)
    }
  })

  it('lar koden gå ut etter levetiden', () => {
    const { portvakt, gåFram } = medUr()
    const kode = portvakt.nyØktkode()

    gåFram(ØKT_LEVETID_MS)
    expect(portvakt.erGyldigØktkode(kode)).toBe(true)

    gåFram(1)
    expect(portvakt.erGyldigØktkode(kode)).toBe(false)
  })

  it('godtar en kode selv om serveruret er stilt tilbake', () => {
    // Et ur som har gått feil skal ikke stenge laget ute.
    const { portvakt, gåFram } = medUr()
    const kode = portvakt.nyØktkode()
    gåFram(-60 * 60 * 1000)
    expect(portvakt.erGyldigØktkode(kode)).toBe(true)
  })
})

describe('kapsler', () => {
  it('leser godkjenningen fra kapselen i forespørselen', () => {
    const portvakt = new Portvakt(PASSORD)
    const kode = portvakt.nyØktkode()

    expect(portvakt.erGodkjent(forespørsel())).toBe(false)
    expect(
      portvakt.erGodkjent(
        forespørsel({ cookie: `annen=verdi; loypelegging_okt=${kode}` }),
      ),
    ).toBe(true)
  })

  it('setter Secure bare når kallet kom over https', () => {
    const portvakt = new Portvakt(PASSORD)
    expect(portvakt.øktCookie(true)).toContain('Secure')
    // På en http-adresse i lokalnettet ville en Secure-kapsel blitt kastet av
    // nettleseren uten et ord, og innloggingen sett ut som at den ikke virket.
    expect(portvakt.øktCookie(false)).not.toContain('Secure')
  })

  it('lager en kapsel som varer i 400 dager', () => {
    const portvakt = new Portvakt(PASSORD)
    expect(portvakt.øktCookie(false)).toContain(
      `Max-Age=${Math.floor(ØKT_LEVETID_MS / 1000)}`,
    )
  })

  it('tømmer kapselen ved utlogging', () => {
    expect(Portvakt.glemCookie(false)).toContain('Max-Age=0')
  })
})

describe('lesCookie', () => {
  it('finner verdien mellom andre kapsler', () => {
    expect(lesCookie('a=1; b=2 ; c=3', 'b')).toBe('2')
  })

  it('svarer undefined når den ikke er der', () => {
    expect(lesCookie(undefined, 'a')).toBeUndefined()
    expect(lesCookie('b=2', 'a')).toBeUndefined()
    // Ikke et prefiksmatch: «ab» er ikke «a».
    expect(lesCookie('ab=2', 'a')).toBeUndefined()
  })

  it('tar med likhetstegn inne i verdien', () => {
    expect(lesCookie('a=x=y', 'a')).toBe('x=y')
  })
})

describe('brems mot gjetting', () => {
  it('slipper de første forsøkene gjennom', () => {
    const { portvakt } = medUr()
    for (let i = 0; i < 9; i++) portvakt.registrerFeil('1.2.3.4')
    expect(portvakt.sperretI('1.2.3.4')).toBe(0)
  })

  it('sperrer etter ti forsøk i vinduet', () => {
    const { portvakt } = medUr()
    for (let i = 0; i < 10; i++) portvakt.registrerFeil('1.2.3.4')
    expect(portvakt.sperretI('1.2.3.4')).toBeGreaterThan(0)
    // Bare den som gjettet, ikke resten av laget.
    expect(portvakt.sperretI('5.6.7.8')).toBe(0)
  })

  it('slipper opp igjen når vinduet er over', () => {
    const { portvakt, gåFram } = medUr()
    for (let i = 0; i < 10; i++) portvakt.registrerFeil('1.2.3.4')

    gåFram(15 * 60 * 1000 + 1)
    expect(portvakt.sperretI('1.2.3.4')).toBe(0)
  })

  it('nullstiller etter et riktig passord', () => {
    const { portvakt } = medUr()
    for (let i = 0; i < 10; i++) portvakt.registrerFeil('1.2.3.4')
    portvakt.glemFeil('1.2.3.4')
    expect(portvakt.sperretI('1.2.3.4')).toBe(0)
  })

  it('har et samlet tak, så adressebytte ikke gir fritt leide', () => {
    // `x-forwarded-for` kan settes fritt av den som kommer utenom proxyen.
    const { portvakt } = medUr()
    for (let i = 0; i < 100; i++) portvakt.registrerFeil(`10.0.0.${i}`)
    expect(portvakt.sperretI('helt.ny.adresse')).toBeGreaterThan(0)
  })
})

describe('klientadresse', () => {
  it('leser riktig ledd fra høyre i x-forwarded-for etter antall betrodde proxier', () => {
    // Med 1 proxy (standard) kan ikke klienten forfalske adressen lengst til venstre.
    expect(
      klientadresse(forespørsel({ 'x-forwarded-for': '198.51.100.1, 203.0.113.9' })),
    ).toBe('203.0.113.9')
    // Med 2 proxier teller vi to hopp fra høyre.
    expect(
      klientadresse(forespørsel({ 'x-forwarded-for': '198.51.100.1, 203.0.113.9, 10.0.0.2' }), 2),
    ).toBe('203.0.113.9')
    // Med 0 proxier ignoreres x-forwarded-for helt.
    expect(
      klientadresse(forespørsel({ 'x-forwarded-for': '203.0.113.9' }), 0),
    ).toBe('10.0.0.1')
  })

  it('faller tilbake på adressen forbindelsen kom fra', () => {
    expect(klientadresse(forespørsel())).toBe('10.0.0.1')
  })
})

describe('erSikker', () => {
  it('tror på x-forwarded-proto fra proxyen', () => {
    expect(erSikker(forespørsel({ 'x-forwarded-proto': 'https' }))).toBe(true)
    expect(erSikker(forespørsel({ 'x-forwarded-proto': 'http' }))).toBe(false)
    expect(erSikker(forespørsel({ 'x-forwarded-proto': 'https, http' }), 1)).toBe(false)
    expect(erSikker(forespørsel({ 'x-forwarded-proto': 'https' }), 0)).toBe(false)
  })

  it('ser på forbindelsen når proxyen ikke sier noe', () => {
    expect(erSikker(forespørsel({}, true))).toBe(true)
    expect(erSikker(forespørsel({}, false))).toBe(false)
  })
})

describe('klokkenøkkel', () => {
  const vakt = new Portvakt('et-passord-til-klokketestene')

  it('bærer arrangementet og navnet, også med norske tegn', () => {
    const nøkkel = vakt.nyKlokkenøkkel('ABCD-EFGH', 'Ståle G.')
    expect(vakt.lesKlokkenøkkel(nøkkel)).toEqual({ shareCode: 'ABCD-EFGH', navn: 'Ståle G.' })
  })

  it('avviser en nøkkel som er endret, eller laget med et annet passord', () => {
    const nøkkel = vakt.nyKlokkenøkkel('ABCD-EFGH', 'Kari')
    expect(vakt.lesKlokkenøkkel(nøkkel.replace('ABCD-EFGH', 'ZZZZ-ZZZZ'))).toBeNull()
    expect(new Portvakt('et-annet-passord').lesKlokkenøkkel(nøkkel)).toBeNull()
    expect(vakt.lesKlokkenøkkel(undefined)).toBeNull()
  })

  it('er ikke en øktkode, og en øktkode er ikke en klokkenøkkel', () => {
    expect(vakt.erGyldigØktkode(vakt.nyKlokkenøkkel('ABCD-EFGH', 'Kari'))).toBe(false)
    expect(vakt.lesKlokkenøkkel(vakt.nyØktkode())).toBeNull()
  })
})
