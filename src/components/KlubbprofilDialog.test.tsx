import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { KlubbprofilDialog } from './KlubbprofilDialog'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('lagrer klubbens utskriftsinnstillinger, med forslaget til trening', async () => {
  let sendt: any = null
  vi.stubGlobal(
    'fetch',
    vi.fn((_: unknown, valg?: RequestInit) => {
      if (valg?.method === 'PUT') sendt = JSON.parse(String(valg.body))
      const svar = { profil: sendt ?? { kortnavn: 'HOK' }, kilde: 'mappe', harMappe: true, kanStyre: true }
      return Promise.resolve(new Response(JSON.stringify(svar), { status: 200 }))
    }),
  )
  render(<KlubbprofilDialog config={{ url: 'http://localhost:3000' }} onClose={() => undefined} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Nye utskriftsinnstillinger' }))
  fireEvent.change(screen.getByLabelText('Farge på løypetrykket'), { target: { value: '0,1,0,0' } })
  const ring = screen.getByLabelText('Postring, ytre diameter (mm)')
  fireEvent.change(ring, { target: { value: '6' } })
  fireEvent.blur(ring)
  fireEvent.click(screen.getByRole('button', { name: 'Lagre for klubben' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/lagret for alle/))
  expect(sendt).toMatchObject({
    kortnavn: 'HOK',
    utskrift: [{ navn: 'Trening', standard: true, lilla: 'blandet', løypefarge: '0,1,0,0', strek: 1.25, grupper: ['terreng'] }],
  })
  expect(sendt.utskrift[0].størrelser.ring).toBeCloseTo(6 / 5.35, 3)
})
