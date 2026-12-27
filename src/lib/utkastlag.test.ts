import type { LayerSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import { erBareUtkast, merkBareUtkast, utkastlag } from './utkastlag'

const lag = (id: string) => ({ id, type: 'line', source: 'kart', metadata: { sort: 1 } }) as LayerSpecification

/** Legger lagene inn som MapLibre gjør: rett under det som er oppgitt. */
function innlagt(iKartet: string[], nye: ReturnType<typeof utkastlag>): string[] {
  const ut = [...iKartet]
  for (const n of nye) ut.splice(ut.indexOf(n.under!), 0, `${n.lag.id}@utkast`)
  return ut
}

describe('lagene til utkastet', () => {
  it('merker bare symbolene kartet ikke bruker, også delene av dem', () => {
    const stil = ['symbol-505000', 'symbol-202000', 'symbol-202000-element-0', 'symbol-20200'].map(lag)
    merkBareUtkast(stil, new Set([505000, 20200]))
    expect(stil.filter(erBareUtkast).map((l) => l.id)).toEqual(['symbol-202000', 'symbol-202000-element-0'])
    // Resten av opplysningene står: `sort` avgjør rekkefølgen.
    expect(stil[1]!.metadata).toEqual({ sort: 1, bareUtkast: true })
  })

  it('legger hvert lag på sin plass i fargerekkefølgen', () => {
    const stil = ['symbol-1', 'symbol-2', 'symbol-3', 'symbol-4', 'symbol-5'].map(lag)
    merkBareUtkast(stil, new Set([2, 4]))
    const iKartet = ['bakgrunn', 'symbol-2', 'symbol-4', 'kropp']
    expect(innlagt(iKartet, utkastlag(stil, 'kropp'))).toEqual([
      'bakgrunn',
      'symbol-1@utkast',
      'symbol-2',
      'symbol-2@utkast',
      'symbol-3@utkast',
      'symbol-4',
      'symbol-4@utkast',
      'symbol-5@utkast',
      'kropp',
    ])
  })

  it('virker når kartet er tomt', () => {
    const stil = ['symbol-1', 'symbol-2'].map(lag)
    merkBareUtkast(stil, new Set())
    expect(innlagt(['bakgrunn', 'kropp'], utkastlag(stil, 'kropp'))).toEqual([
      'bakgrunn', 'symbol-1@utkast', 'symbol-2@utkast', 'kropp',
    ])
  })
})
