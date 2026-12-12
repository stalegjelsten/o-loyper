/**
 * Søk i symbolene for én kolonne i postbeskrivelsen.
 *
 * Ved et tastatur er det raskere å skrive «stu» enn å lete fram stupet blant
 * femti symboler. Men folk kaller ikke tingene det samme: den ene sier
 * «skrent», den andre «stup», og normens navn er bare ett av dem. Derfor
 * søker vi også i en liste med andre navn o-folk bruker om samme objekt.
 */

import { symbolText } from './iof'
import { symbolerFor } from './iofSymbols'
import type { DescriptionBox } from './types'

/**
 * Andre navn på symbolene, i tillegg til normens. Nøkkelen er grunnkoden;
 * kodene er unike på tvers av kolonnene, så én tabell holder.
 */
const ANDRE_NAVN: Record<string, string[]> = {
  // Kolonne C
  '0.1': ['pil', 'nordre', 'søndre', 'østre', 'vestre'],
  '0.2': ['pil', 'nordøstre', 'sørøstre', 'sørvestre', 'nordvestre', 'diagonal'],
  '0.5': ['midterste'],
  // Landformer
  '1.1': ['terrasse', 'hylle', 'avsats'],
  '1.2': ['nese', 'utløper'],
  '1.3': ['dal', 'dalsøkk'],
  '1.4': ['jordskrent', 'skråning', 'jordbakke'],
  '1.5': ['grustak', 'massetak', 'grop'],
  '1.6': ['voll', 'vall'],
  '1.7': ['kløft', 'grøft'],
  '1.8': ['erosjonsfure', 'liten kløft'],
  '1.9': ['haug', 'topp', 'bakketopp', 'knaus'],
  '1.10': ['topp', 'liten kolle', 'knaus'],
  '1.11': ['skar', 'pass'],
  '1.12': ['dump', 'forsenkning'],
  '1.13': ['liten senkning'],
  '1.14': ['krater'],
  '1.15': ['ujevn mark', 'gropfelt'],
  '1.16': ['tue'],
  // Stein og berg
  '2.1': ['skrent', 'bergskrent', 'klippe', 'hammer', 'bergvegg', 'berg'],
  '2.2': ['søyle', 'pilar'],
  '2.3': ['grotte'],
  '2.4': ['blokk', 'kampestein', 'sten'],
  '2.5': ['steinfelt', 'ur', 'urd'],
  '2.6': ['steingruppe', 'steiner'],
  '2.7': ['steinete grunn'],
  '2.8': ['berg', 'svaberg', 'berg i dagen', 'fjell'],
  '2.9': ['juv', 'passasje'],
  '2.10': ['bergrenne'],
  // Vann og myr
  '3.1': ['vann', 'tjern', 'innsjø'],
  '3.2': ['dam', 'tjern'],
  '3.3': ['vannfylt hull'],
  '3.4': ['elv'],
  '3.5': ['grøft', 'kanal', 'vannrenne'],
  '3.6': ['myrdrag', 'myrstreng'],
  '3.7': ['sump'],
  '3.8': ['myrholme', 'holme'],
  '3.10': ['oppkomme'],
  '3.11': ['vannkar', 'trau'],
  // Vegetasjon
  '4.1': ['jorde', 'eng', 'åpen mark', 'beite'],
  '4.2': ['spredt skog'],
  '4.4': ['glenne'],
  '4.5': ['tetthet', 'kratt', 'tjukk skog'],
  '4.6': ['hekk'],
  '4.7': ['skoggrense', 'grense'],
  '4.8': ['tregruppe', 'trær'],
  '4.9': ['tre', 'særpreget tre'],
  '4.10': ['rotvelt', 'rot'],
  // Menneskelaget
  '5.1': ['veg', 'bilvei', 'skogsbilvei', 'traktorvei'],
  '5.2': ['tråkk', 'råk'],
  '5.3': ['hogstgate', 'gate', 'linje', 'skogsgate'],
  '5.4': ['bru', 'klopp'],
  '5.5': ['ledning', 'kraftlinje', 'høyspent'],
  '5.6': ['mast', 'stolpe'],
  '5.7': ['kulvert', 'undergang'],
  '5.8': ['steinmur', 'mur'],
  '5.9': ['inngjerding'],
  '5.10': ['gjennomgang', 'port', 'grind', 'åpning'],
  '5.11': ['hus', 'hytte', 'bu', 'løe', 'låve'],
  '5.12': ['asfalt', 'plass', 'parkering'],
  '5.13': ['tuft', 'murrester'],
  '5.14': ['rør'],
  '5.16': ['skyteplass'],
  '5.17': ['varde', 'steinrøys'],
  '5.18': ['foringsplass', 'krybbe'],
  '5.19': ['mile'],
  '5.20': ['minnestein', 'statue', 'bauta'],
  '5.24': ['bane', 'skinner'],
  // Utseende
  '8.11': ['sammenrast', 'ødelagt'],
  // Kolonne F
  '10.1': ['krysning'],
  '10.2': ['sammenløp', 'kryss'],
  '11.1': ['sving'],
  // Kolonne G
  '12.4': ['innerhjørne'],
  '12.5': ['ytterhjørne'],
  '12.10': ['på toppen'],
  // Kolonne H
  '13.2': ['drikke', 'vann', 'drikkestasjon'],
  '13.3': ['mannskap', 'funksjonær'],
}

