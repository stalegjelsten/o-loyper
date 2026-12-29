import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Løpsløype } from '../lib/klokkelop'
import type { KlokkeløpMedResultater } from '../lib/server'
import { KlokkelopDialog } from './KlokkelopDialog'
import { somLokalTid } from './KlokkelopInnstillinger'

const hentKlokkeløp = vi.fn()
const hentKlokkekartmerke = vi.fn()
const lagKlokkeløp = vi.fn()
const endreKlokkeløp = vi.fn()
const rettResultat = vi.fn()
const slettResultat = vi.fn()
const lastNedFil = vi.fn()
vi.mock('../lib/eksport', async (original) => ({
  ...(await original<typeof import('../lib/eksport')>()),
  lastNedFil: (...a: unknown[]) => lastNedFil(...a),
}))
vi.mock('../lib/server', async (original) => ({
  ...(await original<typeof import('../lib/server')>()),
  hentKlokkeløp: (...a: unknown[]) => hentKlokkeløp(...a),
  hentKlokkekartmerke: (...a: unknown[]) => hentKlokkekartmerke(...a),
  lagKlokkeløp: (...a: unknown[]) => lagKlokkeløp(...a),
  endreKlokkeløp: (...a: unknown[]) => endreKlokkeløp(...a),
  rettResultat: (...a: unknown[]) => rettResultat(...a),
  slettResultat: (...a: unknown[]) => slettResultat(...a),
  hentArrangørløp: () => Promise.resolve(null),
}))

const løp = (endring: Partial<KlokkeløpMedResultater> = {}): KlokkeløpMedResultater => ({
  id: 'l1',
  kode: '123456',
  tittel: 'Trening',
  radius: 20,
  løyper: [],
  opprettet: 0,
  utløper: Date.now() + 86_400_000,
  hjelp: true,
  resultater: [],
  ...endring,
})

const vis = (onTrengerKart: () => void) =>
  render(
    <KlokkelopDialog
      config={{ url: 'https://eksempel.no' } as never}
      kode="kode"
      tittel="Trening"
      løyper={[]}
      lagLøype={() => null}
      onTrengerKart={onTrengerKart}
      onClose={() => {}}
    />,
  )

afterEach(() => vi.clearAllMocks())

describe('kartet til klokkene', () => {
  it('ber appen tegne kartet når løperne kan se det, og sier om det er klart', async () => {
    hentKlokkeløp.mockResolvedValue([løp()])
    hentKlokkekartmerke.mockResolvedValue({ v: null, stor: false, fv: null })
    const trenger = vi.fn()
    vis(trenger)
    expect(await screen.findByText(/ikke lastet opp ennå/)).toBeTruthy()
    expect(trenger).toHaveBeenCalled()
  })

  it('melder at kartet er klart', async () => {
    hentKlokkeløp.mockResolvedValue([løp()])
    hentKlokkekartmerke.mockResolvedValue({ v: 'a', stor: true, fv: 'b' })
    vis(vi.fn())
    expect(await screen.findByText(/Kartet er klart til klokkene/)).toBeTruthy()
  })

  it('trenger ikke kartet uten hjelp i løpet, eller når koden er gått ut', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false }), løp({ id: 'l2', utløper: 1 })])
    const trenger = vi.fn()
    vis(trenger)
    await waitFor(() => expect(screen.getAllByText('Trening').length).toBe(2))
    expect(trenger).not.toHaveBeenCalled()
    expect(hentKlokkekartmerke).not.toHaveBeenCalled()
  })
})

