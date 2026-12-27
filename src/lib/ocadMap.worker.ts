/// <reference lib="webworker" />
import { ocadToGeoJson, ocadToMapboxGlStyle } from 'ocad2geojson'
import TdPolyTabell from 'ocad2geojson/src/ocad-reader/td-poly'
import { lesOcadFil } from './ocadLes'
import { skrivKartendringer } from './ocadKartSkriv'
import type { Kartobjekt, Kartutkast } from './kartobjekt'
import type { Feature, FeatureCollection } from 'geojson'
import { mmBoksTilWorld, mmToSynth, worldToSynth } from './geo'
import type { MapCrs } from './geo'
import { mapCrsFraOcad } from './ocadGeoref'
import { clipFeatures, klippboksMm } from './clipGeoJson'
import { leggUtKartstreker } from './kartstreker'
import { rettDobbeltlinjer } from './dobbeltlinjer'
import { fjernUsynligePrikker, rettRinger } from './usynligePrikker'
import type { PrikkSymbol } from './usynligePrikker'
import type { DobbeltlinjeFarge, DobbeltlinjeSymbol } from './dobbeltlinjer'
import { flatemønsterlag, leggUtFlatemønstre } from './kartflater'
import type { KartflateObjekt, KartflateSymbol } from './kartflater'
import type { KartstrekObjekt, KartstrekSymbol } from './kartstreker'
import type { ClipRect } from './clipGeoJson'
import type { ClipBox, Kartsymbol, OcadMapResult, OcadWorkerRequest } from './ocadMap'
import {
  DELING_TERSKEL,
  forenkleGeometri,
  serialiserDel,
  slankFeature,
  type Kartrute,
} from './kartdeler'
import { symbolikon } from './symbolikoner'
import { prøveobjekter, Skjermsymboler, type Filsymbol, type Skjermobjekt } from './skjermobjekter'
import { merkBareUtkast } from './utkastlag'
import { tilLerret } from './trykk/tilLerret'
import { ocadNordlinjegitter, tegnOcad, type OcadKart } from './trykk/ocadTegner'
import { byggKartgeometri, geometriutstrekning, type Kartgeometri } from './karttrekanter'
import {
  byggKartindeks,
  indeksBuffere,
  type IndeksObjekt,
  type IndeksSymbol,
} from './kartgjenkjenning'

/** OCAD-objekttyper for tekst (4 uformatert, 5 formatert, 6 langs linje). */
const erTekstobjekt = (objType: number) => objType >= 4 && objType <= 6

/** OCADs mål på hvor mange ruter vi sikter på i et oppdelt kart. */
const OBJEKTER_PER_RUTE = 1_800

/** Forenklingstoleranse i kart-millimeter (0,035 mm ≈ 0,35 m ved 1:10 000). */
const FORENKLING_MM = 0.035

/** OCADs koordinatklasse, som ocad2geojson regner med i objektene den tegner. */
const TdPoly = TdPolyTabell as unknown as new (
  x: number,
  y: number,
  xFlags: number,
  yFlags: number,
) => number[] & { xFlags: number; yFlags: number }

type LestOcad = Awaited<ReturnType<typeof lesOcadFil>>

/**
 * Kartfila under redigering. Arbeideren holder den lest inn, så et endret
 * objekt kan tegnes med de samme symbolene uten å lese fila på nytt.
 */
let økt: {
  ocad: LestOcad
  original: ArrayBuffer
  symboler: KartstrekSymbol[]
  flatesymboler: KartflateSymbol[]
  tilKart: (x: number, y: number) => number[]
  toleranseM: number
  mapCrs: MapCrs
  skjermsymboler: Skjermsymboler
  /** Satt når kartet tegnes av trekanter, se `OcadWorkerRequest.trekanter`. */
  trekanter: { kanter: boolean } | null
} | null = null

/** Skriver objektnøkkelen på det ocad2geojson laget av objektene. */
function merkObjekter(
  features: Feature[],
  objekter: { objIndex?: { _index: number } }[],
): void {
  for (const f of features) {
    const props = (f.properties ??= {})
    const nr = 'element' in props ? props.parentId : f.id
    const nøkkel = typeof nr === 'number' ? objekter[nr - 1]?.objIndex?._index : undefined
    if (nøkkel !== undefined) props.o = nøkkel
  }
}

