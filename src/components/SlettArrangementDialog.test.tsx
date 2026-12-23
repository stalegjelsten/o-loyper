import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SlettArrangementDialog } from './SlettArrangementDialog'

describe('SlettArrangementDialog', () => {
  it('sletter bare fra enheten uten at eieren krysser av', async () => {
    const onSlett = vi.fn(async () => {})
    render(
      <SlettArrangementDialog
        tittel="Sommercup"
        påEnheten
        kanSletteFraServeren
        onSlett={onSlett}
        onAvbryt={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Slett fra enheten' }))
    await waitFor(() => expect(onSlett).toHaveBeenCalledWith(false))
  })

  it('lar eieren slette fra serveren også', async () => {
    const onSlett = vi.fn(async () => {})
    render(
      <SlettArrangementDialog
        tittel="Sommercup"
        påEnheten
        kanSletteFraServeren
        onSlett={onSlett}
        onAvbryt={() => {}}
      />,
    )
    fireEvent.click(screen.getByLabelText('Slett også fra serveren, for alle'))
    fireEvent.click(screen.getByRole('button', { name: 'Slett fra serveren' }))
    await waitFor(() => expect(onSlett).toHaveBeenCalledWith(true))
  })

  it('tilbyr ikke serveren til den som ikke eier arrangementet', () => {
    render(
      <SlettArrangementDialog
        tittel="Sommercup"
        påEnheten
        kanSletteFraServeren={false}
        onSlett={async () => {}}
        onAvbryt={() => {}}
      />,
    )
    expect(screen.queryByLabelText('Slett også fra serveren, for alle')).toBeNull()
  })

  it('viser feilen fra serveren og står åpen', async () => {
    render(
      <SlettArrangementDialog
        tittel="Sommercup"
        påEnheten={false}
        kanSletteFraServeren
        onSlett={async () => {
          throw new Error('Fant ikke arrangementet.')
        }}
        onAvbryt={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Slett fra serveren' }))
    expect(await screen.findByText('Fant ikke arrangementet.')).toBeTruthy()
  })
})
