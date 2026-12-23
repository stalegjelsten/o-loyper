import { createLucideIcon } from 'lucide-react'

/**
 * Løypesymbolene fra kartnormen, tegnet som Lucide-ikoner.
 *
 * Lucide har ingen ikoner for start, post og mål, og det en orienterer kjenner
 * igjen på et halvt blikk, er nettopp formene som står trykt på kartet. De
 * tegnes derfor her i samme rutenett (24 × 24, strek 2, runde ender), slik at
 * de står likt med resten av ikonene i verktøylinja og i lister.
 */

/** Start: likesidet trekant med spissen opp. */
export const IkonStart = createLucideIcon('ikon-start', [
  ['path', { d: 'M12 3.5 21.5 20h-19Z', key: 'trekant' }],
])

/** Post: én ring. */
export const IkonPost = createLucideIcon('ikon-post', [
  ['circle', { cx: '12', cy: '12', r: '8', key: 'ring' }],
])

/** Mål: to ringer i hverandre. */
export const IkonMål = createLucideIcon('ikon-maal', [
  ['circle', { cx: '12', cy: '12', r: '9.5', key: 'ytre' }],
  ['circle', { cx: '12', cy: '12', r: '5.5', key: 'indre' }],
])

/** Kartbytte: trekanten fra start, med et punkt der byttet skjer. */
export const IkonKartbytte = createLucideIcon('ikon-kartbytte', [
  ['path', { d: 'M12 3.5 21.5 20h-19Z', key: 'trekant' }],
  ['circle', { cx: '12', cy: '14.5', r: '1.5', fill: 'currentColor', key: 'punkt' }],
])

/** Kartutdeling: kartet som rekkes fram fra en stolpe. */
export const IkonKartutdeling = createLucideIcon('ikon-kartutdeling', [
  ['path', { d: 'M5 21V3', key: 'stolpe' }],
  ['path', { d: 'M3 21h4', key: 'fot' }],
  ['path', { d: 'M9 6h11v9H9Z', key: 'kart' }],
  ['path', { d: 'm12 12 2.5-3 3 4', key: 'strek' }],
])

/** Obligatorisk kryssingspunkt: to buer med ryggen mot hverandre, som på kartet. */
export const IkonKryssing = createLucideIcon('ikon-kryssing', [
  ['path', { d: 'M8 3c3 3 3 15 0 18', key: 'venstre' }],
  ['path', { d: 'M16 3c-3 3-3 15 0 18', key: 'høyre' }],
])

/** Knekk et strekk: et strekk med et knekkpunkt på toppen. */
export const IkonKnekk = createLucideIcon('ikon-knekk', [
  ['path', { d: 'M3 20 12 6l9 14', key: 'strekk' }],
  ['circle', { cx: '12', cy: '6', r: '2.5', fill: 'currentColor', key: 'punkt' }],
])

/** Klype-O: strekket fra posten, og omveien om en ekstrapost. */
export const IkonKlype = createLucideIcon('ikon-klype', [
  ['path', { d: 'M3 20h18', key: 'strekk' }],
  ['path', { d: 'M4.5 17 9.5 9.5', key: 'ut' }],
  ['path', { d: 'm14.5 9.5 5 7.5', key: 'videre' }],
  ['circle', { cx: '12', cy: '6', r: '3.5', key: 'post' }],
])

/** Merket løype: stiplet strek. */
export const IkonMerketLøype = createLucideIcon('ikon-merket-loype', [
  ['path', { d: 'M3 12h3', key: 'a' }],
  ['path', { d: 'M10.5 12h3', key: 'b' }],
  ['path', { d: 'M18 12h3', key: 'c' }],
])

/** Forbudt område: en rute med skravering, slik det trykkes. */
export const IkonForbudtOmråde = createLucideIcon('ikon-forbudt-omrade', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', key: 'rute' }],
  ['path', { d: 'M8 3v18', key: 'a' }],
  ['path', { d: 'M12 3v18', key: 'b' }],
  ['path', { d: 'M16 3v18', key: 'c' }],
])