describe('gaflede løyper', () => {
  const gafling = (kode: string) => ({
    id: `3_${kode}`,
    navn: `Stafett ${kode}`,
    lengde: 1000,
    gafling: { løype: '3', navn: 'Stafett', kode },
    poster: [['S', 58, 8, 's'], [kode === 'A' ? '41' : '42', 58.001, 8, 'p'], ['M', 58.002, 8, 'm']] as never,
  })

  it('lager én løype per gafling som er valgt', async () => {
    hentKlokkeløp.mockResolvedValue([])
    lagKlokkeløp.mockResolvedValue({ id: 'ny' })
    render(
      <KlokkelopDialog
        config={{ url: 'https://eksempel.no' } as never}
        kode="kode"
        tittel="Stafett"
        løyper={[{ id: '3', name: 'Stafett', controlIds: [], lengthM: 1000 } as never]}
        lagLøype={(_, kode) => ({ ...gafling(kode!), id: '3', gafling: undefined })}
        gaflinger={() => ({ alle: ['A', 'B', 'C'], standard: ['A', 'B', 'C'], jevne: (n) => ['A', 'B', 'C'].slice(0, n) })}
        onClose={() => {}}
      />,
    )
    fireEvent.change(await screen.findByLabelText(/Gaflinger/), { target: { value: '2' } })
    fireEvent.click(screen.getByText('Lag løpet'))
    await waitFor(() => expect(lagKlokkeløp).toHaveBeenCalled())
    expect(lagKlokkeløp.mock.calls[0][2].løyper.map((l: { id: string; navn: string }) => [l.id, l.navn])).toEqual([
      ['3_A', 'Stafett A'],
      ['3_B', 'Stafett B'],
    ])
  })

  it('fordeler gaflingene på løperne som skrives inn', async () => {
    const gaflet = løp({ hjelp: false, løyper: [gafling('A'), gafling('B')] })
    hentKlokkeløp.mockResolvedValue([gaflet])
    endreKlokkeløp.mockImplementation((_c, _k, _id, endring) => Promise.resolve({ ...gaflet, ...endring }))
    vis(vi.fn())
    fireEvent.click(await screen.findByText('Innstillinger'))
    fireEvent.click(await screen.findByText(/Lim inn liste/))
    fireEvent.change(screen.getByLabelText(/Lim inn fra/), { target: { value: '7 Kari\n8 Ola' } })
    fireEvent.click(screen.getByText('Legg til 2 løpere'))
    expect(await screen.findByLabelText('Gaflingen til Kari')).toHaveProperty('value', 'A')
    expect(endreKlokkeløp.mock.calls[0][3]).toEqual({
      tildeling: [
        { navn: 'Kari', startnr: '7', løype: '3_A' },
        { navn: 'Ola', startnr: '8', løype: '3_B' },
      ],
    })
    fireEvent.change(screen.getByLabelText('Gaflingen til Ola'), { target: { value: 'A' } })
    await waitFor(() =>
      expect(endreKlokkeløp.mock.calls[1][3].tildeling[1]).toEqual({ navn: 'Ola', startnr: '8', løype: '3_A' }),
    )
  })

  it('tilbyr å hente løperlista bare når den er en annen enn tildelingen', async () => {
    const gaflet = løp({
      hjelp: false,
      løyper: [gafling('A'), gafling('B')],
      tildeling: [{ navn: 'Kari', startnr: '1', lag: 'Heimby', løype: '3_A' }],
    })
    hentKlokkeløp.mockResolvedValue([gaflet])
    endreKlokkeløp.mockImplementation((_c, _k, _id, endring) => Promise.resolve({ ...gaflet, ...endring }))
    render(
      <KlokkelopDialog
        config={{ url: 'https://eksempel.no' } as never}
        kode="kode"
        tittel="Stafett"
        løyper={[]}
        lagLøype={() => null}
        // De samme opplysningene, i en annen rekkefølge.
        løperlister={{ '3': [{ id: 'a', gafling: 'A', lag: 'Heimby', startnr: '1', navn: 'Kari' }] }}
        onClose={() => {}}
      />,
    )
    fireEvent.click(await screen.findByText('Innstillinger'))
    const gaflingen = await screen.findByLabelText('Gaflingen til Kari')
    expect(screen.queryByText(/Hent løperlista/)).toBeNull()
    fireEvent.change(gaflingen, { target: { value: 'B' } })
    fireEvent.click(await screen.findByText(/Hent løperlista fra arrangementet \(1 løper\)/))
    await waitFor(() => expect(screen.getByLabelText('Gaflingen til Kari')).toHaveProperty('value', 'A'))
  })

  it('tar med løperlista fra arrangementet når løpet lages', async () => {
    hentKlokkeløp.mockResolvedValue([])
    lagKlokkeløp.mockImplementation((_c, _k, nytt) => Promise.resolve(løp({ løyper: nytt.løyper })))
    endreKlokkeløp.mockImplementation((_c, _k, _id, endring) => Promise.resolve({ ...løp(), ...endring }))
    render(
      <KlokkelopDialog
        config={{ url: 'https://eksempel.no', token: null } as never}
        kode="abc"
        tittel="Stafett"
        løyper={[{ id: '3', name: 'Stafett', controlIds: [], lengthM: 1000 } as never]}
        lagLøype={(_, kode) => ({ ...gafling(kode!), id: '3', gafling: undefined })}
        gaflinger={() => ({ alle: ['A', 'B'], standard: ['A', 'B'], jevne: (n) => ['A', 'B'].slice(0, n) })}
        løperlister={{
          '3': [
            { id: 'a', navn: 'Kari', startnr: '1', gafling: 'B' },
            { id: 'b', navn: '', startnr: '2', gafling: 'A' },
          ],
        }}
        onClose={() => {}}
      />,
    )
    fireEvent.click(await screen.findByText('Lag løpet'))
    await waitFor(() => expect(endreKlokkeløp).toHaveBeenCalled())
    expect(endreKlokkeløp.mock.calls[0][3]).toEqual({ tildeling: [{ navn: 'Kari', startnr: '1', løype: '3_B' }] })
  })
})

