import { describe, expect, it } from 'vitest'
import { kildekodeside } from './kildekode.ts'

describe('kildekodeside', () => {
  it('gir ut fila, lenka, lisensen og varemerket', () => {
    const side = kildekodeside({ instansnavn: 'O-løyper', url: 'https://example.org/o-loyper', harFil: true })
    expect(side).toContain('href="/kildekode.tar.gz"')
    expect(side).toContain('href="https://example.org/o-loyper"')
    expect(side).toContain('AGPL-3.0-or-later')
    expect(side).toContain('OCAD er et varemerke for OCAD AG')
    expect(side).toContain('ikke tilknyttet, godkjent eller støttet av OCAD AG')
  })

  it('sier hvor kildekoden fås når serveren ikke har den', () => {
    const side = kildekodeside({ instansnavn: '<O>', harFil: false })
    expect(side).not.toContain('/kildekode.tar.gz')
    expect(side).toContain('Spør den som driver &lt;O&gt;')
  })
})
