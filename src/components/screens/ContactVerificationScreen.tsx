import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, History, Loader2 } from 'lucide-react';
import { OnboardingState, UploadedDocMeta } from '../../types/onboarding';
import { api } from '../../api/client';
import { isValidEmail, isValidMobile } from '../../utils/validators';
import { SuryodayLogo } from '../common/SuryodayLogo';
import { StepProgressBar } from '../common/StepProgressBar';
import { OtpVerificationBox } from '../common/OtpVerificationBox';
import { useUserMenu } from '../../context/UserMenuContext';
import { UserMenuButton } from '../common/UserMenuButton';

interface ContactVerificationScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack?: () => void;
  onResumeFound: (resumed: {
    id: string;
    currentStep: string;
    status: OnboardingState['status'];
    utrRef: string | null;
    data: OnboardingState;
    documents?: UploadedDocMeta[];
  }) => void;
  onContinue: (appId: string) => void;
}

export const ContactVerificationScreen: React.FC<ContactVerificationScreenProps> = ({
  state,
  onChange,
  onBack,
  onResumeFound,
  onContinue,
}) => {
  const userMenu = useUserMenu();
  const [sendingField, setSendingField] = useState<'mobile' | 'email' | null>(null);
  const [verifyingField, setVerifyingField] = useState<'mobile' | 'email' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showResumeModal, setShowResumeModal] = useState(false);
  const [resumeQuery, setResumeQuery] = useState('');
  const [resumeError, setResumeError] = useState('');
  const [resuming, setResuming] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const setError = (key: string, msg: string) => {
    setFieldErrors((prev) => ({ ...prev, [key]: msg }));
  };

  const clearError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSendOtp = async (field: 'mobile' | 'email') => {
    const val = state[field].value.trim();
    if (field === 'mobile' && !isValidMobile(val)) {
      setError('mobile', 'Enter a valid 10-digit Indian mobile number (starting with 6-9).');
      return;
    }
    if (field === 'email' && !isValidEmail(val)) {
      setError('email', 'Enter a valid email address.');
      return;
    }

    clearError(field);
    clearError(`${field}Otp`);
    setSendingField(field);
    try {
      const res = await api.sendOtp(field, val);
      onChange((prev) => ({
        ...prev,
        [field]: {
          ...prev[field],
          otpSent: true,
          sessionId: res.sessionId,
          sandboxOtp: res.sandboxOtp,
          otp: '',
          verified: false,
        },
      }));
    } catch (err) {
      setError(field, err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setSendingField(null);
    }
  };

  const handleOtpChange = async (field: 'mobile' | 'email', otp: string) => {
    clearError(`${field}Otp`);
    onChange((prev) => ({
      ...prev,
      [field]: { ...prev[field], otp, verified: false },
    }));

    if (otp.length === 6) {
      const sessionId = state[field].sessionId;
      setVerifyingField(field);
      try {
        await api.verifyOtp(sessionId, otp);
        onChange((prev) => ({
          ...prev,
          [field]: { ...prev[field], otp, verified: true },
        }));
      } catch (err) {
        setError(`${field}Otp`, err instanceof Error ? err.message : 'Incorrect OTP.');
      } finally {
        setVerifyingField(null);
      }
    }
  };

  const handleResetField = (field: 'mobile' | 'email') => {
    clearError(field);
    clearError(`${field}Otp`);
    onChange((prev) => ({
      ...prev,
      [field]: { value: prev[field].value, otpSent: false, sessionId: '', otp: '', verified: false },
    }));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const errors: Record<string, string> = {};
    if (!state.mobile.verified) errors.mobile = 'Verify your mobile number via OTP.';
    if (!state.email.verified) errors.email = 'Verify your email address via OTP.';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please verify both Mobile Number and Email Address to continue.');
      return;
    }

    setSubmitting(true);
    try {
      if (state.applicationId) {
        await api.saveProgress(state.applicationId, state, 'applicant-kyc');
        onContinue(state.applicationId);
      } else {
        const created = await api.createApplication(state.mobile.value, state, 'applicant-kyc');
        onContinue(created.id);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save contact details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = resumeQuery.trim();
    if (!q) {
      setResumeError('Enter your registered mobile number or Application ID.');
      return;
    }
    setResumeError('');
    setResuming(true);
    try {
      const isAppId = q.toUpperCase().startsWith('SSFBL-');
      const res = await api.lookupApplication(isAppId ? { id: q.toUpperCase() } : { mobile: q });
      setShowResumeModal(false);
      onResumeFound(res);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'No application found.');
    } finally {
      setResuming(false);
    }
  };

  return (
    <div className="apk-screen">
      {/* Brand Header */}
      <div className="h-[54px] px-3.5 bg-white flex items-center justify-between border-b border-[#D9E2F1] shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to My Applications"
              className="w-[34px] h-[34px] rounded-full bg-[#F7F9FC] border border-[#D9E2F1] text-[#0F172A] hover:bg-[#EEF4FF] inline-flex items-center justify-center cursor-pointer min-h-0 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowResumeModal(true)}
            className="px-2.5 py-1.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[11px] font-bold text-[#131B70] hover:bg-blue-100 inline-flex items-center gap-1 cursor-pointer min-h-0 transition-colors shrink-0"
          >
            <History className="w-3.5 h-3.5" />
            Resume
          </button>
        </div>
        <SuryodayLogo />
        <div className="min-w-[34px] flex items-center justify-end">
          {userMenu && (
            <UserMenuButton
              isAuthenticated={userMenu.isAuthenticated}
              userName={userMenu.userName ?? undefined}
              userMobile={userMenu.userMobile ?? undefined}
              roleLabel={userMenu.roleLabel ?? 'NTBIL Express Loan'}
              variant="light"
              size="sm"
              onLoginClick={userMenu.onLoginClick}
              onLogout={userMenu.onLogout}
              onResetApp={userMenu.onResetApp}
            />
          )}
        </div>
      </div>

      <StepProgressBar currentStep={1} />

      <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-4 flex-1">
          <div className="apk-card">
            <span className="apk-eyebrow">STEP 1 &bull; CONTACT VERIFICATION</span>
            <h1 className="mt-1 text-[20px] font-extrabold text-[#0F172A] tracking-tight">
              Get Started
            </h1>
            <p className="mt-1 mb-5 apk-subtitle">
              Verify your mobile number and email address to start your NTBVIL Loan application.
            </p>

            {/* Mobile Number + OTP */}
            <div className="mb-4">
              <label
                htmlFor="contact-mobile"
                className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
              >
                Mobile Number <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="contact-mobile"
                  name="mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  placeholder="Enter 10-digit mobile number"
                  aria-invalid={!!fieldErrors.mobile}
                  value={state.mobile.value}
                  onChange={(e) => {
                    clearError('mobile');
                    onChange((prev) => ({
                      ...prev,
                      mobile: {
                        ...prev.mobile,
                        value: e.target.value.replace(/\D/g, '').slice(0, 10),
                        otpSent: false,
                        verified: false,
                      },
                    }));
                  }}
                  className="apk-field flex-1 min-w-0 tabular-nums"
                />
                {state.mobile.otpSent ? (
                  <span className="h-12 px-3 rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E] text-xs font-bold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    OTP Sent
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!isValidMobile(state.mobile.value) || sendingField === 'mobile'}
                    onClick={() => handleSendOtp('mobile')}
                    className="h-12 px-4 rounded-xl bg-[#1D6CF2] text-white text-xs font-bold hover:bg-[#1558D6] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                  >
                    {sendingField === 'mobile' ? 'Sending...' : 'Verify'}
                  </button>
                )}
              </div>
              {fieldErrors.mobile && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">{fieldErrors.mobile}</p>
              )}

              {state.mobile.otpSent && (
                <OtpVerificationBox
                  promptText="Enter 6-digit OTP sent to mobile"
                  otp={state.mobile.otp}
                  verified={state.mobile.verified}
                  verifying={verifyingField === 'mobile'}
                  error={fieldErrors.mobileOtp}
                  sandboxOtp={state.mobile.sandboxOtp}
                  changeLabel="Change Mobile"
                  onChangeOtp={(otp) => handleOtpChange('mobile', otp)}
                  onChangeTarget={() => handleResetField('mobile')}
                  onResend={() => handleSendOtp('mobile')}
                />
              )}
            </div>

            {/* Email Address + OTP (disabled until mobile number is validly filled) */}
            <div>
              <label
                htmlFor="contact-email"
                className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
              >
                Email Address <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={!isValidMobile(state.mobile.value)}
                  placeholder={
                    isValidMobile(state.mobile.value)
                      ? 'Enter your email'
                      : 'Fill mobile number first'
                  }
                  aria-invalid={!!fieldErrors.email}
                  value={state.email.value}
                  onChange={(e) => {
                    clearError('email');
                    onChange((prev) => ({
                      ...prev,
                      email: {
                        ...prev.email,
                        value: e.target.value,
                        otpSent: false,
                        verified: false,
                      },
                    }));
                  }}
                  className="apk-field flex-1 min-w-0"
                />
                {state.email.otpSent ? (
                  <span className="h-12 px-3 rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E] text-xs font-bold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    OTP Sent
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={
                      !isValidMobile(state.mobile.value) ||
                      !isValidEmail(state.email.value) ||
                      sendingField === 'email'
                    }
                    onClick={() => handleSendOtp('email')}
                    className="h-12 px-4 rounded-xl bg-[#1D6CF2] text-white text-xs font-bold hover:bg-[#1558D6] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                  >
                    {sendingField === 'email' ? 'Sending...' : 'Verify'}
                  </button>
                )}
              </div>
              {!isValidMobile(state.mobile.value) && (
                <p className="mt-1.5 text-[11px] text-[#64759A]">
                  Enter a valid 10-digit mobile number to unlock Email Address.
                </p>
              )}
              {fieldErrors.email && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">{fieldErrors.email}</p>
              )}

              {state.email.otpSent && (
                <OtpVerificationBox
                  promptText="Enter 6-digit OTP sent to mail ID"
                  otp={state.email.otp}
                  verified={state.email.verified}
                  verifying={verifyingField === 'email'}
                  error={fieldErrors.emailOtp}
                  sandboxOtp={state.email.sandboxOtp}
                  changeLabel="Change Email"
                  onChangeOtp={(otp) => handleOtpChange('email', otp)}
                  onChangeTarget={() => handleResetField('email')}
                  onResend={() => handleSendOtp('email')}
                />
              )}
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-4 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}
          </div>
        </div>

        <div className="apk-cta-dock">
          <button
            type="submit"
            disabled={!state.mobile.verified || !state.email.verified || submitting}
            className="apk-btn-primary"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Saving...' : 'Continue'}
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </form>

      {/* Resume Existing Application Modal */}
      {showResumeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-title"
        >
          <form
            onSubmit={handleResumeLookup}
            className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] max-w-sm w-full p-5 shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <h2 id="resume-title" className="text-[16px] font-bold text-[#0F172A] mb-1">
              Resume Saved Application
            </h2>
            <p className="text-[12.5px] text-[#64759A] leading-5 mb-3.5">
              Enter your 10-digit mobile number or Application ID (e.g. SSFBL-NTBIL-2026-12345).
            </p>
            <input
              type="text"
              placeholder="Mobile number or Application ID"
              value={resumeQuery}
              onChange={(e) => setResumeQuery(e.target.value)}
              className="apk-field mb-2"
            />
            {resumeError && <p className="text-xs font-medium text-red-600 mb-2">{resumeError}</p>}
            <div className="flex gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setShowResumeModal(false)}
                className="flex-1 min-h-11 py-2.5 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] text-xs font-bold text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resuming}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-[#0A2E6E] hover:bg-[#082458] text-white text-xs font-bold cursor-pointer"
              >
                {resuming ? 'Searching...' : 'Resume'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
