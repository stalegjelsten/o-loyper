/// <reference lib="webworker" />
import { lesKart, løypetegning, løyperPdf, løyperPåArk, rasterBitmap, utskriftsark, type Kartkilde, type Sidevalg } from './loypePdf'
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import type { Arkbilde, Forespørsel, Svar } from './utskriftMotor'
import { kartfarger, ocadNordlinjegitter, tegnOcad } from './ocadTegner'
import { omapKartfarger, omapNordlinjegitter, tegnOmap } from './omapTegner'
import { kartsymboler } from './symboljustering'
import { mørkekartFor } from './morkekart'
import { tegnRaster } from './rasterTegner'
import { klippTil } from './tegneliste'
import { arkTilLerret, arketIKartet, tilLerret, type Boks } from './tilLerret'
import { tegnKlokkebilder, tegnKlokkefliser } from './klokkebildeTegner'
import { lagKml, lagZip, planleggGarminkart } from '../garminkart'
import { mmToWgs84, wgs84ToMm } from '../geo'
import { hvittTilGjennomsiktig, overleggStørrelse } from '../overlegg'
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
  const { event, løypeId } = side
  // Et speilvendt kart er lagt om på samme måte som et dreid.
  const dreid = (side.rotasjon?.grader ?? 0) % 360 !== 0 || side.speilet === true
  const påKartet = kartfaste(objekterIVisningen(event.objekter, løypeId, side.del), løypeId, { dreid })
  const bareKart = { ...side, event: { ...event, objekter: (event.objekter ?? []).filter((o) => påKartet.has(o.id)) } }
  const kartlerret = await tilLerret(await løypetegning(kart, { ...bareKart, utsnitt: område }), område, skala, bredde, høyde)
  const tegn = async (s: Sidevalg) =>
    (await tilLerret(await løypetegning(kart, { ...s, utsnitt: område, utenKart: true }), område, skala, bredde, høyde, false))
      .getContext('2d')!
      .getImageData(0, 0, bredde, høyde)
  const med = await tegn(side)
  const uten = await tegn(bareKart)
  const p = med.data
  const q = uten.data
  for (let i = 0; i < p.length; i += 4) {
    const lik =
      Math.abs(p[i]! - q[i]!) + Math.abs(p[i + 1]! - q[i + 1]!) + Math.abs(p[i + 2]! - q[i + 2]!) + Math.abs(p[i + 3]! - q[i + 3]!) <=
      12
    if (lik) p[i + 3] = 0
  }
  const layout = await createImageBitmap(med)
  return { kart: kartlerret.transferToImageBitmap(), layout }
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
    if (f.t === 'forhåndArk') {
      const r = await løyperPåArk(kart, f.sider, f.samleark)
      const første = r.ark[0]
      if (!første) throw new Error('Det er ingen løyper på arket.')
      const lerret = await arkTilLerret(første, f.piksler / Math.max(første.bredde, første.høyde))
      const bilde = lerret.transferToImageBitmap()
      svar({ t: 'forhånd', id: f.id, ok: true, bilde, advarsler: r.advarsler.flat() }, [bilde])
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
      const lerret = await tilLerret(t, område, skala, bredde, høyde)
      const blob = await lerret.convertToBlob(
        f.format === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.9 },
      )
      lerret.width = 0
      lerret.height = 0
      const data = new Uint8Array(await blob.arrayBuffer())
      svar(
        { t: 'bilde', id: f.id, ok: true, bilde: { data, område, skala, bredde, høyde, nedskalert } },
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
      for (const flis of plan.fliser) {
        const bit = new OffscreenCanvas(flis.bredde, flis.høyde)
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
      }
      lerret.width = 0
      lerret.height = 0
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
    const skala = f.piksler / Math.max(o.maxX - o.minX, o.maxY - o.minY)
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
