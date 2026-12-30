export interface FaceRdCaptureResult {
  mode: 'native-rd' | 'sandbox';
  pidDataXml?: string;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      FaceRd?: {
        captureFace: (options: {
          pidOptionsXml: string;
          packageName?: string;
          intentAction?: string;
        }) => Promise<{ pidDataXml?: string; response?: string }>;
      };
    };
  };
  AndroidFaceRd?: {
    captureFace: (pidOptionsXml: string) => string | Promise<string>;
  };
}

export function hasNativeFaceRdBridge(): boolean {
  const win = window as CapacitorWindow;
  return Boolean(win.Capacitor?.Plugins?.FaceRd?.captureFace || win.AndroidFaceRd?.captureFace);
}

/**
 * Invokes UIDAI AadhaarFaceRD (`in.gov.uidai.facerd`) via Capacitor plugin or
 * Android WebView bridge when running inside the Android APK. Falls back to
 * sandbox mode in desktop/mobile web browsers for local testing.
 */
export async function captureWithFaceRd(params: {
  pidOptionsXml: string;
  packageName?: string;
  intentAction?: string;
}): Promise<FaceRdCaptureResult> {
  const win = window as CapacitorWindow;
  const isNative = Boolean(win.Capacitor?.isNativePlatform?.());
  const capPlugin = win.Capacitor?.Plugins?.FaceRd;

  if (capPlugin?.captureFace) {
    try {
      const res = await capPlugin.captureFace({
        pidOptionsXml: params.pidOptionsXml,
        packageName: params.packageName || 'in.gov.uidai.facerd',
        intentAction: params.intentAction || 'in.gov.uidai.rdservice.face.CAPTURE',
      });
      const pidDataXml = (res?.pidDataXml || res?.response || '').trim();
      if (!pidDataXml) {
        throw new Error('Empty PidData response received from AadhaarFaceRD.');
      }
      return { mode: 'native-rd', pidDataXml };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/not installed|FACE_RD_NOT_INSTALLED/i.test(msg)) {
        throw new Error(
          'AadhaarFaceRD app (in.gov.uidai.facerd) is not installed on this device. Please install it from Google Play Store.'
        );
      }
      throw new Error(msg || 'Aadhaar Face RD capture was cancelled or failed.');
    }
  }

  if (win.AndroidFaceRd?.captureFace) {
    const raw = await Promise.resolve(win.AndroidFaceRd.captureFace(params.pidOptionsXml));
    const pidDataXml = (raw || '').trim();
    if (!pidDataXml) {
      throw new Error('Empty PidData response received from Android Face RD bridge.');
    }
    return { mode: 'native-rd', pidDataXml };
  }

  if (isNative) {
    throw new Error(
      'FaceRd native Capacitor plugin is not registered in the Android APK. Add FaceRdPlugin.java to MainActivity.'
    );
  }

  // Web browser fallback for dev/testing outside Android APK
  return { mode: 'sandbox' };
}
