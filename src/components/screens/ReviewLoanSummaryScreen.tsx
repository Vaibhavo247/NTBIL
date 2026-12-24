import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  IndianRupee,
  Phone,
  TrendingUp,
} from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { calculateEmi, calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { downloadKfsSanctionPdf } from '../../utils/pdfGenerator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface ReviewLoanSummaryScreenProps {
  state: OnboardingState;
  onBack: () => void;
  onNext: () => void;
}

export const ReviewLoanSummaryScreen: React.FC<ReviewLoanSummaryScreenProps> = ({
  state,
  onBack,
  onNext,
}) => {
  const [downloaded, setDownloaded] = useState(false);

  const monthlyEmi = calculateEmi(state.loanAmount, state.interestRate, state.tenureMonths);
  const feeInclTaxes = calculateProcessingFee(state.loanAmount, true);
  const displayName = state.applicantName || 'Applicant';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const handleDownload = () => {
    downloadKfsSanctionPdf(state);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 3000);
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title="Review Loan Summary"
        onBack={onBack}
        helpText="Review your sanctioned loan amount, monthly EMI, processing fee inclusive of GST, and download your Key Fact Statement PDF."
      />
      <StepProgressBar currentStep={3} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        {/* Applicant Verified Card */}
        <div className="apk-card-compact flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-full bg-[#0A2E6E] text-white font-bold text-sm flex items-center justify-center">
                {initials}
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] fill-white absolute -bottom-0.5 -right-0.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-[#0F172A] truncate">{displayName}</p>
              <p className="text-xs text-[#64759A] inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3 h-3" />
                +91{state.mobile.value}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EAF7EC] border border-[#B8F0CB] text-[#0D8A4E] text-[11px] font-bold shrink-0">
            Verified
          </span>
        </div>

        {/* Active Offer Monthly EMI Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0A2E6E] to-[#124196] text-white p-4.5 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-[10.5px] font-bold tracking-[1.1px] uppercase text-blue-200">
              MONTHLY EMI
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              ₹ {formatINR(monthlyEmi)}{' '}
              <span className="text-xs font-medium text-blue-200">/ mo</span>
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/[0.16] border border-white/25 text-[11px] font-bold">
            Active Offer
          </span>
        </div>

        {/* Loan Information Grid */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="apk-eyebrow">LOAN INFORMATION</h2>
            <span className="text-[11px] font-semibold text-[#64759A]">Fixed Schedule</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#64759A]">Loan amount</span>
                <span className="w-7 h-7 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#0A2E6E] flex items-center justify-center">
                  <IndianRupee className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
                ₹ {formatINR(state.loanAmount)}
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
                <span className="text-[11px] font-medium text-[#64759A]">Monthly EMI</span>
                <span className="w-7 h-7 rounded-full bg-[#EFFFF4] border border-[#B8F0CB] text-[#0D8A4E] flex items-center justify-center">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
                ₹ {formatINR(monthlyEmi)}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#64759A]">Loan term</span>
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
                <span className="text-[11px] font-medium text-[#64759A]">1st EMI date</span>
                <span className="w-7 h-7 rounded-full bg-rose-50 border border-rose-200 text-rose-500 flex items-center justify-center">
                  <Calendar className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">2026-03-05</p>
            </div>

            <div className="rounded-2xl bg-white border border-[#DEE7F6] p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#64759A]">Interest rate</span>
                <span className="w-7 h-7 rounded-full bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center">
                  <TrendingUp className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-[14.5px] font-extrabold text-[#0F172A] tabular-nums">
                {state.interestRate} %
              </p>
            </div>
          </div>
        </div>

        {/* Official Bank Copy PDF */}
        <div className="rounded-2xl bg-[#F6FAFF] border border-[#DBEAFE] p-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-white border border-[#D5E4FF] text-[#0A2E6E] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-medium text-[#64759A]">Official Bank Copy (PDF)</p>
              <p className="text-xs font-bold text-[#0F172A] truncate">KFS &amp; Sanction letter</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#D5E4FF] text-[#1D6CF2] text-xs font-bold inline-flex items-center gap-1 hover:bg-blue-50 transition-colors shrink-0 cursor-pointer min-h-0"
          >
            {downloaded ? 'PDF Saved ✓' : 'Download'}
            {!downloaded && <Download className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="apk-cta-dock">
        <button type="button" onClick={onNext} className="apk-btn-primary">
          Proceed to AOCPV
        </button>
      </div>
    </div>
  );
};
