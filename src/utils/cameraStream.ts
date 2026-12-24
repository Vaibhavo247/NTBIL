export interface CameraAcquireResult {
  stream: MediaStream;
  devices: MediaDeviceInfo[];
  activeDeviceId?: string;
}

export class CameraAcquireError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

let inFlightAcquire: Promise<unknown> | null = null;
let activeGlobalStream: MediaStream | null = null;

export function releaseStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore track stop errors
    }
  }
  if (activeGlobalStream === stream) {
    activeGlobalStream = null;
  }
}

function classifyMediaError(err: unknown): CameraAcquireError {
  if (!window.isSecureContext) {
    return new CameraAcquireError(
      'SecurityError',
      'Live camera requires HTTPS or localhost. Tap Upload Photo below to take or choose a picture.'
    );
  }
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return new CameraAcquireError(
        err.name,
        'Camera permission was denied. Allow camera access in browser/OS settings or tap Upload Photo below.'
      );
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return new CameraAcquireError(
        err.name,
        'Live webcam not detected. Use Device Camera, Upload Photo, or Instant Capture below.'
      );
    }
    if (
      err.name === 'NotReadableError' ||
      err.name === 'TrackStartError' ||
      err.name === 'AbortError'
    ) {
      return new CameraAcquireError(
        err.name,
        `Camera is busy in another app/tab or blocked in privacy settings (${err.name}). Tap Retry or choose an option below.`
      );
    }
    return new CameraAcquireError(
      err.name,
      `Camera unavailable (${err.name}: ${err.message || 'access error'}). Choose an option below.`
    );
  }
  return new CameraAcquireError(
    'UnknownError',
    'Camera unavailable on this device. Tap Retry or choose an option below.'
  );
}

async function tryGetUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia(constraints);
}

/**
 * Serializes camera acquisition across StrictMode double-mounts and switches,
 * tries facingMode -> generic video -> explicit videoinput deviceIds.
 */
export async function acquireCameraStream(options: {
  facingMode?: 'user' | 'environment';
  deviceId?: string;
}): Promise<CameraAcquireResult> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraAcquireError(
      window.isSecureContext ? 'Unsupported' : 'SecurityError',
      window.isSecureContext
        ? 'Live camera API is not supported in this browser. Choose an option below.'
        : 'Live camera requires HTTPS or localhost. Choose an option below.'
    );
  }

  // Wait for any previous in-flight getUserMedia request to settle so hardware isn't double-opened
  if (inFlightAcquire) {
    await inFlightAcquire.catch(() => {});
  }

  const run = (async (): Promise<CameraAcquireResult> => {
    if (activeGlobalStream) {
      releaseStreamTracks(activeGlobalStream);
      await new Promise((r) => setTimeout(r, 150));
    }

    const attempts: MediaStreamConstraints[] = options.deviceId
      ? [
          { video: { deviceId: { exact: options.deviceId } }, audio: false },
          { video: true, audio: false },
        ]
      : [
          {
            video: {
              facingMode: { ideal: options.facingMode || 'environment' },
            },
            audio: false,
          },
          { video: true, audio: false },
        ];

    let primaryError: unknown = null;
    let stream: MediaStream | null = null;

    for (const constraints of attempts) {
      try {
        stream = await tryGetUserMedia(constraints);
        break;
      } catch (err) {
        if (!primaryError) primaryError = err;
      }
    }

    // Retry once after a short hardware settle in case Mac/Android AVFoundation was releasing a prior session
    if (!stream) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        stream = await tryGetUserMedia({ video: true, audio: false });
      } catch (err) {
        if (!primaryError) primaryError = err;
      }
    }

    // Fallback: enumerate all videoinput cameras and try built-in/physical cameras before virtual/continuity ones
    let videoDevices: MediaDeviceInfo[] = [];
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
    } catch {
      videoDevices = [];
    }

    if (!stream && videoDevices.length > 0) {
      const sortedDevices = [...videoDevices].sort((a, b) => {
        const aVirtual = /virtual|obs|continuity|iphone|ipad|snap|ndi/i.test(a.label) ? 1 : 0;
        const bVirtual = /virtual|obs|continuity|iphone|ipad|snap|ndi/i.test(b.label) ? 1 : 0;
        return aVirtual - bVirtual;
      });
      for (const dev of sortedDevices) {
        if (!dev.deviceId || dev.deviceId === options.deviceId) continue;
        try {
          stream = await tryGetUserMedia({
            video: { deviceId: { exact: dev.deviceId } },
            audio: false,
          });
          break;
        } catch (err) {
          if (!primaryError) primaryError = err;
        }
      }
    }

    if (!stream) {
      throw classifyMediaError(primaryError);
    }

    activeGlobalStream = stream;
    try {
      const refreshed = await navigator.mediaDevices.enumerateDevices();
      videoDevices = refreshed.filter((d) => d.kind === 'videoinput');
    } catch {
      // keep existing list
    }

    const activeTrack = stream.getVideoTracks()[0];
    const activeDeviceId = activeTrack?.getSettings?.().deviceId || options.deviceId;

    return {
      stream,
      devices: videoDevices,
      activeDeviceId,
    };
  })();

  inFlightAcquire = run;
  try {
    return await run;
  } finally {
    if (inFlightAcquire === run) {
      inFlightAcquire = null;
    }
  }
}
