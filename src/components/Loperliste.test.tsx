import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Listeløper } from '../lib/loperliste'
import { Løperliste, type LøperlisteProps } from './Loperliste'

const onEndre = vi.fn()

function Ramme({ start = [], ...props }: { start?: Listeløper[] } & Partial<LøperlisteProps>) {
  const [løpere, setLøpere] = useState(start)
  return (
    <Løperliste
      koder={['A', 'B', 'C']}
      maks={100}
      filnavn="Lang"
      {...props}
      løpere={løpere}
      onEndre={(l) => {
        onEndre(l)
        setLøpere(l)
      }}
    />
  )
}
const siste = () => (onEndre.mock.lastCall![0] as Listeløper[]).map(({ id: _id, ...l }) => l)
const verdi = (navn: string) => screen.getByLabelText<HTMLInputElement>(navn).value

describe('løperlista', () => {
  it('legger til løpere ett for ett, med neste startnummer og en gafling hver', () => {
    render(<Ramme />)
    fireEvent.change(screen.getByLabelText('Startnr'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Navn'), { target: { value: 'Kari' } })
    fireEvent.submit(screen.getByLabelText('Navn').closest('form')!)
    expect(verdi('Startnr')).toBe('8')
    expect(screen.getByLabelText('Navn')).toHaveFocus()
    fireEvent.change(screen.getByLabelText('Navn'), { target: { value: 'Ola' } })
    fireEvent.click(screen.getByText('Legg til'))
    expect(siste()).toEqual([
      { navn: 'Kari', startnr: '7', gafling: 'A' },
      { navn: 'Ola', startnr: '8', gafling: 'B' },
    ])
  })

  it('åpner innlimingen når en liste limes inn i navnefeltet, og lar kolonnene rettes', () => {
    render(<Ramme />)
    const felt = screen.getByLabelText('Navn')
    const lim = createEvent.paste(felt, { clipboardData: { getData: () => 'Kari Nordmann\tX1\t5\nOla Hansen\tX2\t6' } })
    fireEvent(felt, lim)
    expect(verdi('Kolonne 1 er')).toBe('navn')
    expect(verdi('Kolonne 2 er')).toBe('lag')
    expect(verdi('Kolonne 3 er')).toBe('startnr')
    fireEvent.change(screen.getByLabelText('Kolonne 2 er'), { target: { value: 'startnr' } })
    // Startnummeret kan bare stå i én kolonne.
    expect(verdi('Kolonne 3 er')).toBe('hopp')
    fireEvent.click(screen.getByText('Legg til 2 løpere'))
    expect(siste()).toEqual([
      { navn: 'Kari Nordmann', startnr: 'X1', gafling: 'A' },
      { navn: 'Ola Hansen', startnr: 'X2', gafling: 'B' },
    ])
  })

  it('bytter gafling og navn for hånd, fordeler på nytt og angrer', () => {
    render(<Ramme start={['Kari', 'Ola', 'Per'].map((navn) => ({ id: navn, navn, gafling: 'A' }))} />)
    expect(screen.getByLabelText('Gafling A, 3 løpere')).toBeTruthy()
    const navn = screen.getByLabelText('Navnet til Ola')
    fireEvent.change(navn, { target: { value: 'Ola Hansen' } })
    fireEvent.blur(navn)
    fireEvent.change(screen.getByLabelText('Gaflingen til Per'), { target: { value: 'C' } })
    expect(siste()).toEqual([
      { navn: 'Kari', gafling: 'A' },
      { navn: 'Ola Hansen', gafling: 'A' },
      { navn: 'Per', gafling: 'C' },
    ])
    // B deles ikke ut når den er slått av.
    fireEvent.click(screen.getByLabelText('Gafling B, 0 løpere'))
    fireEvent.click(screen.getByText('Fordel alle på nytt'))
    expect(siste().map((l) => l.gafling)).toEqual(['A', 'C', 'A'])
    fireEvent.click(screen.getByText('Angre'))
    expect(siste().map((l) => l.gafling)).toEqual(['A', 'A', 'C'])
  })

  it('lar ikke en rad bli tom, og sier fra om to med samme startnummer', () => {
    render(<Ramme start={[{ id: 'a', navn: 'Kari', startnr: '1', gafling: 'A' }, { id: 'b', navn: 'Ola', startnr: '1', gafling: 'B' }]} kreverNavn />)
    expect(screen.getByText(/Startnummer 1 står 2 ganger/)).toBeTruthy()
    const navn = screen.getByLabelText('Navnet til Ola')
    fireEvent.change(navn, { target: { value: ' ' } })
    fireEvent.blur(navn)
    expect(verdi('Navnet til Ola')).toBe('Ola')
  })

  it('lager rader uten navn til en stafett, og fyller inn navnene etterpå', () => {
    render(<Ramme />)
    fireEvent.change(screen.getByLabelText('Til startnummer'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Antall etapper'), { target: { value: '2' } })
    fireEvent.click(screen.getByText('Lag radene'))
    const før = siste()
    expect(før.map((l) => [l.startnr, l.etappe])).toEqual([['1', 1], ['1', 2], ['2', 1], ['2', 2]])
    expect(før[0]!.gafling).not.toBe(før[1]!.gafling)

    fireEvent.click(screen.getByText(/Lim inn liste/))
    fireEvent.change(screen.getByLabelText(/Lim inn fra/), {
      target: { value: 'Startnr;Lag;Etappe 1;Etappe 2\n2;Heimby;Kari;Ola' },
    })
    fireEvent.click(screen.getByText('Legg til 2 løpere'))
    expect(siste()).toHaveLength(4)
    expect(siste()[2]).toEqual({ ...før[2], navn: 'Kari', lag: 'Heimby' })
  })

  it('sier hvor mange av de mange gaflingene som er i bruk', () => {
    const koder = Array.from({ length: 32 }, (_, i) => [0, 1, 2, 3, 4].map((b) => 'ABCDEFGHIJ'[b * 2 + ((i >> b) & 1)]).join(''))
    const løpere = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `${i}`, navn: `Løper ${i}`, gafling: koder[i % 32]! }))
    const { unmount } = render(<Ramme koder={koder} start={løpere(9)} />)
    expect(screen.getByText('9 av 32 gaflinger i bruk, 1 løper på hver')).toBeTruthy()
    unmount()
    render(<Ramme koder={koder} start={løpere(33)} />)
    expect(screen.getByText('32 av 32 gaflinger i bruk, 1–2 løpere på hver')).toBeTruthy()
  })

  it('går tilbake når lagringen ikke gikk, og tar inn det andre endrer', async () => {
    const kari = { id: 'a', navn: 'Kari', gafling: 'A' }
    const lagre = vi.fn().mockResolvedValue(false)
    const props = { koder: ['A', 'B'], maks: 10, filnavn: 'x', onEndre: lagre }
    const { rerender } = render(<Løperliste {...props} løpere={[kari]} />)
    fireEvent.change(screen.getByLabelText('Gaflingen til Kari'), { target: { value: 'B' } })
    expect(verdi('Gaflingen til Kari')).toBe('B')
    await waitFor(() => expect(verdi('Gaflingen til Kari')).toBe('A'))
    await act(async () => rerender(<Løperliste {...props} løpere={[{ ...kari, navn: 'Kari N' }]} />))
    expect(verdi('Navnet til Kari N')).toBe('Kari N')
  })
})
