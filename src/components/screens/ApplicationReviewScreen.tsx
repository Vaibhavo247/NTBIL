import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Clock, ExternalLink, FileSearch, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { OnboardingState, ScreenId, UploadedDocMeta, UserRole, createEmptyOnboardingState } from '../../types/onboarding';
import { api } from '../../api/client';
import { formatINR } from '../../utils/loanCalculator';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface ApplicationReviewScreenProps {
  state: OnboardingState;
  userRole?: UserRole | null;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onDisbursed: () => void;
  onSentBack: (targetStep: ScreenId) => void;
  onBackToMain: () => void;
  onBackToApps?: () => void;
}

export const ApplicationReviewScreen: React.FC<ApplicationReviewScreenProps> = ({
  state,
  userRole,
  onChange,
  onBack,
  onDisbursed,
  onSentBack,
  onBackToMain,
  onBackToApps,
}) => {
  const [disbursing, setDisbursing] = useState(false);
  const [disburseError, setDisburseError] = useState('');
  const isBmRole = userRole === 'BM';

  const handleBmFinalDisburse = async () => {
    if (!state.applicationId || disbursing) return;
    setDisbursing(true);
    setDisburseError('');
    try {
      const res = await api.approveApplication(state.applicationId);
      onChange((prev) => ({
        ...prev,
        status: 'DISBURSED',
        utrRef: res.utrRef || prev.utrRef,
        stageNotice: null,
      }));
      onDisbursed();
    } catch (err) {
      setDisburseError(
        err instanceof Error ? err.message : 'Unable to complete final disbursement.'
      );
    } finally {
      setDisbursing(false);
    }
  };
  // Poll backend every 3s for real underwriter approval OR RO send-back rollback
  useEffect(() => {
    if (!state.applicationId) return;
    let active = true;

    const checkStatus = async () => {
      try {
        const res = await api.getApplication(state.applicationId);
        if (!active) return;
        if (res.status === 'DISBURSED') {
          onChange((prev) => ({
            ...prev,
            status: 'DISBURSED',
            utrRef: res.utrRef || prev.utrRef,
            stageNotice: null,
          }));
          onDisbursed();
        } else if (res.status === 'REJECTED') {
          onChange((prev) => ({ ...prev, status: 'REJECTED' }));
        } else if (
          res.data?.stageNotice &&
          res.currentStep &&
          res.currentStep !== 'application-review' &&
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

    const interval = window.setInterval(checkStatus, 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [state.applicationId, onChange, onDisbursed, onSentBack]);

  const esignDone = state.esign.signed;
  const isRejected = state.status === 'REJECTED';

  const timeline = [
    {
      title: 'Documentation & KYC',
      subtitle: 'GST & Aadhaar Verified',
      status: 'Completed',
      state: 'done' as const,
    },
    {
      title: 'eSign Agreement',
      subtitle: 'Applicant & Co-Applicant Aadhaar OTP e-Signed',
      status: esignDone ? 'Completed' : 'Pending',
      state: esignDone ? ('done' as const) : ('pending' as const),
    },
    {
      title: 'Credit Underwriter Review',
      subtitle: 'Desk assessing bank statements & photos',
      status: isRejected ? 'Declined' : 'In Progress',
      state: 'active' as const,
    },
    {
      title: 'Final Disbursal',
      subtitle: 'Direct NEFT / IMPS to verified account',
      status: 'Pending',
      state: 'pending' as const,
    },
  ];

  return (
    <div className="apk-screen">
      <AppHeader title="Application Review" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={5} />

      <div className="p-4 flex-1 flex flex-col gap-3.5">
        <div className="apk-card flex flex-col items-center text-center">
          <div className="relative mb-3">
            <div className="w-16 h-16 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-[#0A2E6E] text-white flex items-center justify-center shadow-md">
                <FileSearch className="w-5 h-5" />
              </div>
            </div>
            <span className="w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center absolute bottom-0 right-0 border-2 border-white">
              <Clock className="w-3 h-3" />
            </span>
          </div>

          <span
            className={`px-3 py-1 rounded-full border text-[10px] font-bold tracking-wider uppercase ${
              isRejected
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-[#FFF1EA] border-orange-200 text-[#EA580C]'
            }`}
          >
            &bull; {isRejected ? 'APPLICATION DECLINED' : 'UNDER CREDIT REVIEW'}
          </span>

          <h1 className="mt-2.5 text-[21px] font-extrabold text-[#0F172A]">
            {isRejected ? 'Application Declined' : 'Application Under Review'}
          </h1>
          <p className="mt-1.5 apk-subtitle max-w-[300px]">
            {isRejected
              ? 'Your application did not meet current credit underwriting policy criteria.'
              : 'Your signed loan agreement and business documentation have been submitted to our senior credit underwriting team for final verification.'}
          </p>

          {/* Application ID & Decision Card */}
          <div className="w-full mt-4 rounded-2xl border border-[#DEE7F6] bg-[#F7F9FC] p-3.5 text-left">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <p className="text-[10px] font-bold tracking-wider uppercase text-[#64759A]">
                  APPLICATION ID
                </p>
                <p className="mt-0.5 text-xs font-extrabold text-[#0F172A] tabular-nums">
                  {state.applicationId}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold tracking-wider uppercase text-[#64759A]">
                  SANCTION REQUESTED
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#EA580C] tabular-nums">
                  ₹ {formatINR(state.loanAmount)}
                </p>
              </div>
            </div>

            <div className="apk-callout-info flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-white border border-[#D5E4FF] text-[#0A2E6E] flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="text-[10px] text-[#64759A] font-medium">Estimated Decision Time</p>
                <p className="text-xs font-bold text-[#0F172A]">
                  Typically takes 2 to 4 business hours (auto-updates live)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Step Vertical Timeline */}
        <div className="apk-card text-left">
          <p className="apk-eyebrow mb-3.5">VERIFICATION TIMELINE</p>
          <div className="space-y-4">
            {timeline.map((item, idx) => {
              const isLast = idx === timeline.length - 1;
              return (
                <div key={item.title} className="relative flex items-start justify-between gap-3">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[11px] top-6 bottom-[-18px] w-[2px] ${
                        item.state === 'done' ? 'bg-[#0A2E6E]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  )}

                  <div className="flex items-start gap-3">
                    {item.state === 'done' ? (
                      <span className="w-6 h-6 rounded-full bg-[#0F1E3D] text-white flex items-center justify-center shrink-0 relative z-10">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                    ) : item.state === 'active' ? (
                      <span className="w-6 h-6 rounded-full bg-orange-100 flex items-center justify-center shrink-0 relative z-10">
                        <span className="w-3 h-3 rounded-full bg-[#EA580C]" />
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center shrink-0 relative z-10">
                        <span className="w-2 h-2 rounded-full bg-slate-300" />
                      </span>
                    )}

                    <div>
                      <p
                        className={`text-xs font-bold ${
                          item.state === 'active'
                            ? 'text-[#EA580C]'
                            : item.state === 'done'
                              ? 'text-[#0F172A]'
                              : 'text-[#64759A]'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#64759A]">{item.subtitle}</p>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      item.state === 'active'
                        ? 'text-[#EA580C]'
                        : item.state === 'done'
                          ? 'text-[#0F1E3D]'
                          : 'text-[#94A3B8] font-medium'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="apk-cta-dock space-y-2">
        {disburseError && (
          <p
            role="alert"
            className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2"
          >
            {disburseError}
          </p>
        )}

        {isBmRole ? (
          <>
            <button
              type="button"
              disabled={disbursing || isRejected || !esignDone}
              onClick={handleBmFinalDisburse}
              className="apk-btn-primary"
            >
              {disbursing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {disbursing ? 'Processing Final Disbursement...' : 'Complete Final Disbursement'}
            </button>
            <button
              type="button"
              onClick={onBackToApps || onBack}
              className="w-full min-h-11 py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-[#EEF4FF] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              Back to Applications
            </button>
          </>
        ) : (
          <>
            <Link
              to="/underwriter"
              target="_blank"
              className="apk-btn-primary"
            >
              Open Underwriter Desk
              <ExternalLink className="w-4 h-4" />
            </Link>

            <button
              type="button"
              onClick={onBackToMain}
              className="w-full min-h-11 py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-[#EEF4FF] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              Start New Application
            </button>
          </>
        )}
      </div>
    </div>
  );
};
