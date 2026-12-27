/**
 * Hvilke varianter av hver gaflet løype som sist var krysset av i Utskrift, på
 * enheten og for hvert arrangement. Utskrift lukkes når man går til Løyper, og
 * uten dette sto alle variantene krysset av igjen hver gang.
 */
import { lesJson, skrivJson } from './lagring'

/** Per løype: nøklene som er krysset av, og hvor mange varianter løypa hadde da. */
export type Variantvalg = Record<string, { av: number; nøkler: string[] }>

const nøkkelFor = (id: string) => `utskriftsvarianter:${id}`

export function lesVariantvalg(id: string | null | undefined): Variantvalg {
  if (!id) return {}
  const rå = lesJson<unknown>(nøkkelFor(id))
  if (!rå || typeof rå !== 'object' || Array.isArray(rå)) return {}
  return Object.fromEntries(
    Object.entries(rå as Record<string, unknown>).flatMap(([løype, v]) => {
      const { av, nøkler } = (v ?? {}) as { av?: unknown; nøkler?: unknown }
      if (typeof av !== 'number' || !Array.isArray(nøkler)) return []
      return [[løype, { av, nøkler: nøkler.filter((n): n is string => typeof n === 'string') }]]
    }),
  )
}

export function skrivVariantvalg(id: string | null | undefined, valg: Variantvalg): void {
  if (!id) return
  skrivJson(nøkkelFor(id), Object.keys(valg).length > 0 ? valg : null)
}

/**
 * Kodene til variantene av løypa som sist var krysset av i Utskrift: løperne
 * har de kartene. Tom når ingen er valgt der. Nøklene er `løype@variant`,
 * eventuelt med delen bak (`nøkkel` i UtskriftsmodusHjelpere).
 */
export function skrevneVarianter(id: string | null | undefined, løypeId: string): string[] {
  const foran = `${løypeId}@`
  const koder = (lesVariantvalg(id)[løypeId]?.nøkler ?? []).flatMap((n) =>
    n.startsWith(foran) ? [/^[^#|~]+/.exec(n.slice(foran.length))?.[0] ?? ''] : [],
  )
  return [...new Set(koder.filter(Boolean))]
}
