import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import basicSsl from '@vitejs/plugin-basic-ssl'

const shim = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Byggnummer som vises i appen, så det er lett å se hvilken versjon en
// enhet faktisk kjører — særlig når en gammel cache kan ligge i veien.
// Norsk tid (ikke UTC), så tidspunktet stemmer med klokka; sv-SE gir
// formen «2026-12-07 14:32».
const buildId = new Date()
  .toLocaleString('sv-SE', { timeZone: 'Europe/Oslo' })
  .slice(5, 16)

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  build: {
    // Del opp store vendor-pakker så app-oppdateringer ikke krever ny nedlasting
    // av MapLibre/React, og så oppstartsbunten holder seg slank.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /node_modules\/maplibre-gl/ },
            { name: 'react', test: /node_modules\/react(-dom)?\// },
            { name: 'proj4', test: /node_modules\/proj4/ },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      // ocad2geojson er skrevet for Node: den bruker Buffer gjennomgående og
      // importerer fs for å kunne lese kartfila fra disk. Vi mater den alltid
      // med en ferdig innlest buffer, så fs kan stubbes bort.
      fs: shim('./src/shims/fs.ts'),
      buffer: 'buffer',
    },
  },
  plugins: [
    react(),
    // Nettleseren gir hverken GPS-posisjon eller service worker uten en sikker
    // kontekst. På en LAN-adresse betyr det HTTPS, også når man bare tester.
    basicSsl(),
    VitePWA({
      // Appen sier selv når en ny versjon skal ta over (`skipWaiting` under), så
      // den ikke laster sida på nytt midt i arbeidet: se src/lib/oppdatering.ts.
      registerType: 'prompt',
      // Vi registrerer selv i UpdatePrompt.tsx, så en feilet registrering (typisk
      // med selvsignert sertifikat under testing) ikke blir en ubehandlet feil.
      injectRegister: null,
      workbox: {
        // Kartdata kan bli store; hev grensa så app-shellet caches i sin helhet.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Skriften til sidene serveren skriver under `/lop`. Appen bruker den ikke.
        globIgnores: ['**/node_modules/**/*', 'skrifter/**'],
        // Filene får nytt navn ved hver bygging. Uten opprydding kan en gammel
        // cache servere en index.html som peker på skript som ikke finnes
        // lenger, og appen blir helt blank uten feilmelding — en felle som er
        // særlig vond på mobil, der cachen er vanskelig å tømme manuelt.
        cleanupOutdatedCaches: true,
        // Uten den venter en ny service worker til appen sender `SKIP_WAITING`.
        skipWaiting: false,
        clientsClaim: true,
        // Ukjente adresser skal ikke besvares fra cache med app-skallet. Det
        // gjelder også sidene serveren lager selv (resultatsida til et
        // klokkeløp, invitasjonslenka og godkjenningen av en KI-assistent på
        // /mcp/autoriser): uten dem her åpnet en nettleser som har appen, bare
        // appen med det forrige løpet.
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/lop(\/|$)/,
          /^\/invitasjon\//,
          /^\/personvern$/,
          /^\/kildekode/,
          /^\/mcp(\/|$)/,
          /^\/\.well-known\//,
        ],
      },
      manifest: {
        // Appen bor på egen underdomene, så alt ligger i rota.
        id: '/',
        scope: '/',
        name: 'O-løyper',
        short_name: 'O-løyper',
        description: 'Sett ut poster i skogen med kart, postbeskrivelser og statusoversikt',
        lang: 'nb-NO',
        theme_color: '#7a1fa2',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          // Egen utgave med luft rundt motivet: Android klipper maskable-ikoner
          // til den formen produsenten har valgt, ofte en sirkel.
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  server: {
    host: true,
    // I produksjon er appen og API-et samme prosess (se server/src/index.ts),
    // og appen snakker derfor med sin egen opprinnelse. Under utvikling ligger
    // Vite et annet sted enn serveren, og uten dette ville deling vært det ene
    // som ikke lot seg prøve på maskinen man skriver koden på.
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
  },
})
