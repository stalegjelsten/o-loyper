import { useEffect, type RefObject } from 'react'
import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import type { Point } from '../lib/annotations'
import { vinkelsteg } from '../lib/avspilling'
import { visningskode } from '../lib/control'
import { mmToSynth, papirnord } from '../lib/geo'
import { kartMm, normMmSomLinjebredde, normMmTilPiksler, normmål, nummeromriss, strekluft, type Paatrykk } from '../lib/kartnorm'
import { retningUtFraPost, starttrekanter, trekantretninger } from '../lib/loypedeler'
import type { OcadMapResult } from '../lib/ocadMap'
import { KODEANDEL, NUMMERVINKLER, nummerSkrift, type PlassertNummer } from '../lib/postnummer'
import { STATE_COLORS, radiusKartMm, ringPiksler, ringSvg, ringVisningsskala, ringbuer } from '../lib/postsymbol'
import { ringklippSomTegnes } from '../lib/ringklipp'
import { SAMLET_GRENSE_MM, målringklipp, startVedMål } from '../lib/startmaal'
import type { Control, ControlStatus } from '../lib/types'
import { settKildedata } from './kartkilde'
import type { MapViewProps } from './MapView'

/** Fargen på postringene og numrene som tegnes i kartet under avspillingen. */
export const AVSPILLING_POSTFARGE = '#b0009e'
/** Skriftstørrelsen (CSS-piksler) postnumrene tegnes i som bilder; skaleres med zoomen. */
const NUMMERBILDE_PX = 32

/** Et postnummer som bilde til symbollaget, lilla med en tynn hvit kant. */
function nummerbilde(tekst: string): ImageData {
  const skala = 2
  const font = `400 ${NUMMERBILDE_PX * skala}px system-ui, sans-serif`
  const lerret = document.createElement('canvas')
  const ctx = lerret.getContext('2d')!
  ctx.font = font
  const kant = NUMMERBILDE_PX * skala * 0.12
  const b = Math.ceil(ctx.measureText(tekst).width + kant * 2 + 2)
  const h = Math.ceil(NUMMERBILDE_PX * skala * 1.2 + kant * 2)
  lerret.width = b
  lerret.height = h
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = kant * 2
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.strokeText(tekst, b / 2, h / 2)
  ctx.fillStyle = AVSPILLING_POSTFARGE
  ctx.fillText(tekst, b / 2, h / 2)
  return ctx.getImageData(0, 0, b, h)
}

/**
 * Om ringen viser postkoden framfor et løypenummer: når alle postene vises,
 * og for poster utenfor løypa. Kodene står da mindre, se `KODEANDEL`.
 */
export function viserKode(
  control: Control,
  sequence: ReadonlyMap<string, number | readonly number[]>,
  etiketter?: ReadonlyMap<string, string>,
): boolean {
  if (control.kind === 'start' || control.kind === 'finish') return false
  return etiketter?.get(control.id) === undefined && sequence.get(control.id) === undefined
}

export function labelFor(
  control: Control,
  sequence: ReadonlyMap<string, number | readonly number[]>,
  status?: ControlStatus,
  etiketter?: ReadonlyMap<string, string>,
): string {
  if (control.kind === 'start') return ''
  if (control.kind === 'finish') return ''
  const overstyrt = etiketter?.get(control.id)
  if (overstyrt !== undefined) return overstyrt
  const n = sequence.get(control.id)
  // Vises alle poster på én gang, står postkoden ved ringen. Er den rettet i
  // felt, er det den rettede koden som skal stå — det er den som henger ute.
  if (n === undefined) return visningskode(control, status) ?? ''
  return typeof n === 'number' ? String(n) : n.join('/')
}

/**
 * Hvilken vei en retning i kartets millimeter peker på skjermen, i grader mot
 * klokka fra høyre. Måles ved å projisere et lite steg i den retningen, så
 * eventuell dreining mellom kartfila og kartrommet blir med.
 */
