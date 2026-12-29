export type CameraSystemState = 'off' | 'preview' | 'live-assistance';

export function mapCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser site settings, or use Upload Photo below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera device was detected. Connect a camera or use Upload Photo to analyze a saved image.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is currently in use by another app. Close it and try again.';
  }
  if (name === 'OverconstrainedError') {
    return 'The requested camera lens is unavailable on this device. Try switching camera lenses.';
  }
  return 'Unable to start the camera. You can still upload a photo for real AI analysis.';
}

export function isCameraApiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

export function releaseMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped track errors.
    }
  }
}
