/**
 * Tegner mørkekartet (`lib/kartmorke.ts`): hele OCAD-kartet én gang, i lav
 * oppløsning, uten løypepåtrykk.
 *
 * Det gjøres i utskriftsarbeideren, som har kartet lest inn og et lerret å
 * tegne på. Den samme funksjonen lager rutenettet både til PDF-en og til
 * kartet på skjermen (gjennom `Utskriftsmotor.mørkekart`), så numrene står
 * likt begge steder. Uten lerret (i tester) blir det ikke noe mørkekart, og
 * numrene plasseres som før, uten hensyn til kartet.
 */
import { mørkeAvCmyk, mørkekartAvPiksler, mørkeoppløsning, type Mørkekart } from '../kartmorke'
import type { OmapKart } from '../omapLes'
import { tegnOcad, type Karttegning, type OcadKart } from './ocadTegner'
import { tegnOmap } from './omapTegner'
import { tilLerret } from './tilLerret'

const bufret = new WeakMap<object, Promise<Mørkekart | null>>()

/** Mørkekartet for et lest OCAD- eller OOMapper-kart, tegnet én gang per kart. */
export function mørkekartFor(
  kilde: { t: 'ocad'; ocad: OcadKart } | { t: 'omap'; omap: OmapKart } | { t: 'raster' },
): Promise<Mørkekart | null> {
  // Et bildekart har ingen trykkfarger å regne tilbake til, og numrene
  // plasseres der uten hensyn til kartet.
  if (kilde.t === 'raster' || typeof OffscreenCanvas === 'undefined') return Promise.resolve(null)
  const nøkkel = kilde.t === 'omap' ? kilde.omap : kilde.ocad
  let p = bufret.get(nøkkel)
  if (!p) {
    p = tegnMørkekart(kilde.t === 'omap' ? () => tegnOmap(kilde.omap) : () => tegnOcad(kilde.ocad)).catch(
      () => null,
    )
    bufret.set(nøkkel, p)
  }
  return p
}

async function tegnMørkekart(tegn: () => Karttegning): Promise<Mørkekart | null> {
  const tegning = tegn()
  const område = tegning.utstrekning
  const mål = mørkeoppløsning(område)
  if (!mål) return null
  const { skala, bredde, høyde } = mål
  // Hver farge tegnes som grått i sitt eget mørke. Lerretet legger fortsatt
  // fargene i riktig rekkefølge og blander dem som trykkes oppå hverandre.
  const grå = tegning.farger.map((f) => ({ ...f, cmyk: [0, 0, 0, mørkeAvCmyk(f.cmyk)] as typeof f.cmyk }))
  const lerret = await tilLerret({ liste: tegning.liste, farger: grå }, område, skala, bredde, høyde)
  try {
    const flate = lerret.getContext('2d')
    if (!flate) return null
    const px = flate.getImageData(0, 0, bredde, høyde)
    return mørkekartAvPiksler(px.data, bredde, høyde, område, skala)
  } finally {
    lerret.width = 0
    lerret.height = 0
  }
}