/** Det samme for skravur og mønster, som legges ut etterpå. */
const merkMønstre =
  (features: Feature[], objekter: { objIndex?: { _index: number } }[]) =>
  (nr: number, fra: number) => {
    const nøkkel = objekter[nr]?.objIndex?._index
    if (nøkkel === undefined) return
    for (let i = fra; i < features.length; i++) (features[i]!.properties ??= {}).o = nøkkel
  }

/** Kartobjektene slik filleseren gir dem. */
const somIFila = (objekter: Kartobjekt[]) =>
  objekter.map((k) => ({
    sym: k.sym,
    objType: k.type,
    otp: k.type,
    ang: k.ang,
    coordinates: k.punkter.map((p) => new TdPoly(p.x, p.y, p.xf, p.yf)),
    objIndex: { _index: k.nøkkel, status: 1 },
  }))

/**
 * Kartet, eller noen objekter i det, som trekanter til den raske tegneren
 * (karttegnelag.ts), med fargene slik ocad2geojson regner dem, så kartet har
 * de samme tonene som med MapLibres lag.
 */
function tilTrekanter(
  kart: OcadKart,
  valg: { medObjekter: boolean; kanter: boolean; utsnitt: ClipRect | null },
): Kartgeometri {
  const tegnet = tegnOcad(kart, undefined, { medObjekter: valg.medObjekter })
  const rgb = new Map<number, ArrayLike<number>>()
  for (const f of kart.colors as unknown as ({ number: number; rgbArray: ArrayLike<number> } | undefined)[]) {
    if (f) rgb.set(f.number, f.rgbArray)
  }
  return byggKartgeometri(
    tegnet.liste,
    tegnet.farger,
    (nr) => {
      const f = rgb.get(nr)
      return f ? [f[0]! / 255, f[1]! / 255, f[2]! / 255] : [0, 0, 0]
    },
    tegnet.utstrekning,
    { kanter: valg.kanter, utsnitt: valg.utsnitt },
  )
}

/** Endrede objekter som trekanter, eller `null` når kartet tegnes av MapLibre. */
function tegnTrekanter(objekter: Kartobjekt[]): Kartgeometri | null {
  if (!økt?.trekanter) return null
  return tilTrekanter(
    { ...(økt.ocad as unknown as OcadKart), objects: somIFila(objekter) as unknown as OcadKart['objects'] },
    { medObjekter: false, kanter: økt.trekanter.kanter, utsnitt: null },
  )
}

function tegnObjekter(objekter: Kartobjekt[]): Feature[] {
  if (!økt || objekter.length === 0) return []
  const rå = somIFila(objekter)
  // Flatenes kantlinjer, som når kartet ble lest inn.
  // Det ocad2geojson ikke tegner selv, som når kartet ble lest inn.
  rå.push(...(økt.skjermsymboler.utvid(rå as unknown as Skjermobjekt[]) as never[]))
  // Et symbol laget nå har ikke noe lag i stilen, men objektet må finne det.
  økt.ocad.symbols.push(...(økt.skjermsymboler.tømNye() as never[]))
  const geojson = ocadToGeoJson(økt.ocad, {
    objects: rå as never,
  })
  merkObjekter(geojson.features, rå)
  leggUtKartstreker(rå as unknown as KartstrekObjekt[], økt.symboler, geojson, [], økt.tilKart)
  leggUtFlatemønstre(
    rå as unknown as KartflateObjekt[],
    økt.flatesymboler,
    geojson,
    økt.tilKart,
    merkMønstre(geojson.features, rå),
  )
  for (const f of geojson.features) {
    if (f.geometry) forenkleGeometri(f.geometry, økt.toleranseM)
    slankFeature(f)
  }
  projectInPlace(geojson, økt.mapCrs)
  return geojson.features
}

/**
 * Strekbredden og strekene til et linjesymbol, til minstemålene. En
 * dobbeltlinje stiples fra andre mål, og regnes som hel.
 */
