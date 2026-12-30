import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Home,
  Image as ImageIcon,
  Lock,
  MapPin,
  RefreshCw,
  RotateCcw,
  Store,
  User,
  Users,
} from 'lucide-react';
import {
  OnboardingState,
  PersonAddress,
  ScreenId,
  UploadedDocMeta,
  UserRole,
} from '../../types/onboarding';
import { api } from '../../api/client';
import { maskAadhaarDisplay } from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
import { CameraCaptureModal } from '../common/CameraCaptureModal';
import { SendBackModal, SendBackStageOption } from '../common/SendBackModal';

const AO_TO_RO_STAGES: SendBackStageOption[] = [
  { step: 'upload-images', label: 'Upload Images (Business & Customer Photos)' },
  { step: 'applicant-kyc', label: 'Applicant KYC Details' },
  { step: 'applicant-address', label: 'Applicant Address' },
  { step: 'co-applicant-kyc', label: 'Co-Applicant KYC Details' },
  { step: 'co-applicant-address', label: 'Co-Applicant Address' },
  { step: 'bre-check', label: 'CRIF / BRE Eligibility' },
  { step: 'select-loan-amount', label: 'Select Loan Amount' },
  { step: 'review-loan-summary', label: 'Loan Summary' },
];

interface AocpvVerificationScreenProps {
  state: OnboardingState;
  userRole?: UserRole | null;
  aoDisplayName?: string;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onBackToApps?: () => void;
  onSentBackToRo?: (applicationId: string) => void;
  onNext: (updatedState: OnboardingState) => void;
}

const SLOT_LABELS: Record<string, string> = {
  ro_field_image: 'RO Uploaded Field Photo',
  customer_selfie: 'Initial Customer Selfie',
  business_image: 'Initial Business Storefront',
  storefront: 'Storefront Photo',
  stock_inventory: 'Stock & Inventory',
  business_qr: 'Business QR Image',
  vkyc_snapshot: 'VKYC Snapshot',
};

const AOCPV_SLOTS = new Set([
  'aocpv_customer_selfie',
  'aocpv_home_image',
  'aocpv_other_image',
  'aocpv_extra_image',
]);

type ActiveSlotKey =
  | 'aocpv_customer_selfie'
  | 'aocpv_home_image'
  | 'aocpv_other_image'
  | 'aocpv_extra_image';

