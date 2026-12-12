// @vitest-environment node
//
// Testen starter Node selv og trenger ekte filstier, ikke jsdom.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Docker-bildet kjører serveren med Node rett på .ts-filene (typene strippes),
 * ikke gjennom Vite. Det tåler mindre enn typesjekken og testene:
 *
 * - En relativ import må ha `.ts` på. `'./fargejustering'` går gjennom tsc og
 *   Vitest, men Node finner ikke fila, og serveren starter ikke.
 * - Bildet har bare `server/node_modules`. En pakke serveren laster, må stå i
 *   `server/package.json`, og en fil i `src/lib` kan ikke laste noen pakke i
 *   det hele tatt (typeimporter strippes og teller ikke).
 *
 * Testen laster hver serverfil i en egen Node-prosess med de samme reglene,
 * lagt på med en oppløsningskrok. `index.ts` er ikke med, siden den starter
 * serveren; alt den laster fra `server/src`, er med for seg.
 */

const SERVER_SRC = fileURLToPath(new URL('.', import.meta.url))
const ROT = join(SERVER_SRC, '..', '..')

const filer = readdirSync(SERVER_SRC)
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'index.ts')
  .map((f) => pathToFileURL(join(SERVER_SRC, f)).href)

const skript = `
import { registerHooks, isBuiltin } from 'node:module'
import { readFileSync } from 'node:fs'

const rot = ${JSON.stringify(pathToFileURL(ROT).href)}
const serverpakker = new Set(Object.keys(
  JSON.parse(readFileSync(new URL('server/package.json', rot + '/'), 'utf8')).dependencies ?? {},
))
const pakkenavn = (s) => s.split('/').slice(0, s.startsWith('@') ? 2 : 1).join('/')

registerHooks({
  resolve(spesifikator, kontekst, neste) {
    const fra = kontekst.parentURL ?? ''
    const bar = !/^(\\.{1,2}\\/|\\/|file:|node:|data:)/.test(spesifikator) && !isBuiltin(spesifikator)
    if (bar && fra.startsWith(rot + '/')) {
      const sti = fra.slice(rot.length + 1)
      const pakke = pakkenavn(spesifikator)
      if (sti.startsWith('src/')) {
        throw new Error(sti + ' laster pakken «' + pakke + '», men src/lib har ingen node_modules i Docker-bildet')
      }
      if (sti.startsWith('server/src/') && !serverpakker.has(pakke)) {
        throw new Error(sti + ' laster pakken «' + pakke + '», som ikke står i server/package.json')
      }
    }
    return neste(spesifikator, kontekst)
  },
})

const feil = []
for (const fil of ${JSON.stringify(filer)}) {
  try {
    await import(fil)
  } catch (e) {
    feil.push(fil.slice(rot.length + 1) + ': ' + (e?.message ?? e))
  }
}
if (feil.length) {
  console.error(feil.join('\\n'))
  process.exit(1)
}
`

describe('serveren i Docker-bildet', () => {
  it('kan laste alle serverfilene med Node, uten Vite', () => {
    expect(filer.length).toBeGreaterThan(10)
    const kjøring = spawnSync(
      process.execPath,
      ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', skript],
      { cwd: ROT, encoding: 'utf8', timeout: 60_000 },
    )
    expect(kjøring.stderr.trim()).toBe('')
    expect(kjøring.status).toBe(0)
  }, 70_000)
})
