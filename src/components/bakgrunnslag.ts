import type { LayerSpecification, Map as MapLibreMap } from 'maplibre-gl'
import { forelder, underlag, type Flis, type UnderlagId } from '../lib/bakgrunnskart'
import { haversineM, mmToSynth, mmToWgs84, synthToMm, wgs84ToMm } from '../lib/geo'
import type { MapCrs } from '../lib/geo'
import { sammeKartkropp, type Kartkropp } from '../lib/kartkropp'
import type { Georef } from '../lib/types'
import { KARTLAG, karttegnelaget } from '../lib/karttegnelag'

/**
 * Kartverkets kart, OpenStreetMap, flyfoto eller MapAnt under orienteringskartet.
 *
 * Kartet tegnes i et syntetisk rom (se lib/geo.ts), så bakgrunnen kan ikke være
 * et vanlig rasterlag: hver flis legges ut som et bilde med hjørnene regnet
 * gjennom georefereringen, se `flishjørner` i lib/bakgrunnskart.ts. MapAnt
 * har fliser i UTM 33, ikke web-mercator (`Flisnett`), men legges ut likt. Flisene
 * byttes når kartet har stoppet opp; de gamle blir liggende under til de nye
 * er på plass, så bakgrunnen blinker ikke.
 *
 * Flisene hentes her, ikke av MapLibre, så vi ser når en mangler. Er man
 * zoomet tettere inn enn kilden har fliser for der, hentes flisa ett nivå opp
 * i stedet — og videre opp til noe finnes — og vises forstørret. Det er bedre
 * enn et tomt felt, eller Esri sitt «Map data not yet available».
 */

const PREFIKS = 'bakgrunnsflis-'
/** Flere fliser enn dette på skjermen hentes i et grovere nivå. */
const MAKS_SYNLIGE = 120
/** Fliser som ligger igjen fra før, til de ryddes bort. */
const MAKS_LIGGENDE = 250
/** Så mange nivåer opp letes det etter en flis som finnes. */
const MAKS_NIVÅER_OPP = 6

