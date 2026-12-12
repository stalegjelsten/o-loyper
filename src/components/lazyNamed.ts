import { lazy, type ComponentType } from 'react'

/** Lazy-laster en navngitt komponent-eksport fra en modul. */
export function lazyNamed<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends Record<string, any>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  K extends { [P in keyof T]: T[P] extends ComponentType<any> ? P : never }[keyof T],
>(last: () => Promise<T>, navn: K) {
  return lazy(() => last().then((m) => ({ default: m[navn] })))
}
