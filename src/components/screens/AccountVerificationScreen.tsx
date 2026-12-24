import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Clock, Eye, EyeOff, Landmark, Loader2 } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { isValidIfsc } from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface AccountVerificationScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onProceed: () => void;
}

const BANKS = [
  'SURYODAY SMALL FINANCE BANK LTD',
  'STATE BANK OF INDIA',
  'HDFC BANK LTD',
  'ICICI BANK LTD',
  'AXIS BANK LTD',
];

export const AccountVerificationScreen: React.FC<AccountVerificationScreenProps> = ({
  state,
  onChange,
  onBack,
  onProceed,
}) => {
  const [showAccountNo, setShowAccountNo] = useState(true);
  const [ifscLoading, setIfscLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const updateBank = (patch: Partial<OnboardingState['bankDetails']>) => {
    setError('');
    onChange((prev) => ({
      ...prev,
      bankDetails: { ...prev.bankDetails, ...patch },
    }));
  };

  const isIfscValid = isValidIfsc(state.bankDetails.ifscCode);
  const isMatched =
    state.bankDetails.accountNumber.length >= 9 &&
    state.bankDetails.accountNumber === state.bankDetails.confirmAccountNumber;

  const handleFindIfsc = async (codeOverride?: string) => {
    const code = (codeOverride ?? state.bankDetails.ifscCode).trim().toUpperCase();
    if (!isValidIfsc(code)) {
      setError('Enter a valid 11-character IFSC code (e.g., SURY0000021).');
      return;
    }
    setError('');
    setIfscLoading(true);
    try {
      const details = await api.lookupIfsc(code);
      updateBank({
        ifscCode: details.ifsc,
        bankName: details.bank,
        branchName: details.address,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to lookup IFSC code.');
    } finally {
      setIfscLoading(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isIfscValid) {
      setError('Please enter and verify a valid IFSC code.');
      return;
    }
    if (!isMatched) {
      setError('Account number must be 9-18 digits and match confirmation.');
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const res = await api.pennyDrop({
        applicationId: state.applicationId,
        bankName: state.bankDetails.bankName,
        ifscCode: state.bankDetails.ifscCode,
        accountNumber: state.bankDetails.accountNumber,
      });
      updateBank({ pennyDropRef: res.pennyDropRef });
      onProceed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bank penny-drop verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Account Verification" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={4} />

      <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-3.5 flex-1">
          {/* Heading */}
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E6EEFF] border border-[#C8D8FA] text-[#0A2E6E] flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="apk-title">Verify Bank Account</h2>
              <p className="apk-subtitle mt-0.5">
                Provide account details for instant loan disbursal &amp; seamless auto-debit setup.
              </p>
            </div>
          </div>

          {/* Form Card */}
          <div className="apk-card space-y-4">
            {/* Select Bank */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="bank-select" className="apk-eyebrow">
                  SELECT BANK
                </label>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#1D6CF2] text-[10px] font-bold">
                  {state.bankDetails.accountType}
                </span>
              </div>
              <div className="relative rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] px-3 py-2 flex items-center gap-2.5 min-h-12">
                <span className="w-8 h-8 rounded-full bg-orange-50 border border-orange-200 text-[#F27D20] font-extrabold text-xs flex items-center justify-center shrink-0">
                  {state.bankDetails.bankName.charAt(0)}
                </span>
                <div className="flex-1 min-w-0">
                  <select
                    id="bank-select"
                    value={BANKS.includes(state.bankDetails.bankName) ? state.bankDetails.bankName : BANKS[0]}
                    onChange={(e) => updateBank({ bankName: e.target.value })}
                    className="w-full bg-transparent text-xs font-bold text-[#0F172A] appearance-none pr-6 focus:outline-none min-h-0"
                  >
                    {BANKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-[#64759A]">Scheduled Commercial Bank</p>
                </div>
                <ChevronDown className="w-4 h-4 text-[#64759A] shrink-0 pointer-events-none" />
              </div>
            </div>

            {/* IFSC Code */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="ifsc-code" className="apk-eyebrow">
                  IFSC CODE
                </label>
                <button
                  type="button"
                  disabled={ifscLoading}
                  onClick={() => handleFindIfsc(state.bankDetails.ifscCode || 'SURY0000021')}
                  className="text-[11px] font-bold text-[#1D6CF2] hover:underline cursor-pointer min-h-0"
                >
                  {ifscLoading ? 'Looking up...' : 'Lookup IFSC'}
                </button>
              </div>
              <div className="relative">
                <input
                  id="ifsc-code"
                  type="text"
                  maxLength={11}
                  placeholder="e.g. SURY0000021"
                  value={state.bankDetails.ifscCode}
                  onChange={(e) =>
                    updateBank({ ifscCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })
                  }
                  onBlur={() => {
                    if (isValidIfsc(state.bankDetails.ifscCode)) {
                      handleFindIfsc(state.bankDetails.ifscCode);
                    }
                  }}
                  className="apk-field pl-3.5 pr-10 font-bold tracking-wide tabular-nums uppercase bg-white"
                />
                {isIfscValid && (
                  <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] absolute right-3.5 top-1/2 -translate-y-1/2" />
                )}
              </div>
              {state.bankDetails.branchName && (
                <p className="mt-1.5 text-[11px] font-medium text-[#475467] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0D8A4E]" />
                  {state.bankDetails.branchName}
                </p>
              )}
            </div>

            {/* Enter Account Number */}
            <div>
              <label htmlFor="acc-no" className="block apk-eyebrow mb-1.5">
                ENTER ACCOUNT NUMBER
              </label>
              <div className="relative">
                <input
                  id="acc-no"
                  type={showAccountNo ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={18}
                  placeholder="Enter 9-18 digit account number"
                  value={state.bankDetails.accountNumber}
                  disabled={!isIfscValid}
                  onChange={(e) => updateBank({ accountNumber: e.target.value.replace(/\D/g, '') })}
                  className="apk-field pl-3.5 pr-10 font-bold tabular-nums bg-white"
                />
                <button
                  type="button"
                  disabled={!isIfscValid}
                  onClick={() => setShowAccountNo((v) => !v)}
                  aria-label={showAccountNo ? 'Hide account number' : 'Show account number'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center text-[#0A2E6E] cursor-pointer min-h-0 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  {showAccountNo ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Confirm Account Number */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="acc-confirm" className="apk-eyebrow">
                  CONFIRM ACCOUNT NUMBER
                </label>
                {isMatched && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[10px] font-bold">
                    MATCHED ✓
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="acc-confirm"
                  type="text"
                  inputMode="numeric"
                  maxLength={18}
                  placeholder="Re-enter account number"
                  value={state.bankDetails.confirmAccountNumber}
                  disabled={!isIfscValid || state.bankDetails.accountNumber.length < 9}
                  onChange={(e) =>
                    updateBank({ confirmAccountNumber: e.target.value.replace(/\D/g, '') })
                  }
                  className={`apk-field pl-3.5 pr-10 font-bold tabular-nums bg-white ${
                    isMatched ? 'border-[#0D8A4E]/60 ring-2 ring-[#0D8A4E]/10' : ''
                  }`}
                />
                {isMatched && (
                  <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] absolute right-3.5 top-1/2 -translate-y-1/2" />
                )}
              </div>
            </div>
          </div>

          {/* Important Notice */}
          <div className="apk-callout-info flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-[#0A2E6E] shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-[#475467] leading-5">
              <strong className="text-[#0F172A]">Important:</strong> We will perform an instant ₹1
              penny-drop verification before scheduling monthly EMI auto-debit (e-Mandate / NACH).
            </p>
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

        <div className="apk-cta-dock">
          <button
            type="submit"
            disabled={!isIfscValid || !isMatched || verifying}
            className="apk-btn-primary"
          >
            {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
            {verifying ? 'Verifying Account...' : 'Verify & Proceed'}
            {!verifying && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </form>
    </div>
  );
};
