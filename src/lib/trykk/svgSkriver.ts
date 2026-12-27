/**
 * Skriver en tegneliste som SVG: løypetrykket til Livelox, og andre som vil
 * ha det som vektorgrafikk uten kart under.
 *
 * Det er den samme lista PDF-skriveren og skjermen tømmer, lag for lag i samme
 * rekkefølge. Fila er skrevet for å bli lest av andre programmer, ikke bare
 * av en nettleser:
 *
 * - Bredden og høyden står i millimeter, og én enhet i `viewBox` er én
 *   millimeter, så målestokken kan leses rett av fila.
 * - Alle koordinater er regnet ut, uten `transform`.
 * - Tekst er bokstavformer, så numrene er like uansett hvilke skrifter leseren
 *   har. Skriften er Nimbus Sans, URWs utgave av Helvetica: numrene ser ut som
 *   i PDF-en og på andre o-kart.
 * - Papiret er gjennomsiktig.
 * - Banene er skrevet som OCAD skriver dem: «M138.5,71.94 L141.2,70 C…», med
 *   bokstaven inntil tallet, komma i punktet, luft foran neste bokstav og uten
 *   «Z». Livelox deler banen på luft og komma, og leste «L10 20C30 40» som for
 *   få tall («Invalid number of vertexStrings»).
 * - Hver ring og hver strek er sin egen `<path>`, også bitene av en kuttet
 *   ring, så en leser kan finne postene i trykket.
 */
import type { Bane } from './bane'
import { enkeltbaner, FLYTT, GJÆRINGSGRENSE, KURVE, LINJE, LUKK } from './bane'
import type { Sideoppsett } from './pdfSkriver'
import { skriftbane, skriftbredde, type Skriftformer } from './skrifter'
import { NIMBUS_SANS } from './skrifter/nimbusSans'
import type { Farge, Primitiv, Tegneliste, Tekst } from './tegneliste'
import { ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT } from './tegneliste'

let nimbus: Skriftformer | null = null

/** Tusendels millimeter holder for alle, og holder fila liten. */
const tall = (v: number): string => {
  const r = Math.round(v * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r)
}

const heks = ([c, m, y, k]: Farge['cmyk']): string =>
  `#${[c, m, y].map((v) => Math.round(255 * (1 - v) * (1 - k)).toString(16).padStart(2, '0')).join('')}`

const xml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Om en delbane er en lukket mangekant, som starttrekanten. */
const erMangekant = (bane: Bane): boolean => bane.at(-1) === LUKK && bane[3] === LINJE

/**
 * En strek uten `LUKK`: den går tilbake til punktet den begynte i, som i OCAD.
 * Livelox legger trykket på plass etter starttrekanten, og kjenner den igjen på
 * de tre hjørnene, så en mangekant skal aldri ha andre punkter enn hjørnene.
 */
function åpnet(bane: Bane): Bane {
  if (bane.at(-1) !== LUKK || bane.length < 7) return bane
  const [, x, y] = bane as [number, number, number]
  const uten = bane.slice(0, -1)
  const [sisteX, sisteY] = uten.slice(-2) as [number, number]
  return Math.hypot(sisteX - x, sisteY - y) > 1e-6 ? [...uten, LINJE, x, y] : uten
}

