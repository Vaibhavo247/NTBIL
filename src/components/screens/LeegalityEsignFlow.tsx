import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  MoreVertical,
  Phone,
  Users,
  X,
} from 'lucide-react';
import { OnboardingState, ScreenId } from '../../types/onboarding';
import { api } from '../../api/client';
import { isValidAadhaarOrVid, maskAadhaarDisplay } from '../../utils/validators';
import {
  AGREEMENT_CONTENTS_LIST,
  END_USE_PROHIBITED_PURPOSES,
  KFS_OTHER_CHARGES,
  SANCTION_OTHER_TERMS,
  SMA_NPA_TABLES,
  UNSECURED_LOAN_AGREEMENT_SECTIONS,
  buildAgreementContext,
} from '../../utils/agreementTemplate';
import { downloadKfsSanctionPdf } from '../../utils/pdfGenerator';
import { useUserMenu } from '../../context/UserMenuContext';
import { UserMenuButton } from '../common/UserMenuButton';

interface LeegalityEsignFlowProps {
  screen:
    | 'leegality-identity'
    | 'leegality-preview'
    | 'leegality-method'
    | 'protean-aadhaar'
    | 'protean-otp'
    | 'leegality-signed';
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onNavigate: (next: ScreenId, overrideState?: OnboardingState) => void;
  onFinish: () => void;
}

const LeegalityFooter: React.FC<{
  buttonLabel: string;
  onProceed: () => void;
  disabled?: boolean;
  loading?: boolean;
}> = ({ buttonLabel, onProceed, disabled, loading }) => (
  <div className="mt-auto border-t border-[#D9E2F1] bg-white px-4 py-3 flex items-center justify-between">
    <div className="flex flex-col leading-none">
      <span className="text-[9px] text-[#64759A] uppercase tracking-wider">Secured by</span>
      <span className="text-xs font-extrabold text-[#1E3A8A] tracking-tight mt-0.5">
        <span className="text-[#E11D48]">▲</span>Leegality
      </span>
    </div>
    <button
      type="button"
      onClick={onProceed}
      disabled={disabled || loading}
      className="px-5 min-h-11 py-2.5 rounded-xl bg-[#0E4A86] hover:bg-[#0B3B6B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {buttonLabel}
    </button>
  </div>
);

