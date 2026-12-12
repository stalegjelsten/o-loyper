import { mmToSynth, papirnord, synthToMm, synthToWorld, worldToSynth, type MapCrs } from './geo'

/**
 * To kart ved siden av hverandre, som følger hverandre når det ene flyttes.
 *
 * Hvert kart tegnes i sitt eget syntetiske rom (se lib/geo.ts), med origo i
 * kartets eget referansepunkt. Samme posisjon i de to rommene er derfor ikke
 * samme sted i terrenget, og utsnittet må regnes om fra det ene kartet til det
 * andre:
 *
 * - `terreng`: begge kartfilene er georeferert i samme koordinatsystem. Da
 *   går veien gjennom projeksjonens meter, og to filer med ulikt origo, ulik
 *   målestokk eller ulik grivasjon står likevel over samme terreng.
 * - `ark`: kartmillimeterne følges. Det er det som gjelder for kart uten
 *   koordinatsystem, og for bildekart, som er lagt i arrangementets kartramme.
 *   To utgaver av samme OCAD-fil har samme papir, og står da likt.
 *
 * Står de to likevel ikke likt (en ny fil med flyttet origo), kan brukeren
 * løsne dem, dra det ene på plass og låse igjen. Forskyvningen huskes da og
 * legges til, se `Forskyvning`.
 */
export type Justering = 'terreng' | 'ark'

/** Om de to kartfilene har et felles koordinatsystem å stille dem etter. */
export function kanJustereEtterTerreng(a: MapCrs, b: MapCrs): boolean {
  return Boolean(a.code && b.code && a.code === b.code)
}

/** Terrenget når det går, ellers arket. */
export function standardJustering(a: MapCrs, b: MapCrs): Justering {
  return kanJustereEtterTerreng(a, b) ? 'terreng' : 'ark'
}

/** Et punkt i det syntetiske rommet til `fra`, regnet om til rommet til `til`. */
export function overførPunkt(
  [lon, lat]: [number, number],
  fra: MapCrs,
  til: MapCrs,
  justering: Justering,
): [number, number] {
  if (justering === 'terreng') {
    const [x, y] = synthToWorld(lon, lat, fra)
    return worldToSynth(x, y, til)
  }
  const [x, y] = synthToMm(lon, lat, fra)
  return mmToSynth(x, y, til)
}

/**
 * Zoomen i `til` som viser det samme som `zoom` i `fra`.
 *
 * Det syntetiske rommet har like mange meter per piksel i samme zoom, uansett
 * kart. Etter terrenget er zoomen derfor den samme. Etter arket skal én
 * kartmillimeter være like stor i begge, og et kart i 1:15 000 må da stå i en
 * annen zoom enn et i 1:10 000.
 */
export function overførZoom(zoom: number, fra: MapCrs, til: MapCrs, justering: Justering): number {
  if (justering === 'terreng' || !(fra.scale > 0) || !(til.scale > 0)) return zoom
  return zoom + Math.log2(fra.scale / til.scale)
}

/**
 * Dreiningen (MapLibre-`bearing`) hvert av kartene skal stå i.
 *
 * Etter arket står hvert kart med sitt eget kartnord opp, slik det er tegnet.
 * Etter terrenget må de stå likt mot rutenettet — ellers ville en fil med
 * annen grivasjon stått dreid i forhold til den andre — og begge følger det
 * venstre.
 */
export function dreininger(
  venstre: MapCrs,
  høyre: MapCrs,
  justering: Justering,
): [number, number] {
  const v = papirnord(venstre)
  return [v, justering === 'terreng' ? v : papirnord(høyre)]
}

/** Hvor mye høyre kart er dratt bort fra der det ville stått, i høyre kartets rom. */
export type Forskyvning = [number, number]

export const INGEN_FORSKYVNING: Forskyvning = [0, 0]

/** Hvor høyre kart skal stå når venstre står i `punkt`. */
export function tilHøyre(
  punkt: [number, number],
  venstre: MapCrs,
  høyre: MapCrs,
  justering: Justering,
  forskyvning: Forskyvning,
): [number, number] {
  const [lon, lat] = overførPunkt(punkt, venstre, høyre, justering)
  return [lon + forskyvning[0], lat + forskyvning[1]]
}

/** Hvor venstre kart skal stå når høyre står i `punkt`. */
export function tilVenstre(
  punkt: [number, number],
  venstre: MapCrs,
  høyre: MapCrs,
  justering: Justering,
  forskyvning: Forskyvning,
): [number, number] {
  return overførPunkt(
    [punkt[0] - forskyvning[0], punkt[1] - forskyvning[1]],
    høyre,
    venstre,
    justering,
  )
}

/**
 * Forskyvningen som holder kartene slik de står nå: høyre i `høyrePunkt`
 * når venstre står i `venstrePunkt`.
 */
export function forskyvningMellom(
  venstrePunkt: [number, number],
  høyrePunkt: [number, number],
  venstre: MapCrs,
  høyre: MapCrs,
  justering: Justering,
): Forskyvning {
  const [lon, lat] = overførPunkt(venstrePunkt, venstre, høyre, justering)
  return [høyrePunkt[0] - lon, høyrePunkt[1] - lat]
}

/**
 * Hundredels millimeter i høyre kartfil → hundredels millimeter i venstre, med
 * justeringen og forskyvningen kartene står i. Til forskjellene mellom dem
 * (lib/kartforskjell.ts), som skal sammenligne objektene der de står likt på
 * skjermen.
 *
 * Både veien gjennom terrenget og gjennom arket er dreining, målestokk og
 * flytting, så avbildningen er affin, og tre punkter bestemmer den.
 */
export function affinHøyreTilVenstre(
  venstre: MapCrs,
  høyre: MapCrs,
  justering: Justering,
  forskyvning: Forskyvning,
): [number, number, number, number, number, number] {
  const gjennom = (x: number, y: number): [number, number] => {
    const s = mmToSynth(x / 100, y / 100, høyre)
    const [lon, lat] = tilVenstre(s, venstre, høyre, justering, forskyvning)
    const [mx, my] = synthToMm(lon, lat, venstre)
    return [mx * 100, my * 100]
  }
  const L = 100_000
  const [c, f] = gjennom(0, 0)
  const [x1, y1] = gjennom(L, 0)
  const [x2, y2] = gjennom(0, L)
  return [(x1 - c) / L, (x2 - c) / L, c, (y1 - f) / L, (y2 - f) / L, f]
}
