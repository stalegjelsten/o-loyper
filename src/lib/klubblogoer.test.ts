import { describe, expect, it } from 'vitest'
import { lesSponsorer, lesSponsorlogoer } from './klubblogoer'

describe('sponsorene fra arrangørsystemet', () => {
  const fraArrangørsystemet = {
    sponsorer: [
      { id: 'a', klubb: 'Heimby OK', navn: 'Bakeriet', niva: 'andre', aktiv: true, avtale: null, utloper: '2027-01-01', logo: { mimetype: 'image/png', data: 'AAAA' } },
      { id: 'b', klubb: 'Heimby OK', navn: 'Banken', niva: 'hoved', aktiv: true, avtale: 'Tre år', utloper: null, logo: { mimetype: 'image/png', data: 'BBBB' } },
      { id: 'c', klubb: null, navn: 'Uten logo', niva: 'andre', aktiv: true, avtale: null, utloper: null, logo: null },
    ],
  }

  it('leser svaret fra arrangørsystemet, hovedsponsorene først og de uten logo borte', () => {
    expect(lesSponsorer(fraArrangørsystemet).map((s) => [s.id, s.hoved, s.utløper])).toEqual([
      ['b', true, null],
      ['a', false, '2027-01-01'],
    ])
  })

  it('appen leser det serveren gir videre, uten å miste noen', () => {
    // Serveren sender `{ sponsorer: lesSponsorer(…) }` som JSON; appen skal få de samme tilbake.
    const videre = JSON.parse(JSON.stringify({ sponsorer: lesSponsorer(fraArrangørsystemet) }))
    expect(lesSponsorlogoer(videre)).toEqual(lesSponsorer(fraArrangørsystemet))
  })
})
