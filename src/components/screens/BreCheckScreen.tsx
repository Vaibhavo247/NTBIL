import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, RotateCcw, ShieldCheck, UserCheck, XCircle } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { LoanApprovalModal } from '../common/LoanApprovalModal';
import { StepProgressBar } from '../common/StepProgressBar';

const MAX_ELIGIBLE_LIMIT = 105000;

interface BreCheckScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onProceed: (approvedLimit: number) => void;
}

export const BreCheckScreen: React.FC<BreCheckScreenProps> = ({
  state,
  onChange,
  onBack,
  onProceed,
}) => {
  const [showTncModal, setShowTncModal] = useState(false);
  const [showApprovalPopup, setShowApprovalPopup] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');

  const handleRunBre = async () => {
    if (!state.termsAccepted) {
      setError('Please accept the Terms & Conditions before running BRE.');
      return;
    }
    setError('');
    setEvaluating(true);
    try {
      const res = await api.evaluateBre({
        applicationId: state.applicationId,
        applicantPan: state.panNumber,
        applicantAadhaar: state.aadhaar.value,
        applicantDob: state.dob,
        applicantPincode: state.currentAddress.pincode,
        coApplicantPan: state.coApplicant.panNumber,
        coApplicantAadhaar: state.coApplicant.aadhaar.value,
        coApplicantDob: state.coApplicant.dob,
        coApplicantPincode: state.coApplicant.currentAddress.pincode,
      });
      const cappedLimit = res.eligible
        ? Math.min(MAX_ELIGIBLE_LIMIT, res.approvedLimit || MAX_ELIGIBLE_LIMIT)
        : 0;
      const normalizedRes = { ...res, approvedLimit: cappedLimit };
      onChange((prev) => ({
        ...prev,
        breResult: normalizedRes,
        approvedLimit: cappedLimit || prev.approvedLimit,
        loanAmount: cappedLimit || prev.loanAmount,
        status: res.eligible ? 'PRE_APPROVED' : 'REJECTED',
      }));
      if (res.eligible) {
        setShowApprovalPopup(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'BRE evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleRevokeBre = () => {
    setError('');
    onChange((prev) => ({
      ...prev,
      breResult: null,
      status: 'DRAFT',
    }));
  };

  const bre = state.breResult;
  const displayApprovedLimit = bre?.eligible
    ? Math.min(MAX_ELIGIBLE_LIMIT, bre.approvedLimit || MAX_ELIGIBLE_LIMIT)
    : 0;

  return (
    <div className="apk-screen">
      <AppHeader
        title="BRE Eligibility Check"
        onBack={onBack}
        helpText="Our Business Rule Engine (BRE) evaluates Applicant & Co-Applicant KYC, bureau score, and pincode serviceability to determine your instant loan limit."
      />
      <StepProgressBar currentStep={1} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        {/* Applicant & Co-Applicant Summary */}
        <div className="apk-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="apk-eyebrow">KYC &amp; BUREAU SUMMARY</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#1D6CF2] text-[10.5px] font-bold">
              Ready for BRE
            </span>
          </div>

          <div className="rounded-xl bg-[#F7F9FC] border border-[#DEE7F6] p-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64759A]">
                Primary Applicant
              </p>
              <p className="text-[13.5px] font-bold text-[#0F172A] mt-0.5 truncate">
                {state.applicantName}
              </p>
              <p className="text-[11.5px] text-[#64759A] mt-0.5">
                PAN: <span className="font-mono font-semibold text-[#0F172A]">{state.panNumber}</span>{' '}
                &bull; PIN: <span className="font-mono">{state.currentAddress.pincode}</span>
              </p>
            </div>
            <span className="apk-icon-circle-green">
              <UserCheck className="w-4 h-4 text-[#0D8A4E]" />
            </span>
          </div>

          <div className="rounded-xl bg-[#F7F9FC] border border-[#DEE7F6] p-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64759A]">
                Co-Applicant ({state.coApplicant.relationship})
              </p>
              <p className="text-[13.5px] font-bold text-[#0F172A] mt-0.5 truncate">
                {state.coApplicant.name}
              </p>
              <p className="text-[11.5px] text-[#64759A] mt-0.5">
                PAN:{' '}
                <span className="font-mono font-semibold text-[#0F172A]">
                  {state.coApplicant.panNumber}
                </span>{' '}
                &bull; PIN:{' '}
                <span className="font-mono">{state.coApplicant.currentAddress.pincode}</span>
              </p>
            </div>
            <span className="apk-icon-circle-green">
              <UserCheck className="w-4 h-4 text-[#0D8A4E]" />
            </span>
          </div>
        </div>

        {/* Terms & Conditions */}
        {!bre && (
          <div className="apk-card-compact">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={state.termsAccepted}
                onChange={(e) => {
                  setError('');
                  onChange((prev) => ({ ...prev, termsAccepted: e.target.checked }));
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#1D6CF2] shrink-0"
              />
              <span className="text-[12.5px] text-[#475467] leading-5">
                I hereby confirm that i have read, understood, and agree to the mentioned{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowTncModal(true);
                  }}
                  className="text-[#1D6CF2] underline font-bold hover:text-blue-700 cursor-pointer min-h-0"
                >
                  Terms &amp; Conditions.
                </button>
              </span>
            </label>
          </div>
        )}

        {/* BRE Decision Scorecard */}
        {bre && (
          <div className="apk-card space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#131B70]">
                <ShieldCheck className="w-4 h-4 text-[#0A2E6E]" />
                BRE Decision Engine
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRevokeBre}
                  className="text-[11px] font-bold text-[#1D6CF2] hover:underline inline-flex items-center gap-1 cursor-pointer min-h-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Revoke BRE
                </button>
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${
                    bre.eligible
                      ? 'bg-[#EAF7EC] border-[#B8F0CB] text-[#0D8A4E]'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {bre.decision}
                </span>
              </div>
            </div>

            {bre.eligible && (
              <div className="rounded-2xl bg-gradient-to-r from-[#0A2E6E] to-[#124196] text-white p-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[1px] text-blue-200">
                    ELIGIBLE LOAN LIMIT
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold tabular-nums">
                    ₹ {formatINR(displayApprovedLimit)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-blue-200 uppercase font-bold tracking-wider">
                    CRIF Score
                  </p>
                  <p className="text-lg font-extrabold tabular-nums">{bre.bureauScore}</p>
                </div>
              </div>
            )}

            <ul className="space-y-2">
              {bre.rules.map((rule) => (
                <li
                  key={rule.id}
                  className="rounded-xl bg-[#F7F9FC] border border-[#DEE7F6] p-3 flex items-start gap-2.5"
                >
                  {rule.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A]">
                      {rule.label.replace(/cibil/gi, 'CRIF')}
                    </p>
                    <p className="text-[11px] text-[#64759A]">
                      {rule.detail.replace(/cibil/gi, 'CRIF')}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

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
        {!bre ? (
          <button
            type="button"
            disabled={!state.termsAccepted || evaluating}
            onClick={handleRunBre}
            className="w-full min-h-12 py-3 rounded-2xl bg-[#1D6CF2] hover:bg-[#1558D6] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            {evaluating && <Loader2 className="w-4 h-4 animate-spin" />}
            {evaluating ? 'Evaluating BRE Rules...' : 'Run BRE & Check Eligibility'}
          </button>
        ) : (
          <>
            {bre.eligible ? (
              <button
                type="button"
                onClick={() => onProceed(displayApprovedLimit)}
                className="apk-btn-primary"
              >
                Proceed to Document Upload
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onBack}
                className="w-full min-h-12 py-3 rounded-2xl border border-[#D9E2F1] bg-white text-[#0F172A] text-sm font-bold cursor-pointer"
              >
                Review KYC &amp; Address Details
              </button>
            )}
            <button
              type="button"
              disabled={evaluating}
              onClick={handleRunBre}
              className="w-full min-h-11 py-2.5 rounded-2xl border border-[#BFD3EE] bg-white hover:bg-[#F0F6FF] text-[#0A2E6E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {evaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              {evaluating ? 'Re-evaluating BRE Rules...' : 'Re-run BRE & Check Eligibility'}
            </button>
          </>
        )}
      </div>

      {showTncModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bre-tnc-title"
        >
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] max-w-sm w-full p-5 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <h2 id="bre-tnc-title" className="text-[16px] font-bold text-[#0F172A] mb-2">
              Terms &amp; Conditions
            </h2>
            <p className="text-[12.5px] text-[#475467] leading-5 mb-4">
              By proceeding, you authorize Suryoday Small Finance Bank Ltd. to fetch Applicant and
              Co-Applicant credit bureau reports, verify KYC via UIDAI/NSDL, and run automated BRE
              eligibility checks in accordance with RBI Digital Lending Guidelines.
            </p>
            <button
              type="button"
              onClick={() => {
                onChange((prev) => ({ ...prev, termsAccepted: true }));
                setError('');
                setShowTncModal(false);
              }}
              className="apk-btn-primary"
            >
              Accept &amp; Close
            </button>
          </div>
        </div>
      )}

      <LoanApprovalModal
        open={showApprovalPopup}
        amount={displayApprovedLimit}
        processingFee={calculateProcessingFee(displayApprovedLimit, false)}
        interestRate={bre?.interestRate || state.interestRate}
        onConfirm={() => setShowApprovalPopup(false)}
      />
    </div>
  );
};