function linjemål(s: {
  lineWidth?: number
  mainLength?: number
  endLength?: number
  mainGap?: number
  secGap?: number
  doubleLine?: { dblMode?: number } | null
}): Pick<Kartsymbol, 'linjebredde' | 'streker'> {
  const ut: Pick<Kartsymbol, 'linjebredde' | 'streker'> = { linjebredde: s.lineWidth ?? 0 }
  const stiplet =
    (s.doubleLine?.dblMode ?? 0) === 0 &&
    (s.mainLength ?? 0) > 0 &&
    ((s.mainGap ?? 0) > 0 || (s.secGap ?? 0) > 0)
  if (stiplet) {
    ut.streker = {
      hoved: s.mainLength!,
      ende: s.endLength ?? 0,
      mellomrom: s.mainGap ?? 0,
      sekundært: s.secGap ?? 0,
    }
  }
  return ut
}

/** Objektene og symbolene slik redigeringen trenger dem. */
function redigeringsdata(ocad: LestOcad): { objekter: Kartobjekt[]; symboler: Kartsymbol[] } {
  const objekter = (
    ocad.objects as unknown as {
      sym: number
      objType: number
      ang?: number
      coordinates: (number[] & { xFlags: number; yFlags: number })[]
      objIndex: { _index: number }
    }[]
  )
    // Grafikkobjektene (uten symbol) kan ikke redigeres.
    .filter((o) => o.sym >= 0)
    .map((o) => ({
      nøkkel: o.objIndex._index,
      sym: o.sym,
      type: o.objType,
      ang: o.ang ?? 0,
      punkter: o.coordinates.map((c) => ({ x: c[0]!, y: c[1]!, xf: c.xFlags, yf: c.yFlags })),
    }))
  const farger = ocad.colors as unknown as ({ rgb?: string } | undefined)[]
  const symboler = (
    ocad.symbols as unknown as {
      symNum: number
      number?: string
      description?: string
      type: number
      extent?: number
      status?: number
      colors?: number[]
      isHidden?: () => boolean
      lineWidth?: number
      mainLength?: number
      endLength?: number
      mainGap?: number
      secGap?: number
      doubleLine?: { dblMode?: number } | null
    }[]
  )
    .filter((s) => s.type >= 1 && s.type <= 3 && !s.isHidden?.() && ((s.status ?? 0) & 2) === 0)
    .map((s) => ({
      sym: s.symNum,
      nummer: s.number ?? String(s.symNum / 1000),
      navn: s.description ?? '',
      type: s.type,
      utstrekning: s.extent ?? 0,
      farge: farger[s.colors?.[0] ?? -1]?.rgb ?? '#888888',
      ...(s.type === 2 ? linjemål(s) : {}),
    }))
  return { objekter, symboler }
}

/**
 * Tegner ikonene til symbolvelgeren, `px` piksler i kvadrat. Et symbol som
 * ikke lar seg tegne, får ikke noe ikon, og vises med fargen sin i stedet.
 */
async function tegnIkoner(symboler: Kartsymbol[], px: number): Promise<Record<number, Blob>> {
  const ut: Record<number, Blob> = {}
  if (!økt || typeof OffscreenCanvas === 'undefined') return ut
  const kart = økt.ocad as unknown as OcadKart
  const grunnlag = {
    symbols: kart.symbols,
    colors: kart.colors,
    parameterStrings: kart.parameterStrings,
  }
  for (const s of symboler) {
    try {
      const ikon = symbolikon(grunnlag, s.sym, s.type, s.utstrekning)
      if (!ikon) continue
      const skala = px / (ikon.område.maxX - ikon.område.minX)
      const lerret = await tilLerret(ikon.tegning, ikon.område, skala, px, px)
      ut[s.sym] = await lerret.convertToBlob({ type: 'image/png' })
    } catch (err) {
      console.warn('[symbolikon]', s.nummer, err)
    }
  }
  return ut
}

