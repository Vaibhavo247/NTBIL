import React, { useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, ChevronDown, ScanFace } from 'lucide-react';
import { FaceAuthState, OnboardingState, OtpFieldState } from '../../types/onboarding';
import { api } from '../../api/client';
import { captureWithFaceRd, hasNativeFaceRdBridge } from '../../utils/faceRd';
import {
  isValidAadhaarOrVid,
  isValidEmail,
  isValidMobile,
  isValidPan,
  maskAadhaarDisplay,
} from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';
import { OtpVerificationBox } from '../common/OtpVerificationBox';
import { CameraCaptureModal } from '../common/CameraCaptureModal';

interface PersonKycScreenProps {
  role: 'applicant' | 'coApplicant';
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onNext: () => void;
}

const RELATIONSHIPS = ['Spouse', 'Business Partner', 'Parent', 'Sibling', 'Director'];

export const PersonKycScreen: React.FC<PersonKycScreenProps> = ({
  role,
  state,
  onChange,
  onBack,
  onNext,
}) => {
  const isCoApp = role === 'coApplicant';
  const title = isCoApp ? 'Co-Applicant KYC Details' : 'Applicant KYC Details';

  const aadhaarConsent = isCoApp ? state.coApplicant.aadhaarConsent : state.aadhaarConsent;
  const aadhaar = isCoApp ? state.coApplicant.aadhaar : state.aadhaar;
  const aadhaarAuthMethod =
    (isCoApp ? state.coApplicant.aadhaarAuthMethod : state.aadhaarAuthMethod) || 'face';
  const faceAuth: FaceAuthState =
    (isCoApp ? state.coApplicant.faceAuth : state.faceAuth) || { verified: false, txnId: '' };
  const isAadhaarVerified = aadhaar.verified || faceAuth.verified;
  const panNumber = isCoApp ? state.coApplicant.panNumber : state.panNumber;
  const panVerified = isCoApp ? state.coApplicant.panVerified : state.panVerified;
  const fullName = isCoApp ? state.coApplicant.name : state.applicantName;
  const dob = isCoApp ? state.coApplicant.dob : state.dob;
  const gender = isCoApp ? state.coApplicant.gender : state.gender;

  const applicantMobileNorm = (state.mobile.value || '').replace(/\D/g, '').slice(-10);
  const coMobileNorm = (state.coApplicant.mobile || '').replace(/\D/g, '').slice(-10);
  const isSameMobileAsApplicant =
    isCoApp &&
    isValidMobile(state.coApplicant.mobile) &&
    Boolean(applicantMobileNorm) &&
    coMobileNorm === applicantMobileNorm;
  const applicantEmailNorm = (state.email.value || '').trim().toLowerCase();
  const coEmailNorm = (state.coApplicant.email || '').trim().toLowerCase();
  const isSameEmailAsApplicant =
    isCoApp &&
    isValidEmail(state.coApplicant.email) &&
    Boolean(applicantEmailNorm) &&
    coEmailNorm === applicantEmailNorm;

  const [aadhaarFocused, setAadhaarFocused] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [faceLoading, setFaceLoading] = useState(false);
  const [faceCameraOpen, setFaceCameraOpen] = useState(false);
  const [panLoading, setPanLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const aadhaarSessionRef = useRef(aadhaar.sessionId || '');
  if (!aadhaar.otpSent && !aadhaar.verified) {
    aadhaarSessionRef.current = '';
  } else if (aadhaar.sessionId) {
    aadhaarSessionRef.current = aadhaar.sessionId;
  }

  const clearError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const updateAadhaar = (patch: Partial<OtpFieldState>) => {
    onChange((prev) =>
      isCoApp
        ? { ...prev, coApplicant: { ...prev.coApplicant, aadhaar: { ...prev.coApplicant.aadhaar, ...patch } } }
        : { ...prev, aadhaar: { ...prev.aadhaar, ...patch } }
    );
  };

  const updateAadhaarAuthMethod = (method: 'otp' | 'face') => {
    clearError('aadhaar');
    clearError('aadhaarOtp');
    clearError('faceAuth');
    onChange((prev) =>
      isCoApp
        ? { ...prev, coApplicant: { ...prev.coApplicant, aadhaarAuthMethod: method } }
        : { ...prev, aadhaarAuthMethod: method }
    );
  };

  const updateFaceAuth = (patch: Partial<FaceAuthState>) => {
    onChange((prev) =>
      isCoApp
        ? {
            ...prev,
            coApplicant: {
              ...prev.coApplicant,
              faceAuth: { ...(prev.coApplicant.faceAuth || { verified: false, txnId: '' }), ...patch },
            },
          }
        : {
            ...prev,
            faceAuth: { ...(prev.faceAuth || { verified: false, txnId: '' }), ...patch },
          }
    );
  };

  const handleFaceRdAuth = async () => {
    if (!aadhaarConsent) {
      setFieldErrors((p) => ({ ...p, aadhaarConsent: 'Please provide Aadhaar consent first.' }));
      return;
    }
    const clean = aadhaar.value.replace(/\s+/g, '').trim();
    if (!isValidAadhaarOrVid(clean)) {
      setFieldErrors((p) => ({
        ...p,
        aadhaar: 'Enter a valid 12-digit Aadhaar (starting 2-9) or 16-digit VID.',
      }));
      return;
    }
    if (isCoApp && clean === state.aadhaar.value.replace(/\s+/g, '').trim()) {
      setFieldErrors((p) => ({
        ...p,
        aadhaar: 'Co-Applicant Aadhaar cannot be identical to Applicant Aadhaar.',
      }));
      return;
    }

    clearError('aadhaar');
    clearError('faceAuth');

    if (!hasNativeFaceRdBridge()) {
      setFaceCameraOpen(true);
      return;
    }

    setFaceLoading(true);
    try {
      const options = await api.getFaceRdOptions(clean, role);
      const capture = await captureWithFaceRd({
        pidOptionsXml: options.pidOptionsXml,
        packageName: options.packageName,
        intentAction: options.intentAction,
      });
      const verified = await api.verifyFaceRd({
        aadhaarOrVid: clean,
        txnId: options.txnId,
        pidDataXml: capture.pidDataXml,
        sandbox: capture.mode === 'sandbox',
        role,
      });
      updateFaceAuth({
        verified: true,
        txnId: verified.txnId,
        mode: verified.mode,
        verifiedAt: verified.verifiedAt,
      });
    } catch (err) {
      setFieldErrors((p) => ({
        ...p,
        faceAuth: err instanceof Error ? err.message : 'Face RD authentication failed.',
      }));
    } finally {
      setFaceLoading(false);
    }
  };

  const handleBrowserFaceCapture = async (_blob: Blob) => {
    const clean = aadhaar.value.replace(/\s+/g, '').trim();
    setFaceLoading(true);
    try {
      const options = await api.getFaceRdOptions(clean, role);
      const verified = await api.verifyFaceRd({
        aadhaarOrVid: clean,
        txnId: options.txnId,
        sandbox: true,
        role,
      });
      updateFaceAuth({
        verified: true,
        txnId: verified.txnId,
        mode: verified.mode,
        verifiedAt: verified.verifiedAt,
      });
      setFaceCameraOpen(false);
    } catch (err) {
      setFieldErrors((p) => ({
        ...p,
        faceAuth: err instanceof Error ? err.message : 'Face RD verification failed.',
      }));
    } finally {
      setFaceLoading(false);
    }
  };

  const handleSendAadhaarOtp = async () => {
    if (!aadhaarConsent) {
      setFieldErrors((p) => ({ ...p, aadhaarConsent: 'Please provide Aadhaar consent first.' }));
      return;
    }
    const clean = aadhaar.value.replace(/\s+/g, '').trim();
    if (!isValidAadhaarOrVid(clean)) {
      setFieldErrors((p) => ({
        ...p,
        aadhaar: 'Enter a valid 12-digit Aadhaar (starting 2-9) or 16-digit VID.',
      }));
      return;
    }
    if (isCoApp && clean === state.aadhaar.value.replace(/\s+/g, '').trim()) {
      setFieldErrors((p) => ({
        ...p,
        aadhaar: 'Co-Applicant Aadhaar cannot be identical to Applicant Aadhaar.',
      }));
      return;
    }

    clearError('aadhaar');
    clearError('aadhaarOtp');
    setSendingOtp(true);
    try {
      const res = await api.sendOtp('aadhaar', clean);
      aadhaarSessionRef.current = res.sessionId;
      updateAadhaar({
        otpSent: true,
        sessionId: res.sessionId,
        sandboxOtp: res.sandboxOtp,
        otp: '',
        verified: false,
      });
    } catch (err) {
      setFieldErrors((p) => ({
        ...p,
        aadhaar: err instanceof Error ? err.message : 'Failed to send Aadhaar OTP.',
      }));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleAadhaarOtpChange = async (otp: string) => {
    clearError('aadhaarOtp');
    updateAadhaar({ otp, verified: false });
    if (otp.length === 6) {
      const activeSessionId = aadhaarSessionRef.current || aadhaar.sessionId;
      if (!activeSessionId) {
        setFieldErrors((p) => ({
          ...p,
          aadhaarOtp: 'OTP session missing or expired. Please click Resend OTP.',
        }));
        return;
      }
      setVerifyingOtp(true);
      try {
        await api.verifyOtp(activeSessionId, otp);
        updateAadhaar({ otp, sessionId: activeSessionId, verified: true });
      } catch (err) {
        setFieldErrors((p) => ({
          ...p,
          aadhaarOtp: err instanceof Error ? err.message : 'Incorrect OTP.',
        }));
      } finally {
        setVerifyingOtp(false);
      }
    }
  };

  const handleVerifyPan = async (panOverride?: string) => {
    const pan = (panOverride ?? panNumber).trim().toUpperCase();
    if (!isValidPan(pan)) {
      setFieldErrors((p) => ({
        ...p,
        panNumber: 'Enter a valid 10-character PAN (e.g., FWGPK1201L).',
      }));
      return;
    }
    if (isCoApp && pan === state.panNumber.trim().toUpperCase()) {
      setFieldErrors((p) => ({
        ...p,
        panNumber: 'Co-Applicant PAN must differ from Applicant PAN.',
      }));
      return;
    }

    clearError('panNumber');
    setPanLoading(true);
    try {
      const res = await api.verifyPan(pan, role);
      onChange((prev) =>
        isCoApp
          ? {
              ...prev,
              coApplicant: {
                ...prev.coApplicant,
                panNumber: res.pan,
                panVerified: true,
                name: res.applicantName,
                permanentAddress: res.permanentAddress,
                dob: res.dob,
                gender: res.gender,
              },
            }
          : {
              ...prev,
              panNumber: res.pan,
              panVerified: true,
              applicantName: res.applicantName,
              permanentAddress: res.permanentAddress,
              dob: res.dob,
              gender: res.gender,
            }
      );
    } catch (err) {
      setFieldErrors((p) => ({
        ...p,
        panNumber: err instanceof Error ? err.message : 'PAN verification failed.',
      }));
    } finally {
      setPanLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const errors: Record<string, string> = {};

    if (isCoApp) {
      if (!isValidMobile(state.coApplicant.mobile)) {
        errors.coMobile = 'Enter a valid 10-digit Co-Applicant mobile number.';
      } else if (isSameMobileAsApplicant) {
        errors.coMobile = 'Co-Applicant mobile number cannot be the same as Applicant mobile number.';
      }
      if (!isValidEmail(state.coApplicant.email)) {
        errors.coEmail = 'Enter a valid Co-Applicant email address.';
      } else if (isSameEmailAsApplicant) {
        errors.coEmail = 'Co-Applicant email ID cannot be the same as Applicant email ID.';
      }
    }
    if (!aadhaarConsent) errors.aadhaarConsent = 'Aadhaar consent is required.';
    if (!isAadhaarVerified) {
      errors.aadhaar = 'Verify Aadhaar/VID via OTP or Face Authentication.';
    }
    if (!panVerified) errors.panNumber = 'Verify PAN number via Fetch KYC.';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please complete all required KYC verifications.');
      return;
    }

    onNext();
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title={title}
        onBack={onBack}
        helpText={`Verify ${isCoApp ? 'Co-Applicant' : 'Applicant'} Aadhaar via OTP or Face RD and PAN to auto-fetch verified KYC details.`}
      />
      <StepProgressBar currentStep={1} />

      <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-4 flex-1">
          <div className="apk-card space-y-4">
            <div>
              <span className="apk-eyebrow">
                {isCoApp ? 'CO-APPLICANT VERIFICATION' : 'APPLICANT VERIFICATION'}
              </span>
              <h2 className="mt-0.5 apk-title">{title}</h2>
              <p className="mt-1 apk-subtitle">
                {isCoApp
                  ? 'Provide Co-Applicant relationship, contact, and UIDAI/PAN KYC.'
                  : 'Verify your Aadhaar and PAN to fetch your official KYC profile.'}
              </p>
            </div>

            {isCoApp && (
              <>
                <div>
                  <label
                    htmlFor="co-relationship"
                    className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                  >
                    Relationship with Applicant <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      id="co-relationship"
                      value={state.coApplicant.relationship}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          coApplicant: { ...prev.coApplicant, relationship: e.target.value },
                        }))
                      }
                      className="apk-field pl-3.5 pr-9 appearance-none"
                    >
                      {RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#64759A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="co-mobile"
                    className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                  >
                    Co-Applicant Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="co-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="Enter 10-digit mobile number"
                    value={state.coApplicant.mobile}
                    onChange={(e) => {
                      clearError('coMobile');
                      onChange((prev) => ({
                        ...prev,
                        coApplicant: {
                          ...prev.coApplicant,
                          mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                        },
                      }));
                    }}
                    className="apk-field tabular-nums"
                  />
                  {(fieldErrors.coMobile || isSameMobileAsApplicant) && (
                    <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                      {fieldErrors.coMobile ||
                        'Co-Applicant mobile number cannot be the same as Applicant mobile number.'}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="co-email"
                    className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                  >
                    Co-Applicant Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="co-email"
                    type="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={!isValidMobile(state.coApplicant.mobile) || isSameMobileAsApplicant}
                    placeholder={
                      isValidMobile(state.coApplicant.mobile) && !isSameMobileAsApplicant
                        ? 'Enter co-applicant email'
                        : 'Enter distinct mobile number first'
                    }
                    value={state.coApplicant.email}
                    onChange={(e) => {
                      clearError('coEmail');
                      onChange((prev) => ({
                        ...prev,
                        coApplicant: { ...prev.coApplicant, email: e.target.value },
                      }));
                    }}
                    className="apk-field"
                  />
                  {(fieldErrors.coEmail || isSameEmailAsApplicant) && (
                    <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                      {fieldErrors.coEmail ||
                        'Co-Applicant email ID cannot be the same as Applicant email ID.'}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Aadhaar Consent */}
            <div className="apk-callout-info">
              <label
                className={`flex items-start gap-2.5 select-none ${
                  isCoApp &&
                  (!isValidMobile(state.coApplicant.mobile) ||
                    isSameMobileAsApplicant ||
                    !isValidEmail(state.coApplicant.email) ||
                    isSameEmailAsApplicant)
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={
                    isCoApp &&
                    (!isValidMobile(state.coApplicant.mobile) ||
                      isSameMobileAsApplicant ||
                      !isValidEmail(state.coApplicant.email) ||
                      isSameEmailAsApplicant)
                  }
                  checked={aadhaarConsent}
                  onChange={(e) => {
                    clearError('aadhaarConsent');
                    const checked = e.target.checked;
                    onChange((prev) =>
                      isCoApp
                        ? { ...prev, coApplicant: { ...prev.coApplicant, aadhaarConsent: checked } }
                        : { ...prev, aadhaarConsent: checked }
                    );
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#1D6CF2] shrink-0 disabled:cursor-not-allowed"
                />
                <span className="text-[12.5px] font-medium text-[#334155] leading-snug">
                  I/We hereby give consent to verify / capture {isCoApp ? 'Co-Applicant ' : ''}
                  Aadhaar details for the Loan Application
                </span>
              </label>
              {fieldErrors.aadhaarConsent && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                  {fieldErrors.aadhaarConsent}
                </p>
              )}
            </div>

            {/* Aadhaar Number/VID + OTP / Face RD */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor={`${role}-aadhaar`}
                  className="block text-[13px] font-semibold text-[#0F172A]"
                >
                  Aadhar Number/VID <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  {isAadhaarVerified && (
                    <span className="text-[11px] font-bold text-[#0D8A4E] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  )}
                  {(aadhaar.otpSent || isAadhaarVerified) && (
                    <button
                      type="button"
                      onClick={() => {
                        aadhaarSessionRef.current = '';
                        clearError('aadhaar');
                        clearError('aadhaarOtp');
                        clearError('faceAuth');
                        updateAadhaar({ otpSent: false, sessionId: '', otp: '', verified: false });
                        updateFaceAuth({ verified: false, txnId: '', verifiedAt: undefined });
                      }}
                      className="text-[11px] font-bold text-[#1D6CF2] hover:underline cursor-pointer min-h-0"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>

              {/* Verification Method Selector: Face RD (default) or Aadhaar OTP */}
              <div className="grid grid-cols-2 gap-2 mb-2.5">
                <button
                  type="button"
                  disabled={!aadhaarConsent || isAadhaarVerified || aadhaar.otpSent}
                  onClick={() => updateAadhaarAuthMethod('face')}
                  className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    aadhaarAuthMethod === 'face'
                      ? 'bg-[#EEF5FF] border-[#1D6CF2] text-[#1D6CF2]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ScanFace className="w-3.5 h-3.5" />
                  Face Auth (Face RD)
                  {faceAuth.verified && <Check className="w-3.5 h-3.5 text-[#0D8A4E]" />}
                </button>
                <button
                  type="button"
                  disabled={!aadhaarConsent || isAadhaarVerified || aadhaar.otpSent}
                  onClick={() => updateAadhaarAuthMethod('otp')}
                  className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    aadhaarAuthMethod === 'otp'
                      ? 'bg-[#EEF5FF] border-[#1D6CF2] text-[#1D6CF2]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Aadhaar OTP
                  {aadhaar.verified && <Check className="w-3.5 h-3.5 text-[#0D8A4E]" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id={`${role}-aadhaar`}
                  type={
                    aadhaarFocused && !aadhaar.otpSent && !isAadhaarVerified ? 'password' : 'text'
                  }
                  inputMode="numeric"
                  maxLength={
                    aadhaarFocused && !aadhaar.otpSent && !isAadhaarVerified ? 16 : 19
                  }
                  disabled={!aadhaarConsent}
                  readOnly={aadhaar.otpSent || isAadhaarVerified}
                  placeholder={
                    aadhaarConsent ? '12-digit Aadhaar or 16-digit VID' : 'Accept consent above first'
                  }
                  aria-invalid={!!fieldErrors.aadhaar}
                  value={
                    aadhaarFocused && !aadhaar.otpSent && !isAadhaarVerified
                      ? aadhaar.value
                      : maskAadhaarDisplay(aadhaar.value)
                  }
                  onFocus={() => {
                    if (!aadhaar.otpSent && !isAadhaarVerified) {
                      setAadhaarFocused(true);
                    }
                  }}
                  onBlur={() => setAadhaarFocused(false)}
                  onChange={(e) => {
                    if (aadhaar.otpSent || isAadhaarVerified) return;
                    if (!aadhaarFocused && e.target.value.includes('•')) return;
                    clearError('aadhaar');
                    clearError('faceAuth');
                    updateAadhaar({
                      value: e.target.value.replace(/\D/g, '').slice(0, 16),
                      otpSent: false,
                      verified: false,
                    });
                    updateFaceAuth({ verified: false, txnId: '' });
                  }}
                  className="apk-field flex-1 min-w-0 tabular-nums"
                />
                {aadhaarAuthMethod === 'otp' ? (
                  aadhaar.otpSent ? (
                    <span className="h-12 px-3 rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E] text-xs font-bold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      OTP Sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!aadhaarConsent || sendingOtp}
                      onClick={handleSendAadhaarOtp}
                      className="h-12 px-4 rounded-xl bg-[#1D6CF2] text-white text-xs font-bold hover:bg-[#1558D6] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                    >
                      {sendingOtp ? 'Sending...' : 'Verify'}
                    </button>
                  )
                ) : faceAuth.verified ? (
                  <span className="h-12 px-3 rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] text-[#0D8A4E] text-xs font-bold inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Face Verified
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!aadhaarConsent || faceLoading}
                    onClick={handleFaceRdAuth}
                    className="h-12 px-3.5 rounded-xl bg-[#1D6CF2] text-white text-xs font-bold hover:bg-[#1558D6] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ScanFace className="w-4 h-4" />
                    {faceLoading ? 'Launching...' : 'Verify Face'}
                  </button>
                )}
              </div>
              {fieldErrors.aadhaar && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                  {fieldErrors.aadhaar}
                </p>
              )}
              {fieldErrors.faceAuth && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                  {fieldErrors.faceAuth}
                </p>
              )}

              {aadhaarAuthMethod === 'otp' && aadhaar.otpSent && (
                <OtpVerificationBox
                  promptText="Enter 6-digit OTP sent to Aadhaar linked Mobile number"
                  otp={aadhaar.otp}
                  verified={aadhaar.verified}
                  verifying={verifyingOtp}
                  error={fieldErrors.aadhaarOtp}
                  sandboxOtp={aadhaar.sandboxOtp}
                  changeLabel="Change Aadhar"
                  onChangeOtp={handleAadhaarOtpChange}
                  onChangeTarget={() => {
                    aadhaarSessionRef.current = '';
                    clearError('aadhaar');
                    clearError('aadhaarOtp');
                    updateAadhaar({ otpSent: false, sessionId: '', otp: '', verified: false });
                  }}
                  onResend={handleSendAadhaarOtp}
                />
              )}

              {aadhaarAuthMethod === 'face' && faceAuth.verified && (
                <div className="mt-2.5 rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0D8A4E] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Verified via Aadhaar Face RD
                      {faceAuth.mode === 'sandbox' ? ' (Sandbox)' : ''}
                    </p>
                    {faceAuth.txnId && (
                      <p className="text-[11px] text-[#0D8A4E]/80 truncate mt-0.5 tabular-nums">
                        Txn ID: {faceAuth.txnId}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearError('aadhaar');
                      clearError('faceAuth');
                      updateFaceAuth({ verified: false, txnId: '', verifiedAt: undefined });
                    }}
                    className="text-[11px] font-bold text-[#1D6CF2] hover:underline shrink-0 cursor-pointer"
                  >
                    Change Aadhar
                  </button>
                </div>
              )}
            </div>

            {/* PAN Number */}
            <div>
              <label
                htmlFor={`${role}-pan`}
                className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
              >
                Pan Number <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id={`${role}-pan`}
                    type="text"
                    maxLength={10}
                    disabled={!isAadhaarVerified}
                    placeholder={
                      !isAadhaarVerified
                        ? 'Verify Aadhaar via OTP or Face RD first'
                        : isCoApp
                          ? 'e.g. ABCDE1234F'
                          : 'e.g. FWGPK1201L'
                    }
                    aria-invalid={!!fieldErrors.panNumber}
                    value={panNumber}
                    onChange={(e) => {
                      clearError('panNumber');
                      const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                      onChange((prev) =>
                        isCoApp
                          ? { ...prev, coApplicant: { ...prev.coApplicant, panNumber: val, panVerified: false } }
                          : { ...prev, panNumber: val, panVerified: false }
                      );
                    }}
                    onBlur={() => {
                      if (isAadhaarVerified && isValidPan(panNumber) && !panVerified) {
                        handleVerifyPan(panNumber);
                      }
                    }}
                    className="apk-field pl-3.5 pr-9 font-semibold tracking-wide uppercase"
                  />
                  {panVerified && (
                    <CheckCircle2
                      className="w-4 h-4 text-[#0D8A4E] absolute right-3.5 top-1/2 -translate-y-1/2"
                      aria-label="PAN Verified"
                    />
                  )}
                </div>
                {!panVerified && (
                  <button
                    type="button"
                    disabled={!isAadhaarVerified || !isValidPan(panNumber) || panLoading}
                    onClick={() => handleVerifyPan()}
                    className="h-12 px-4 rounded-xl bg-[#0A2E6E] text-white text-xs font-bold hover:bg-[#082458] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                  >
                    {panLoading ? 'Checking...' : 'Fetch KYC'}
                  </button>
                )}
              </div>
              {!isAadhaarVerified && (
                <p className="mt-1.5 text-[11px] text-[#64759A]">
                  Complete Aadhaar OTP or Face RD verification to unlock PAN Number.
                </p>
              )}
              {fieldErrors.panNumber && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                  {fieldErrors.panNumber}
                </p>
              )}
            </div>

            {/* Auto-fetched KYC Fields (read-only / non-editable) */}
            <div className="pt-2 border-t border-[#EEF2F8] space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={`${role}-name`}
                    className="block text-[13px] font-semibold text-[#0F172A]"
                  >
                    {isCoApp ? 'Co-Applicant Name' : 'Applicant Name'}
                  </label>
                  {(panVerified || isAadhaarVerified) && Boolean(fullName) && (
                    <span className="text-[10px] font-semibold text-[#64759A] bg-slate-100 px-2 py-0.5 rounded-full">
                      Auto-fetched • Locked
                    </span>
                  )}
                </div>
                <input
                  id={`${role}-name`}
                  type="text"
                  readOnly
                  placeholder="Auto-fetched after PAN verification"
                  value={fullName}
                  className="apk-field bg-[#F1F5F9] text-[#475467] cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`${role}-dob`}
                    className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                  >
                    Date of birth
                  </label>
                  <input
                    id={`${role}-dob`}
                    type="text"
                    readOnly
                    placeholder="DD/MM/YYYY"
                    value={dob}
                    className="apk-field bg-[#F1F5F9] text-[#475467] cursor-not-allowed tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${role}-gender`}
                    className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                  >
                    Gender
                  </label>
                  <select
                    id={`${role}-gender`}
                    disabled
                    value={gender}
                    className="apk-field bg-[#F1F5F9] text-[#475467] cursor-not-allowed disabled:opacity-100"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </p>
            )}
          </div>
        </div>

        <div className="apk-cta-dock">
          <button
            type="submit"
            disabled={!isAadhaarVerified || !panVerified}
            className="apk-btn-primary"
          >
            Save &amp; Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      <CameraCaptureModal
        open={faceCameraOpen}
        title={`${isCoApp ? 'Co-Applicant' : 'Applicant'} Aadhaar Face Authentication`}
        facingMode="user"
        requireLocation={false}
        onClose={() => setFaceCameraOpen(false)}
        onCapture={handleBrowserFaceCapture}
      />
    </div>
  );
};