describe('innstillingene til et løp', () => {
  const lagre = () => screen.getByText('Lagre endringene')
  const åpne = async (endring: Partial<KlokkeløpMedResultater> = {}) => {
    const l = løp({ hjelp: false, ...endring })
    hentKlokkeløp.mockResolvedValue([l])
    endreKlokkeløp.mockImplementation((_c, _k, _id, e) => {
      const { resultater: _r, ...ny } = { ...l, ...e }
      hentKlokkeløp.mockResolvedValue([{ ...l, ...e }])
      return Promise.resolve(ny)
    })
    vis(vi.fn())
    fireEvent.click(await screen.findByText('Innstillinger'))
    return l
  }

  it('står for seg, og resultatene kommer tilbake', async () => {
    await åpne()
    expect(screen.queryByText('Brikketider fra Eventor')).toBeNull()
    fireEvent.click(screen.getByText('Resultater'))
    expect(screen.getByText('Brikketider fra Eventor')).toBeTruthy()
    expect(screen.queryByText('Lagre endringene')).toBeNull()
    fireEvent.click(screen.getByText('Resultater'))
    expect(screen.queryByText('Brikketider fra Eventor')).toBeNull()
  })

  it('sender bare det som er endret, og skjemaet er rent etterpå', async () => {
    await åpne()
    expect(lagre()).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Navn'), { target: { value: 'Nattløp ' } })
    fireEvent.change(screen.getByLabelText('Stempler innenfor'), { target: { value: '15' } })
    fireEvent.click(lagre())
    await waitFor(() => expect(endreKlokkeløp.mock.calls[0].slice(2)).toEqual(['l1', { tittel: 'Nattløp', radius: 15 }]))
    expect(await screen.findByText('Nattløp')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Angre')).toBeNull())
    expect(lagre()).toHaveProperty('disabled', true)
  })

  it('beholder det som er skrevet når lagringen feiler', async () => {
    await åpne()
    endreKlokkeløp.mockRejectedValue(new Error('Ingen kontakt'))
    fireEvent.change(screen.getByLabelText('Navn'), { target: { value: 'Nattløp' } })
    fireEvent.click(lagre())
    expect(await screen.findByText('Ingen kontakt')).toBeTruthy()
    expect(screen.getByLabelText('Navn')).toHaveProperty('value', 'Nattløp')
    fireEvent.click(screen.getByText('Angre'))
    expect(screen.getByLabelText('Navn')).toHaveProperty('value', 'Trening')
  })

  it('åpner en kode som er gått ut, og tar ikke imot et tidspunkt for langt fram', async () => {
    await åpne({ utløper: Date.now() - 86_400_000 })
    expect(screen.getByText(/Koden er gått ut. Velg/)).toBeTruthy()
    expect(screen.queryByText('Steng nå')).toBeNull()
    const felt = screen.getByLabelText('Koden virker til')
    fireEvent.change(felt, { target: { value: somLokalTid(Date.now() + 90 * 86_400_000) } })
    expect(screen.getByText(/høyst 60 dager/)).toBeTruthy()
    expect(lagre()).toHaveProperty('disabled', true)
    const til = somLokalTid(Date.now() + 2 * 86_400_000)
    fireEvent.change(felt, { target: { value: til } })
    fireEvent.click(lagre())
    await waitFor(() => expect(endreKlokkeløp.mock.calls[0][3]).toEqual({ utløper: new Date(til).getTime() }))
    expect(await screen.findByText('Steng nå')).toBeTruthy()
  })

  it('spør før koden stenges, og sier fra når kartet åpnes med det', async () => {
    await åpne()
    const spør = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(screen.getByText('Steng nå'))
    expect(spør.mock.calls[0][0]).toContain('Kartet og sporene')
    expect(endreKlokkeløp).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Steng nå'))
    await waitFor(() => expect(endreKlokkeløp.mock.calls[0][3].utløper).toBeLessThanOrEqual(Date.now()))
    expect(await screen.findByText(/Koden er gått ut/, { selector: 'span' })).toBeTruthy()
    spør.mockRestore()
  })

  it('har ikke tidspunktet når løpet ligger i treningsbiblioteket', async () => {
    await åpne({ bibliotek: { beskrivelse: '', lagtUt: 1, til: null } })
    expect(screen.queryByLabelText('Koden virker til')).toBeNull()
    expect(screen.getByText(/så lenge løpet ligger i treningsbiblioteket/)).toBeTruthy()
  })
})

describe('resultatene som fil', () => {
  const lang = { id: 'A', navn: 'Lang', lengde: 1000, poster: [['S', 58, 8, 's'], ['31', 58.001, 8, 'p'], ['M', 58.003, 8, 'm']] as never }
  const kari = { id: 'r1', navn: 'Kari', løype: 'A', løypenavn: 'Lang', start: 1, tider: [75, 300], manuelle: [], ferdig: true, oppdatert: Date.now() }

  it('lastes ned som regneark og IOF XML', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false, løyper: [lang], resultater: [kari] })])
    vis(vi.fn())
    fireEvent.click(await screen.findByText('Regneark (CSV)'))
    fireEvent.click(screen.getByText('IOF XML'))
    expect(lastNedFil.mock.calls.map((k) => k[1])).toEqual(['Trening resultater 123456.csv', 'Trening resultater 123456.xml'])
    expect(await (lastNedFil.mock.calls[0][0] as Blob).text()).toContain('Lang;Lang;1;Kari;Godkjent;0:05:00')
    expect(await (lastNedFil.mock.calls[1][0] as Blob).text()).toContain('<ResultList')
  })

  it('står ikke der før noen har løpt', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false, løyper: [lang] })])
    vis(vi.fn())
    expect(await screen.findByText('Ingen har løpt den ennå.')).toBeTruthy()
    expect(screen.queryByText('Last ned resultatene')).toBeNull()
  })
})

