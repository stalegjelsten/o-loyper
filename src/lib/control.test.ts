import { describe, expect, it } from 'vitest'
import { sorterEtterAvstand } from './control'
import type { Control } from './types'

const post = (id: string): Control => ({
  id,
  kind: 'normal',
  code: id,
  x: 0,
  y: 0,
  descriptions: [],
})

/** Avstander slått opp på postkode, i meter. */
const avstander =
  (tabell: Record<string, number | null>) =>
  (control: Control): number | null =>
    tabell[control.id] ?? null

const koder = (controls: Control[]) => controls.map((c) => c.id)

describe('sortering etter avstand', () => {
  it('setter nærmeste post først', () => {
    const sortert = sorterEtterAvstand(
      [post('31'), post('32'), post('33')],
      avstander({ '31': 800, '32': 120, '33': 450 }),
    )
    expect(koder(sortert)).toEqual(['32', '33', '31'])
  })

  it('beholder løypas rekkefølge når det ikke finnes avstander', () => {
    // Uten kalibrering eller GPS-fiks er løypas rekkefølge et bedre svar enn
    // en vilkårlig omstokking.
    const controls = [post('31'), post('32'), post('33')]
    expect(koder(sorterEtterAvstand(controls, undefined))).toEqual([
      '31',
      '32',
      '33',
    ])
    expect(
      koder(sorterEtterAvstand(controls, () => null)),
    ).toEqual(['31', '32', '33'])
  })

  it('lar poster uten avstand stå sist framfor å bli borte', () => {
    const sortert = sorterEtterAvstand(
      [post('31'), post('32'), post('33')],
      avstander({ '31': null, '32': 500, '33': 100 }),
    )
    expect(koder(sortert)).toEqual(['33', '32', '31'])
  })

  it('lar ikke gps-støy stokke om på poster som står omtrent like langt unna', () => {
    // Telefonens posisjon hopper noen meter for hver avlesing. Rekkefølgen skal
    // ikke bytte plass under fingeren av den grunn — se SORTERINGSOPPLØSNING_M.
    const controls = [post('31'), post('32')]
    const først = sorterEtterAvstand(
      controls,
      avstander({ '31': 302, '32': 298 }),
    )
    const etterNyAvlesing = sorterEtterAvstand(
      controls,
      avstander({ '31': 297, '32': 303 }),
    )
    expect(koder(først)).toEqual(koder(etterNyAvlesing))
  })

  it('skiller likevel poster som virkelig ligger ulikt til', () => {
    const sortert = sorterEtterAvstand(
      [post('31'), post('32')],
      avstander({ '31': 340, '32': 290 }),
    )
    expect(koder(sortert)).toEqual(['32', '31'])
  })

  it('lar den opprinnelige rekkefølgen avgjøre innenfor samme avstandstrinn', () => {
    const sortert = sorterEtterAvstand(
      [post('33'), post('31'), post('32')],
      avstander({ '31': 101, '32': 99, '33': 100 }),
    )
    expect(koder(sortert)).toEqual(['33', '31', '32'])
  })

  it('rører ikke en tom liste', () => {
    expect(sorterEtterAvstand([], () => 10)).toEqual([])
  })
})
