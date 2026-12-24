import React, { useState } from 'react';
import { Calendar, Check, CheckCircle2, ChevronRight, Landmark, Loader2, ShieldCheck, Wallet } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { calculateEmi, formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface EnableAutoDebitScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onComplete: () => void;
}

export const EnableAutoDebitScreen: React.FC<EnableAutoDebitScreenProps> = ({
  state,
  onChange,
  onBack,
  onComplete,
}) => {
  const [registering, setRegistering] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const monthlyEmi = calculateEmi(state.loanAmount, state.interestRate, state.tenureMonths);
  const last4 = state.bankDetails.accountNumber.slice(-4) || '8145';

  const handleEnableNow = async () => {
    setRegistering(true);
    try {
      const res = await api.registerMandate({
        applicationId: state.applicationId,
        maxAmount: 40000,
        emiAmount: monthlyEmi,
      });
      onChange((prev) => ({
        ...prev,
        autoDebitEnabled: true,
        mandateId: res.mandateId,
      }));
      setShowSuccessModal(true);
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Enable EMI auto debit" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={4} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        {/* Card 1: Repayment Summary */}
        <div className="apk-card">
          <div className="flex items-start justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#0A2E6E] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold tracking-[1px] uppercase text-[#64759A]">
                  REPAYMENT SUMMARY
                </p>
                <p className="text-[13px] font-bold text-[#0F172A]">Pre-Approved NTBIL Loan</p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10.5px] font-bold">
              &bull; Active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-3.5">
            <div className="rounded-xl bg-[#F7F9FC] border border-[#DEE7F6] p-3">
              <p className="text-[10px] font-bold uppercase text-[#64759A]">APPROVED LOAN</p>
              <p className="mt-1 text-base font-extrabold text-[#0F172A] tabular-nums">
                ₹{formatINR(state.loanAmount)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6FAFF] border border-[#DBEAFE] p-3">
              <p className="text-[10px] font-bold uppercase text-[#1D6CF2]">MONTHLY EMI</p>
              <p className="mt-1 text-base font-extrabold text-[#0A2E6E] tabular-nums">
                ₹ {formatINR(monthlyEmi)}
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[#475467]">
                <Calendar className="w-3.5 h-3.5 text-[#0A2E6E]" />
                First Debit Date
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#0A2E6E] font-bold text-[11px]">
                5th of every month
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#EEF2F8]">
              <span className="text-[#64759A]">Max Mandate Cap</span>
              <span className="font-bold text-[#0F172A] tabular-nums">
                ₹40,000 <span className="text-[10.5px] font-normal text-[#64759A]">(NPCI limit)</span>
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Disbursement & Debit Account */}
        <div className="apk-card">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
              <Landmark className="w-4 h-4 text-[#0A2E6E]" />
              Disbursement &amp; Debit Account
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10px] font-bold inline-flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Penny Dropped
            </span>
          </div>

          <div className="rounded-xl border border-[#DBEAFE] bg-[#F6FAFF] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#0A2E6E] text-white font-bold text-sm flex items-center justify-center shrink-0">
                {state.bankDetails.bankName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  {state.bankDetails.bankName}
                </p>
                <p className="text-[11px] text-[#475467] tabular-nums">
                  {state.bankDetails.accountType} &bull;&bull;&bull;&bull; {last4}
                </p>
                <p className="mt-0.5 text-[10px] font-mono text-[#64759A]">
                  IFSC: {state.bankDetails.ifscCode}
                </p>
              </div>
            </div>

            <span className="w-5 h-5 rounded-full bg-[#0A2E6E] text-white flex items-center justify-center shrink-0">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          </div>
        </div>
      </div>

      <div className="apk-cta-dock">
        <button
          type="button"
          disabled={registering}
          onClick={handleEnableNow}
          className="apk-btn-primary"
        >
          {registering && <Loader2 className="w-4 h-4 animate-spin" />}
          {registering ? 'Registering e-NACH...' : 'Enable Now'}
          {!registering && <ChevronRight className="w-4 h-4" />}
        </button>
        <p className="mt-2 text-center text-[10.5px] text-[#64759A]">
          By continuing, you agree to Suryoday Bank&apos;s NACH Auto-Debit T&amp;C
        </p>
      </div>

      {/* Auto-Debit Enabled Success Modal */}
      {showSuccessModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="autodebit-success-title"
        >
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] w-full max-w-[380px] p-5 text-center shadow-2xl">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" aria-hidden="true" />

            <div className="w-16 h-16 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] flex items-center justify-center mx-auto mb-4">
              <div className="w-11 h-11 rounded-full bg-[#0D8A4E] text-white flex items-center justify-center shadow-sm">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
            </div>

            <h3 id="autodebit-success-title" className="text-[18px] font-extrabold text-[#0F172A] leading-snug">
              Your EMI Auto-Debit is Enabled Successfully
            </h3>
            <p className="mt-2 text-xs text-[#64759A] leading-5 px-2">
              Mandate ID <strong className="font-mono text-[#0F172A]">{state.mandateId}</strong> is
              active. Monthly EMIs will be auto-debited on the 5th of every month.
            </p>

            <div className="mt-4 space-y-2.5 text-left">
              <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#0A2E6E] text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {state.bankDetails.bankName.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-bold text-[#0F172A] truncate">
                    {state.bankDetails.bankName}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] text-[#64759A] tabular-nums">
                      A/C &bull;&bull;&bull;&bull; {last4}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#EAF7EC] text-[#0D8A4E] text-[9.5px] font-bold">
                      Verified
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="apk-icon-circle">
                    <Calendar className="w-4 h-4 text-[#0A2E6E]" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A] tabular-nums">
                      ₹{formatINR(monthlyEmi)}{' '}
                      <span className="font-normal text-[#64759A]">/ month</span>
                    </p>
                    <p className="text-[10.5px] text-[#64759A]">5th of every month</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#1D6CF2] text-[10px] font-bold shrink-0">
                  Active e-NACH
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowSuccessModal(false);
                onComplete();
              }}
              className="mt-5 apk-btn-primary"
            >
              Okay
              <ChevronRight className="w-4 h-4" />
            </button>

            <p className="mt-3 text-[10px] text-[#64759A] inline-flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              Digi-Mandate registered with NPCI &amp; RBI Approved
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