describe('oppslaget til samlingsplassen', () => {
  const gafling = (kode: string) => ({
    id: `3_${kode}`,
    navn: `Stafett ${kode}`,
    lengde: 1000,
    gafling: { løype: '3', navn: 'Stafett', kode },
    poster: [['S', 58, 8, 's'], ['41', 58.001, 8, 'p'], ['M', 58.002, 8, 'm']] as never,
  })
  const åpne = async (endring: Partial<KlokkeløpMedResultater>) => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false, ...endring })])
    vis(vi.fn())
    fireEvent.click(await screen.findByText('Oppslag'))
  }
  const lag = () => screen.getByText('Lag oppslaget (PDF)')

  it('har ikke med gaflingene før verten krysser av', async () => {
    await åpne({ løyper: [gafling('A')], tildeling: [{ navn: 'Kari', løype: '3_A' }] })
    expect(screen.getByLabelText('Ta med gaflingene (1 løper)')).toHaveProperty('checked', false)
    fireEvent.click(lag())
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(1))
    expect(lastNedFil.mock.calls[0][1]).toBe('Trening oppslag 123456.pdf')
    const uten = lastNedFil.mock.calls[0][0] as Blob
    fireEvent.click(screen.getByLabelText('Ta med gaflingene (1 løper)'))
    fireEvent.click(lag())
    await waitFor(() => expect(lastNedFil).toHaveBeenCalledTimes(2))
    expect((lastNedFil.mock.calls[1][0] as Blob).size).toBeGreaterThan(uten.size)
  })

  it('kan ikke lages når koden er gått ut, og sier hva som trengs for gaflingslista', async () => {
    await åpne({ utløper: 1, løyper: [gafling('A')] })
    expect(lag()).toHaveProperty('disabled', true)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByText(/Fordeler du gaflingene/)).toBeTruthy()
  })
})

