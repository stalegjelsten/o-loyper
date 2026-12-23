import type { Control, Course } from './types'

/** Om løypa har en start midt i, som løypene i en tsjekkisk stafett. */
export function harFlereStarter(løype: Pick<Course, 'controlIds'>, controls: readonly Control[]): boolean {
  const starter = new Set(controls.filter((c) => c.kind === 'start').map((c) => c.id))
  return løype.controlIds.filter((id) => starter.has(id)).length > 1
}
