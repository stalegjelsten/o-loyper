import { useLayoutEffect, type RefObject } from 'react'

/**
 * Kartet ut til kanten av telefonen.
 *
 * På en iPhone 13 mini er skjermen 812 punkter høy, og klokka øverst og
 * adressefeltet (eller streken) nederst tar 84–148 av dem. Kartet skal ligge
 * bak dem, og knappene over kartet innenfor det som er fritt.
 *
 * To ting må til, og de er uavhengige av hverandre:
 *
 * 1. `useKartUnderLinjene`: kartet går bak appens egne linjer øverst og
 *    nederst. Linjene og ruta mellom dem står i vanlig flyt; bare selve kartet
 *    strekkes ut over ruta, så alt som ligger oppå det (knapper, meldinger,
 *    paneler), står der det alltid har stått.
 * 2. `useHelskjerm`: siden går bak feltene til Safari.
 */

/**
 * Hvor langt siden er rullet ned i Safari, så toppen av den ligger bak klokka.
 * Romslig nok til klokkefeltet på alle iPhone-er; det som er for mye, ligger
 * bare utenfor skjermen.
 */
const TOPP_PX = 64

/** Bredere enn dette (den korte siden) er det et nettbrett. */
const TELEFON_PX = 500

function erSafariPåTelefon(): boolean {
  if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) return false
  // Bare iOS har egenskapen.
  if (!CSS.supports('-webkit-touch-callout', 'none')) return false
  // Fra hjemskjermen er det ingen felt å gå bak: der fyller appen skjermen, og
  // `--topp` og `--bunn` sier hva som er dekket.
  if ((navigator as { standalone?: boolean }).standalone) return false
  return Math.min(screen.width, screen.height) < TELEFON_PX
}

/**
 * Merker siden når appen er åpnet fra hjemskjermen på iPhone eller iPad, så
 * stilene kan gi den hele skjermen (`html.hjemskjerm`). Kalles før appen
 * tegnes. `navigator.standalone` finnes bare der, og virker også for den som
 * la appen på hjemskjermen før den hadde et manifest.
 */
export function merkHjemskjerm(): void {
  if (typeof navigator === 'undefined') return
  if ((navigator as { standalone?: boolean }).standalone) {
    document.documentElement.classList.add('hjemskjerm')
  }
}

function erSkrivefelt(el: Element | null): boolean {
  if (!el) return false
  if (el.matches('textarea, select, [contenteditable]')) return true
  return el.matches('input') && !el.matches('[type=checkbox], [type=radio], [type=range], [type=button], [type=file]')
}

/**
 * Lar siden gå bak klokka og adressefeltet i Safari på iPhone.
 *
 * Safari tegner bare vanlig sideinnhold bak feltene sine, aldri en side med
 * `overflow: hidden`, og ingen enhet i CSS rekker ut til kanten: `lvh` slutter
 * midt i adressefeltet og `dvh` over det. Siden gjøres derfor så høy som
 * skjermen og litt til, og rulles ned det lille, så toppen ligger bak klokka.
 * `#root` står i det som er fritt (`100dvh`), og `--ute-topp` og `--ute-bunn`
 * sier hvor langt kartet kan gå ut over det. Fingeren ruller ikke siden
 * (`touch-action` på `body`); lister og dialoger ruller for seg selv.
 *
 * Bare i stående retning. Liggende er feltene lave, og hakket står på siden.
 */