describe('poster flyttet etter at løpet ble laget', () => {
  const løype = (lat: number): Løpsløype => ({
    id: '3',
    navn: 'Lang',
    lengde: 1000,
    poster: [['S', 58, 8, 's'], ['31', lat, 8, 'p'], ['M', 58.002, 8, 'm']],
  })
  const visMed = (nå: Løpsløype | null) =>
    render(
      <KlokkelopDialog
        config={{ url: 'https://eksempel.no' } as never}
        kode="kode"
        tittel="Trening"
        løyper={[{ id: '3', name: 'Lang', controlIds: [], lengthM: 1000 } as never]}
        lagLøype={() => nå}
        onClose={() => {}}
      />,
    )

  it('sier fra om posten, og tar den nye plassen inn i løpet', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false, løyper: [løype(58.001)] })])
    endreKlokkeløp.mockResolvedValue(løp())
    visMed(løype(58.0013))
    expect(await screen.findByText(/31 \(33 m\)/)).toBeTruthy()
    fireEvent.click(screen.getByText('Oppdater løpet'))
    await waitFor(() => expect(endreKlokkeløp).toHaveBeenCalled())
    expect(endreKlokkeløp.mock.calls[0][3].løyper[0].poster[1]).toEqual(['31', 58.0013, 8, 'p'])
  })

  it('er stille når ingenting er endret, og sier fra når løypa har andre poster', async () => {
    hentKlokkeløp.mockResolvedValue([løp({ hjelp: false, løyper: [løype(58.001)] })])
    const { unmount } = visMed(løype(58.001))
    await screen.findByText('123456')
    expect(screen.queryByText(/siden løpet ble laget|andre poster nå/)).toBeNull()
    unmount()
    visMed({ ...løype(58.001), poster: løype(58.001).poster.slice(1) })
    expect(await screen.findByText(/«Lang» har andre poster nå/)).toBeTruthy()
    expect(screen.queryByText('Oppdater løpet')).toBeNull()
  })
})

