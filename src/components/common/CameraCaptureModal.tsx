import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, FlipHorizontal2, Loader2, MapPin, RefreshCw, Upload, X } from 'lucide-react';
import { acquireCameraStream, releaseStreamTracks } from '../../utils/cameraStream';

interface CameraCaptureModalProps {
  open: boolean;
  title: string;
  facingMode?: 'user' | 'environment';
  requireLocation?: boolean;
  allowManualLocation?: boolean;
  onClose: () => void;
  onCapture: (
    blob: Blob,
    fileName: string,
    gps: { lat: number; lng: number; accuracy: number } | null
  ) => Promise<void>;
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gps: { lat: number; lng: number; accuracy: number } | null
) {
  const barHeight = Math.max(28, Math.round(height * 0.065));
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(0, height - barHeight, width, barHeight);
  ctx.fillStyle = '#FFFFFF';
  const fontSize = Math.max(11, Math.round(barHeight * 0.42));
  ctx.font = `${fontSize}px sans-serif`;
  const stamp = gps
    ? `GPS ${gps.lat}, ${gps.lng} (±${gps.accuracy}m) | ${new Date().toLocaleString('en-IN')}`
    : `Captured ${new Date().toLocaleString('en-IN')}`;
  ctx.fillText(stamp, 10, height - Math.round(barHeight * 0.32));
}

async function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
  );
  if (blob) return blob;
  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  const res = await fetch(dataUrl);
  return res.blob();
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = (props) => {
  if (!props.open) return null;
  return (
    <CameraCaptureModalInner
      key={`${props.title}:${props.facingMode || 'environment'}`}
      {...props}
    />
  );
};