/** Sperring: en tykk grense med krysskravert belte under, slik den trykkes. */
export const IkonSperring = createLucideIcon('ikon-sperring', [
  ['path', { d: 'M3 8h18', strokeWidth: '3.5', key: 'grense' }],
  ['path', { d: 'M4 20 10 10', key: 'a1' }],
  ['path', { d: 'M10 20 16 10', key: 'a2' }],
  ['path', { d: 'M16 20 20 13.3', key: 'a3' }],
  ['path', { d: 'M4 10 10 20', key: 'b1' }],
  ['path', { d: 'M10 10 16 20', key: 'b2' }],
  ['path', { d: 'M16 10 20 16.7', key: 'b3' }],
])

/** Midlertidig stengt område (ISSprOM 714): tett krysskravur med heltrukket kant. */
export const IkonStengtOmråde = createLucideIcon('ikon-stengt-omrade', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '1.5', key: 'ramme' }],
  ['path', { d: 'M3 9 9 3', key: 'a1' }],
  ['path', { d: 'M3 15 15 3', key: 'a2' }],
  ['path', { d: 'M3 21 21 3', key: 'a3' }],
  ['path', { d: 'M9 21 21 9', key: 'a4' }],
  ['path', { d: 'M15 21 21 15', key: 'a5' }],
  ['path', { d: 'M15 3 21 9', key: 'b1' }],
  ['path', { d: 'M9 3 21 15', key: 'b2' }],
  ['path', { d: 'M3 3 21 21', key: 'b3' }],
  ['path', { d: 'M3 9 15 21', key: 'b4' }],
  ['path', { d: 'M3 15 9 21', key: 'b5' }],
])

/** Drikkepost (713): begeret fra kartnormen. */
export const IkonDrikke = createLucideIcon('ikon-drikke', [
  ['ellipse', { cx: '12', cy: '6.5', rx: '6.5', ry: '2.2', key: 'åpning' }],
  ['path', { d: 'M5.5 6.5 8 19.5h8l2.5-13', key: 'beger' }],
])

/** Førstehjelp (712): korset fra kartnormen. */
export const IkonFørstehjelp = createLucideIcon('ikon-forstehjelp', [
  ['path', { d: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z', key: 'kors' }],
])

/** Forbudt rute (711): tydelig kryss. */
export const IkonForbudtRute = createLucideIcon('ikon-forbudt-rute', [
  ['path', { d: 'M5 5 19 19', key: 'a' }],
  ['path', { d: 'M19 5 5 19', key: 'b' }],
])

/** Kryssingsseksjon (710.2): linje langs veg/gjerde med endemerker. */
/** Tekst langs linje: en bue med bokstaver som følger den. */
export const IkonLinjetekst = createLucideIcon('ikon-linjetekst', [
  ['path', { d: 'M3 20c4-6 14-6 18 0', key: 'bue' }],
  ['path', { d: 'M6 12.5 4.5 9M3.4 10.7l2.9-1.4', key: 'a' }],
  ['path', { d: 'M10.5 9.5V5M9 5h3', key: 'b' }],
  ['path', { d: 'M15 9.8 16 5.5M14.6 6l2.8.6', key: 'c' }],
])

/** Korridor: et belte med to kanter som svinger. */
export const IkonKorridor = createLucideIcon('ikon-korridor', [
  ['path', { d: 'M3 15c4-9 8 4 12-5 2-4 4-4 6-3', key: 'øvre' }],
  ['path', { d: 'M3 21c5-9 9 4 13-4 2-4 3-4 5-3', key: 'nedre' }],
])

export const IkonKryssingsseksjon = createLucideIcon('ikon-kryssingsseksjon', [
  ['path', { d: 'M4 17 20 7', key: 'linje' }],
  ['path', { d: 'M2.5 14.5 5.5 19.5', key: 'ende-a' }],
  ['path', { d: 'M18.5 4.5 21.5 9.5', key: 'ende-b' }],
])

/** Parkering (P): avrundet ramme med P inni. */
export const IkonParkering = createLucideIcon('ikon-parkering', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '3', key: 'ramme' }],
  ['path', { d: 'M9 17V7h4a3 3 0 0 1 0 6H9', key: 'p' }],
])

/** Informasjon (i): sirkel med i inni. */
export const IkonInformasjon = createLucideIcon('ikon-informasjon', [
  ['circle', { cx: '12', cy: '12', r: '9', key: 'ring' }],
  ['path', { d: 'M12 16v-5', key: 'stamme' }],
  ['circle', { cx: '12', cy: '7.5', r: '0.8', fill: 'currentColor', key: 'prikk' }],
])