export function skrivSvg(liste: Tegneliste, farger: Farge[], side: Sideoppsett): string {
  const { utsnitt: u, forstørrelse: k } = side
  const X = (x: number) => tall(side.x + (x - u.minX) * k)
  const Y = (y: number) => tall(side.høyde - side.y - (y - u.minY) * k)
  const bredde = (mm: number) => tall(mm * k)
  const defs: string[] = []

  // En flate lukkes av seg selv, og en lukket strek er åpnet (`åpnet`).
  const d = (bane: Bane): string => {
    const ut: string[] = []
    for (let i = 0; i < bane.length; ) {
      const op = bane[i++]!
      if (op === LUKK) continue
      const punkter: string[] = []
      for (let j = op === KURVE ? 3 : 1; j > 0; j--, i += 2) punkter.push(`${X(bane[i]!)},${Y(bane[i + 1]!)}`)
      ut.push(`${op === FLYTT ? 'M' : op === LINJE ? 'L' : 'C'}${punkter.join(' ')}`)
    }
    return ut.join(' ')
  }

  const tekst = (t: Tekst, farge: string): string => {
    const skrift = { former: (nimbus ??= JSON.parse(NIMBUS_SANS) as Skriftformer), fet: t.fet, kursiv: t.kursiv }
    const cos = Math.cos(t.vinkel)
    const sin = Math.sin(t.vinkel)
    return t.linjer
      .map((linje, i) => {
        const b = skriftbredde(linje, skrift) * t.størrelse
        const langs = t.juster === 'midt' ? -b / 2 : t.juster === 'høyre' ? -b : 0
        const ned = -i * t.linjeavstand
        const bane = skriftbane(linje, skrift, {
          x: t.x + langs * cos - ned * sin,
          y: t.y + langs * sin + ned * cos,
          størrelse: t.størrelse,
          vinkel: t.vinkel,
        })
        if (!bane || bane.length === 0) return ''
        return t.omriss
          ? `<path d="${enkeltbaner(bane).map((b) => d(åpnet(b))).join(' ')}" fill="none" stroke="${farge}" stroke-width="${bredde(t.omriss)}" stroke-linejoin="round"/>`
          : `<path d="${d(bane)}" fill="${farge}"/>`
      })
      .join('')
  }

  /** Om noe i laget står utenfor arket, som det hvite rundt en korridor. */
  const utenfor = (biter: Primitiv[]): boolean =>
    biter.some((p) => {
      if (p.t !== 'strek' && p.t !== 'fyll') return p.t === 'klipp' && utenfor(p.innhold)
      for (let i = 0; i < p.bane.length; ) {
        const op = p.bane[i++]!
        for (let j = op === KURVE ? 3 : op === FLYTT || op === LINJE ? 1 : 0; j > 0; j--, i += 2) {
          const x = p.bane[i]!
          const y = p.bane[i + 1]!
          if (x < u.minX || x > u.maxX || y < u.minY || y > u.maxY) return true
        }
      }
      return false
    })

  const lag = (biter: Primitiv[], farge: string): string => {
    let ut = ''
    for (const p of biter) {
      if (p.t === 'strek') {
        const ende = p.ende === ENDE_RUND ? 'round' : p.ende === 0 ? 'butt' : 'square'
        // Endene i en mangekant møtes i et hjørne, og skal fylle det.
        const endeFor = (del: Bane) => (ende === 'butt' && erMangekant(del) ? 'square' : ende)
        const hjørne = p.hjørne === HJØRNE_RUNDT ? 'round' : p.hjørne === HJØRNE_GJÆRET ? 'miter' : 'bevel'
        for (const del of enkeltbaner(p.bane)) {
          ut +=
            `<path d="${d(åpnet(del))}" fill="none" stroke="${farge}" stroke-width="${bredde(p.bredde)}"` +
            ` stroke-linecap="${endeFor(del)}" stroke-linejoin="${hjørne}"${hjørne === 'miter' ? ` stroke-miterlimit="${GJÆRINGSGRENSE}"` : ''}/>`
        }
      } else if (p.t === 'fyll') {
        ut += `<path d="${d(p.bane)}" fill="${farge}"${p.jevnOdde ? ' fill-rule="evenodd"' : ''}/>`
      } else if (p.t === 'klipp') {
        const innhold = lag(p.innhold, farge)
        if (!innhold) continue
        const id = `k${defs.length}`
        defs.push(`<clipPath id="${id}"><path d="${d(p.klipp)}" clip-rule="evenodd"/></clipPath>`)
        ut += `<g clip-path="url(#${id})">${innhold}</g>`
      } else if (p.t === 'tekst') ut += tekst(p, farge)
      // Bilder hører til arket og kartet, og er ikke med i løypetrykket.
    }
    return ut
  }

  let innhold = ''
  let arkklipp = false
  // Nederst i fargetabellen først, som i PDF-en.
  for (const f of [...farger].sort((a, b) => b.orden - a.orden)) {
    const biter = liste.lag.get(f.nummer)
    if (!biter || biter.length === 0) continue
    const tegnet = lag(biter, heks(f.cmyk))
    if (!tegnet) continue
    const stil = f.blandes ? ' style="mix-blend-mode:multiply"' : ''
    const dekning = f.dekning !== undefined && f.dekning < 1 ? ` opacity="${tall(f.dekning)}"` : ''
    // Ikke alle lesere klipper til arket selv.
    const klippes = utenfor(biter)
    arkklipp ||= klippes
    innhold += `<g${dekning}${stil}${klippes ? ' clip-path="url(#ark)"' : ''}>${tegnet}</g>\n`
  }
  if (arkklipp) {
    const { minX, minY, maxX, maxY } = u
    const ark = [FLYTT, minX, minY, LINJE, maxX, minY, LINJE, maxX, maxY, LINJE, minX, maxY, LUKK]
    defs.push(`<clipPath id="ark"><path d="${d(ark)}"/></clipPath>`)
  }
  const b = tall(side.bredde)
  const h = tall(side.høyde)
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${b}mm" height="${h}mm" viewBox="0 0 ${b} ${h}">\n` +
    `<title>${xml(side.tittel)}</title>\n` +
    (defs.length > 0 ? `<defs>${defs.join('')}</defs>\n` : '') +
    `${innhold}</svg>\n`
  )
}
