import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { KlasserDialog } from './LoypeleggerDialoger'
import type { Løypeutkast } from '../lib/loypelegging'
import type { Course, EventData } from '../lib/types'
import type { Klasseplan } from '../lib/utkast'

const løype = (id: string, name: string, undertittel?: string): Course => ({
  id,
  name,
  controlIds: [],
  lengthM: 0,
  ...(undertittel ? { undertittel } : {}),
})

const utkast = (courses: Course[]): Løypeutkast =>
  ({
    event: { title: 'Test', controls: [], courses, mapScale: 10000 } as unknown as EventData,
    sisteLøype: courses.length,
  }) as unknown as Løypeutkast

const PLAN: Klasseplan = {
  courses: [
    { name: 'Løype 1', classes: ['H 21-', 'H 17-20'], level: 'A', deltakere: 40 },
    { name: 'Løype 2', classes: ['D 21-'], level: 'A' },
    { name: 'Løype 3', classes: ['N-åpen'], level: 'N' },
  ],
}

describe('KlasserDialog', () => {
  it('uten plan: skriver klassene til løypa', async () => {
    const gjør = vi.fn()
    render(
      <KlasserDialog utkast={utkast([løype('1', 'A')])} gjør={gjør} onVelgLøype={vi.fn()} onLukk={vi.fn()} />,
    )
    expect(screen.queryByText('Klasseplanen fra arrangørsystemet')).toBeNull()
    const felt = screen.getByLabelText('Klasser i A')
    await userEvent.type(felt, 'H 21, D 21{Enter}')
    expect(gjør).toHaveBeenCalledTimes(1)
    expect(gjør.mock.calls[0]![0].event.courses[0].undertittel).toBe('H 21, D 21')
  })

  it('med plan: viser løypene, retter klassene og lager det som mangler', async () => {
    const gjør = vi.fn()
    render(
      <KlasserDialog
        utkast={utkast([løype('1', 'Løype 1', 'H21, H17-20'), løype('2', 'Løype 2', 'D 21, D 20')])}
        plan={PLAN}
        gjør={gjør}
        onVelgLøype={vi.fn()}
        onLukk={vi.fn()}
      />,
    )
    expect(screen.getByText('Klasseplanen fra arrangørsystemet')).toBeInTheDocument()
    expect(screen.getByText('40')).toBeInTheDocument()
    expect(screen.getByText('N-åpen', { selector: 'strong' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Bruk planens klasser' }))
    expect(gjør.mock.calls[0]![0].event.courses[1].undertittel).toBe('D 21-')

    await userEvent.click(screen.getByRole('button', { name: 'Lag løypa' }))
    const ny = gjør.mock.calls[1]![0].event.courses[2]
    expect(ny).toMatchObject({ name: 'Løype 3', undertittel: 'N-åpen' })
  })
})
