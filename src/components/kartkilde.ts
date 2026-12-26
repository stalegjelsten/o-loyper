import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'

/**
 * Legger data i en kartkilde, og sørger for at de kommer på skjermen.
 *
 * Betingelsen er at kilden finnes, ikke at hele stilen er ferdig lastet.
 * `isStyleLoaded()` er falsk så lenge én eneste kilde jobber, og et drag i en
 * pil sender en oppdatering per fingerbevegelse — så kilden er nesten alltid
 * opptatt akkurat idet fingeren slippes. Ventet vi på stilen der, havnet vi i
 * `once('load')`, som aldri fyrer igjen etter at kartet først er lastet: den
 * siste plasseringen ble aldri satt, og pila ble stående på den gamle til noe
 * annet vekket kartet.
 *
 * Returnerer om kilden fantes, slik at kalleren kan vente på at kartet lastes
 * første gang.
 */
export function settKildedata(
  map: MapLibreMap,
  kilde: string,
  data: GeoJSON.FeatureCollection,
): boolean {
  const src = map.getSource(kilde) as GeoJSONSource | undefined
  if (!src) return false
  src.setData(data)
  // `setData` tegner normalt kartet på nytt selv. Kallet her koster én ramme,
  // og gjør at resultatet står på skjermen uten at man må røre kartet først.
  map.triggerRepaint()
  return true
}

/** Viser eller skjuler lag med en gang, uten å vente på at dataene er regnet om. */
export function visLag(map: MapLibreMap, lag: readonly string[], synlig: boolean): void {
  for (const id of lag) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', synlig ? 'visible' : 'none')
  }
}
