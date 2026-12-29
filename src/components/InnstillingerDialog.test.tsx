import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  InnstillingerDialog,
  type InnstillingerDialogProps,
} from './InnstillingerDialog'
import { STEG, aktiveSteg, tellStatuser } from '../lib/status'
import type { ControlState, Justering, ProjectedGeoref } from '../lib/types'

function oppsett(over: Partial<InnstillingerDialogProps> = {}) {
  const props: InnstillingerDialogProps = {
    eventTitle: 'Sommercup 4',
    startfane: 'framdrift',
    steg: STEG,
    antall: tellStatuser([]),
    onEndreSteg: vi.fn(),
    kontrollAvAnnen: [],
    onEndreKontrollAvAnnen: vi.fn(),
    oppgaver: [],
    onNyOppgave: vi.fn(),
    onEndreOppgave: vi.fn(),
    onFjernOppgave: vi.fn(),
    paatrykk: {
      kartmålestokk: 10000,
      utskriftsmålestokk: 10000,
      modus: 'forstørret',
    },
    paatrykkFraFil: 10000,
    løypefilnavn: 'sommercup.ppen',
    onEndrePaatrykk: vi.fn(),
    onNullstillPaatrykk: vi.fn(),
    calPoints: [],
    mapScale: 10000,
    georefFraKart: null,
    brukerEgenKalibrering: false,
    justering: undefined,
    justeringsavvik: null,
    kanJustere: true,
    gpsAccuracy: null,
    onStartPick: vi.fn(),
    onStartKartpick: vi.fn(),
    onStartJustering: vi.fn(),
    onFjernJustering: vi.fn(),
    onFjernCalPoint: vi.fn(),
    onLagreGeoref: vi.fn(),
    onNullstillGeoref: vi.fn(),
    strengModus: true,
    onEndreStrengModus: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  render(<InnstillingerDialog {...props} />)
  return props
}

const boks = (navn: string) =>
  screen.getByRole('checkbox', { name: new RegExp(navn) })

const fane = (navn: string) => screen.getByRole('tab', { name: navn })

describe('fanene', () => {
  it('åpner på fanen den blir bedt om', () => {
    // Den som kommer tilbake fra å ha målt inn et kalibreringspunkt, skal se
    // kalibreringen igjen framfor å lete seg fram til den på nytt.
    oppsett({ startfane: 'kart' })
    expect(screen.getByRole('heading', { name: 'Kalibrering' })).toBeInTheDocument()
  })

  it('samler alle innstillingene i én dialog', async () => {
    const bruker = userEvent.setup()
    oppsett()

    expect(boks('Prøveløpt')).toBeInTheDocument()

    await bruker.click(fane('Kart'))
    expect(screen.getByLabelText('Utskriftsmålestokk')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Kalibrering' })).toBeInTheDocument()

    await bruker.click(fane('Sikkerhet'))
    expect(boks('Streng modus')).toBeInTheDocument()
  })
})

describe('kravet om at kontrollen gjøres av en annen', () => {
  const krav = (navn: string) =>
    screen.getByRole('checkbox', {
      name: new RegExp(`Må gjøres av en annen enn den som ${navn}`),
    })

  it('står under kontrolltrinnene, og bare der', () => {
    // Det er et underspørsmål til trinnet: har løpet dette arbeidet, og krever
    // det to personer? Utsetting og merking er arbeid, ikke kontroll av arbeid.
    oppsett()
    const alle = screen
      .getAllByRole('checkbox')
      .filter((boks) => boks.closest('.kravvalg'))
    expect(alle).toHaveLength(2)
    expect(krav('merket')).toBeInTheDocument()
    expect(krav('satte ut')).toBeInTheDocument()
  })

  it('er av når arrangementet ikke har bedt om det', () => {
    oppsett()
    expect(krav('satte ut')).not.toBeChecked()
  })

  it('er på for trinnene arrangementet krever', () => {
    oppsett({ kontrollAvAnnen: ['kontrollert'] })
    expect(krav('satte ut')).toBeChecked()
    expect(krav('merket')).not.toBeChecked()
  })

  it('lagrer med én gang, i stigens rekkefølge', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ kontrollAvAnnen: ['kontrollert'] })

    await bruker.click(krav('merket'))

    expect(props.onEndreKontrollAvAnnen).toHaveBeenCalledWith([
      'merke-kontrollert',
      'kontrollert',
    ])
  })

  it('slår kravet av igjen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ kontrollAvAnnen: ['kontrollert'] })

    await bruker.click(krav('satte ut'))

    expect(props.onEndreKontrollAvAnnen).toHaveBeenCalledWith([])
  })

  it('vises ikke for et trinn arrangementet har slått av', () => {
    // Et trinn som ikke finnes, kan ikke kreve noe av noen.
    oppsett({ steg: aktiveSteg(['sjekket', 'merket', 'utsatt']) })
    expect(
      screen.queryByRole('checkbox', {
        name: /Må gjøres av en annen enn den som satte ut/,
      }),
    ).not.toBeInTheDocument()
  })

  it('rydder bort kravet når trinnet slås av', async () => {
    // Ellers ville regelen blitt liggende igjen om et trinn som ikke finnes,
    // og dukket opp igjen den dagen trinnet ble slått på.
    const bruker = userEvent.setup()
    const props = oppsett({ kontrollAvAnnen: ['kontrollert'] })

    await bruker.click(boks('^Post kontrollert'))

    expect(props.onEndreSteg).toHaveBeenCalled()
    expect(props.onEndreKontrollAvAnnen).toHaveBeenCalledWith([])
  })
})

