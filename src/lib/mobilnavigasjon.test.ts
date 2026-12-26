import { describe, expect, it } from 'vitest'
import { fordelOmråder } from './mobilnavigasjon'

describe('områdene på en telefon', () => {
  it('har fire faste og legger eksporten og sporene bak «Mer»', () => {
    const alle = ['kart', 'løyper', 'layout', 'felt', 'spor', 'eksport']
    expect(fordelOmråder(alle)).toEqual({
      faste: ['kart', 'løyper', 'layout', 'felt'],
      bakMer: ['spor', 'eksport'],
    })
  })

  it('viser alle når det er plass til dem', () => {
    // Et kart uten løp.
    expect(fordelOmråder(['kart', 'layout', 'eksport'])).toEqual({
      faste: ['kart', 'layout', 'eksport'],
      bakMer: [],
    })
  })

  it('flytter bare så mange som må', () => {
    // Uten modulen Løypelegging er det fem.
    expect(fordelOmråder(['kart', 'layout', 'felt', 'spor', 'eksport'])).toEqual({
      faste: ['kart', 'layout', 'felt', 'spor'],
      bakMer: ['eksport'],
    })
  })
})
