/**
 * Kartgjenkjenning: forslag til postbeskrivelse ut fra detaljene i OCAD-kartet.
 *
 * Når løypeleggeren setter en post (eller flytter ringen i felt), ligger svaret
 * på hva posten står på som regel allerede i OCAD-fila: kartobjektene har både
 * ISOM/ISSprOM-symbolnumre, symbolnavn og nøyaktig geometri i kartmillimeter.
 *
 * Modulen har to deler:
 *
 *  1. `byggKartindeks()` kjører i OCAD-workeren før råobjektene kastes, og
 *     pakker bare de gjenkjennelige kartdetaljene ned i flate typede tabeller
 *     med et romlig rutenett. Minneavtrykket er lite (typisk 0,1–3 MB selv på
 *     store kart), og tabellene kan overføres fra workeren uten kopiering.
 *
 *  2. `foreslaBeskrivelse()` slår opp objektene rundt et punkt `(x, y)` i
 *     kartmillimeter på under ett millisekund og rangerer de 1–3 beste
 *     IOF 2024-postbeskrivelsene:
 *       - punktdetaljer (stein, kolle, grop, tre, tårn, røys m.m.), med side
 *         (kolonne G), «mellom to» (12.14) eller «hvilken av flere» (kolonne C,
 *         bare når den like detaljen står inne i postringen)
 *       - linjedetaljer (sti, vei, bekk, stup, gjerde, kraftledning m.m.), med
 *         kryss (10.1), møte (10.2), sving (11.1) og ende (12.7); et stup posten
 *         står på, går foran punktdetaljer et stykke unna, et lite stup får
 *         «ved foten» (12.11), og enden bare innenfor en femtedel av lengden
 *       - flatedetaljer (myr, sjø/pytt, åpent, tett skog, blokkfelt, bart fjell,
 *         bygning m.m.), med kant (12.2), hjørne (12.4/12.5), spiss (12.6) og
 *         del (12.3), samt fast mark i myr (3.8) fra hull i myrflater
 *       - høydekurver: lukkede kurver som kolle (1.9), høydepunkt (1.10) eller
 *         senkning (1.12) når skråningstagg peker innover, samt skarpe kurvebuer
 *         som søkk (1.3) og rygg (1.2), og søkk når posten står mellom to
 *         kurver som buer ut samme vei på hver sin side av den (også med en
 *         flate i søkket). Søkk og rygg skilles av helningen rundt: vann, myr
 *         og bekker ligger lavt, koller og lukkede kurver høyt. Inne i en
 *         liten lukket kurve er kollen detaljen, foran søkk og flater.
 */
import { ocadRinger, type OcadKoordinat } from './kartsymboler'
import { RETNINGER, type Retning } from './iofSymbols'
import type { DescriptionEntry, Punkt } from './types'

/** OCAD-symbol, redusert til det indeksen trenger. */
export interface IndeksSymbol {
  symNum: number
  /** 1 punkt, 2 linje, 3 flate, 4/5/6 tekst, 7 rektangel. */
  type?: number
  description?: string
}

/** Kartobjekt, redusert til det indeksen trenger (OCAD-koordinater eller ferdige mm-ringer). */
export interface IndeksObjekt {
  sym: number
  /** 1 punkt, 2 linje, 3 flate, 4/5/6 tekst, 7 rektangel. */
  objType?: number
  coordinates?: OcadKoordinat[]
  /** Ferdig utpakkede ringer/linjer i kartmillimeter (y oppover), brukt av f.eks. .omap. */
  ringer?: Punkt[][]
  /** Dreining i tideler av grader mot klokka (for punktsymboler). */
  ang?: number
}

/** Hvordan geometrien til et kartsymbol skal tolkes. */
export type SymbolRolle =
  | 'punkt'
  | 'linje'
  | 'flate'
  | 'kurve'
  | 'senkningkurve'
  | 'skraningstagg'

/** Hva ett kartsymbol betyr som postdetalj. */
export interface KartSymbolInfo {
  /** IOF 2024-kode for kolonne D, f.eks. "2.4" (stein). Tom for kurver/tagger. */
  iof: string
  /** Valgfri kolonne E-kode (utseende), f.eks. "8.8" (sandete). */
  utseende?: string
  rolle: SymbolRolle
  /** Grunnvekt som postdetalj (1–10). */
  prioritet: number
  /** Om linjedetaljen naturlig danner kryss/møte (sti, vei, bekk, gjerde, kraftledning …). */
  linjeKomb?: boolean
}

/**
 * Kompakt, flyttbar (Transferable) romlig indeks over kartdetaljene i
 * kart-millimeter.
 *
 * Alle koordinater og oppslag ligger i flate typede tabeller, så indeksen
 * koster lite RAM og overføres fra Web Worker uten JSON-serialisering.
 */
export interface Kartindeks {
  /** Oppslagstabell for symbolene som faktisk brukes i indeksen. */
  symboler: KartSymbolInfo[]
  /** Flate koordinater [x0, y0, x1, y1, …] i kartmillimeter. */
  koord: Float32Array
  /** Startindeks i `koord` (i antall flyttall, altså 2 × punktindeks) per post. */
  start: Uint32Array
  /** Antall punkter i `koord` per post. */
  antall: Uint16Array
  /** Indeks inn i `symboler` per post. */
  symIdx: Uint16Array
  /**
   * Antall hullringer som følger rett etter en flatepost i `start`/`antall`.
   * 0 for alle andre poster; hullringene ligger ikke i rutenettet selv.
   */
  hull: Uint8Array
  /** Omsluttende boks [minX, minY, maxX, maxY] i kartmillimeter per post. */
  bbox: Float32Array
  /** Rutenettets cellestørrelse i kartmillimeter. */
  celleMm: number
  minX: number
  minY: number
  kolonner: number
  rader: number
  /** CSR-indeks over objektene i hver celle: objekter for celle c ligger i celleObj[celleStart[c]..celleStart[c+1]]. */
  celleStart: Uint32Array
  celleObj: Uint32Array
  /** Store objekter som spenner over mange celler — sjekkes alltid via bbox. */
  storeObj: Uint32Array
  /** Om symbolnumrene er de fra ISOM 2000 (`erIsom2000`), til normen i kartarkivet. */
  isom2000?: boolean
}

/** Ett forslag til postbeskrivelse med styrke. */
export interface BeskrivelsesForslag {
  entries: DescriptionEntry[]
  poeng: number
}

// ---------------------------------------------------------------------------
// Klassifisering av OCAD-symboler til IOF 2024
// ---------------------------------------------------------------------------

type GeomArt = 'punkt' | 'linje' | 'flate'

function geomArtFra(type: number | undefined): GeomArt | null {
  if (type === 1) return 'punkt'
  if (type === 2) return 'linje'
  if (type === 3 || type === 7) return 'flate'
  return null
}

/**
 * Avgjørende kjennetegn for å skille eldre ISOM 2000-kart fra ISOM 2017 /
 * ISSprOM 2019 når et symbol mangler beskrivelse eller har et kort navn.
 *
 * Mellom ISOM 2000 og ISOM 2017 flyttet mange symbolnumre i 1xx, 2xx og 5xx
 * (f.eks. 111 kolle -> 109 kolle, 206 stein -> 204 stein, 526 bygning -> 521).
 */
export function erIsom2000(symbols: IndeksSymbol[]): boolean {
  let stemmer2000 = 0
  let stemmer2017 = 0

  for (const s of symbols) {
    const major = Math.floor(s.symNum / 1000)
    const g = geomArtFra(s.type)
    const d = (s.description ?? '').toLowerCase()

    if (major === 109) {
      if (g === 'linje') stemmer2000 += 2
      else if (g === 'punkt') stemmer2017 += 2
    } else if (major === 111) {
      if (/kolle|knoll|höjd/.test(d)) stemmer2000 += 2
      else if (/grop|senkning|depress|sänka/.test(d)) stemmer2017 += 2
    } else if (major === 113) {
      if (g === 'punkt') stemmer2000 += 2
      else if (g === 'flate') stemmer2017 += 2
    } else if (major === 204) {
      if (/stein|sten|boulder|blokk/.test(d)) stemmer2017 += 2
      else if (/grop|hull|pit|hule|cave/.test(d)) stemmer2000 += 2
    } else if (major === 513) {
      if (g === 'linje' && /mur|gjerde|wall|stenmur/.test(d)) stemmer2017 += 2
    } else if (major === 519) {
      if (g === 'linje') stemmer2000 += 2
      else if (g === 'punkt') stemmer2017 += 2
    } else if (major === 521) {
      if (g === 'flate') stemmer2017 += 3
      else if (g === 'linje') stemmer2000 += 2
    } else if (major === 526) {
      if (g === 'flate') stemmer2000 += 3
      else if (g === 'punkt') stemmer2017 += 2
    }
  }

  return stemmer2000 > stemmer2017
}

interface NavneRegel {
  mønster: RegExp
  geom?: GeomArt[]
  info: (g: GeomArt) => KartSymbolInfo | null
}

/**
 * Regler på symbolnavnet (norsk, engelsk, svensk), i prioritert rekkefølge.
 * Spesifikke navn (som «steingjerde», «blokkfelt», «smal myr», «kraftmast»)
 * prøves alltid før bredere navn («stein», «myr», «kraftledning»).
 */
