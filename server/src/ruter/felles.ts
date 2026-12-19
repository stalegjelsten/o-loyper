/**
 * Det flere av rutemodulene bruker, og som ikke trenger konteksten: tak for
 * kroppene og et par rene hjelpere.
 */
/**
 * Klokker (og spor fra dem) i ett klokkeløp. Koden er adgangen, og den deles
 * vidt; taket gjør at en som har den, ikke kan fylle opp basen og disken.
 * Godt over det et stort løp har av løpere.
 */
export const MAKS_KLOKKER_PER_LØP = 500

/**
 * `content-disposition` for en fil med et vilkårlig navn.
 *
 * Node nekter å sende en header med tegn utenfor latin-1, og et filnavn som
 * «Løype_Ørnes.ocd» ga derfor serverfeil. Det ekte navnet går i `filename*`
 * (RFC 6266/5987, UTF-8 og prosentkodet), og `filename` får en ren
 * ASCII-utgave for klienter som ikke leser den.
 */
export function vedlegg(filnavn: string): string {
  const ascii =
    filnavn
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[æÆ]/g, (t) => (t === 'æ' ? 'ae' : 'AE'))
      .replace(/[øØ]/g, (t) => (t === 'ø' ? 'o' : 'O'))
      .replace(/[^\x20-\x7e]|["\\]/g, '_') || 'fil'
  const kodet = encodeURIComponent(filnavn).replace(
    /['()*]/g,
    (t) => `%${t.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${ascii}"; filename*=UTF-8''${kodet}`
}

/** Taket for kroppen til innloggingen: ett passord, ikke en fil. */
export const MAKS_INNLOGGING = 4 * 1024
/** Kartopplysninger og omriss til et kart i kartarkivet. */
export const MAKS_KROPP_KARTINFO = 64 * 1024

/**
 * Står merket i `If-None-Match`?
 *
 * Hodet kan bære flere merker, og en mellomtjener som har komprimert svaret
 * kan ha gjort merket svakt (`W/"…"`). Begge deler er fortsatt samme innhold.
 */
export function harMerke(hode: string | undefined, etag: string): boolean {
  if (!hode) return false
  return hode
    .split(',')
    .map((m) => m.trim().replace(/^W\//, ''))
    .some((m) => m === etag || m === '*')
}
