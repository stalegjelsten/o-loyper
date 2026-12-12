/**
 * .ppen-fila slik Purple Pen kan lese den: SVG-bildene gjort om til PNG.
 *
 * Appen lagrer logoer og andre bilder som SVG (`<image-data format="svg">`),
 * så de blir skarpe når appen skriver ut. Purple Pen kan bare lese punktbilder,
 * og stopper med «image could not be decoded». Fila som lastes ned til Purple
 * Pen, får derfor PNG i stedet; appens egen fil beholder SVG-en.
 */
export async function ppenTilPurplePen(
  tekst: string,
  /** SVG (base64) → PNG (base64). Settes i testene; ellers tegnes den i nettleseren. */
  rastrer: (svgBase64: string) => Promise<string> = rastrerSvg,
): Promise<string> {
  const mønster = /<image-data\b([^>]*?)\bformat="svg(?:\+xml)?"([^>]*)>([\s\S]*?)<\/image-data>/g
  const treff = [...tekst.matchAll(mønster)]
  if (treff.length === 0) return tekst
  const nye = await Promise.all(treff.map((t) => rastrer((t[3] ?? '').replace(/\s+/g, ''))))
  let i = 0
  return tekst.replace(mønster, (_, før: string, etter: string) => {
    return `<image-data${før}format="png"${etter}>${nye[i++]}</image-data>`
  })
}

/** Den lengste siden på bildet i piksler: skarpt nok til en logo på et kartark. */
const PIKSLER = 1600

async function rastrerSvg(svgBase64: string): Promise<string> {
  const bilde = new Image()
  await new Promise<void>((ok, feil) => {
    bilde.onload = () => ok()
    bilde.onerror = () => feil(new Error('Klarte ikke å tegne et SVG-bilde i løypefila.'))
    bilde.src = `data:image/svg+xml;base64,${svgBase64}`
  })
  const b = bilde.naturalWidth || 300
  const h = bilde.naturalHeight || 300
  const skala = PIKSLER / Math.max(b, h)
  const lerret = document.createElement('canvas')
  lerret.width = Math.max(1, Math.round(b * skala))
  lerret.height = Math.max(1, Math.round(h * skala))
  lerret.getContext('2d')!.drawImage(bilde, 0, 0, lerret.width, lerret.height)
  return lerret.toDataURL('image/png').split(',')[1] ?? ''
}
