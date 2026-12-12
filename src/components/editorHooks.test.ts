import { describe, expect, it, vi } from 'vitest'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { kobleMidtknappPan } from './editorHooks'

function falskKart() {
  const el = document.createElement('div')
  document.body.append(el)
  const panBy = vi.fn()
  const map = { getContainer: () => el, panBy } as unknown as MapLibreMap
  return { el, map, panBy }
}

describe('kobleMidtknappPan', () => {
  it('panorerer ved midtknapp-drag med musehendelser (uten pointermove)', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    const ned = new MouseEvent('mousedown', { button: 1, clientX: 100, clientY: 200, bubbles: true, cancelable: true })
    el.dispatchEvent(ned)
    expect(ned.defaultPrevented).toBe(true)
    expect(el.classList.contains('midt-panorerer')).toBe(true)

    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 130, clientY: 180, cancelable: true }))
    expect(panBy).toHaveBeenCalledWith([-30, 20], { animate: false })

    window.dispatchEvent(new MouseEvent('mouseup', { button: 1 }))
    expect(el.classList.contains('midt-panorerer')).toBe(false)

    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 200 }))
    expect(panBy).toHaveBeenCalledTimes(1)

    frigi()
    el.remove()
  })

  it('panorerer ikke dobbelt når både pointermove og mousemove fyres for samme sted', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    el.dispatchEvent(new MouseEvent('mousedown', { button: 1, clientX: 50, clientY: 50, bubbles: true, cancelable: true }))
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 70, clientY: 60, cancelable: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 70, clientY: 60, cancelable: true }))
    expect(panBy).toHaveBeenCalledTimes(1)
    expect(panBy).toHaveBeenCalledWith([-20, -10], { animate: false })

    window.dispatchEvent(new MouseEvent('mouseup', { button: 1 }))
    frigi()
    el.remove()
  })

  it('lar venstreklikk være i fred', () => {
    const { el, map, panBy } = falskKart()
    const frigi = kobleMidtknappPan(map)

    el.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 10, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 40, clientY: 40 }))
    expect(panBy).not.toHaveBeenCalled()

    frigi()
    el.remove()
  })
})
