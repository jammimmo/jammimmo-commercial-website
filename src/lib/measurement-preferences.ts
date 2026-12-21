/** Also called by the event and replay helpers outside the layout. */
export function declinesMeasurement(): boolean {
  return typeof navigator !== 'undefined' && (
    navigator.doNotTrack === '1' ||
    ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true)
  );
}
