import { render, screen } from '@testing-library/react'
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
    for (const navn of ['Send svar', 'Marker som løst', 'Endre', 'Flytt', 'Slett', /Bilde/]) {
      expect(screen.queryByRole('button', { name: navn })).not.toBeInTheDocument()
    }
    expect(screen.getByRole('checkbox', { name: /Gjelder kartet/ })).toBeDisabled()
    // Veien ut står igjen.
    expect(screen.getByRole('button', { name: 'Lukk' })).toBeEnabled()
  })

  it('har alt som før for den som kan føre', () => {
    oppsett()
    expect(screen.getByLabelText('Svar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Marker som løst' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Slett' })).toBeEnabled()
    expect(screen.getByRole('checkbox', { name: /Gjelder kartet/ })).toBeEnabled()
  })
})
