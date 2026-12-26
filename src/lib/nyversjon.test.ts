import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const skall = (skript: string) =>
  `<!doctype html><html><head><script type="module" crossorigin src="${skript}"></script></head><body></body></html>`
const svar = (html: string, status = 200) => vi.fn(async () => new Response(html, { status }))
const borte = () => Promise.reject(new TypeError('Importing a module script failed.'))

describe('en ny versjon når en kodefil mangler', () => {
  const lastPåNytt = vi.fn()
  let modul: typeof import('./nyversjon')

  /** Appen slik den er rett etter en innlasting: modulen husker ingenting fra før. */
  const innlastet = async (skript: string) => {
    vi.resetModules()
    document.head.innerHTML = `<script type="module" src="${skript}"></script>`
    modul = await import('./nyversjon')
  }

  beforeEach(async () => {
    sessionStorage.clear()
    lastPåNytt.mockReset()
    vi.stubGlobal('location', { pathname: '/', search: '', reload: lastPåNytt })
    await innlastet('/assets/index-gammel.js')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.head.innerHTML = ''
  })

  it('lar det som lastes som det skal, være i fred', async () => {
    const hent = svar(skall('/assets/index-ny.js'))
    vi.stubGlobal('fetch', hent)
    await expect(modul.medNyVersjon(async () => 'del')).resolves.toBe('del')
    expect(hent).not.toHaveBeenCalled()
  })

  it('laster på nytt når serveren har en ny versjon, og viser ikke feilen', async () => {
    vi.stubGlobal('fetch', svar(skall('/assets/index-ny.js')))
    const ferdig = vi.fn()
    modul.medNyVersjon(borte).then(ferdig, ferdig)
    await vi.waitFor(() => expect(lastPåNytt).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 10))
    expect(ferdig).not.toHaveBeenCalled()
  })

  it('laster bare én gang når flere filer mangler samtidig', async () => {
    const hent = svar(skall('/assets/index-ny.js'))
    vi.stubGlobal('fetch', hent)
    await Promise.all([modul.lastNyVersjon(), modul.lastNyVersjon()])
    expect(await modul.lastNyVersjon()).toBe(true)
    expect(hent).toHaveBeenCalledTimes(1)
    expect(lastPåNytt).toHaveBeenCalledTimes(1)
  })

  it('går ikke i ring når innlastingen ga den gamle versjonen igjen', async () => {
    vi.stubGlobal('fetch', svar(skall('/assets/index-ny.js')))
    await modul.lastNyVersjon()
    await innlastet('/assets/index-gammel.js')
    await expect(modul.medNyVersjon(borte)).rejects.toThrow('Importing a module')
    expect(lastPåNytt).toHaveBeenCalledTimes(1)
  })

  it('laster på nytt igjen ved neste utrulling', async () => {
    vi.stubGlobal('fetch', svar(skall('/assets/index-ny.js')))
    await modul.lastNyVersjon()
    await innlastet('/assets/index-ny.js')
    vi.stubGlobal('fetch', svar(skall('/assets/index-nyere.js')))
    expect(await modul.lastNyVersjon()).toBe(true)
    expect(lastPåNytt).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['versjonen er den samme', svar(skall('/assets/index-gammel.js'))],
    ['enheten er logget ut', svar('<html><body><script>skjema()</script></body></html>')],
    ['serveren svarer med en feil', svar(skall('/assets/index-ny.js'), 502)],
    ['det er uten dekning', vi.fn(borte)],
  ])('viser feilen og blir stående når %s', async (_navn, hent) => {
    vi.stubGlobal('fetch', hent)
    await expect(modul.medNyVersjon(borte)).rejects.toThrow('Importing a module')
    expect(lastPåNytt).not.toHaveBeenCalled()
  })

  it('prøver igjen etter et forsøk uten dekning', async () => {
    vi.stubGlobal('fetch', vi.fn(borte))
    expect(await modul.lastNyVersjon()).toBe(false)
    vi.stubGlobal('fetch', svar(skall('/assets/index-ny.js')))
    expect(await modul.lastNyVersjon()).toBe(true)
  })

  it('skiller en arbeider som mangler, fra en feil i den', async () => {
    const hent = svar(skall('/assets/index-ny.js'))
    vi.stubGlobal('fetch', hent)
    modul.vedArbeiderfeil({ message: 'x is not a function' })
    expect(hent).not.toHaveBeenCalled()
    modul.vedArbeiderfeil(new Event('error') as Event & { message?: string })
    await vi.waitFor(() => expect(lastPåNytt).toHaveBeenCalledTimes(1))
  })

  it('hører på feilene Vite melder', async () => {
    vi.stubGlobal('fetch', svar(skall('/assets/index-ny.js')))
    modul.fangManglendeKodefiler()
    window.dispatchEvent(new Event('vite:preloadError'))
    await vi.waitFor(() => expect(lastPåNytt).toHaveBeenCalledTimes(1))
  })
})
