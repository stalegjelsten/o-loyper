import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  PostoversiktDialog,
  type ForhåndsvisningArg,
  type PostoversiktDialogProps,
} from './PostoversiktDialog'
import type { Oppgave } from '../lib/oppgaver'
import { STEG } from '../lib/status'
import type { ControlStatus, EventData } from '../lib/types'

const post = (id: string, code: string) => ({
  id,
  kind: 'normal' as const,
  code,
  x: 100,
  y: 200,
  descriptions: [{ box: 'D' as const, ref: '1.3' }],
})

const EVENT: EventData = {
  title: 'Sommercup',
  mapFile: 'vestheiene.ocd',
  mapScale: 10000,
  controls: [
    post('c1', '31'),
    post('c2', '32'),
    post('c3', '33'),
    post('c4', '34'),
  ],
  courses: [
    {
      id: 'k1',
      name: 'A-løypa',
      controlIds: ['c1', 'c2', 'c3', 'c4'],
      lengthM: 4200,
    },
    { id: 'k2', name: 'B-løypa', controlIds: ['c1'], lengthM: 3100 },
  ],
}

function oppsett(over: Partial<PostoversiktDialogProps> = {}) {
  const props: PostoversiktDialogProps = {
    event: EVENT,
    statuses: new Map(),
    annotations: [],
    naming: { title: 'Sommercup', eventDate: '2026-08-14' },
    kontrollAvAnnen: [],
    oppgaver: [],
    steg: STEG,
    kjenteNavn: [],
    onTildel: vi.fn(),
    onSettStatus: vi.fn(),
    onClose: vi.fn(),
    onSelect: vi.fn(),
    ...over,
  }
  render(<PostoversiktDialog {...props} />)
  return props
}

function statuser(rader: ControlStatus[]): Map<string, ControlStatus> {
  return new Map(rader.map((r) => [r.controlId, r]))
}

/** Raden for én postkode, uten overskriftsraden. */
/**
 * Raden for én postkode, uten overskriftsraden.
 *
 * Navnet begynner nå på avkryssingsboksens etikett: den står i første celle, og
 * er det første en skjermleser leser i raden.
 */
const rad = (kode: string) =>
  screen.getByRole('row', { name: new RegExp(`^Velg post ${kode} `) })

