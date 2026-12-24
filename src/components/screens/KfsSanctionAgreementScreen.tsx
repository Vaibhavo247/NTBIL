import React from 'react';
import { ChevronRight, Download, FileCheck2, Lock } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { downloadKfsSanctionPdf } from '../../utils/pdfGenerator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface KfsSanctionAgreementScreenProps {
  state?: OnboardingState;
  onBack: () => void;
  onReadAndSign: () => void;
}

export const KfsSanctionAgreementScreen: React.FC<KfsSanctionAgreementScreenProps> = ({
  state,
  onBack,
  onReadAndSign,
}) => {
  return (
    <div className="apk-screen">
      <AppHeader title="Enable EMI auto debit" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={5} />

      <div className="p-4 flex-1 flex flex-col justify-center">
        <div className="apk-card py-8 px-5 flex flex-col items-center text-center">
          {/* Concentric rings illustration */}
          <div className="relative w-40 h-40 flex items-center justify-center mb-5" aria-hidden="true">
            <div className="absolute inset-0 rounded-full border border-amber-200/35" />
            <div className="absolute inset-4 rounded-full border border-amber-200/50" />
            <div className="absolute inset-8 rounded-full border border-[#D9E2F1]" />
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#EEF4FF] to-white border-4 border-[#DBEAFE] shadow-md flex items-center justify-center relative">
              <FileCheck2 className="w-8 h-8 text-[#0A2E6E]" />
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0A2E6E] text-white flex items-center justify-center border-2 border-white shadow">
                <Lock className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          <span className="apk-eyebrow mb-1.5">DUAL AADHAAR ESIGN</span>
          <h2 className="text-[18px] font-extrabold text-[#0F172A] max-w-[290px] leading-snug">
            Key Fact Statement, Sanction letter and Loan Agreement
          </h2>
          <p className="mt-2.5 apk-subtitle max-w-[270px]">
            Requires Aadhaar eSign from both <strong className="text-[#0F172A]">Applicant</strong>{' '}
            and <strong className="text-[#0F172A]">Co-Applicant</strong> to proceed.
          </p>
        </div>
      </div>

      <div className="apk-cta-dock space-y-2">
        {state && (
          <button
            type="button"
            onClick={() => downloadKfsSanctionPdf(state)}
            className="w-full min-h-11 py-2.5 px-4 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-[#EEF4FF] text-[#0A2E6E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download NTBIL Agreement &amp; KFS PDF
          </button>
        )}
        <button type="button" onClick={onReadAndSign} className="apk-btn-primary">
          Read &amp; sign
          <ChevronRight className="w-4 h-4" />
        </button>
        <p className="mt-2 text-center text-[10.5px] text-[#64759A]">
          By continuing, you agree to Suryoday Bank&apos;s NACH Auto-Debit T&amp;C
        </p>
      </div>
    </div>
  );
};
