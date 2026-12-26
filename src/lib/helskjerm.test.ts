import { afterEach, describe, expect, it, vi } from 'vitest'
import { dekketAvLinjene, luftRundt } from './helskjerm'

/** Et kart i ruta si, med mål som på en iPhone 13 mini fra hjemskjermen. */
function kartIRute(kart: { top: number; bottom: number }, rute: { top: number; bottom: number }) {
  const ramme = document.createElement('div')
  const el = document.createElement('div')
  ramme.append(el)
  const rekt = ({ top, bottom }: { top: number; bottom: number }) =>
    ({ top, bottom, height: bottom - top, left: 0, right: 375, width: 375, x: 0, y: top }) as DOMRect
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rekt(kart))
  vi.spyOn(ramme, 'getBoundingClientRect').mockReturnValue(rekt(rute))
  return el
}

describe('kartet bak linjene på en telefon', () => {
  afterEach(() => vi.restoreAllMocks())

  it('sier hvor mye klokka og fanene dekker, og holder utsnitt unna dem', () => {
    const kart = kartIRute({ top: 0, bottom: 812 }, { top: 50, bottom: 742 })
    expect(dekketAvLinjene(kart)).toEqual({ topp: 50, bunn: 70 })
    expect(luftRundt(kart)).toEqual({ top: 74, bottom: 94, left: 24, right: 24 })
  })

  it('dekker ingenting når kartet fyller ruta si, som på bred skjerm', () => {
    const kart = kartIRute({ top: 60, bottom: 900 }, { top: 60, bottom: 900 })
    expect(luftRundt(kart, 64)).toEqual({ top: 64, bottom: 64, left: 64, right: 64 })
  })

  it('lar være å gjette når ruta ikke har noen høyde', () => {
    const kart = kartIRute({ top: 0, bottom: 812 }, { top: 0, bottom: 0 })
    expect(dekketAvLinjene(kart)).toEqual({ topp: 0, bunn: 0 })
  })
})
