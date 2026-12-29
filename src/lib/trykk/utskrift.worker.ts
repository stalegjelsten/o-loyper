/// <reference lib="webworker" />
import { leggTilRelieff, lesKart, løypetegning, løyperPdf, løyperPåArk, løyperSvg, rasterBitmap, utskriftsark, type Kartkilde, type Sidevalg } from './loypePdf'
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import { erInnfelt } from '../innfelt'
import type { Arkbilde, Forespørsel, Svar } from './utskriftMotor'
import type { Samleark } from './utskriftsvalg'
import { kartfarger, ocadNordlinjegitter, tegnOcad, type Karttegning } from './ocadTegner'
import { omapKartfarger, omapNordlinjegitter, tegnOmap } from './omapTegner'
import { kartsymboler } from './symboljustering'
import { mørkekartFor } from './morkekart'
import { tegnRaster } from './rasterTegner'
import { hentRelieff } from './relieff'
import { klippTil } from './tegneliste'
import { arkTilLerret, arketIKartet, tilLerret, type Boks } from './tilLerret'
import { tegnKlokkebilder, tegnKlokkefliser } from './klokkebildeTegner'
import { lagKml, lagZip, planleggGarminkart } from '../garminkart'
import { haversineM, mmToWgs84, wgs84ToMm } from '../geo'
import { hvittTilGjennomsiktig, overleggHjørner, overleggStørrelse } from '../overlegg'
import { arkivkartstørrelse, somArkivhjørner } from '../arkivkart'
import { arkbildeskala, ENGANGSBILDE_KVALITET, engangsbildestørrelse, engangsområde } from '../engangsloype'
import { bildestørrelse } from '../worldfil'

/**
 * Utskriftsmodusens arbeider: leser kartet én gang, og tegner så
 * forhåndsvisninger og PDF-er av det så mange ganger som trengs.
 *
 * Å lese et sprintkart tar et sekund eller to; å gjøre det på nytt for hver
 * endring i målestokk eller ark ville gjort forhåndsvisningen seig.
 *
 * Den tegner også kartbildene til Garmin-klokka, se lib/klokkekart.ts.
 */
let kilde: Promise<Kartkilde> | null = null

const svar = (s: Svar, overfør: Transferable[] = []) => self.postMessage(s, overfør)

type RasterKilde = Extract<Kartkilde, { t: 'raster' }>

/** Utstrekningen til et rasterkart, i kart-mm: boksen rundt de fire hjørnene. */
function rasterUtstrekning(kart: Kartkilde): Boks {
  const hj = (kart as RasterKilde).plassering.hjørner
  return {
    minX: Math.min(...hj.map((h) => h.x)),
    minY: Math.min(...hj.map((h) => h.y)),
    maxX: Math.max(...hj.map((h) => h.x)),
    maxY: Math.max(...hj.map((h) => h.y)),
  }
}

/** Det av `boks` som ligger innenfor arbeidsområdet `kropp`, eller hele når det ikke er satt. */
function innenfor(boks: Boks, kropp: Boks | null | undefined): Boks {
  if (!kropp) return boks
  return {
    minX: Math.max(boks.minX, kropp.minX),
    minY: Math.max(boks.minY, kropp.minY),
    maxX: Math.min(boks.maxX, kropp.maxX),
    maxY: Math.min(boks.maxY, kropp.maxY),
  }
}

/**
 * Forhåndsvisningen delt i kartet og layouten. Kartet tegnes på nytt uten
 * layouten som står på arket — med løypa og de hvite feltene som ligger på
 * kartet. Layouten er det som skiller løypa med og uten den, tegnet uten
 * kartet under på gjennomsiktig bunn, så et hvitt felt blir hvitt også der
 * kartet er hvitt.
 */
async function delILag(
  kart: Kartkilde,
  side: Sidevalg,
  område: Boks,
  skala: number,
  bredde: number,
  høyde: number,
): Promise<{ kart: ImageBitmap; layout: ImageBitmap }> {
  const bareKart = bareKartet(side)
  const kartlerret = await tilLerret(await løypetegning(kart, { ...bareKart, utsnitt: område }), område, skala, bredde, høyde)
  const tegn = async (s: Sidevalg) =>
    (await tilLerret(await løypetegning(kart, { ...s, utsnitt: område, utenKart: true }), område, skala, bredde, høyde, false))
      .getContext('2d')!
      .getImageData(0, 0, bredde, høyde)
  const layout = await createImageBitmap(utenDetLike(await tegn(side), await tegn(bareKart)))
  return { kart: kartlerret.transferToImageBitmap(), layout }
}

