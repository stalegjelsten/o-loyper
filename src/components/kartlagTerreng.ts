import { useEffect, useRef, type RefObject } from 'react'
import { addProtocol, type Map as MapLibreMap } from 'maplibre-gl'
import type { OcadMapResult } from '../lib/ocadMap'
import {
  flisdybde,
  hentTerreng,
  kartboks,
  SKRÅ,
  terrengflis,
  terrengprojeksjon,
  type Terreng,
} from '../lib/terreng'
import type { Georef } from '../lib/types'

/** Hvor langt terrenget er kommet, til meldingen i kartet. `flatt`: høydene kom ikke, og kartet ligger flatt. */
export type Terrengstatus = 'henter' | 'klart' | 'flatt'

/** 3D i avspillingen: på eller av, og hvor mye høydene overdrives. */
export interface Terrengvalg {
  på: boolean
  georef: Georef | null
  /** 1 er slik terrenget er. */
  overdriv: number
  onStatus?: (status: Terrengstatus | null) => void
}

const PROTOKOLL = 'o-terreng'
/** Høydene og skyggene er hver sin kilde: MapLibre henter dem i ulike zoomnivåer. */
const KILDE = 'terreng'
const SKYGGEKILDE = 'terreng-skygge'
const SKYGGELAG = 'terreng-skygge'
/** Så langt ned kameraet kan legges for hånd: helt vannrett ser man bare åskammen. */
const SKRÅEST = 75
/** Så lenge (ms) kartet bruker på å reise seg og legge seg. */
const REISER_MS = 900
const LEGGER_SEG_MS = 600
/** Disen i det fjerne og himmelen over den, som i kartarkivet utenfor appen. */
const DIS = '#dee6e8'

/** Terrengene flisene hentes fra, på nummeret i adressen. */
const terrengene = new Map<string, { terreng: Terreng; crs: OcadMapResult['crs'] }>()
let nesteNummer = 0
let registrert = false

function registrer() {
  if (registrert) return
  registrert = true
  addProtocol(PROTOKOLL, async ({ url }): Promise<{ data: ImageBitmap }> => {
    const [, nr, z, x, y] = /\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)/.exec(url) ?? []
    const t = terrengene.get(nr)
    // Kartet er tatt ned mens flisa var på vei.
    if (!t) throw new Error('Terrenget er tatt ned.')
    const piksler = 256
    const rgba = terrengflis(t.terreng, t.crs, { z: Number(z), x: Number(x), y: Number(y) }, piksler)
    return {
      data: await createImageBitmap(new ImageData(rgba, piksler, piksler), {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      }),
    }
  })
}

/** Terrenget under et kart, hentet én gang så lenge kartet er åpent. */
const hentede = new WeakMap<OcadMapResult, Promise<Terreng | null>>()

function terrengetFor(mapData: OcadMapResult, georef: Georef | null): Promise<Terreng | null> {
  const husket = hentede.get(mapData)
  if (husket) return husket
  const boks = kartboks(mapData.bounds, mapData.crs)
  const midt = { x: (boks.minX + boks.maxX) / 2, y: (boks.minY + boks.maxY) / 2 }
  const projeksjon = terrengprojeksjon(georef, midt)
  const jobb = projeksjon ? hentTerreng(boks, projeksjon) : Promise.resolve(null)
  hentede.set(mapData, jobb)
  // En henting som feilet, prøves igjen neste gang.
  jobb.catch(() => hentede.delete(mapData))
  return jobb
}

/** Terrenget som ligger i kartet nå, og hvor mye høydene er overdrevet: kameraet spør etter bakken. */
const iKartet = new WeakMap<MapLibreMap, { terreng: Terreng; overdriv: number }>()
export function terrengetI(map: MapLibreMap): { terreng: Terreng; overdriv: number } | undefined {
  return iKartet.get(map)
}

/** De som vil vite når terrenget kommer og går: kameraet som følger en løper. */
const lyttere = new WeakMap<MapLibreMap, Set<() => void>>()
export function vedTerreng(map: MapLibreMap, lytter: () => void): () => void {
  let alle = lyttere.get(map)
  if (!alle) lyttere.set(map, (alle = new Set()))
  alle.add(lytter)
  return () => alle.delete(lytter)
}

/** Kart som legger seg flatt etter 3D, og det som gjør det ferdig med en gang. */
const leggerSeg = new WeakMap<MapLibreMap, () => void>()

/**
 * Legger kartet over terrenget når 3D er på, og reiser det. Kartet, løypa og
 * sporene er de samme lagene som ellers; MapLibre draperer dem over høydene.
 *
 * Når 3D slås av, legger kartet seg flatt før terrenget tas bort: den raske
 * tegneren kan bare tegne et kart som ligger flatt, eller i fliser over terrenget.
 */