const NAVNE_REGLER: NavneRegel[] = [
  // Ignorer bakgrunn, tekniske linjer og løypepåtrykk.
  {
    mønster:
      /^(skog|forest|white|hvit|magnet|nordlinj|north line|rutenett|grid|passmerke|registr|kantlinje rundt forbudt|forbindelseslinje|postnummer|postkode|start|mål|finish|course)/i,
    info: () => null,
  },
  // Høydekurver og skråningstagger.
  {
    mønster: /skråningstagg|fallstrek|slope line|lutningsstreck|tagg\b/i,
    geom: ['linje'],
    info: () => ({ iof: '', rolle: 'skraningstagg', prioritet: 1 }),
  },
  {
    mønster: /(høyde|telle|hjelpe|form|index|ekvidist|höjd)?\s*(kurv|contour|form\s*line)/i,
    geom: ['linje'],
    info: () => ({ iof: '', rolle: 'kurve', prioritet: 5 }),
  },
  // Menneskelaget — spesifikke først.
  {
    mønster: /steingjerde|steinmur|stenmur|stone wall|\bwall\b|\bmur\b/i,
    geom: ['linje'],
    info: () => ({ iof: '5.8', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /gjerde|staket|fence|railing|rekkverk/i,
    geom: ['linje'],
    info: () => ({ iof: '5.9', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /kraftmast|pylon|mast\b/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.6', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /kraftled|høyspent|power\s*line|cableway|ski\s*lift|taubane|ledning/i,
    geom: ['linje'],
    info: () => ({ iof: '5.5', rolle: 'linje', prioritet: 7, linjeKomb: true }),
  },
  {
    mønster: /jernbane|railway|togspor/i,
    geom: ['linje'],
    info: () => ({ iof: '5.24', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /tunnel|undergang|underpass/i,
    info: (g) => ({ iof: '5.7', rolle: g, prioritet: 9 }),
  },
  {
    mønster: /\bbro\b|\bbru\b|bridge|footbridge|klopp/i,
    info: (g) => ({ iof: '5.4', rolle: g, prioritet: 9 }),
  },
  {
    mønster: /trapp|stairway|steps/i,
    info: (g) => ({ iof: '5.22', rolle: g, prioritet: 8 }),
  },
  {
    mønster: /passasje i bygning|overbygd|canopy|passage through/i,
    info: (g) => ({ iof: '5.21', rolle: g, prioritet: 8 }),
  },
  {
    mønster: /passasje|port\b|gate\b|stette|crossing point|övergång/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.10', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /jakttårn|small tower|hunting stand|jakttorn/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.16', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /tårn|high tower|utkikkst|torn\b/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.15', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /fôrkrybbe|forkrybbe|foderhäck|fodder rack|foringsplass/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.18', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /kullmile|kolmila|charcoal/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.19', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /røys|varde|cairn|grensestein|boundary stone/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.17', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /monument|minnesmerke|memorial|statue/i,
    geom: ['punkt'],
    info: () => ({ iof: '5.20', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /rørled|pipeline/i,
    geom: ['linje'],
    info: () => ({ iof: '5.14', rolle: 'linje', prioritet: 7, linjeKomb: true }),
  },
  {
    mønster: /\bruin\b|tuft\b/i,
    info: (g) => ({ iof: '5.13', rolle: g, prioritet: 9 }),
  },
  {
    mønster: /bygning|building|\bhus\b|byggnad/i,
    geom: ['flate'],
    info: () => ({ iof: '5.11', rolle: 'flate', prioritet: 8 }),
  },
  {
    mønster: /fast dekke|asfalt|paved|grusplass|parkeringsplass|torg/i,
    geom: ['flate'],
    info: () => ({ iof: '5.12', rolle: 'flate', prioritet: 5 }),
  },
  {
    mønster: /forbudt område|tomt|hage|garden|forbidden|shall not be entered|out of bounds|olive/i,
    geom: ['flate'],
    info: () => ({ iof: '5.23', rolle: 'flate', prioritet: 6 }),
  },
  {
    mønster: /branngate|råk|hogstgate|narrow ride|linear trace|kraftlinjegate/i,
    geom: ['linje'],
    info: () => ({ iof: '5.3', rolle: 'linje', prioritet: 7, linjeKomb: true }),
  },
  {
    mønster: /\bsti\b|utydelig sti|liten sti|footpath|path\b|track\b|gangsti|tråkk/i,
    geom: ['linje'],
    info: () => ({ iof: '5.2', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /\bvei\b|\bveg\b|traktorvei|traktorveg|kjørevei|bilvei|road\b|vehicle track|väg\b/i,
    geom: ['linje'],
    info: () => ({ iof: '5.1', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  // Stein og berg — spesifikke først.
  {
    mønster: /steinklynge|boulder cluster|stenröse|blokksamling/i,
    geom: ['punkt'],
    info: () => ({ iof: '2.6', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /blokkfelt|boulder field|ur\b|blockmark/i,
    geom: ['flate'],
    info: () => ({ iof: '2.5', rolle: 'flate', prioritet: 7 }),
  },
  {
    mønster: /steingrunn|steinete|stony ground|stenig/i,
    geom: ['flate'],
    info: () => ({ iof: '2.7', rolle: 'flate', prioritet: 6 }),
  },
  {
    mønster: /bart fjell|svaberg|bare rock|berghäll/i,
    geom: ['flate'],
    info: () => ({ iof: '2.8', rolle: 'flate', prioritet: 7 }),
  },
  {
    mønster: /steinsøyle|rock pillar/i,
    info: (g) => ({ iof: '2.2', rolle: g, prioritet: 9 }),
  },
  {
    mønster: /hule|grotte|cave|grotta/i,
    geom: ['punkt'],
    info: () => ({ iof: '2.3', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /renne|trench|bergsprekk/i,
    info: (g) => ({ iof: '2.10', rolle: g, prioritet: 8 }),
  },
  {
    mønster: /stup|skrent|cliff|crag|rock face|brant\b/i,
    geom: ['linje'],
    info: () => ({ iof: '2.1', rolle: 'linje', prioritet: 9 }),
  },
  {
    mønster: /stein|boulder|\bsten\b|stor blokk|gigantic/i,
    info: (g) => ({ iof: '2.4', rolle: g, prioritet: 9 }),
  },
  // Vann og myr.
  {
    mønster: /smal myr|myrsig|narrow marsh|smal mosse/i,
    geom: ['linje'],
    info: () => ({ iof: '3.6', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /myr|marsh|mosse|kärr|sump/i,
    geom: ['flate'],
    info: () => ({ iof: '3.7', rolle: 'flate', prioritet: 8 }),
  },
  {
    mønster: /vannhull|waterhole|vattenhål/i,
    geom: ['punkt'],
    info: () => ({ iof: '3.3', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /kilde|spring\b|källa/i,
    geom: ['punkt'],
    info: () => ({ iof: '3.10', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /brønn|well\b|fountain|fontene|brunn/i,
    geom: ['punkt'],
    info: () => ({ iof: '3.9', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /grøft|kanal|ditch|minor watercourse|tørrbekk|dike/i,
    geom: ['linje'],
    info: () => ({ iof: '3.5', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /bekk|elv\b|stream|river|watercourse|bäck|å\b/i,
    geom: ['linje'],
    info: () => ({ iof: '3.4', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /pytt|tjern|dam\b|pond|shallow.*water/i,
    geom: ['flate'],
    info: () => ({ iof: '3.2', rolle: 'flate', prioritet: 8 }),
  },
  {
    mønster: /vann|innsjø|sjø|lake|body of water|sjö|vatten/i,
    geom: ['flate'],
    info: () => ({ iof: '3.1', rolle: 'flate', prioritet: 7 }),
  },
  // Landformer.
  {
    mønster: /jordvoll|earth wall|jordvall/i,
    geom: ['linje'],
    info: () => ({ iof: '1.6', rolle: 'linje', prioritet: 8 }),
  },
  {
    mønster: /jordskråning|earth bank|skjæring|jordbrant/i,
    geom: ['linje'],
    info: () => ({ iof: '1.4', rolle: 'linje', prioritet: 8 }),
  },
  {
    mønster: /liten erosjon|fure|small erosion|small gully/i,
    geom: ['linje'],
    info: () => ({ iof: '1.8', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /erosjon|kløft|gully|ravin/i,
    geom: ['linje'],
    info: () => ({ iof: '1.7', rolle: 'linje', prioritet: 8, linjeKomb: true }),
  },
  {
    mønster: /grustak|sandtak|steinbrudd|quarry|gravel pit/i,
    info: (g) => ({ iof: '1.5', rolle: g, prioritet: 7 }),
  },
  // Punktsymboler for kolle og grop. Grop (1.13) og hull (1.14) kommer bare
  // fra selve U- og V-symbolet; en høydekurve formet som en U er et søkk eller
  // en rygg, og det avgjøres av kurvene lenger ned, ikke av symbolnavnet.
  {
    // Minste lukkede kurve, tegnet som punkt: en liten kolle eller senkning.
    mønster: /(grop|senkning|depress).*minimum/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.12', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /kolle.*minimum/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.9', rolle: 'punkt', prioritet: 9 }),
  },
  {
    // Høydepunkt og avlangt høydepunkt (ISOM 2000: 112/113 i den norske malen,
    // «Avlång punkthöjd»; ISOM 2017: 109/110). Navnene er ofte skadet i gamle
    // OCAD-filer («Avl?ng punkth?jd»), så mønsteret er romslig.
    mønster:
      /h.{0,2}ydepunkt|punkth|småkolle|small (elongated )?knoll|elongated|avl.{0,2}ng|collinetta/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.10', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /kolle|knoll|haug\b|kulle/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.10', rolle: 'punkt', prioritet: 9 }),
  },
  {
    // V-symbolet: hull, spissgrop, gravd grop, vannfylt grop.
    mønster: /hull\b|pit\b|pit or hole|spissgrop|gravd grop|gr.{0,2}vd grop|vannfylt|gruve|sjak/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.14', rolle: 'punkt', prioritet: 9 }),
  },
  {
    // U-symbolet.
    mønster: /grop|small depression|liten senkning|fordypning/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.13', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /bruddfelt|ujevnt terreng|broken ground|gropig/i,
    geom: ['flate'],
    info: () => ({ iof: '1.15', rolle: 'flate', prioritet: 7 }),
  },
  {
    mønster: /maurtue|termite|myrstack/i,
    geom: ['punkt'],
    info: () => ({ iof: '1.16', rolle: 'punkt', prioritet: 9 }),
  },
  // Vegetasjon.
  {
    mønster: /vegetasjonsgrense|dyrkingsgrense|vegetation boundary|cultivation boundary|beståndsgräns/i,
    geom: ['linje'],
    info: () => ({ iof: '4.7', rolle: 'linje', prioritet: 7, linjeKomb: true }),
  },
  {
    mønster: /stubbe|rotvelt|root stock|stump|rotvälta/i,
    geom: ['punkt'],
    info: () => ({ iof: '4.10', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /tydelig tre|enkelt tre|stort tre|busk|prominent.*tree|bush|träd/i,
    geom: ['punkt'],
    info: () => ({ iof: '4.9', rolle: 'punkt', prioritet: 9 }),
  },
  {
    mønster: /halvåpen|spredte trær|scattered trees|rough open|hogstfelt/i,
    geom: ['flate'],
    info: () => ({ iof: '4.2', rolle: 'flate', prioritet: 6 }),
  },
  {
    mønster: /åpen.*sand|sandmark|open sandy|sand\b/i,
    geom: ['flate'],
    info: () => ({ iof: '4.1', utseende: '8.8', rolle: 'flate', prioritet: 6 }),
  },
  {
    mønster: /åpent|open land|dyrket|cultivated|eng\b|gress|plen|öppen/i,
    geom: ['flate'],
    info: () => ({ iof: '4.1', rolle: 'flate', prioritet: 6 }),
  },
  {
    mønster: /tett skog|tett vegetasjon|grønn|fight|walk|slow running|undergrowth|tät\b|tett\b|kratt/i,
    geom: ['flate'],
    info: () => ({ iof: '4.5', rolle: 'flate', prioritet: 6 }),
  },
  // Spesielle detaljer.
  {
    mønster: /spesiell|prominent.*feature|special/i,
    geom: ['punkt'],
    info: () => ({ iof: '6.1', rolle: 'punkt', prioritet: 8 }),
  },
]

/** Fallback-tabell etter ISOM 2017-2 / ISSprOM 2019-2 hovednummer. */
function isom2017Info(major: number, minor: number, g: GeomArt): KartSymbolInfo | null {
  switch (major) {
    // Landformer
    case 101:
      if (minor === 1 || minor === 100) return { iof: '', rolle: 'skraningstagg', prioritet: 1 }
      return g === 'linje' ? { iof: '', rolle: 'kurve', prioritet: 5 } : null
    case 102:
    case 103:
      return g === 'linje' ? { iof: '', rolle: 'kurve', prioritet: 5 } : null
    case 104:
      return g === 'linje' ? { iof: '1.4', rolle: 'linje', prioritet: 8 } : null
    case 105:
    case 106:
      return g === 'linje' ? { iof: '1.6', rolle: 'linje', prioritet: 8 } : null
    case 107:
      return g === 'linje' ? { iof: '1.7', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 108:
      return g === 'linje' ? { iof: '1.8', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 109:
    case 110:
      return g === 'punkt' ? { iof: '1.10', rolle: 'punkt', prioritet: 9 } : null
    case 111:
      return g === 'punkt' ? { iof: '1.13', rolle: 'punkt', prioritet: 9 } : null
    case 112:
      return g === 'punkt' ? { iof: '1.14', rolle: 'punkt', prioritet: 9 } : null
    case 113:
    case 114:
      return g === 'flate' ? { iof: '1.15', rolle: 'flate', prioritet: 7 } : null
    case 115:
      return g === 'punkt' ? { iof: '6.1', rolle: 'punkt', prioritet: 8 } : null

    // Stein og berg
    case 201:
    case 202:
      return g === 'linje' ? { iof: '2.1', rolle: 'linje', prioritet: 9 } : null
    case 203:
      return g === 'punkt' ? { iof: '2.3', rolle: 'punkt', prioritet: 9 } : null
    case 204:
    case 205:
    case 206:
      return { iof: '2.4', rolle: g, prioritet: 9 }
    case 207:
      return g === 'punkt' ? { iof: '2.6', rolle: 'punkt', prioritet: 9 } : null
    case 208:
    case 209:
      return g === 'flate' ? { iof: '2.5', rolle: 'flate', prioritet: 7 } : null
    case 210:
    case 211:
    case 212:
      return g === 'flate' ? { iof: '2.7', rolle: 'flate', prioritet: 6 } : null
    case 213:
      return g === 'flate' ? { iof: '4.1', utseende: '8.8', rolle: 'flate', prioritet: 6 } : null
    case 214:
      return g === 'flate' ? { iof: '2.8', rolle: 'flate', prioritet: 7 } : null
    case 215:
      return { iof: '2.10', rolle: g, prioritet: 8 }

    // Vann og myr
    case 301:
      return g === 'flate' ? { iof: '3.1', rolle: 'flate', prioritet: 7 } : null
    case 302:
      return g === 'flate' ? { iof: '3.2', rolle: 'flate', prioritet: 8 } : null
    case 303:
      return g === 'punkt' ? { iof: '3.3', rolle: 'punkt', prioritet: 9 } : null
    case 304:
    case 305:
      return g === 'linje' ? { iof: '3.4', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 306:
      return g === 'linje' ? { iof: '3.5', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 307:
    case 308:
    case 310:
      return g === 'flate' ? { iof: '3.7', rolle: 'flate', prioritet: 8 } : null
    case 309:
      return g === 'linje' ? { iof: '3.6', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 311:
      return g === 'punkt' ? { iof: '3.9', rolle: 'punkt', prioritet: 9 } : null
    case 312:
      return g === 'punkt' ? { iof: '3.10', rolle: 'punkt', prioritet: 9 } : null
    case 313:
      return g === 'punkt' ? { iof: '3.11', rolle: 'punkt', prioritet: 8 } : null

    // Vegetasjon
    case 401:
    case 403:
    case 412:
      return g === 'flate' ? { iof: '4.1', rolle: 'flate', prioritet: 6 } : null
    case 402:
    case 404:
    case 413:
    case 414:
      return g === 'flate' ? { iof: '4.2', rolle: 'flate', prioritet: 6 } : null
    case 405:
      return null // Hvit skog — bakgrunn
    case 406:
    case 407:
      return g === 'flate' ? { iof: '4.5', rolle: 'flate', prioritet: 5 } : null
    case 408:
    case 409:
    case 410:
      return g === 'flate' ? { iof: '4.5', rolle: 'flate', prioritet: 7 } : null
    case 415:
    case 416:
      return g === 'linje' ? { iof: '4.7', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 417:
    case 418:
      return g === 'punkt' ? { iof: '4.9', rolle: 'punkt', prioritet: 9 } : null
    case 419:
      return g === 'punkt' ? { iof: '4.10', rolle: 'punkt', prioritet: 9 } : null
    case 420:
      return g === 'flate' ? { iof: '5.23', rolle: 'flate', prioritet: 6 } : null

    // Menneskelaget
    case 501:
      return g === 'flate' ? { iof: '5.12', rolle: 'flate', prioritet: 5 } : null
    case 502:
    case 503:
    case 504:
      return g === 'linje' ? { iof: '5.1', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 505:
    case 506:
    case 507:
      return g === 'linje' ? { iof: '5.2', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 508:
      return g === 'linje' ? { iof: '5.3', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 509:
      return g === 'linje' ? { iof: '5.24', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 510:
    case 511:
      return g === 'linje' ? { iof: '5.5', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 512:
      return { iof: '5.4', rolle: g, prioritet: 9 }
    case 513:
    case 514:
    case 515:
      return g === 'linje' ? { iof: '5.8', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 516:
    case 517:
    case 518:
      return g === 'linje' ? { iof: '5.9', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 519:
      return g === 'punkt' ? { iof: '5.10', rolle: 'punkt', prioritet: 9 } : null
    case 520:
      return g === 'flate' ? { iof: '5.23', rolle: 'flate', prioritet: 6 } : null
    case 521:
    case 522:
      return g === 'flate' ? { iof: '5.11', rolle: 'flate', prioritet: 8 } : null
    case 523:
      return { iof: '5.13', rolle: g, prioritet: 9 }
    case 524:
      return g === 'punkt' ? { iof: '5.15', rolle: 'punkt', prioritet: 9 } : null
    case 525:
      return g === 'punkt' ? { iof: '5.16', rolle: 'punkt', prioritet: 9 } : null
    case 526:
      return g === 'punkt' ? { iof: '5.17', rolle: 'punkt', prioritet: 9 } : null
    case 527:
      return g === 'punkt' ? { iof: '5.18', rolle: 'punkt', prioritet: 9 } : null
    case 528:
    case 529:
      return g === 'linje' ? { iof: '5.14', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 530:
      return g === 'punkt' ? { iof: '6.2', rolle: 'punkt', prioritet: 8 } : null
    case 531:
      return g === 'punkt' ? { iof: '6.1', rolle: 'punkt', prioritet: 8 } : null
    case 532:
      return { iof: '5.22', rolle: g, prioritet: 8 }
    default:
      return null
  }
}

/** Fallback-tabell etter ISOM 2000 for nummer som endret seg i 2017. */
function isom2000Info(major: number, minor: number, g: GeomArt): KartSymbolInfo | null {
  switch (major) {
    case 104:
      return g === 'linje' ? { iof: '', rolle: 'skraningstagg', prioritet: 1 } : null
    case 106:
      return g === 'linje' ? { iof: '1.4', rolle: 'linje', prioritet: 8 } : null
    case 107:
    case 108:
      return g === 'linje' ? { iof: '1.6', rolle: 'linje', prioritet: 8 } : null
    case 109:
      return g === 'linje' ? { iof: '1.7', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 110:
      return g === 'linje' ? { iof: '1.8', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 111:
    case 112:
      return g === 'punkt' ? { iof: '1.10', rolle: 'punkt', prioritet: 9 } : null
    case 113:
      return g === 'punkt' ? { iof: '1.13', rolle: 'punkt', prioritet: 9 } : null
    case 114:
      return g === 'punkt' ? { iof: '1.14', rolle: 'punkt', prioritet: 9 } : null
    case 115:
      return g === 'flate' ? { iof: '1.15', rolle: 'flate', prioritet: 7 } : null
    case 116:
      return g === 'punkt' ? { iof: '6.1', rolle: 'punkt', prioritet: 8 } : null
    case 203:
      return g === 'linje' ? { iof: '2.1', rolle: 'linje', prioritet: 9 } : null
    case 204:
      return g === 'punkt' ? { iof: '1.14', rolle: 'punkt', prioritet: 9 } : null
    case 205:
      return g === 'punkt' ? { iof: '2.3', rolle: 'punkt', prioritet: 9 } : null
    case 206:
    case 207:
      return g === 'punkt' ? { iof: '2.4', rolle: 'punkt', prioritet: 9 } : null
    case 208:
      return g === 'flate' ? { iof: '2.5', rolle: 'flate', prioritet: 7 } : null
    case 209:
      return g === 'punkt' ? { iof: '2.6', rolle: 'punkt', prioritet: 9 } : null
    case 211:
      return g === 'flate' ? { iof: '4.1', utseende: '8.8', rolle: 'flate', prioritet: 6 } : null
    case 212:
      return g === 'flate' ? { iof: '2.8', rolle: 'flate', prioritet: 7 } : null
    case 213:
      return { iof: '1.5', rolle: g, prioritet: 7 }
    case 418:
      return g === 'punkt' ? { iof: '4.9', rolle: 'punkt', prioritet: 9 } : null
    case 419:
      return g === 'punkt' ? { iof: '4.10', rolle: 'punkt', prioritet: 9 } : null
    case 515:
      return g === 'linje' ? { iof: '5.24', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 516:
    case 517:
      return g === 'linje' ? { iof: '5.5', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 518:
      return { iof: '5.7', rolle: g, prioritet: 9 }
    case 519:
    case 520:
    case 521:
      return g === 'linje' ? { iof: '5.8', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 522:
    case 523:
    case 524:
      return g === 'linje' ? { iof: '5.9', rolle: 'linje', prioritet: 8, linjeKomb: true } : null
    case 525:
      return g === 'punkt' ? { iof: '5.10', rolle: 'punkt', prioritet: 9 } : null
    case 526:
      return g === 'flate' ? { iof: '5.11', rolle: 'flate', prioritet: 8 } : null
    case 528:
      return g === 'flate' ? { iof: '5.23', rolle: 'flate', prioritet: 6 } : null
    case 529:
      return g === 'flate' ? { iof: '5.12', rolle: 'flate', prioritet: 5 } : null
    case 530:
      return { iof: '5.13', rolle: g, prioritet: 9 }
    case 533:
    case 534:
      return g === 'linje' ? { iof: '5.14', rolle: 'linje', prioritet: 7, linjeKomb: true } : null
    case 535:
      return g === 'punkt' ? { iof: '5.15', rolle: 'punkt', prioritet: 9 } : null
    case 536:
      return g === 'punkt' ? { iof: '5.16', rolle: 'punkt', prioritet: 9 } : null
    case 537:
      return g === 'punkt' ? { iof: '5.17', rolle: 'punkt', prioritet: 9 } : null
    case 538:
      return g === 'punkt' ? { iof: '5.18', rolle: 'punkt', prioritet: 9 } : null
    case 539:
      return g === 'punkt' ? { iof: '6.2', rolle: 'punkt', prioritet: 8 } : null
    case 540:
      return g === 'punkt' ? { iof: '6.1', rolle: 'punkt', prioritet: 8 } : null
    default:
      return isom2017Info(major, minor, g)
  }
}

/** Oversetter ett OCAD-symbol til en kartdetalj, eller null hvis det skal hoppes over. */
export function klassifiserSymbol(
  symbol: IndeksSymbol,
  gammelNorm = false,
): KartSymbolInfo | null {
  // Tekniske symboler (6xx) og løypepåtrykk (7xx+) er ikke terrengdetaljer.
  if (symbol.symNum >= 600000 || symbol.symNum < 100000) return null
  const g = geomArtFra(symbol.type)
  if (!g) return null

  const major = Math.floor(symbol.symNum / 1000)
  const minor = symbol.symNum % 1000
  if (major === 405) return null

  const navn = (symbol.description ?? '').trim()
  if (navn) {
    // Lukkede senkningskurver kan hete «Senkningskurve» / «Depression contour».
    if (
      g === 'linje' &&
      /(senkning|depress|sänka|grop)/i.test(navn) &&
      /(kurv|contour)/i.test(navn)
    ) {
      return { iof: '', rolle: 'senkningkurve', prioritet: 6 }
    }
    // Steinete grunn (og prikkene den tegnes med, «Steinet grunn,
    // enkeltsymbol») er ingen stein: navnet må ikke falle gjennom til /stein/.
    if (/steinet grunn|steingrunn|steinete|stony ground|stenig/i.test(navn)) {
      return g === 'flate' ? { iof: '2.7', rolle: 'flate', prioritet: 6 } : null
    }
    for (const regel of NAVNE_REGLER) {
      if (regel.geom && !regel.geom.includes(g)) continue
      if (regel.mønster.test(navn)) return regel.info(g)
    }
  }

  return gammelNorm ? isom2000Info(major, minor, g) : isom2017Info(major, minor, g)
}

// ---------------------------------------------------------------------------
// Bygging av romlig indeks
// ---------------------------------------------------------------------------

/** Forenklingstoleranse for linjer/flater i indeksen, i kartmillimeter. */
const INDEKS_TOLERANSE_MM = 0.12
/** Størrelse på rutene i det romlige rutenettet, i kartmillimeter. */
const CELLE_MM = 15
/** Største antall ruter ett objekt legges inn i før det flyttes til `storeObj`. */
const MAKS_CELLER_PER_OBJEKT = 25

/** Iterativ Ramer–Douglas–Peucker på en punktrekke i kartmillimeter. */
function forenklePunkter(pts: Punkt[], tolMm: number): Punkt[] {
  const n = pts.length
  if (n <= 2) return pts
  const tolSq = tolMm * tolMm
  const behold = new Uint8Array(n)
  behold[0] = 1
  behold[n - 1] = 1

  const stakk: number[] = [0, n - 1]
  while (stakk.length > 0) {
    const slutt = stakk.pop()!
    const start = stakk.pop()!
    const a = pts[start]!
    const b = pts[slutt]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lenSq = dx * dx + dy * dy

    let maksSq = -1
    let maksIdx = -1
    for (let i = start + 1; i < slutt; i++) {
      const p = pts[i]!
      let dSq: number
      if (lenSq === 0) {
        dSq = (p.x - a.x) ** 2 + (p.y - a.y) ** 2
      } else {
        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
        if (t < 0) t = 0
        else if (t > 1) t = 1
        dSq = (p.x - (a.x + t * dx)) ** 2 + (p.y - (a.y + t * dy)) ** 2
      }
      if (dSq > maksSq) {
        maksSq = dSq
        maksIdx = i
      }
    }
    if (maksSq > tolSq && maksIdx > start) {
      behold[maksIdx] = 1
      if (maksIdx - start > 1) stakk.push(start, maksIdx)
      if (slutt - maksIdx > 1) stakk.push(maksIdx, slutt)
    }
  }

  const ut: Punkt[] = []
  for (let i = 0; i < n; i++) {
    if (behold[i]) ut.push(pts[i]!)
  }
  return ut
}

function forenkleRing(ring: Punkt[], tolMm: number): Punkt[] {
  if (ring.length <= 3) return ring
  const lukket =
    ring[0]!.x === ring[ring.length - 1]!.x && ring[0]!.y === ring[ring.length - 1]!.y
  const åpen = lukket ? ring.slice(0, -1) : ring
  if (åpen.length <= 3) return åpen
  const f = forenklePunkter(åpen, tolMm)
  return f.length >= 3 ? f : åpen
}

function boksFor(pts: Punkt[]): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of pts) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return [minX, minY, maxX, maxY]
}

/**
 * Bygger en kompakt romlig indeks fra rå OCAD-objekter og symboltabell.
 * Returnerer `undefined` hvis kartet ikke har noen gjenkjennelige detaljer.
 */
export function byggKartindeks(
  objects: IndeksObjekt[],
  symbols: IndeksSymbol[],
): Kartindeks | undefined {
  const gammelNorm = erIsom2000(symbols)
  const symListe: KartSymbolInfo[] = []
  const perSymNum = new Map<number, number>()

  const leggSymbol = (info: KartSymbolInfo): number => {
    const idx = symListe.length
    symListe.push(info)
    return idx
  }

  for (const s of symbols) {
    const info = klassifiserSymbol(s, gammelNorm)
    if (info) perSymNum.set(s.symNum, leggSymbol(info))
  }

  // Egen symbolpost for «fast mark i myr» (3.8), utledet fra små hull i myrer.
  let fastMarkSymIdx = -1
  const fastMarkIdx = (): number => {
    if (fastMarkSymIdx < 0) {
      fastMarkSymIdx = leggSymbol({ iof: '3.8', rolle: 'flate', prioritet: 8 })
    }
    return fastMarkSymIdx
  }

  const koordListe: number[] = []
  const startListe: number[] = []
  const antallListe: number[] = []
  const symIdxListe: number[] = []
  const hullListe: number[] = []
  const bboxListe: number[] = []
  /** Hvilke poster som er hovedobjekter (ikke rene hullringer) og skal inn i rutenettet. */
  const hovedIndekser: number[] = []

  const leggPost = (
    pts: Punkt[],
    sIdx: number,
    antallHull: number,
    iRutenett: boolean,
  ): number => {
    const begrensede = pts.length > 65535 ? pts.slice(0, 65535) : pts
    const idx = startListe.length
    startListe.push(koordListe.length)
    antallListe.push(begrensede.length)
    symIdxListe.push(sIdx)
    hullListe.push(antallHull)
    for (const p of begrensede) koordListe.push(p.x, p.y)
    const b = boksFor(begrensede)
    bboxListe.push(b[0], b[1], b[2], b[3])
    if (iRutenett) hovedIndekser.push(idx)
    return idx
  }

  for (const o of objects) {
    const harRinger = Boolean(o.ringer && o.ringer.length > 0)
    const harKoord = Boolean(o.coordinates && o.coordinates.length > 0)
    if (!harRinger && !harKoord) continue
    const sIdx = perSymNum.get(o.sym)
    if (sIdx === undefined) continue
    const info = symListe[sIdx]!

    if (info.rolle === 'punkt') {
      if (harRinger) {
        const p = o.ringer![0]?.[0]
        if (p) leggPost([p], sIdx, 0, true)
      } else {
        const c = o.coordinates![0]!
        leggPost([{ x: c[0]! / 100, y: c[1]! / 100 }], sIdx, 0, true)
      }
      continue
    }

    const ringer = harRinger ? o.ringer! : ocadRinger(o.coordinates!, 100)
    if (ringer.length === 0) continue

    if (info.rolle === 'flate') {
      const ytre = forenkleRing(ringer[0]!, INDEKS_TOLERANSE_MM)
      if (ytre.length < 3) continue
      const hullRinger: Punkt[][] = []
      for (let h = 1; h < ringer.length; h++) {
        const hr = forenkleRing(ringer[h]!, INDEKS_TOLERANSE_MM)
        if (hr.length >= 3) hullRinger.push(hr)
      }
      const antallHull = Math.min(255, hullRinger.length)
      leggPost(ytre, sIdx, antallHull, true)
      for (let h = 0; h < antallHull; h++) {
        leggPost(hullRinger[h]!, sIdx, 0, false)
      }
      // Et lite hull inne i en myr er fast mark i myr (IOF 3.8).
      if (info.iof === '3.7') {
        for (const hr of hullRinger) {
          const [minX, minY, maxX, maxY] = boksFor(hr)
          if (maxX - minX <= 12 && maxY - minY <= 12) {
            leggPost(hr, fastMarkIdx(), 0, true)
          }
        }
      }
      continue
    }

    // Linje, kurve, senkningskurve eller skråningstagg.
    const tol = info.rolle === 'skraningstagg' ? 0.02 : INDEKS_TOLERANSE_MM
    for (const del of ringer) {
      const pts = forenklePunkter(del, tol)
      if (pts.length >= 2) leggPost(pts, sIdx, 0, true)
    }
  }

  if (hovedIndekser.length === 0) return undefined

  let extMinX = Infinity
  let extMinY = Infinity
  let extMaxX = -Infinity
  let extMaxY = -Infinity
  for (const idx of hovedIndekser) {
    const off = idx * 4
    if (bboxListe[off]! < extMinX) extMinX = bboxListe[off]!
    if (bboxListe[off + 1]! < extMinY) extMinY = bboxListe[off + 1]!
    if (bboxListe[off + 2]! > extMaxX) extMaxX = bboxListe[off + 2]!
    if (bboxListe[off + 3]! > extMaxY) extMaxY = bboxListe[off + 3]!
  }

  const kolonner = Math.max(1, Math.min(512, Math.ceil((extMaxX - extMinX) / CELLE_MM) + 1))
  const rader = Math.max(1, Math.min(512, Math.ceil((extMaxY - extMinY) / CELLE_MM) + 1))
  const celleMm = Math.max(
    CELLE_MM,
    (extMaxX - extMinX) / Math.max(1, kolonner - 1),
    (extMaxY - extMinY) / Math.max(1, rader - 1),
  )

  const antallCeller = kolonner * rader
  const teller = new Uint32Array(antallCeller)
  const storeObjListe: number[] = []
  const vanlig: number[] = []

  const clampX = (x: number) => Math.max(0, Math.min(kolonner - 1, Math.floor((x - extMinX) / celleMm)))
  const clampY = (y: number) => Math.max(0, Math.min(rader - 1, Math.floor((y - extMinY) / celleMm)))

  for (const idx of hovedIndekser) {
    const off = idx * 4
    const gx0 = clampX(bboxListe[off]!)
    const gy0 = clampY(bboxListe[off + 1]!)
    const gx1 = clampX(bboxListe[off + 2]!)
    const gy1 = clampY(bboxListe[off + 3]!)
    const spenn = (gx1 - gx0 + 1) * (gy1 - gy0 + 1)
    if (spenn > MAKS_CELLER_PER_OBJEKT) {
      storeObjListe.push(idx)
    } else {
      vanlig.push(idx)
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          teller[gy * kolonner + gx]!++
        }
      }
    }
  }

  const celleStart = new Uint32Array(antallCeller + 1)
  for (let c = 0; c < antallCeller; c++) {
    celleStart[c + 1] = celleStart[c]! + teller[c]!
  }
  const celleObj = new Uint32Array(celleStart[antallCeller]!)
  const skriv = new Uint32Array(celleStart.subarray(0, antallCeller))

  for (const idx of vanlig) {
    const off = idx * 4
    const gx0 = clampX(bboxListe[off]!)
    const gy0 = clampY(bboxListe[off + 1]!)
    const gx1 = clampX(bboxListe[off + 2]!)
    const gy1 = clampY(bboxListe[off + 3]!)
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const c = gy * kolonner + gx
        celleObj[skriv[c]!++] = idx
      }
    }
  }

  return {
    symboler: symListe,
    koord: new Float32Array(koordListe),
    start: new Uint32Array(startListe),
    antall: new Uint16Array(antallListe),
    symIdx: new Uint16Array(symIdxListe),
    hull: new Uint8Array(hullListe),
    bbox: new Float32Array(bboxListe),
    celleMm,
    minX: extMinX,
    minY: extMinY,
    kolonner,
    rader,
    celleStart,
    celleObj,
    storeObj: new Uint32Array(storeObjListe),
    isom2000: gammelNorm,
  }
}

/** Returnerer alle underliggende ArrayBuffer-e for nullkopi-overføring fra Worker. */
export function indeksBuffere(indeks: Kartindeks): ArrayBuffer[] {
  const sett = new Set<ArrayBuffer>()
  const legg = (arr: ArrayBufferView) => {
    if (arr.byteLength > 0 && arr.buffer instanceof ArrayBuffer) sett.add(arr.buffer)
  }
  legg(indeks.koord)
  legg(indeks.start)
  legg(indeks.antall)
  legg(indeks.symIdx)
  legg(indeks.hull)
  legg(indeks.bbox)
  legg(indeks.celleStart)
  legg(indeks.celleObj)
  legg(indeks.storeObj)
  return [...sett]
}

// ---------------------------------------------------------------------------
// Geometriske hjelpere over indeksen
// ---------------------------------------------------------------------------

/** Himmelretningen fra (0, 0) mot (dx, dy) i kartkoordinater (+x øst, +y nord). */
export function retningFraVektor(dx: number, dy: number): Retning {
  const grader = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
  return RETNINGER[Math.round(grader / 45) % 8]!
}

/** Kolonne C-referanse for en himmelretning: 0.1 for rett, 0.2 for diagonal. */
function kolonneCRef(r: Retning): string {
  const rett = r === 'N' || r === 'E' || r === 'S' || r === 'W'
  return `${rett ? '0.1' : '0.2'}${r}`
}

/** Henter alle objektindekser hvis omsluttende boks overlapper søkesirkelen. */
export function hentNære(indeks: Kartindeks, x: number, y: number, radius: number): number[] {
  const qMinX = x - radius
  const qMinY = y - radius
  const qMaxX = x + radius
  const qMaxY = y + radius

  const gx0 = Math.max(0, Math.min(indeks.kolonner - 1, Math.floor((qMinX - indeks.minX) / indeks.celleMm)))
  const gy0 = Math.max(0, Math.min(indeks.rader - 1, Math.floor((qMinY - indeks.minY) / indeks.celleMm)))
  const gx1 = Math.max(0, Math.min(indeks.kolonner - 1, Math.floor((qMaxX - indeks.minX) / indeks.celleMm)))
  const gy1 = Math.max(0, Math.min(indeks.rader - 1, Math.floor((qMaxY - indeks.minY) / indeks.celleMm)))

  const sett = new Set<number>()
  const ut: number[] = []

  const prøv = (idx: number) => {
    if (sett.has(idx)) return
    sett.add(idx)
    const off = idx * 4
    if (
      indeks.bbox[off]! <= qMaxX &&
      indeks.bbox[off + 2]! >= qMinX &&
      indeks.bbox[off + 1]! <= qMaxY &&
      indeks.bbox[off + 3]! >= qMinY
    ) {
      ut.push(idx)
    }
  }

  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const c = gy * indeks.kolonner + gx
      const a = indeks.celleStart[c]!
      const b = indeks.celleStart[c + 1]!
      for (let k = a; k < b; k++) prøv(indeks.celleObj[k]!)
    }
  }
  for (let k = 0; k < indeks.storeObj.length; k++) prøv(indeks.storeObj[k]!)
  return ut
}

interface LinjeTreff {
  avstand: number
  px: number
  py: number
  segIdx: number
  t: number
  langs: number
  totalLengde: number
  lukket: boolean
}

/** Nærmeste punkt på en polylinje (åpen eller lukket) fra `(x, y)`. */
function nærmestePåLinje(
  indeks: Kartindeks,
  objIdx: number,
  x: number,
  y: number,
  tvingLukk = false,
): LinjeTreff | null {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  if (n < 2) return null
  const k = indeks.koord

  const x0 = k[s]!
  const y0 = k[s + 1]!
  const xLast = k[s + (n - 1) * 2]!
  const yLast = k[s + (n - 1) * 2 + 1]!
  const lukket = tvingLukk || Math.hypot(xLast - x0, yLast - y0) < 0.25

  const antSeg = tvingLukk && !(xLast === x0 && yLast === y0) ? n : n - 1
  let bestSq = Infinity
  let bestPx = x0
  let bestPy = y0
  let bestSeg = 0
  let bestT = 0
  let bestLangs = 0
  let akk = 0

  for (let i = 0; i < antSeg; i++) {
    const ax = k[s + i * 2]!
    const ay = k[s + i * 2 + 1]!
    const j = (i + 1) % n
    const bx = k[s + j * 2]!
    const by = k[s + j * 2 + 1]!
    const dx = bx - ax
    const dy = by - ay
    const lenSq = dx * dx + dy * dy
    const segLen = Math.sqrt(lenSq)
    let t = lenSq > 0 ? ((x - ax) * dx + (y - ay) * dy) / lenSq : 0
    if (t < 0) t = 0
    else if (t > 1) t = 1
    const px = ax + t * dx
    const py = ay + t * dy
    const dSq = (x - px) ** 2 + (y - py) ** 2
    if (dSq < bestSq) {
      bestSq = dSq
      bestPx = px
      bestPy = py
      bestSeg = i
      bestT = t
      bestLangs = akk + t * segLen
    }
    akk += segLen
  }

  return {
    avstand: Math.sqrt(bestSq),
    px: bestPx,
    py: bestPy,
    segIdx: bestSeg,
    t: bestT,
    langs: bestLangs,
    totalLengde: akk,
    lukket,
  }
}

/** Punkt i en bestemt avstand langs en polylinje (klemmet til [0, lengde]). */
function punktLangsObjekt(
  indeks: Kartindeks,
  objIdx: number,
  målLangs: number,
  lukket = false,
): Punkt {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  const k = indeks.koord
  const antSeg = lukket ? n : n - 1

  let akk = 0
  for (let i = 0; i < antSeg; i++) {
    const ax = k[s + i * 2]!
    const ay = k[s + i * 2 + 1]!
    const j = (i + 1) % n
    const bx = k[s + j * 2]!
    const by = k[s + j * 2 + 1]!
    const segLen = Math.hypot(bx - ax, by - ay)
    if (akk + segLen >= målLangs && segLen > 0) {
      const t = Math.max(0, Math.min(1, (målLangs - akk) / segLen))
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t }
    }
    akk += segLen
  }
  const siste = lukket ? 0 : n - 1
  return { x: k[s + siste * 2]!, y: k[s + siste * 2 + 1]! }
}

/** Punkt-i-polygon (strålekasting) for en ring (og eventuelle hullringer). */
function iRing(indeks: Kartindeks, objIdx: number, x: number, y: number): boolean {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  const k = indeks.koord
  let inne = false
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = k[s + i * 2 + 1]!
    const yj = k[s + j * 2 + 1]!
    if (yi > y !== yj > y) {
      const xi = k[s + i * 2]!
      const xj = k[s + j * 2]!
      const kryss = ((xj - xi) * (y - yi)) / (yj - yi) + xi
      if (x < kryss) inne = !inne
    }
  }
  return inne
}

function iFlate(indeks: Kartindeks, objIdx: number, x: number, y: number): boolean {
  let inne = iRing(indeks, objIdx, x, y)
  const antallHull = indeks.hull[objIdx]!
  for (let h = 1; h <= antallHull; h++) {
    if (iRing(indeks, objIdx + h, x, y)) inne = !inne
  }
  return inne
}

/** Areal med fortegn (positivt = mot klokka) og tyngdepunkt for en ring. */
function ringEgenskaper(
  indeks: Kartindeks,
  objIdx: number,
): { areal: number; cx: number; cy: number } {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  const k = indeks.koord
  let a2 = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const x0 = k[s + i * 2]!
    const y0 = k[s + i * 2 + 1]!
    const x1 = k[s + j * 2]!
    const y1 = k[s + j * 2 + 1]!
    const kryss = x0 * y1 - x1 * y0
    a2 += kryss
    cx += (x0 + x1) * kryss
    cy += (y0 + y1) * kryss
  }
  if (Math.abs(a2) < 1e-6) {
    let sx = 0
    let sy = 0
    for (let i = 0; i < n; i++) {
      sx += k[s + i * 2]!
      sy += k[s + i * 2 + 1]!
    }
    return { areal: 0, cx: sx / Math.max(1, n), cy: sy / Math.max(1, n) }
  }
  return { areal: a2 / 2, cx: cx / (3 * a2), cy: cy / (3 * a2) }
}

/**
 * Skjæring eller nærmeste møte mellom to linjestykker nær et punkt.
 * Returnerer skjæringspunktet og om linjene faktisk krysser hverandre.
 */
function finnLinjeMøte(
  indeks: Kartindeks,
  aIdx: number,
  bIdx: number,
  p: Punkt,
  maksRadius: number,
): { punkt: Punkt; avstandFraP: number; krysser: boolean; vinkelGrader: number } | null {
  const sa = indeks.start[aIdx]!
  const na = indeks.antall[aIdx]!
  const sb = indeks.start[bIdx]!
  const nb = indeks.antall[bIdx]!
  const k = indeks.koord
  const r2 = (maksRadius + 1.5) ** 2

  let best: { punkt: Punkt; avstandFraP: number; krysser: boolean; vinkelGrader: number } | null =
    null
  let bestDistMellom = Infinity

  for (let i = 0; i < na - 1; i++) {
    const ax1 = k[sa + i * 2]!
    const ay1 = k[sa + i * 2 + 1]!
    const ax2 = k[sa + (i + 1) * 2]!
    const ay2 = k[sa + (i + 1) * 2 + 1]!
    // Grovfiltrering: hopp over segmenter langt unna p.
    const amx = (ax1 + ax2) / 2 - p.x
    const amy = (ay1 + ay2) / 2 - p.y
    const aLen = Math.hypot(ax2 - ax1, ay2 - ay1)
    if (aLen === 0 || amx * amx + amy * amy > (aLen / 2 + maksRadius + 1.5) ** 2) continue

    for (let j = 0; j < nb - 1; j++) {
      const bx1 = k[sb + j * 2]!
      const by1 = k[sb + j * 2 + 1]!
      const bx2 = k[sb + (j + 1) * 2]!
      const by2 = k[sb + (j + 1) * 2 + 1]!
      const bLen = Math.hypot(bx2 - bx1, by2 - by1)
      if (bLen === 0) continue
      const bmx = (bx1 + bx2) / 2 - p.x
      const bmy = (by1 + by2) / 2 - p.y
      if (bmx * bmx + bmy * bmy > (bLen / 2 + maksRadius + 1.5) ** 2) continue

      const adx = ax2 - ax1
      const ady = ay2 - ay1
      const bdx = bx2 - bx1
      const bdy = by2 - by1
      const denom = adx * bdy - ady * bdx
      const cos = Math.abs((adx * bdx + ady * bdy) / (aLen * bLen))
      const vinkel = (Math.acos(Math.min(1, cos)) * 180) / Math.PI

      // Ekte skjæring mellom segmentene.
      if (Math.abs(denom) > 1e-9) {
        const t = ((bx1 - ax1) * bdy - (by1 - ay1) * bdx) / denom
        const u = ((bx1 - ax1) * ady - (by1 - ay1) * adx) / denom
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
          const ix = ax1 + t * adx
          const iy = ay1 + t * ady
          const dp = Math.hypot(ix - p.x, iy - p.y)
          if (dp <= maksRadius && (!best || dp < best.avstandFraP)) {
            bestDistMellom = 0
            best = {
              punkt: { x: ix, y: iy },
              avstandFraP: dp,
              krysser: true,
              vinkelGrader: vinkel,
            }
          }
          continue
        }
      }

      // Hvis de ikke krysser eksakt: sjekk nærmeste avstand mellom endepunkt og segment
      // (f.eks. når tegneren stoppet en sti 0,2 mm før hovedstien).
      if (bestDistMellom === 0) continue
      const par: [number, number, number, number, number, number][] = [
        [ax1, ay1, bx1, by1, bx2, by2],
        [ax2, ay2, bx1, by1, bx2, by2],
        [bx1, by1, ax1, ay1, ax2, ay2],
        [bx2, by2, ax1, ay1, ax2, ay2],
      ]
      for (const [qx, qy, sx1, sy1, sx2, sy2] of par) {
        if ((qx - p.x) ** 2 + (qy - p.y) ** 2 > r2) continue
        const sdx = sx2 - sx1
        const sdy = sy2 - sy1
        const sl2 = sdx * sdx + sdy * sdy
        const f = sl2 > 0 ? Math.max(0, Math.min(1, ((qx - sx1) * sdx + (qy - sy1) * sdy) / sl2)) : 0
        const px = sx1 + f * sdx
        const py = sy1 + f * sdy
        const dMellom = Math.hypot(qx - px, qy - py)
        if (dMellom <= 0.65 && dMellom < bestDistMellom) {
          const mx = (qx + px) / 2
          const my = (qy + py) / 2
          const dp = Math.hypot(mx - p.x, my - p.y)
          if (dp <= maksRadius) {
            bestDistMellom = dMellom
            best = {
              punkt: { x: mx, y: my },
              avstandFraP: dp,
              krysser: false,
              vinkelGrader: vinkel,
            }
          }
        }
      }
    }
  }
  return best
}

// ---------------------------------------------------------------------------
// Forslagsmotoren
// ---------------------------------------------------------------------------

/** Normaliserer og sorterer en postbeskrivelsesrad på kolonne A–H. */
function sorterRad(entries: DescriptionEntry[]): DescriptionEntry[] {
  return [...entries].sort((a, b) => a.box.localeCompare(b.box))
}

/** Stabil nøkkel for å fjerne duplikate forslag. */
export function beskrivelseNøkkel(entries: DescriptionEntry[]): string {
  return sorterRad(entries)
    .map((e) => `${e.box}:${e.ref}:${e.text ?? ''}`)
    .join('|')
}

/** Om to postbeskrivelser sier nøyaktig det samme. */
export function erLikBeskrivelse(a: DescriptionEntry[], b: DescriptionEntry[]): boolean {
  return beskrivelseNøkkel(a) === beskrivelseNøkkel(b)
}

/** Radien til postringen i kartmillimeter når kalleren ikke oppgir den (ISOM: 5 mm ring). */
export const STANDARD_RINGRADIUS_MM = 2.5

/** Et stup eller en skrent som ikke er lengre enn dette, er lite, og får «ved foten» (12.11). */
const LITE_STUP_MM = 5

/** Hvor nær enden (andel av lengden) sentrum må stå for at stupet får «enden» (12.7). */
const STUPENDE_ANDEL = 0.2

export interface Forslagsvalg {
  /** Radien til postringen i kartmillimeter; kolonne C ser bare på like detaljer inne i ringen. */
  ringRadius?: number
}

/**
 * Foreslår 0–`maks` (standard 3) postbeskrivelser for et punkt `(x, y)` i
 * kartmillimeter ut fra kartdetaljene i indeksen.
 */
export function foreslaBeskrivelse(
  indeks: Kartindeks | undefined,
  p: Punkt,
  maks = 3,
  valg: Forslagsvalg = {},
): BeskrivelsesForslag[] {
  if (!indeks) return []
  const ringRadius = valg.ringRadius ?? STANDARD_RINGRADIUS_MM

  const søkRadius = 3.2
  const nære = hentNære(indeks, p.x, p.y, søkRadius)
  if (nære.length === 0) return []

  const kandidater: BeskrivelsesForslag[] = []
  const legg = (entries: DescriptionEntry[], poeng: number) => {
    if (entries.length === 0 || !(poeng > 0)) return
    kandidater.push({ entries: sorterRad(entries), poeng })
  }

  // Del de nære objektene etter rolle.
  const punkter: { idx: number; info: KartSymbolInfo; x: number; y: number; dist: number }[] = []
  const linjer: { idx: number; info: KartSymbolInfo; treff: LinjeTreff }[] = []
  const flater: { idx: number; info: KartSymbolInfo }[] = []
  const kurver: { idx: number; info: KartSymbolInfo; treff: LinjeTreff }[] = []
  const tagger: { idx: number; x0: number; y0: number; x1: number; y1: number }[] = []

  for (const idx of nære) {
    const info = indeks.symboler[indeks.symIdx[idx]!]!
    if (info.rolle === 'punkt') {
      const s = indeks.start[idx]!
      const px = indeks.koord[s]!
      const py = indeks.koord[s + 1]!
      const dist = Math.hypot(p.x - px, p.y - py)
      if (dist <= Math.max(3.0, ringRadius)) punkter.push({ idx, info, x: px, y: py, dist })
    } else if (info.rolle === 'linje') {
      const treff = nærmestePåLinje(indeks, idx, p.x, p.y, false)
      if (treff && treff.avstand <= 1.6) linjer.push({ idx, info, treff })
    } else if (info.rolle === 'flate') {
      flater.push({ idx, info })
    } else if (info.rolle === 'kurve' || info.rolle === 'senkningkurve') {
      const treff = nærmestePåLinje(indeks, idx, p.x, p.y, false)
      if (treff && treff.avstand <= 2.8) kurver.push({ idx, info, treff })
    } else if (info.rolle === 'skraningstagg') {
      const s = indeks.start[idx]!
      const n = indeks.antall[idx]!
      if (n >= 2) {
        tagger.push({
          idx,
          x0: indeks.koord[s]!,
          y0: indeks.koord[s + 1]!,
          x1: indeks.koord[s + (n - 1) * 2]!,
          y1: indeks.koord[s + (n - 1) * 2 + 1]!,
        })
      }
    }
  }

  // --- 1. Punktdetaljer ----------------------------------------------------
  punkter.sort((a, b) => a.dist - b.dist)
  for (const pt of punkter) {
    if (pt.dist > 1.8) break
    const basis = 80 + pt.info.prioritet * 2.5 - pt.dist * 22
    const likeNaboer = punkter.filter(
      (q) =>
        q.idx !== pt.idx &&
        q.info.iof === pt.info.iof &&
        Math.hypot(q.x - pt.x, q.y - pt.y) >= 0.3 &&
        Math.hypot(q.x - pt.x, q.y - pt.y) <= 3.2,
    )

    // «Mellom to like» (12.14) når posten står midt imellom to like punktobjekter.
    for (const nabo of likeNaboer) {
      const ab = Math.hypot(nabo.x - pt.x, nabo.y - pt.y)
      if (ab < 0.6 || ab > 3.6) continue
      const mx = (pt.x + nabo.x) / 2
      const my = (pt.y + nabo.y) / 2
      const dMidt = Math.hypot(p.x - mx, p.y - my)
      if (dMidt <= Math.min(0.6, ab * 0.35) && pt.dist >= 0.35 && nabo.dist >= 0.35) {
        legg(
          [
            { box: 'D', ref: pt.info.iof },
            { box: 'E', ref: pt.info.iof },
            { box: 'G', ref: '12.14' },
          ],
          88 + pt.info.prioritet * 2 - dMidt * 18,
        )
      }
    }

    const rad: DescriptionEntry[] = [{ box: 'D', ref: pt.info.iof }]
    if (pt.info.utseende) rad.push({ box: 'E', ref: pt.info.utseende })

    // Kolonne C: retning i forhold til nærmeste like nabo innenfor postringen.
    // En lik detalj utenfor ringen gjør ikke posten tvetydig.
    const iRingen = likeNaboer.filter((q) => q.dist <= ringRadius)
    if (iRingen.length > 0 && pt.dist <= 1.2) {
      const nærmestNabo = iRingen.reduce((a, b) =>
        Math.hypot(a.x - pt.x, a.y - pt.y) < Math.hypot(b.x - pt.x, b.y - pt.y) ? a : b,
      )
      const dirC = retningFraVektor(pt.x - nærmestNabo.x, pt.y - nærmestNabo.y)
      rad.push({ box: 'C', ref: kolonneCRef(dirC) })
    }

    // Kolonne G: «siden» (12.1) hvis posten er tydelig forskjøvet fra punktet.
    if (pt.dist >= 0.4 && pt.dist <= 1.5) {
      const dirG = retningFraVektor(p.x - pt.x, p.y - pt.y)
      legg([...rad, { box: 'G', ref: `12.1${dirG}` }], basis + 2)
      legg(rad, basis - 3)
    } else {
      legg(rad, basis)
    }
  }

  // --- 2. Linjedetaljer: kryss, møte, sving, ende, enkel linje -------------
  linjer.sort((a, b) => a.treff.avstand - b.treff.avstand)
  const næreKombLinjer = linjer.filter((l) => l.info.linjeKomb && l.treff.avstand <= 1.35)

  // Hold styr på hvilke linjeobjekter som inngår i et kryss/møte rett ved p,
  // så vi ikke feilaktig foreslår «ende» på en sti som bare ender i en annen sti.
  const iKnutepunkt = new Set<number>()

  for (let i = 0; i < næreKombLinjer.length; i++) {
    for (let j = i + 1; j < næreKombLinjer.length; j++) {
      const a = næreKombLinjer[i]!
      const b = næreKombLinjer[j]!
      const møte = finnLinjeMøte(indeks, a.idx, b.idx, p, 1.35)
      if (!møte) continue

      // To parallelle linjer med nesten lik retning som bare tangerer, er ikke et kryss.
      if (møte.vinkelGrader < 18 && a.info.iof === b.info.iof) {
        // Unntak: en sti som splitter i en spiss Y — sjekk om en av dem slutter der.
        const aVed = nærmestePåLinje(indeks, a.idx, møte.punkt.x, møte.punkt.y)
        const bVed = nærmestePåLinje(indeks, b.idx, møte.punkt.x, møte.punkt.y)
        const aEnder = aVed ? Math.min(aVed.langs, aVed.totalLengde - aVed.langs) < 0.7 : false
        const bEnder = bVed ? Math.min(bVed.langs, bVed.totalLengde - bVed.langs) < 0.7 : false
        if (!aEnder && !bEnder) continue
      }

      iKnutepunkt.add(a.idx)
      iKnutepunkt.add(b.idx)

      const aVed = nærmestePåLinje(indeks, a.idx, møte.punkt.x, møte.punkt.y)
      const bVed = nærmestePåLinje(indeks, b.idx, møte.punkt.x, møte.punkt.y)
      const aEnder =
        aVed && !aVed.lukket ? Math.min(aVed.langs, aVed.totalLengde - aVed.langs) < 0.85 : false
      const bEnder =
        bVed && !bVed.lukket ? Math.min(bVed.langs, bVed.totalLengde - bVed.langs) < 0.85 : false

      // Sjekk hvor mange armer som går ut fra knutepunktet blant alle nære linjer.
      let armer = 0
      for (const l of [a, b]) {
        const lv = l === a ? aVed : bVed
        if (!lv) continue
        if (lv.lukket) {
          armer += 2
        } else {
          if (lv.langs >= 0.85) armer++
          if (lv.totalLengde - lv.langs >= 0.85) armer++
        }
      }
      // Tre eller flere linjeobjekter som alle møtes i samme punkt (vanlig i OCAD).
      const ekstraVedPunkt = næreKombLinjer.filter(
        (c) =>
          c.idx !== a.idx &&
          c.idx !== b.idx &&
          (nærmestePåLinje(indeks, c.idx, møte.punkt.x, møte.punkt.y)?.avstand ?? Infinity) <= 0.7,
      )
      for (const c of ekstraVedPunkt) {
        iKnutepunkt.add(c.idx)
        const cv = nærmestePåLinje(indeks, c.idx, møte.punkt.x, møte.punkt.y)
        if (!cv) continue
        if (cv.lukket) armer += 2
        else {
          if (cv.langs >= 0.85) armer++
          if (cv.totalLengde - cv.langs >= 0.85) armer++
        }
      }

      const erKryss = møte.krysser && !aEnder && !bEnder ? true : armer >= 4
      const kombRef = erKryss ? '10.1' : '10.2'

      // Velg rekkefølge D og E: den mest framträdende (eller laveste kode ved likhet) først.
      const [første, andre] =
        a.info.prioritet > b.info.prioritet ||
        (a.info.prioritet === b.info.prioritet && a.info.iof <= b.info.iof)
          ? [a.info, b.info]
          : [b.info, a.info]

      const poeng =
        93 + (første.prioritet + andre.prioritet) * 0.8 - møte.avstandFraP * 24
      legg(
        [
          { box: 'D', ref: første.iof },
          { box: 'E', ref: andre.iof },
          { box: 'F', ref: kombRef },
        ],
        poeng,
      )
    }
  }

  const nærmestePunkt = punkter.length > 0 ? punkter[0]!.dist : Infinity
  for (const l of linjer) {
    const { treff, info } = l
    if (treff.avstand > 1.4) continue
    const erStup = info.iof === '2.1' || info.iof === '1.4'
    // Står sentrum på stupet, og ingen punktdetalj er like nær, er det stupet
    // posten står på — ikke en kolle eller stein et stykke unna.
    const påStupet = erStup && treff.avstand <= 0.3 && nærmestePunkt > treff.avstand + 0.3
    const basis = 70 + info.prioritet * 2.2 - treff.avstand * 22 + (påStupet ? 15 : 0)

    // Ende (12.7) på åpen linje som ikke går inn i et kryss/møte. På et stup
    // må sentrum stå innenfor en femtedel av lengden fra enden.
    let påEnden = false
    if (!treff.lukket && treff.totalLengde >= 1.2 && !iKnutepunkt.has(l.idx)) {
      const grense = erStup ? Math.min(0.8, treff.totalLengde * STUPENDE_ANDEL) : 0.8
      const nærStart = treff.langs <= grense
      const nærSlutt = treff.totalLengde - treff.langs <= grense
      påEnden = nærStart || nærSlutt
      if (nærStart || nærSlutt) {
        const endeP = punktLangsObjekt(indeks, l.idx, nærStart ? 0 : treff.totalLengde)
        const steg = Math.min(1.8, treff.totalLengde * 0.6)
        const inneP = punktLangsObjekt(
          indeks,
          l.idx,
          nærStart ? steg : treff.totalLengde - steg,
        )
        const dir = retningFraVektor(endeP.x - inneP.x, endeP.y - inneP.y)
        legg(
          [
            { box: 'D', ref: info.iof },
            { box: 'G', ref: `12.7${dir}` },
          ],
          basis + 8,
        )
      }
    }

    // Sving (11.1) på linje som ikke står i ende eller knutepunkt.
    if (
      info.linjeKomb &&
      !iKnutepunkt.has(l.idx) &&
      treff.totalLengde >= 3.0 &&
      treff.langs >= 1.2 &&
      treff.totalLengde - treff.langs >= 1.2
    ) {
      const span = Math.min(2.2, treff.langs, treff.totalLengde - treff.langs)
      const før = punktLangsObjekt(indeks, l.idx, treff.langs - span)
      const etter = punktLangsObjekt(indeks, l.idx, treff.langs + span)
      const ix = treff.px - før.x
      const iy = treff.py - før.y
      const ox = etter.x - treff.px
      const oy = etter.y - treff.py
      const il = Math.hypot(ix, iy)
      const ol = Math.hypot(ox, oy)
      if (il > 0.3 && ol > 0.3) {
        const cos = Math.max(-1, Math.min(1, (ix * ox + iy * oy) / (il * ol)))
        const svingGrader = (Math.acos(cos) * 180) / Math.PI
        if (svingGrader >= 48 && svingGrader <= 165) {
          // Ytre spiss av svingen peker langs (inDir - outDir).
          const bx = ix / il - ox / ol
          const by = iy / il - oy / ol
          if (Math.hypot(bx, by) > 0.2) {
            const dir = retningFraVektor(bx, by)
            legg(
              [
                { box: 'D', ref: info.iof },
                { box: 'F', ref: `11.1${dir}` },
              ],
              basis + 7,
            )
          }
        }
      }
    }

    // Stup / jordskråning: et lite stup får «ved foten» (12.11) når posten
    // ikke står på enden; ellers ren detalj, og foten som alternativ.
    if (erStup) {
      if (!påEnden && treff.totalLengde <= LITE_STUP_MM) {
        legg(
          [
            { box: 'D', ref: info.iof },
            { box: 'G', ref: '12.11' },
          ],
          basis + 6,
        )
      }
      legg([{ box: 'D', ref: info.iof }], basis + 4)
      if (treff.avstand >= 0.2 && treff.avstand <= 1.0) {
        legg(
          [
            { box: 'D', ref: info.iof },
            { box: 'G', ref: '12.11' },
          ],
          basis + 1,
        )
      }
    } else {
      legg([{ box: 'D', ref: info.iof }], basis)
    }
  }

  // --- 3. Flatedetaljer ----------------------------------------------------
  for (const fl of flater) {
    const { idx, info } = fl
    const off = idx * 4
    const bredde = indeks.bbox[off + 2]! - indeks.bbox[off]!
    const høyde = indeks.bbox[off + 3]! - indeks.bbox[off + 1]!
    const maksDim = Math.max(bredde, høyde)
    const inne = iFlate(indeks, idx, p.x, p.y)
    const kant = nærmestePåLinje(indeks, idx, p.x, p.y, true)
    if (!kant) continue

    // Tilpass pytt/sjø og liten lysning etter størrelse.
    let iof = info.iof
    const liten = maksDim <= 3.5
    if (iof === '3.1' && maksDim <= 2.8) iof = '3.2'
    else if (iof === '3.2' && maksDim > 7.5) iof = '3.1'
    else if (iof === '4.1' && liten) iof = '4.4'
    const utseendeRad: DescriptionEntry[] = info.utseende
      ? [{ box: 'E', ref: info.utseende }]
      : []

    const props = ringEgenskaper(indeks, idx)
    const kantAvstand = kant.avstand
    const dSentrum = Math.hypot(p.x - props.cx, p.y - props.cy)
    const kanVæreInni = iof !== '5.11' && iof !== '5.23' && iof !== '3.1'
    // Midt i en liten flate (f.eks. lysning, pytt, liten myr) er kanten også
    // nær i millimeter — men posten står i detaljen selv, ikke på en kant.
    const sentrertILiten = inne && kanVæreInni && liten && dSentrum <= maksDim * 0.25

    // Ligger posten nær kanten av flata?
    if (kantAvstand <= 1.25 && !sentrertILiten) {
      const basis = 68 + info.prioritet * 2.2 - kantAvstand * 20
      const hjørne = finnFlateHjørne(indeks, idx, kant, props.areal >= 0, inne && kanVæreInni)

      if (hjørne) {
        const refG = `${hjørne.kode}${hjørne.retning}`
        legg([{ box: 'D', ref: iof }, ...utseendeRad, { box: 'G', ref: refG }], basis + 6)
      } else {
        // Retning ut fra flata i dette kantpunktet (utover-normalen).
        const normal = kantUtoverNormal(indeks, idx, kant.segIdx, props.areal >= 0)
        const dir = normal
          ? retningFraVektor(normal.x, normal.y)
          : retningFraVektor(kant.px - props.cx, kant.py - props.cy)
        legg([{ box: 'D', ref: iof }, ...utseendeRad, { box: 'G', ref: `12.2${dir}` }], basis + 2)
      }

      // For små flater (f.eks. liten myr, pytt, steinur) er også selve objektet uten retning aktuelt.
      if (maksDim <= 4.5 && inne) {
        legg([{ box: 'D', ref: iof }, ...utseendeRad], basis)
      }
      continue
    }

    // Posten ligger inni flata (enten midt i en liten flate, eller et stykke fra kanten).
    if (inne && maksDim <= 10) {
      const basis = 66 + info.prioritet * 2 - (maksDim > 5 ? (maksDim - 5) * 2.5 : 0)

      if (liten || dSentrum <= maksDim * 0.2) {
        legg([{ box: 'D', ref: iof }, ...utseendeRad], basis + (sentrertILiten ? 6 : 0))
      } else {
        const dir = retningFraVektor(p.x - props.cx, p.y - props.cy)
        legg([{ box: 'D', ref: iof }, ...utseendeRad, { box: 'G', ref: `12.3${dir}` }], basis)
      }
    }
  }

  // --- 4. Høydekurver (kolle, høydepunkt, senkning, søkk, rygg) ------------
  // Finn små lukkede kurver som omslutter eller ligger rett ved posten.
  let besteLukkede: {
    idx: number
    info: KartSymbolInfo
    treff: LinjeTreff
    maksDim: number
    cx: number
    cy: number
    inne: boolean
    erSenkning: boolean
  } | null = null

  for (const k of kurver) {
    if (!k.treff.lukket) continue
    const off = k.idx * 4
    const bredde = indeks.bbox[off + 2]! - indeks.bbox[off]!
    const høyde = indeks.bbox[off + 3]! - indeks.bbox[off + 1]!
    const maksDim = Math.max(bredde, høyde)
    if (maksDim < 0.35 || maksDim > 11) continue

    const inne = iRing(indeks, k.idx, p.x, p.y)
    if (!inne && k.treff.avstand > 0.9) continue

    const props = ringEgenskaper(indeks, k.idx)
    const erSenkning =
      k.info.rolle === 'senkningkurve' || harInnoverTagg(indeks, k.idx, tagger)

    // Velg den minste (innerste) lukkede kurven rundt posten.
    if (!besteLukkede || maksDim < besteLukkede.maksDim) {
      besteLukkede = {
        idx: k.idx,
        info: k.info,
        treff: k.treff,
        maksDim,
        cx: props.cx,
        cy: props.cy,
        inne,
        erSenkning,
      }
    }
  }

  if (besteLukkede) {
    const dSentrum = Math.hypot(p.x - besteLukkede.cx, p.y - besteLukkede.cy)
    const radius = Math.max(0.4, besteLukkede.maksDim / 2)
    const iof = besteLukkede.erSenkning
      ? '1.12'
      : besteLukkede.maksDim <= 2.6
        ? '1.9'
        : '1.10'
    // Inne i en liten lukket kurve er kollen (eller senkningen) detaljen, foran
    // en flate under den (bart fjell, myr …), slik søkket er det.
    const poeng = besteLukkede.inne
      ? 90 - besteLukkede.maksDim * 0.8
      : 82 - besteLukkede.treff.avstand * 18 - besteLukkede.maksDim * 0.8

    if (!besteLukkede.inne || dSentrum > radius * 0.55) {
      const dir = retningFraVektor(p.x - besteLukkede.cx, p.y - besteLukkede.cy)
      legg(
        [
          { box: 'D', ref: iof },
          { box: 'G', ref: `12.1${dir}` },
        ],
        poeng + 1,
      )
      legg([{ box: 'D', ref: iof }], poeng - 3)
    } else {
      legg([{ box: 'D', ref: iof }], poeng)
    }
  }

  // Skarp innbuktning / utbuktning i åpen (eller stor) høydekurve: søkk (1.3) / rygg (1.2).
  let besteKurvebue: {
    sving: number
    avstand: number
    harVann: boolean
    tx: number
    ty: number
  } | null = null
  for (const k of kurver) {
    if (besteLukkede && k.idx === besteLukkede.idx) continue
    if (k.treff.avstand > 1.1 || k.treff.totalLengde < 3.0) continue

    const span = 2.0
    if (
      !k.treff.lukket &&
      (k.treff.langs < 1.0 || k.treff.totalLengde - k.treff.langs < 1.0)
    ) {
      continue
    }
    const effektivSpan = k.treff.lukket
      ? span
      : Math.min(span, k.treff.langs, k.treff.totalLengde - k.treff.langs)
    const førLangs =
      (k.treff.langs - effektivSpan + k.treff.totalLengde) % k.treff.totalLengde
    const etterLangs = (k.treff.langs + effektivSpan) % k.treff.totalLengde
    const før = punktLangsObjekt(indeks, k.idx, førLangs, k.treff.lukket)
    const etter = punktLangsObjekt(indeks, k.idx, etterLangs, k.treff.lukket)
    const ix = k.treff.px - før.x
    const iy = k.treff.py - før.y
    const ox = etter.x - k.treff.px
    const oy = etter.y - k.treff.py
    const il = Math.hypot(ix, iy)
    const ol = Math.hypot(ox, oy)
    if (il < 0.4 || ol < 0.4) continue

    const cos = Math.max(-1, Math.min(1, (ix * ox + iy * oy) / (il * ol)))
    const sving = (Math.acos(cos) * 180) / Math.PI
    if (sving < 55) continue

    // Sjekk om bekk, grøft eller smal myr går gjennom buen — det viser sikkert at det er et søkk.
    const harVann = linjer.some(
      (l) =>
        (l.info.iof === '3.4' || l.info.iof === '3.5' || l.info.iof === '3.6') &&
        l.treff.avstand <= 1.2,
    )
    if (!besteKurvebue || sving - k.treff.avstand * 20 > besteKurvebue.sving - besteKurvebue.avstand * 20) {
      // Spissen av buen peker langs (inn − ut).
      const bx = ix / il - ox / ol
      const by = iy / il - oy / ol
      const bl = Math.hypot(bx, by) || 1
      besteKurvebue = { sving, avstand: k.treff.avstand, harVann, tx: bx / bl, ty: by / bl }
    }
  }

  if (besteKurvebue) {
    const basis = 64 + Math.min(14, (besteKurvebue.sving - 55) * 0.2) - besteKurvebue.avstand * 18
    const helning = besteKurvebue.harVann ? 1 : spissOppover(indeks, p, besteKurvebue.tx, besteKurvebue.ty)
    if (besteKurvebue.harVann) {
      legg([{ box: 'D', ref: '1.3' }], basis + 8)
    } else if (helning < -HELNING_TYDELIG) {
      // Spissen peker nedover: rygg.
      legg([{ box: 'D', ref: '1.2' }], basis + 2)
      legg([{ box: 'D', ref: '1.3' }], basis - 2)
    } else {
      legg([{ box: 'D', ref: '1.3' }], basis + 2)
      legg([{ box: 'D', ref: '1.2' }], basis - 2)
    }
  }

  // Søkk midt mellom to kurvebuer: ingen punktdetalj eller annen linje rett
  // ved sentrum, og kurvene buer ut på hver sin side av det, med spissen samme
  // vei langs aksen. En flate i søkket (tett vegetasjon, myr …) stenger ikke:
  // ligger posten i et søkk, er det som regel søkket som er detaljen. Inne i
  // en liten lukket kurve er det ikke noe søkk: endene av ringen og kurvene
  // rundt (ofte delt av en hjelpekurve) kan se ut som buer på hver sin side.
  const fritt =
    nærmestePunkt > 0.6 &&
    !linjer.some((l) => l.treff.avstand <= 0.4) &&
    !besteLukkede?.inne
  if (fritt) {
    const buer = kurver.flatMap((k) =>
      k.treff.avstand <= 1.8 ? kurvebuer(indeks, k.idx, k.treff, p) : [],
    )
    let beste = -Infinity
    let bestePar: [(typeof buer)[number], (typeof buer)[number]] | null = null
    for (let i = 0; i < buer.length; i++) {
      for (let j = i + 1; j < buer.length; j++) {
        const a = buer[i]!
        const b = buer[j]!
        if (a.idx === b.idx && Math.hypot(a.x - b.x, a.y - b.y) < 0.8) continue
        const ax = a.x - p.x
        const ay = a.y - p.y
        const bx = b.x - p.x
        const by = b.y - p.y
        const al = Math.hypot(ax, ay)
        const bl = Math.hypot(bx, by)
        if (al < 0.1 || bl < 0.1) continue
        // På hver sin side av sentrum …
        if ((ax * bx + ay * by) / (al * bl) > -0.5) continue
        // … med spissene samme vei, langs linja mellom buene.
        if (a.tx * b.tx + a.ty * b.ty < 0.5) continue
        const aksX = (bx - ax) / Math.hypot(bx - ax, by - ay)
        const aksY = (by - ay) / Math.hypot(bx - ax, by - ay)
        if (Math.abs(aksX * a.tx + aksY * a.ty) < 0.5) continue
        const poeng = 92 + Math.min(6, (Math.min(a.sving, b.sving) - 50) * 0.15) - (al + bl) * 2
        if (poeng > beste) {
          beste = poeng
          bestePar = [a, b]
        }
      }
    }
    if (bestePar) {
      // Buene i et søkk peker oppover, i en rygg nedover. Uten tydelig helning
      // blir det søkk, som er det vanlige.
      const [a, b] = bestePar
      const tl = Math.hypot(a.tx + b.tx, a.ty + b.ty) || 1
      const helning = spissOppover(indeks, p, (a.tx + b.tx) / tl, (a.ty + b.ty) / tl)
      legg([{ box: 'D', ref: helning < -HELNING_TYDELIG ? '1.2' : '1.3' }], beste)
    }
  }

  // Dedupliser og ranger etter poeng.
  const perNøkkel = new Map<string, BeskrivelsesForslag>()
  for (const k of kandidater) {
    const nøkkel = beskrivelseNøkkel(k.entries)
    const eksisterende = perNøkkel.get(nøkkel)
    if (!eksisterende || k.poeng > eksisterende.poeng) perNøkkel.set(nøkkel, k)
  }

  return [...perNøkkel.values()]
    .sort((a, b) => b.poeng - a.poeng)
    .slice(0, maks)
}

/** Hvor tydelig helningen må være før en kurvebue blir rygg framfor søkk. */
const HELNING_TYDELIG = 0.15

/**
 * Peker retningen `(tx, ty)` fra `p` oppover i terrenget? Høydekurvene sier
 * ikke selv hvilken vei det heller, men detaljene rundt gjør det: vann, myr og
 * bekker ligger lavt, koller og lukkede kurver høyt. Positivt svar betyr
 * oppover, negativt nedover; nær null er uvisst. Nære detaljer veier mest,
 * og bare det som ligger langs retningen, teller.
 */
function spissOppover(indeks: Kartindeks, p: Punkt, tx: number, ty: number): number {
  let sum = 0
  const bidra = (x: number, y: number, verdi: number) => {
    const dx = x - p.x
    const dy = y - p.y
    const d = Math.hypot(dx, dy)
    if (d < 0.3) return
    sum += (verdi * ((dx * tx + dy * ty) / d)) / (1 + d / 2)
  }
  for (const idx of hentNære(indeks, p.x, p.y, 8)) {
    const info = indeks.symboler[indeks.symIdx[idx]!]!
    if (info.rolle === 'punkt') {
      if (info.iof === '1.9' || info.iof === '1.10') {
        const s = indeks.start[idx]!
        bidra(indeks.koord[s]!, indeks.koord[s + 1]!, 1)
      }
    } else if (info.rolle === 'kurve') {
      const off = idx * 4
      const maksDim = Math.max(
        indeks.bbox[off + 2]! - indeks.bbox[off]!,
        indeks.bbox[off + 3]! - indeks.bbox[off + 1]!,
      )
      const t = nærmestePåLinje(indeks, idx, p.x, p.y)
      if (!t?.lukket || maksDim > 11 || iRing(indeks, idx, p.x, p.y)) continue
      const r = ringEgenskaper(indeks, idx)
      bidra(r.cx, r.cy, 1)
    } else if (info.rolle === 'flate' && (info.iof === '3.1' || info.iof === '3.2' || info.iof === '3.7')) {
      const t = nærmestePåLinje(indeks, idx, p.x, p.y, true)
      if (t && !iFlate(indeks, idx, p.x, p.y)) bidra(t.px, t.py, -1)
    } else if (info.rolle === 'linje' && (info.iof === '3.4' || info.iof === '3.5' || info.iof === '3.6')) {
      const t = nærmestePåLinje(indeks, idx, p.x, p.y)
      if (t) bidra(t.px, t.py, -1)
    }
  }
  return sum
}

/**
 * De skarpeste buene på en høydekurve nær `p`: punktet der kurven svinger
 * mest (minst 50°), og retningen spissen peker. Leter ±2,5 mm langs kurven fra
 * punktet nærmest `p`.
 */
function kurvebuer(
  indeks: Kartindeks,
  idx: number,
  treff: LinjeTreff,
  p: Punkt,
): { idx: number; x: number; y: number; tx: number; ty: number; sving: number }[] {
  const span = 0.8
  const L = treff.totalLengde
  if (L < 2 * span + 0.4) return []
  const prøver: { s: number; sving: number; x: number; y: number; tx: number; ty: number }[] = []
  for (let d = -2.5; d <= 2.5 + 1e-9; d += 0.2) {
    let s = treff.langs + d
    if (treff.lukket) s = ((s % L) + L) % L
    else if (s < span || s > L - span) continue
    const m = punktLangsObjekt(indeks, idx, s, treff.lukket)
    const f = punktLangsObjekt(indeks, idx, treff.lukket ? (s - span + L) % L : s - span, treff.lukket)
    const e = punktLangsObjekt(indeks, idx, treff.lukket ? (s + span) % L : s + span, treff.lukket)
    const ix = m.x - f.x
    const iy = m.y - f.y
    const ox = e.x - m.x
    const oy = e.y - m.y
    const il = Math.hypot(ix, iy)
    const ol = Math.hypot(ox, oy)
    if (il < 0.2 || ol < 0.2) continue
    const cos = Math.max(-1, Math.min(1, (ix * ox + iy * oy) / (il * ol)))
    const sving = (Math.acos(cos) * 180) / Math.PI
    const tx = m.x - (f.x + e.x) / 2
    const ty = m.y - (f.y + e.y) / 2
    const tl = Math.hypot(tx, ty)
    if (tl < 1e-6) continue
    prøver.push({ s: d, sving, x: m.x, y: m.y, tx: tx / tl, ty: ty / tl })
  }
  // Toppene i svingen (lokale maksimum over 50°).
  const ut: { idx: number; x: number; y: number; tx: number; ty: number; sving: number }[] = []
  for (let i = 0; i < prøver.length; i++) {
    const q = prøver[i]!
    if (q.sving < 50) continue
    const før = prøver[i - 1]
    const etter = prøver[i + 1]
    if ((før && før.sving > q.sving) || (etter && etter.sving >= q.sving)) continue
    if (Math.hypot(q.x - p.x, q.y - p.y) > 1.8) continue
    ut.push({ idx, x: q.x, y: q.y, tx: q.tx, ty: q.ty, sving: q.sving })
  }
  return ut
}

/**
 * Sjekker om det står en skråningstagg (104 / 101.1) inntil en lukket kurve
 * som peker innover i ringen — da er kurven en senkning (1.12), ikke en kolle.
 */
function harInnoverTagg(
  indeks: Kartindeks,
  kurveIdx: number,
  tagger: { x0: number; y0: number; x1: number; y1: number }[],
): boolean {
  for (const t of tagger) {
    const t0 = nærmestePåLinje(indeks, kurveIdx, t.x0, t.y0, true)
    const t1 = nærmestePåLinje(indeks, kurveIdx, t.x1, t.y1, true)
    if (!t0 || !t1) continue
    if (t0.avstand <= 0.35 && t1.avstand > t0.avstand && iRing(indeks, kurveIdx, t.x1, t.y1)) {
      return true
    }
    if (t1.avstand <= 0.35 && t0.avstand > t1.avstand && iRing(indeks, kurveIdx, t.x0, t.y0)) {
      return true
    }
  }
  return false
}

/** Enhetsnormalen som peker *ut* av et polygon på kant `segIdx`. */
function kantUtoverNormal(
  indeks: Kartindeks,
  objIdx: number,
  segIdx: number,
  motKlokka: boolean,
): Punkt | null {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  const k = indeks.koord
  const ax = k[s + segIdx * 2]!
  const ay = k[s + segIdx * 2 + 1]!
  const j = (segIdx + 1) % n
  const bx = k[s + j * 2]!
  const by = k[s + j * 2 + 1]!
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len === 0) return null
  // For en ring orientert mot klokka peker (dy, -dx) utover; med klokka peker (-dy, dx) utover.
  return motKlokka ? { x: dy / len, y: -dx / len } : { x: -dy / len, y: dx / len }
}

/**
 * Undersøker om punktet på kanten av en flate står ved et tydelig hjørne eller
 * en spiss:
 *  - spiss vinkel utover (< 65°) -> `12.6` (spiss)
 *  - hjørne med posten inni vinkelen -> `12.4` (hjørne, innsiden)
 *  - hjørne med posten utenfor vinkelen -> `12.5` (hjørne, utsiden)
 */
function finnFlateHjørne(
  indeks: Kartindeks,
  objIdx: number,
  kant: LinjeTreff,
  motKlokka: boolean,
  inne: boolean,
): { kode: '12.4' | '12.5' | '12.6'; retning: Retning } | null {
  const s = indeks.start[objIdx]!
  const n = indeks.antall[objIdx]!
  if (n < 3) return null
  const k = indeks.koord

  // Finn nærmeste hjørnepunkt på ringen innenfor 0,85 mm av kanttreffet.
  const vA = kant.segIdx
  const vB = (kant.segIdx + 1) % n
  const dA = Math.hypot(k[s + vA * 2]! - kant.px, k[s + vA * 2 + 1]! - kant.py)
  const dB = Math.hypot(k[s + vB * 2]! - kant.px, k[s + vB * 2 + 1]! - kant.py)
  const v = dA <= dB ? vA : vB
  if (Math.min(dA, dB) > 0.85) return null

  const vx = k[s + v * 2]!
  const vy = k[s + v * 2 + 1]!

  // Gå minst 0,5 mm bakover og framover langs ringen for å tåle korte skråkutt.
  const steg = (retning: -1 | 1): Punkt | null => {
    let cur = v
    for (let hopp = 0; hopp < Math.min(n - 1, 6); hopp++) {
      cur = (cur + retning + n) % n
      const qx = k[s + cur * 2]!
      const qy = k[s + cur * 2 + 1]!
      if (Math.hypot(qx - vx, qy - vy) >= 0.5) return { x: qx, y: qy }
    }
    return null
  }

  const før = steg(-1)
  const etter = steg(1)
  if (!før || !etter) return null

  // Vektorer som peker *bort* fra hjørnet langs de to kantene.
  const ux = før.x - vx
  const uy = før.y - vy
  const wx = etter.x - vx
  const wy = etter.y - vy
  const ul = Math.hypot(ux, uy)
  const wl = Math.hypot(wx, wy)
  if (ul === 0 || wl === 0) return null

  const u1x = ux / ul
  const u1y = uy / ul
  const w1x = wx / wl
  const w1y = wy / wl
  const cos = Math.max(-1, Math.min(1, u1x * w1x + u1y * w1y))
  const vinkel = (Math.acos(cos) * 180) / Math.PI

  // Kryssproduktet av innkommende kant (v - før) og utgående kant (etter - v)
  // avgjør om hjørnet er konvekst (stikker ut av flata) eller konkavt (bukt inn).
  const kryss = -u1x * w1y + u1y * w1x
  const konveks = motKlokka ? kryss > 0 : kryss < 0

  if (vinkel > 135) return null

  // Halveringslinja inn mellom de to kantene; spissen på hjørnet peker langs -b.
  const bx = u1x + w1x
  const by = u1y + w1y
  if (Math.hypot(bx, by) < 0.15) return null

  const retning = retningFraVektor(-bx, -by)
  if (konveks) {
    if (vinkel < 65) return { kode: '12.6', retning }
    return { kode: inne ? '12.4' : '12.5', retning }
  }
  // Konkavt hjørne: en post utenfor flata står inni vinkelen (12.4), en post
  // inni flata står bak spissen (12.5).
  return { kode: inne ? '12.5' : '12.4', retning }
}

/**
 * Midten av kartobjektet for detaljen `iof` (kolonne D) ved `p` (kartmillimeter):
 * punktsymbolet selv, midtpunktet langs en linje (stup, skrent …), eller midten av
 * den innerste lukkede kurven rundt `p` for en kolle eller et høydepunkt. `null` når
 * detaljen ikke er ett objekt i kartet (søkk, nese …) eller ikke finnes like ved.
 */
export function detaljensMidt(indeks: Kartindeks, iof: string, p: Punkt): Punkt | null {
  let best: { p: Punkt; d: number } | null = null
  const ta = (q: Punkt, d: number) => {
    if (!best || d < best.d) best = { p: q, d }
  }
  let ring: { cx: number; cy: number; maks: number } | null = null
  for (const idx of hentNære(indeks, p.x, p.y, 1.6)) {
    const info = indeks.symboler[indeks.symIdx[idx]!]!
    const s = indeks.start[idx]!
    const n = indeks.antall[idx]!
    const k = indeks.koord
    if (info.iof === iof && info.rolle === 'punkt') {
      ta({ x: k[s]!, y: k[s + 1]! }, Math.hypot(k[s]! - p.x, k[s + 1]! - p.y))
    } else if (info.iof === iof && info.rolle === 'linje') {
      const t = nærmestePåLinje(indeks, idx, p.x, p.y, false)
      if (!t || t.avstand > 1.6 || n < 2) continue
      // Halvveis langs linja.
      let igjen = t.totalLengde / 2
      let m: Punkt = { x: k[s]!, y: k[s + 1]! }
      for (let i = 0; i < n - 1; i++) {
        const ax = k[s + i * 2]!, ay = k[s + i * 2 + 1]!
        const bx = k[s + i * 2 + 2]!, by = k[s + i * 2 + 3]!
        const l = Math.hypot(bx - ax, by - ay)
        if (l >= igjen) {
          m = { x: ax + ((bx - ax) * igjen) / (l || 1), y: ay + ((by - ay) * igjen) / (l || 1) }
          break
        }
        igjen -= l
        m = { x: bx, y: by }
      }
      ta(m, t.avstand)
    } else if ((iof === '1.9' || iof === '1.10') && info.rolle === 'kurve') {
      const t = nærmestePåLinje(indeks, idx, p.x, p.y, false)
      if (!t || !t.lukket) continue
      const off = idx * 4
      const maks = Math.max(indeks.bbox[off + 2]! - indeks.bbox[off]!, indeks.bbox[off + 3]! - indeks.bbox[off + 1]!)
      if (maks < 0.35 || maks > 11 || !iRing(indeks, idx, p.x, p.y)) continue
      if (!ring || maks < ring.maks) {
        const e = ringEgenskaper(indeks, idx)
        ring = { cx: e.cx, cy: e.cy, maks }
      }
    }
  }
  const b = best as { p: Punkt; d: number } | null
  if (b) return b.p
  const r = ring as { cx: number; cy: number; maks: number } | null
  return r ? { x: r.cx, y: r.cy } : null
}
