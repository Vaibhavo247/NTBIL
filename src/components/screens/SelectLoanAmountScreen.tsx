import React, { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { calculateEmi, formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface SelectLoanAmountScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onNext: () => void;
}

const TENURES: (24 | 36)[] = [24, 36];
const MIN_LOAN = 55000;
const MAX_LOAN = 105000;

export const SelectLoanAmountScreen: React.FC<SelectLoanAmountScreenProps> = ({
  state,
  onChange,
  onBack,
  onNext,
}) => {
  const maxLoan = Math.min(
    MAX_LOAN,
    Math.max(MIN_LOAN, state.breResult?.approvedLimit || state.approvedLimit || MAX_LOAN)
  );
  const effectiveLoanAmount = Math.min(maxLoan, Math.max(MIN_LOAN, state.loanAmount));
  const sliderPercent =
    maxLoan > MIN_LOAN
      ? ((effectiveLoanAmount - MIN_LOAN) / (maxLoan - MIN_LOAN)) * 100
      : 100;

  useEffect(() => {
    const needsTenureNormalization =
      state.tenureMonths !== 24 && state.tenureMonths !== 36;
    const needsAmountClamp = state.loanAmount !== effectiveLoanAmount;
    if (needsTenureNormalization || needsAmountClamp) {
      onChange((prev) => ({
        ...prev,
        tenureMonths: prev.tenureMonths === 24 ? 24 : 36,
        loanAmount: Math.min(maxLoan, Math.max(MIN_LOAN, prev.loanAmount)),
      }));
    }
  }, [state.tenureMonths, state.loanAmount, effectiveLoanAmount, maxLoan, onChange]);

  return (
    <div className="apk-screen">
      <AppHeader
        title="Select Loan Amount"
        onBack={onBack}
        helpText={`Slide to choose your desired loan amount between ₹${formatINR(MIN_LOAN)} and ₹${formatINR(maxLoan)}, and pick a 24 or 36 month repayment tenure.`}
      />
      <StepProgressBar currentStep={3} />

      <div className="p-4 space-y-4 flex-1">
        {/* Loan Amount Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#F0F6FF] to-white border border-[#DBEAFE] p-5 flex items-center justify-between shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div>
            <p className="apk-eyebrow">PRE-APPROVED OFFER</p>
            <p className="mt-0.5 text-xs font-semibold text-[#64759A]">Get Instant Loan Upto</p>
            <p className="mt-1 text-[28px] font-extrabold text-[#0F172A] tracking-tight tabular-nums">
              ₹{formatINR(effectiveLoanAmount)}
            </p>
          </div>

          {/* Gift Box Illustration */}
          <div className="shrink-0" aria-hidden="true">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
              <rect x="8" y="20" width="32" height="22" rx="3" fill="#F59E0B" />
              <rect x="6" y="15" width="36" height="7" rx="2.5" fill="#FBBF24" />
              <rect x="21" y="15" width="6" height="27" fill="#DC2626" />
              <path
                d="M24 15C24 15 17 8 14 11C11 14 19 15 24 15ZM24 15C24 15 31 8 34 11C37 14 29 15 24 15Z"
                fill="#EF4444"
              />
            </svg>
          </div>
        </div>

        {/* Range Slider */}
        <div className="apk-card-compact py-4">
          <label htmlFor="loan-amount-slider" className="sr-only">
            Loan Amount
          </label>
          <input
            id="loan-amount-slider"
            type="range"
            min={MIN_LOAN}
            max={maxLoan}
            step={5000}
            value={effectiveLoanAmount}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, loanAmount: Number(e.target.value) }))
            }
            style={{
              background: `linear-gradient(to right, #0A2E6E 0%, #0A2E6E ${sliderPercent}%, #CBD5E1 ${sliderPercent}%, #CBD5E1 100%)`,
            }}
            className="suryoday-slider"
          />
          <div className="mt-2.5 flex items-center justify-between text-xs font-bold tabular-nums">
            <span className="text-[#64759A]">₹ {formatINR(MIN_LOAN)}</span>
            <span className="text-[#0A2E6E]">₹ {formatINR(maxLoan)}</span>
          </div>
        </div>

        {/* Tenure Table */}
        <fieldset className="rounded-2xl bg-white border border-[#D9E2F1] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <legend className="sr-only">Select loan tenure</legend>
          <div className="grid grid-cols-3 px-4 py-3 bg-[#F7F9FC] border-b border-[#D9E2F1] text-[11px] font-bold uppercase tracking-wider text-[#64759A]">
            <span>Tenure</span>
            <span className="text-center">Monthly EMI</span>
            <span className="text-right">Interest</span>
          </div>

          <div className="divide-y divide-[#EEF2F8]">
            {TENURES.map((months) => {
              const emi = calculateEmi(effectiveLoanAmount, state.interestRate, months);
              const activeTenure = state.tenureMonths === 24 ? 24 : 36;
              const selected = activeTenure === months;
              return (
                <label
                  key={months}
                  className={`grid grid-cols-3 items-center px-4 py-4 cursor-pointer transition-colors ${
                    selected ? 'bg-[#F6FAFF]' : 'hover:bg-[#F7F9FC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="tenureMonths"
                      value={months}
                      checked={selected}
                      onChange={() =>
                        onChange((prev) => ({ ...prev, tenureMonths: months }))
                      }
                      className="w-4 h-4 accent-[#0A2E6E]"
                    />
                    <span
                      className={`text-xs ${
                        selected ? 'font-bold text-[#0A2E6E]' : 'font-semibold text-[#475467]'
                      }`}
                    >
                      {months} months
                    </span>
                  </div>

                  <span
                    className={`text-[13px] text-center tabular-nums ${
                      selected ? 'font-extrabold text-[#0A2E6E]' : 'font-bold text-[#0F172A]'
                    }`}
                  >
                    ₹ {formatINR(emi)}
                  </span>

                  <span
                    className={`text-xs text-right tabular-nums ${
                      selected ? 'font-bold text-[#0A2E6E]' : 'font-medium text-[#64759A]'
                    }`}
                  >
                    @ {state.interestRate}% p.a.
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="apk-cta-dock">
        <button type="button" onClick={onNext} className="apk-btn-primary">
          Proceed
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
