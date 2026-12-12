import { setWorkerUrl } from 'maplibre-gl'
// MapLibre legger tegnearbeidet i en egen worker, og finner den normalt ved
// å regne seg fram fra sin egen filplassering. Etter bundling stemmer ikke
// den plasseringen lenger, og kartet blir stående blankt uten en eneste
// feilmelding. `?worker&url` får bundleren til å pakke workeren sammen med
// avhengighetene sine — uten det krasjer den på en import som mangler.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

/**
 * Oppsettet gjøres her framfor i hver komponent som viser et kart, slik at det
 * er ett sted å endre — og slik at et kart som åpnes uten at hovedkartet har
 * vært innom, virker like godt.
 */
setWorkerUrl(maplibreWorkerUrl)
