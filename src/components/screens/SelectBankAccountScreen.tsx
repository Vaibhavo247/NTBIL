import React from 'react';
import { ChevronDown, ChevronRight, PlusCircle } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface SelectBankAccountScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onAddNew: () => void;
  onOpenSavings?: () => void;
  onProceed: () => void;
}

export const SelectBankAccountScreen: React.FC<SelectBankAccountScreenProps> = ({
  state,
  onBack,
  onAddNew,
  onOpenSavings,
  onProceed,
}) => {
  const hasSavedAccount = state.bankDetails.accountNumber.length >= 9 && !!state.bankDetails.pennyDropRef;
  const isSuryodaySavings =
    Boolean(state.savingsAccount?.submitted) &&
    state.savingsAccount?.createdAccountNumber === state.bankDetails.accountNumber;
  const maskedAcc = hasSavedAccount
    ? `XXXXXXXXXX${state.bankDetails.accountNumber.slice(-4)}`
    : '';
  const enabledServices = isSuryodaySavings
    ? [
        state.savingsAccount?.debitCardRequired ? 'Debit Card' : null,
        state.savingsAccount?.internetBanking ? 'Net Banking' : null,
        state.savingsAccount?.mobileBanking ? 'Mobile Banking' : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="apk-screen">
      <AppHeader title="Select Account" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={4} />

      <div className="p-4 flex-1 space-y-3.5">
        <div className="apk-card space-y-4">
          <div>
            <span className="apk-eyebrow">STEP 4 &bull; DISBURSAL &amp; NACH</span>
            <h2 className="mt-0.5 apk-title">Select Bank Account</h2>
            <p className="mt-1 apk-subtitle">
              Choose a verified account for instant loan disbursal and automated EMI auto-debit
              (e-Mandate / NACH).
            </p>
          </div>

          {/* Verified Bank Account Card (if added & penny-dropped or newly opened) */}
          {hasSavedAccount ? (
            <button
              type="button"
              onClick={onProceed}
              className="w-full rounded-2xl border border-[#B8F0CB] bg-[#EAF7EC] p-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-white border border-orange-200 text-[#F27D20] font-extrabold text-sm flex items-center justify-center shrink-0">
                  {state.bankDetails.bankName.charAt(0)}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#0F172A] truncate">
                    {state.bankDetails.bankName}
                  </p>
                  <p className="text-xs font-semibold text-[#475467] tabular-nums mt-0.5">
                    {maskedAcc} &bull; <span className="text-[#0D8A4E]">Verified</span>
                  </p>
                  {isSuryodaySavings && (
                    <p className="text-[10.5px] text-[#0A2E6E] font-semibold mt-1">
                      {state.savingsAccount?.productName} ({state.savingsAccount?.productCode})
                      {enabledServices.length > 0 ? ` • ${enabledServices.join(', ')}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-[#64759A] shrink-0" />
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F7F9FC] p-5 text-center">
              <p className="text-xs font-semibold text-[#64759A]">
                No verified bank account linked yet. Add your business or savings account below.
              </p>
            </div>
          )}

          {/* Add New Bank Account */}
          <button
            type="button"
            onClick={onAddNew}
            className="w-full min-h-12 py-3.5 rounded-2xl bg-[#4EB8FF] hover:bg-[#38A9F5] text-[#0F1E3D] text-xs font-extrabold tracking-wide uppercase inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            {hasSavedAccount ? 'USE DIFFERENT BANK ACCOUNT' : 'ADD NEW BANK ACCOUNT'}
          </button>

          {onOpenSavings && !isSuryodaySavings && (
            <button
              type="button"
              onClick={onOpenSavings}
              className="w-full py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-slate-100 text-[#0A2E6E] text-xs font-bold text-center cursor-pointer"
            >
              Open Suryoday Savings Account Instead
            </button>
          )}
        </div>
      </div>

      {hasSavedAccount && (
        <div className="apk-cta-dock">
          <button type="button" onClick={onProceed} className="apk-btn-primary">
            Proceed
            <ChevronRight className="w-4 h-4" />
          </button>
          <p className="mt-2 text-center text-[10.5px] text-[#64759A]">
            By continuing, you agree to Suryoday Bank&apos;s NACH Auto-Debit T&amp;C
          </p>
        </div>
      )}
    </div>
  );
};
