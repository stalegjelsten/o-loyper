/**
 * Tekst som bokstavformer i Nimbus Sans, URWs utgave av Helvetica: til
 * løypetrykket som SVG, og til numrene i et løypetrykk kartet synes gjennom.
 *
 * Fila har med seg bokstavformene, så den importeres bare der arket skrives
 * (arbeideren), ikke av `loypeTegner.ts`, som også appen bruker.
 */
import { enkeltbaner, FLYTT, LINJE, LUKK, omriss as boksRundt, type Bane } from './bane'
import { FARGE_NUMMER, FARGE_NUMMEROMRISS } from './loypeTegner'
import { skriftbane, skriftbredde, type Skriftformer } from './skrifter'
import { NIMBUS_SANS } from './skrifter/nimbusSans'
import { ENDE_RUND, HJØRNE_RUNDT, type Primitiv, type Tegneliste, type Tekst } from './tegneliste'

let nimbus: Skriftformer | null = null

/** Linjene i teksten som flater, der de skal stå. Tomme linjer er ikke med. */
export function nimbuslinjer(t: Omit<Tekst, 't'>): Bane[] {
  const skrift = { former: (nimbus ??= JSON.parse(NIMBUS_SANS) as Skriftformer), fet: t.fet, kursiv: t.kursiv }
  const cos = Math.cos(t.vinkel)
  const sin = Math.sin(t.vinkel)
  return t.linjer.flatMap((linje, i) => {
    const b = skriftbredde(linje, skrift) * t.størrelse
    const langs = t.juster === 'midt' ? -b / 2 : t.juster === 'høyre' ? -b : 0
    const ned = -i * t.linjeavstand
    const bane = skriftbane(linje, skrift, {
      x: t.x + langs * cos - ned * sin,
      y: t.y + langs * sin + ned * cos,
      størrelse: t.størrelse,
      vinkel: t.vinkel,
    })
    return bane && bane.length > 0 ? [bane] : []
  })
}

/**
 * Gjør numrene klare til at kartet synes gjennom dem (gjennomsiktige eller
 * blandet): det hvite omrisset klippes, så det bare står utenfor sifrene.
 *
 * Omrisset er en strek midt på kanten av sifrene, og halve ligger inni dem.
 * Under et dekkende nummer synes ikke det, men her ville man sett hvitt
 * gjennom tallet i stedet for kartet. Numrene tegnes da også som flater av de
 * samme formene, så hullet passer til dem uansett hvilken Helvetica leseren har.
 */
export function medOmrissUtenforTallene(liste: Tegneliste): void {
  const omriss = liste.lag.get(FARGE_NUMMEROMRISS)
  if (!omriss) return
  liste.lag.set(
    FARGE_NUMMEROMRISS,
    omriss.flatMap((p): Primitiv[] => {
      if (p.t !== 'tekst' || !p.omriss) return [p]
      const bredde = p.omriss
      return nimbuslinjer(p).map((tall) => {
        const b = boksRundt(tall)
        const [x0, y0, x1, y1] = [b.minX - bredde, b.minY - bredde, b.maxX + bredde, b.maxY + bredde]
        return {
          t: 'klipp',
          // Partall-ulik: inne i boksen, men utenfor sifrene (og inni nullen).
          klipp: [FLYTT, x0, y0, LINJE, x1, y0, LINJE, x1, y1, LINJE, x0, y1, LUKK, ...tall],
          innhold: enkeltbaner(tall).map((bane) => ({
            t: 'strek', bane, bredde, ende: ENDE_RUND, hjørne: HJØRNE_RUNDT,
          })),
        }
      })
    }),
  )
  for (const [farge, lag] of liste.lag) {
    if (farge > FARGE_NUMMER || farge <= FARGE_NUMMER - 100) continue
    liste.lag.set(
      farge,
      lag.flatMap((p): Primitiv[] =>
        p.t === 'tekst' ? nimbuslinjer(p).map((bane) => ({ t: 'fyll', bane, jevnOdde: false })) : [p],
      ),
    )
  }
}