export const LeegalityEsignFlow: React.FC<LeegalityEsignFlowProps> = ({
  screen,
  state,
  onChange,
  onNavigate,
  onFinish,
}) => {
  const userMenu = useUserMenu();
  const [resendSec, setResendSec] = useState(15);
  const [showConsentSheet, setShowConsentSheet] = useState(false);
  const [proteanAadhaarFocused, setProteanAadhaarFocused] = useState(false);
  const [proteanAadhaarEdited, setProteanAadhaarEdited] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const activeSigner: 'applicant' | 'coApplicant' =
    state.esign.activeSigner === 'coApplicant' ||
    (state.esign.applicantSigned && !state.esign.coApplicantSigned)
      ? 'coApplicant'
      : 'applicant';
  const isCoApplicantSigner = activeSigner === 'coApplicant';
  const activeRoleLabel = isCoApplicantSigner ? 'Co-Applicant' : 'Applicant';
  const activeDefaultName = isCoApplicantSigner
    ? state.coApplicant.name || 'Co-Applicant'
    : state.applicantName || 'Applicant';
  const activeMobile = isCoApplicantSigner
    ? state.coApplicant.mobile || state.mobile.value
    : state.mobile.value;
  const activeEmail = isCoApplicantSigner
    ? state.coApplicant.email || state.email.value
    : state.email.value;
  const activeDefaultAadhaar = isCoApplicantSigner
    ? state.coApplicant.aadhaar.value
    : state.aadhaar.value;

  useEffect(() => {
    setProteanAadhaarEdited(false);
  }, [activeSigner, screen]);

  const updateEsign = (patch: Partial<OnboardingState['esign']>) => {
    setError('');
    onChange((prev) => ({
      ...prev,
      esign: { ...prev.esign, ...patch },
    }));
  };

  const renderSignerBanner = () => (
    <div className="bg-white border-b border-[#D9E2F1]">
      <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]">
        <div
          className={`flex-1 rounded-md px-2 py-1 flex items-center justify-between border min-w-0 ${
            state.esign.applicantSigned
              ? 'bg-emerald-50 border-emerald-200 text-[#0D8A4E]'
              : activeSigner === 'applicant'
                ? 'bg-blue-50 border-blue-200 text-[#0E4A86] font-bold'
                : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <span className="truncate">1. Applicant</span>
          <span className="font-bold shrink-0">
            {state.esign.applicantSigned ? 'Signed ✓' : 'Signing'}
          </span>
        </div>
        <div
          className={`flex-1 rounded-md px-2 py-1 flex items-center justify-between border min-w-0 ${
            state.esign.coApplicantSigned
              ? 'bg-emerald-50 border-emerald-200 text-[#0D8A4E]'
              : activeSigner === 'coApplicant'
                ? 'bg-blue-50 border-blue-200 text-[#0E4A86] font-bold'
                : 'bg-white border-slate-200 text-slate-400'
          }`}
        >
          <span className="truncate">2. Co-Applicant</span>
          <span className="font-bold shrink-0">
            {state.esign.coApplicantSigned
              ? 'Signed ✓'
              : activeSigner === 'coApplicant'
                ? 'Signing'
                : 'Pending'}
          </span>
        </div>
        {userMenu && (
          <div className="shrink-0">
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
          </div>
        )}
      </div>
    </div>
  );

  // Send Leegality identity OTP on entry for the active signer if not sent yet
  useEffect(() => {
    if (screen !== 'leegality-identity') return;
    if (state.esign.leegalitySessionId || !activeMobile) return;

    api
      .sendOtp('leegality', activeMobile)
      .then((res) => {
        onChange((prev) => ({
          ...prev,
          esign: {
            ...prev.esign,
            leegalitySessionId: res.sessionId,
            leegalitySandboxOtp: res.sandboxOtp,
            signerName: prev.esign.signerName || activeDefaultName,
          },
        }));
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to send Leegality OTP.');
      });
  }, [
    screen,
    activeSigner,
    activeMobile,
    activeDefaultName,
    state.esign.leegalitySessionId,
    onChange,
  ]);

  useEffect(() => {
    if ((screen !== 'leegality-identity' && screen !== 'protean-otp') || resendSec <= 0) return;
    const t = window.setInterval(() => setResendSec((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [screen, resendSec]);

  /* 1. Leegality Identity Confirmation */
  if (screen === 'leegality-identity') {
    const handleVerifyIdentity = async () => {
      if (state.esign.leegalityOtp.length !== 6) {
        setError('Please enter the 6-digit OTP.');
        return;
      }
      setLoading(true);
      setError('');
      try {
        await api.verifyOtp(state.esign.leegalitySessionId, state.esign.leegalityOtp);
        const nextEsign: OnboardingState['esign'] = {
          ...state.esign,
          leegalityVerified: true,
        };
        onChange((prev) => ({ ...prev, esign: nextEsign }));
        onNavigate('leegality-preview', { ...state, esign: nextEsign });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid OTP.');
      } finally {
        setLoading(false);
      }
    };

    const handleResend = async () => {
      if (!activeMobile) return;
      const res = await api.sendOtp('leegality', activeMobile);
      updateEsign({
        leegalitySessionId: res.sessionId,
        leegalitySandboxOtp: res.sandboxOtp,
        leegalityOtp: '',
      });
      setResendSec(24);
    };

    return (
      <div className="apk-screen">
        {renderSignerBanner()}
        <div className="p-4 flex-1 flex flex-col">
          <div className="apk-card flex-1 flex flex-col items-center text-center pt-6">
            {isCoApplicantSigner && state.esign.applicantSigned && (
              <div className="w-full mb-4 rounded-xl bg-[#EAF7EC] border border-[#B8F0CB] px-3 py-2 text-left text-[11px] text-[#0D8A4E]">
                <p className="font-bold">Applicant eSign Completed ✓</p>
                <p className="text-[#475467] mt-0.5">
                  Next: Verify &amp; sign as Co-Applicant (<strong>{activeDefaultName}</strong>).
                </p>
              </div>
            )}

            <span className="px-3 py-1 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#0E4A86] text-[10px] font-bold uppercase tracking-wider mb-2">
              Signer {isCoApplicantSigner ? '2 of 2' : '1 of 2'} &bull; {activeRoleLabel}
            </span>
            <h1 className="text-[17px] font-extrabold text-[#0F172A]">
              Confirm {activeRoleLabel.toLowerCase()} identity
            </h1>
            <p className="mt-2 text-xs text-[#0D8A4E] inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              OTP sent to {activeRoleLabel.toLowerCase()}&apos;s contact ({activeDefaultName}).
            </p>

            {state.esign.leegalitySandboxOtp && (
              <div className="w-full mt-3 flex items-center justify-between text-[11px] bg-[#F6FAFF] border border-[#DBEAFE] rounded-xl px-3 py-2 text-[#475467]">
                <span>OTP dispatched to registered contact</span>
                <button
                  type="button"
                  onClick={() => updateEsign({ leegalityOtp: state.esign.leegalitySandboxOtp || '' })}
                  className="text-[#0E4A86] font-bold hover:underline cursor-pointer min-h-0"
                >
                  Auto-fill OTP
                </button>
              </div>
            )}

            <div className="w-full mt-4 space-y-3">
              <div className="h-12 rounded-xl bg-[#F7F9FC] border border-[#D9E2F1] px-3.5 flex items-center gap-2.5 text-left">
                <Phone className="w-4 h-4 text-[#64759A] shrink-0" />
                <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                  +91 {activeMobile ? `••••••${activeMobile.slice(-4)}` : '••••••••••'}
                </span>
              </div>

              <div className="h-12 rounded-xl bg-white border border-[#D9E2F1] px-3.5 flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#64759A] shrink-0">OTP</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="••••••"
                  value={state.esign.leegalityOtp}
                  onChange={(e) => updateEsign({ leegalityOtp: e.target.value.replace(/\D/g, '') })}
                  className="flex-1 min-w-0 bg-transparent text-sm font-bold tracking-widest text-[#0F172A] border-0 focus:outline-none min-h-0"
                  aria-label="Enter Leegality OTP"
                />
              </div>
            </div>

          {error && <p className="mt-2 text-xs text-red-600 font-medium">{error}</p>}

          <p className="mt-4 text-xs text-slate-500 tabular-nums">
            {resendSec > 0 ? (
              `Resend OTP in ${resendSec} seconds`
            ) : (
              <button
                type="button"
                onClick={handleResend}
                className="text-[#0E4A86] font-semibold underline cursor-pointer min-h-0"
              >
                Resend OTP
              </button>
            )}
          </p>

          <p className="mt-4 text-[11px] text-[#64759A] max-w-[260px] leading-relaxed">
            By proceeding, I agree to the{' '}
            <span className="text-[#0E4A86] underline font-semibold">Terms of service</span> and{' '}
            <span className="text-[#0E4A86] underline font-semibold">Privacy policy</span>
          </p>
          </div>
        </div>

        <LeegalityFooter
          buttonLabel="Proceed"
          disabled={state.esign.leegalityOtp.length !== 6}
          loading={loading}
          onProceed={handleVerifyIdentity}
        />
      </div>
    );
  }

  /* 2. Document Preview */
  if (screen === 'leegality-preview') {
    const ctx = buildAgreementContext(state);
    return (
      <div className="apk-screen">
        {renderSignerBanner()}
        <div className="bg-white border-b border-[#D9E2F1] px-4 py-2.5 flex items-center justify-center gap-2">
          <button
            type="button"
            className="w-9 h-9 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] inline-flex items-center justify-center text-[#3D4E68] relative min-h-0"
            aria-label="2 Signers"
          >
            <Users className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-orange-500 text-white text-[9px] font-bold flex items-center justify-center">
              2
            </span>
          </button>
          <button
            type="button"
            onClick={() => downloadKfsSanctionPdf(state)}
            className="w-9 h-9 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] inline-flex items-center justify-center text-[#3D4E68] hover:bg-[#EEF4FF] cursor-pointer min-h-0"
            aria-label="Download agreement PDF"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-3">
          {/* Page 1: Cover Page & Table of Contents */}
          <div className="apk-card overflow-hidden !p-0">
            <div className="h-2 bg-[#0A2E6E]" />
            <div className="p-4 text-[11px] text-[#3D4E68] space-y-2.5">
              <div className="text-center font-extrabold text-[#0F172A] tracking-tight">
                SURYODAY SMALL FINANCE BANK LTD.
              </div>
              <div className="flex justify-center py-1">
                <div className="apk-icon-circle">
                  <FileText className="w-5 h-5" />
                </div>
              </div>
              <div className="border-t border-b border-[#D9E2F1] py-2.5 space-y-1">
                <p>
                  <span className="font-bold text-[#0F172A]">Customer Name:</span>{' '}
                  {ctx.applicantName}{' '}
                  <span className="text-[10px] font-bold text-[#0D8A4E]">
                    ({state.esign.applicantSigned ? 'Signed ✓' : 'Signer 1'})
                  </span>
                </p>
                <p>
                  <span className="font-bold text-[#0F172A]">Co-Applicant:</span>{' '}
                  {ctx.coApplicantName}{' '}
                  <span className="text-[10px] font-bold text-[#5B6B82]">
                    ({state.esign.coApplicantSigned ? 'Signed ✓' : 'Signer 2'})
                  </span>
                </p>
                <p>
                  <span className="font-bold text-[#0F172A]">Reference No.:</span>{' '}
                  <span className="font-mono font-bold text-[#0A2E6E]">{ctx.refNo}</span>
                </p>
                <p>
                  <span className="font-bold text-[#0F172A]">Loan Account No.:</span>{' '}
                  <span className="font-mono">{ctx.loanAccountNo}</span>
                </p>
                <p>
                  <span className="font-bold text-[#0F172A]">Sanctioned Amount:</span> ₹
                  {ctx.loanAmountFormatted}
                </p>
              </div>
              <div className="bg-[#0A2E6E] text-white px-2.5 py-1.5 rounded-lg text-[9.5px] font-bold">
                SCHEDULE TO LOAN AGREEMENT FOR NTBIL EXPRESS BUSINESS LOAN
              </div>
              <ul className="space-y-1 text-[10px] text-[#5B6B82]">
                {AGREEMENT_CONTENTS_LIST.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="h-1.5 bg-[#0A2E6E]" />
          </div>

          <p className="text-[11px] font-bold text-[#5B6B82] px-1">
            Pages 1–25 &bull; Schedule I, Vernacular, DPN, End-Use, SMA/NPA, Agreement, Sanction &amp; KFS
          </p>

          {/* Schedule I */}
          <div className="apk-card-compact text-[10px] text-[#3D4E68] space-y-2.5">
            <div className="font-extrabold text-center text-[#0F172A]">
              SCHEDULE I TO THE LOAN AGREEMENT
            </div>
            <div className="grid grid-cols-2 border border-[#DEE7F6] rounded-lg overflow-hidden">
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                Branch / Place / Date
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                {ctx.branchName} • {ctx.place} • {ctx.dateStr}
              </div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                2.1 Purpose of Loan
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">{ctx.purposeOfLoan}</div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                3(a) Borrower
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                {ctx.applicantName} (PAN: {ctx.applicantPan}) • +91 {ctx.applicantMobile}
              </div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                3(b) Co-Borrower
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                {ctx.coApplicantName} ({ctx.coApplicantRelationship || 'Co-Applicant'}, PAN:{' '}
                {ctx.coApplicantPan})
              </div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                Facility &amp; Interest
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                Unsecured Business Loan • ₹{ctx.loanAmountFormatted} • {ctx.interestRate}% p.a. (
                {ctx.tenureMonths} EMIs of ₹{ctx.emiFormatted})
              </div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                Total Repayable
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                ₹{ctx.totalRepayableFormatted} (Principal ₹{ctx.loanAmountFormatted} + Int ₹
                {ctx.totalInterestFormatted})
              </div>
              <div className="p-2 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                Charges &amp; Penal
              </div>
              <div className="p-2 border-b border-[#DEE7F6]">
                Prepayment 4% • Bounce ₹500 incl. GST • Penal 1% or ₹250 min • PF ₹
                {ctx.feeInclGstFormatted}
              </div>
              <div className="p-2 border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold text-[#0F172A]">
                Disbursal Bank Account
              </div>
              <div className="p-2">
                {ctx.bankName} • {ctx.bankAccountNo} ({ctx.bankIfsc})
              </div>
            </div>
          </div>

          {/* Vernacular & DPN */}
          <div className="apk-card-compact text-[10px] text-[#3D4E68] space-y-2">
            <div className="font-extrabold text-[#0F172A]">
              2. VERNACULAR DECLARATION &amp; DEMAND PROMISSORY NOTE (DPN)
            </div>
            <p className="leading-relaxed">
              ON DEMAND, I/We <strong>{ctx.applicantName}</strong>
              {ctx.coApplicantName !== 'NA' ? ` & ${ctx.coApplicantName}` : ''} promise to pay{' '}
              <strong>Suryoday Small Finance Bank Limited</strong> the sum of{' '}
              <strong>INR {ctx.loanAmountFormatted}/-</strong> (INR {ctx.loanAmountWords} Only)
              with compound interest at <strong>{ctx.interestRate}% p.a.</strong> with monthly rests.
            </p>
          </div>

          {/* End-Use & SMA/NPA */}
          <div className="apk-card-compact text-[10px] text-[#3D4E68] space-y-2">
            <div className="font-extrabold text-[#0F172A]">
              3. END-USE DECLARATION (REF: {ctx.refNo}) &amp; SMA/NPA CLASSIFICATION
            </div>
            <p className="leading-relaxed">
              Borrower declares NTBIL Unsecured Business Loan ({ctx.refNo}) shall not be used for
              speculative, gold, capital market, or unlawful activities:
            </p>
            <ul className="space-y-0.5 text-[9.5px] text-[#5B6B82]">
              {END_USE_PROHIBITED_PURPOSES.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="grid grid-cols-3 border border-[#DEE7F6] rounded-lg overflow-hidden text-[9.5px]">
              <div className="p-1.5 bg-[#F7F9FC] font-bold border-b border-r border-[#DEE7F6]">Date</div>
              <div className="p-1.5 bg-[#F7F9FC] font-bold border-b border-r border-[#DEE7F6]">DPD</div>
              <div className="p-1.5 bg-[#F7F9FC] font-bold border-b border-[#DEE7F6]">Classification</div>
              {SMA_NPA_TABLES.classification1A.map((row) => (
                <React.Fragment key={row[0]}>
                  <div className="p-1.5 border-b border-r border-[#DEE7F6]">{row[0]}</div>
                  <div className="p-1.5 border-b border-r border-[#DEE7F6]">{row[1]}</div>
                  <div className="p-1.5 border-b border-[#DEE7F6] font-semibold">{row[2]}</div>
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Agreement Clauses Summary */}
          <div className="apk-card-compact text-[10px] text-[#3D4E68] space-y-2">
            <div className="font-extrabold text-[#0F172A]">
              4. AGREEMENT FOR UNSECURED BUSINESS LOAN (CLAUSES 1–23)
            </div>
            {UNSECURED_LOAN_AGREEMENT_SECTIONS.slice(0, 6).map((sec) => (
              <div key={sec.title} className="space-y-0.5">
                <p className="font-bold text-[#0A2E6E]">{sec.title}</p>
                <p className="text-[9.5px] text-[#5B6B82] leading-relaxed">{sec.paragraphs[0]}</p>
              </div>
            ))}
            <p className="text-[9.5px] text-[#5B6B82]">
              Includes Clauses 6–23 (Covenants, Events of Default, Joint &amp; Several Liability, Set-Off,
              Mumbai Arbitration &amp; Grievance Redressal Smile Center 18001020210). Full 25-page text
              included in downloadable PDF packet.
            </p>
          </div>

          {/* Sanction Letter & Annexure F KFS */}
          <div className="apk-card-compact text-[10px] text-[#3D4E68] space-y-2">
            <div className="font-extrabold text-[#0F172A]">
              5. SANCTION LETTER &amp; ANNEXURE F: KEY FACT STATEMENT (KFS)
            </div>
            <div className="grid grid-cols-2 border border-[#DEE7F6] rounded-lg overflow-hidden text-[9.5px]">
              <div className="p-1.5 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold">
                Application # / APR
              </div>
              <div className="p-1.5 border-b border-[#DEE7F6] font-semibold">
                {ctx.refNo} • APR {ctx.aprStr}
              </div>
              <div className="p-1.5 border-b border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold">
                Loan (A) / Net Credit
              </div>
              <div className="p-1.5 border-b border-[#DEE7F6]">
                ₹{ctx.loanAmountFormatted} / Net ₹{ctx.netDisbursementFormatted}
              </div>
              <div className="p-1.5 border-r border-[#DEE7F6] bg-[#F7F9FC] font-bold">
                Look-up &amp; Grievance
              </div>
              <div className="p-1.5">7 Days • nodalofficer@suryodaybank.com</div>
            </div>
            <p className="text-[9px] text-[#64759A]">
              {SANCTION_OTHER_TERMS[0]} ({KFS_OTHER_CHARGES.length} standardized KFS charge rows
              included in full PDF)
            </p>
          </div>
        </div>

        <LeegalityFooter
          buttonLabel={`Proceed (${activeRoleLabel})`}
          onProceed={() => onNavigate('leegality-method')}
        />
      </div>
    );
  }

  /* 3. Aadhaar Method Selection + Consent Sheet */
  if (screen === 'leegality-method') {
    return (
      <div className="apk-screen relative">
        {renderSignerBanner()}
        <div className="px-4 py-3.5 bg-white border-b border-[#D9E2F1] flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('leegality-preview')}
            aria-label="Back"
            className="w-9 h-9 rounded-full border border-[#D9E2F1] bg-[#F7F9FC] inline-flex items-center justify-center text-[#0F172A] cursor-pointer min-h-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-[14px] font-bold text-[#0F172A] text-center flex-1 px-2">
            How would {activeRoleLabel} like to Sign using Aadhaar?
          </h1>
          <MoreVertical className="w-4 h-4 text-[#64759A]" />
        </div>

        <div className="p-4 flex-1">
          <div className="apk-card space-y-3">
            <label
              className={`block rounded-2xl border p-4 cursor-pointer transition-colors ${
                state.esign.signMethod === 'otp'
                  ? 'border-[#0E4A86] bg-[#F6FAFF]'
                  : 'border-[#DEE7F6] bg-white hover:bg-[#F7F9FC]'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="signMethod"
                  checked={state.esign.signMethod === 'otp'}
                  onChange={() => updateEsign({ signMethod: 'otp' })}
                  className="mt-1 accent-[#0E4A86]"
                />
                <div>
                  <p className="text-[13px] font-bold text-[#0F172A]">OTP on phone</p>
                  <p className="text-[11.5px] text-[#64759A] mt-0.5">
                    Receive OTP on Aadhaar registered phone no. or email
                  </p>
                </div>
              </div>
            </label>

            <label
              className={`block rounded-2xl border p-4 cursor-pointer transition-colors ${
                state.esign.signMethod === 'biometric'
                  ? 'border-[#0E4A86] bg-[#F6FAFF]'
                  : 'border-[#DEE7F6] bg-white hover:bg-[#F7F9FC]'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="signMethod"
                  checked={state.esign.signMethod === 'biometric'}
                  onChange={() => updateEsign({ signMethod: 'biometric' })}
                  className="mt-1 accent-[#0E4A86]"
                />
                <div>
                  <p className="text-[13px] font-bold text-[#0F172A]">Biometric scan</p>
                  <p className="text-[11.5px] text-[#64759A] mt-0.5">
                    Validate using thumb scan on external device
                  </p>
                </div>
              </div>
            </label>

            <div className="pt-2">
              <label htmlFor="signer-name" className="block apk-eyebrow mb-1.5">
                {activeRoleLabel} Name in signed document<span className="text-red-500">*</span>
              </label>
              <input
                id="signer-name"
                type="text"
                value={state.esign.signerName || activeDefaultName}
                onChange={(e) => updateEsign({ signerName: e.target.value })}
                className="apk-field bg-[#F7F9FC]"
              />
            </div>

            <p className="text-[11.5px] text-[#64759A] text-center pt-1">
              Signed document will be sent to{' '}
              <span className="font-mono font-bold text-[#0F172A]">{activeEmail}</span>
            </p>
          </div>
        </div>

        <LeegalityFooter
          buttonLabel="Proceed"
          disabled={!(state.esign.signerName || activeDefaultName).trim()}
          onProceed={() => setShowConsentSheet(true)}
        />

        {showConsentSheet && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="esign-consent-title"
          >
            <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] w-full max-w-[380px] p-5 shadow-2xl">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
              <div className="flex items-center justify-between mb-3">
                <h2 id="esign-consent-title" className="text-[15px] font-bold text-[#0F172A]">
                  I agree that:
                </h2>
                <button
                  type="button"
                  onClick={() => setShowConsentSheet(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-slate-100 inline-flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer min-h-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <label className="flex items-start gap-2.5 text-[11.5px] text-[#475467] leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.esign.consentChecked}
                  onChange={(e) => updateEsign({ consentChecked: e.target.checked })}
                  className="mt-0.5 accent-[#0E4A86] shrink-0"
                />
                <span>
                  By clicking this checkbox and the Sign Document button, I ({activeDefaultName} —{' '}
                  {activeRoleLabel}) voluntarily agree to Aadhaar eSign the previewed document via
                  Protean eGov e-KYC authentication.
                </span>
              </label>

              <button
                type="button"
                disabled={!state.esign.consentChecked}
                onClick={() => {
                  setShowConsentSheet(false);
                  onNavigate('protean-aadhaar');
                }}
                className="mt-4 w-full min-h-12 py-3 rounded-2xl bg-[#0E4A86] hover:bg-[#0B3B6B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
              >
                Sign Document ({activeRoleLabel})
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* 4 & 5. Protean NSDL e-Gov Gateway */
  if (screen === 'protean-aadhaar' || screen === 'protean-otp') {
    const isOtpStep = screen === 'protean-otp';
    const proteanAadhaarValue = proteanAadhaarEdited
      ? state.esign.proteanAadhaar
      : state.esign.proteanAadhaar || activeDefaultAadhaar;

    const handleSendProteanOtp = async () => {
      if (!state.esign.proteanAuthorized) {
        setError('Please accept the Protean eGov authorization checkbox.');
        return;
      }
      const aadhaar = proteanAadhaarValue;
      if (!isValidAadhaarOrVid(aadhaar)) {
        setError('Enter a valid 12-digit Aadhaar (Verhoeff valid) or 16-digit VID.');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await api.initiateProteanEsign({
          applicationId: state.applicationId,
          role: activeSigner,
          signerName: state.esign.signerName || activeDefaultName,
          aadhaarOrVid: aadhaar,
          authMethod: state.esign.signMethod,
          authorized: true,
        });
        const nextEsign: OnboardingState['esign'] = {
          ...state.esign,
          proteanAadhaar: aadhaar,
          proteanSessionId: res.sessionId,
          proteanEspTxnId: res.espTxnId,
          proteanGatewayMode: res.gatewayMode,
          proteanSandboxOtp: res.sandboxOtp,
          proteanOtp: '',
        };
        const updatedState: OnboardingState = { ...state, esign: nextEsign };
        onChange((prev) => ({ ...prev, esign: nextEsign }));
        setResendSec(24);
        onNavigate('protean-otp', updatedState);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to initiate Protean Aadhaar eSign.');
      } finally {
        setLoading(false);
      }
    };

    const handleResendProteanOtp = async () => {
      if (loading || resendSec > 0) return;
      setLoading(true);
      setError('');
      try {
        const res = await api.resendProteanOtp({
          sessionId: state.esign.proteanSessionId,
          espTxnId: state.esign.proteanEspTxnId,
        });
        updateEsign({
          proteanSessionId: res.sessionId,
          proteanSandboxOtp: res.sandboxOtp,
          proteanOtp: '',
        });
        setResendSec(24);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to resend Protean OTP.');
      } finally {
        setLoading(false);
      }
    };

    const handleVerifyProteanOtp = async () => {
      if (state.esign.proteanOtp.length !== 6) {
        setError('Please enter the 6-digit OTP.');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const esignRes = await api.verifyProteanEsign({
          applicationId: state.applicationId,
          sessionId: state.esign.proteanSessionId,
          espTxnId: state.esign.proteanEspTxnId,
          otp: state.esign.proteanOtp,
          role: activeSigner,
          method: state.esign.signMethod,
          signerName: state.esign.signerName || activeDefaultName,
        });

        if (activeSigner === 'applicant') {
          const nextEsign: OnboardingState['esign'] = {
            ...state.esign,
            activeSigner: 'coApplicant',
            applicantSigned: true,
            applicantTxnId: esignRes.esignTxnId,
            proteanEspTxnId: esignRes.espTxnId,
            proteanGatewayMode: esignRes.gatewayMode,
            uidaiAuthCode: esignRes.uidaiAuthCode,
            leegalitySessionId: '',
            leegalitySandboxOtp: undefined,
            leegalityOtp: '',
            leegalityVerified: false,
            signerName: state.coApplicant.name || 'Co-Applicant',
            consentChecked: false,
            proteanAuthorized: false,
            proteanAadhaar: state.coApplicant.aadhaar.value,
            proteanSessionId: '',
            proteanSandboxOtp: undefined,
            proteanOtp: '',
          };
          const updatedState: OnboardingState = {
            ...state,
            status: esignRes.status,
            esign: nextEsign,
          };
          onChange((prev) => ({
            ...prev,
            status: esignRes.status,
            esign: nextEsign,
          }));
          setResendSec(15);
          setProteanAadhaarFocused(false);
          onNavigate('leegality-identity', updatedState);
        } else {
          const nextEsign: OnboardingState['esign'] = {
            ...state.esign,
            coApplicantSigned: true,
            coApplicantTxnId: esignRes.esignTxnId,
            proteanEspTxnId: esignRes.espTxnId,
            proteanGatewayMode: esignRes.gatewayMode,
            uidaiAuthCode: esignRes.uidaiAuthCode,
            signed: true,
            esignTxnId: esignRes.esignTxnId,
          };
          const updatedState: OnboardingState = {
            ...state,
            status: esignRes.status,
            esign: nextEsign,
            stageNotice: null,
          };
          onChange((prev) => ({
            ...prev,
            status: esignRes.status,
            esign: nextEsign,
            stageNotice: null,
          }));
          onNavigate('leegality-signed', updatedState);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Protean Aadhaar OTP verification failed.');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="apk-screen bg-[#FCE8EC]">
        {renderSignerBanner()}
        <div className="p-4 flex-1 flex flex-col">
          <div className="apk-card overflow-hidden !p-0 flex-1 flex flex-col">
            <div className="px-4 py-3 flex items-center justify-between border-b border-[#D9E2F1]">
              <span className="text-xs font-extrabold text-[#0F172A]">
                <span className="text-emerald-600">◉</span> protean
              </span>
              <span className="text-xs font-extrabold text-[#1E3A8A]">
                <span className="text-[#E11D48]">▲</span>Leegality
              </span>
            </div>

            <div className="bg-[#6B21A8] text-white px-4 py-3 text-center text-[11px]">
              <p className="font-bold">Suryoday Small Finance Bank Ltd.</p>
              <p className="opacity-90 mt-0.5">has requested to Digitally sign the document</p>
              <p className="mt-1 text-[10px] font-bold text-purple-100">
                Signing as {activeRoleLabel}: {state.esign.signerName || activeDefaultName}
              </p>
              <p className="mt-0.5 font-mono text-[9.5px] opacity-85">
                Transaction ID: {state.esign.proteanEspTxnId || state.applicationId}
              </p>
            </div>

            <div className="p-4 space-y-3.5 flex-1">
              <label className="flex items-start gap-2.5 text-[11.5px] text-[#3D4E68] cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={state.esign.proteanAuthorized}
                  onChange={(e) => updateEsign({ proteanAuthorized: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-[#6B21A8] shrink-0"
                />
                <span>
                  Please click on the checkbox and enter Aadhaar/Virtual ID. I hereby authorize
                  Protean eGov Technologies Limited (formerly NSDL e-Governance Infrastructure Limited)
                  to:
                </span>
              </label>

              <div className="h-24 overflow-y-auto border border-[#D9E2F1] rounded-xl p-3 text-[10.5px] text-[#5B6B82] leading-relaxed bg-[#F7F9FC]">
                1. Use my Aadhaar / Virtual ID details (as applicable) for eSigning of contracts,
                forms, eMandates and other onboarding documents, and authenticate my identity through
                the Aadhaar Authentication system (Aadhaar based e-KYC services of UIDAI) in accordance
                with the provisions of the Aadhaar Act, 2016.
              </div>

              {!isOtpStep ? (
                <div className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="protean-vid-input"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[#5B6B82] mb-1.5"
                    >
                      VID / Aadhaar Number
                    </label>
                    <input
                      id="protean-vid-input"
                      type={proteanAadhaarFocused ? 'password' : 'text'}
                      inputMode="numeric"
                      maxLength={proteanAadhaarFocused ? 16 : 19}
                      placeholder="Enter 12-digit Aadhaar or 16-digit VID"
                      value={
                        proteanAadhaarFocused
                          ? proteanAadhaarValue
                          : maskAadhaarDisplay(proteanAadhaarValue)
                      }
                      disabled={!state.esign.proteanAuthorized}
                      onFocus={() => setProteanAadhaarFocused(true)}
                      onBlur={() => setProteanAadhaarFocused(false)}
                      onChange={(e) => {
                        setProteanAadhaarEdited(true);
                        updateEsign({ proteanAadhaar: e.target.value.replace(/\D/g, '') });
                      }}
                      className="apk-field tabular-nums disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                      aria-label="Enter VID or Aadhaar"
                    />
                  </div>

                  {error && (
                    <p className="text-xs text-red-600 font-semibold bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      {error}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('leegality-method')}
                      className="min-h-11 px-4 py-2.5 rounded-xl border border-[#D9E2F1] bg-white hover:bg-[#F7F9FC] text-[#3D4E68] text-xs font-bold cursor-pointer"
                    >
                      CANCEL
                    </button>
                    <button
                      type="button"
                      disabled={
                        !state.esign.proteanAuthorized ||
                        !isValidAadhaarOrVid(proteanAadhaarValue) ||
                        loading
                      }
                      onClick={handleSendProteanOtp}
                      className="min-h-11 px-4 py-2.5 rounded-xl bg-[#7E22CE] hover:bg-[#6B21A8] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      {loading ? 'SENDING...' : 'SEND OTP'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {state.esign.proteanSandboxOtp && (
                    <div className="flex items-center justify-between text-[11px] bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-[#3D4E68]">
                      <span>OTP sent to Aadhaar-linked mobile</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateEsign({ proteanOtp: state.esign.proteanSandboxOtp || '' })
                        }
                        className="text-[#7E22CE] font-bold hover:underline cursor-pointer min-h-0"
                      >
                        Auto-fill OTP
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="protean-otp-input"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[#5B6B82]"
                      >
                        Enter 6-Digit Aadhaar OTP
                      </label>
                      <button
                        type="button"
                        disabled={resendSec > 0 || loading}
                        onClick={handleResendProteanOtp}
                        className="text-[11px] font-bold text-[#7E22CE] disabled:text-slate-400 hover:underline cursor-pointer min-h-0"
                      >
                        {resendSec > 0 ? `Resend in 0:${String(resendSec).padStart(2, '0')}s` : 'Resend OTP'}
                      </button>
                    </div>
                    <input
                      id="protean-otp-input"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="••••••"
                      value={state.esign.proteanOtp}
                      onChange={(e) => updateEsign({ proteanOtp: e.target.value.replace(/\D/g, '') })}
                      className="apk-field border-[#1D6CF2] tabular-nums tracking-widest"
                      aria-label="Enter Aadhaar OTP"
                    />
                  </div>

                  {error && (
                    <p className="text-xs text-red-600 font-semibold bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      {error}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('protean-aadhaar')}
                      className="min-h-11 px-4 py-2.5 rounded-xl border border-[#D9E2F1] bg-white hover:bg-[#F7F9FC] text-[#3D4E68] text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={state.esign.proteanOtp.length !== 6 || loading}
                      onClick={handleVerifyProteanOtp}
                      className="min-h-11 px-4 py-2.5 rounded-xl bg-[#7E22CE] hover:bg-[#6B21A8] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      {loading ? 'Verifying...' : 'Verify OTP'}
                    </button>
                  </div>

                  <div className="bg-[#EEF4FF] border border-[#BFD3EE] text-[#0A2E6E] text-[10.5px] font-medium text-center py-2 px-3 rounded-xl">
                    Please do not press &apos;Submit&apos; button once again or the &apos;Refresh&apos; or &apos;Back&apos; buttons.
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[#D9E2F1] bg-[#F7F9FC] text-center text-[10.5px] text-[#5B6B82]">
              <span className="font-bold text-red-700">NSDL e-Gov</span> is now{' '}
              <span className="font-extrabold text-[#0F172A]">protean</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* 6. Document Signed */
  return (
    <div className="apk-screen">
      {userMenu && (
        <div className="px-4 pt-3 flex items-center justify-end">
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
        </div>
      )}
      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 text-center">
        <div className="apk-card w-full max-w-[340px] flex flex-col items-center">
          <div className="apk-icon-circle-green w-14 h-14 mb-3.5">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h1 className="text-[18px] font-extrabold text-[#0D8A4E] tracking-tight">
            Document signed by both parties
          </h1>
          <p className="mt-1.5 text-[12.5px] text-[#5B6B82] leading-relaxed">
            Loan agreement &amp; KFS have been Aadhaar e-Signed by both Applicant and Co-Applicant.
          </p>

          <div className="w-full mt-5 space-y-2.5 text-left">
            <div className="apk-callout-success flex items-center justify-between gap-2 !py-2.5">
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#0F172A] truncate">
                  {state.applicantName || 'Applicant'}
                </p>
                <p className="text-[10.5px] text-[#0D8A4E] font-medium">
                  Applicant &bull; {state.esign.applicantTxnId || 'Verified'}
                </p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0" />
            </div>
            <div className="apk-callout-success flex items-center justify-between gap-2 !py-2.5">
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-[#0F172A] truncate">
                  {state.coApplicant.name || 'Co-Applicant'}
                </p>
                <p className="text-[10.5px] text-[#0D8A4E] font-medium">
                  Co-Applicant &bull; {state.esign.coApplicantTxnId || state.esign.esignTxnId || 'Verified'}
                </p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0" />
            </div>
          </div>

          <div className="w-full mt-5 pt-4 border-t border-[#EEF2F8] flex items-center justify-between">
            <div className="flex flex-col leading-none text-left">
              <span className="text-[9px] text-[#64748B] uppercase tracking-wider">Secured by</span>
              <span className="text-xs font-extrabold text-[#1E3A8A] tracking-tight mt-0.5">
                <span className="text-[#E11D48]">▲</span>Leegality
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#EAF7EC] text-[#0D8A4E] text-[10.5px] font-bold">
              Dual eSign Complete
            </span>
          </div>
        </div>
      </div>

      <div className="apk-cta-dock space-y-2">
        <button
          type="button"
          onClick={() => downloadKfsSanctionPdf(state)}
          className="w-full min-h-11 py-2.5 px-4 rounded-xl border border-[#D9E2F1] bg-[#F7F9FC] hover:bg-[#EEF4FF] text-[#0A2E6E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download NTBIL Agreement PDF
        </button>
        <button
          type="button"
          onClick={onFinish}
          className="apk-btn-primary"
        >
          Continue to Credit Review
        </button>
      </div>
    </div>
  );
};
