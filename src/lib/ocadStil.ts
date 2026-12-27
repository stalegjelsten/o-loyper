import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { LAZY_RASTER_TERSKEL } from './kartdeler'
import { KARTPLASS } from './karttegnelag'
import type { OcadMapResult } from './ocadMap'
import { erBareUtkast } from './utkastlag'

/**
 * Tekstlagene krever en glyph-tjeneste over nett, og appen skal virke uten
 * dekning i skogen. Stedsnavn er ikke nødvendige for å sette ut poster.
 */
export function needsGlyphs(layer: LayerSpecification): boolean {
  return (
    layer.type === 'symbol' &&
    Boolean((layer.layout as { 'text-field'?: unknown } | undefined)?.['text-field'])
  )
}

/**
 * Kildene og lagene som tegner selve kartet, uansett hva slags fil det kom fra.
 *
 * Et OCAD-kart er kartdata og lagene som gjengir symbolene. Et bildekart er
 * bildet, lagt ut som ett eller flere rasterlag. Begge leses gjennom blob-URL-er
 * som må leve like lenge som kartet de tegnes i — kall `frigi` når kartet
 * rives ned.
 */
export function kartgrunnlag(mapData: OcadMapResult): {
  sources: StyleSpecification['sources']
  layers: LayerSpecification[]
  frigi: () => void
} {
  // Når kartet er delt i ruter (`deler`), starter kilden tom og fylles ut
  // utsnittsstyrt av `kobleKartdeler` — da lastes bare de synlige rutene.
  const dataUrl = mapData.deler || mapData.geometri ? null : URL.createObjectURL(mapData.data)
  const bilder = mapData.bilder ?? []
  const lazyRaster = bilder.length > LAZY_RASTER_TERSKEL
  const bildeUrler = lazyRaster ? [] : bilder.map((b) => URL.createObjectURL(b.blob))
  const sources: StyleSpecification['sources'] = {
    kart: {
      type: 'geojson',
      data: dataUrl ?? { type: 'FeatureCollection', features: [] },
      // Halvert tile-buffer og lett forenkling i geojson-vt sparer ~30 % RAM.
      buffer: 64,
      tolerance: 0.5,
    },
  }
  const layers: LayerSpecification[] = [
    {
      id: 'bakgrunn',
      type: 'background',
      paint: { 'background-color': '#ffffff' },
    },
  ]
  if (!lazyRaster) {
    bilder.forEach((bilde, i) => {
      sources[`kartbilde-${i}`] = {
        type: 'image',
        url: bildeUrler[i]!,
        coordinates: bilde.hjørner,
      }
      layers.push({
        id: `kartbilde-${i}`,
        type: 'raster',
        source: `kartbilde-${i}`,
        // Uten dette tones bildet inn hver gang kartet tegnes på nytt.
        paint: { 'raster-fade-duration': 0 },
      })
    })
  }
  layers.push(
    ...mapData.style
      .filter((layer) => !needsGlyphs(layer) && !erBareUtkast(layer))
      .map((layer) => ({ ...layer, source: 'kart' }) as LayerSpecification),
  )
  // Den raske tegneren har sitt eget lag, som ikke kan stå i en stil. Den får
  // en plass her, og `kobleKartdeler` legger laget der når stilen er lest.
  if (mapData.geometri) {
    layers.push({ id: KARTPLASS, type: 'background', layout: { visibility: 'none' } })
  }
  return {
    sources,
    layers,
    frigi: () => {
      if (dataUrl) URL.revokeObjectURL(dataUrl)
      bildeUrler.forEach((url) => URL.revokeObjectURL(url))
    },
  }
}

/**
 * Bare kartet, uten løypepåtrykk, strekk eller kommentarer.
 *
 * Brukes til utsnittet i kalibreringsdialogen, der oppgaven er å kjenne igjen
 * terrengformene fra orienteringskartet i et flyfoto. Påtrykket hører ikke med
 * der — ringene ligger ikke i flyfotoet.
 */
export function byggKartstil(mapData: OcadMapResult): {
  stil: StyleSpecification
  frigi: () => void
} {
  const { sources, layers, frigi } = kartgrunnlag(mapData)
  return { stil: { version: 8, sources, layers }, frigi }
}
