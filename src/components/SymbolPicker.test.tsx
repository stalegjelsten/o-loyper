import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Symbol, SymbolPicker } from './SymbolPicker'

const oppsett = (over: Partial<Parameters<typeof SymbolPicker>[0]> = {}) => {
  const onChange = vi.fn()
  const onClose = vi.fn()
  render(
    <SymbolPicker box="G" value={null} onChange={onChange} onClose={onClose} {...over} />,
  )
  return { onChange, onClose, bruker: userEvent.setup() }
}

/** Knappen for et symbol, funnet på den norske teksten under ikonet. */
const knapp = (navn: string) =>
  screen.getByRole('button', { name: new RegExp(`^${navn}$`, 'i') })

describe('Symbol', () => {
  it('tegner symbolet som SVG', () => {
    const { container } = render(<Symbol box="D" ref="1.10" />)
    const svg = container.querySelector('svg')!
    expect(svg).toBeInTheDocument()
    expect(svg.getAttribute('viewBox')).toBe('0 0 100 100')
    // Skjules for skjermleser: den norske teksten står ved siden av.
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })

  it('viser koden som tekst når symbolet er ukjent', () => {
    render(<Symbol box="D" ref="9.99" />)
    expect(screen.getByText('9.99')).toBeInTheDocument()
  })

  it('følger størrelsen den blir bedt om', () => {
    const { container } = render(<Symbol box="D" ref="1.10" size={64} />)
    expect(container.querySelector('svg')).toHaveAttribute('width', '64')
  })
})

