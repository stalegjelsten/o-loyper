/** Eldste OCAD-versjon appen leser og redigerer. */
export const ELDSTE_OCAD_VERSJON = 9

/**
 * Versjonsnummeret i OCAD-filhodet, rett etter merket 0x0CAD og filtypen.
 *
 * Står for seg selv så det kan leses uten å laste inn hele ocad2geojson.
 */
export function ocadVersjon(buffer: ArrayBuffer | Uint8Array): number {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (bytes.byteLength < 6) return 0
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(4, true)
}

/** Om kartfila kan redigeres, og i så fall hvorfor ikke. */
export function kanRedigeres(versjon: number): string | null {
  if (versjon >= ELDSTE_OCAD_VERSJON) return null
  return (
    `Kartet er lagret i OCAD-versjon ${versjon}. Bare kart fra OCAD ` +
    `${ELDSTE_OCAD_VERSJON} og nyere kan redigeres. Åpne det i OCAD eller ` +
    `OpenOrienteering Mapper og lagre det som OCAD ${ELDSTE_OCAD_VERSJON} eller nyere først.`
  )
}
