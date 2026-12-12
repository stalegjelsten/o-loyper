/**
 * Navnet appen har hos verten (`INSTANSNAVN` i `.env`). Serveren skriver det
 * inn i `index.html` når den sender den (`medAppnavn` i
 * `server/src/appnavn.ts`), så appen leser det derfra: det er med også uten
 * dekning, i den lagrede utgaven av sida.
 */
export const STANDARD_APPNAVN = 'O-løyper'

export function appnavn(): string {
  if (typeof document === 'undefined') return STANDARD_APPNAVN
  const meta = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')
  return meta?.content.trim() || STANDARD_APPNAVN
}
