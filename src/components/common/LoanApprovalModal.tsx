import React from 'react';
import { formatINR } from '../../utils/loanCalculator';

interface LoanApprovalModalProps {
  open: boolean;
  amount: number;
  processingFee: number;
  interestRate: number;
  onConfirm: () => void;
}

export const LoanApprovalModal: React.FC<LoanApprovalModalProps> = ({
  open,
  amount,
  processingFee,
  interestRate,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loan-approved-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-[348px] px-6 py-7 text-center shadow-2xl border border-[#D9E2F1] animate-[fadeIn_0.2s_ease-out]">
        {/* Crown Illustration */}
        <div className="flex justify-center mb-3" aria-hidden="true">
          <svg width="64" height="48" viewBox="0 0 64 48" fill="none">
            <path
              d="M8 38L4 14L19 25L32 8L45 25L60 14L56 38H8Z"
              fill="url(#crownGrad)"
              stroke="#D97706"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <rect x="8" y="38" width="48" height="5" rx="2.5" fill="#B45309" />
            <circle cx="4" cy="12" r="3" fill="#F59E0B" />
            <circle cx="32" cy="6" r="3.5" fill="#FBBF24" />
            <circle cx="60" cy="12" r="3" fill="#F59E0B" />
            {/* Ruby gem */}
            <path d="M32 20L36.5 27L32 33L27.5 27L32 20Z" fill="#E11D48" />
            <defs>
              <linearGradient id="crownGrad" x1="4" y1="8" x2="60" y2="38" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FDE047" />
                <stop offset="0.5" stopColor="#F59E0B" />
                <stop offset="1" stopColor="#D97706" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <p id="loan-approved-title" className="text-[13px] font-semibold text-[#64759A]">
          Your Loan is approved for
        </p>
        <p className="mt-1 text-[28px] font-extrabold text-[#0F172A] tracking-tight tabular-nums">
          ₹ {formatINR(amount)}
        </p>

        <p className="mt-3 text-[13px] text-[#475467] leading-5 px-2">
          Suryoday Bank will charge a processing fee of Rs. {formatINR(processingFee)} excluding GST
          and {interestRate}% rate of interest
        </p>

        <button
          type="button"
          onClick={onConfirm}
          className="mt-6 w-full min-h-12 py-3 rounded-2xl bg-[#1D6CF2] hover:bg-[#1558D6] text-white text-[14px] font-bold shadow-sm transition-colors cursor-pointer"
        >
          Okay
        </button>
      </div>
    </div>
  );
};
