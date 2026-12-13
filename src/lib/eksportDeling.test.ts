// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lastNedFil } from './eksport'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'

function medNavigator(agent: string, share: (d: ShareData) => Promise<void>) {
  vi.stubGlobal('navigator', { userAgent: agent, maxTouchPoints: 5, share, canShare: () => true })
}

describe('lastNedFil på iPhone', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('gir fila til delingsarket framfor en lenke til en blob', async () => {
    const share = vi.fn(async (_: ShareData) => {})
    medNavigator(IPHONE, share)
    lastNedFil(new Blob(['%PDF'], { type: 'application/pdf' }), 'Løype A.pdf')
    await Promise.resolve()
    const fil = share.mock.calls[0]![0].files![0]!
    expect([fil.name, fil.type]).toEqual(['Løype A.pdf', 'application/pdf'])
    expect(document.querySelector('a')).toBeNull()
  })

  it('spør om et nytt trykk når trykket er gått ut', async () => {
    let n = 0
    const share = vi.fn(async (_: ShareData) => {
      if (n++ === 0) throw Object.assign(new Error('nei'), { name: 'NotAllowedError' })
    })
    medNavigator(IPHONE, share)
    lastNedFil(new Blob(['%PDF'], { type: 'application/pdf' }), 'Løype A.pdf')
    await vi.waitFor(() => expect(document.querySelector('.lagrelinje')).not.toBeNull())
    const linje = document.querySelector('.lagrelinje')!
    expect(linje.textContent).toContain('Løype A.pdf')
    linje.querySelector<HTMLButtonElement>('button.primar')!.click()
    expect(share).toHaveBeenCalledTimes(2)
    expect(document.querySelector('.lagrelinje')).toBeNull()
  })

  it('gjør ingenting mer når brukeren lukker arket', async () => {
    const share = vi.fn(async (_: ShareData) => {
      throw Object.assign(new Error('lukket'), { name: 'AbortError' })
    })
    medNavigator(IPHONE, share)
    lastNedFil(new Blob(['x']), 'fil.gpx')
    await new Promise((r) => setTimeout(r, 0))
    expect(document.querySelector('.lagrelinje')).toBeNull()
  })
})
