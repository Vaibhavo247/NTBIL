import React, { useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  OnboardingState,
  PersonAddress,
  ScreenId,
  UploadedDocMeta,
  UserRole,
} from '../../types/onboarding';
import { api } from '../../api/client';
import { calculateEmi, calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { maskAadhaarDisplay } from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
import { SendBackModal, SendBackStageOption } from '../common/SendBackModal';

const BM_TO_AO_STAGES: SendBackStageOption[] = [
  { step: 'aocpv-verification', label: 'AOCPV Verification (Photos, GPS & Remarks)' },
  { step: 'post-aocpv-loan-summary', label: 'AOCPV Loan Summary (Amount & Downsize)' },
];

interface BmReviewScreenProps {
  state: OnboardingState;
  userRole?: UserRole | null;
  bmDisplayName?: string;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onBackToApps: () => void;
  onSentBackToAo?: (applicationId: string) => void;
  onNext: (updatedState: OnboardingState) => void;
}

const MIN_LOAN = 55000;

const SLOT_LABELS: Record<string, string> = {
  customer_selfie: 'Customer Selfie',
  business_image: 'Business Premises Photo',
  storefront: 'Storefront Photo',
  stock_inventory: 'Stock & Inventory',
  business_qr: 'Business QR Image',
  ro_field_image: 'RO Field Photo',
  aocpv_customer_selfie: 'AOCPV Customer Selfie',
  aocpv_home_image: 'AOCPV Home Photo',
  aocpv_other_image: 'AOCPV Premises / Other Photo',
  aocpv_extra_image: 'AOCPV Additional Photo',
};

function formatAddr(addr?: PersonAddress): string {
  return [addr?.line1, addr?.line2, addr?.line3, addr?.city, addr?.pincode]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(', ');
}

export const BmReviewScreen: React.FC<BmReviewScreenProps> = ({
  state,
  userRole,
  bmDisplayName = 'Branch Manager',
  onChange,
  onBack,
  onBackToApps,
  onSentBackToAo,
  onNext,
}) => {
  const isBmRole = userRole === 'BM';

  const maxAllowed = Math.min(
    105000,
    Math.max(
      MIN_LOAN,
      state.breResult?.approvedLimit || state.approvedLimit || 105000
    )
  );
  const roSelectedAmount = state.downsizeDetails?.originalAmount || state.loanAmount;
  const aoApprovedAmount = state.downsizeDetails?.revisedAmount || state.loanAmount;

  const [finalAmount, setFinalAmount] = useState<number>(
    Math.min(maxAllowed, Math.max(MIN_LOAN, state.bmDecision?.bmFinalAmount || aoApprovedAmount))
  );
  const [reason, setReason] = useState<string>(state.bmDecision?.reason || '');
  const [submitting, setSubmitting] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<UploadedDocMeta | null>(null);

  const deltaVsAo = finalAmount - aoApprovedAmount;
  const isModifiedFromAo = deltaVsAo !== 0;
  const monthlyEmi = calculateEmi(finalAmount, state.interestRate, state.tenureMonths);
  const feeInclTaxes = calculateProcessingFee(finalAmount, true);
  const sliderPercent =
    maxAllowed > MIN_LOAN ? ((finalAmount - MIN_LOAN) / (maxAllowed - MIN_LOAN)) * 100 : 100;

  const isBmApproved =
    state.bmDecision?.decision === 'APPROVED' && state.status !== 'REJECTED';
  const isBmRejected =
    state.bmDecision?.decision === 'REJECTED' || state.status === 'REJECTED';

  const allDocs = Object.values(state.documents || {});
  const homeDoc = state.documents.aocpv_home_image;
  const homeLat = homeDoc?.gpsLat ?? state.aocpv?.homeGpsLat ?? null;
  const homeLng = homeDoc?.gpsLng ?? state.aocpv?.homeGpsLng ?? null;

  const adjustAmount = (nextAmt: number) => {
    if (!isBmRole || submitting) return;
    setError('');
    setFinalAmount(Math.min(maxAllowed, Math.max(MIN_LOAN, nextAmt)));
  };

  const stepAmount = (delta: number) => {
    if (!isBmRole || submitting) return;
    setError('');
    setFinalAmount((prev) => Math.min(maxAllowed, Math.max(MIN_LOAN, prev + delta)));
  };

  const handleRefresh = async () => {
    if (!state.applicationId) return;
    setRefreshing(true);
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
      setError(err instanceof Error ? err.message : 'Unable to refresh BM status.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!isBmRole || !state.applicationId) return;
    const cleanReason = reason.trim();
    if (decision === 'REJECTED' && !cleanReason) {
      setError('Please enter a rejection reason before rejecting this case.');
      return;
    }
    if (decision === 'APPROVED' && isModifiedFromAo && !cleanReason) {
      setError('Please provide a reason when changing the AO-approved loan amount.');
      return;
    }

    setSubmitting(decision);
    setError('');
    try {
      const res = await api.submitBmDecision(state.applicationId, {
        decision,
        finalAmount,
        reason: cleanReason,
        decidedBy: bmDisplayName,
      });

      const updatedState: OnboardingState = {
        ...state,
        ...res.data,
        documents: state.documents,
        status: res.status,
      };
      onChange(() => updatedState);
      if (decision === 'REJECTED') {
        onBackToApps();
      } else {
        onNext(updatedState);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record BM decision.');
    } finally {
      setSubmitting(null);
    }
  };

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
      aadhaarAuthLabel: state.faceAuth?.verified
        ? 'Face RD Verified'
        : state.aadhaar?.verified
          ? 'OTP Verified'
          : 'Pending',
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
      aadhaarAuthLabel: coApp?.faceAuth?.verified
        ? 'Face RD Verified'
        : coApp?.aadhaar?.verified
          ? 'OTP Verified'
          : 'Pending',
      address: coCurrent || coApp?.permanentAddress || '—',
    },
  ];

  return (
    <div className="apk-screen">
      <AppHeader
        title="BM Case Review & Approval"
        onBack={onBack}
        helpText="Branch Manager reviews all RO and AO details in read-only format, can adjust loan amount up or down, and Approves or Rejects the case."
      />
      <StepProgressBar currentStep={3} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <div>
          <span className="apk-eyebrow">STEP 3 &bull; BRANCH MANAGER APPROVAL</span>
          <h2 className="mt-0.5 apk-title">BM Case Approval</h2>
          <p className="mt-1 apk-subtitle">
            {isBmRole
              ? 'Inspect RO and AO details below, adjust sanctioned amount up or down, and Approve or Reject.'
              : 'This stage requires Branch Manager (BM) approval before proceeding to Personal Info, Bank Setup, and eSign.'}
          </p>
        </div>

        {/* Non-BM Status Banner */}
        {!isBmRole && (
          <div
            className={`rounded-2xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
              isBmRejected
                ? 'border-red-200 bg-red-50 text-red-800'
                : isBmApproved
                  ? 'border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E]'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {isBmRejected ? (
                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : isBmApproved ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <span className="font-medium leading-snug">
                {isBmRejected
                  ? `Rejected by BM: ${state.bmDecision?.reason || 'Policy criteria not met'}`
                  : isBmApproved
                    ? `Approved by BM (₹ ${formatINR(state.loanAmount)}). Proceed to Personal Info.`
                    : 'Pending BM approval (sign in as BM to approve or reject).'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 text-[11px] font-bold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer min-h-0"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {!isBmApproved && (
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

        {/* 1. BM Amount Up/Down Adjustment & Decision Card */}
        <section className="apk-card space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[1px] text-[#64759A]">
                BM FINAL LOAN AMOUNT
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#131B70] tabular-nums">
                ₹ {formatINR(isBmRole ? finalAmount : state.loanAmount)}
              </p>
            </div>
            {deltaVsAo > 0 ? (
              <span className="px-2.5 py-1 rounded-full bg-[#EEF4FF] border border-[#BFD3EE] text-[#0A2E6E] text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0">
                <ArrowUpCircle className="w-3.5 h-3.5 text-[#1D6CF2]" />
                +₹ {formatINR(deltaVsAo)} Up
              </span>
            ) : deltaVsAo < 0 ? (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0">
                <ArrowDownCircle className="w-3.5 h-3.5 text-amber-600" />
                -₹ {formatINR(Math.abs(deltaVsAo))} Down
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10.5px] font-bold shrink-0">
                Matches AO Offer
              </span>
            )}
          </div>

          {/* RO Selected vs AO Approved vs BRE Limit Strip */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2.5 text-[11px]">
            <div>
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">RO Selected</p>
              <p className="font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                ₹ {formatINR(roSelectedAmount)}
              </p>
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">AO Approved</p>
              <p className="font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                ₹ {formatINR(aoApprovedAmount)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">BRE Max</p>
              <p className="font-extrabold text-[#0D8A4E] tabular-nums mt-0.5">
                ₹ {formatINR(maxAllowed)}
              </p>
            </div>
          </div>

          {state.downsizeDetails?.isDownsized && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              <p className="font-bold">AO Downsize Reason: {state.downsizeDetails.reason}</p>
              {state.downsizeDetails.remarks && (
                <p className="text-amber-800 mt-0.5">Note: {state.downsizeDetails.remarks}</p>
              )}
            </div>
          )}

          {/* Up or Downsize Controls (BM only) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <label htmlFor="bm-loan-slider" className="font-semibold text-[#475467]">
                Adjust Amount (Downsize or Up)
              </label>
              {isBmRole && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    id="bm-decrease-btn"
                    disabled={finalAmount <= MIN_LOAN || Boolean(submitting)}
                    onClick={() => stepAmount(-5000)}
                    className="w-7 h-7 rounded-lg border border-[#D9E2F1] bg-white hover:bg-[#F7F9FC] disabled:opacity-40 text-[#0F172A] inline-flex items-center justify-center cursor-pointer min-h-0"
                    aria-label="Decrease amount by 5000"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    id="bm-increase-btn"
                    disabled={finalAmount >= maxAllowed || Boolean(submitting)}
                    onClick={() => stepAmount(5000)}
                    className="w-7 h-7 rounded-lg border border-[#D9E2F1] bg-white hover:bg-[#F7F9FC] disabled:opacity-40 text-[#0F172A] inline-flex items-center justify-center cursor-pointer min-h-0"
                    aria-label="Increase amount by 5000"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            <input
              id="bm-loan-slider"
              type="range"
              min={MIN_LOAN}
              max={maxAllowed}
              step={5000}
              disabled={!isBmRole || Boolean(submitting)}
              value={isBmRole ? finalAmount : state.loanAmount}
              onChange={(e) => adjustAmount(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #131B70 0%, #131B70 ${sliderPercent}%, #CBD5E1 ${sliderPercent}%, #CBD5E1 100%)`,
              }}
              className="suryoday-slider disabled:opacity-65 disabled:cursor-not-allowed"
            />
            <div className="flex items-center justify-between text-[11px] font-bold text-[#64759A] tabular-nums">
              <span>Min: ₹{formatINR(MIN_LOAN)}</span>
              <span>Max: ₹{formatINR(maxAllowed)}</span>
            </div>
          </div>

          {/* Recalculated Terms */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EEF2F8] text-[11px]">
            <div className="rounded-xl bg-[#F7F9FC] p-2">
              <p className="text-[9.5px] text-[#64759A] inline-flex items-center gap-1">
                <Calendar className="w-2.5 h-2.5" /> EMI
              </p>
              <p className="font-extrabold text-[#0F172A] tabular-nums">₹ {formatINR(monthlyEmi)}</p>
            </div>
            <div className="rounded-xl bg-[#F7F9FC] p-2">
              <p className="text-[9.5px] text-[#64759A] inline-flex items-center gap-1">
                <FileText className="w-2.5 h-2.5" /> Fee
              </p>
              <p className="font-extrabold text-[#0F172A] tabular-nums">₹ {formatINR(feeInclTaxes)}</p>
            </div>
            <div className="rounded-xl bg-[#F7F9FC] p-2">
              <p className="text-[9.5px] text-[#64759A] inline-flex items-center gap-1">
                <Clock className="w-2.5 h-2.5" /> Tenure
              </p>
              <p className="font-extrabold text-[#0F172A] tabular-nums">
                {state.tenureMonths}m @ {state.interestRate}%
              </p>
            </div>
          </div>

          {isBmRole && (
            <div>
              <label htmlFor="bm-decision-reason" className="block apk-eyebrow mb-1.5">
                BM Remarks / Reason{' '}
                {isModifiedFromAo && <span className="text-red-500">*</span>}
              </label>
              <input
                id="bm-decision-reason"
                type="text"
                disabled={Boolean(submitting)}
                value={reason}
                onChange={(e) => {
                  setError('');
                  setReason(e.target.value);
                }}
                placeholder="Enter approval note, adjustment reason, or rejection reason"
                className="apk-field bg-white"
              />
            </div>
          )}
        </section>

        {/* 2. Read-Only Applicant & Co-Applicant Details (RO Filled) */}
        <section className="apk-card space-y-3" aria-label="Read-only RO and AO Applicant details">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <Users className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">RO Filled Applicant Details</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Read-Only
            </span>
          </div>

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
                  {person.sub && <span className="text-[10.5px] text-[#64759A]">{person.sub}</span>}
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
                    <span className="ml-1 text-[9.5px] font-bold text-[#0D8A4E]">
                      ({person.aadhaarAuthLabel})
                    </span>
                  </p>
                </div>
                <p className="text-[11px] text-[#475467] leading-snug">
                  <span className="text-[#64759A]">Address:</span>{' '}
                  <span className="text-[#0F172A]">{person.address}</span>
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Read-Only BRE & AO Verification Details */}
        <section className="apk-card space-y-2.5" aria-label="Read-only BRE and AO verification">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <TrendingUp className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">BRE &amp; AO Verification Summary</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Read-Only
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2.5">
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">CRIF / BRE Status</p>
              <p className="font-bold text-[#0D8A4E] mt-0.5">
                {state.breResult
                  ? `${state.breResult.decision} (CRIF ${state.breResult.bureauScore})`
                  : 'Evaluated'}
              </p>
            </div>
            <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2.5">
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">AO Officer</p>
              <p className="font-bold text-[#0F172A] mt-0.5 truncate">
                {state.aocpv?.completedBy || 'AO Field Officer'}
              </p>
            </div>
            <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2.5 col-span-2">
              <p className="text-[9.5px] font-bold uppercase text-[#64759A]">
                AO Remarks &amp; Home GPS
              </p>
              <p className="text-[#0F172A] font-medium mt-0.5">
                {state.aocpv?.remarks || 'Verified with live photos'}
              </p>
              {homeLat != null && homeLng != null && (
                <p className="text-[10.5px] font-mono font-semibold text-[#0D8A4E] inline-flex items-center gap-1 mt-1">
                  <MapPin className="w-3 h-3" />
                  Home GPS: {homeLat}, {homeLng}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Read-Only All RO & AO Uploaded Images */}
        <section className="apk-card space-y-3" aria-label="Read-only RO and AO uploaded images">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="apk-icon-circle">
                <ImageIcon className="w-4 h-4 text-[#131B70]" />
              </span>
              <h3 className="apk-eyebrow">RO &amp; AO Photos ({allDocs.length})</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Read-Only
            </span>
          </div>

          {allDocs.length === 0 ? (
            <p className="text-xs text-[#64759A] py-3 text-center bg-[#F7F9FC] rounded-xl border border-dashed border-[#CBD5E1]">
              No uploaded photos available.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {allDocs.map((doc) => (
                <button
                  key={`${doc.slot}-${doc.id}`}
                  type="button"
                  onClick={() => setPreviewDoc(doc)}
                  className="text-left rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-2 hover:border-[#1D6CF2] transition-colors cursor-pointer"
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
                    {doc.gpsLat != null && doc.gpsLng != null && (
                      <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-white flex items-center justify-center gap-1 truncate">
                        <MapPin className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {doc.gpsLat}, {doc.gpsLng}
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-[#0F172A] truncate">
                    {SLOT_LABELS[doc.slot] || doc.slot}
                  </p>
                  {doc.gpsLat != null && doc.gpsLng != null && (
                    <p className="text-[10px] font-mono text-[#0D8A4E] inline-flex items-center gap-0.5 mt-0.5 truncate">
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      {doc.gpsLat}, {doc.gpsLng}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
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

      {/* Bottom Action Bar */}
      <div className="apk-cta-dock">
        {isBmRole ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled={Boolean(submitting) || sendingBack}
              onClick={() => setSendBackOpen(true)}
              className="w-full min-h-11 py-2.5 px-4 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Move Back to AO
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={Boolean(submitting) || sendingBack}
                onClick={() => handleDecision('REJECTED')}
                className="min-h-12 py-3 px-4 rounded-2xl border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" />
                {submitting === 'REJECTED' ? 'Rejecting...' : 'Reject Case'}
              </button>
              <button
                type="button"
                disabled={Boolean(submitting) || sendingBack}
                onClick={() => handleDecision('APPROVED')}
                className="min-h-12 py-3 px-4 rounded-2xl bg-[#0D8A4E] hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting === 'APPROVED' ? 'Approving...' : 'Approve Case'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={!isBmApproved}
            onClick={() => onNext(state)}
            className="apk-btn-primary"
          >
            {isBmApproved ? <CheckCircle2 className="w-4 h-4" /> : null}
            Proceed to Bank Setup
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <SendBackModal
        open={sendBackOpen}
        title="Move Case Back to AO"
        subtitle="Return this application to the Assessment Officer (AO) so they can update AOCPV details and re-submit to BM."
        confirmLabel="Move Back to AO"
        stageOptions={BM_TO_AO_STAGES}
        defaultStage="aocpv-verification"
        initialReason={reason}
        submitting={sendingBack}
        onClose={() => setSendBackOpen(false)}
        onConfirm={async (payload: { reason: string; targetStep?: ScreenId }) => {
          if (!state.applicationId) return;
          setSendingBack(true);
          setError('');
          try {
            const target =
              payload.targetStep === 'post-aocpv-loan-summary'
                ? 'post-aocpv-loan-summary'
                : 'aocpv-verification';
            await api.sendBackToAo(state.applicationId, {
              reason: payload.reason,
              targetStep: target,
              sentBackBy: bmDisplayName,
            });
            setSendBackOpen(false);
            onSentBackToAo?.(state.applicationId);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to move case back to AO.');
          } finally {
            setSendingBack(false);
          }
        }}
      />

      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  {SLOT_LABELS[previewDoc.slot] || previewDoc.slot}
                </p>
                {previewDoc.gpsLat != null && previewDoc.gpsLng != null && (
                  <p className="text-[10.5px] font-mono text-[#0D8A4E]">
                    GPS: {previewDoc.gpsLat}, {previewDoc.gpsLng}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close image preview"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer min-h-0"
              >
                <X className="w-4 h-4 text-slate-600" />
              </button>
            </div>
            <img
              src={previewDoc.fileUrl}
              alt={SLOT_LABELS[previewDoc.slot] || previewDoc.slot}
              className="w-full max-h-[65vh] object-contain bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
};