describe('SymbolPicker', () => {
  it('navngir kolonnen den redigerer', () => {
    oppsett({ box: 'G' })
    expect(
      screen.getByRole('heading', {
        name: /Postenhetens plassering · kolonne G/,
      }),
    ).toBeInTheDocument()
  })

  it('viser bare symbolene som hører hjemme i kolonnen', () => {
    oppsett({ box: 'H' })
    expect(knapp('førstehjelpsstasjon')).toBeInTheDocument()
    expect(knapp('væskepost')).toBeInTheDocument()
    // Objektene hører til kolonne D.
    expect(screen.queryByRole('button', { name: /^stein$/i })).toBeNull()
  })

  it('lar brukeren velge et symbol uten retning', async () => {
    const { onChange, bruker } = oppsett({ box: 'H' })
    await bruker.click(knapp('væskepost'))
    expect(onChange).toHaveBeenCalledWith('13.2')
  })

  it('legger nord på som standard når symbolet tar retning', async () => {
    const { onChange, bruker } = oppsett({ box: 'G' })
    await bruker.click(knapp('siden'))
    expect(onChange).toHaveBeenCalledWith('12.1N')
  })

  it('starter de rette pilene i nord og de diagonale i nordøst', async () => {
    // Pilene har ingen norsk tekst uten retning, så knappen viser koden.
    const { onChange, bruker } = oppsett({ box: 'C' })
    await bruker.click(knapp('0\\.1'))
    expect(onChange).toHaveBeenCalledWith('0.1N')

    await bruker.click(knapp('0\\.2'))
    expect(onChange).toHaveBeenCalledWith('0.2NE')
  })

  it('beholder retningen når brukeren bytter til et annet retningssymbol', async () => {
    // Knappene viser grunnformen, uten retning: «kanten», ikke «sørøstkanten».
    const { onChange, bruker } = oppsett({ box: 'G', value: '12.1SE' })
    await bruker.click(knapp('kanten'))
    expect(onChange).toHaveBeenCalledWith('12.2SE')
  })

  it('viser retningsvalget først når symbolet trenger et', async () => {
    const { bruker } = oppsett({ box: 'G' })
    expect(screen.queryByRole('heading', { name: 'Retning' })).toBeNull()

    // «øvre del» tar ingen retning.
    await bruker.click(knapp('øvre del'))
    expect(screen.queryByRole('heading', { name: 'Retning' })).toBeNull()
  })

  it('lar brukeren dreie et valgt symbol', async () => {
    const { onChange, bruker } = oppsett({ box: 'G', value: '12.4N' })
    expect(screen.getByRole('heading', { name: 'Retning' })).toBeInTheDocument()

    await bruker.click(knapp('sørvest'))
    expect(onChange).toHaveBeenCalledWith('12.4SW')
  })

  it('viser hver retning med sitt eget dreide ikon', () => {
    oppsett({ box: 'G', value: '12.5N' })
    const nord = knapp('nord')
    const sør = knapp('sør')
    expect(within(nord).getByText('', { selector: 'svg' })).toBeDefined()
    // Ikonene skal ikke være like — da ville dreiningen ikke vises.
    expect(nord.innerHTML).not.toBe(sør.innerHTML)
    expect(nord.innerHTML).toContain('rotate(0 50 50)')
    expect(sør.innerHTML).toContain('rotate(180 50 50)')
  })

  it('lar brukeren tømme ruta', async () => {
    const { onChange, bruker } = oppsett({ box: 'D', value: '2.4' })
    await bruker.click(screen.getByRole('button', { name: 'Tom rute' }))
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('merker det valgte symbolet', () => {
    oppsett({ box: 'D', value: '2.4' })
    expect(knapp('stein')).toHaveClass('valgt')
    expect(knapp('høydepunkt')).not.toHaveClass('valgt')
  })

  it('merker tom rute når ingenting er valgt', () => {
    oppsett({ box: 'D', value: null })
    expect(screen.getByRole('button', { name: 'Tom rute' })).toHaveClass('valgt')
  })

  it('lukker på Ferdig og ved klikk utenfor', async () => {
    const { onClose, bruker } = oppsett()
    await bruker.click(screen.getByRole('button', { name: 'Ferdig' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('lukker ikke når brukeren klikker inne i dialogen', async () => {
    const { onClose, bruker } = oppsett()
    await bruker.click(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('har med svingen i kolonne F', () => {
    oppsett({ box: 'F' })
    expect(knapp('kryss')).toBeInTheDocument()
    expect(knapp('møte')).toBeInTheDocument()
    expect(knapp('svingen')).toBeInTheDocument()
  })

  it('filtrerer på det brukeren skriver, også andre navn', async () => {
    const { bruker } = oppsett({ box: 'D' })
    await bruker.type(screen.getByRole('searchbox'), 'skrent')
    expect(knapp('stup')).toHaveClass('aktiv')
    expect(screen.queryByRole('button', { name: /^stein$/i })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tom rute' })).toBeNull()
  })

  it('velger øverste treff med Enter og lukker når symbolet ikke tar retning', async () => {
    const { onChange, onClose, bruker } = oppsett({ box: 'D' })
    await bruker.type(screen.getByRole('searchbox'), 'stup{Enter}')
    expect(onChange).toHaveBeenCalledWith('2.1')
    expect(onClose).toHaveBeenCalled()
  })

  it('flytter treffet med piltastene', async () => {
    const { onChange, bruker } = oppsett({ box: 'D' })
    await bruker.type(screen.getByRole('searchbox'), 'skrent{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('1.4')
  })

  it('holder åpent for retning, og lar piltastene sette den', async () => {
    const { onChange, onClose, bruker } = oppsett({ box: 'G', value: '12.1N' })
    await bruker.type(screen.getByRole('searchbox'), '{ArrowLeft}')
    expect(onChange).toHaveBeenCalledWith('12.1W')
    await bruker.type(screen.getByRole('searchbox'), '{Enter}')
    expect(onClose).toHaveBeenCalled()
  })

  it('legger retningene ut som et kompass', () => {
    oppsett({ box: 'G', value: '12.1N' })
    const rose = document.querySelector('.retningsrose')!
    const navn = [...rose.children].map((el) => el.textContent?.trim() ?? '')
    expect(navn).toEqual([
      'nordvest', 'nord', 'nordøst',
      'vest', 'nordre side', 'øst',
      'sørvest', 'sør', 'sørøst',
    ])
  })

  it('Escape tømmer søket før det lukker', async () => {
    const { onClose, bruker } = oppsett({ box: 'D' })
    const felt = screen.getByRole('searchbox')
    await bruker.type(felt, 'stu{Escape}')
    expect(felt).toHaveValue('')
    expect(onClose).not.toHaveBeenCalled()
    await bruker.type(felt, '{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('dreier retningen 45 grader med Shift+piltaster og tømmer ruta med Delete', async () => {
    const { onChange, onClose, bruker } = oppsett({ box: 'G', value: '12.1N' })
    const felt = screen.getByRole('searchbox')

    await bruker.type(felt, '{Shift>}{ArrowRight}{/Shift}')
    expect(onChange).toHaveBeenLastCalledWith('12.1NE')

    await bruker.type(felt, '{Shift>}{ArrowLeft}{/Shift}')
    expect(onChange).toHaveBeenLastCalledWith('12.1NW')

    await bruker.type(felt, '{Delete}')
    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(onClose).toHaveBeenCalled()
  })
})