describe('valget av trinn', () => {
  it('viser hele stigen, også trinnene som ikke kan slås av', () => {
    // En liste som bare viste det man kan velge, ville sagt at stigen har fem
    // trinn.
    oppsett()
    // Kravet om en annen kontrollør har sine egne avkryssinger under
    // kontrolltrinnene, og de er ikke trinn i stigen.
    const trinn = screen
      .getAllByRole('checkbox')
      .filter((boks) => !boks.closest('.kravvalg'))
    expect(trinn).toHaveLength(STEG.length)
  })

  it('låser trinnene arrangementet ikke kan være uten', () => {
    oppsett()
    expect(boks('Planlagt')).toBeDisabled()
    expect(boks('Satt ut')).toBeDisabled()
    expect(boks('Merket')).toBeEnabled()
  })

  it('lagrer med én gang et trinn slås av, i stigens rekkefølge', async () => {
    // Panelet har ingen lagreknapp: en knapp som må finnes igjen etterpå er en
    // knapp som blir glemt med hansker på.
    const bruker = userEvent.setup()
    const props = oppsett()

    await bruker.click(boks('^Merket'))

    expect(props.onEndreSteg).toHaveBeenCalledWith([
      'planlagt',
      'sjekket',
      'merke-kontrollert',
      'utsatt',
      'kontrollert',
      'prøveløpt',
      'innhentet',
    ])
  })

  it('tar med de faste trinnene selv om alt annet er av', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ steg: aktiveSteg([]) })

    // Alle trinn på igjen, og så av med ett: resultatet skal fortsatt ha
    // planlagt og utsatt med.
    await bruker.click(screen.getByRole('button', { name: 'Slå på alle trinn' }))
    expect(props.onEndreSteg).toHaveBeenCalledWith(STEG)
  })

  it('sier fra om poster som blir stående på et trinn som slås av', () => {
    // De blir ikke borte, men de blir stående på et trinn ingen andre kan
    // sette — og det er verdt å vite.
    oppsett({
      steg: aktiveSteg([]),
      antall: tellStatuser(['merket', 'merket'] as ControlState[]),
    })

    expect(
      screen.getByText('2 poster står på dette trinnet, og blir stående.'),
    ).toBeInTheDocument()
  })
})

describe('streng modus', () => {
  it('står på, og kan slås av herfra', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'sikkerhet' })

    const avkryssing = boks('Streng modus')
    expect(avkryssing).toBeChecked()

    await bruker.click(avkryssing)
    expect(props.onEndreStrengModus).toHaveBeenCalledWith(false)
  })

  it('viser at den er av når den er slått av', () => {
    oppsett({ startfane: 'sikkerhet', strengModus: false })
    expect(boks('Streng modus')).not.toBeChecked()
  })
})

describe('kartpåtrykk', () => {
  it('lagrer en ny målestokk med én gang den velges', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })

    await bruker.selectOptions(
      screen.getByLabelText('Utskriftsmålestokk'),
      '7500',
    )

    expect(props.onEndrePaatrykk).toHaveBeenCalledWith({
      utskriftsmålestokk: 7500,
      modus: 'forstørret',
    })
  })

  it('lagrer ingen overstyring når valget er fila si egen', async () => {
    // Da følger arrangementet fila videre om løypene byttes ut, framfor å bli
    // stående på et tall som var riktig for forrige versjon.
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      paatrykkFraFil: 10000,
      paatrykk: {
        kartmålestokk: 10000,
        utskriftsmålestokk: 7500,
        modus: 'forstørret',
      },
    })

    await bruker.selectOptions(
      screen.getByLabelText('Utskriftsmålestokk'),
      '10000',
    )

    expect(props.onEndrePaatrykk).toHaveBeenCalledWith({})
  })
})

