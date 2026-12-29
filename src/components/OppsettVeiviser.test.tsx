import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OppsettVeiviser, type OppsettVeiviserProps } from './OppsettVeiviser'
import type { Course, ProjectedGeoref } from '../lib/types'

const UTM_GEOREF: ProjectedGeoref = {
  kind: 'projeksjon',
  epsg: 25832,
  crsName: 'ETRS89 / UTM zone 32N',
  scale: 10000,
  easting: 440000,
  northing: 6440000,
  grivation: 0,
}

function oppsett(over: Partial<OppsettVeiviserProps> = {}) {
  const props: OppsettVeiviserProps = {
    startSteg: 'georef',
    nyttLøp: true,
    title: 'Sommercup 4',
    eventDate: '2027-06-15',
    mapFileName: 'Grimevann_2024.ocd',
    courseFileName: 'Sommercup_4.ppen',
    mapScale: 10000,
    mapFormat: 'ocad',
    kartStørrelseM: { bredde: 2400, høyde: 1800 },
    kartkropp: null,
    kroppStørrelseM: null,
    georef: UTM_GEOREF,
    fromMap: UTM_GEOREF,
    sjekketOverlegg: false,
    kartinfo: null,
    courses: [],
    controlCount: 0,
    erOcadLøypefil: false,
    kanEndreKart: true,
    kanEndreLøyper: true,
    innlogget: true,
    deltPåServer: false,
    vert: 'loyper.klubb.no',
    onEndreArrangement: vi.fn(),
    onByttKart: vi.fn(),
    onVisOverlegg: vi.fn(),
    onStartKalibrering: vi.fn(),
    onStartBeskjæring: vi.fn(),
    onFjernBeskjæring: vi.fn().mockResolvedValue(undefined),
    onLagreKartinfo: vi.fn().mockResolvedValue(undefined),
    onLeggTilLøyper: vi.fn().mockResolvedValue(undefined),
    onLagrePåServer: vi.fn().mockResolvedValue(undefined),
    onBarePåEnheten: vi.fn(),
    onÅpneDeling: vi.fn(),
    onFerdig: vi.fn(),
    onClose: vi.fn(),
    ...over,
  }
  const { rerender } = render(<OppsettVeiviser {...props} />)
  /** Tegner veiviseren på nytt med nye verdier, uten å åpne den på nytt. */
  const endre = (nye: Partial<OppsettVeiviserProps>) =>
    rerender(<OppsettVeiviser {...props} {...nye} />)
  return Object.assign(props, { endre })
}