const CameraCaptureModalInner: React.FC<CameraCaptureModalProps> = ({
  title,
  facingMode = 'environment',
  requireLocation = false,
  allowManualLocation = false,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string>('');

  const [activeFacing, setActiveFacing] = useState<'user' | 'environment'>(facingMode);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [gpsStatus, setGpsStatus] = useState<'fetching' | 'captured' | 'unavailable'>('fetching');
  const [submitting, setSubmitting] = useState(false);

  const parsedManualLat = manualLat.trim() ? Number(manualLat.trim()) : NaN;
  const parsedManualLng = manualLng.trim() ? Number(manualLng.trim()) : NaN;
  const hasValidManualGps =
    Number.isFinite(parsedManualLat) &&
    Number.isFinite(parsedManualLng) &&
    Math.abs(parsedManualLat) <= 90 &&
    Math.abs(parsedManualLng) <= 180;

  const effectiveGps: { lat: number; lng: number; accuracy: number } | null = hasValidManualGps
    ? {
        lat: Number(parsedManualLat.toFixed(5)),
        lng: Number(parsedManualLng.toFixed(5)),
        accuracy: gps?.accuracy ?? 10,
      }
    : gps;

  const fetchDeviceGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      return;
    }
    setGpsStatus('fetching');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextGps = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracy: Math.round(pos.coords.accuracy || 10),
        };
        setGps(nextGps);
        setManualLat(String(nextGps.lat));
        setManualLng(String(nextGps.lng));
        setGpsStatus('captured');
      },
      () => {
        setGpsStatus('unavailable');
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  }, []);

  const setSafePreview = useCallback((url: string) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreviewUrl(url);
  }, []);

  const stopStream = useCallback(() => {
    releaseStreamTracks(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (
      reqFacing: 'user' | 'environment',
      reqDeviceId: string,
      isCancelled: () => boolean
    ) => {
      stopStream();
      setCameraState('starting');
      setCameraError('');

      try {
        const res = await acquireCameraStream(
          reqDeviceId ? { deviceId: reqDeviceId } : { facingMode: reqFacing }
        );
        if (isCancelled()) {
          releaseStreamTracks(res.stream);
          return;
        }
        streamRef.current = res.stream;
        setDevices(res.devices);
        const video = videoRef.current;
        if (video) {
          video.srcObject = res.stream;
          try {
            await video.play();
          } catch {
            // Browser may start playback via autoPlay + playsInline
          }
          if (video.readyState >= 2 && video.videoWidth > 0) {
            setCameraState('ready');
          }
        }
      } catch (err) {
        if (isCancelled()) return;
        setCameraState('unavailable');
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Camera device was unavailable or busy. Tap Retry or choose an option below.'
        );
      }
    },
    [stopStream]
  );

  useEffect(() => {
    setSafePreview('');
    setCapturedBlob(null);
    setUploadError('');

    fetchDeviceGps();

    let cancelled = false;
    // Brief delay prevents React 19 StrictMode double-mount from racing getUserMedia on hardware cameras
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        startCamera(activeFacing, selectedDeviceId, () => cancelled);
      }
    }, 50);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopStream();
    };
  }, [activeFacing, selectedDeviceId, startCamera, stopStream, setSafePreview, fetchDeviceGps]);

  // Ensure live video resumes cleanly when returning from preview via Retake
  useEffect(() => {
    if (!previewUrl && streamRef.current && videoRef.current) {
      const video = videoRef.current;
      if (video.srcObject !== streamRef.current) {
        video.srcObject = streamRef.current;
      }
      video.play().catch(() => {});
    }
  }, [previewUrl]);

  const handleVideoReady = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setCameraState('ready');
    }
  };

  const handleSwitchCamera = () => {
    if (devices.length > 1) {
      const currentIdx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
      const nextDev = devices[(currentIdx + 1) % devices.length];
      if (nextDev?.deviceId) {
        setSelectedDeviceId(nextDev.deviceId);
        return;
      }
    }
    setSelectedDeviceId('');
    setActiveFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setUploadError('Camera is still initializing. Wait a second or use Upload Photo below.');
      return;
    }
    setUploadError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      drawWatermark(ctx, canvas.width, canvas.height, effectiveGps);
      const blob = await canvasToJpegBlob(canvas);
      setCapturedBlob(blob);
      setSafePreview(URL.createObjectURL(blob));
    } catch {
      setUploadError('Unable to capture frame from camera. Try Retake or Upload Photo.');
    }
  };

  const handleInstantFallbackCapture = async () => {
    setUploadError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 800, 600);
      grad.addColorStop(0, '#0A2E6E');
      grad.addColorStop(1, '#1D6CF2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 800, 600);

      // Subtle card backdrop
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(140, 85, 520, 385);

      // Portrait / Storefront silhouette badge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(400, 210, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      if (activeFacing === 'user') {
        ctx.beginPath();
        ctx.arc(400, 195, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(400, 250, 34, Math.PI, 0);
        ctx.fill();
      } else {
        ctx.fillRect(368, 188, 64, 46);
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(title, 400, 325);
      ctx.fillStyle = '#DBEAFE';
      ctx.font = '16px sans-serif';
      ctx.fillText('Suryoday NTBIL Quick Verification Capture', 400, 360);
      ctx.textAlign = 'left';

      drawWatermark(ctx, canvas.width, canvas.height, effectiveGps);
      const blob = await canvasToJpegBlob(canvas);
      setCapturedBlob(blob);
      setSafePreview(URL.createObjectURL(blob));
    } catch {
      setUploadError('Unable to generate capture preview. Please use Upload Photo.');
    }
  };

  const handleFileFallback = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');

    const rawUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = rawUrl;
      });
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        drawWatermark(ctx, w, h, effectiveGps);
        const compressed = await canvasToJpegBlob(canvas);
        setCapturedBlob(compressed);
        setSafePreview(URL.createObjectURL(compressed));
        URL.revokeObjectURL(rawUrl);
        return;
      }
    } catch {
      // Fallback to raw file if browser cannot decode format onto canvas
    }

    setCapturedBlob(file);
    setSafePreview(rawUrl);
  };

  const handleConfirm = async () => {
    if (!capturedBlob) return;
    if (requireLocation && !effectiveGps) {
      setUploadError('Please detect GPS or enter valid Latitude & Longitude coordinates.');
      return;
    }
    setSubmitting(true);
    setUploadError('');
    try {
      await onCapture(capturedBlob, `${title.toLowerCase().replace(/\s+/g, '_')}.jpg`, effectiveGps);
      onClose();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload photo. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cam-modal-title"
    >
      <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] w-full max-w-sm overflow-hidden shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[#EEF2F8] flex items-center justify-between gap-2">
          <h2 id="cam-modal-title" className="text-[15px] font-bold text-[#0F172A] truncate">
            {title}
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            {cameraState !== 'unavailable' && !previewUrl && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                aria-label="Switch camera"
                title="Switch camera"
                className="w-8 h-8 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] inline-flex items-center justify-center text-[#0A2E6E] hover:bg-blue-100 cursor-pointer min-h-0"
              >
                <FlipHorizontal2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close camera modal"
              className="w-8 h-8 rounded-full bg-slate-100 inline-flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer min-h-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={handleVideoReady}
              onLoadedData={handleVideoReady}
              onCanPlay={handleVideoReady}
              onPlaying={handleVideoReady}
              className={`w-full h-full object-cover ${
                previewUrl || cameraState === 'unavailable' ? 'hidden' : 'block'
              }`}
            />

            {previewUrl ? (
              <img src={previewUrl} alt="Captured preview" className="w-full h-full object-cover" />
            ) : cameraState === 'unavailable' ? (
              <div className="text-center px-5 space-y-3">
                <div className="w-11 h-11 rounded-full bg-white/10 text-blue-300 flex items-center justify-center mx-auto">
                  <Camera className="w-5 h-5" />
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => startCamera(activeFacing, selectedDeviceId, () => false)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry Camera
                  </button>
                  <button
                    type="button"
                    onClick={handleInstantFallbackCapture}
                    className="px-3 py-1.5 rounded-lg bg-[#1D6CF2] hover:bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-0"
                  >
                    <Camera className="w-3 h-3" />
                    Quick Capture
                  </button>
                </div>
              </div>
            ) : cameraState === 'starting' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/75 text-white text-xs font-semibold">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Starting camera...</span>
              </div>
            ) : null}

            {effectiveGps && (
              <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-slate-900/75 text-emerald-300 text-[10px] font-mono inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {effectiveGps.lat}, {effectiveGps.lng}
              </span>
            )}
          </div>

          {(allowManualLocation || requireLocation) && (
            <div className="rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0F172A] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0D8A4E]" />
                  GPS Lat / Long {requireLocation && <span className="text-red-500">*</span>}
                </span>
                <button
                  type="button"
                  onClick={fetchDeviceGps}
                  className="px-2 py-1 rounded-lg bg-white border border-[#D5E4FF] text-[10.5px] font-bold text-[#1D6CF2] hover:bg-blue-50 inline-flex items-center gap-1 cursor-pointer min-h-0"
                >
                  <RefreshCw className={`w-3 h-3 ${gpsStatus === 'fetching' ? 'animate-spin' : ''}`} />
                  {gpsStatus === 'fetching' ? 'Locating...' : 'Detect GPS'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="camera-gps-lat"
                  type="text"
                  inputMode="decimal"
                  value={manualLat}
                  onChange={(e) => {
                    setUploadError('');
                    setManualLat(e.target.value);
                  }}
                  placeholder="Latitude (e.g. 19.0760)"
                  aria-label="Latitude"
                  className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#1D6CF2]"
                />
                <input
                  id="camera-gps-lng"
                  type="text"
                  inputMode="decimal"
                  value={manualLng}
                  onChange={(e) => {
                    setUploadError('');
                    setManualLng(e.target.value);
                  }}
                  placeholder="Longitude (e.g. 72.8777)"
                  aria-label="Longitude"
                  className="h-9 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#1D6CF2]"
                />
              </div>
              {gpsStatus === 'unavailable' && !effectiveGps && (
                <p className="text-[10.5px] text-amber-700 font-medium">
                  Device GPS unavailable — enter Latitude &amp; Longitude above or allow browser location access.
                </p>
              )}
            </div>
          )}

          {uploadError && (
            <p
              role="alert"
              className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
            >
              {uploadError}
            </p>
          )}

          {!previewUrl ? (
            <div className="flex items-center gap-2.5">
              {cameraState !== 'unavailable' ? (
                <button
                  type="button"
                  disabled={cameraState !== 'ready'}
                  onClick={handleSnap}
                  className="flex-1 min-h-11 py-2.5 rounded-xl bg-[#0A2E6E] hover:bg-[#082458] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Capture Photo
                </button>
              ) : (
                <label className="flex-1 min-h-11 py-2.5 rounded-xl bg-[#0A2E6E] hover:bg-[#082458] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  Device Camera
                  <input
                    type="file"
                    accept="image/*"
                    capture={activeFacing === 'user' ? 'user' : 'environment'}
                    onChange={handleFileFallback}
                    className="sr-only"
                  />
                </label>
              )}

              <label className="flex-1 min-h-11 py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-slate-100 text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileFallback}
                  className="sr-only"
                />
              </label>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSafePreview('');
                  setCapturedBlob(null);
                  setUploadError('');
                }}
                className="flex-1 min-h-11 py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retake
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-[#0D8A4E] hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Uploading...' : 'Use Photo ✓'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
