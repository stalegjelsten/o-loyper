/**
 * Strekktidene klokka viser etter et klokkeløp, regnet av serveren når
 * telefonen er i nærheten (`GET /api/klokke/lop/strekk/:n`).
 *
 * Klokka stempler i det den kommer innenfor radiusen, ofte 20 m før posten.
 * Når serveren har lest sporet (`lesSporet` i `stempling.ts`), er hver post
 * flyttet dit sporet var nærmest den, så strekktidene er tiden fra midt i en
 * ring til midt i den neste. Tidene her er de i resultatlista.
 *
 * Med tidene følger hvor langt bak den beste løperen var på hvert strekk, og
 * plassen der, blant dem i samme klasse (`sammenlign`). Har løperen brikketider fra
 * Eventor (`brikkekobling`), er det dem klokka får. Modulen er ren, og
 * importeres av serveren.
 */
import {
  brikkekobling,
  iSammeKlasse,
  plassering,
  sammenlign,
  utenPauser,
  type Løpsløype,
  type Løpsresultat,
} from './klokkelop.ts'

/** Det klokka får: alt per post etter starten, i rekkefølgen løypa har. */
export interface Klokkestrekk {
  /** Tiden fra start til hver post, i sekunder; `null` mangler. */
  t: (number | null)[]
  /** Sekunder bak den beste på strekket inn til posten; `null` uten tid. */
  b: (number | null)[]
  /** Plassen på strekket; `null` uten tid, eller løpt med hjelp. */
  p: (number | null)[]
  /** 1 når tidene er flyttet etter sporet, 2 når de er brikketider. */
  s: 0 | 1 | 2
  /** Plassen i klassen, hvor mange som har fullført, og tiden bak den beste. */
  pl?: number
  av?: number
  bak?: number
  /** I en poengløype: poengsummen og hvor mange poeng bak vinneren. */
  pp?: number
  pb?: number
}

/**
 * Strekktidene til løperen bak resultatet `id`, blant `resultater` i løpet.
 * `fraSporet` sier at serveren har sporet til løperen. `null` når resultatet
 * ikke finnes.
 */
export function klokkestrekk(
  resultater: readonly Løpsresultat[],
  id: string,
  løype: Pick<Løpsløype, 'poster' | 'poeng'>,
  fraSporet: boolean,
  /** Gaflingene, når løypa er gaflet: de andre i klassen kan ha løpt en annen. */
  varianter: readonly Løpsløype[] = [],
): Klokkestrekk | null {
  const eget = resultater.find((r) => r.id === id)
  if (!eget) return null
  const klassen = iSammeKlasse(resultater, eget)
  // Klokkene som har en rad med brikketider, står ikke i tillegg til den.
  const kobling = brikkekobling(klassen)
  // Brikketidene for en annen gafling enn den på klokka passer ikke til postene der.
  const koblet = kobling.get(eget.id) ?? null
  const brikke = koblet?.løype === eget.løype ? koblet : null
  // Uten pausene mellom dragene i en intervalløype.
  const liste = klassen.filter((r) => !kobling.has(r.id) || (r.id === eget.id && !brikke)).map(utenPauser)
  const megId = brikke?.id ?? eget.id
  const tabell = sammenlign(liste, løype, varianter)
  const meg = tabell.find((s) => s.resultat.id === megId)
  if (!meg) return null
  const plass = plassering(liste, megId, løype)
  return {
    t: brikke?.tider ?? meg.resultat.tider,
    b: meg.strekk.map((s) => s.bak),
    p: meg.strekk.map((s) => s.plass),
    s: brikke ? 2 : fraSporet ? 1 : 0,
    ...(plass ? { pl: plass.plass, av: plass.av, bak: plass.bak } : {}),
    ...(plass?.poeng !== undefined ? { pp: plass.poeng, pb: plass.poengbak ?? 0 } : {}),
  }
}
