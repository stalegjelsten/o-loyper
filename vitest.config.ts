import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const shim = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/**
 * Testoppsettet holdes atskilt fra vite.config.ts. PWA-genereringen og det
 * selvsignerte sertifikatet hører til utvikling og bygg, og ville bare gjøre
 * testkjøringen treg og støyende.
 */
export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify('test') },
  resolve: {
    // Samme aliaser som i bygget: ocad2geojson forventer Node-miljø.
    alias: { fs: shim('./src/shims/fs.ts'), buffer: 'buffer' },
  },
  plugins: [react()],
  test: {
    // jsdom overalt: løypeparsingen bruker DOMParser, og komponentene DOM.
    environment: 'jsdom',
    // Nyere Node har sin egen localStorage, som er tom uten en fil og skygger
    // for den i jsdom. Uten den er testene like på alle Node-versjoner, også CI.
    execArgv: ['--no-experimental-webstorage'],
    globals: true,
    // Dekningsmålingen gjør regnetunge tester rundt ti ganger tregere, og maskinene
    // på CI er trege og ujevne i tillegg. Mål derfor ikke tid med klokka i en test:
    // blir noe mange ganger tregere, stopper det her.
    testTimeout: 30_000,
    setupFiles: ['./src/test/setup.ts'],
    // Serveren testes i samme kjøring. Den er ren Node og setter sitt eget
    // miljø per fil der den trenger disk og database.
    include: ['src/**/*.test.{ts,tsx}', 'server/src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/components/**/*.tsx'],
      // Web worker og shims krever et ekte miljø for å si noe sant.
      exclude: ['src/lib/ocadMap.worker.ts', 'src/lib/trykk/loypePdf.worker.ts', 'src/shims/**'],
      /**
       * Tersklene ligger med noen prosentpoengs slakk under dagens nivå: de
       * skal fange at dekningen siger over tid, ikke stå i veien for arbeid
       * som er i gang. Logikken i `lib` er der feil gjør reell skade — en
       * postbeskrivelse som viser feil symbol sender folk til feil sted — så
       * den holdes strengere enn resten. Juster oppover når koden har lagt seg.
       */
      thresholds: {
        'src/lib/**': {
          statements: 78,
          branches: 68,
          functions: 75,
          lines: 80,
        },
      },
    },
  },
})