export interface Treff {
  /** Grunnkoden, uten retning. */
  ref: string
  /** Det andre navnet som ga treffet, når normens navn ikke gjorde det. */
  via?: string
}

/** Små bokstaver og uten luft rundt, så «Stup » og «stup» er likt. */
const vask = (s: string) => s.toLocaleLowerCase('nb').trim()

/**
 * Hvor godt ett navn passer søket. Lavere er bedre; null betyr ingen treff.
 * Hele navnet foran ord inni navnet, og ord-starter foran midt-i-ord.
 */
function poeng(navn: string, q: string): number | null {
  if (navn === q) return 0
  if (navn.startsWith(q)) return 1
  if (navn.split(/[\s/()-]+/).some((ord) => ord.startsWith(q))) return 2
  if (navn.includes(q)) return 3
  return null
}

/**
 * Symbolene i kolonnen som passer søket, best treff først. Normens navn
 * slår et annet navn med samme treff, og ved likt treff gjelder normens
 * rekkefølge. Tomt søk gir alle symbolene.
 */
export function søkSymboler(box: DescriptionBox, søk: string): Treff[] {
  const q = vask(søk)
  const alle = symbolerFor(box)
  if (!q) return alle.map((ref) => ({ ref }))

  const funnet: { treff: Treff; poeng: number; i: number }[] = []
  alle.forEach((ref, i) => {
    // Koden selv: «2.1» skal finne stupet, men ikke «12.1».
    if (/^[\d.]+$/.test(q)) {
      if (ref === q) funnet.push({ treff: { ref }, poeng: 0, i })
      else if (ref.startsWith(q)) funnet.push({ treff: { ref }, poeng: 1, i })
      return
    }

    const navn = vask(symbolText({ box, ref }) ?? '')
    const egne = navn ? poeng(navn, q) : null
    let best: { poeng: number; via?: string } | null =
      egne === null ? null : { poeng: egne * 2 }
    for (const annet of ANDRE_NAVN[ref] ?? []) {
      const p = poeng(vask(annet), q)
      // Et annet navn teller litt mindre enn normens med samme treff.
      if (p !== null && (best === null || p * 2 + 1 < best.poeng)) {
        best = { poeng: p * 2 + 1, via: annet }
      }
    }
    if (best) funnet.push({ treff: { ref, via: best.via }, poeng: best.poeng, i })
  })

  return funnet
    .sort((a, b) => a.poeng - b.poeng || a.i - b.i)
    .map((f) => f.treff)
}

/** De andre navnene på et symbol, til verktøytips. */
export function andreNavn(ref: string): string[] {
  return ANDRE_NAVN[ref] ?? []
}
