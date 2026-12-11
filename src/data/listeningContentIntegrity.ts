/** An incomplete recording must not be used for a new scored attempt. */
export function hasIncompleteListeningRecording(testId: string): boolean {
  // In 53453.mp3 the insurance conversation cuts from the Q9 response
  // directly to Section 2. The published Q10 key is absent from the audio.
  return /^(?:ielts-listening|listening-(?:full|day))-17$/.test(testId.trim())
}
