import type { Map as MapLibreMap } from 'maplibre-gl'
import type { Flisnett } from '../lib/bakgrunnskart'

/**
 * Fliser som ikke er i web-mercator (MapAnt, i UTM 33), lagt i et vanlig
 * MapLibre-kart: hver flis blir et bilde med de fire hjørnene regnet om til
 * lengde og bredde (`Flisnett.hjørner`). Over én flis er avbildningen så godt
 * som lineær, så bildet treffer.
 *
 * Kartet hører til `BakgrunnsutsnittDialog`, der det ellers står i
 * web-mercator, og krediteringen står under kartet der. Kartredigereren har
 * sitt eget lag, se bakgrunnslag.ts.
 */

const PREFIKS = 'flisbilde-'
/** Flere fliser enn dette på skjermen hentes i et grovere nivå. */
const MAKS_SYNLIGE = 40
/** Fliser som ligger igjen fra før, til de ryddes bort. */
const MAKS_LIGGENDE = 80

/** Meter per skjermpiksel i MapLibre (fliser på 512) ved `zoom` og `lat`. */
function meterPerPiksel(zoom: number, lat: number): number {
  return (78271.51696 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
}

export function kobleFlisbilder(kart: MapLibreMap, nett: Flisnett): { fjern: () => void } {
  /** Flisene i kartet, med tidspunktet de sist var i bruk. */
  const liggende = new Map<string, number>()
  let borte = false

  const fjernFlis = (id: string) => {
    if (kart.getLayer(id)) kart.removeLayer(id)
    if (kart.getSource(id)) kart.removeSource(id)
    liggende.delete(id)
  }

  const oppdater = () => {
    if (borte || !kart.isStyleLoaded()) return
    const g = kart.getBounds()
    const boks = { vest: g.getWest(), øst: g.getEast(), sør: g.getSouth(), nord: g.getNorth() }
    const lat = kart.getCenter().lat
    let z = nett.zoom(meterPerPiksel(kart.getZoom(), lat), lat, window.devicePixelRatio || 1)
    let fliser = nett.dekker(boks, z)
    while (fliser.length > MAKS_SYNLIGE && z > 0) fliser = nett.dekker(boks, --z)
    const nå = Date.now()
    // Et stilbytte tar bort kildene uten at vi får vite det.
    for (const id of [...liggende.keys()]) if (!kart.getSource(id)) liggende.delete(id)
    for (const f of fliser) {
      const id = `${PREFIKS}${f.z}-${f.x}-${f.y}`
      liggende.set(id, nå)
      if (kart.getSource(id)) continue
      kart.addSource(id, {
        type: 'image',
        url: nett.url(f),
        coordinates: nett.hjørner(f) as [
          [number, number],
          [number, number],
          [number, number],
          [number, number],
        ],
      })
      // De grove flisene under de fine, så en grov aldri dekker en fin.
      const over = (kart.getStyle().layers ?? []).find(
        (l) => l.id.startsWith(PREFIKS) && Number(l.id.slice(PREFIKS.length).split('-')[0]) > f.z,
      )?.id
      kart.addLayer(
        { id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0 } },
        over,
      )
    }
    if (liggende.size > MAKS_LIGGENDE) {
      const eldst = [...liggende].filter(([, t]) => t < nå).sort((a, b) => a[1] - b[1])
      for (const [id] of eldst.slice(0, liggende.size - MAKS_LIGGENDE)) fjernFlis(id)
    }
  }

  // `idle` også: stilen kan bli ferdig etter at vi ble koblet til, og et
  // stilbytte tar flisene bort. Står alt der, gjør oppdater ingenting.
  kart.on('moveend', oppdater)
  kart.on('idle', oppdater)
  oppdater()

  return {
    fjern: () => {
      borte = true
      kart.off('moveend', oppdater)
      kart.off('idle', oppdater)
      try {
        for (const id of [...liggende.keys()]) fjernFlis(id)
      } catch {
        // Kartet eller stilen er alt borte.
      }
    },
  }
}