describe('luft mellom strek og postring', () => {
  it('lagrer en egen luft, og ingenting når den settes tilbake til appens', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })
    const felt = screen.getByLabelText('Luft mellom strek og postring (mm)')
    await bruker.clear(felt)
    await bruker.type(felt, '0')
    await bruker.tab()
    expect(props.onEndrePaatrykk).toHaveBeenLastCalledWith({ strekluft: 0 })
  })

  it('beholder lufta når noe annet på påtrykket endres', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret', strekluft: 0.5 },
    })
    await bruker.selectOptions(screen.getByLabelText('Kartnorm'), 'issprom')
    expect(props.onEndrePaatrykk).toHaveBeenLastCalledWith(
      expect.objectContaining({ norm: 'issprom', strekluft: 0.5 }),
    )
  })
})

describe('kartnorm og symbolstørrelser', () => {
  it('lagrer en annen norm enn målestokken gjetter, og ingenting når den velges tilbake', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })
    await bruker.selectOptions(screen.getByLabelText('Kartnorm'), 'issprom')
    expect(props.onEndrePaatrykk).toHaveBeenLastCalledWith({
      utskriftsmålestokk: 10000,
      modus: 'forstørret',
      norm: 'issprom',
    })
  })

  it('går tilbake til fila når normen er den fila sier', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      kartnormFraFil: 'isom',
      paatrykk: { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret', norm: 'issprom' },
    })
    await bruker.selectOptions(screen.getByLabelText('Kartnorm'), 'isom')
    expect(props.onEndrePaatrykk).toHaveBeenLastCalledWith({})
  })

  it('lagrer egne størrelser som forhold, med postringen som ytre diameter', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })
    expect(screen.queryByLabelText('Postring, ytre diameter')).toBeNull()
    await bruker.click(screen.getByLabelText('Normens størrelser (IOF)'))
    const ring = screen.getByLabelText('Postring, ytre diameter')
    // ISOM: 5,0 mm midt i streken, 5,35 mm ytterkant til ytterkant.
    expect(ring).toHaveValue(5.35)
    await bruker.clear(ring)
    await bruker.type(ring, '6.42')
    await bruker.tab()
    const [{ størrelser }] = vi.mocked(props.onEndrePaatrykk).mock.calls.at(-1)!
    expect(størrelser!.ring).toBeCloseTo(1.2)
    expect(størrelser!.strek).toBe(1)
    expect(størrelser!.nummer).toBe(1)
  })

  it('viser størrelsene fra løypefila når den har egne', () => {
    oppsett({
      startfane: 'kart',
      størrelserFraFil: { ring: 1, strek: 1, nummer: 0.725 },
      paatrykk: {
        kartmålestokk: 10000,
        utskriftsmålestokk: 10000,
        modus: 'forstørret',
        størrelser: { ring: 1, strek: 1, nummer: 0.725 },
      },
    })
    expect(screen.getByLabelText('Normens størrelser (IOF)')).not.toBeChecked()
    expect(screen.getByLabelText('Nummerhøyde')).toHaveValue(2.9)
  })
})