export function useHelskjerm(på: boolean): void {
  useLayoutEffect(() => {
    if (!på || !erSafariPåTelefon()) return
    const rot = document.documentElement
    const stående = window.matchMedia('(orientation: portrait)')
    let ramme = 0

    const tilTopp = () => {
      if (!rot.classList.contains('helskjerm')) return
      // Med tastaturet oppe ruller Safari siden for å vise feltet det skrives
      // i. Da må den få stå til feltet slippes.
      if (erSkrivefelt(document.activeElement)) return
      if (Math.abs(window.scrollY - TOPP_PX) > 0.5) window.scrollTo(0, TOPP_PX)
    }
    const sett = () => {
      const med = stående.matches
      rot.classList.toggle('helskjerm', med)
      if (!med) return
      rot.style.setProperty('--skjerm', `${Math.max(screen.width, screen.height)}px`)
      rot.style.setProperty('--ute-topp', `${TOPP_PX}px`)
      cancelAnimationFrame(ramme)
      ramme = requestAnimationFrame(tilTopp)
    }
    // Etter at tastaturet er borte, står siden rullet dit Safari la den.
    const etterFelt = () => window.setTimeout(tilTopp, 120)
    let hvile = 0
    const vedRulling = () => {
      window.clearTimeout(hvile)
      hvile = window.setTimeout(tilTopp, 80)
    }

    sett()
    stående.addEventListener('change', sett)
    window.addEventListener('resize', sett)
    window.addEventListener('pageshow', sett)
    window.addEventListener('scroll', vedRulling, { passive: true })
    document.addEventListener('focusout', etterFelt)
    return () => {
      cancelAnimationFrame(ramme)
      window.clearTimeout(hvile)
      stående.removeEventListener('change', sett)
      window.removeEventListener('resize', sett)
      window.removeEventListener('pageshow', sett)
      window.removeEventListener('scroll', vedRulling)
      document.removeEventListener('focusout', etterFelt)
      rot.classList.remove('helskjerm')
      for (const navn of ['--skjerm', '--ute-topp']) rot.style.removeProperty(navn)
      window.scrollTo(0, 0)
    }
  }, [på])
}

/**
 * Måler hvor mye linjene øverst og nederst tar av `ref` (en `.app`), og setter
 * det som `--kart-over` og `--kart-under` på den, så kartet kan gå bak dem.
 *
 * Ruta mellom linjene er `.innhold`. Den måles framfor å regnes, siden en
 * beskjed under toppbaren (et avvik, en ny versjon) gjør den lavere.
 */
export function useKartUnderLinjene(ref: RefObject<HTMLElement | null>, på: boolean): void {
  useLayoutEffect(() => {
    const app = ref.current
    if (!app || !på || typeof ResizeObserver === 'undefined') return
    const mål = () => {
      const innhold = [...app.children].find((el) => el.classList.contains('innhold'))
      if (!innhold) return
      const a = app.getBoundingClientRect()
      const i = innhold.getBoundingClientRect()
      if (a.height === 0) return
      app.style.setProperty('--kart-over', `${Math.max(0, Math.round(i.top - a.top))}px`)
      app.style.setProperty('--kart-under', `${Math.max(0, Math.round(a.bottom - i.bottom))}px`)
    }
    mål()
    const observatør = new ResizeObserver(mål)
    observatør.observe(app)
    for (const el of app.children) if (el.classList.contains('innhold')) observatør.observe(el)
    return () => {
      observatør.disconnect()
      app.style.removeProperty('--kart-over')
      app.style.removeProperty('--kart-under')
    }
  })
}

/** Det som er dekket av appens linjer og telefonens felt, i piksler av kartet. */
export interface Dekket {
  topp: number
  bunn: number
}

/**
 * Hvor mye av kartet som ligger bak linjene. Kartet står i ruta mellom dem og
 * strekker seg ut over den, så forskjellen på de to er det som er dekket.
 */
export function dekketAvLinjene(kart: HTMLElement): Dekket {
  // På en telefon ligger kartet i et element som flyttes mellom fanene
  // (components/DeltKart.tsx), så ruta er ikke alltid rett over det.
  const rute = kart.closest('.kartflate') ?? kart.parentElement
  if (!rute) return { topp: 0, bunn: 0 }
  const k = kart.getBoundingClientRect()
  const r = rute.getBoundingClientRect()
  // En rute uten egen høyde er bare en holder; da er det kartet som er ruta.
  if (k.height === 0 || r.height === 0) return { topp: 0, bunn: 0 }
  return {
    topp: Math.max(0, r.top - k.top),
    bunn: Math.max(0, k.bottom - r.bottom),
  }
}

/** Luft rundt et utsnitt som skal fram i kartet, utenom det linjene dekker. */
export function luftRundt(kart: HTMLElement, luft = 24) {
  const { topp, bunn } = dekketAvLinjene(kart)
  return { top: luft + topp, bottom: luft + bunn, left: luft, right: luft }
}
