/**
 * Tom stubb for Node-modulen `fs`.
 *
 * ocad2geojson importerer `fs` for å kunne lese en OCAD-fil fra disk, men vi
 * gir den alltid en ferdig innlest buffer. Den kodestien nås derfor aldri, og
 * stubben finnes bare for at bundleren skal få løst importen.
 */
function unsupported(): never {
  throw new Error('Filsystemet er ikke tilgjengelig i nettleseren.')
}

export const readFile = unsupported
export const readFileSync = unsupported
export const existsSync = () => false

export default { readFile, readFileSync, existsSync }