/** Lagene i orienteringskartet, og egenskapene som styrer dekkevnen deres. */
type Egenskap = Parameters<MapLibreMap['getPaintProperty']>[1]
const DEKKEVNE: Partial<Record<LayerSpecification['type'], Egenskap[]>> = {
  fill: ['fill-opacity'],
  line: ['line-opacity'],
  symbol: ['icon-opacity', 'text-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  raster: ['raster-opacity'],
}

/** Visuell justering av bakgrunnskartet, kjørt rett på GPU i MapLibre. */
export interface BakgrunnJustering {
  /** Dekkevne for bakgrunnskartet (0–1). */
  dekkevne: number
  /** Fargemetning (-1 = gråtoner, 0 = normal, 1 = forsterket). */
  metning: number
  /** Kontrast (-1 til 1, 0 = normal). */
  kontrast: number
  /** Lysstyrke (-0.5 mørkere til +0.5 lysere, 0 = normal). */
  lysstyrke: number
}

export const STANDARD_BAKGRUNN_JUSTERING: BakgrunnJustering = {
  dekkevne: 1,
  metning: 0,
  kontrast: 0,
  lysstyrke: 0,
}

/** Regner om brukerens justeringer til MapLibres raster-egenskaper. */
export function bakgrunnMaling(j: BakgrunnJustering) {
  const dekkevne = Math.max(0, Math.min(1, j.dekkevne))
  const metning = Math.max(-1, Math.min(1, j.metning))
  const kontrast = Math.max(-1, Math.min(1, j.kontrast))
  const lys = Math.max(-0.5, Math.min(0.5, j.lysstyrke))
  return {
    'raster-fade-duration': 0,
    'raster-opacity': dekkevne,
    'raster-saturation': metning,
    'raster-contrast': kontrast,
    'raster-brightness-min': lys > 0 ? lys : 0,
    'raster-brightness-max': lys < 0 ? 1 + lys : 1,
  } as const
}

export interface Bakgrunnslag {
  /** Bytter kilde, eller slår bakgrunnen av med `null`. */
  settKilde: (id: UnderlagId | null) => void
  /** Hvor mye orienteringskartet dekker, fra 0 til 1. */
  settKartdekkevne: (k: number) => void
  /** Justerer gjennomsiktighet, metning, kontrast og lysstyrke på bakgrunnskartet. */
  settJustering: (j: BakgrunnJustering) => void
  /** Avgrenser bakgrunnsflisene til arbeidsområdet, eller hele skjermen med `null`. */
  settKropp: (kropp: Kartkropp | null) => void
  fjern: () => void
}

/**
 * Kobler bakgrunnen til et kart.
 *
 * `erKartlag` sier hvilke lag som er orienteringskartet, og som skal tones ned
 * så bakgrunnen synes gjennom: også lagene redigereren legger til selv, som
 * utkastet.
 */
export function kobleBakgrunnslag(
  kart: MapLibreMap,
  crs: MapCrs,
  georef: Georef,
  erKartlag: (lagId: string, kilde: string | undefined) => boolean,
): Bakgrunnslag {
  let kilde: UnderlagId | null = null
  let dekkevne = 1
  let justering: BakgrunnJustering = STANDARD_BAKGRUNN_JUSTERING
  let kropp: Kartkropp | null = null
  /** Flisene som ligger i kartet, med tidspunktet de sist var i bruk. */
  const liggende = new Map<string, number>()
  /** Zoomnivået til hver flis i kartet, så de grove kan legges under de fine. */
  const nivå = new Map<string, number>()
  /** Bildeadressene flisene vises fra, som må frigis når de fjernes. */
  const bildeadresser = new Map<string, string>()
  /** Adresser som har svart at flisa ikke finnes. */
  const mangler = new Set<string>()
  /** Fliser som hentes nå, så den samme ikke hentes to ganger. */
  const underveis = new Map<string, Promise<boolean>>()
  /** Telles opp ved bytte av kilde, så svar på gamle henteforsøk forkastes. */
  let runde = 0
  /** Dekkevnen lagene hadde i stilen, før vi tonet dem. */
  const opprinnelig = new Map<string, unknown>()
  /** Dekkevnen vi sist satte, så vi ikke setter den samme om igjen. */
  const satt = new Map<string, number>()

  const flisId = (id: UnderlagId, f: Flis) => `${PREFIKS}${id}-${f.z}-${f.x}-${f.y}`

  /** Laget bakgrunnen skal ligge rett under: det første i orienteringskartet. */
  const underLag = (): string | undefined =>
    // Den raske tegneren er et eget lag, som ikke står i stilen kartet gir ut.
    kart.getLayer(KARTLAG)
      ? KARTLAG
      : (kart.getStyle().layers ?? []).find(
          (l) => !l.id.startsWith(PREFIKS) && l.type !== 'background',
        )?.id

  const fjernFlis = (id: string) => {
    try {
      if (kart.getLayer(id)) kart.removeLayer(id)
      if (kart.getSource(id)) kart.removeSource(id)
    } finally {
      liggende.delete(id)
      nivå.delete(id)
      const adresse = bildeadresser.get(id)
      if (adresse) URL.revokeObjectURL(adresse)
      bildeadresser.delete(id)
    }
  }

  /**
   * Laget en flis i zoom `z` skal legges under: den første flisa som er finere,
   * ellers det første laget i orienteringskartet. Slik dekker aldri en grov
   * reserveflis de fine flisene ved siden av.
   */
  const plassFor = (z: number): string | undefined => {
    for (const l of kart.getStyle().layers ?? []) {
      if (l.id.startsWith(PREFIKS) && (nivå.get(l.id) ?? 0) > z) return l.id
    }
    return underLag()
  }

  /**
   * Henter én flis og legger den i kartet. Sier `false` når den ikke finnes,
   * eller ikke kunne hentes.
   */
  const hent = (id: UnderlagId, f: Flis, r: number): Promise<boolean> => {
    const lagId = flisId(id, f)
    const url = underlag(id).nett.url(f)
    if (mangler.has(url)) return Promise.resolve(false)
    const pågår = underveis.get(`${r}:${lagId}`)
    if (pågår) return pågår
    const nøkkel = `${r}:${lagId}`
    const jobb = (async () => {
      let adresse: string | null = null
      try {
        const svar = await fetch(url)
        if (!svar.ok) {
          // 4xx betyr at flisa ikke finnes; en serverfeil kan gå over.
          if (svar.status < 500) mangler.add(url)
          return false
        }
        const blob = await svar.blob()
        if (r !== runde || kart.getSource(lagId)) return true
        adresse = URL.createObjectURL(blob)
        kart.addSource(lagId, {
          type: 'image',
          url: adresse,
          coordinates: underlag(id).nett.hjørner(f).map(([lon, lat]) => tilSynth(lon, lat)) as [
            [number, number],
            [number, number],
            [number, number],
            [number, number],
          ],
        })
        kart.addLayer(
          { id: lagId, type: 'raster', source: lagId, paint: { ...bakgrunnMaling(justering) } },
          plassFor(f.z),
        )
        bildeadresser.set(lagId, adresse)
        nivå.set(lagId, f.z)
        liggende.set(lagId, Date.now())
        adresse = null
        return true
      } catch {
        // Uten nett, eller kartet er revet ned underveis.
        if (adresse) URL.revokeObjectURL(adresse)
        return false
      } finally {
        underveis.delete(nøkkel)
      }
    })()
    underveis.set(nøkkel, jobb)
    return jobb
  }

  /** Legger flisa i kartet, eller den nærmeste grovere som finnes. */
  const legg = async (id: UnderlagId, f: Flis, r: number) => {
    let t: Flis | null = f
    for (let i = 0; t && i <= MAKS_NIVÅER_OPP; i++, t = forelder(t)) {
      const lagId = flisId(id, t)
      if (kart.getSource(lagId)) {
        liggende.set(lagId, Date.now())
        return
      }
      if (await hent(id, t, r)) return
      if (r !== runde) return
    }
  }

  const tilSynth = (lon: number, lat: number): [number, number] => {
    const [x, y] = wgs84ToMm(georef, lat, lon)
    return mmToSynth(x, y, crs)
  }

  const oppdater = () => {
    tone()
    if (!kilde) return
    const nett = underlag(kilde).nett
    const lerret = kart.getCanvas()
    const b = lerret.clientWidth
    const h = lerret.clientHeight
    if (!b || !h) return
    // Skjermens hjørner som ekte posisjon. Kartet kan være dreid mot nord, så
    // alle fire regnes om.
    const ekte = (px: number, py: number) => {
      const ll = kart.unproject([px, py])
      const [x, y] = synthToMm(ll.lng, ll.lat, crs)
      return mmToWgs84(georef, x, y)
    }
    const hjørner = [ekte(0, 0), ekte(b, 0), ekte(b, h), ekte(0, h)]
    const lats = hjørner.map((p) => p.lat)
    const lons = hjørner.map((p) => p.lon)
    const skjermboks = {
      vest: Math.min(...lons),
      øst: Math.max(...lons),
      sør: Math.min(...lats),
      nord: Math.max(...lats),
    }
    const boks = kropp ? klippFlisboks(skjermboks, kropp, georef) : skjermboks
    if (!boks) return
    const v = ekte(0, h / 2)
    const ø = ekte(b, h / 2)
    const mpp = haversineM(v.lat, v.lon, ø.lat, ø.lon) / b
    let z = nett.zoom(mpp, (boks.sør + boks.nord) / 2, window.devicePixelRatio || 1)
    let fliser = nett.dekker(boks, z)
    while (fliser.length > MAKS_SYNLIGE && z > 0) fliser = nett.dekker(boks, --z)

    const nå = Date.now()
    for (const f of fliser) void legg(kilde, f, runde)
    // De eldste flisene som ikke trengs nå, ryddes når det blir for mange.
    if (liggende.size > MAKS_LIGGENDE) {
      const eldst = [...liggende].filter(([, t]) => t < nå).sort((a, c) => a[1] - c[1])
      for (const [id] of eldst.slice(0, liggende.size - MAKS_LIGGENDE)) fjernFlis(id)
    }
  }

  /** Setter dekkevnen på orienteringskartets lag. */
  const tone = () => {
    karttegnelaget(kart)?.settDekkevne(dekkevne)
    for (const l of kart.getStyle().layers ?? []) {
      if (l.id.startsWith(PREFIKS)) continue
      const kildeId = 'source' in l ? (l.source as string) : undefined
      if (!erKartlag(l.id, kildeId)) continue
      for (const egenskap of DEKKEVNE[l.type] ?? []) {
        const nøkkel = `${l.id}|${egenskap}`
        if ((satt.get(nøkkel) ?? 1) === dekkevne) continue
        if (!opprinnelig.has(nøkkel)) {
          opprinnelig.set(nøkkel, kart.getPaintProperty(l.id, egenskap))
        }
        const verdi = skalert(opprinnelig.get(nøkkel), dekkevne)
        if (verdi === null) continue
        kart.setPaintProperty(l.id, egenskap, verdi)
        satt.set(nøkkel, dekkevne)
      }
    }
  }

  kart.on('moveend', oppdater)
  // Lag som kommer til etterpå, som utkastets, får samme dekkevne.
  kart.on('idle', tone)

  return {
    settKilde: (id) => {
      if (id === kilde) return
      kilde = id
      runde++
      for (const l of [...liggende.keys()]) fjernFlis(l)
      oppdater()
    },
    settKartdekkevne: (k) => {
      dekkevne = Math.max(0, Math.min(1, k))
      tone()
    },
    settJustering: (j) => {
      justering = j
      const maling = bakgrunnMaling(j)
      for (const id of liggende.keys()) {
        if (!kart.getLayer(id)) continue
        kart.setPaintProperty(id, 'raster-opacity', maling['raster-opacity'])
        kart.setPaintProperty(id, 'raster-saturation', maling['raster-saturation'])
        kart.setPaintProperty(id, 'raster-contrast', maling['raster-contrast'])
        kart.setPaintProperty(id, 'raster-brightness-min', maling['raster-brightness-min'])
        kart.setPaintProperty(id, 'raster-brightness-max', maling['raster-brightness-max'])
      }
    },
    settKropp: (ny) => {
      if (sammeKartkropp(kropp, ny)) return
      kropp = ny
      runde++
      for (const l of [...liggende.keys()]) fjernFlis(l)
      oppdater()
    },
    fjern: () => {
      runde++
      kart.off('moveend', oppdater)
      kart.off('idle', tone)
      // Kartet kan alt være revet ned; hver flis frigir likevel bildeadressen sin.
      for (const l of [...liggende.keys()]) {
        try {
          fjernFlis(l)
        } catch {
          // Stilen er borte sammen med kartet.
        }
      }
      for (const adresse of bildeadresser.values()) URL.revokeObjectURL(adresse)
      bildeadresser.clear()
      try {
        dekkevne = 1
        tone()
      } catch {
        // Stilen er borte sammen med kartet.
      }
    },
  }
}

/**
 * En dekkevne fra stilen ganget med `k`. Et tall eller et vanlig uttrykk kan
 * ganges; et zoomuttrykk må stå øverst i MapLibre, og blir derfor stående.
 */
export function skalert(opprinnelig: unknown, k: number): unknown {
  if (opprinnelig === undefined || opprinnelig === null) return k
  if (typeof opprinnelig === 'number') return opprinnelig * k
  if (Array.isArray(opprinnelig)) {
    if (JSON.stringify(opprinnelig).includes('"zoom"')) return null
    return k === 1 ? opprinnelig : ['*', opprinnelig, k]
  }
  return null
}

/**
 * Klipper flisutsnittet mot arbeidsområdet (`kropp`), slik at ingen
 * bakgrunnsfliser hentes utenfor det. Returnerer `null` når skjermen og
 * arbeidsområdet ikke overlapper.
 */
export function klippFlisboks(
  skjerm: { vest: number; øst: number; sør: number; nord: number },
  kropp: Kartkropp,
  georef: Georef,
): { vest: number; øst: number; sør: number; nord: number } | null {
  const hjørner = [
    mmToWgs84(georef, kropp.minX, kropp.minY),
    mmToWgs84(georef, kropp.maxX, kropp.minY),
    mmToWgs84(georef, kropp.maxX, kropp.maxY),
    mmToWgs84(georef, kropp.minX, kropp.maxY),
  ]
  const vest = Math.max(skjerm.vest, Math.min(...hjørner.map((p) => p.lon)))
  const øst = Math.min(skjerm.øst, Math.max(...hjørner.map((p) => p.lon)))
  const sør = Math.max(skjerm.sør, Math.min(...hjørner.map((p) => p.lat)))
  const nord = Math.min(skjerm.nord, Math.max(...hjørner.map((p) => p.lat)))
  if (vest >= øst || sør >= nord) return null
  return { vest, øst, sør, nord }
}