export const AocpvVerificationScreen: React.FC<AocpvVerificationScreenProps> = ({
  state,
  userRole,
  aoDisplayName = 'AO Field Officer',
  onChange,
  onBack,
  onBackToApps,
  onSentBackToRo,
  onNext,
}) => {
  const [activeSlot, setActiveSlot] = useState<{
    slot: ActiveSlotKey;
    title: string;
    facingMode: 'user' | 'environment';
    requireLocation?: boolean;
  } | null>(null);
  const [refreshingDocs, setRefreshingDocs] = useState(false);
  const [submittingAo, setSubmittingAo] = useState(false);
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [error, setError] = useState('');

  const isAoRole = userRole === 'AO';

  const handleSendBackToRo = async (payload: { reason: string; targetStep?: ScreenId }) => {
    if (!state.applicationId) return;
    setSendingBack(true);
    setError('');
    try {
      await api.sendBackToRo(state.applicationId, {
        reason: payload.reason,
        targetStep: payload.targetStep || 'upload-images',
        sentBackBy: aoDisplayName,
      });
      setSendBackOpen(false);
      onSentBackToRo?.(state.applicationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to move case back to RO.');
    } finally {
      setSendingBack(false);
    }
  };

  const roDocs = Object.values(state.documents).filter((doc) => !AOCPV_SLOTS.has(doc.slot));
  const aocpvSelfie = state.documents.aocpv_customer_selfie;
  const aocpvHome = state.documents.aocpv_home_image;
  const aocpvOther = state.documents.aocpv_other_image;
  const aocpvExtra = state.documents.aocpv_extra_image;

  const verifiedRoImages = state.aocpv?.verifiedRoImages ?? false;
  const remarks = state.aocpv?.remarks ?? '';
  const homeLat = aocpvHome?.gpsLat ?? state.aocpv?.homeGpsLat ?? null;
  const homeLng = aocpvHome?.gpsLng ?? state.aocpv?.homeGpsLng ?? null;
  const hasHomeGps = homeLat != null && homeLng != null;

  const isAoCompleted =
    Boolean(state.aocpv?.completedAt) &&
    Boolean(aocpvSelfie) &&
    Boolean(aocpvHome);

  const updateAocpv = (patch: Partial<NonNullable<OnboardingState['aocpv']>>) => {
    if (!isAoRole) return;
    setError('');
    onChange((prev) => ({
      ...prev,
      aocpv: {
        verifiedRoImages: prev.aocpv?.verifiedRoImages ?? false,
        remarks: prev.aocpv?.remarks ?? '',
        ...prev.aocpv,
        ...patch,
      },
    }));
  };

  const handleRefreshImages = async () => {
    if (!state.applicationId) return;
    setRefreshingDocs(true);
    setError('');
    try {
      const fresh = await api.getApplication(state.applicationId);
      const docsMap: Record<string, UploadedDocMeta> = {};
      for (const doc of fresh.documents || []) {
        docsMap[doc.slot] = doc;
      }
      onChange((prev) => ({
        ...prev,
        ...fresh.data,
        applicationId: fresh.id,
        status: fresh.status,
        utrRef: fresh.utrRef || '',
        documents: { ...prev.documents, ...docsMap },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh application images.');
    } finally {
      setRefreshingDocs(false);
    }
  };

  const handleCaptureUpload = async (
    blob: Blob,
    fileName: string,
    gps: { lat: number; lng: number; accuracy: number } | null
  ) => {
    if (!activeSlot || !state.applicationId || !isAoRole) return;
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
      ...(activeSlot.slot === 'aocpv_home_image' && gps
        ? {
            aocpv: {
              verifiedRoImages: prev.aocpv?.verifiedRoImages ?? false,
              remarks: prev.aocpv?.remarks ?? '',
              ...prev.aocpv,
              homeGpsLat: gps.lat,
              homeGpsLng: gps.lng,
              homeGpsAccuracy: gps.accuracy,
            },
          }
        : {}),
    }));
  };

  const canAoSubmit =
    isAoRole &&
    verifiedRoImages &&
    Boolean(aocpvSelfie) &&
    Boolean(aocpvHome) &&
    hasHomeGps;

  const canProceed = isAoRole ? canAoSubmit : isAoCompleted;

  const handleNext = async () => {
    if (!isAoRole) {
      if (!isAoCompleted) {
        setError('AOCPV verification must be completed by the AO role first.');
        return;
      }
      onNext(state);
      return;
    }

    if (!verifiedRoImages) {
      setError('Please confirm that you have reviewed the RO / uploaded images.');
      return;
    }
    if (!aocpvSelfie || !aocpvHome) {
      setError(
        'Please capture Customer Selfie and Home Image (with Lat/Long) to continue.'
      );
      return;
    }
    if (!hasHomeGps) {
      setError('Home Image must include valid Latitude & Longitude coordinates.');
      return;
    }
    if (!state.applicationId) return;

    setSubmittingAo(true);
    setError('');
    try {
      const res = await api.submitAoAocpv(state.applicationId, {
        verifiedRoImages: true,
        remarks: remarks.trim(),
        completedBy: aoDisplayName,
        homeGpsLat: homeLat,
        homeGpsLng: homeLng,
        homeGpsAccuracy: state.aocpv?.homeGpsAccuracy ?? null,
        finalize: false,
      });

      const updatedState: OnboardingState = {
        ...state,
        ...res.data,
        documents: state.documents,
        status: res.status,
      };
      onChange(() => updatedState);
      onNext(updatedState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit AOCPV verification.');
    } finally {
      setSubmittingAo(false);
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title="AOCPV Verification"
        onBack={onBack}
        helpText="Performed separately by Assessment Officer (AO): verify RO images and capture live Customer Selfie, Home Image (with Lat/Long), and Premises photo."
      />
      <StepProgressBar currentStep={3} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <div>
          <span className="apk-eyebrow">STEP 3 &bull; AO FIELD VERIFICATION</span>
          <h2 className="mt-0.5 apk-title">AOCPV Field Check</h2>
          <p className="mt-1 apk-subtitle">
            {isAoRole
              ? 'Verify RO uploaded images below, then capture Customer Selfie, Home Image (with Lat/Long), and Other premises image.'
              : 'This step is performed separately by the AO role. Once AO completes verification, refresh to continue.'}
          </p>
        </div>

        {/* Minimal Role Separation Notice for Non-AO */}
        {!isAoRole && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span className="font-medium leading-snug">
                {isAoCompleted
                  ? `Completed by ${state.aocpv?.completedBy || 'AO'}. Click below to continue.`
                  : 'Pending AO role verification (sign in as AO to complete AOCPV).'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRefreshImages}
                disabled={refreshingDocs}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-bold hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingDocs ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {onBackToApps && !isAoCompleted && (
                <button
                  type="button"
                  onClick={onBackToApps}
                  className="px-2.5 py-1 rounded-lg bg-[#0A2E6E] text-white text-[11px] font-bold hover:bg-[#082458] cursor-pointer min-h-0"
                >
                  Apps
                </button>
              )}
            </div>
          </div>
        )}

        {/* Read-Only Applicant & Co-Applicant Profile Summary */}
        <section className="apk-card space-y-3" aria-label="Applicant and Co-Applicant read-only details">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <Users className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">Applicant &amp; Co-Applicant Details</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Read-Only
            </span>
          </div>

          {(() => {
            const formatAddr = (addr?: PersonAddress) =>
              [addr?.line1, addr?.line2, addr?.line3, addr?.city, addr?.pincode]
                .map((v) => (v || '').trim())
                .filter(Boolean)
                .join(', ');

            const applicantCurrent = formatAddr(state.currentAddress);
            const coApp = state.coApplicant;
            const coCurrent = formatAddr(coApp?.currentAddress);

            const people = [
              {
                heading: 'Applicant',
                name: state.applicantName || 'Pending KYC',
                sub: [state.dob, state.gender].filter(Boolean).join(' • '),
                mobile: state.mobile?.value ? `+91 ${state.mobile.value}` : '—',
                email: state.email?.value || '—',
                pan: state.panNumber || '—',
                aadhaar: state.aadhaar?.value ? maskAadhaarDisplay(state.aadhaar.value) : '—',
                address: applicantCurrent || state.permanentAddress || '—',
              },
              {
                heading: `Co-Applicant${coApp?.relationship ? ` (${coApp.relationship})` : ''}`,
                name: coApp?.name || 'Pending KYC',
                sub: [coApp?.dob, coApp?.gender].filter(Boolean).join(' • '),
                mobile: coApp?.mobile ? `+91 ${coApp.mobile}` : '—',
                email: coApp?.email || '—',
                pan: coApp?.panNumber || '—',
                aadhaar: coApp?.aadhaar?.value ? maskAadhaarDisplay(coApp.aadhaar.value) : '—',
                address: coCurrent || coApp?.permanentAddress || '—',
              },
            ];

            return (
              <div className="space-y-2.5">
                {people.map((person) => (
                  <div
                    key={person.heading}
                    className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 space-y-1.5 text-[11.5px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#131B70]">
                        {person.heading}
                      </span>
                      {person.sub && (
                        <span className="text-[10.5px] text-[#64759A]">{person.sub}</span>
                      )}
                    </div>
                    <p className="text-[13px] font-bold text-[#0F172A]">{person.name}</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[#475467]">
                      <p className="truncate">
                        <span className="text-[#64759A]">Mobile:</span>{' '}
                        <span className="font-mono text-[#0F172A]">{person.mobile}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-[#64759A]">PAN:</span>{' '}
                        <span className="font-mono font-semibold text-[#0F172A]">{person.pan}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-[#64759A]">Email:</span>{' '}
                        <span className="text-[#0F172A]">{person.email}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-[#64759A]">Aadhaar:</span>{' '}
                        <span className="font-mono text-[#0F172A]">{person.aadhaar}</span>
                      </p>
                    </div>
                    <p className="text-[11px] text-[#475467] leading-snug">
                      <span className="text-[#64759A]">Address:</span>{' '}
                      <span className="text-[#0F172A]">{person.address}</span>
                    </p>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        {/* Read-Only Personal Details (shown once entered by AO) */}
        {state.personalInfo?.fatherName && (
        <section className="apk-card space-y-2.5" aria-label="Personal details read-only">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <User className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">Personal Details</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Read-Only
            </span>
          </div>

          <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Title / Prefix
              </p>
              <p className="font-semibold text-[#0F172A]">{state.personalInfo?.title || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Gender
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.gender || state.gender || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Father&apos;s Name
              </p>
              <p className="font-semibold text-[#0F172A] break-words">
                {state.personalInfo?.fatherName || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Mother&apos;s Name
              </p>
              <p className="font-semibold text-[#0F172A] break-words">
                {state.personalInfo?.motherName || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Marital Status
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.maritalStatus || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Occupation Type
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.occupationType || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Employment Status
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.employeeStatus || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Annual Income
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.annualIncome || '—'}
              </p>
            </div>
            <div className="col-span-2 pt-1 border-t border-[#E5ECF6]">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#64759A]">
                Purpose of Loan
              </p>
              <p className="font-semibold text-[#0F172A]">
                {state.personalInfo?.purposeOfLoan || '—'}
              </p>
            </div>
          </div>
        </section>
        )}

        {/* 1. RO & Previously Uploaded Images Viewer */}
        <section className="apk-card">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <ImageIcon className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">RO Uploaded Images ({roDocs.length})</h3>
            </div>
            <button
              type="button"
              onClick={handleRefreshImages}
              disabled={refreshingDocs}
              className="px-2.5 py-1 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[11px] font-bold text-[#1D6CF2] hover:bg-blue-100 inline-flex items-center gap-1 cursor-pointer min-h-0"
            >
              <RefreshCw className={`w-3 h-3 ${refreshingDocs ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {roDocs.length === 0 ? (
            <p className="text-xs text-[#64759A] py-4 text-center bg-[#F7F9FC] rounded-xl border border-dashed border-[#CBD5E1]">
              No RO images uploaded yet. Click Refresh once RO uploads photos.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {roDocs.map((doc) => (
                <a
                  key={doc.slot}
                  href={doc.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2 hover:border-[#1D6CF2] transition-colors block"
                >
                  <div className="relative h-24 rounded-lg overflow-hidden bg-slate-200 mb-1.5">
                    <img
                      src={doc.fileUrl}
                      alt={SLOT_LABELS[doc.slot] || doc.slot}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-slate-900/65 text-white flex items-center justify-center">
                      <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-[#0F172A] truncate">
                    {SLOT_LABELS[doc.slot] || doc.slot}
                  </p>
                  {doc.gpsLat != null && doc.gpsLng != null ? (
                    <p className="text-[10px] font-medium text-[#0D8A4E] inline-flex items-center gap-0.5 mt-0.5">
                      <MapPin className="w-2.5 h-2.5" />
                      {doc.gpsLat}, {doc.gpsLng}
                    </p>
                  ) : (
                    <p className="text-[10px] text-[#64759A] mt-0.5 truncate">{doc.fileName}</p>
                  )}
                </a>
              ))}
            </div>
          )}

          <label className="mt-3.5 pt-3 border-t border-[#EEF2F8] flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer select-none">
            <input
              id="aocpv-ro-verified"
              type="checkbox"
              disabled={!isAoRole}
              checked={verifiedRoImages}
              onChange={(e) => updateAocpv({ verifiedRoImages: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-[#131B70] shrink-0 disabled:cursor-not-allowed"
            />
            <span className="font-semibold leading-snug">
              I have viewed and verified the RO &amp; initially uploaded customer/business images.
            </span>
          </label>
        </section>

        {/* 2. AOCPV Live Captures (Customer Selfie + Home Image w/ Lat Long + Other Image) */}
        <section className="apk-card space-y-3">
          <p className="apk-eyebrow">AOCPV Live Photo Capture</p>

          {/* Customer Selfie */}
          <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {aocpvSelfie ? (
                <div className="relative w-16 h-14 rounded-xl overflow-hidden border-2 border-[#0D8A4E] shrink-0">
                  <img
                    src={aocpvSelfie.fileUrl}
                    alt="AOCPV Customer Selfie"
                    className="w-full h-full object-cover"
                  />
                  {aocpvSelfie.gpsLat != null && aocpvSelfie.gpsLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-1 py-0.5 text-[7.5px] font-mono font-semibold text-white text-center truncate">
                      {aocpvSelfie.gpsLat}, {aocpvSelfie.gpsLng}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-14 h-14 rounded-xl bg-white border border-dashed border-[#CBD5E1] text-slate-400 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">
                  Customer Selfie <span className="text-red-500">*</span>
                </p>
                {aocpvSelfie?.gpsLat != null && aocpvSelfie?.gpsLng != null ? (
                  <p className="text-[10.5px] font-mono font-semibold text-[#0D8A4E] inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {aocpvSelfie.gpsLat}, {aocpvSelfie.gpsLng}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64759A] truncate">
                    {aocpvSelfie ? 'Captured with timestamp' : 'Live front-camera selfie during AOCPV'}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!isAoRole || !verifiedRoImages}
              onClick={() =>
                setActiveSlot({
                  slot: 'aocpv_customer_selfie',
                  title: 'AOCPV Customer Selfie',
                  facingMode: 'user',
                })
              }
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed min-h-0 ${
                aocpvSelfie
                  ? 'bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E]'
                  : 'bg-[#131B70] text-white hover:bg-[#0E1458]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {aocpvSelfie ? 'Retake' : 'Capture'}
            </button>
          </div>

          {/* Home Image (with Lat & Long) */}
          <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {aocpvHome ? (
                <div className="relative w-16 h-14 rounded-xl overflow-hidden border-2 border-[#0D8A4E] shrink-0">
                  <img
                    src={aocpvHome.fileUrl}
                    alt="AOCPV Home Image"
                    className="w-full h-full object-cover"
                  />
                  {homeLat != null && homeLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-1 py-0.5 text-[7.5px] font-mono font-semibold text-white text-center truncate">
                      {homeLat}, {homeLng}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-14 h-14 rounded-xl bg-white border border-dashed border-[#CBD5E1] text-slate-400 flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">
                  Home Image (with Lat &amp; Long) <span className="text-red-500">*</span>
                </p>
                {hasHomeGps ? (
                  <p className="text-[10.5px] font-mono font-semibold text-[#0D8A4E] inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {homeLat}, {homeLng}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64759A] truncate">
                    Geo-tagged home photo with GPS lat/long
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!isAoRole || !verifiedRoImages || !aocpvSelfie}
              onClick={() =>
                setActiveSlot({
                  slot: 'aocpv_home_image',
                  title: 'AOCPV Home Image',
                  facingMode: 'environment',
                  requireLocation: true,
                })
              }
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed min-h-0 ${
                aocpvHome && hasHomeGps
                  ? 'bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E]'
                  : 'bg-[#131B70] text-white hover:bg-[#0E1458]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {aocpvHome ? 'Retake' : 'Capture'}
            </button>
          </div>

          {/* Other Image */}
          <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {aocpvOther ? (
                <div className="relative w-16 h-14 rounded-xl overflow-hidden border-2 border-[#0D8A4E] shrink-0">
                  <img
                    src={aocpvOther.fileUrl}
                    alt="AOCPV Other Image"
                    className="w-full h-full object-cover"
                  />
                  {aocpvOther.gpsLat != null && aocpvOther.gpsLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-1 py-0.5 text-[7.5px] font-mono font-semibold text-white text-center truncate">
                      {aocpvOther.gpsLat}, {aocpvOther.gpsLng}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-14 h-14 rounded-xl bg-white border border-dashed border-[#CBD5E1] text-slate-400 flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">
                  Other Image (Premises / Stock){' '}
                  <span className="text-[#64759A] font-medium">(Optional)</span>
                </p>
                {aocpvOther?.gpsLat != null && aocpvOther?.gpsLng != null ? (
                  <p className="text-[10.5px] font-mono font-semibold text-[#0D8A4E] inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {aocpvOther.gpsLat}, {aocpvOther.gpsLng}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64759A] truncate">
                    {aocpvOther ? 'Captured & saved' : 'Premises, stock or collateral verification photo'}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!isAoRole || !verifiedRoImages || !aocpvHome || !hasHomeGps}
              onClick={() =>
                setActiveSlot({
                  slot: 'aocpv_other_image',
                  title: 'AOCPV Other Image',
                  facingMode: 'environment',
                })
              }
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed min-h-0 ${
                aocpvOther
                  ? 'bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E]'
                  : 'bg-[#131B70] text-white hover:bg-[#0E1458]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {aocpvOther ? 'Retake' : 'Capture'}
            </button>
          </div>

          {/* Optional Extra Image */}
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {aocpvExtra ? (
                <div className="relative w-16 h-14 rounded-lg overflow-hidden border border-[#0D8A4E] shrink-0">
                  <img
                    src={aocpvExtra.fileUrl}
                    alt="AOCPV Extra Photo"
                    className="w-full h-full object-cover"
                  />
                  {aocpvExtra.gpsLat != null && aocpvExtra.gpsLng != null && (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-1 py-0.5 text-[7.5px] font-mono font-semibold text-white text-center truncate">
                      {aocpvExtra.gpsLat}, {aocpvExtra.gpsLng}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-14 h-14 rounded-lg bg-[#F7F9FC] border border-[#D9E2F1] text-slate-400 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">Additional Photo (Optional)</p>
                {aocpvExtra?.gpsLat != null && aocpvExtra?.gpsLng != null ? (
                  <p className="text-[10.5px] font-mono font-semibold text-[#0D8A4E] inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {aocpvExtra.gpsLat}, {aocpvExtra.gpsLng}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64759A]">Any supporting site or document image</p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!isAoRole || !aocpvOther}
              onClick={() =>
                setActiveSlot({
                  slot: 'aocpv_extra_image',
                  title: 'Additional Verification Photo',
                  facingMode: 'environment',
                })
              }
              className="shrink-0 px-3 py-2 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] text-[#0F172A] text-xs font-bold hover:bg-[#EEF4FF] cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed min-h-0"
            >
              {aocpvExtra ? 'Retake' : 'Add Photo'}
            </button>
          </div>

          <div>
            <label htmlFor="aocpv-remarks" className="block apk-eyebrow mb-1.5">
              AOCPV Field Remarks (Optional)
            </label>
            <input
              id="aocpv-remarks"
              type="text"
              placeholder="e.g. Shop open, stock verified in person"
              disabled={!isAoRole || !aocpvOther}
              value={remarks}
              onChange={(e) => updateAocpv({ remarks: e.target.value })}
              className="apk-field bg-white"
            />
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
      </div>

      <div className="apk-cta-dock space-y-2">
        {isAoRole && (
          <button
            type="button"
            disabled={submittingAo || sendingBack}
            onClick={() => setSendBackOpen(true)}
            className="w-full min-h-11 py-2.5 px-4 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Move Back to RO
          </button>
        )}
        <button
          type="button"
          disabled={!canProceed || submittingAo || sendingBack}
          onClick={handleNext}
          className="apk-btn-primary"
        >
          {canProceed ? <CheckCircle2 className="w-4 h-4" /> : null}
          {isAoRole
            ? submittingAo
              ? 'Saving AOCPV...'
              : 'Proceed to Loan Summary'
            : 'Proceed to Final Loan Summary'}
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

      <SendBackModal
        open={sendBackOpen}
        title="Move Case Back to RO"
        subtitle="Return this application to the Relationship Officer (RO) so they can update details and re-submit for AOCPV."
        confirmLabel="Move Back to RO"
        stageOptions={AO_TO_RO_STAGES}
        defaultStage="upload-images"
        submitting={sendingBack}
        onClose={() => setSendBackOpen(false)}
        onConfirm={handleSendBackToRo}
      />
    </div>
  );
};