describe('å fordele arbeid', () => {
  const JENS = 'Jens H.'

  const velg = (kode: string) =>
    screen.getByRole('checkbox', { name: `Velg post ${kode}` })

  it('sier ingenting før noe er huket av', () => {
    // En verktøylinje som alltid står der, leses forbi.
    oppsett()
    expect(screen.queryByLabelText('Hvem')).not.toBeInTheDocument()
  })

  it('teller det som er valgt', async () => {
    const bruker = userEvent.setup()
    oppsett()

    await bruker.click(velg('31'))
    expect(screen.getByText('1 post valgt')).toBeInTheDocument()

    await bruker.click(velg('32'))
    expect(screen.getByText('2 poster valgt')).toBeInTheDocument()
  })

  it('gir trinnet til alle de valgte på én gang', async () => {
    // Hele poenget: «du tar 31 og 32» skal være ett håndgrep, ikke to.
    const bruker = userEvent.setup()
    const props = oppsett({ kjenteNavn: [JENS] })

    await bruker.click(velg('31'))
    await bruker.click(velg('32'))
    await bruker.selectOptions(screen.getByLabelText('Oppgave'), 'prøveløpt')
    await bruker.type(screen.getByLabelText('Hvem'), JENS)
    await bruker.click(screen.getByRole('button', { name: 'Gi oppgaven' }))

    expect(props.onTildel).toHaveBeenCalledWith(['c1', 'c2'], 'prøveløpt', JENS)
  })

  it('frigir uten at et navn må gjettes bort', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(velg('31'))
    await bruker.click(screen.getByRole('button', { name: 'Frigi' }))

    expect(props.onTildel).toHaveBeenCalledWith(
      ['c1'],
      expect.any(String),
      undefined,
    )
  })

  it('tømmer utvalget etter at det er fordelt', async () => {
    const bruker = userEvent.setup()
    oppsett({ kjenteNavn: [JENS] })

    await bruker.click(velg('31'))
    await bruker.type(screen.getByLabelText('Hvem'), JENS)
    await bruker.click(screen.getByRole('button', { name: 'Gi oppgaven' }))

    expect(screen.queryByLabelText('Hvem')).not.toBeInTheDocument()
    expect(velg('31')).not.toBeChecked()
  })

  it('åpner ikke posten når avkryssingen trykkes', async () => {
    // Å velge en rad for fordeling og å åpne posten i kartet er to ulike ting.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(velg('31'))

    expect(props.onSelect).not.toHaveBeenCalled()
  })

  it('viser hvem som har hvilket trinn', () => {
    oppsett({
      statuses: statuser([
        {
          controlId: 'c1',
          state: 'utsatt',
          tildelt: { prøveløpt: JENS },
        },
      ]),
    })
    expect(screen.getByText(`Prøveløp post: ${JENS}`)).toBeInTheDocument()
  })

  it('viser hvem som har hva, per person', () => {
    oppsett({
      statuses: statuser([
        { controlId: 'c1', state: 'utsatt', tildelt: { utsatt: JENS } },
        { controlId: 'c2', state: 'planlagt', tildelt: { utsatt: JENS } },
      ]),
    })
    const fordeling = screen.getByRole('region', { name: 'Hvem har hva' })
    expect(fordeling).toHaveTextContent('Sett ut post: 2 (1 igjen)')
  })

  it('sier ingenting om hvem som har hva når ingenting er fordelt', () => {
    oppsett()
    expect(screen.queryByRole('region', { name: 'Hvem har hva' })).toBeNull()
  })

  it('velger ut postene til den som trykkes', async () => {
    const bruker = userEvent.setup()
    oppsett({
      statuses: statuser([
        { controlId: 'c1', state: 'planlagt', tildelt: { utsatt: JENS } },
        { controlId: 'c3', state: 'planlagt', tildelt: { prøveløpt: JENS } },
      ]),
    })
    await bruker.click(screen.getByRole('button', { name: JENS }))
    expect(screen.getByText('2 poster valgt')).toBeInTheDocument()
    expect(velg('31')).toBeChecked()
    expect(velg('33')).toBeChecked()
    expect(velg('32')).not.toBeChecked()
  })
})

describe('poster uten to par øyne', () => {
  const KARI = 'Kari N.'
  const OLA = 'Ola D.'

  /** En post satt ut av én og kontrollert av en annen — eller den samme. */
  const kontrollert = (id: string, satteUt: string, kontrollerte: string) => ({
    controlId: id,
    state: 'kontrollert' as const,
    utført: {
      utsatt: { by: satteUt, at: '2026-08-14T14:20:00.000Z' },
      kontrollert: { by: kontrollerte, at: '2026-08-14T15:00:00.000Z' },
    },
  })

  it('sier hvor mange poster som mangler den', () => {
    // Lista er der dette kan gjøres noe med: kvelden før løpet er det ennå tid
    // til å sende noen ut.
    oppsett({
      kontrollAvAnnen: ['kontrollert'],
      statuses: statuser([
        kontrollert('c1', KARI, KARI),
        kontrollert('c2', KARI, OLA),
      ]),
    })

    expect(
      screen.getByText('1 post er satt ut og kontrollert av samme person.'),
    ).toBeInTheDocument()
  })

  it('teller flere poster i flertall', () => {
    oppsett({
      kontrollAvAnnen: ['kontrollert'],
      statuses: statuser([
        kontrollert('c1', KARI, KARI),
        kontrollert('c2', OLA, OLA),
      ]),
    })

    expect(
      screen.getByText('2 poster er satt ut og kontrollert av samme person.'),
    ).toBeInTheDocument()
  })

  it('sier ingenting når alle har hatt to par øyne på seg', () => {
    oppsett({
      kontrollAvAnnen: ['kontrollert'],
      statuses: statuser([kontrollert('c1', KARI, OLA)]),
    })

    expect(
      screen.queryByText(/av samme person/),
    ).not.toBeInTheDocument()
  })

  it('sier ingenting når arrangementet ikke har bedt om to par øyne', () => {
    // Et lite løp der én person gjør alt, skal ikke få en advarsel om at det
    // er nettopp det som skjer.
    oppsett({
      kontrollAvAnnen: [],
      statuses: statuser([kontrollert('c1', KARI, KARI)]),
    })

    expect(
      screen.queryByText(/av samme person/),
    ).not.toBeInTheDocument()
  })
})

