import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlipHorizontal2,
  Loader2,
  MapPin,
  RefreshCw,
  Square,
  Video,
  X,
} from 'lucide-react';
import { releaseStreamTracks } from '../../utils/cameraStream';
import { formatINR } from '../../utils/loanCalculator';

interface VideoPdModalProps {
  open: boolean;
  applicantName: string;
  loanAmount: number;
  tenureMonths: number;
  emiAmount: number;
  onClose: () => void;
  onSubmit: (payload: {
    blob: Blob;
    fileName: string;
    durationSec: number;
    remarks: string;
    gps: { lat: number; lng: number; accuracy: number } | null;
    checklist: {
      identityConfirmed: boolean;
      termsExplained: boolean;
      businessConfirmed: boolean;
    };
  }) => Promise<void>;
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export const VideoPdModal: React.FC<VideoPdModalProps> = ({
  open,
  applicantName,
  loanAmount,
  tenureMonths,
  emiAmount,
  onClose,
  onSubmit,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const previewUrlRef = useRef('');

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [identityConfirmed, setIdentityConfirmed] = useState(true);
  const [termsExplained, setTermsExplained] = useState(true);
  const [businessConfirmed, setBusinessConfirmed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const cleanupStream = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      releaseStreamTracks(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startPreview = useCallback(
    async (mode: 'user' | 'environment') => {
      cleanupStream();
      setCameraReady(false);
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera & microphone access is not supported in this browser.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode }, width: { ideal: 720 }, height: { ideal: 960 } },
            audio: true,
          });
        } catch {
          // Fallback to video-only if microphone permission is unavailable
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode } },
            audio: false,
          });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Unable to access camera/mic: ${err.message}`
            : 'Camera/microphone permission denied.'
        );
      }
    },
    [cleanupStream]
  );

  useEffect(() => {
    if (!open) {
      cleanupStream();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = '';
      }
      setPreviewUrl('');
      setRecordedBlob(null);
      setRecording(false);
      setElapsedSec(0);
      setError('');
      return;
    }

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGps({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            accuracy: Math.round(pos.coords.accuracy || 10),
          });
        },
        () => setGps(null),
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }

    if (!previewUrl) {
      startPreview(facingMode);
    }

    return () => {
      cleanupStream();
    };
  }, [open, facingMode, previewUrl, startPreview, cleanupStream]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  if (!open) return null;

  const handleStartRecording = () => {
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setError('Video recording is not supported on this device/browser.');
      return;
    }
    setError('');
    chunksRef.current = [];
    const mimeType = pickSupportedVideoMime();
    const recorder = mimeType
      ? new MediaRecorder(streamRef.current, { mimeType })
      : new MediaRecorder(streamRef.current);

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };
    recorder.onstop = () => {
      const outType = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type: outType });
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setRecordedBlob(blob);
      setPreviewUrl(url);
      setRecording(false);
      cleanupStream();
    };

    recorderRef.current = recorder;
    setElapsedSec(0);
    recorder.start(250);
    setRecording(true);
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleRetake = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    setPreviewUrl('');
    setRecordedBlob(null);
    setElapsedSec(0);
    setError('');
  };

  const handleSave = async () => {
    if (!recordedBlob) {
      setError('Please record the Video PD before submitting.');
      return;
    }
    if (!identityConfirmed || !termsExplained || !businessConfirmed) {
      setError('Please confirm all 3 Video PD checklist items.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      await onSubmit({
        blob: recordedBlob,
        fileName: `bm_video_pd_${Date.now()}.${ext}`,
        durationSec: Math.max(1, elapsedSec),
        remarks: remarks.trim(),
        gps,
        checklist: {
          identityConfirmed,
          termsExplained,
          businessConfirmed,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Video PD.');
    } finally {
      setSubmitting(false);
    }
  };

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-[1px] flex items-center justify-center p-3 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-[#DEE7F6] my-auto">
        <div className="px-4 py-3 border-b border-[#EEF2F8] flex items-center justify-between gap-2 bg-[#EEF4FF]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#131B70] text-white flex items-center justify-center shrink-0">
              <Video className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-sm font-extrabold text-[#0F172A] truncate">
              BM Pre-Disbursement Video PD
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close Video PD modal"
            className="w-8 h-8 rounded-full hover:bg-white/70 flex items-center justify-center cursor-pointer min-h-0"
          >
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
          {/* Guided PD Script */}
          <div className="rounded-xl border border-[#DBEAFE] bg-[#F6FAFF] p-3 text-[11px] text-[#334155] space-y-1">
            <p className="font-extrabold text-[#131B70] uppercase tracking-wider text-[10px]">
              Guided BM Video PD Script
            </p>
            <p className="leading-snug">
              Ask <strong>{applicantName || 'Customer'}</strong> to confirm on camera:{' '}
              <strong>&ldquo;My name is {applicantName || '...'}, I have applied for ₹{formatINR(loanAmount)} for {tenureMonths} months at EMI ₹{formatINR(emiAmount)}/mo.&rdquo;</strong>
            </p>
          </div>

          {/* Video Viewport */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
            {previewUrl ? (
              <video src={previewUrl} controls playsInline className="w-full h-full object-cover" />
            ) : (
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
            )}

            {!previewUrl && !cameraReady && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 text-xs gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Starting camera &amp; mic...</span>
              </div>
            )}

            {cameraError && !previewUrl && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-red-200 bg-slate-900/90">
                {cameraError}
              </div>
            )}

            {recording && (
              <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 tabular-nums shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                REC {mm}:{ss}
              </span>
            )}

            {!previewUrl && !recording && (
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-slate-900/70 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Flip
              </button>
            )}

            {gps && (
              <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-2.5 py-1 text-[10px] font-mono text-white flex items-center justify-center gap-1">
                <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>
                  GPS: {gps.lat}, {gps.lng} (±{gps.accuracy}m)
                </span>
              </div>
            )}
          </div>

          {/* Checklist */}
          <div className="space-y-1.5 rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 text-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64759A] mb-1">
              BM Verification Checklist
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={identityConfirmed}
                onChange={(e) => setIdentityConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[#131B70]"
              />
              <span>Customer identity &amp; live face match verified</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={termsExplained}
                onChange={(e) => setTermsExplained(e.target.checked)}
                className="w-4 h-4 accent-[#131B70]"
              />
              <span>Sanctioned amount, tenure &amp; EMI explained</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={businessConfirmed}
                onChange={(e) => setBusinessConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[#131B70]"
              />
              <span>Business activity &amp; repayment intent confirmed</span>
            </label>
          </div>

          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="BM Video PD remarks (optional)"
            className="apk-field bg-white"
          />

          {error && (
            <p className="text-[11.5px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          {/* Action Buttons */}
          {!previewUrl ? (
            recording ? (
              <button
                type="button"
                onClick={handleStopRecording}
                className="w-full min-h-11 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Recording ({mm}:{ss})
              </button>
            ) : (
              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleStartRecording}
                className="w-full min-h-11 py-2.5 px-4 rounded-xl bg-[#131B70] hover:bg-[#0E1458] disabled:bg-slate-300 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                Start Video PD Recording
              </button>
            )
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRetake}
                className="min-h-11 py-2.5 px-3 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retake Video
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSave}
                className="min-h-11 py-2.5 px-3 rounded-xl bg-[#0D8A4E] hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {submitting ? 'Saving...' : 'Save Video PD'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
