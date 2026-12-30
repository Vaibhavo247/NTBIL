import React, { useState } from 'react';
import { Camera, Check, CheckCircle2, ChevronRight, MapPin, QrCode, X } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
import { CameraCaptureModal } from '../common/CameraCaptureModal';

interface MoreBusinessImagesScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onNext: () => void;
}

const IMAGE_SLOTS: {
  slot: string;
  title: string;
  required: boolean;
  facingMode?: 'user' | 'environment';
}[] = [
  { slot: 'storefront', title: 'Storefront', required: true },
  { slot: 'stock_inventory', title: 'Stock & Inventory', required: true },
  { slot: 'cash_counter', title: 'Cash Counter & Billing', required: false },
  { slot: 'selfie_with_merchant', title: 'Selfie with Merchant', required: true, facingMode: 'user' },
];

export const MoreBusinessImagesScreen: React.FC<MoreBusinessImagesScreenProps> = ({
  state,
  onChange,
  onBack,
  onNext,
}) => {
  const [activeSlot, setActiveSlot] = useState<{
    slot: string;
    title: string;
    facingMode?: 'user' | 'environment';
  } | null>(null);
  const [error, setError] = useState('');

  const handleCaptureUpload = async (
    blob: Blob,
    fileName: string,
    gps: { lat: number; lng: number; accuracy: number } | null
  ) => {
    if (!activeSlot || !state.applicationId) return;
    setError('');
    const uploaded = await api.uploadDocument(
      state.applicationId,
      activeSlot.slot,
      blob,
      fileName,
      gps
    );
    onChange((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        [activeSlot.slot]: uploaded,
      },
    }));
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !state.applicationId) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Business QR file must be 5MB or smaller.');
      return;
    }
    setError('');
    const uploaded = await api.uploadDocument(
      state.applicationId,
      'business_qr',
      file,
      file.name,
      null
    );
    onChange((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        business_qr: uploaded,
      },
    }));
  };

  const handleNext = () => {
    const missing = IMAGE_SLOTS.filter((s) => s.required && !state.documents[s.slot]).map(
      (s) => s.title
    );
    if (!state.documents.business_qr) missing.push('Business QR Image');

    if (missing.length > 0) {
      setError(`Please upload required photos: ${missing.join(', ')}.`);
      return;
    }
    setError('');
    onNext();
  };

  const qrDoc = state.documents.business_qr;

  return (
    <div className="apk-screen">
      <AppHeader title="More Business Images" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={2} />

      <div className="px-4 pt-4 pb-6 flex-1 flex flex-col">
        <div className="mb-4">
          <p className="apk-eyebrow">Step 2 of 6</p>
          <h2 className="apk-title mt-1">More Business Images</h2>
          <p className="apk-subtitle mt-1.5">
            Upload additional geo-tagged photos of the business premises, inventory, and storefront to
            support the loan underwriting process.
          </p>
        </div>

        {/* 2x2 Grid */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {IMAGE_SLOTS.map((item) => {
            const doc = state.documents[item.slot];
            return (
              <div
                key={item.slot}
                className="apk-card-compact flex flex-col"
              >
                <div className="flex items-center justify-between gap-1 mb-2">
                  <span className="text-[12px] font-bold text-[#0F172A] truncate">
                    {item.title}
                  </span>
                  {item.required ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[9.5px] font-bold shrink-0">
                      Req.
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#5B6B82] text-[9.5px] font-semibold shrink-0">
                      Optional
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setActiveSlot({
                      slot: item.slot,
                      title: item.title,
                      facingMode: item.facingMode,
                    })
                  }
                  className={`h-24 rounded-xl border border-dashed overflow-hidden flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    doc
                      ? 'bg-[#EAF7EC] border-[#16A34A] text-[#0D8A4E]'
                      : 'bg-[#F7F9FC] border-[#D9E2F1] text-[#5B6B82] hover:bg-[#EEF4FF] hover:border-[#1D6CF2]'
                  }`}
                >
                  {doc ? (
                    <img
                      src={doc.fileUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <div className="apk-icon-circle w-8 h-8">
                        <Camera className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-semibold">+ Tap to capture</span>
                    </>
                  )}
                </button>

                <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#5B6B82]">
                  <span className="inline-flex items-center gap-1 text-[#0D8A4E] font-semibold">
                    <MapPin className="w-3 h-3" />
                    GPS Tagged
                  </span>
                  <span className="tabular-nums font-bold text-[#3D4E68]">
                    {doc ? '1/1' : '0/1'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Upload Business QR Image */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[14px] font-extrabold text-[#0F172A]">Upload Business QR Image</h3>
            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
              Req.
            </span>
          </div>
          <p className="text-[12px] text-[#5B6B82] mb-2.5">
            Supports Paytm, BharatPe, PhonePe, Google Pay or Bank QR standee
          </p>

          <div className="apk-card-compact">
            <label
              className={`w-full py-6 px-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                qrDoc
                  ? 'bg-[#EAF7EC] border-[#16A34A] text-[#0D8A4E]'
                  : 'bg-[#F7F9FC] border-[#D9E2F1] text-[#3D4E68] hover:border-[#1D6CF2] hover:bg-[#EEF4FF]/60'
              }`}
            >
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleQrFileChange}
                className="sr-only"
              />
              <div className={qrDoc ? 'apk-icon-circle-green' : 'apk-icon-circle'}>
                {qrDoc ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <QrCode className="w-5 h-5" />
                )}
              </div>
              <span className="text-[12.5px] font-bold text-[#0F172A] text-center">
                {qrDoc ? `${qrDoc.fileName} Uploaded ✓` : '+ Tap to scan or upload QR'}
              </span>
              <span className="text-[11px] text-[#5B6B82]">PNG, JPG or PDF up to 5MB</span>
            </label>

            <div className="mt-2.5 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1 text-[#0D8A4E] font-semibold">
                <MapPin className="w-3 h-3" />
                Timestamp Verified
              </span>
              <span className="text-[#3D4E68] tabular-nums font-bold">
                {qrDoc ? '1/1 Uploaded' : '0/1 Uploaded'}
              </span>
            </div>
          </div>
        </div>

        {/* Photo Guidelines */}
        <div className="apk-callout-info mb-4">
          <h4 className="text-[12.5px] font-extrabold text-[#0F172A] mb-2">
            Photo Guidelines for Faster Approval
          </h4>
          <ul className="space-y-1.5 text-[11.5px] text-[#3D4E68]">
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#0D8A4E] shrink-0 mt-0.5" />
              <span>Capture clear storefront with business signboard &amp; name clearly legible.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[#0D8A4E] shrink-0 mt-0.5" />
              <span>Ensure good interior lighting with raw material or retail stock visible.</span>
            </li>
            <li className="flex items-start gap-2">
              <X className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
              <span>Do not upload blurry photos, gallery screenshots, or night captures.</span>
            </li>
          </ul>
        </div>

        {error && (
          <p
            role="alert"
            className="mb-3 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
      </div>

      <div className="apk-cta-dock">
        <button
          type="button"
          onClick={handleNext}
          className="apk-btn-primary"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <CameraCaptureModal
        open={activeSlot !== null}
        title={activeSlot?.title || 'Capture Photo'}
        facingMode={activeSlot?.facingMode || 'environment'}
        requireLocation={true}
        allowManualLocation={true}
        onClose={() => setActiveSlot(null)}
        onCapture={handleCaptureUpload}
      />
    </div>
  );
};