describe('postoversikten', () => {
  it('viser hver post med kode, status og utstyr', () => {
    oppsett({
      statuses: statuser([
        { controlId: 'c1', state: 'utsatt', enheter: 2, stativ: true },
      ]),
    })

    // Velg (0), [kode er en th], løyper (1), beskrivelse (2), status (3) …
    const celler = within(rad('31')).getAllByRole('cell')
    expect(celler[3]).toHaveTextContent('Satt ut')
    expect(celler[4]).toHaveTextContent('2')
    expect(celler[5]).toHaveTextContent('Ja')
  })

  it('summerer det bilen skal ha med', () => {
    oppsett({
      statuses: statuser([
        { controlId: 'c1', state: 'utsatt', enheter: 2, stativ: true },
      ]),
    })
    // 2 på den ene posten, og standarden på de tre andre.
    expect(screen.getByText(/5 stemplingsenheter/)).toBeInTheDocument()
    expect(screen.getByText(/1 med stativ eller fot/)).toBeInTheDocument()
  })

  it('advarer om en kode som brukes flere steder', () => {
    // Løperen stempler den ene og får den andre godkjent. Det skal ikke være
    // noe man må lete i en kolonne for å oppdage.
    oppsett({ statuses: statuser([{ controlId: 'c2', state: 'utsatt', code: '31' }]) })
    expect(
      screen.getByText(/Samme kode brukes av flere poster: 31/),
    ).toBeInTheDocument()
  })

  it('åpner posten som trykkes', async () => {
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(rad('32'))
    expect(props.onSelect).toHaveBeenCalledWith('c2')
  })

  it('lar hver rad nås med tastatur', async () => {
    // Raden tar imot et fingertrykk, men et trykk på en rad er ingenting for
    // den som bruker tastatur eller skjermleser. Koden er derfor en knapp.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(screen.getByRole('button', { name: '31' }))
    expect(props.onSelect).toHaveBeenCalledWith('c1')
  })

  it('tilbyr både regneark og PDF', () => {
    // To ulike behov: regne videre på tallene, eller ha lista på papir i bilen.
    oppsett()
    expect(
      screen.getByRole('button', { name: 'Last ned regneark' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Last ned PDF' }),
    ).toBeInTheDocument()
  })

  it('sier fra når arrangementet ikke har poster', () => {
    oppsett({ event: { ...EVENT, controls: [], courses: [] } })
    expect(screen.getByText('Ingen poster i arrangementet.')).toBeInTheDocument()
  })
})

describe('poster med oppgaver som ikke er huket av', () => {
  const KARI = 'Kari N.'
  const HAKE = { by: KARI, at: '2026-08-14T15:00:00.000Z' }

  const OPPGAVE: Oppgave = {
    id: 'o1',
    eventId: 'ev1',
    trinn: 'kontrollert',
    tekst: 'Les av batterinivået',
    n: 0,
    at: '2026-08-14T09:00:00.000Z',
  }

  /** En post som er kontrollert, med eller uten oppgaven huket av. */
  const kontrollert = (id: string, huket: boolean): ControlStatus => ({
    controlId: id,
    state: 'kontrollert',
    utført: { kontrollert: HAKE },
    ...(huket ? { avkrysset: { o1: HAKE } } : {}),
  })

  it('sier hvor mange poster som ble tatt videre uten dem', () => {
    // Kvelden før løpet er det ennå tid til å gjøre noe med det.
    oppsett({
      oppgaver: [OPPGAVE],
      statuses: statuser([kontrollert('c1', false), kontrollert('c2', true)]),
    })

    expect(
      screen.getByText(
        '1 post er tatt videre med sjekkpunkter som ikke er huket av.',
      ),
    ).toBeInTheDocument()
  })

  it('teller flere poster i flertall', () => {
    oppsett({
      oppgaver: [OPPGAVE],
      statuses: statuser([kontrollert('c1', false), kontrollert('c2', false)]),
    })

    expect(
      screen.getByText(
        '2 poster er tatt videre med sjekkpunkter som ikke er huket av.',
      ),
    ).toBeInTheDocument()
  })

  it('sier ingenting når alt er huket av', () => {
    oppsett({
      oppgaver: [OPPGAVE],
      statuses: statuser([kontrollert('c1', true)]),
    })

    expect(screen.queryByText(/ikke er huket av/)).not.toBeInTheDocument()
  })

  it('sier ingenting om poster som ikke er kommet dit ennå', () => {
    // En post som ikke er kontrollert har ikke glemt kontrollørens oppgaver.
    // Den venter bare på kontrolløren.
    oppsett({
      oppgaver: [OPPGAVE],
      statuses: statuser([{ controlId: 'c1', state: 'utsatt' }]),
    })

    expect(screen.queryByText(/ikke er huket av/)).not.toBeInTheDocument()
  })

  it('sier ingenting når arrangementet ikke har oppgaver', () => {
    oppsett({ statuses: statuser([kontrollert('c1', false)]) })
    expect(screen.queryByText(/ikke er huket av/)).not.toBeInTheDocument()
  })
})

describe('å velge mange rader', () => {
  const velg = (kode: string) =>
    screen.getByRole('checkbox', { name: `Velg post ${kode}` })

  it('tar hele intervallet med et skift-trykk', async () => {
    // «Du tar 31 til 34» er ett drag i lista, ikke fire trykk.
    const bruker = userEvent.setup()
    oppsett()

    await bruker.click(velg('31'))
    await bruker.keyboard('{Shift>}')
    await bruker.click(velg('34'))
    await bruker.keyboard('{/Shift}')

    expect(screen.getByText('4 poster valgt')).toBeInTheDocument()
    expect(velg('32')).toBeChecked()
    expect(velg('33')).toBeChecked()
  })

  it('tar alle med boksen i overskriften, og slipper dem igjen', async () => {
    const bruker = userEvent.setup()
    oppsett()
    const alle = screen.getByRole('checkbox', { name: 'Velg alle poster' })

    await bruker.click(alle)
    expect(screen.getByText('4 poster valgt')).toBeInTheDocument()

    await bruker.click(alle)
    expect(screen.queryByText(/poster valgt/)).not.toBeInTheDocument()
  })
})

describe('å sette status på flere poster', () => {
  const velg = (kode: string) =>
    screen.getByRole('checkbox', { name: `Velg post ${kode}` })

  it('setter samme status på hele utvalget', async () => {
    // Fire poster ble hentet inn på samme tur. Å måtte åpne hver av dem i
    // kartet for å si det er fire omveier.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(velg('31'))
    await bruker.click(velg('32'))
    await bruker.selectOptions(screen.getByLabelText('Status'), 'innhentet')
    await bruker.click(screen.getByRole('button', { name: 'Sett status' }))

    expect(props.onSettStatus).toHaveBeenCalledWith(['c1', 'c2'], 'innhentet')
  })

  it('tilbyr problem, som ikke står på stigen', async () => {
    // En runde der fire poster viste seg å være borte, er like mye en runde.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(velg('31'))
    await bruker.selectOptions(screen.getByLabelText('Status'), 'problem')
    await bruker.click(screen.getByRole('button', { name: 'Sett status' }))

    expect(props.onSettStatus).toHaveBeenCalledWith(['c1'], 'problem')
  })

  it('tømmer utvalget etterpå', async () => {
    const bruker = userEvent.setup()
    oppsett()

    await bruker.click(velg('31'))
    await bruker.click(screen.getByRole('button', { name: 'Sett status' }))

    expect(velg('31')).not.toBeChecked()
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
  })
})

describe('kolonnene for oppgaver', () => {
  const JENS = 'Jens H.'
  const KARI = 'Kari N.'

  const bytt = (bruker: ReturnType<typeof userEvent.setup>) =>
    bruker.click(screen.getByRole('button', { name: 'Oppgaver' }))

  it('gir hvert trinn sin egen kolonne', async () => {
    // «Hvem tar inntaket» skal kunne leses nedover én kolonne.
    const bruker = userEvent.setup()
    oppsett({
      steg: ['planlagt', 'utsatt', 'kontrollert', 'innhentet'],
      statuses: statuser([
        {
          controlId: 'c1',
          state: 'utsatt',
          tildelt: { kontrollert: JENS, innhentet: KARI },
        },
      ]),
    })
    await bytt(bruker)

    const celler = within(rad('31')).getAllByRole('cell')
    // Velg, [kode], løyper, status, og så én kolonne per oppgave.
    expect(celler[2]).toHaveTextContent('Satt ut')
    expect(celler[3]).toHaveTextContent('')
    expect(celler[4]).toHaveTextContent(JENS)
    expect(celler[5]).toHaveTextContent(KARI)
  })

  it('lar et trinn ingen har fått stå tomt', async () => {
    // En tom kolonne er også et svar: det er den ingen har fått ennå.
    const bruker = userEvent.setup()
    oppsett({ steg: ['planlagt', 'utsatt', 'innhentet'] })
    await bytt(bruker)

    const celler = within(rad('31')).getAllByRole('cell')
    expect(celler[3]).toHaveTextContent('')
    expect(celler[4]).toHaveTextContent('')
  })

  it('har en overskrift per trinn arrangementet bruker', async () => {
    // Trinn som er slått av skal ikke stå der som en kolonne ingen fyller.
    const bruker = userEvent.setup()
    oppsett({ steg: ['planlagt', 'utsatt', 'innhentet'] })
    await bytt(bruker)

    expect(
      screen.getByRole('columnheader', { name: 'Ta inn post' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('columnheader', { name: 'Sett ut merkebånd' }),
    ).not.toBeInTheDocument()
  })
})

describe('forhåndsvisningen av posten', () => {
  const JENS = 'Jens H.'

  /**
   * Kartutsnittet, som appen sender inn ferdig tegnet.
   *
   * Står inne for MapView: den viser posten kartet står på, hvilke som er huket
   * av, og gir en knapp per post så trykk i kartet kan prøves.
   */
  const utsnitt = ({ markert, valgte, onVelg }: ForhåndsvisningArg) => (
    <div>
      <div data-testid="kart">{markert ?? 'ingen'}</div>
      <div data-testid="huket">{[...valgte].sort().join(',') || 'ingen'}</div>
      {['c1', 'c2', 'c3'].map((id) => (
        <button key={id} onClick={() => onVelg(id)}>
          {`kartpost ${id}`}
        </button>
      ))}
    </div>
  )

  it('viser posten som trykkes framfor å forlate lista', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(rad('32'))

    expect(screen.getByTestId('kart')).toHaveTextContent('c2')
    expect(props.onSelect).not.toHaveBeenCalled()
  })

  it('åpner posten i hovedkartet fra kortet', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(rad('32'))
    await bruker.click(screen.getByRole('button', { name: 'Åpne i kartet' }))

    expect(props.onSelect).toHaveBeenCalledWith('c2')
  })

  it('viser hele fordelingen på posten, også trinn ingen har fått', async () => {
    const bruker = userEvent.setup()
    oppsett({
      forhåndsvisning: utsnitt,
      steg: ['planlagt', 'utsatt', 'innhentet'],
      statuses: statuser([
        { controlId: 'c1', state: 'planlagt', tildelt: { utsatt: JENS } },
      ]),
    })

    await bruker.click(rad('31'))

    const kort = screen.getByRole('complementary', { name: 'Valgt post' })
    expect(within(kort).getByText(JENS)).toBeInTheDocument()
    // Inntaket har ingen fått, og det skal stå som et åpent spørsmål.
    expect(within(kort).getByText('Ta inn post')).toBeInTheDocument()
    expect(within(kort).getByText('—')).toBeInTheDocument()
  })

  it('går rett til hovedkartet uten utsnitt ved siden av', async () => {
    // På en telefon er skjermen lista, og da er hovedkartet eneste vei til å
    // se hvor posten står.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(rad('32'))
    expect(props.onSelect).toHaveBeenCalledWith('c2')
  })
})

describe('løypekolonnen', () => {
  // Velg (0), [kode er en th], løyper (1).
  const celle = (kode: string) =>
    within(rad(kode)).getAllByRole('cell')[1]

  it('viser tallet framfor navnene', () => {
    // Løypenavnene er det breieste i tabellen, og som regel er det tallet man
    // er ute etter.
    oppsett()
    expect(celle('31')).toHaveTextContent(/^2$/)
    expect(screen.queryByText('A-løypa')).not.toBeInTheDocument()
  })

  it('slår ut navnene for den ene posten man trykker på', async () => {
    const bruker = userEvent.setup()
    oppsett()

    await bruker.click(
      screen.getByRole('button', { name: 'Post 31 er med i 2 løyper' }),
    )

    expect(celle('31')).toHaveTextContent('A-løypa, B-løypa')
    // De andre postene står som før: spørsmålet gjaldt denne ene.
    expect(celle('32')).toHaveTextContent(/^1$/)
  })

  it('åpner ikke posten når cella trykkes', async () => {
    // Å be om løypenavnene er ikke å be om å få se posten.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(
      screen.getByRole('button', { name: 'Post 31 er med i 2 løyper' }),
    )

    expect(props.onSelect).not.toHaveBeenCalled()
  })

  it('slår ut alle med pila i overskriften, og igjen', async () => {
    const bruker = userEvent.setup()
    oppsett()
    const pil = screen.getByRole('button', { name: /Løyper/ })

    await bruker.click(pil)
    expect(celle('31')).toHaveTextContent('A-løypa, B-løypa')
    expect(celle('32')).toHaveTextContent('A-løypa')

    await bruker.click(pil)
    expect(celle('31')).toHaveTextContent(/^2$/)
  })

  it('lar en post ingen løype bruker stå med null', () => {
    // Null er et svar man vil se, ikke en tom celle man lurer på.
    oppsett({
      event: {
        ...EVENT,
        courses: [
          { id: 'k1', name: 'A-løypa', controlIds: ['c2'], lengthM: 4200 },
        ],
      },
    })
    expect(celle('31')).toHaveTextContent(/^0$/)
  })
})

describe('å huke av poster i kartutsnittet', () => {
  const utsnitt = ({ markert, valgte, onVelg }: ForhåndsvisningArg) => (
    <div>
      <div data-testid="kart">{markert ?? 'ingen'}</div>
      <div data-testid="huket">{[...valgte].sort().join(',') || 'ingen'}</div>
      {['c1', 'c2', 'c3'].map((id) => (
        <button key={id} onClick={() => onVelg(id)}>
          {`kartpost ${id}`}
        </button>
      ))}
    </div>
  )

  const kartpost = (id: string) =>
    screen.getByRole('button', { name: `kartpost ${id}` })

  it('bygger utvalget av flere trykk i kartet', async () => {
    // «Disse åtte til Jens» er lettere å peke ut i terrenget enn å finne igjen
    // som åtte koder i en liste sortert på kode.
    const bruker = userEvent.setup()
    oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(kartpost('c1'))
    await bruker.click(kartpost('c3'))

    expect(screen.getByTestId('huket')).toHaveTextContent('c1,c3')
    expect(screen.getByText('2 poster valgt')).toBeInTheDocument()
  })

  it('huker av igjen ved nytt trykk', async () => {
    const bruker = userEvent.setup()
    oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(kartpost('c1'))
    await bruker.click(kartpost('c1'))

    expect(screen.getByTestId('huket')).toHaveTextContent('ingen')
  })

  it('krysser av den samme boksen i tabellen', async () => {
    // Kartet og tabellen er to veier til det samme utvalget, ikke to utvalg.
    const bruker = userEvent.setup()
    oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(kartpost('c2'))

    expect(
      screen.getByRole('checkbox', { name: 'Velg post 32' }),
    ).toBeChecked()
  })

  it('flytter ikke kartet når en post hukes av', async () => {
    // Et kart som sentrerte seg på hvert trykk ville dratt de neste postene ut
    // av synsfeltet mellom hvert av dem.
    const bruker = userEvent.setup()
    oppsett({ forhåndsvisning: utsnitt })

    await bruker.click(rad('31'))
    await bruker.click(kartpost('c3'))

    expect(screen.getByTestId('kart')).toHaveTextContent('c1')
  })

  it('gir ansvaret til det som er huket av i kartet', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ forhåndsvisning: utsnitt, kjenteNavn: ['Jens H.'] })

    await bruker.click(kartpost('c1'))
    await bruker.click(kartpost('c2'))
    await bruker.type(screen.getByLabelText('Hvem'), 'Jens H.')
    await bruker.click(screen.getByRole('button', { name: 'Gi oppgaven' }))

    expect(props.onTildel).toHaveBeenCalledWith(
      ['c1', 'c2'],
      expect.any(String),
      'Jens H.',
    )
  })
})

