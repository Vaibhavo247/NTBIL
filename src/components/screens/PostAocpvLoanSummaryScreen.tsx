import React, { useState } from 'react';
import {
  ArrowDownCircle,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  IndianRupee,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import { OnboardingState, ScreenId, UserRole } from '../../types/onboarding';
import { api } from '../../api/client';
import { calculateEmi, calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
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

interface PostAocpvLoanSummaryScreenProps {
  state: OnboardingState;
  userRole?: UserRole | null;
  aoDisplayName?: string;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onSentBackToRo?: (applicationId: string) => void;
  onNext: (updatedState: OnboardingState) => void;
}

const MIN_LOAN = 55000;

const DOWNSIZE_REASONS = [
  'Lower cashflow / turnover observed during AOCPV',
  'Premises or stock scale smaller than declared',
  'Customer requested lower loan exposure',
  'FOIR / repayment affordability adjustment',
  'Other AOCPV credit remark',
];

export const PostAocpvLoanSummaryScreen: React.FC<PostAocpvLoanSummaryScreenProps> = ({
  state,
  userRole,
  aoDisplayName = 'AO Field Officer',
  onChange,
  onBack,
  onSentBackToRo,
  onNext,
}) => {
  const isAoRole = userRole === 'AO';
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [sendingBack, setSendingBack] = useState(false);
  const originalAmount = state.downsizeDetails?.originalAmount || state.loanAmount;
  const maxAllowed = Math.max(MIN_LOAN, originalAmount);

  const [revisedAmount, setRevisedAmount] = useState<number>(state.loanAmount);
  const [reason, setReason] = useState<string>(state.downsizeDetails?.reason || '');
  const [remarks, setRemarks] = useState<string>(state.downsizeDetails?.remarks || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isDownsized = revisedAmount < originalAmount;
  const downsizeDiff = Math.max(0, originalAmount - revisedAmount);
  const sliderPercent =
    maxAllowed > MIN_LOAN ? ((revisedAmount - MIN_LOAN) / (maxAllowed - MIN_LOAN)) * 100 : 100;

  const monthlyEmi = calculateEmi(revisedAmount, state.interestRate, state.tenureMonths);
  const feeInclTaxes = calculateProcessingFee(revisedAmount, true);

  const canEditDownsize = isAoRole || !state.aocpv?.completedAt;
  const canProceed = (!isDownsized || Boolean(reason.trim())) && !submitting;

  const handleAmountChange = (nextAmt: number) => {
    if (!canEditDownsize) return;
    setError('');
    const clamped = Math.min(maxAllowed, Math.max(MIN_LOAN, nextAmt));
    setRevisedAmount(clamped);
    if (clamped >= originalAmount) {
      setReason('');
      setRemarks('');
    }
  };

  const handleProceed = async () => {
    if (isDownsized && !reason.trim()) {
      setError('Please select a Downsize Reason before proceeding.');
      return;
    }

    const updatedDownsize = {
      originalAmount,
      revisedAmount,
      isDownsized,
      reason: isDownsized ? reason.trim() : '',
      remarks: isDownsized ? remarks.trim() : '',
      updatedAt: new Date().toISOString(),
    };

    if (isAoRole && state.applicationId) {
      setSubmitting(true);
      setError('');
      try {
        const homeDoc = state.documents.aocpv_home_image;
        const res = await api.submitAoAocpv(state.applicationId, {
          verifiedRoImages: true,
          remarks: state.aocpv?.remarks || '',
          completedBy: aoDisplayName,
          homeGpsLat: homeDoc?.gpsLat ?? state.aocpv?.homeGpsLat ?? null,
          homeGpsLng: homeDoc?.gpsLng ?? state.aocpv?.homeGpsLng ?? null,
          homeGpsAccuracy: state.aocpv?.homeGpsAccuracy ?? null,
          finalize: true,
          loanAmount: revisedAmount,
          downsizeDetails: updatedDownsize,
        });

        const finalizedState: OnboardingState = {
          ...state,
          ...res.data,
          documents: state.documents,
          status: res.status,
          loanAmount: revisedAmount,
          downsizeDetails: updatedDownsize,
        };
        onNext(finalizedState);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to complete AOCPV loan summary.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const updatedState: OnboardingState = {
      ...state,
      loanAmount: revisedAmount,
      downsizeDetails: updatedDownsize,
    };

    onChange((prev) => ({
      ...prev,
      loanAmount: revisedAmount,
      downsizeDetails: updatedDownsize,
    }));
    onNext(updatedState);
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title="Post-AOCPV Loan Summary"
        onBack={onBack}
        helpText="Review the RO-selected loan summary. The AO can downsize the loan amount along with a valid reason before completing AOCPV."
      />
      <StepProgressBar currentStep={3} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <div>
          <span className="apk-eyebrow">
            {isAoRole ? 'STEP 3 • AO LOAN SUMMARY & DOWNSIZE' : 'STEP 3 • POST-AOCPV SUMMARY'}
          </span>
          <h2 className="mt-0.5 apk-title">Final Loan Summary</h2>
          <p className="mt-1 apk-subtitle">
            {isAoRole
              ? 'Review RO selected loan details or downsize the amount with an AOCPV reason.'
              : 'Review final loan summary confirmed after AO field verification.'}
          </p>
        </div>

        {/* Downsize Slider & Offer Adjustment Card */}
        <section className="apk-card space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[1px] text-[#64759A]">
                FINAL LOAN AMOUNT
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#131B70] tabular-nums">
                ₹ {formatINR(revisedAmount)}
              </p>
              <p className="text-[11.5px] text-[#64759A] tabular-nums">
                RO Selected Offer:{' '}
                <strong className="text-[#0F172A]">
                  ₹ {formatINR(originalAmount)} &bull; {state.tenureMonths} mo @{' '}
                  {state.interestRate}%
                </strong>
              </p>
            </div>
            {isDownsized ? (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0">
                <ArrowDownCircle className="w-3.5 h-3.5 text-amber-600" />
                -₹ {formatINR(downsizeDiff)}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10.5px] font-bold shrink-0">
                Full Offer
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 text-[11px]">
              <label htmlFor="downsize-slider" className="font-semibold text-[#475467]">
                Adjust / Downsize Loan Amount
              </label>
              {isDownsized && canEditDownsize && (
                <button
                  type="button"
                  onClick={() => handleAmountChange(originalAmount)}
                  className="font-bold text-[#1D6CF2] hover:underline cursor-pointer min-h-0"
                >
                  Restore ₹{formatINR(originalAmount)}
                </button>
              )}
            </div>
            <input
              id="downsize-slider"
              type="range"
              min={MIN_LOAN}
              max={maxAllowed}
              step={5000}
              disabled={!canEditDownsize}
              value={revisedAmount}
              onChange={(e) => handleAmountChange(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #131B70 0%, #131B70 ${sliderPercent}%, #CBD5E1 ${sliderPercent}%, #CBD5E1 100%)`,
              }}
              className="suryoday-slider disabled:opacity-65 disabled:cursor-not-allowed"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-[#64759A] tabular-nums">
              <span>Min: ₹{formatINR(MIN_LOAN)}</span>
              <span>Max: ₹{formatINR(maxAllowed)}</span>
            </div>
          </div>

          {/* Downsize Reason (required when downsized, disabled when not downsized or read-only) */}
          <div className="pt-3 border-t border-[#EEF2F8] space-y-3">
            <div>
              <label htmlFor="downsize-reason" className="block apk-eyebrow mb-1.5">
                Downsize Reason {isDownsized && <span className="text-red-500">*</span>}
              </label>
              <select
                id="downsize-reason"
                value={reason}
                disabled={!isDownsized || !canEditDownsize}
                onChange={(e) => {
                  setError('');
                  setReason(e.target.value);
                }}
                className="apk-field bg-white"
              >
                <option value="">
                  {isDownsized
                    ? 'Select reason for downsizing amount'
                    : 'Reduce amount above to unlock reason'}
                </option>
                {DOWNSIZE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="downsize-remarks" className="block apk-eyebrow mb-1.5">
                Additional Remarks (Optional)
              </label>
              <input
                id="downsize-remarks"
                type="text"
                disabled={!isDownsized || !reason || !canEditDownsize}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter justification note for credit file"
                className="apk-field bg-white"
              />
            </div>
          </div>
        </section>

        {/* Live Recalculated Loan Metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#64759A]">Revised EMI</span>
              <span className="w-7 h-7 rounded-full bg-[#EFFFF4] border border-[#B8F0CB] text-[#0D8A4E] flex items-center justify-center">
                <Calendar className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
              ₹ {formatINR(monthlyEmi)} / mo
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#64759A]">Fee (incl. taxes)</span>
              <span className="w-7 h-7 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <FileText className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
              ₹ {formatINR(feeInclTaxes)}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#64759A]">Loan Term</span>
              <span className="w-7 h-7 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
              {state.tenureMonths} months
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-[#64759A]">Interest Rate</span>
              <span className="w-7 h-7 rounded-full bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
              {state.interestRate} % p.a.
            </p>
          </div>
        </div>

        {/* Snapshot summary chip */}
        <div className="apk-callout-info flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#0F172A] font-bold">
            <IndianRupee className="w-3.5 h-3.5 text-[#131B70]" />
            Net Disbursal (est.)
          </span>
          <span className="font-extrabold text-[#131B70] tabular-nums text-[13.5px]">
            ₹ {formatINR(Math.max(0, revisedAmount - feeInclTaxes))}
          </span>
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

      <div className="apk-cta-dock space-y-2">
        {isAoRole && (
          <button
            type="button"
            disabled={submitting || sendingBack}
            onClick={() => setSendBackOpen(true)}
            className="w-full min-h-11 py-2.5 px-4 rounded-2xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Move Back to RO
          </button>
        )}
        <button
          type="button"
          disabled={!canProceed || sendingBack}
          onClick={handleProceed}
          className="apk-btn-primary"
        >
          {submitting
            ? 'Completing AOCPV...'
            : isAoRole
              ? isDownsized
                ? 'Confirm Downsized Loan & Complete AOCPV'
                : 'Confirm Loan & Complete AOCPV'
              : isDownsized
                ? 'Confirm Downsized Loan & Proceed'
                : 'Confirm & Proceed'}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <SendBackModal
        open={sendBackOpen}
        title="Move Case Back to RO"
        subtitle="Return this application to the Relationship Officer (RO) so they can update details and re-submit for AOCPV."
        confirmLabel="Move Back to RO"
        stageOptions={AO_TO_RO_STAGES}
        defaultStage="upload-images"
        submitting={sendingBack}
        onClose={() => setSendBackOpen(false)}
        onConfirm={async (payload: { reason: string; targetStep?: ScreenId }) => {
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
        }}
      />
    </div>
  );
};
