/// <reference types="vite/client" />
/** Byggnummer, satt av vite.config.ts. */
declare const __BUILD_ID__: string

/**
 * ocad2geojson har typer bare for pakkens inngang. ocadLes.ts når inn i
 * tabellene leseren velger klasser fra etter OCAD-versjon.
 */
declare module 'ocad2geojson/src/ocad-reader/*' {
  const tabell: Record<number, unknown>
  export default tabell
}