describe('verktøylinja for utvalget', () => {
  const velg = (kode: string) =>
    screen.getByRole('checkbox', { name: `Velg post ${kode}` })

  /** Gruppene, i den rekkefølgen de står. */
  const grupper = () =>
    [...document.querySelectorAll('.fordel-gruppe legend')].map(
      (el) => el.textContent,
    )

  it('sier hva hver gruppe gjør', async () => {
    // To nedtrekk med de samme trinnavnene i er ikke til å skille fra
    // hverandre uten en overskrift som sier hva de gjør.
    const bruker = userEvent.setup()
    oppsett()
    await bruker.click(velg('31'))

    expect(grupper()).toEqual([
      'Sett status på postene',
      'Gi en oppgave til noen',
    ])
  })

  it('setter statusen først', async () => {
    // Statusen er det man kommer hit for oftest — en runde er gjort, og lista
    // skal si det — mens fordelingen gjøres én gang før løpet.
    const bruker = userEvent.setup()
    oppsett()
    await bruker.click(velg('31'))

    expect(grupper()[0]).toBe('Sett status på postene')
  })

  it('skiller statusen fra oppgaven i ordvalget', async () => {
    // Statusen står i fortid, oppgaven i bydeform: Jens får ikke «Satt ut»,
    // han får beskjed om å sette ut posten.
    const bruker = userEvent.setup()
    oppsett({ steg: ['planlagt', 'utsatt'] })
    await bruker.click(velg('31'))

    expect(
      within(screen.getByLabelText('Status')).getByRole('option', {
        name: 'Satt ut',
      }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Oppgave')).getByRole('option', {
        name: 'Sett ut post',
      }),
    ).toBeInTheDocument()
  })
})

describe('kodene i lista', () => {
  const MED_SPESIALPOSTER: EventData = {
    ...EVENT,
    controls: [
      { ...post('s1', ''), kind: 'start', code: undefined },
      { ...post('f1', ''), kind: 'finish', code: undefined },
      post('c1', '31'),
    ],
    courses: [
      { id: 'k1', name: 'A-løypa', controlIds: ['s1', 'c1', 'f1'], lengthM: 1 },
    ],
  }

  it('gir start og mål kodene S1 og F1 når fila ikke gjør det', () => {
    // Uten en kolonne som sier hva posten er, må koden gjøre det — og S1 og F1
    // er kodene løypeprogrammene selv bruker.
    oppsett({ event: MED_SPESIALPOSTER })
    expect(screen.getByRole('button', { name: 'S1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'F1' })).toBeInTheDocument()
  })

  it('viser ikke lenger hva slags post det er i en egen kolonne', () => {
    // Det er implisitt i koden, og kolonnen tok plass fra beskrivelsen.
    oppsett({ event: MED_SPESIALPOSTER })
    expect(
      screen.queryByRole('columnheader', { name: 'Rolle' }),
    ).not.toBeInTheDocument()
  })
})
