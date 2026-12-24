import React, { useState } from 'react';
import { Building2, CheckCircle2, ChevronRight, Landmark, Sparkles } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface BankMethodScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onOpenSuryoday: () => void;
  onOtherBank: () => void;
}

export const BankMethodScreen: React.FC<BankMethodScreenProps> = ({
  state,
  onChange,
  onBack,
  onOpenSuryoday,
  onOtherBank,
}) => {
  const initialMode = state.savingsAccount?.mode || 'open_suryoday';
  const [selectedMode, setSelectedMode] = useState<'open_suryoday' | 'other_bank'>(initialMode);

  const existingSavingsAcc = state.savingsAccount?.submitted
    ? state.savingsAccount.createdAccountNumber
    : '';

  const handleSelect = (mode: 'open_suryoday' | 'other_bank') => {
    setSelectedMode(mode);
    onChange((prev) => ({
      ...prev,
      savingsAccount: prev.savingsAccount
        ? { ...prev.savingsAccount, mode }
        : prev.savingsAccount,
    }));
  };

  const handleProceed = () => {
    if (selectedMode === 'open_suryoday') {
      onOpenSuryoday();
    } else {
      onOtherBank();
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Bank Account Setup" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={4} />

      <div className="p-4 flex-1 space-y-3.5">
        <div>
          <span className="apk-eyebrow">STEP 4 &bull; DISBURSAL &amp; AUTO-DEBIT</span>
          <h2 className="mt-0.5 apk-title">Create New Savings Account?</h2>
          <p className="mt-1 apk-subtitle">
            Choose whether to open a new Suryoday Savings Account or proceed with your existing bank
            account for loan disbursal and EMI auto-debit.
          </p>
        </div>

        {existingSavingsAcc && (
          <div className="rounded-2xl border border-[#B8F0CB] bg-[#EAF7EC] p-3.5 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F172A]">
                Suryoday Savings Account Created
              </p>
              <p className="text-[11px] text-[#0D8A4E] font-medium mt-0.5 tabular-nums">
                {state.savingsAccount?.productName} ({state.savingsAccount?.productCode}) &bull;
                XXXXXXXXXX{existingSavingsAcc.slice(-4)}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-3" role="radiogroup" aria-label="Choose bank account option">
          {/* Option 1: Open Suryoday Savings Account */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === 'open_suryoday'}
            onClick={() => handleSelect('open_suryoday')}
            className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
              selectedMode === 'open_suryoday'
                ? 'border-[#102647] bg-[#EEF4FF] ring-2 ring-[#102647]/10'
                : 'border-[#D9E2F1] bg-white hover:bg-[#F7F9FC]'
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                  selectedMode === 'open_suryoday'
                    ? 'border-[#102647] bg-white'
                    : 'border-[#CBD5E1] bg-white'
                }`}
              >
                {selectedMode === 'open_suryoday' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#102647]" />
                )}
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[14px] font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-[#0A2E6E]" />
                    Open Savings Account
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0A2E6E] text-white text-[10px] font-bold inline-flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    Suryoday Bank
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
                  Open a new <strong className="text-[#0F172A]">Special SB for Retail Asset</strong>{' '}
                  or <strong className="text-[#0F172A]">Savings Sunrise Account</strong> using your
                  verified eKYC details with Debit Card, Net Banking &amp; Mobile Banking.
                </p>
              </div>
            </div>
          </button>

          {/* Option 2: Proceed with Existing / Other Bank Account */}
          <button
            type="button"
            role="radio"
            aria-checked={selectedMode === 'other_bank'}
            onClick={() => handleSelect('other_bank')}
            className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
              selectedMode === 'other_bank'
                ? 'border-[#102647] bg-[#EEF4FF] ring-2 ring-[#102647]/10'
                : 'border-[#D9E2F1] bg-white hover:bg-[#F7F9FC]'
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                  selectedMode === 'other_bank'
                    ? 'border-[#102647] bg-white'
                    : 'border-[#CBD5E1] bg-white'
                }`}
              >
                {selectedMode === 'other_bank' && (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#102647]" />
                )}
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#0A2E6E]" />
                    Proceed With Existing Account?
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
                  Use your existing Suryoday or other scheduled commercial bank account via IFSC
                  lookup &amp; instant ₹1 penny-drop verification.
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div className="apk-cta-dock">
        <button type="button" onClick={handleProceed} className="apk-btn-primary">
          Proceed
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