/**
 * Det samme for løypene på et felles ark: kartene i feltene, og layouten —
 * løypenes egen og den som står felles på arket — for seg.
 */
async function arkILag(
  kart: Kartkilde,
  sider: Sidevalg[],
  samleark: Samleark,
  skala: number,
): Promise<{ kart: ImageBitmap; layout: ImageBitmap }> {
  const { layout: _, ...utenLayout } = samleark
  const bareKart = sider.map(bareKartet)
  const første = async (ss: Sidevalg[], sa: Samleark) => {
    const a = (await løyperPåArk(kart, ss, sa)).ark[0]
    if (!a) throw new Error('Det er ingen løyper på arket.')
    return a
  }
  const kartlerret = await arkTilLerret(await første(bareKart, utenLayout), skala)
  const tegn = async (ss: Sidevalg[], sa: Samleark) => {
    const l = await arkTilLerret(
      await første(
        ss.map((s) => ({ ...s, utenKart: true })),
        sa,
      ),
      skala,
      false,
    )
    return l.getContext('2d')!.getImageData(0, 0, l.width, l.height)
  }
  const layout = await createImageBitmap(utenDetLike(await tegn(sider, samleark), await tegn(bareKart, utenLayout)))
  return { kart: kartlerret.transferToImageBitmap(), layout }
}

/** Siden med bare det som ligger på kartet: løypa og layout som dekker terrenget. */
function bareKartet(side: Sidevalg): Sidevalg {
  const { event, løypeId } = side
  // Et speilvendt kart er lagt om på samme måte som et dreid.
  const dreid = (side.rotasjon?.grader ?? 0) % 360 !== 0 || side.speilet === true
  const påKartet = kartfaste(objekterIVisningen(event.objekter, løypeId, side.del), løypeId, { dreid })
  // Et innfelt kart hører til layouten, men postene i det er borte fra kartet.
  return {
    ...side,
    event: { ...event, objekter: (event.objekter ?? []).filter((o) => påKartet.has(o.id) || erInnfelt(o)) },
    utenInnfelt: true,
  }
}

/** `med` gjennomsiktig der det er (nesten) likt `uten`: det som bare står i `med`. */
function utenDetLike(med: ImageData, uten: ImageData): ImageData {
  const p = med.data
  const q = uten.data
  for (let i = 0; i < p.length; i += 4) {
    const lik =
      Math.abs(p[i]! - q[i]!) + Math.abs(p[i + 1]! - q[i + 1]!) + Math.abs(p[i + 2]! - q[i + 2]!) + Math.abs(p[i + 3]! - q[i + 3]!) <=
      12
    if (lik) p[i + 3] = 0
  }
  return med
}