/** Toalett (WC): ramme med W og C. */
export const IkonToalett = createLucideIcon('ikon-toalett', [
  ['rect', { x: '2.5', y: '5', width: '19', height: '14', rx: '2.5', key: 'ramme' }],
  ['path', { d: 'M5.5 9 7 15l1.5-4 1.5 4 1.5-6', key: 'w' }],
  ['path', { d: 'M18 10.2a2.5 2.5 0 1 0 0 3.6', key: 'c' }],
])

/** Mål areal / overflate: mangekant med hjørnepunkter. */
export const IkonMålAreal = createLucideIcon('ikon-maal-areal', [
  ['path', { d: 'M6 5 18 4l3 11-9 5-7-6Z', strokeDasharray: '2.5 2', key: 'flate' }],
  ['circle', { cx: '6', cy: '5', r: '1.6', fill: 'currentColor', key: 'a' }],
  ['circle', { cx: '18', cy: '4', r: '1.6', fill: 'currentColor', key: 'b' }],
  ['circle', { cx: '21', cy: '15', r: '1.6', fill: 'currentColor', key: 'c' }],
  ['circle', { cx: '12', cy: '20', r: '1.6', fill: 'currentColor', key: 'd' }],
  ['circle', { cx: '5', cy: '14', r: '1.6', fill: 'currentColor', key: 'e' }],
])

/** Postbeskrivelse: tabellen med kolonnene A–H. */
export const IkonPostbeskrivelse = createLucideIcon('ikon-postbeskrivelse', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '1', key: 'ramme' }],
  ['path', { d: 'M3 9h18', key: 'rad1' }],
  ['path', { d: 'M3 15h18', key: 'rad2' }],
  ['path', { d: 'M9 3v18', key: 'kol1' }],
  ['path', { d: 'M15 3v18', key: 'kol2' }],
])

/**
 * Verktøyikoner til kartredigereren, formet etter konvensjonene i OCAD og
 * OpenOrienteering Mapper, men tegnet i Lucide-rutenettet (24 × 24, strek 2).
 */

/** Rediger punkter (OCAD «Edit Vertex» / OOMapper «Edit Line»): peker på et knekkpunkt langs en strek. */
export const IkonRedigerPunkter = createLucideIcon('ikon-rediger-punkter', [
  ['path', { d: 'M3 17C4 12.5 5.5 10 7 9', key: 'strek-v' }],
  ['path', { d: 'M11 7.5C14 6.5 17 5.5 21 4', key: 'strek-h' }],
  ['rect', { x: '6.5', y: '6', width: '4.5', height: '4.5', rx: '0.5', key: 'punkt' }],
  ['path', { d: 'M12 12l2.6 9.2 2.1-3.9 3.9-2.1Z', key: 'peker' }],
])

/** Buer (OCAD Bézier-modus): kurve med knekkpunkt og tangenthåndtak. */
export const IkonBuer = createLucideIcon('ikon-buer', [
  ['path', { d: 'M3.5 19.5C3.5 12 7 8 10 7.2', key: 'bue-v' }],
  ['path', { d: 'M14 7.2C17 8 20.5 12 20.5 19.5', key: 'bue-h' }],
  ['path', { d: 'M5.5 7h4.5', key: 'arm-v' }],
  ['path', { d: 'M14 7h4.5', key: 'arm-h' }],
  ['circle', { cx: '4', cy: '7', r: '1.5', key: 'handtak-v' }],
  ['circle', { cx: '20', cy: '7', r: '1.5', key: 'handtak-h' }],
  ['rect', { x: '10', y: '5', width: '4', height: '4', rx: '0.5', key: 'punkt' }],
])

/** Bytt symbol (OOMapper «Switch Symbol» / OCAD «Change Symbol»): ett symbol → et annet. */
export const IkonByttSymbol = createLucideIcon('ikon-bytt-symbol', [
  ['rect', { x: '2.5', y: '8.5', width: '6', height: '7', rx: '1', fill: 'currentColor', key: 'fra' }],
  ['path', { d: 'M11 12h5.5', key: 'pil-stamme' }],
  ['path', { d: 'm14 9.5 2.5 2.5-2.5 2.5', key: 'pil-spiss' }],
  ['rect', { x: '18.5', y: '5', width: '3', height: '14', rx: '0.8', key: 'til' }],
])

