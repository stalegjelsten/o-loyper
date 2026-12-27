/**
 * Det som ikke ble som bedt om, sagt én gang for hver ting og ikke for hvert
 * ark: mangler kartet en skrift, mangler den gjerne på arkene til alle de 128
 * variantene av en gaflet løype. Gjelder det ett eller noen få ark, står
 * navnene på dem; ellers hvor mange det er.
 */
export interface Arkadvarsel {
  /** Arket eller løypa advarselen gjelder. */
  om: string
  tekst: string
}

/** Flere ark enn dette nevnes med antall, ikke navn. */
const MAKS_NAVN = 3

/** `antall` er hvor mange ark som ble laget, og `slag` hva de heter («bilder», «løyper»). */
export function samledeAdvarsler(advarsler: readonly Arkadvarsel[], antall: number, slag: string): string[] {
  const perTekst = new Map<string, Set<string>>()
  for (const { om, tekst } of advarsler) {
    const navn = perTekst.get(tekst) ?? new Set<string>()
    navn.add(om)
    perTekst.set(tekst, navn)
  }
  return [...perTekst].map(([tekst, om]) => {
    if (antall > 1 && om.size === antall) return `Alle ${slag}: ${tekst}`
    if (om.size <= MAKS_NAVN) return `${[...om].join(', ')}: ${tekst}`
    return `${om.size} av ${antall} ${slag}: ${tekst}`
  })
}