describe('å rette et resultat', () => {
  const løype = (id: string, navn: string, klasser?: string[]) => ({
    id,
    navn,
    lengde: 1000,
    ...(klasser ? { klasser } : {}),
    poster: [['S', 58, 8, 's'], ['31', 58.001, 8, 'p'], ['32', 58.002, 8, 'p'], ['M', 58.003, 8, 'm']] as never,
  })
  const kari = {
    id: 'r1',
    navn: 'Kari',
    løype: 'A',
    løypenavn: 'Lang',
    start: 1,
    tider: [75, null, 300],
    manuelle: [],
    ferdig: true,
    oppdatert: Date.now(),
  }
  const medKari = () => løp({ hjelp: false, løyper: [løype('A', 'Lang'), løype('B', 'Kort', ['D21', 'H21'])], resultater: [kari] })
  const åpne = async () => {
    hentKlokkeløp.mockResolvedValue([medKari()])
    vis(vi.fn())
    fireEvent.click(await screen.findByLabelText('Rett resultatet til Kari'))
  }

  /** «Lagre» i skjemaet: dialogen har flere. */
  const lagre = () => within(screen.getByRole('form', { name: 'Rett resultatet til Kari' })).getByText('Lagre')

  it('sender navnet, tidene og postene som er godkjent, og lukker skjemaet', async () => {
    await åpne()
    rettResultat.mockResolvedValue(medKari())
    expect(lagre()).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Navn', { selector: '#retting-r1-navn' }), { target: { value: 'Kari Nordmann' } })
    fireEvent.click(screen.getByLabelText('Godkjent'))
    fireEvent.change(screen.getByLabelText('Mål', { selector: 'input' }), { target: { value: '5:10' } })
    fireEvent.click(lagre())
    await waitFor(() => expect(rettResultat).toHaveBeenCalled())
    expect(rettResultat.mock.calls[0].slice(2)).toEqual([
      'l1',
      'r1',
      { navn: 'Kari Nordmann', tider: [75, null, 310], godkjent: [1] },
    ])
    await waitFor(() => expect(screen.queryByText('Slett resultatet')).toBeNull())
  })

  it('tar ikke imot en ugyldig tid, og beholder skjemaet når lagringen feiler', async () => {
    await åpne()
    fireEvent.change(screen.getByLabelText('2 · 32'), { target: { value: 'tre' } })
    expect(screen.getByText(/Skriv tiden som/)).toBeTruthy()
    expect(lagre()).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('2 · 32'), { target: { value: '3:00' } })
    rettResultat.mockRejectedValue(new Error('Ingen kontakt'))
    fireEvent.click(lagre())
    expect(await screen.findByText('Ingen kontakt')).toBeTruthy()
    expect(screen.getByLabelText('2 · 32')).toHaveProperty('value', '3:00')
  })

  it('bytter løype med klassen, uten tidene fra den gamle', async () => {
    await åpne()
    rettResultat.mockResolvedValue(medKari())
    fireEvent.change(screen.getByLabelText('Løype'), { target: { value: 'B' } })
    expect(screen.queryByLabelText('2 · 32')).toBeNull()
    fireEvent.change(screen.getByLabelText('Klasse'), { target: { value: 'H21' } })
    fireEvent.click(lagre())
    await waitFor(() => expect(rettResultat.mock.calls[0][4]).toEqual({ løype: 'B', klasse: 'H21' }))
  })

  it('spør før resultatet slettes', async () => {
    await åpne()
    slettResultat.mockResolvedValue(løp({ hjelp: false, løyper: [løype('A', 'Lang')] }))
    const spør = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(screen.getByText('Slett resultatet'))
    expect(slettResultat).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Slett resultatet'))
    await waitFor(() => expect(slettResultat.mock.calls[0].slice(2)).toEqual(['l1', 'r1']))
    expect(await screen.findByText('Ingen har løpt den ennå.')).toBeTruthy()
    spør.mockRestore()
  })
})
