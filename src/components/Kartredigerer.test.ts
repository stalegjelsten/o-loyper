import { afterEach, describe, expect, it, vi } from 'vitest'
import { lestBakgrunnJustering, lestRettModus, lestSnapp, lestVisKommentarer } from './Kartredigerer'
import { STANDARD_BAKGRUNN_JUSTERING } from './bakgrunnslag'

describe('kartredigererens lagrede valg', () => {
  const lagret = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => lagret.get(k) ?? null,
    setItem: (k: string, v: string) => void lagret.set(k, v),
  })
  afterEach(() => lagret.clear())

  it('har kartkommentarer av når ingenting er valgt ennå', () => {
    expect(lestVisKommentarer()).toBe(false)
  })

  it('husker at kartkommentarer er slått av, og på igjen', () => {
    lagret.set('kartredigerer.kommentarer', 'av')
    expect(lestVisKommentarer()).toBe(false)
    lagret.set('kartredigerer.kommentarer', 'på')
    expect(lestVisKommentarer()).toBe(true)
  })

  it('husker 90°-modus og magnetisk snapping', () => {
    expect(lestRettModus()).toBe(false)
    lagret.set('kartredigerer.rettmodus', '1')
    expect(lestRettModus()).toBe(true)

    expect(lestSnapp()).toBe(true)
    lagret.set('kartredigerer.snapp', '0')
    expect(lestSnapp()).toBe(false)
    lagret.set('kartredigerer.snapp', '1')
    expect(lestSnapp()).toBe(true)
  })

  it('husker justeringer for bakgrunnskartet og tåler ugjenkjennelig innhold', () => {
    expect(lestBakgrunnJustering()).toEqual(STANDARD_BAKGRUNN_JUSTERING)
    lagret.set(
      'kartredigerer.bakgrunn.justering',
      JSON.stringify({ dekkevne: 0.8, metning: -1, kontrast: 0.35, lysstyrke: 0.2 }),
    )
    expect(lestBakgrunnJustering()).toEqual({
      dekkevne: 0.8,
      metning: -1,
      kontrast: 0.35,
      lysstyrke: 0.2,
    })
    lagret.set('kartredigerer.bakgrunn.justering', '{ugyldig')
    expect(lestBakgrunnJustering()).toEqual(STANDARD_BAKGRUNN_JUSTERING)
  })
})