function skjermretning(
  map: MapLibreMap,
  p: { x: number; y: number },
  grader: number,
  crs: OcadMapResult['crs'],
): number {
  const v = (grader * Math.PI) / 180
  const a = map.project(mmToSynth(p.x, p.y, crs))
  const b = map.project(mmToSynth(p.x + Math.cos(v), p.y + Math.sin(v), crs))
  return (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI
}

type Kartprop = 'paatrykk' | 'controls' | 'positionOf' | 'ekstraMål' | 'klyper' | 'sequence' | 'løypeklipp' | 'kartbytteStartId' | 'dragstarter' | 'etiketter' | 'statuses' | 'selectedId' | 'nummerplass' | 'legs' | 'avspilling' | 'showLegs' | 'valgtePoster' | 'nummerhåndtak' | 'moveMode' | 'minePoster' | 'ekstraPoster' | 'svakt'

/**
 * Postringene i kartet: ringene med nummer som elementer over kartet (de kan
 * trykkes på og dras), dreid med kartet og holdt i kartnormens størrelse, og
 * de samme ringene som lag i kartet under avspillingen.
 */
export function usePostlag(
  mapRef: RefObject<MapLibreMap | null>,
  lag: Required<Pick<MapViewProps, 'positionOf' | 'paatrykk' | 'controls' | 'sequence' | 'statuses' | 'ekstraPoster' | 'legs' | 'moveMode'>> &
    Pick<MapViewProps, Exclude<Kartprop, 'positionOf' | 'paatrykk' | 'controls' | 'sequence' | 'statuses' | 'ekstraPoster' | 'legs' | 'moveMode'>> & {
      mapData: OcadMapResult
      plukkModus: boolean
      /** Postene som kan dras i ringen med mus, se `DragHandle.ringFor`. */
      ringposter: ReadonlySet<string>
      nummerplasser: ReadonlyMap<string, PlassertNummer>
      /** Ringene som står over kartet, etter post. Eies av kartet, som tømmer dem når det rives ned. */
      markersRef: RefObject<Map<string, Marker>>
      /** Midten av hvert postnummer i kartet, i kartmillimeter, til draget i nummeret. */
      nummermidtRef: RefObject<Map<string, Point>>
      handlers: RefObject<{
        onSelect: NonNullable<MapViewProps['onSelect']>
        nummerhåndtak: MapViewProps['nummerhåndtak']
      }>
      ringgrepRef: RefObject<Map<string, { id: string; point: Point }>>
      paatrykkRef: RefObject<Paatrykk>
      /** Draget med musa i en ring eller et nummer, se `ringdrag` i MapView. */
      ringdrag: (
        kart: MapLibreMap,
        el: HTMLElement,
        ev: PointerEvent,
        id: string,
        start: Point,
        klasse: string,
        etterSlipp: () => void,
        skala?: number,
      ) => void
    },
): void {
  const {
    mapData,
    plukkModus,
    nummerplasser,
    markersRef,
    nummermidtRef,
    handlers,
    ringgrepRef,
    paatrykkRef,
    ringdrag,
    paatrykk,
    controls,
    positionOf,
    ekstraMål,
    klyper,
    sequence,
    løypeklipp,
    kartbytteStartId,
    dragstarter,
    etiketter,
    statuses,
    selectedId,
    nummerplass,
    legs,
    avspilling,
    showLegs,
    valgtePoster,
    ringposter,
    nummerhåndtak,
    moveMode,
    minePoster,
    ekstraPoster,
    svakt,
  } = lag
  const etikettFor = (control: Control) =>
    klyper?.etiketter.get(control.id) ??
    labelFor(control, sequence, statuses.get(control.id), etiketter)
  const visKode = (control: Control) =>
    !klyper?.etiketter.has(control.id) && viserKode(control, sequence, etiketter)
  // --- Postringer ---
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const markers = markersRef.current
    const løypeListe = [
      ...controls,
      ...(ekstraMål && !controls.some((c) => c.id === ekstraMål.id) ? [ekstraMål] : []),
      ...(klyper?.poster ?? []),
    ]
    const iLøypa = new Set(løypeListe.map((c) => c.id))
    const ekstra = ekstraPoster.filter((c) => !iLøypa.has(c.id))
    const alle = ekstra.length > 0 ? [...løypeListe, ...ekstra] : løypeListe
    const wanted = new Set(alle.map((c) => c.id))
    const indeksPerId = showLegs
      ? new Map(controls.map((c, i) => [c.id, i]))
      : null
    const zoom = map.getZoom()
    const norm = normmål(paatrykk)
    const perNormMm = kartMm(1, paatrykk)
    // Postene i løypa (eller alle, i Alle poster) klippes der ringene møtes;
    // de dempede postene utenfor løypa har bare sine egne klipp.
    const ringklipp = ringklippSomTegnes(
      løypeListe,
      løypeklipp ? { ringklipp: løypeklipp } : null,
      radiusKartMm('normal', paatrykk),
      positionOf,
    )
    // Start og mål som går inn i hverandre: ett symbol der målet står når de
    // står nesten på samme sted (starten beholder klikkflaten, så den kan
    // velges og flyttes), ellers klippes målringene rundt trekanten.
    const startTrekantR = kartMm(norm.start / Math.sqrt(3), paatrykk)
    const vedMål = startVedMål(løypeListe, positionOf, {
      samlet: kartMm(SAMLET_GRENSE_MM, paatrykk),
      overlapp:
        kartMm(norm.målYtre / 2 + norm.strek + strekluft(paatrykk), paatrykk) + startTrekantR,
    })
    const samletStart = new Set(vedMål.filter((v) => v.samlet).map((v) => v.startId))
    const startVed = new Map(vedMål.map((v) => [v.målId, v]))
    const perId = new Map(løypeListe.map((c) => [c.id, c]))

    for (const [id, marker] of markers) {
      if (!wanted.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }

    for (const control of alle) {
      const erEkstra = !iLøypa.has(control.id)
      const pos = positionOf(control)
      const lngLat = mmToSynth(pos.x, pos.y, mapData.crs)
      const state = statuses.get(control.id)?.state ?? 'planlagt'
      const selected = control.id === selectedId
      // Posten flyttes med håndtaket, ikke ved å dra i ringen — men ringen
      // viser at flyttingen pågår.
      const draggable = selected && moveMode

      let marker = markers.get(control.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'postring'
        // Klikket som kommer etter et drag i ringen eller tallet, er ikke et
        // trykk på posten.
        let sluppet = -Infinity
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          if (performance.now() - sluppet < 400) return
          handlers.current.onSelect(control.id)
        })
        // Nummeret til den valgte posten dras rett i tallet med musa (eller
        // pennen), og en valgt post dras i ringen. En finger panorerer kartet som før: tallet står
        // tett ved ringen, og ville ellers fanget draget hver gang man tok i
        // kartet ved en post — med finger flyttes posten med knotten.
        el.addEventListener('pointerdown', (ev) => {
          if (ev.pointerType === 'touch' || ev.button !== 0) return
          if (!(ev.target instanceof Element)) return
          const påTallet = Boolean(ev.target.closest('.postnummer-grep'))
          const kart = mapRef.current
          if (!kart) return
          let id: string | null | undefined
          let start: Point | undefined
          if (påTallet) {
            id = handlers.current.nummerhåndtak?.(control.id)
            start = nummermidtRef.current.get(control.id)
          } else {
            const grep = ringgrepRef.current.get(control.id)
            id = grep?.id
            start = grep?.point
          }
          if (!id || !start) return
          // Uten dette ville kartet panorert under draget: MapLibre ser bare
          // musehendelsene, som ikke sendes når pekeren er tatt.
          ev.preventDefault()
          ev.stopPropagation()
          const skala = påTallet
            ? ringVisningsskala(control.kind, paatrykkRef.current, kart.getZoom())
            : 1
          ringdrag(
            kart,
            el,
            ev,
            id,
            start,
            påTallet ? 'drar-nummer' : 'drar-post',
            () => {
              sluppet = performance.now()
            },
            skala,
          )
        })
        // Uten avrunding til hele piksler: ellers rister ringene mot kartet
        // når det glir sakte, som når avspillingen følger en løper.
        marker = new Marker({ element: el, draggable: false, subpixelPositioning: true })
          .setLngLat(lngLat)
          .addTo(map)
        markers.set(control.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }

      // Under kalibrering og tegning skal hvert klikk treffe kartet. Ellers
      // ville en postring stjålet trykket — og det er nettopp ved en post man
      // gjerne står når kartet skal kalibreres, og nettopp på en post pila
      // oftest skal peke. Unntaket er en post verktøyet selv lar deg dra, som de to
      // i strekket det ses på i «Veivalg».
      const el = marker.getElement()
      const flyttbar = ringposter.has(control.id)
      el.classList.toggle('gjennomtrykk', plukkModus && !flyttbar)
      el.classList.toggle('flyttbar', flyttbar)
      el.dataset.kind = control.kind
      const huketAv = valgtePoster?.has(control.id) ?? false

      const utenfor = erEkstra && !selected
      el.classList.toggle('utenfor', utenfor)
      el.classList.toggle('dempet', !utenfor && Boolean(selectedId) && !selected && !huketAv)

      const plass = nummerplasser.get(control.id)
      const skjultAvValg = Boolean(
        selectedId && plass?.dekker.includes(selectedId),
      )

      const flyttet = nummerplass?.[control.id]
      const midt = flyttet ?? plass?.midt
      if (midt) nummermidtRef.current.set(control.id, { x: pos.x + midt.x, y: pos.y + midt.y })
      else nummermidtRef.current.delete(control.id)
      const nummerGrep = Boolean(midt && !plukkModus && nummerhåndtak?.(control.id))
      const egenPlass = midt ? { x: midt.x / perNormMm, y: midt.y / perNormMm } : undefined
      const nummerskala = visKode(control) ? KODEANDEL : 1
      const erKartbytteStart = Boolean(kartbytteStartId && control.id === kartbytteStartId)
      const ved = erEkstra ? undefined : startVed.get(control.id)
      const startposten = ved ? perId.get(ved.startId) : undefined
      const startOppå = ved?.samlet ? startposten : undefined
      const indeksILøype = indeksPerId?.get(startposten?.id ?? control.id) ?? -1
      const utRetning =
        indeksILøype >= 0 ? retningUtFraPost(controls, indeksILøype, legs, positionOf) : null
      let råRetning: number | undefined
      if (control.orientation !== undefined) {
        råRetning = control.orientation
      } else if (control.kind === 'map-issue' && utRetning !== null) {
        råRetning = (utRetning + 90) % 360
      } else if (
        (control.kind === 'start' ||
          control.kind === 'map-exchange' ||
          erKartbytteStart ||
          startOppå) &&
        utRetning !== null
      ) {
        råRetning = utRetning
      }
      // En start løypa går ut fra to ganger, får en trekant for hver vei.
      const flereVeier =
        control.kind === 'start' && indeksILøype >= 0 && control.orientation === undefined
          ? starttrekanter(controls, control.id, legs, positionOf).filter((v) => v !== råRetning)
          : []
      const påSkjermen = (v: number) =>
        skjermretning(map, pos, v, mapData.crs) + papirnord(mapData.crs) - map.getBearing()
      // Start- og stopp-post i en intervalløype: en trekant for hvert drag ut.
      const dragretninger = (
        erEkstra ? [] : trekantretninger(controls, control.id, dragstarter?.get(control.id) ?? [], legs, positionOf)
      ).map(påSkjermen)
      const skjulSymbol =
        (!erEkstra && samletStart.has(control.id)) ||
        (control.kind === 'map-issue' &&
          showLegs &&
          !erEkstra &&
          (control.kartutdelingPlass ?? 'start') !== 'start')
      const opts = {
        kind: control.kind,
        retning:
          råRetning !== undefined
            ? // Som med papirnord opp: ringen dreies med kartet i CSS (`--kartdreining`).
              skjermretning(map, pos, råRetning, mapData.crs) + papirnord(mapData.crs) - map.getBearing()
            : undefined,
        flereRetninger: flereVeier.map(påSkjermen),
        label:
          skjultAvValg || erKartbytteStart
            ? ''
            : etikettFor(control),
        labelVinkel: plass?.vinkel ?? NUMMERVINKLER[0],
        labelPlass: egenPlass,
        color: STATE_COLORS[state],
        selected,
        draggable,
        ferdig: state === 'prøveløpt' || state === 'innhentet',
        min: minePoster?.has(control.id) ?? false,
        valgt: huketAv,
        ringklipp: erEkstra ? control.ringklipp : ringklipp.get(control.id),
        kartbytteStart: erKartbytteStart,
        dragretninger,
        skjulSymbol,
        startInni: Boolean(startOppå),
        målklipp:
          startposten && !ved?.samlet
            ? målringklipp(
                pos,
                positionOf(startposten),
                startposten.orientation ?? utRetning ?? 90,
                {
                  ytre: kartMm(norm.målYtre / 2, paatrykk),
                  indre: kartMm(norm.målIndre / 2, paatrykk),
                  trekantR: startTrekantR,
                  avstand: kartMm(norm.strek + strekluft(paatrykk), paatrykk),
                },
              )
            : undefined,
        norm,
        nummerskala,
        nummerGrep,
        nummeromriss: nummeromriss(paatrykk),
        px: ringPiksler(control.kind, paatrykk, zoom),
      }
      const ringklippSig = opts.ringklipp
        ? opts.ringklipp.map((k) => `${k.fra},${k.til}`).join(';')
        : ''
      const signatur = [
        opts.kind,
        opts.label,
        opts.labelVinkel,
        egenPlass ? `${egenPlass.x.toFixed(3)},${egenPlass.y.toFixed(3)}` : '',
        opts.retning !== undefined ? Math.round(opts.retning) : '',
        opts.flereRetninger.map(Math.round).join(','),
        opts.color,
        opts.selected,
        opts.draggable,
        opts.ferdig,
        opts.min,
        opts.valgt,
        ringklippSig,
        opts.kartbytteStart ? 1 : 0,
        opts.dragretninger.map(Math.round).join(','),
        opts.skjulSymbol ? 1 : 0,
        opts.startInni ? 1 : 0,
        opts.målklipp
          ? [...opts.målklipp.ytre, ...opts.målklipp.indre].map((k) => `${k.fra},${k.til}`).join(';')
          : '',
        opts.norm.norm,
        opts.norm.postring,
        opts.norm.strek,
        opts.norm.nummer,
        opts.norm.symbolskala,
        opts.nummerskala,
        opts.nummerGrep ? 1 : 0,
        opts.nummeromriss,
        opts.draggable ? Math.round(opts.px) : '',
      ].join('|')

      if (el.dataset.signatur !== signatur) {
        el.dataset.signatur = signatur
        el.innerHTML = ringSvg(opts)
      } else {
        const svg = el.firstElementChild as SVGElement | null
        if (svg) {
          svg.setAttribute('width', String(opts.px))
          svg.setAttribute('height', String(opts.px))
        }
      }
    }
  }, [
    controls,
    ekstraPoster,
    positionOf,
    statuses,
    sequence,
    etiketter,
    nummerplasser,
    selectedId,
    moveMode,
    mapData,
    plukkModus,
    paatrykk,
    minePoster,
    valgtePoster,
    nummerplass,
    løypeklipp,
    kartbytteStartId,
    dragstarter,
    ekstraMål,
    klyper,
    showLegs,
    legs,
    nummerhåndtak,
    ringposter,
  ])

  // --- Ringene dreies med kartet ---
  //
  // Postringene er elementer over kartet, tegnet med papirnord opp. Når kartet
  // dreies (under avspillingen), dreies de med (`--kartdreining` i CSS), så
  // nummeret står der det står i løypa, og tallet dreies tilbake så det står rett.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const beholder = map.getContainer()
    const sett = () => {
      const d = vinkelsteg(papirnord(mapData.crs), map.getBearing())
      beholder.style.setProperty('--kartdreining', `${(-d).toFixed(3)}deg`)
    }
    sett()
    map.on('rotate', sett)
    return () => {
      map.off('rotate', sett)
    }
  }, [mapData])

  // Under avspillingen tones ringene ned og blandes inn, så sporet synes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const beholder = map.getContainer()
    beholder.classList.toggle('avspilles', Boolean(avspilling))
    return () => {
      beholder.classList.remove('avspilles')
    }
  }, [avspilling])

  // --- Postringene i kartet under avspillingen ---
  //
  // Under avspillingen tegnes ringene og numrene som lag i kartet, under
  // sporene, så sporet ligger over dem (elementene over kartet skjules,
  // `.avspilles .postring`). De tegnes én gang, og koster ingenting mens tiden går.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const features: GeoJSON.Feature[] = []
    if (avspilling) {
      const norm = normmål(paatrykk)
      const løypeListe = [
        ...controls,
        ...(ekstraMål && !controls.some((c) => c.id === ekstraMål.id) ? [ekstraMål] : []),
        ...(klyper?.poster ?? []),
      ]
      const ringklipp = ringklippSomTegnes(
        løypeListe,
        løypeklipp ? { ringklipp: løypeklipp } : null,
        radiusKartMm('normal', paatrykk),
        positionOf,
      )
      // Om posten som tegnes nå, står svakt (greinene de andre løp).
      let erSvakt = false
      const linje = (punkter: { x: number; y: number }[]) => {
        features.push({
          type: 'Feature',
          properties: { svakt: erSvakt },
          geometry: { type: 'LineString', coordinates: punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
        })
      }
      const bue = (m: { x: number; y: number }, r: number, fra: number, til: number) => {
        const n = Math.max(4, Math.ceil(((til - fra) / 360) * 64))
        const punkter = []
        for (let k = 0; k <= n; k++) {
          const v = ((fra + ((til - fra) * k) / n) * Math.PI) / 180
          punkter.push({ x: m.x + r * Math.cos(v), y: m.y + r * Math.sin(v) })
        }
        linje(punkter)
      }
      const ring = (m: { x: number; y: number }, r: number, klipp?: { fra: number; til: number }[]) => {
        const buer = ringbuer(klipp ?? [])
        if (!buer) bue(m, r, 0, 360)
        else for (const [a, b] of buer) bue(m, r, a, b)
      }
      const trekant = (m: { x: number; y: number }, r: number, retning: number) => {
        const punkter = [0, 120, 240, 0].map((a) => {
          const v = ((retning + a) * Math.PI) / 180
          return { x: m.x + r * Math.cos(v), y: m.y + r * Math.sin(v) }
        })
        linje(punkter)
      }
      const indeks = new Map(controls.map((c, i) => [c.id, i]))
      for (const control of løypeListe) {
        erSvakt = svakt?.poster.has(control.id) ?? false
        const pos = positionOf(control)
        const erKartbytteStart = Boolean(kartbytteStartId && control.id === kartbytteStartId)
        if (control.kind === 'start' || control.kind === 'map-exchange') {
          const i = indeks.get(control.id) ?? -1
          const ut = i >= 0 ? retningUtFraPost(controls, i, legs, positionOf) : null
          trekant(pos, kartMm(norm.start / Math.sqrt(3), paatrykk), control.orientation ?? ut ?? 90)
        } else if (control.kind === 'finish') {
          ring(pos, kartMm(norm.målYtre / 2, paatrykk))
          ring(pos, kartMm(norm.målIndre / 2, paatrykk))
        } else if (control.kind !== 'crossing-point' && control.kind !== 'map-issue') {
          const r = radiusKartMm(control.kind, paatrykk)
          ring(pos, r, ringklipp.get(control.id) ?? control.ringklipp)
          for (const v of trekantretninger(controls, control.id, dragstarter?.get(control.id) ?? [], legs, positionOf)) {
            trekant(pos, r - kartMm(norm.strek * 0.6, paatrykk), v)
          }
        }
        const label = erKartbytteStart ? '' : etikettFor(control)
        const midt = nummerplass?.[control.id] ?? nummerplasser.get(control.id)?.midt
        if (!label || !midt) continue
        const bilde = `postnummer-${label}`
        if (!map.hasImage(bilde)) map.addImage(bilde, nummerbilde(label), { pixelRatio: 2 })
        features.push({
          type: 'Feature',
          properties: { bilde, skala: visKode(control) ? KODEANDEL : 1, svakt: erSvakt },
          geometry: { type: 'Point', coordinates: mmToSynth(pos.x + midt.x, pos.y + midt.y, mapData.crs) },
        })
      }
    }
    const sett = (): boolean => {
      if (!map.getLayer('poster-avspilling-numre')) return false
      const skrift = nummerSkrift(normmål(paatrykk).nummer)
      const størrelse = (z: number) => normMmTilPiksler(skrift, paatrykk, z) / NUMMERBILDE_PX
      map.setLayoutProperty('poster-avspilling-numre', 'icon-size', [
        'interpolate',
        ['exponential', 2],
        ['zoom'],
        10,
        ['*', ['get', 'skala'], størrelse(10)],
        22,
        ['*', ['get', 'skala'], størrelse(22)],
      ])
      map.setPaintProperty(
        'poster-avspilling-ringer',
        'line-width',
        normMmSomLinjebredde(normmål(paatrykk).strek, paatrykk),
      )
      return settKildedata(map, 'poster-avspilling', { type: 'FeatureCollection', features })
    }
    if (sett()) return
    map.once('load', sett)
    return () => {
      map.off('load', sett)
    }
  }, [
    avspilling,
    controls,
    svakt,
    ekstraMål,
    klyper,
    positionOf,
    paatrykk,
    løypeklipp,
    kartbytteStartId,
    dragstarter,
    legs,
    sequence,
    statuses,
    etiketter,
    nummerplass,
    nummerplasser,
    mapData,
  ])

  // --- Hold ringene i kartnormens størrelse mens man zoomer ---
  //
  // Ringen skal dekke det samme terrenget som på papir (75 m, 24 m i sprint), så den
  // skaleres synkront på hver zoomendring (i samme ramme som MapLibres egen
  // markørplassering) framfor å utsettes til neste animasjonsramme.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const skaler = () => {
      if (markersRef.current.size === 0) return
      const zoom = map.getZoom()
      for (const marker of markersRef.current.values()) {
        const el = marker.getElement()
        const svg = el.firstElementChild as SVGElement | null
        if (!svg) continue
        const px = ringPiksler(
          (el.dataset.kind ?? 'normal') as Control['kind'],
          paatrykk,
          zoom,
        )
        svg.setAttribute('width', String(px))
        svg.setAttribute('height', String(px))
      }
    }

    map.on('zoom', skaler)
    map.on('zoomend', skaler)
    return () => {
      map.off('zoom', skaler)
      map.off('zoomend', skaler)
    }
  }, [mapData, paatrykk])

}