describe('kalibrering', () => {
  it('lukker panelet så punktet kan måles inn i kartet', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart', gpsAccuracy: 6 })

    await bruker.click(
      screen.getByRole('button', { name: 'Legg til punkt der jeg står' }),
    )

    expect(props.onStartPick).toHaveBeenCalled()
  })

  it('lar ikke punktet legges til der jeg står uten en fersk GPS-posisjon', () => {
    // Uten posisjon er det ingenting å feste punktet til. Før gikk trykket
    // gjennom, og feilen kom først da brukeren pekte i kartet.
    oppsett({ startfane: 'kart', gpsAccuracy: null })

    expect(screen.getByRole('button', { name: 'Legg til punkt der jeg står' })).toBeDisabled()
    expect(screen.getByText('Venter på GPS-posisjon …')).toBeInTheDocument()
  })

  it('lukker panelet også når punktet skal pekes ut i et flyfoto', async () => {
    // Den veien inn krever ingen GPS, og gjøres hjemmefra — men punktet i
    // orienteringskartet pekes ut på samme måte, så panelet må vekk først.
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })

    await bruker.click(
      screen.getByRole('button', { name: 'Legg til punkt fra flyfoto' }),
    )

    expect(props.onStartKartpick).toHaveBeenCalled()
    expect(props.onStartPick).not.toHaveBeenCalled()
  })

  it('viser hvor hvert punkt fikk posisjonen sin fra', () => {
    // To punkter målt på hver sin måte kan sprike, og da er kilden det første
    // man vil vite.
    oppsett({
      startfane: 'kart',
      calPoints: [
        { x: 0, y: 0, lat: 60, lon: 10, kilde: 'gps' },
        { x: 1000, y: 1000, lat: 60.01, lon: 10.01, kilde: 'kart' },
      ],
    })

    expect(screen.getByText('· fra GPS')).toBeInTheDocument()
    expect(screen.getByText('· fra flyfoto')).toBeInTheDocument()
  })

  it('lagrer først når punktene er målt inn', async () => {
    // Kalibreringen er en måling, og et halvferdig sett punkter skal ikke
    // flytte kartet under fingeren til noen som er ute og går.
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      calPoints: [
        { x: 0, y: 0, lat: 60, lon: 10 },
        { x: 1000, y: 1000, lat: 60.01, lon: 10.01 },
      ],
    })

    await bruker.click(screen.getByRole('button', { name: 'Lagre kalibrering' }))
    expect(props.onLagreGeoref).toHaveBeenCalled()
  })

  it('kan ikke lagres uten punkter', () => {
    oppsett({ startfane: 'kart' })
    expect(screen.getByRole('button', { name: 'Lagre kalibrering' })).toBeDisabled()
  })
})

describe('justering ved å dra postene på plass', () => {
  const kartetsEgen: ProjectedGeoref = {
    kind: 'projeksjon',
    epsg: 25832,
    easting: 450000,
    northing: 6470000,
    scale: 10000,
    grivation: 0,
  }

  it('lukker panelet og åpner flyfotoet med postene i', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({ startfane: 'kart' })

    await bruker.click(
      screen.getByRole('button', { name: 'Dra postene på plass' }),
    )

    expect(props.onStartJustering).toHaveBeenCalled()
  })

  it('sier hvorfor postene ikke kan dras når kartet ikke er stedfestet', () => {
    // Uten georeferering vet appen ikke hvor i flyfotoet postene skal tegnes,
    // og da er det ingenting å dra i.
    oppsett({ startfane: 'kart', kanJustere: false })

    expect(
      screen.getByRole('button', { name: 'Dra postene på plass' }),
    ).toBeDisabled()
    expect(screen.getByText(/må være georeferert eller kalibrert/)).toBeInTheDocument()
  })

  it('viser hvor mange poster som holder kartet på plass', () => {
    const justering: Justering = {
      ankre: [
        { x: 0, y: 0, lat: 60, lon: 10, label: '31', kilde: 'kart' },
        { x: 500, y: 300, lat: 60.01, lon: 10.01, label: '32', kilde: 'kart' },
      ],
      basis: kartetsEgen,
      avvikM: 0,
    }
    oppsett({ startfane: 'kart', georefFraKart: kartetsEgen, justering })

    expect(screen.getByText(/2 poster er dratt på plass/)).toBeInTheDocument()
    // Kartet er ikke lenger «georeferert ✓»: det er brukeren som har siste ord.
    expect(
      screen.getByRole('heading', { name: 'Kartet er georeferert' }),
    ).toBeInTheDocument()
  })

  it('sier fra når justeringen dreier et georeferert kart', () => {
    // Kartfila oppgir dreining og målestokk selv, og de er eksakte. Utleder
    // dragene noe annet, er det som regel lesingen av fila som er gal — og da
    // skal ikke appen la det gå stille forbi.
    oppsett({
      startfane: 'kart',
      georefFraKart: kartetsEgen,
      justering: {
        ankre: [
          { x: 0, y: 0, lat: 60, lon: 10, kilde: 'kart' },
          { x: 500, y: 300, lat: 60.01, lon: 10.01, kilde: 'kart' },
        ],
        basis: kartetsEgen,
        avvikM: 0,
      },
      justeringsavvik: {
        dreidGrader: 4.2,
        målestokk: 10240,
        målestokkIFila: 10000,
        mistenkelig: true,
      },
    })

    expect(screen.getByText(/4.2° med klokka/)).toBeInTheDocument()
    expect(screen.getByText(/lest feil framfor at den er feil/)).toBeInTheDocument()
  })

  it('tier om en justering som holder seg innenfor det fila sier', () => {
    oppsett({
      startfane: 'kart',
      georefFraKart: kartetsEgen,
      justering: {
        ankre: [{ x: 0, y: 0, lat: 60, lon: 10, kilde: 'kart' }],
        basis: kartetsEgen,
        avvikM: 0,
      },
      justeringsavvik: {
        dreidGrader: 0,
        målestokk: 10000,
        målestokkIFila: 10000,
        mistenkelig: false,
      },
    })

    expect(screen.queryByText(/lest feil/)).not.toBeInTheDocument()
  })

  it('lar justeringen kastes, så kartfilas egen georeferering gjelder igjen', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      georefFraKart: kartetsEgen,
      justering: {
        ankre: [{ x: 0, y: 0, lat: 60, lon: 10, kilde: 'kart' }],
        basis: kartetsEgen,
        avvikM: 0,
      },
    })

    await bruker.click(screen.getByRole('button', { name: 'Fjern justeringen' }))
    expect(props.onFjernJustering).toHaveBeenCalled()
  })
})

