import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AnnotationSheet, type AnnotationSheetProps } from './AnnotationSheet'
import type { Annotation } from '../lib/annotations'

const KOMMENTAR: Annotation = {
  id: 'a1',
  eventId: 'e1',
  geometry: { kind: 'lapp', at: { x: 100, y: 200 } },
  text: 'Stubben er råtnet bort',
  at: '2026-06-12T14:22:00.000Z',
  by: 'Ståle G.',
  status: 'åpen',
  replies: [{ text: 'Flytter posten til steinen', by: 'Kari', at: '2026-06-12T15:00:00.000Z' }],
}

function oppsett(over: Partial<AnnotationSheetProps> = {}) {
  const props: AnnotationSheetProps = {
    annotation: KOMMENTAR,
    erUtkast: false,
    mapScale: 10000,
    onSave: vi.fn(),
    onTilKarttegner: vi.fn(),
    onReply: vi.fn(),
    onToggleStatus: vi.fn(),
    onDelete: vi.fn(),
    onClose: vi.fn(),
    flytter: false,
    onToggleFlytt: vi.fn(),
    vedleggsadresse: () => null,
    onLeggVed: vi.fn(),
    onSlettVedlegg: vi.fn(),
    ...over,
  }
  render(<AnnotationSheet {...props} />)
  return props
}

describe('kommentarpanelet for den som har innsyn', () => {
  it('viser kommentaren og svarene, uten noe å skrive i eller trykke på', () => {
    oppsett({ bareLes: true })

    expect(screen.getByText('Stubben er råtnet bort')).toBeInTheDocument()
    expect(screen.getByText('Flytter posten til steinen')).toBeInTheDocument()

    expect(screen.queryByLabelText('Svar')).not.toBeInTheDocument()
    for (const navn of ['Send svar', 'Marker som løst', 'Mer', /bilde/i, /Gjelder kartet/]) {
      expect(screen.queryByRole('button', { name: navn })).not.toBeInTheDocument()
    }
    // Veien ut står igjen.
    expect(screen.getByRole('button', { name: 'Lukk' })).toBeEnabled()
  })

  it('har alt som før for den som kan føre', () => {
    oppsett()
    expect(screen.getByLabelText('Svar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marker som løst' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /Gjelder kartet/ })).toHaveAttribute('aria-pressed', 'false')
    // Slett ligger bak «⋯».
    expect(screen.queryByRole('menuitem', { name: 'Slett' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mer' }))
    expect(screen.getByRole('menuitem', { name: 'Slett' })).toBeEnabled()
    expect(screen.getByRole('menuitem', { name: 'Endre teksten' })).toBeEnabled()
  })

  it('sender svaret og løser kommentaren i ett grep', () => {
    const props = oppsett()
    expect(screen.getByRole('button', { name: 'Send svar' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Svar'), { target: { value: 'Rettet nå' } })
    fireEvent.click(screen.getByRole('button', { name: 'Svar og løs' }))
    expect(props.onReply).toHaveBeenCalledWith('Rettet nå', true)
    expect(props.onToggleStatus).not.toHaveBeenCalled()
  })

  it('slår «Gjelder kartet» på med én gang', () => {
    const props = oppsett()
    fireEvent.click(screen.getByRole('button', { name: /Gjelder kartet/ }))
    expect(props.onTilKarttegner).toHaveBeenCalledWith(true)
  })

  it('viser posten i hodet og åpner den', () => {
    const onGåTilPost = vi.fn()
    oppsett({ controlLabel: '62', controlName: 'Stein', onGåTilPost })
    fireEvent.click(screen.getByRole('button', { name: '62 Stein' }))
    expect(onGåTilPost).toHaveBeenCalled()
  })
})