/** Nytt punkt på strek (OCAD «Add Vertex»): strek med knekkpunkt og pluss. */
export const IkonNyttPunkt = createLucideIcon('ikon-nytt-punkt', [
  ['path', { d: 'M3 16 8.5 9.5', key: 'v' }],
  ['path', { d: 'M12 8.5 20 11', key: 'h' }],
  ['rect', { x: '8', y: '6.5', width: '4', height: '4', rx: '0.5', key: 'punkt' }],
  ['path', { d: 'M17 15v6', key: 'pluss-v' }],
  ['path', { d: 'M14 18h6', key: 'pluss-h' }],
])

/** Fjern punkt fra strek (OCAD «Remove Vertex»): strek med knekkpunkt og minus. */
export const IkonFjernPunkt = createLucideIcon('ikon-fjern-punkt', [
  ['path', { d: 'M3 16 8.5 9.5', key: 'v' }],
  ['path', { d: 'M12 8.5 20 11', key: 'h' }],
  ['rect', { x: '8', y: '6.5', width: '4', height: '4', rx: '0.5', key: 'punkt' }],
  ['path', { d: 'M14 18h6', key: 'minus' }],
])

/** Lag hull i flate (OCAD «Cut Hole» / OOMapper «Cut Hole»): flate med utskåret hull i midten. */
export const IkonLagHull = createLucideIcon('ikon-lag-hull', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2', key: 'flate' }],
  ['circle', { cx: '12', cy: '12', r: '4.5', strokeDasharray: '2.5 2', key: 'hull' }],
])

/** Slå sammen linjer (OOMapper «Connect Paths» / OCAD «Merge»): to linjeender som kobles i ett punkt. */
export const IkonSlåSammen = createLucideIcon('ikon-sla-sammen', [
  ['path', { d: 'M3 17C5.5 14 7.5 12 9.5 12', key: 'venstre' }],
  ['path', { d: 'M14.5 12C16.5 12 18.5 10 21 7', key: 'høyre' }],
  ['circle', { cx: '12', cy: '12', r: '2.5', fill: 'currentColor', key: 'skjøt' }],
  ['circle', { cx: '3.5', cy: '17', r: '1.2', key: 'ende-v' }],
  ['circle', { cx: '20.5', cy: '7', r: '1.2', key: 'ende-h' }],
])

/** Rette vinkler: en skjev firkant ved siden av en med rette hjørner og hjørnemerke. */
export const IkonRetteVinkler = createLucideIcon('ikon-rette-vinkler', [
  ['path', { d: 'M4 20h16V6H4Z', key: 'firkant' }],
  ['path', { d: 'M4 15h5v5', key: 'hjørne' }],
])

/** 90°-modus (ortogonal tegning): rett vinkel med hjørnemerke. */
export const Ikon90Modus = createLucideIcon('ikon-90-modus', [
  ['path', { d: 'M5 4v15h15', key: 'vinkel' }],
  ['path', { d: 'M5 13h6v6', key: 'merke' }],
])

/**
 * Flytt kartet i ramma: ramma står, og pilene inni den flytter det som er
 * under. Paret med `IkonFlyttRamma`, der pilene står utenfor.
 */
export const IkonFlyttIRamma = createLucideIcon('ikon-flytt-i-ramma', [
  ['rect', { x: '2', y: '2', width: '20', height: '20', rx: '2', key: 'ramme' }],
  ['path', { d: 'M12 6.5v11M6.5 12h11', key: 'kors' }],
  ['path', { d: 'm10 8.5 2-2 2 2', key: 'opp' }],
  ['path', { d: 'm10 15.5 2 2 2-2', key: 'ned' }],
  ['path', { d: 'm8.5 10-2 2 2 2', key: 'venstre' }],
  ['path', { d: 'm15.5 10 2 2-2 2', key: 'høyre' }],
])

/** Flytt ramma: ramma i midten med piler ut til alle sider — hele arket flyttes. */
export const IkonFlyttRamma = createLucideIcon('ikon-flytt-ramma', [
  ['rect', { x: '8', y: '8', width: '8', height: '8', rx: '1', key: 'ramme' }],
  ['path', { d: 'M12 5.5V2m-2 2 2-2 2 2', key: 'opp' }],
  ['path', { d: 'M12 18.5V22m-2-2 2 2 2-2', key: 'ned' }],
  ['path', { d: 'M5.5 12H2m2-2-2 2 2 2', key: 'venstre' }],
  ['path', { d: 'M18.5 12H22m-2-2 2 2-2 2', key: 'høyre' }],
])
