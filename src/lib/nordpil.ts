/**
 * Nordpila i arkmalene med skråbånd, tegnet i klubbens to farger: en spiss
 * nål delt av en hvit skrålinje, med den ene fargen på hver side. Linja har
 * samme helling som båndene i toppen av arket (24° fra loddrett). Alt er
 * stier, så den blir skarp på trykk i alle størrelser.
 */
import { svgData } from './svgVektor'
import type { Klubbprofil, Profilbilde } from './klubbprofilformat'

const BREDDE = 100
const HØYDE = 276

/** `spiss` er fargen på N-en og spissen, `fot` den på den andre sida av skrålinja (#rrggbb). */
export function nordpil(spiss: string, fot: string): Profilbilde {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BREDDE} ${HØYDE}" width="${BREDDE}" height="${HØYDE}">` +
    `<path d="M28 48V0H39L61 34.2V0H72V48H61L39 13.8V48Z" fill="${spiss}"/>` +
    `<path d="M50 66L65.9 132.8L3 274L0 276Z" fill="${spiss}"/>` +
    `<path d="M68 141.7L100 276L50 240L11.9 267.5Z" fill="${fot}"/>` +
    `</svg>`
  return { navn: 'Nordpil', format: 'svg', data: svgData(svg), forhold: HØYDE / BREDDE }
}

/** De to fargene i arkmalene med skråbånd. Uten klubbfarger er de svart og grå. */
export function båndfarger(profil: Klubbprofil | null): { felt: string; bånd: string } {
  const [første, andre] = profil?.farger ?? []
  return { felt: første ?? '#1a1a1a', bånd: andre ?? (første ? '#1a1a1a' : '#8a8a8a') }
}

/** Nordpila i klubbens farger. */
export function klubbnordpil(profil: Klubbprofil | null): Profilbilde {
  const { felt, bånd } = båndfarger(profil)
  return nordpil(bånd, felt)
}
