import React, { useEffect, useState } from 'react';
import { BadgeCheck, Check, Copy, Lock } from 'lucide-react';
import {
  OnboardingState,
  ScreenId,
  UploadedDocMeta,
  createEmptyOnboardingState,
} from '../../types/onboarding';
import { api } from '../../api/client';
import { calculateEmi, calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface LoanDisbursedScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onSentBack: (targetStep: ScreenId) => void;
  onBack: () => void;
  onDone: () => void;
}

export const LoanDisbursedScreen: React.FC<LoanDisbursedScreenProps> = ({
  state,
  onChange,
  onSentBack,
  onBack,
  onDone,
}) => {
  const [copied, setCopied] = useState(false);

  // Poll backend so if RO rolls back this completed case to an earlier stage, borrower sees it live
  useEffect(() => {
    if (!state.applicationId) return;
    let active = true;

    const checkStage = async () => {
      try {
        const res = await api.getApplication(state.applicationId);
        if (!active) return;
        if (
          res.status !== 'DISBURSED' &&
          res.data?.stageNotice &&
          res.currentStep &&
          res.currentStep !== 'loan-disbursed'
        ) {
          const docsMap: Record<string, UploadedDocMeta> = {};
          for (const doc of res.documents || []) {
            docsMap[doc.slot] = doc;
          }
          onChange(() => ({
            ...createEmptyOnboardingState(),
            ...res.data,
            applicationId: res.id,
            status: res.status,
            utrRef: res.utrRef || '',
            documents: docsMap,
          }));
          onSentBack(res.currentStep as ScreenId);
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    const interval = window.setInterval(checkStage, 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [state.applicationId, onChange, onSentBack]);

  const monthlyEmi = calculateEmi(state.loanAmount, state.interestRate, state.tenureMonths);
  const feeInclGst = calculateProcessingFee(state.loanAmount, true);
  const last4 = state.bankDetails.accountNumber.slice(-4) || '8145';
  const netCredit = Math.max(0, state.loanAmount - feeInclGst);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(state.applicationId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Disbursal Status" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={5} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <div className="apk-card flex flex-col items-center text-center">
          <div className="w-20 h-20 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] flex items-center justify-center mb-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center">
              <div className="w-11 h-11 rounded-full bg-[#0D8A4E] text-white flex items-center justify-center shadow-sm">
                <BadgeCheck className="w-6 h-6" />
              </div>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10px] font-bold tracking-wider uppercase">
            &bull; SANCTIONED &amp; DISBURSING
          </span>

          <h1 className="mt-2.5 text-[21px] font-extrabold text-[#0F172A]">
            Loan Approved &amp; Disbursed
          </h1>
          <p className="mt-1.5 apk-subtitle max-w-[300px]">
            Your NTBIL Express business loan has been approved. Funds are being credited to your linked
            bank account.
          </p>

          {/* Sanctioned Amount Card */}
          <div className="w-full mt-4 rounded-2xl bg-[#F6FAFF] border border-[#DBEAFE] p-4 text-left">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="apk-eyebrow">SANCTIONED AMOUNT</span>
              <span className="px-2 py-0.5 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10px] font-bold inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                100% Guaranteed
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[26px] font-extrabold text-[#0F172A] tracking-tight tabular-nums">
                ₹ {formatINR(state.loanAmount)}
              </p>
              <span className="text-xs font-bold text-[#C2410C]">Express NTBIL</span>
            </div>
          </div>

          {/* 2-col Net Disbursal & Monthly EMI */}
          <div className="w-full mt-3 grid grid-cols-2 gap-2.5 text-left">
            <div className="rounded-2xl bg-[#F7F9FC] border border-[#DEE7F6] p-3">
              <p className="text-[10.5px] font-medium text-[#64759A]">Net Disbursal Credit</p>
              <p className="mt-1 text-sm font-extrabold text-[#0F172A] tabular-nums">
                ₹ {formatINR(netCredit)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#64759A] tabular-nums">
                Ded. Fee ₹{formatINR(feeInclGst)} incl. GST
              </p>
            </div>

            <div className="rounded-2xl bg-[#F7F9FC] border border-[#DEE7F6] p-3">
              <p className="text-[10.5px] font-medium text-[#64759A]">Monthly EMI</p>
              <p className="mt-1 text-sm font-extrabold text-[#0F172A] tabular-nums">
                ₹ {formatINR(monthlyEmi)}{' '}
                <span className="text-[11px] font-normal text-[#64759A]">/mo</span>
              </p>
              <p className="mt-0.5 text-[10px] text-[#64759A]">Starts 05-Apr-2026</p>
            </div>
          </div>
        </div>

        {/* Metadata Table */}
        <div className="apk-card py-2 divide-y divide-[#EEF2F8] text-left text-xs">
          <div className="py-3 flex items-center justify-between gap-3">
            <span className="text-[#64759A] leading-tight">
              Application ID /<br />
              URN
            </span>
            <button
              type="button"
              onClick={handleCopyId}
              className="px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-[#D9E2F1] hover:bg-[#EEF4FF] text-[#0F172A] font-bold text-[11.5px] inline-flex items-center gap-2 tabular-nums transition-colors cursor-pointer min-h-0"
            >
              <span>{state.applicationId}</span>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#0D8A4E]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#64759A]" />
              )}
            </button>
          </div>

          <div className="py-3 flex items-center justify-between gap-3">
            <span className="text-[#64759A]">Tenure &amp; Rate</span>
            <span className="font-bold text-[#0F172A] tabular-nums">
              {state.tenureMonths} Months @ {state.interestRate}% p.a.
            </span>
          </div>

          <div className="py-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[#64759A]">Credited To Account</p>
              <p className="text-[10px] text-[#64759A] mt-0.5 tabular-nums">
                Ref: {state.utrRef || 'NEFT-PENDING'}
              </p>
            </div>
            <div className="text-right">
              <p className="font-bold text-[#0F172A] tabular-nums">
                {state.bankDetails.bankName.split(' ')[0]} &bull;&bull;&bull;&bull; {last4}
              </p>
              <p className="text-[10.5px] font-bold text-[#0D8A4E] mt-0.5">
                Instant IMPS / NEFT
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="apk-cta-dock">
        <button type="button" onClick={onDone} className="apk-btn-primary">
          Done
        </button>
        <p className="mt-2 text-center text-[10.5px] text-[#64759A]">
          By continuing, you agree to Suryoday Bank&apos;s NACH Auto-Debit T&amp;C
        </p>
      </div>
    </div>
  );
};