describe('OppsettVeiviser', () => {
  it('hopper over georefereringen når kartet alt er georeferert', () => {
    oppsett({ startSteg: 'georef' })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).not.toHaveTextContent('Georef')
    // Åpner på steget etter.
    expect(screen.getByRole('button', { name: 'Velg kartutsnitt i kartet' })).toBeInTheDocument()
  })

  it('hopper over løypesteget når løypefila har løyper', () => {
    oppsett({ startSteg: 'synk', courses: [{ id: 'a', name: 'A' } as Course] })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).not.toHaveTextContent('Løyper')
    // Oppsummeringen viser løypene, men lenker ikke til et steg som ikke er der.
    expect(screen.getByText(/1 løype/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Løyper:/ })).not.toBeInTheDocument()
  })

  it('hopper over Synk når løpet alt er delt, og avslutter på det siste steget', async () => {
    const props = oppsett({ startSteg: 'synk', deltPåServer: true })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).not.toHaveTextContent('Synk')
    expect(screen.getByLabelText('Løypenavn')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Neste/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start løypelegging' }))
    expect(props.onLagrePåServer).not.toHaveBeenCalled()
    expect(props.onFerdig).toHaveBeenCalledWith('løyper')
  })

  it('beholder georefereringen etter kalibreringen og lar brukeren sjekke oppå flyfoto', async () => {
    const props = oppsett({ georef: null, fromMap: null })
    props.endre({ georef: UTM_GEOREF })
    expect(screen.getByText(/Kartet har innebygd georeferering/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Sjekk oppå flyfoto' }))
    expect(props.onVisOverlegg).toHaveBeenCalledTimes(1)
  })

  it('advarer når kartet mangler georeferering og tilbyr kalibrering', async () => {
    const props = oppsett({ startSteg: 'georef', georef: null, fromMap: null })
    expect(screen.getByText('Kartet mangler georeferering')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Kalibrer mot bakgrunnskart' }))
    expect(props.onStartKalibrering).toHaveBeenCalledTimes(1)
  })

  it('lar brukeren velge kartutsnitt i kartet og lagre kartopplysninger videre', async () => {
    const props = oppsett({ startSteg: 'utsnitt' })
    expect(screen.getByText(/2,4 km × 1,8 km/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Velg kartutsnitt i kartet' }))
    expect(props.onStartBeskjæring).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(screen.getByRole('heading', { name: 'Opplysninger om kartet' })).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Kartnavn'), 'Grimevann')
    await userEvent.type(screen.getByLabelText('Utgitt år'), '2019')
    await userEvent.click(screen.getByRole('button', { name: '5 m' }))
    await userEvent.type(screen.getByLabelText('Karteier'), 'Heimby OK')

    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(props.onLagreKartinfo).toHaveBeenCalledWith({
      navn: 'Grimevann',
      utgitt: '2019',
      ekvidistanse: '5',
      karteier: 'Heimby OK',
    })
  })

  it('lar brukeren opprette startløyper, uten ferdige maler', async () => {
    const props = oppsett({ startSteg: 'loyper' })
    expect(screen.queryByText('Hurtigoppsett')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Løypenavn'), 'A-kort')
    await userEvent.type(screen.getByLabelText('Klasser (valgfritt)'), 'H40, D40')
    await userEvent.click(screen.getByRole('button', { name: /Legg til/ }))

    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(props.onLeggTilLøyper).toHaveBeenCalledWith([
      { name: 'A-kort', classes: ['H40', 'D40'] },
    ])
  })

  it('viser eksempler og forklaring når treningskart er krysset av', () => {
    oppsett({ startSteg: 'loyper', treningskart: false, onTreningskart: vi.fn() })
    expect(screen.queryByRole('img', { name: 'Eksempel: Golf' })).toBeNull()
  })

  it('viser hvert slag treningskart som eksempel når det er valgt', () => {
    oppsett({ startSteg: 'loyper', treningskart: true, onTreningskart: vi.fn() })
    for (const navn of ['Kurvekart', 'Golf', 'Smultring', 'Blinde strekk', 'Korridor', 'Uten nord', 'Forenkling', 'Karthusk']) {
      expect(screen.getByRole('img', { name: `Eksempel: ${navn}` })).toBeTruthy()
    }
    expect(screen.getByText('Slik fungerer det')).toBeTruthy()
  })

  it('lar innlogget bruker velge synkronisering eller bare lokal lagring med personvernforklaring', async () => {
    const props = oppsett({ startSteg: 'synk' })
    expect(screen.getByText('Personvern og tilgang')).toBeInTheDocument()
    expect(screen.getByText(/Privat som standard/)).toBeInTheDocument()

    // Velg «Bare på denne enheten»
    await userEvent.click(screen.getByLabelText(/Bare på denne enheten/))
    await userEvent.click(screen.getByRole('button', { name: 'Start løypelegging' }))

    expect(props.onBarePåEnheten).toHaveBeenCalledTimes(1)
    expect(props.onLagrePåServer).not.toHaveBeenCalled()
    expect(props.onFerdig).toHaveBeenCalledWith('løyper')
  })

  it('lagrer på serveren når brukeren velger synkronisering og avslutter', async () => {
    const props = oppsett({ startSteg: 'synk' })
    await userEvent.click(screen.getByRole('button', { name: 'Start løypelegging' }))

    expect(props.onLagrePåServer).toHaveBeenCalledTimes(1)
    expect(props.onBarePåEnheten).not.toHaveBeenCalled()
    expect(props.onFerdig).toHaveBeenCalledWith('løyper')
  })

  it('åpner på kartoversikten når den startes for et eksisterende arrangement', () => {
    oppsett({ startSteg: 'kart', nyttLøp: false })
    expect(screen.getByRole('heading', { name: 'Kart og grunndata' })).toBeInTheDocument()
    expect(screen.getByText(/Grimevann_2024\.ocd/)).toBeInTheDocument()
  })
})

/** Uten Løypelegging er veiviseren for utsettingen, og slutter i Poster. */
describe('OppsettVeiviser med moduler', () => {
  it('hopper over kartopplysninger og løyper uten Løypelegging', async () => {
    const props = oppsett({ startSteg: 'synk', moduler: new Set(['poster']) })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).not.toHaveTextContent('Kartinfo')
    expect(steg).not.toHaveTextContent('Løyper')
    expect(screen.queryByRole('button', { name: 'Start løypelegging' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Åpne i Poster' }))
    expect(props.onFerdig).toHaveBeenCalledWith('felt')
  })

  it('hopper over kartopplysninger for et bilde fra en karttjeneste (MapAnt, OpenStreetMap …)', () => {
    oppsett({ startSteg: 'kartinfo', mapFormat: 'raster', bildeFra: 'MapAnt' })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).not.toHaveTextContent('Kartinfo')
    expect(steg).toHaveTextContent('Løyper')
    expect(screen.queryByLabelText('Kartnavn')).not.toBeInTheDocument()
  })

  it('spør etter kartopplysninger for et innskannet o-kart', () => {
    oppsett({ startSteg: 'kartinfo', mapFormat: 'raster' })
    const steg = screen.getByRole('navigation', { name: 'Steg i veiviseren' })
    expect(steg).toHaveTextContent('Kartinfo')
    expect(screen.getByLabelText('Kartnavn')).toBeInTheDocument()
  })

  it('spør om løpet, og gir en trening klubbens standard for utskriften', async () => {
    const onVelgLøpstype = vi.fn().mockResolvedValue(undefined)
    oppsett({
      startSteg: 'lopstype',
      utskriftValgt: 'norm',
      mapScale: 15000,
      onVelgLøpstype,
      klubbutskrift: [
        {
          navn: 'Klubbstandard',
          beskrivelse: null,
          standard: true,
          modus: 'utskrift',
          strek: 1.25,
          grupper: ['terreng', 'stein'],
          isom2030Norge: true,
        },
      ],
    })
    expect(screen.getByRole('radio', { name: /Løp der normen skal følges/ })).toBeChecked()
    expect(screen.queryByRole('radiogroup', { name: 'Utskriftsinnstillinger' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: /Trening eller nærløp/ }))
    expect(screen.getByText(/bare trinnene «Satt ut» og «Hentet inn»/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Klubbstandard \(klubbens standard\)/ })).toBeChecked()
    // Hva valget gjør, regnet av innstillingene.
    const detaljer = screen.getByRole('heading', { name: 'Dette gjør «Klubbstandard» med utskriften' }).parentElement!
    expect(detaljer).toHaveTextContent('Løypetrykket forstørres ikke: postringen er 5,35 mm')
    expect(detaljer).toHaveTextContent(/Etter normen ville ringen vært 8,02 mm i 1:10.000/)
    expect(detaljer).toHaveTextContent(/taggene \(fallstrekene\) på stup og skrenter kortes til 0,33 mm/)

    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(onVelgLøpstype).toHaveBeenCalledWith('trening', 'Klubbstandard')
  })

  it('åpner et nytt løp på «Hva slags løp?», også når kartet er georeferert', () => {
    oppsett({ startSteg: 'lopstype', onVelgLøpstype: vi.fn() })
    expect(screen.getByRole('heading', { name: 'Hva slags løp?' })).toBeInTheDocument()
  })

  it('går til steget etter når den som åpner, ikke kan velge løpstypen', () => {
    oppsett({ startSteg: 'lopstype', georef: null, fromMap: null })
    expect(screen.getByRole('heading', { name: 'Georeferering' })).toBeInTheDocument()
  })

  it('oppgir størrelsen på hele kartet ved utsnittet bare når den er kjent', () => {
    const props = oppsett({
      startSteg: 'utsnitt',
      kartkropp: { minX: 0, minY: 0, maxX: 100, maxY: 80 },
      kroppStørrelseM: { bredde: 1000, høyde: 800 },
    })
    expect(screen.getByText(/Valgt utsnitt: 1,0 km × 800 m \(av 2,4 km × 1,8 km\)\./)).toBeInTheDocument()
    props.endre({ kartStørrelseM: null })
    expect(screen.getByText('Valgt utsnitt: 1,0 km × 800 m.')).toBeInTheDocument()
  })

  it('endrer ingenting når løpet står som det var', async () => {
    const onVelgLøpstype = vi.fn().mockResolvedValue(undefined)
    oppsett({ startSteg: 'lopstype', utskriftValgt: null, onVelgLøpstype })
    expect(screen.getByText(/Utskriften har egne innstillinger fra før/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(onVelgLøpstype).not.toHaveBeenCalled()
  })

  it('spør hva som står ute på postene, uten at noe er valgt på forhånd', async () => {
    const onVelgPostmarkering = vi.fn().mockResolvedValue(undefined)
    oppsett({ startSteg: 'lopstype', onVelgLøpstype: vi.fn().mockResolvedValue(undefined), onVelgPostmarkering })
    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(screen.getByRole('heading', { name: 'Hva står ute på postene?' })).toBeInTheDocument()
    for (const navn of [/Emit \(EKT\)/, /emiTag/, /Merkebånd/, /Ingenting i terrenget/]) {
      expect(screen.getByRole('radio', { name: navn })).not.toBeChecked()
    }

    await userEvent.click(screen.getByRole('radio', { name: /Merkebånd/ }))
    expect(onVelgPostmarkering).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(onVelgPostmarkering).toHaveBeenCalledWith('merkebånd')

    await userEvent.click(screen.getByRole('button', { name: /Synk/ }))
    expect(screen.getByRole('button', { name: /Postmarkering: Merkebånd/ })).toBeInTheDocument()
  })

  it('lar en gå videre uten å svare på postmarkeringen', async () => {
    const onVelgPostmarkering = vi.fn()
    oppsett({ startSteg: 'postmarkering', onVelgPostmarkering })
    await userEvent.click(screen.getByRole('button', { name: /Synk/ }))
    expect(onVelgPostmarkering).not.toHaveBeenCalled()
    expect(screen.getByText(/Ikke valgt ennå/)).toBeInTheDocument()
  })

  it('viser ikke forslaget fra registeret som et svar når steget hoppes over', () => {
    oppsett({ startSteg: 'synk', registersystem: 'ekt', onVelgPostmarkering: vi.fn() })
    expect(screen.getByText(/Ikke valgt ennå/)).toBeInTheDocument()
  })

  it('foreslår brikkesystemet i klubbens postregister', async () => {
    const onVelgPostmarkering = vi.fn().mockResolvedValue(undefined)
    oppsett({ startSteg: 'postmarkering', registersystem: 'ekt', onVelgPostmarkering })
    expect(screen.getByRole('radio', { name: /Emit \(EKT\)/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: /Neste/ }))
    expect(onVelgPostmarkering).toHaveBeenCalledWith('ekt')
  })

  it('er uten steget Løpet for den som ikke kan endre løypene', () => {
    oppsett({ startSteg: 'synk' })
    expect(screen.getByRole('navigation', { name: 'Steg i veiviseren' })).not.toHaveTextContent('Løpet')
  })

  it('slutter i Løyper uten Postutsetting', () => {
    oppsett({ startSteg: 'synk', controlCount: 12, moduler: new Set(['løyper']) })
    expect(screen.getByRole('button', { name: 'Start løypelegging' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Åpne i Poster' })).not.toBeInTheDocument()
  })
})
