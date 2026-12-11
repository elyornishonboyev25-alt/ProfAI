import { useCallback, useRef, useState, type SetStateAction } from 'react'

/** Keep the latest edit available to unload handlers, even before React commits. */
export function useCheckpointState<T>(initial: T | (() => T)) {
  const [value, render] = useState(initial)
  const latest = useRef(value)
  const setValue = useCallback((update: SetStateAction<T>) => {
    const next = typeof update === 'function' ? (update as (previous: T) => T)(latest.current) : update
    latest.current = next
    render(() => next)
  }, [])
  return [value, setValue, latest] as const
}