self.onmessage = async (
  ev: MessageEvent<
    | OcadWorkerRequest
    | { tegn: Kartobjekt[]; id: number }
    | { ikoner: Kartsymbol[]; px: number; id: number }
    | { skriv: Kartutkast; id: number }
  >,
) => {
  if ('skriv' in ev.data) {
    const { id, skriv } = ev.data
    try {
      if (!økt) throw new Error('Kartet er ikke åpnet for redigering.')
      const buffer = await skrivKartendringer(økt.original, skriv)
      self.postMessage({ skrevet: id, ok: true, buffer }, [buffer])
    } catch (err) {
      self.postMessage({
        skrevet: id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
    return
  }
  if ('ikoner' in ev.data) {
    const { id, ikoner, px } = ev.data
    self.postMessage({ ikonene: id, bilder: await tegnIkoner(ikoner, px) })
    return
  }
  if ('tegn' in ev.data) {
    let features: Feature[] = []
    let geometri: Kartgeometri | null = null
    try {
      if (økt?.trekanter) geometri = tegnTrekanter(ev.data.tegn)
      else features = tegnObjekter(ev.data.tegn)
    } catch (err) {
      console.error('[kartredigering]', err)
    }
    self.postMessage(
      { tegnet: ev.data.id, features, geometri },
      geometri ? [geometri.hjørner, geometri.indekser] : [],
    )
    return
  }
  const forespørsel = ev.data
  const rediger = Boolean(forespørsel.rediger)
  try {
    const ocad = await lesOcadFil(forespørsel.buffer)

    const mapCrs: MapCrs = mapCrsFraOcad(ocad.getCrs())
    const objectCount = ocad.objects.length

    // Fjern slettede, skjulte og tekstobjekter før noe annet:
    // Tekstlagene strippes uansett i `ocadStil.ts` (krever eksterne glyfer), så
    // å konvertere og sende tekstobjektene gir bare unødig minnebruk.
    silUteSynligeObjekter(ocad)
    // Nordlinjene som rutenett, målt på hele kartet før klippingen — til hvite
    // felt som slipper dem gjennom (lib/nordlinjer.ts).
    const nordlinjer = ocadNordlinjegitter(ocad as unknown as OcadKart)

    // Første steg av klippingen: siling av kartobjektene, før de bygges om til
    // GeoJSON.
    const box = forespørsel.clip ? clipObjects(ocad, forespørsel.clip, mapCrs) : null
    const redigering = rediger ? redigeringsdata(ocad) : null

    // Bygg den romlige detaljindeksen mens råobjektene fortsatt ligger her —
    // den brukes til automatiske forslag for postbeskrivelse.
    const indeks = byggKartindeks(
      ocad.objects as unknown as IndeksObjekt[],
      ocad.symbols as unknown as IndeksSymbol[],
    )

    let geometri: Kartgeometri | null = null
    if (forespørsel.trekanter) {
      try {
        geometri = tilTrekanter(ocad as unknown as OcadKart, {
          medObjekter: rediger,
          kanter: forespørsel.trekanter.kanter,
          // Redigereren kan ha et bakgrunnskart under, og har sitt eget lag som
          // dekker det som er beskåret bort.
          utsnitt: forespørsel.clip && !rediger ? klippboksMm(forespørsel.clip, mapCrs) : null,
        })
      } catch (err) {
        // Heller kartet med MapLibres lag enn ikke noe kart.
        console.error('[karttegner]', err)
      }
    }
    if (geometri) {
      const dataBounds = geometriutstrekning(geometri, (x, y) => mmToSynth(x, y, mapCrs))
      const result: OcadMapResult = {
        data: new Blob([]),
        geometri,
        style: [],
        crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
        bounds: box ? clampBounds(dataBounds, box, mapCrs) : dataBounds,
        objectCount,
        keptCount: ocad.objects.length,
        ...(indeks ? { indeks } : {}),
      }
      if (rediger) {
        // Symbolene og fargene trengs videre; objektene har redigereren selv.
        ocad.objects.length = 0
        økt = {
          ocad,
          original: forespørsel.buffer,
          symboler: ocad.symbols as unknown as KartstrekSymbol[],
          flatesymboler: ocad.symbols as unknown as KartflateSymbol[],
          tilKart: (x, y) => ocad.getCrs().toProjectedCoord([x * 100, y * 100]),
          toleranseM: FORENKLING_MM * (mapCrs.scale / 1000),
          mapCrs,
          skjermsymboler: new Skjermsymboler(ocad.symbols as unknown as Filsymbol[], ocad.colors),
          trekanter: forespørsel.trekanter ?? null,
        }
      }
      self.postMessage({ ok: true, result, ...redigering }, [
        geometri.hjørner,
        geometri.indekser,
        ...(geometri.objekter ? [geometri.objekter] : []),
        ...(indeks ? indeksBuffere(indeks) : []),
      ])
      return
    }

    // Grafikkobjektene, flatenes kantlinjer, rammer, endesymboler og
    // avslåtte kanter, som ocad2geojson ellers ikke tegner. Etter redigeringsdataene og indeksen, som skal ha fila slik den
    // er. Se skjermobjekter.ts.
    const skjermsymboler = new Skjermsymboler(
      ocad.symbols as unknown as Filsymbol[],
      ocad.colors,
    )
    ocad.objects.push(
      ...(skjermsymboler.utvid(ocad.objects as unknown as Skjermobjekt[]) as never[]),
    )
    // I redigereren kan det tegnes med symboler kartet ikke bruker, og de trenger
    // også lag. De brukes bare til utkastet. Se utkastlag.ts.
    const iBruk = new Set((ocad.objects as unknown as { sym: number }[]).map((o) => o.sym))
    const prøver = rediger ? prøveobjekter(ocad.symbols as unknown as Filsymbol[], iBruk) : []
    prøver.push(...skjermsymboler.utvid(prøver))
    ocad.symbols.push(...(skjermsymboler.tømNye() as never[]))

    const style = ocadToMapboxGlStyle(
      prøver.length > 0
        ? (Object.create(ocad, { objects: { value: [...ocad.objects, ...prøver] } }) as typeof ocad)
        : ocad,
      {},
    )
    // Prikker uten størrelse — som de to ved avlang punkthøyde — tegnes ikke
    // i OCAD. Se usynligePrikker.ts.
    fjernUsynligePrikker(style, ocad.symbols as unknown as PrikkSymbol[])
    // Ringene (trær, punkthøyder …) med streken innenfor diameteren og
    // skalert med målestokken, som i OCAD. Se usynligePrikker.ts.
    rettRinger(style, ocad.symbols as unknown as PrikkSymbol[], ocad.getCrs().scale / 15000)
    // Veiene og de andre dobbeltlinjene får hovedlinja si tilbake, og kantene
    // der OCAD setter dem. Se dobbeltlinjer.ts.
    rettDobbeltlinjer(
      style,
      ocad.symbols as unknown as DobbeltlinjeSymbol[],
      ocad.colors as unknown as DobbeltlinjeFarge[],
      ocad.getCrs().scale / 15000,
    )
    // Skravur og mønster i flatene, i stedet for en halvgjennomsiktig flate.
    // Se kartflater.ts.
    const flatesymboler = ocad.symbols as unknown as KartflateSymbol[]
    flatemønsterlag(
      style,
      flatesymboler,
      ocad.colors as unknown as DobbeltlinjeFarge[],
      ocad.getCrs().scale / 15000,
    )
    if (prøver.length > 0) merkBareUtkast(style, iBruk)

    const crs = ocad.getCrs()
    const tilKart = (x: number, y: number) => crs.toProjectedCoord([x * 100, y * 100])
    const toleranseM = FORENKLING_MM * (mapCrs.scale / 1000)
    const symboler = ocad.symbols as unknown as KartstrekSymbol[]
    if (rediger) {
      økt = {
        ocad,
        original: forespørsel.buffer,
        symboler,
        flatesymboler,
        tilKart,
        toleranseM,
        mapCrs,
        skjermsymboler,
        trekanter: null,
      }
    }

    if (ocad.objects.length > DELING_TERSKEL) {
      // Stort kart: del i geografiske ruter som konverteres én om gangen,
      // komprimeres med gzip og lastes inn utsnittsstyrt i MapLibre.
      const alleObjekter = ocad.objects.slice()
      ocad.objects.length = 0

      // Fjern MapLibre-stipling på lagene vi legger ut strekene for én gang.
      leggUtKartstreker(
        [],
        symboler,
        { type: 'FeatureCollection', features: [] },
        style,
        tilKart,
        mapCrs.scale,
      )

      const { fellesIndekser, ruterIndekser } = delIRutenett(alleObjekter)

      const dataBounds: [number, number, number, number] = [
        Infinity,
        Infinity,
        -Infinity,
        -Infinity,
      ]
      let keptCount = 0

      const konverterBunt = (indekser: number[]) => {
        if (indekser.length === 0) {
          return {
            features: [] as Feature[],
            bounds: [Infinity, Infinity, -Infinity, -Infinity] as [
              number,
              number,
              number,
              number,
            ],
          }
        }
        const bunt = new Array(indekser.length)
        for (let i = 0; i < indekser.length; i++) {
          const idx = indekser[i]!
          bunt[i] = alleObjekter[idx]
          // Slipp referansen til råobjektet etter hvert så GC kan frigjøre minne.
          alleObjekter[idx] = null as unknown as (typeof alleObjekter)[number]
        }

        const geojson = ocadToGeoJson(ocad, { objects: bunt })
        if (rediger) merkObjekter(geojson.features, bunt)
        leggUtKartstreker(
          bunt as unknown as KartstrekObjekt[],
          symboler,
          geojson,
          [],
          tilKart,
        )
        leggUtFlatemønstre(
          bunt as unknown as KartflateObjekt[],
          flatesymboler,
          geojson,
          tilKart,
          rediger ? merkMønstre(geojson.features, bunt) : undefined,
        )
        bunt.length = 0

        if (box) clipFeatures(geojson, box)
        for (const f of geojson.features) {
          if (f.geometry) forenkleGeometri(f.geometry, toleranseM)
          slankFeature(f)
        }
        const b = projectInPlace(geojson, mapCrs)
        return { features: geojson.features, bounds: b }
      }

      const fellesKonv = konverterBunt(fellesIndekser)
      utvidBounds(dataBounds, fellesKonv.bounds)
      keptCount += fellesKonv.features.length
      const felles = await serialiserDel(fellesKonv.features)
      fellesKonv.features.length = 0

      const ruter: Kartrute[] = []
      for (const { id, indekser } of ruterIndekser) {
        const konv = konverterBunt(indekser)
        if (konv.features.length === 0) continue
        utvidBounds(dataBounds, konv.bounds)
        keptCount += konv.features.length
        const del = await serialiserDel(konv.features)
        konv.features.length = 0
        ruter.push({ id, bounds: konv.bounds, ...del })
      }

      const bounds: [number, number, number, number] = box
        ? clampBounds(dataBounds, box, mapCrs)
        : dataBounds

      const result: OcadMapResult = {
        data: new Blob(['{"type":"FeatureCollection","features":[]}'], {
          type: 'application/json',
        }),
        deler: { felles, ruter },
        style,
        crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
        bounds,
        objectCount,
        keptCount,
        ...(indeks ? { indeks } : {}),
      }

      // Overfør bufferne uten kopiering til hovedtråden.
      const overfør: Transferable[] = []
      const leggBuffer = (bytes: Uint8Array) => {
        if (bytes.byteLength > 0 && bytes.buffer instanceof ArrayBuffer) {
          overfør.push(bytes.buffer)
        }
      }
      leggBuffer(felles.bytes)
      for (const r of ruter) leggBuffer(r.bytes)
      if (indeks) overfør.push(...indeksBuffere(indeks))

      self.postMessage({ ok: true, result, ...redigering }, overfør)
      return
    }

    // Lite eller moderat kart: bygges som én slanket GeoJSON-blob direkte.
    const geojson = ocadToGeoJson(ocad)
    const alle = ocad.objects as unknown as { objIndex?: { _index: number } }[]
    if (rediger) merkObjekter(geojson.features, alle)
    leggUtKartstreker(
      ocad.objects as unknown as KartstrekObjekt[],
      symboler,
      geojson,
      style,
      tilKart,
      mapCrs.scale,
    )
    leggUtFlatemønstre(
      ocad.objects as unknown as KartflateObjekt[],
      flatesymboler,
      geojson,
      tilKart,
      rediger ? merkMønstre(geojson.features, alle) : undefined,
    )

    // Kartobjektene er ikke lenger i bruk.
    ocad.objects.length = 0

    if (box) clipFeatures(geojson, box)
    for (const f of geojson.features) {
      if (f.geometry) forenkleGeometri(f.geometry, toleranseM)
      slankFeature(f)
    }

    const dataBounds = projectInPlace(geojson, mapCrs)
    const bounds: [number, number, number, number] = box
      ? clampBounds(dataBounds, box, mapCrs)
      : dataBounds

    const keptCount = geojson.features.length
    const json = JSON.stringify(geojson)
    geojson.features.length = 0
    const blob = new Blob([json], { type: 'application/json' })

    const result: OcadMapResult = {
      data: blob,
      style,
      crs: mapCrs,
        ...(nordlinjer ? { nordlinjer } : {}),
      bounds,
      objectCount,
      keptCount,
      ...(indeks ? { indeks } : {}),
    }
    self.postMessage({ ok: true, result, ...redigering }, indeks ? indeksBuffere(indeks) : [])
  } catch (err) {
    self.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

/**
 * Fjerner objekter som aldri vil vises: slettede, skjulte symboler og tekst.
 */
function silUteSynligeObjekter(ocad: {
  objects: unknown[]
  symbols: unknown[]
}): void {
  const synligeSymboler = new Set<number>()
  for (const s of ocad.symbols as { symNum: number; status?: number; isHidden?: () => boolean }[]) {
    if (s.isHidden?.() || ((s.status ?? 0) & 2) !== 0) continue
    synligeSymboler.add(s.symNum)
  }

  let skriv = 0
  for (let les = 0; les < ocad.objects.length; les++) {
    const o = ocad.objects[les] as {
      objType?: number
      sym?: number
      objIndex?: { status?: number }
    }
    if (o.objIndex?.status !== undefined && o.objIndex.status !== 1) continue
    if (o.objType !== undefined && erTekstobjekt(o.objType)) continue
    // Et negativt symbolnummer er et grafikkobjekt, se skjermobjekter.ts.
    if (o.sym !== undefined && o.sym >= 0 && !synligeSymboler.has(o.sym)) continue
    ocad.objects[skriv++] = o
  }
  ocad.objects.length = skriv
}

/**
 * Fordeler kartobjektene på geografiske ruter ut fra omsluttende boks i rå
 * OCAD-koordinater.
 *
 * Objekter som er bredere eller høyere enn én rute legges i `fellesIndekser`
 * så de alltid er lastet og aldri lager skjøter eller trekker inn fjerne ruter.
 */
function delIRutenett(objekter: unknown[]): {
  fellesIndekser: number[]
  ruterIndekser: { id: string; indekser: number[] }[]
} {
  const n = objekter.length
  const bokser = new Float64Array(n * 4)
  let extMinX = Infinity
  let extMinY = Infinity
  let extMaxX = -Infinity
  let extMaxY = -Infinity

  for (let i = 0; i < n; i++) {
    const b = råBoks((objekter[i] as { coordinates?: unknown }).coordinates)
    const off = i * 4
    if (!b) {
      bokser[off] = NaN
      continue
    }
    bokser[off] = b[0]
    bokser[off + 1] = b[1]
    bokser[off + 2] = b[2]
    bokser[off + 3] = b[3]
    if (b[0] < extMinX) extMinX = b[0]
    if (b[1] < extMinY) extMinY = b[1]
    if (b[2] > extMaxX) extMaxX = b[2]
    if (b[3] > extMaxY) extMaxY = b[3]
  }

  const bredde = Math.max(1, extMaxX - extMinX)
  const høyde = Math.max(1, extMaxY - extMinY)
  const målCeller = Math.max(4, Math.min(64, Math.ceil(n / OBJEKTER_PER_RUTE)))
  const forhold = bredde / høyde
  const kolonner = Math.max(2, Math.min(10, Math.round(Math.sqrt(målCeller * forhold))))
  const rader = Math.max(2, Math.min(10, Math.round(målCeller / kolonner)))
  const celleB = bredde / kolonner
  const celleH = høyde / rader

  const fellesIndekser: number[] = []
  const ruter: number[][] = Array.from({ length: kolonner * rader }, () => [])

  for (let i = 0; i < n; i++) {
    const off = i * 4
    const minX = bokser[off]!
    if (!Number.isFinite(minX)) continue
    const minY = bokser[off + 1]!
    const maxX = bokser[off + 2]!
    const maxY = bokser[off + 3]!

    if (maxX - minX > celleB || maxY - minY > celleH) {
      fellesIndekser.push(i)
      continue
    }
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const gx = Math.min(kolonner - 1, Math.max(0, Math.floor((cx - extMinX) / celleB)))
    const gy = Math.min(rader - 1, Math.max(0, Math.floor((cy - extMinY) / celleH)))
    ruter[gy * kolonner + gx]!.push(i)
  }

  const ruterIndekser: { id: string; indekser: number[] }[] = []
  for (let gy = 0; gy < rader; gy++) {
    for (let gx = 0; gx < kolonner; gx++) {
      const indekser = ruter[gy * kolonner + gx]!
      if (indekser.length > 0) ruterIndekser.push({ id: `${gx}_${gy}`, indekser })
    }
  }
  return { fellesIndekser, ruterIndekser }
}

function råBoks(coords: unknown): [number, number, number, number] | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const walk = (c: unknown): void => {
    if (!Array.isArray(c)) return
    if (typeof c[0] === 'number' && typeof c[1] === 'number') {
      if (c[0] < minX) minX = c[0]
      if (c[0] > maxX) maxX = c[0]
      if (c[1] < minY) minY = c[1]
      if (c[1] > maxY) maxY = c[1]
      return
    }
    for (const inner of c) walk(inner)
  }
  walk(coords)
  return minX === Infinity ? null : [minX, minY, maxX, maxY]
}

function utvidBounds(
  mål: [number, number, number, number],
  b: [number, number, number, number],
) {
  if (!Number.isFinite(b[0])) return
  if (b[0] < mål[0]) mål[0] = b[0]
  if (b[1] < mål[1]) mål[1] = b[1]
  if (b[2] > mål[2]) mål[2] = b[2]
  if (b[3] > mål[3]) mål[3] = b[3]
}

function clampBounds(
  data: [number, number, number, number],
  box: { minX: number; minY: number; maxX: number; maxY: number },
  crs: MapCrs,
): [number, number, number, number] {
  const [west, south] = worldToSynth(box.minX, box.minY, crs)
  const [east, north] = worldToSynth(box.maxX, box.maxY, crs)
  if (!Number.isFinite(data[0])) return [west, south, east, north]
  return [
    Math.max(data[0], west),
    Math.max(data[1], south),
    Math.min(data[2], east),
    Math.min(data[3], north),
  ]
}

function clipObjects(
  ocad: { objects: unknown[] },
  clip: ClipBox,
  crs: MapCrs,
): ClipRect {
  const toRaw = 100
  const boks = klippboksMm(clip, crs)
  const raw = {
    minX: boks.minX * toRaw,
    minY: boks.minY * toRaw,
    maxX: boks.maxX * toRaw,
    maxY: boks.maxY * toRaw,
  }

  let skriv = 0
  for (let les = 0; les < ocad.objects.length; les++) {
    const o = ocad.objects[les]
    if (intersects((o as { coordinates?: number[][] }).coordinates ?? null, raw)) {
      ocad.objects[skriv++] = o
    }
  }
  ocad.objects.length = skriv

  return mmBoksTilWorld(
    {
      minX: raw.minX / toRaw,
      minY: raw.minY / toRaw,
      maxX: raw.maxX / toRaw,
      maxY: raw.maxY / toRaw,
    },
    crs,
  )
}

function intersects(
  coords: unknown,
  box: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  const b = råBoks(coords)
  if (!b) return false
  return (
    b[0] <= box.maxX && b[2] >= box.minX && b[1] <= box.maxY && b[3] >= box.minY
  )
}

/**
 * Skriver om alle koordinater i samlingen til syntetiske lengde-/breddegrader
 * avrundet til 6 desimaler (~0,1 m presisjon), og returnerer utstrekningen.
 */
function projectInPlace(
  geojson: FeatureCollection,
  crs: MapCrs,
): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [råLon, råLat] = worldToSynth(coords[0], coords[1], crs)
      const lon = Math.round(råLon * 1e6) / 1e6
      const lat = Math.round(råLat * 1e6) / 1e6
      coords[0] = lon
      coords[1] = lat
      if (lon < minX) minX = lon
      if (lat < minY) minY = lat
      if (lon > maxX) maxX = lon
      if (lat > maxY) maxY = lat
      return
    }
    for (const c of coords) walk(c)
  }

  for (const f of geojson.features) {
    const geometry = f.geometry
    if (!geometry) continue
    if (geometry.type === 'GeometryCollection') {
      for (const inner of geometry.geometries) {
        if ('coordinates' in inner) walk(inner.coordinates)
      }
    } else {
      walk(geometry.coordinates)
    }
  }

  return [minX, minY, maxX, maxY]
}
