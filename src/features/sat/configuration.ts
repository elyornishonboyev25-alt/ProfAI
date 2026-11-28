import type { SATAttempt, SATModule } from './practiceTest4'

export type SATTimingConfiguration = {
  timing: 'standard' | 'custom' | 'untimed'
  customMinutes?: number
  breakEnabled: boolean
}

/** Allocate whole seconds proportionally to official durations, retaining the exact total. */
export function configuredSATModules(modules: SATModule[], config: SATTimingConfiguration): SATModule[] {
  if (config.timing !== 'custom') return modules
  const minutes = config.customMinutes
  if (!Number.isInteger(minutes) || minutes! < modules.length || minutes! > 1440) throw new Error(`Enter a whole number from ${modules.length} to 1440 minutes.`)
  const official = modules.reduce((sum, module) => sum + module.durationSeconds, 0)
  const total = minutes! * 60
  let allocated = 0
  return modules.map((module, index) => {
    const seconds = index === modules.length - 1 ? total - allocated : Math.round(total * module.durationSeconds / official)
    allocated += seconds
    return { ...module, durationSeconds: seconds }
  })
}

export function hasSATCountdown(attempt: SATAttempt) {
  return attempt.mode === 'exam' || (attempt.configuration !== undefined && attempt.configuration.timing !== 'untimed')
}
