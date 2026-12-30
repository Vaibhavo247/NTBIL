import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, ChevronRight, MapPin, Store, User } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
import { CameraCaptureModal } from '../common/CameraCaptureModal';

interface UploadImagesScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onNext: () => void;
}

export const UploadImagesScreen: React.FC<UploadImagesScreenProps> = ({
  state,
  onChange,
  onBack,
  onNext,
}) => {
  const [timerSeconds, setTimerSeconds] = useState(109);
  const [activeSlot, setActiveSlot] = useState<'customer_selfie' | 'business_image' | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({
            lat: Number(pos.coords.latitude.toFixed(4)),
            lng: Number(pos.coords.longitude.toFixed(4)),
            acc: Math.round(pos.coords.accuracy || 5),
          });
        },
        () => setGpsCoords(null),
        { enableHighAccuracy: true, timeout: 4000 }
      );
    }
  }, []);

  useEffect(() => {
    if (timerSeconds <= 0) return;
    const id = window.setInterval(() => {
      setTimerSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerSeconds]);

  const selfieDoc = state.documents.customer_selfie;
  const businessDoc = state.documents.business_image;

  const handleCaptureUpload = async (
    blob: Blob,
    fileName: string,
    gps: { lat: number; lng: number; accuracy: number } | null
  ) => {
    if (!activeSlot || !state.applicationId) return;
    setError('');
    const uploaded = await api.uploadDocument(state.applicationId, activeSlot, blob, fileName, gps);
    onChange((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        [activeSlot]: uploaded,
      },
    }));
  };

  const handleNext = () => {
    if (!selfieDoc || !businessDoc) {
      setError('Please capture both the Customer Live Selfie and Business Storefront photo.');
      return;
    }
    setError('');
    onNext();
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Upload Images" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={2} />

      <div className="p-4 space-y-3.5 flex-1">
        <div>
          <span className="apk-eyebrow">STEP 2 &bull; LIVE VERIFICATION</span>
          <h2 className="mt-0.5 apk-title">Upload Images</h2>
          <p className="mt-1 apk-subtitle">
            Please upload customer and business image to proceed with your verification.
          </p>
        </div>

        {/* Card 1: Applicant Photo */}
        <div className="apk-card">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#131B70]">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
              Applicant Photo
            </span>
            {selfieDoc && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D8A4E] bg-[#EAF7EC] border border-[#B8F0CB] px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" /> Captured
              </span>
            )}
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="relative mb-3">
              {selfieDoc ? (
                <div className="relative w-28 h-24 rounded-2xl overflow-hidden border-2 border-[#0D8A4E] shadow-sm">
                  <img
                    src={selfieDoc.fileUrl}
                    alt="Captured customer selfie"
                    className="w-full h-full object-cover"
                  />
                  {selfieDoc.gpsLat != null && selfieDoc.gpsLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 backdrop-blur-[1px] px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-white flex items-center justify-center gap-1 truncate">
                      <MapPin className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {selfieDoc.gpsLat}, {selfieDoc.gpsLng}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full flex items-center justify-center border-2 border-dashed bg-[#F7F9FC] border-[#CBD5E1] text-slate-400">
                  <User className="w-9 h-9" />
                </div>
              )}
              <span className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#1D6CF2] text-white flex items-center justify-center shadow-sm border-2 border-white">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </div>

            <h3 className="text-[14px] font-bold text-[#0F172A]">Customer Image</h3>
            <p className="mt-1 text-[11.5px] text-[#64759A] max-w-[260px]">
              Live selfie capture &bull; Ensure well-lit background &bull; No glasses or masks
            </p>

            <button
              type="button"
              onClick={() => setActiveSlot('customer_selfie')}
              className={`mt-3.5 px-4 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer min-h-0 ${
                selfieDoc
                  ? 'border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E]'
                  : 'border-[#D5E4FF] bg-[#EEF4FF] text-[#1D6CF2] hover:bg-blue-100'
              }`}
            >
              {selfieDoc ? 'Retake Live Selfie' : 'Take Live Selfie'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: Commercial Unit */}
        <div className="apk-card">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#131B70]">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
              Commercial Unit
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-amber-200 text-[#B45309] text-[10px] font-bold tabular-nums">
              {timerSeconds}s Timer Active
            </span>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="relative mb-3">
              {businessDoc ? (
                <div className="relative w-28 h-24 rounded-2xl overflow-hidden border-2 border-[#0D8A4E] shadow-sm">
                  <img
                    src={businessDoc.fileUrl}
                    alt="Captured business storefront"
                    className="w-full h-full object-cover"
                  />
                  {businessDoc.gpsLat != null && businessDoc.gpsLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 backdrop-blur-[1px] px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-white flex items-center justify-center gap-1 truncate">
                      <MapPin className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {businessDoc.gpsLat}, {businessDoc.gpsLng}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full flex items-center justify-center border-2 border-dashed bg-[#F7F9FC] border-[#CBD5E1] text-slate-400">
                  <Store className="w-8 h-8" />
                </div>
              )}
              <span className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#1D6CF2] text-white flex items-center justify-center shadow-sm border-2 border-white">
                <Camera className="w-3.5 h-3.5" />
              </span>
            </div>

            <h3 className="text-[14px] font-bold text-[#0F172A]">Business Image</h3>
            <p className="mt-1 text-[11.5px] text-[#64759A] max-w-[270px]">
              Capture shop exterior with signboard &bull; Geo-tagged photo required
            </p>

            <button
              type="button"
              onClick={() => setActiveSlot('business_image')}
              className={`mt-3.5 px-4 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer min-h-0 ${
                businessDoc
                  ? 'border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E]'
                  : 'border-[#D5E4FF] bg-[#EEF4FF] text-[#1D6CF2] hover:bg-blue-100'
              }`}
            >
              {businessDoc ? 'Retake Storefront' : 'Capture Storefront'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* GPS Status Indicator */}
        <div className="apk-callout-info py-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#0D8A4E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0D8A4E]" />
              {gpsCoords ? `GPS Active (±${gpsCoords.acc}m)` : 'GPS Ready on Capture'}
            </span>
            <span className="text-[#64759A] font-mono tabular-nums">
              {gpsCoords ? `${gpsCoords.lat}° N, ${gpsCoords.lng}° E` : 'Location required on capture'}
            </span>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
      </div>

      <div className="apk-cta-dock">
        <button type="button" onClick={handleNext} className="apk-btn-primary">
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <CameraCaptureModal
        open={activeSlot !== null}
        title={activeSlot === 'customer_selfie' ? 'Customer Live Selfie' : 'Commercial Unit Storefront'}
        facingMode={activeSlot === 'customer_selfie' ? 'user' : 'environment'}
        requireLocation={true}
        allowManualLocation={true}
        onClose={() => setActiveSlot(null)}
        onCapture={handleCaptureUpload}
      />
    </div>
  );
};
