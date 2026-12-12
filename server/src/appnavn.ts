/**
 * Navnet appen har hos verten (`INSTANSNAVN`, se `konfig.ts`): i fanen, på
 * hjemskjermen, øverst i appen og på sidene serveren lager selv.
 *
 * Appen bygges med navnet `STANDARD_APPNAVN`. Serveren skriver det om i
 * `index.html` og manifestet når den sender dem (`medAppnavn`), så navnet er
 * en linje i `.env` og en omstart, ikke en ny bygging.
 */
export const STANDARD_APPNAVN = 'O-løyper'

/** Filene i den bygde appen som har navnet i seg. */
export const FILER_MED_APPNAVN = new Set(['index.html', 'manifest.webmanifest'])

const html = (s: string) =>
  s.replace(/[&<>"']/g, (t) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[t]!)

/**
 * Innholdet i `index.html` eller manifestet med navnet byttet ut. Tittelen og
 * navnet på hjemskjermen i HTML-en; `name` og `short_name` i manifestet.
 */
export function medAppnavn(innhold: string, filnavn: string, navn: string): string {
  if (navn === STANDARD_APPNAVN) return innhold
  if (filnavn.endsWith('.webmanifest')) {
    try {
      const manifest = JSON.parse(innhold) as Record<string, unknown>
      return JSON.stringify({ ...manifest, name: navn, short_name: navn })
    } catch {
      return innhold
    }
  }
  const trygt = html(navn)
  return innhold
    .replace(`<title>${STANDARD_APPNAVN}</title>`, `<title>${trygt}</title>`)
    .replace(
      `<meta name="apple-mobile-web-app-title" content="${STANDARD_APPNAVN}" />`,
      `<meta name="apple-mobile-web-app-title" content="${trygt}" />`,
    )
}