self.onmessage = async (ev: MessageEvent<Forespørsel>) => {
  const f = ev.data
  if (f.t === 'kart') {
    const forrige = kilde
    if (forrige) {
      void forrige
        .then((k) => (k.t === 'raster' && k.bitmap ? k.bitmap.then((b) => b.close()) : undefined))
        .catch(() => undefined)
    }
    kilde = lesKart(f.kart, f.raster, f.kropp)
    // Feilen meldes når noen ber om noe; her hindres bare et uhåndtert avslag.
    kilde.catch(() => undefined)
    return
  }
  try {
    if (!kilde) throw new Error('Kartet er ikke lest inn.')
    const kart = await kilde
    if (f.t === 'pdf') {
      const r = await løyperPdf(kart, f.sider, f.tittel, f.samleark)
      svar({ t: 'pdf', id: f.id, ok: true, pdf: r.pdf, advarsler: r.advarsler }, [r.pdf.buffer as ArrayBuffer])
      return
    }
    if (f.t === 'svg') {
      const r = await løyperSvg(kart, f.sider)
      svar({ t: 'svg', id: f.id, ok: true, svg: r.svg, advarsler: r.advarsler })
      return
    }
    if (f.t === 'forhåndArk') {
      const r = await løyperPåArk(kart, f.sider, f.samleark)
      const første = r.ark[0]
      if (!første) throw new Error('Det er ingen løyper på arket.')
      const skala = f.piksler / Math.max(første.bredde, første.høyde)
      const lerret = await arkTilLerret(første, skala)
      const lag = f.lag ? await arkILag(kart, f.sider, f.samleark, skala) : undefined
      const bilde = lerret.transferToImageBitmap()
      svar(
        { t: 'forhånd', id: f.id, ok: true, bilde, advarsler: r.advarsler.flat(), ...(lag ? { lag } : {}) },
        lag ? [bilde, lag.kart, lag.layout] : [bilde],
      )
      return
    }
    if (f.t === 'mørke') {
      const mørke = await mørkekartFor(kart)
      // Kopieres framfor å overføres: arbeideren bruker det selv til PDF-ene.
      svar({ t: 'mørke', id: f.id, ok: true, mørke })
      return
    }
    if (f.t === 'klokkebilder') {
      const bilder = await tegnKlokkebilder(kart, f.flate, f.utsnitt)
      svar(
        { t: 'klokkebilder', id: f.id, ok: true, bilder },
        bilder.map(([, b]) => b.buffer as ArrayBuffer),
      )
      return
    }
    if (f.t === 'klokkefliser') {
      const fliser = await tegnKlokkefliser(kart, f.flate, f.blokker, f.flis, f.nett)
      svar(
        { t: 'klokkefliser', id: f.id, ok: true, fliser },
        fliser.map(([, b]) => b.buffer as ArrayBuffer),
      )
      return
    }
    if (f.t === 'farger') {
      const farger =
        kart.t === 'raster' ? [] : kart.t === 'omap' ? omapKartfarger(kart.omap) : kartfarger(kart.ocad)
      svar({ t: 'farger', id: f.id, ok: true, farger })
      return
    }
    if (f.t === 'symboler') {
      const symboler = kart.t === 'ocad' ? kartsymboler(kart.ocad.symbols) : []
      svar({ t: 'symboler', id: f.id, ok: true, symboler })
      return
    }
    if (f.t === 'nordlinjer') {
      const g = kart.t === 'ocad' ? ocadNordlinjegitter(kart.ocad) : kart.t === 'omap' ? omapNordlinjegitter(kart.omap) : null
      svar({ t: 'nordlinjer', id: f.id, ok: true, avstand: g ? g.avstand : null })
      return
    }
    if (f.t === 'overlegg') {
      // Hele kartet, uten løypetrykk, med papiret gjennomsiktig.
      const tegning =
        kart.t === 'raster' ? null : kart.t === 'omap' ? tegnOmap(kart.omap) : tegnOcad(kart.ocad)
      const område = tegning ? tegning.utstrekning : rasterUtstrekning(kart)
      const størrelse = overleggStørrelse(område, f.maksSide)
      if (!størrelse) throw new Error('Kartet har ingen utstrekning å tegne.')
      const { skala, bredde, høyde } = størrelse
      const t =
        tegning ??
        (await tegnRaster(
          (kart as RasterKilde).bilde,
          (kart as RasterKilde).plassering,
          område,
          await rasterBitmap(kart as RasterKilde).catch(() => undefined),
        ))
      const lerret = await tilLerret(t, område, skala, bredde, høyde)
      const flate = lerret.getContext('2d')
      if (!flate) throw new Error('Nettleseren kan ikke tegne kartet.')
      const px = flate.getImageData(0, 0, bredde, høyde)
      hvittTilGjennomsiktig(px.data)
      flate.putImageData(px, 0, 0)
      const blob = await lerret.convertToBlob({ type: 'image/png' })
      lerret.width = 0
      lerret.height = 0
      const png = new Uint8Array(await blob.arrayBuffer())
      svar({ t: 'overlegg', id: f.id, ok: true, png, område }, [png.buffer as ArrayBuffer])
      return
    }
    if (f.t === 'arkivkart') {
      // Arkivkartet, se lib/arkivkart.ts: et rektangel av kartet, eller hele,
      // uten løypetrykk, på hvit bunn.
      const hele =
        f.område || kart.t === 'raster' ? null : kart.t === 'omap' ? tegnOmap(kart.omap) : tegnOcad(kart.ocad)
      const o = f.område ?? (hele ? hele.utstrekning : rasterUtstrekning(kart))
      const t =
        hele ??
        (kart.t === 'raster'
          ? await tegnRaster(kart.bilde, kart.plassering, o, await rasterBitmap(kart).catch(() => undefined))
          : kart.t === 'omap'
            ? tegnOmap(kart.omap, o)
            : tegnOcad(kart.ocad, o))
      const tilWgs84 = (x: number, y: number) => mmToWgs84(f.georef, x, y)
      // Målestokken i terrenget, målt midt i området.
      const cx = (o.minX + o.maxX) / 2
      const cy = (o.minY + o.maxY) / 2
      const a = tilWgs84(cx, cy)
      const b = tilWgs84(cx + 10, cy)
      const meterPerMm = haversineM(a.lat, a.lon, b.lat, b.lon) / 10
      const størrelse = arkivkartstørrelse((o.maxX - o.minX) * meterPerMm, (o.maxY - o.minY) * meterPerMm)
      if (!størrelse) throw new Error('Kartet har ingen utstrekning å tegne.')
      const { bredde, høyde } = størrelse
      const lerret = await tilLerret(t, o, bredde / (o.maxX - o.minX), bredde, høyde)
      try {
        const blob = await lerret.convertToBlob({ type: 'image/jpeg', quality: f.kvalitet })
        const jpeg = new Uint8Array(await blob.arrayBuffer())
        const hjørner = somArkivhjørner(overleggHjørner(o, tilWgs84))
        svar(
          { t: 'arkivkart', id: f.id, ok: true, bilde: { jpeg, område: o, bredde, høyde, hjørner } },
          [jpeg.buffer as ArrayBuffer],
        )
      } finally {
        lerret.width = 0
        lerret.height = 0
      }
      return
    }
    if (f.t === 'løypebilde' && f.side?.papir) {
      // Løypebildet til et klokkeløp, se `løypebildeside` i
      // lib/trykk/engangsbilder.ts: hele arket, som i PDF-en, i
      // `ARKBILDE_DPI`. Hjørnene er hjørnene til arket regnet om til kartet.
      const r = await utskriftsark(kart, [f.side])
      const ark = r.ark[0]
      const skala = ark ? arkbildeskala(ark.bredde, ark.høyde, f.maksPiksler) : null
      if (!ark || !skala) throw new Error('Arket har ingen størrelse.')
      const lerret = await arkTilLerret(ark, skala)
      try {
        const kartet = arketIKartet(ark, skala)
        if (!kartet) throw new Error('Arket har mer enn ett kartfelt.')
        const bredde = lerret.width
        const høyde = lerret.height
        const o: Boks = {
          minX: kartet.minX,
          maxY: kartet.maxY,
          maxX: kartet.minX + bredde / kartet.skala,
          minY: kartet.maxY - høyde / kartet.skala,
        }
        const blob = await lerret.convertToBlob({ type: 'image/jpeg', quality: ENGANGSBILDE_KVALITET })
        const jpeg = new Uint8Array(await blob.arrayBuffer())
        const hjørner = somArkivhjørner(overleggHjørner(o, (x, y) => mmToWgs84(f.georef, x, y)))
        svar(
          { t: 'løypebilde', id: f.id, ok: true, bilde: { jpeg, område: o, bredde, høyde, hjørner } },
          [jpeg.buffer as ArrayBuffer],
        )
      } finally {
        lerret.width = 0
        lerret.height = 0
      }
      return
    }
    if (f.t === 'løypebilde') {
      // Bildet av en engangsløype, se lib/trykk/engangsbilder.ts: kartfeltet
      // med løypetrykket, eller hele kartet uten, på hvit bunn.
      const hele =
        f.side || kart.t === 'raster'
          ? null
          : kart.t === 'omap'
            ? tegnOmap(kart.omap, undefined, { kropp: kart.kropp })
            : tegnOcad(kart.ocad, undefined, { kropp: kart.kropp })
      // Et beskåret kart (arbeidsområdet) er hele bildet, med og uten løype.
      const ønsket = engangsområde(
        f.side?.utsnitt ?? (hele ? hele.utstrekning : innenfor(rasterUtstrekning(kart), kart.kropp)),
        kart.kropp,
      )
      const størrelse = engangsbildestørrelse(ønsket.maxX - ønsket.minX, ønsket.maxY - ønsket.minY, f.maksPiksler)
      if (!størrelse) throw new Error('Kartet har ingen utstrekning å tegne.')
      const { skala, bredde, høyde } = størrelse
      // Området bildet dekker i hele piksler, fra øvre venstre hjørne: da
      // stemmer hjørnene med bildet.
      const o: Boks = {
        minX: ønsket.minX,
        maxY: ønsket.maxY,
        maxX: ønsket.minX + bredde / skala,
        minY: ønsket.maxY - høyde / skala,
      }
      let t: Pick<Karttegning, 'liste' | 'farger'>
      if (f.side) {
        t = await løypetegning(kart, { ...f.side, utsnitt: o })
      } else if (hele) {
        t = hele
      } else {
        const r = await tegnRaster(
          (kart as RasterKilde).bilde,
          (kart as RasterKilde).plassering,
          o,
          await rasterBitmap(kart as RasterKilde).catch(() => undefined),
        )
        if (kart.kropp) klippTil(r.liste, kart.kropp)
        t = r
      }
      const lerret = await tilLerret(t, o, skala, bredde, høyde)
      try {
        const blob = await lerret.convertToBlob({ type: 'image/jpeg', quality: ENGANGSBILDE_KVALITET })
        const jpeg = new Uint8Array(await blob.arrayBuffer())
        const hjørner = somArkivhjørner(overleggHjørner(o, (x, y) => mmToWgs84(f.georef, x, y)))
        svar(
          { t: 'løypebilde', id: f.id, ok: true, bilde: { jpeg, område: o, bredde, høyde, hjørner } },
          [jpeg.buffer as ArrayBuffer],
        )
      } finally {
        lerret.width = 0
        lerret.height = 0
      }
      return
    }
    if (f.t === 'arkbilder') {
      // Det samme som i PDF-en, ark for ark, tegnet på et lerret.
      const r = await utskriftsark(kart, f.sider, f.samleark)
      const bilder: Arkbilde[] = []
      for (const ark of r.ark) {
        const størrelse = bildestørrelse({ minX: 0, minY: 0, maxX: ark.bredde, maxY: ark.høyde }, f.dpi)
        if (!størrelse) throw new Error('Arket har ingen størrelse.')
        const lerret = await arkTilLerret(ark, størrelse.skala)
        const blob = await lerret.convertToBlob(
          f.format === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.92 },
        )
        const kartet = arketIKartet(ark, størrelse.skala)
        bilder.push({
          data: new Uint8Array(await blob.arrayBuffer()),
          bredde: lerret.width,
          høyde: lerret.height,
          dpi: Math.round(størrelse.skala * 25.4),
          ...(kartet ? { kart: kartet } : {}),
        })
        lerret.width = 0
        lerret.height = 0
      }
      svar(
        { t: 'arkbilder', id: f.id, ok: true, bilder, advarsler: r.advarsler },
        bilder.map((b) => b.data.buffer as ArrayBuffer),
      )
      return
    }
    if (f.t === 'bilde') {
      // Hele kartet, uten løypetrykk, rett fra kartmillimeterne: world-fila
      // tar seg av grivasjonen, se lib/worldfil.ts. Bare arbeidsområdet, når
      // det er satt.
      const tegning =
        kart.t === 'raster'
          ? null
          : kart.t === 'omap'
            ? tegnOmap(kart.omap, undefined, { kropp: kart.kropp })
            : tegnOcad(kart.ocad, undefined, { kropp: kart.kropp })
      const område = tegning ? tegning.utstrekning : innenfor(rasterUtstrekning(kart), kart.kropp)
      const størrelse = bildestørrelse(område, f.dpi)
      if (!størrelse) throw new Error('Kartet har ingen utstrekning å tegne.')
      const { skala, bredde, høyde, nedskalert } = størrelse
      const t =
        tegning ??
        (await tegnRaster(
          (kart as RasterKilde).bilde,
          (kart as RasterKilde).plassering,
          område,
          await rasterBitmap(kart as RasterKilde).catch(() => undefined),
        ))
      if (!tegning && kart.kropp) klippTil(t.liste, kart.kropp)
      // Høyderelieffet: arbeideren vet først nå hvor stort kartet er, så den
      // henter terrengmodellen selv. En feil gir et kart uten, og en advarsel.
      const advarsler: string[] = []
      if (f.relieff) {
        try {
          const kilde = await hentRelieff(område, { epsg: f.relieff.epsg, affin: f.relieff.affin }, f.relieff.styrke)
          advarsler.push(...(await leggTilRelieff(t, kilde, område, kart.kropp)))
        } catch (e) {
          advarsler.push(`Kartet er uten høyderelieff: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
      const lerret = await tilLerret(t, område, skala, bredde, høyde)
      const blob = await lerret.convertToBlob(
        f.format === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.9 },
      )
      lerret.width = 0
      lerret.height = 0
      const data = new Uint8Array(await blob.arrayBuffer())
      svar(
        { t: 'bilde', id: f.id, ok: true, bilde: { data, område, skala, bredde, høyde, nedskalert, advarsler } },
        [data.buffer as ArrayBuffer],
      )
      return
    }
    if (f.t === 'garminkart') {
      // Hele kartet, uten løypetrykk, som JPEG-fliser i en KMZ.
      const tegning =
        kart.t === 'raster'
          ? null
          : kart.t === 'omap'
            ? tegnOmap(kart.omap)
            : tegnOcad(kart.ocad)
      const utstrekning = tegning ? tegning.utstrekning : rasterUtstrekning(kart)
      const plan = planleggGarminkart(
        utstrekning,
        (x, y) => mmToWgs84(f.georef, x, y),
        (lat, lon) => wgs84ToMm(f.georef, lat, lon),
      )
      if (!plan) throw new Error('Kartet har ingen utstrekning å tegne.')
      const { område, skala, bredde, høyde } = plan.lerret
      const t =
        kart.t === 'raster'
          ? await tegnRaster(
              kart.bilde,
              kart.plassering,
              område,
              await rasterBitmap(kart).catch(() => undefined),
            )
          : tegning!
      const lerret = await tilLerret(t, område, skala, bredde, høyde)
      const filer: { navn: string; data: Uint8Array }[] = []
      const brukt: typeof plan.fliser = []
      try {
        for (const flis of plan.fliser) {
          const bit = new OffscreenCanvas(flis.bredde, flis.høyde)
          try {
            const b = bit.getContext('2d')
            if (!b) throw new Error('Nettleseren kan ikke tegne kartet.')
            b.fillStyle = '#fff'
            b.fillRect(0, 0, flis.bredde, flis.høyde)
            b.imageSmoothingQuality = 'high'
            b.setTransform(...flis.matrise)
            b.drawImage(lerret, 0, 0)
            b.setTransform(1, 0, 0, 1, 0, 0)
            // Helt hvite fliser utenfor kartet koster av klokkas tak uten å vise noe.
            const px = b.getImageData(0, 0, flis.bredde, flis.høyde).data
            let innhold = false
            for (let i = 0; i < px.length; i += 4) {
              if (px[i]! < 250 || px[i + 1]! < 250 || px[i + 2]! < 250) {
                innhold = true
                break
              }
            }
            if (!innhold) continue
            const blob = await bit.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
            filer.push({ navn: `files/${flis.navn}.jpg`, data: new Uint8Array(await blob.arrayBuffer()) })
            brukt.push(flis)
          } finally {
            bit.width = 0
            bit.height = 0
          }
        }
      } finally {
        lerret.width = 0
        lerret.height = 0
      }
      if (brukt.length === 0) throw new Error('Kartet ble helt hvitt.')
      const kml = new TextEncoder().encode(lagKml(f.tittel, brukt))
      // doc.kml først i arkivet, som Garmin venter.
      const kmz = lagZip([{ navn: 'doc.kml', data: kml }, ...filer])
      svar({ t: 'garminkart', id: f.id, ok: true, kmz, fliser: brukt.length, mpp: plan.mpp }, [kmz.buffer as ArrayBuffer])
      return
    }
    // Forhåndsvisning: området rundt arket, så kartet utenfor synes også.
    const t = await løypetegning(kart, { ...f.side, utsnitt: f.område })
    const o = f.område
    const maksSide = Math.max(o.maxX - o.minX, o.maxY - o.minY)
    const skala = maksSide > 0 ? f.piksler / maksSide : 1
    const bredde = Math.max(1, Math.round((o.maxX - o.minX) * skala))
    const høyde = Math.max(1, Math.round((o.maxY - o.minY) * skala))
    const lerret = await tilLerret(t, o, skala, bredde, høyde)
    const lag = f.lag ? await delILag(kart, f.side, o, skala, bredde, høyde) : undefined
    const bilde = lerret.transferToImageBitmap()
    svar(
      { t: 'forhånd', id: f.id, ok: true, bilde, advarsler: t.advarsler, ...(lag ? { lag } : {}) },
      lag ? [bilde, lag.kart, lag.layout] : [bilde],
    )
  } catch (err) {
    svar({ t: f.t === 'forhåndArk' ? 'forhånd' : f.t, id: f.id, ok: false, feil: err instanceof Error ? err.message : String(err) })
  }
}
