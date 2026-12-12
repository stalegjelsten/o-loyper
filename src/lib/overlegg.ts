/**
 * Orienteringskartet oppå et flyfoto eller Kartverkets kart.
 *
 * Det er den raskeste måten å se om en georeferering stemmer: ligger stiene i
 * kartet oppå stiene i flyfotoet, stemmer den; ligger de ti meter ved siden
 * av, ser man det med en gang. Kalibreringens restavvik sier bare hvor godt
 * punktene er enige med hverandre, ikke om de er pekt ut riktig.
 *
 * Kartet tegnes som ett bilde i utskriftsarbeideren og legges ut med de fire
 * hjørnene regnet gjennom georefereringen. Over et orienteringskart er
 * projeksjonen så godt som lineær, så et bilde med fire hjørner treffer — se
 * lib/garminkart.ts, som gjør det samme flis for flis.
 *
 * Modulen er ren, og brukes både av arbeideren og av dialogen.
 */

/** Største side på bildet, i piksler. Mange telefoner tar ikke større teksturer. */
export const OVERLEGG_MAKS_SIDE = 4096

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/**
 * Gjør papirhvitt gjennomsiktig, så flyfotoet synes gjennom det åpne i kartet.
 *
 * Hvitt trekkes ut av hver piksel framfor at bare de helt hvite slås av: det
 * lyse gule på et åpent område blir da halvveis gjennomsiktig, som en
 * trykkfarge på et ark, mens svart og mørkt grønt blir stående. En terskel
 * ville gitt en grå krans rundt hver strek, der kantutjevningen blander
 * streken med hvitt.
 *
 * Fargene er RGBA, ikke forhåndsmultiplisert, slik `getImageData` gir dem.
 */
export function hvittTilGjennomsiktig(piksler: Uint8ClampedArray): void {
  for (let i = 0; i < piksler.length; i += 4) {
    const r = piksler[i]!
    const g = piksler[i + 1]!
    const b = piksler[i + 2]!
    // Hvor mye farge pikselen har, utover hvitt: den mørkeste kanalen avgjør.
    const a = (255 - Math.min(r, g, b)) / 255
    if (a === 0) {
      piksler[i + 3] = 0
      continue
    }
    // Fargen som, lagt med dekkevne `a` på hvitt, gir den samme pikselen.
    piksler[i] = 255 - (255 - r) / a
    piksler[i + 1] = 255 - (255 - g) / a
    piksler[i + 2] = 255 - (255 - b) / a
    piksler[i + 3] = Math.round(a * (piksler[i + 3]! / 255) * 255)
  }
}

/** Bildets størrelse i piksler og målestokk, for et område i kartmillimeter. */
export function overleggStørrelse(
  område: Boks,
  maksSide = OVERLEGG_MAKS_SIDE,
): { skala: number; bredde: number; høyde: number } | null {
  const b = område.maxX - område.minX
  const h = område.maxY - område.minY
  if (!(b > 0) || !(h > 0)) return null
  const skala = Math.min(maksSide / b, maksSide / h)
  return {
    skala,
    bredde: Math.max(1, Math.round(b * skala)),
    høyde: Math.max(1, Math.round(h * skala)),
  }
}

/**
 * Hjørnene til bildet som lengde- og breddegrad, i rekkefølgen MapLibre vil ha
 * dem: øverst til venstre, øverst til høyre, nederst til høyre, nederst til
 * venstre.
 */
export function overleggHjørner(
  område: Boks,
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
): [[number, number], [number, number], [number, number], [number, number]] {
  const p = (x: number, y: number): [number, number] => {
    const { lat, lon } = tilWgs84(x, y)
    return [lon, lat]
  }
  return [
    p(område.minX, område.maxY),
    p(område.maxX, område.maxY),
    p(område.maxX, område.minY),
    p(område.minX, område.minY),
  ]
}

/** Ett kalibreringspunkt: der det ble pekt ut i terrenget, og der kartet legger det. */
export interface Punktavvik {
  /** Nummeret i punktlista, fra 1. */
  nr: number
  /** Der punktet ble pekt ut, som [lengde, bredde]. */
  terreng: [number, number]
  /** Der georefereringen legger kartets punkt, som [lengde, bredde]. */
  kart: [number, number]
  /** Avstanden mellom de to, i meter. */
  meter: number
}

/**
 * Hvor langt georefereringen legger hvert kalibreringspunkt fra der det ble
 * pekt ut. Med to punkter er avviket alltid null — en Helmert-transform passer
 * to punkter perfekt — men fra tre punkter viser det hvilket punkt som ikke er
 * enig med de andre.
 */
export function kalibreringsavvik(
  punkter: { x: number; y: number; lat: number; lon: number }[],
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
  avstandM: (lat1: number, lon1: number, lat2: number, lon2: number) => number,
): Punktavvik[] {
  return punkter.map((p, i) => {
    const k = tilWgs84(p.x, p.y)
    return {
      nr: i + 1,
      terreng: [p.lon, p.lat],
      kart: [k.lon, k.lat],
      meter: avstandM(p.lat, p.lon, k.lat, k.lon),
    }
  })
}

/** Strekene fra der kartet legger hvert punkt til der det ble pekt ut. */
export function avviksstreker(avvik: Punktavvik[]): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  return {
    type: 'FeatureCollection',
    features: avvik.map((a) => ({
      type: 'Feature',
      properties: { nr: a.nr },
      geometry: { type: 'LineString', coordinates: [a.kart, a.terreng] },
    })),
  }
}