describe('omfang', () => {
  it('viser trinn, sjekklister og sikkerhet for feltarbeidet, uten kartfanen', () => {
    oppsett({ omfang: 'felt' })
    expect(screen.getByRole('heading', { name: 'Trinn og sjekklister' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Framdrift',
      'Sjekklister',
      'Sikkerhet',
    ])
  })

  it('viser bare kalibreringen for kartet', () => {
    oppsett({ omfang: 'kart', startfane: 'kart' })
    expect(screen.getByRole('heading', { name: 'Kalibrering' })).toBeInTheDocument()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByText(/utskriftsmålestokk/i)).toBeNull()
    expect(screen.getByRole('button', { name: /Legg til punkt fra flyfoto/ })).toBeInTheDocument()
  })

  it('viser bare påtrykket for utskriften', () => {
    oppsett({ omfang: 'utskrift', startfane: 'kart' })
    expect(screen.getByRole('heading', { name: 'Kartpåtrykk' })).toBeInTheDocument()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.getByText(/utskriftsmålestokk/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Legg til punkt fra flyfoto/ })).toBeNull()
  })
})

describe('påtrykk per løype', () => {
  const løyper = [
    { id: 'a', navn: 'Lang', målestokk: 15000 },
    { id: 'b', navn: 'Kort' },
  ]

  it('lagrer bare det løypa har annerledes enn de andre', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      omfang: 'utskrift',
      løyper,
      onEndrePaatrykkLøype: vi.fn(),
    })
    await bruker.selectOptions(screen.getByLabelText('Gjelder'), 'a')
    // Målestokken har sitt hjem i løypeskjemaet.
    expect(screen.queryByLabelText('Utskriftsmålestokk')).not.toBeInTheDocument()
    expect(screen.getByText(/skrives ut i 1:15 000/)).toBeInTheDocument()

    await bruker.click(boks('Normens størrelser'))
    const strek = screen.getByLabelText('Strekbredde')
    await bruker.clear(strek)
    await bruker.type(strek, '0.3')
    await bruker.tab()
    expect(props.onEndrePaatrykkLøype).toHaveBeenLastCalledWith('a', {
      størrelser: { ring: 1, strek: expect.closeTo(0.3 / 0.35, 5), nummer: 1 },
    })
    expect(props.onEndrePaatrykk).not.toHaveBeenCalled()
  })

  it('slipper løypas egne innstillinger', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      omfang: 'utskrift',
      løyper,
      startløype: 'b',
      paatrykk: {
        kartmålestokk: 10000,
        utskriftsmålestokk: 10000,
        modus: 'forstørret',
        perLøype: { b: { strekluft: 0 } },
      },
      onEndrePaatrykkLøype: vi.fn(),
    })
    await bruker.click(screen.getByRole('button', { name: 'Som alle løypene' }))
    expect(props.onEndrePaatrykkLøype).toHaveBeenLastCalledWith('b', undefined)
  })

  it('kan legge det felles på alle løypene', async () => {
    const bruker = userEvent.setup()
    const props = oppsett({
      startfane: 'kart',
      omfang: 'utskrift',
      løyper,
      paatrykk: {
        kartmålestokk: 10000,
        utskriftsmålestokk: 10000,
        modus: 'forstørret',
        perLøype: { a: { modus: 'kart' }, b: { strekluft: 0 } },
      },
      onEndrePaatrykkLøype: vi.fn(),
    })
    expect(screen.getByText(/2 løyper har egne innstillinger/)).toBeInTheDocument()
    await bruker.click(screen.getByRole('button', { name: 'Bruk dette i alle løypene' }))
    expect(props.onEndrePaatrykkLøype).toHaveBeenCalledWith('a', undefined)
    expect(props.onEndrePaatrykkLøype).toHaveBeenCalledWith('b', undefined)
  })
})