export function useTerreng(
  mapRef: RefObject<MapLibreMap | null>,
  valg: Terrengvalg | null | undefined,
  mapData: OcadMapResult,
  /** Retningen kartet skal ha når det legger seg, eller `null` når det skal beholde sin (avspillingen står fortsatt). */
  retning: number | null,
): void {
  const retningRef = useRef(retning)
  retningRef.current = retning
  const på = valg?.på ?? false
  const georef = valg?.georef ?? null
  const overdriv = valg?.overdriv ?? 1
  const statusRef = useRef(valg?.onStatus)
  statusRef.current = valg?.onStatus
  const overdrivRef = useRef(overdriv)
  overdrivRef.current = overdriv

  useEffect(() => {
    const map = mapRef.current
    if (!map || !på) return
    registrer()
    leggerSeg.get(map)?.()
    let aktiv = true
    let nr: string | null = null
    const legg = (terreng: Terreng) => {
      if (!aktiv || map.getSource(KILDE)) return
      nr = String(++nesteNummer)
      terrengene.set(nr, { terreng, crs: mapData.crs })
      const kilde = {
        type: 'raster-dem' as const,
        tiles: [`${PROTOKOLL}://${nr}/{z}/{x}/{y}`],
        tileSize: 256,
        maxzoom: flisdybde(terreng),
        encoding: 'terrarium' as const,
      }
      map.addSource(KILDE, kilde)
      map.addSource(SKYGGEKILDE, kilde)
      // En svak, blålig skygge i lia bort fra sola i nordvest: formen synes alt i
      // 3D, og kartet skal holde seg lyst. Under løypa, som på et trykt kart.
      map.addLayer(
        {
          id: SKYGGELAG,
          type: 'hillshade',
          source: SKYGGEKILDE,
          paint: {
            'hillshade-illumination-direction': 315,
            'hillshade-illumination-anchor': 'map',
            'hillshade-exaggeration': 0.35,
            'hillshade-shadow-color': 'rgba(70, 82, 140, 0.55)',
            'hillshade-highlight-color': 'rgba(255, 255, 255, 0)',
            'hillshade-accent-color': 'rgba(70, 82, 140, 0.12)',
          },
        },
        map.getLayer('kropp') ? 'kropp' : undefined,
      )
      map.setTerrain({ source: KILDE, exaggeration: overdrivRef.current })
      map.setSky({
        'sky-color': '#c4d6e2',
        'horizon-color': DIS,
        'fog-color': DIS,
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.7,
        'fog-ground-blend': 0.75,
      })
      // Bak det fjerneste terrenget er lerretet tomt: der er det dis, som i horisonten.
      map.getContainer().style.backgroundColor = DIS
      iKartet.set(map, { terreng, overdriv: overdrivRef.current })
      map.setMaxPitch(SKRÅEST)
      // Følger kartet en løper, tar kameraet bak hen over (`bakfraKamera`).
      map.easeTo({ pitch: 90 - (SKRÅ * 180) / Math.PI, duration: REISER_MS })
      for (const l of lyttere.get(map) ?? []) l()
    }
    statusRef.current?.('henter')
    const klart = () => {
      terrengetFor(mapData, georef).then(
        (terreng) => {
          if (!aktiv) return
          statusRef.current?.(terreng ? 'klart' : 'flatt')
          if (terreng) legg(terreng)
        },
        (feil) => {
          if (!aktiv) return
          console.error('[terreng]', feil)
          statusRef.current?.('flatt')
        },
      )
    }
    const lastet = Boolean(map.getSource('spor'))
    if (lastet) klart()
    else map.once('load', klart)
    return () => {
      aktiv = false
      statusRef.current?.(null)
      if (!lastet) map.off('load', klart)
      const terrengnr = nr
      if (!terrengnr) return
      iKartet.delete(map)
      let ur: ReturnType<typeof setTimeout> | undefined
      const flatt = {
        pitch: 0,
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        ...(retningRef.current === null ? {} : { bearing: retningRef.current }),
      }
      const taBort = () => {
        clearTimeout(ur)
        leggerSeg.delete(map)
        map.off('remove', taBort)
        try {
          map.jumpTo(flatt)
          map.setTerrain(null)
          // Typen har den ikke med, men uten himmel er det slik den tas bort.
          map.setSky(undefined as never)
          map.getContainer().style.backgroundColor = ''
          map.setMaxPitch(0)
          if (map.getLayer(SKYGGELAG)) map.removeLayer(SKYGGELAG)
          for (const k of [KILDE, SKYGGEKILDE]) if (map.getSource(k)) map.removeSource(k)
        } catch {
          // Kartet kan alt være tatt ned.
        }
        terrengene.delete(terrengnr)
      }
      leggerSeg.set(map, taBort)
      map.once('remove', taBort)
      ur = setTimeout(taBort, LEGGER_SEG_MS + 50)
      try {
        map.setCenterClampedToGround(true)
        map.easeTo({ ...flatt, duration: LEGGER_SEG_MS })
      } catch {
        taBort()
      }
    }
  }, [mapRef, på, georef, mapData])

  useEffect(() => {
    const map = mapRef.current
    const nå = map && iKartet.get(map)
    if (!map || !nå || nå.overdriv === overdriv) return
    iKartet.set(map, { ...nå, overdriv })
    map.setTerrain({ source: KILDE, exaggeration: overdriv })
  }, [mapRef, overdriv])
}
