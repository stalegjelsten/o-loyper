import type { TsjekkiskOppsett, TsjekkiskSlag } from './types'

// Purple Pen har ikke noe slikt, så oppsettet av en tsjekkisk stafett står i
// et eget attributt på grunnløypa, `layout-czech-relay`. Feltene er skilt med
// semikolon: «v» vekslingspunktene, «u» postene som ikke er med i de korte
// løypene, «t» og «k» fram og tilbake og korte løyper (0/1), «p» starten og
// målet som er laget ved hvert vekslingspunkt (post:start:mål), og «l»
// løypene som er laget (slag:løype). Postene er `<control id>`.

export const TSJEKKISKE_SLAG: readonly TsjekkiskSlag[] = ['lang1', 'lang2', 'kort1', 'kort2']

/** Oppsettet med andre id-er på postene og løypene. */
export function medAndreIder(
  o: TsjekkiskOppsett,
  post: (id: string) => string,
  løype: (id: string) => string = (id) => id,
): TsjekkiskOppsett {
  return {
    ...o,
    veksling: o.veksling.map(post),
    utenKort: o.utenKort.map(post),
    punkter: o.punkter.map((p) => ({ post: post(p.post), start: post(p.start), mål: post(p.mål) })),
    løyper: Object.fromEntries(Object.entries(o.løyper).map(([slag, id]) => [slag, løype(id)])),
  }
}

export function oppsettTilAttributt(o: TsjekkiskOppsett): string {
  return [
    `v=${o.veksling.join(',')}`,
    `u=${o.utenKort.join(',')}`,
    `t=${o.tilbake ? 1 : 0}`,
    `k=${o.kort ? 1 : 0}`,
    `p=${o.punkter.map((p) => `${p.post}:${p.start}:${p.mål}`).join(',')}`,
    `l=${TSJEKKISKE_SLAG.flatMap((s) => (o.løyper[s] ? [`${s}:${o.løyper[s]}`] : [])).join(',')}`,
  ].join(';')
}

export function oppsettFraAttributt(tekst: string | null | undefined): TsjekkiskOppsett | undefined {
  if (!tekst) return undefined
  const felt = new Map(
    tekst.split(';').map((d) => {
      const i = d.indexOf('=')
      return [d.slice(0, i).trim(), d.slice(i + 1).trim()] as const
    }),
  )
  const liste = (n: string) => (felt.get(n) ?? '').split(',').map((d) => d.trim()).filter(Boolean)
  const veksling = liste('v')
  if (veksling.length === 0) return undefined
  const løyper: TsjekkiskOppsett['løyper'] = {}
  for (const l of liste('l')) {
    const [slag, id] = l.split(':')
    if (id && (TSJEKKISKE_SLAG as readonly string[]).includes(slag!)) løyper[slag as TsjekkiskSlag] = id
  }
  return {
    veksling,
    utenKort: liste('u'),
    tilbake: felt.get('t') !== '0',
    kort: felt.get('k') === '1',
    punkter: liste('p').flatMap((p) => {
      const [post, start, mål] = p.split(':')
      return post && start && mål ? [{ post, start, mål }] : []
    }),
    løyper,
  }
}
