import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import {
  ApplicationSummary,
  AuthSession,
  OnboardingState,
  RO_ROLLBACK_STAGES,
  SCREEN_PATHS,
  ScreenId,
  canAccessExecutiveDashboard,
  createEmptyOnboardingState,
} from './types/onboarding';
import { api } from './api/client';
import { UserMenuProvider } from './context/UserMenuContext';
import { LoginLandingScreen } from './components/screens/LoginLandingScreen';
import { ExecutiveDashboardScreen } from './components/screens/ExecutiveDashboardScreen';
import { ApplicationsDashboardScreen } from './components/screens/ApplicationsDashboardScreen';
import { ContactVerificationScreen } from './components/screens/ContactVerificationScreen';
import { PersonKycScreen } from './components/screens/PersonKycScreen';
import { PersonAddressScreen } from './components/screens/PersonAddressScreen';
import { BreCheckScreen } from './components/screens/BreCheckScreen';
import { UploadImagesScreen } from './components/screens/UploadImagesScreen';
// Temporarily commented out per request:
// import { MoreBusinessImagesScreen } from './components/screens/MoreBusinessImagesScreen';
import { SelectLoanAmountScreen } from './components/screens/SelectLoanAmountScreen';
import { ReviewLoanSummaryScreen } from './components/screens/ReviewLoanSummaryScreen';
import { AocpvVerificationScreen } from './components/screens/AocpvVerificationScreen';
import { PostAocpvLoanSummaryScreen } from './components/screens/PostAocpvLoanSummaryScreen';
import { BmReviewScreen } from './components/screens/BmReviewScreen';
import { PersonalInfoScreen } from './components/screens/PersonalInfoScreen';
import { BankMethodScreen } from './components/screens/BankMethodScreen';
import { OpenSavingAccountScreen } from './components/screens/OpenSavingAccountScreen';
import { SelectBankAccountScreen } from './components/screens/SelectBankAccountScreen';
import { AccountVerificationScreen } from './components/screens/AccountVerificationScreen';
import { EnableAutoDebitScreen } from './components/screens/EnableAutoDebitScreen';
import { KfsSanctionAgreementScreen } from './components/screens/KfsSanctionAgreementScreen';
import { LeegalityEsignFlow } from './components/screens/LeegalityEsignFlow';
import { ApplicationReviewScreen } from './components/screens/ApplicationReviewScreen';
import { LoanDisbursedScreen } from './components/screens/LoanDisbursedScreen';
import { UnderwriterDashboard } from './components/screens/UnderwriterDashboard';

const STORAGE_KEY = 'suryoday_msme_active_app_id';
const AUTH_KEY = 'suryoday_msme_auth_session';

function parseStoredAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw || raw === 'active') {
      if (raw === 'active') localStorage.removeItem(AUTH_KEY);
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (!parsed || !parsed.username || !parsed.role) return null;
    return parsed as AuthSession;
  } catch {
    return null;
  }
}

interface OnboardingShellProps {
  isAuthenticated: boolean;
  authSession: AuthSession | null;
  onLogout: () => void;
}

function OnboardingShell({ isAuthenticated, authSession, onLogout }: OnboardingShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState<OnboardingState>(createEmptyOnboardingState);
  const [hydrating, setHydrating] = useState(true);
  const viewportRef = useRef<HTMLDivElement>(null);

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  // Restore saved application from backend SQLite on mount
  useEffect(() => {
    const savedId = localStorage.getItem(STORAGE_KEY);
    if (!savedId) {
      setHydrating(false);
      return;
    }

    let redirectedOut = false;

    api
      .getApplication(savedId)
      .then((res) => {
        const isPastAocpv =
          res.status === 'PENDING_AOCPV' ||
          res.status === 'PENDING_BM' ||
          res.status === 'UNDER_CREDIT_REVIEW' ||
          res.status === 'DISBURSED' ||
          res.status === 'REJECTED' ||
          Boolean(res.data?.aocpv?.completedAt) ||
          Boolean(res.data?.bmDecision);

        const isAoDone =
          res.status !== 'PENDING_AOCPV' || Boolean(res.data?.aocpv?.completedAt);

        if (
          (authSession?.role === 'RO' && isPastAocpv) ||
          (authSession?.role === 'AO' && isAoDone)
        ) {
          redirectedOut = true;
          localStorage.removeItem(STORAGE_KEY);
          navigateRef.current('/applications', { replace: true });
          return;
        }

        const docsMap: OnboardingState['documents'] = {};
        for (const doc of res.documents || []) {
          docsMap[doc.slot] = doc;
        }
        const hydrated: OnboardingState = {
          ...createEmptyOnboardingState(),
          ...res.data,
          applicationId: res.id,
          status: res.status,
          utrRef: res.utrRef || '',
          documents: docsMap,
        };
        setState(hydrated);

        if (isAuthenticated && hydrated.stageNotice && res.currentStep) {
          const targetId =
            res.currentStep === 'more-business-images'
              ? 'select-loan-amount'
              : (res.currentStep as string) === 'vkyc-verification'
                ? 'bank-method'
                : (res.currentStep as ScreenId);
          const targetPath = SCREEN_PATHS[targetId];
          if (targetPath && window.location.pathname !== targetPath) {
            navigateRef.current(targetPath, { replace: true });
          }
        }
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
      })
      .finally(() => {
        if (!redirectedOut) {
          setHydrating(false);
        }
      });
  }, [isAuthenticated, authSession?.role]);

  const goTo = useCallback(
    async (nextScreen: ScreenId, overrideState?: OnboardingState) => {
      const snapshot = overrideState ?? state;
      if (snapshot.applicationId) {
        api.saveProgress(snapshot.applicationId, snapshot, nextScreen).catch(() => {});
      }
      viewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      navigate(SCREEN_PATHS[nextScreen]);
    },
    [navigate, state]
  );

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(createEmptyOnboardingState());
    navigate(SCREEN_PATHS['contact-verification']);
  };

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (authSession?.role === 'CBO') {
    return <Navigate to="/dashboard" replace />;
  }

  const roAllowedPaths = new Set([
    SCREEN_PATHS['contact-verification'],
    SCREEN_PATHS['applicant-kyc'],
    SCREEN_PATHS['applicant-address'],
    SCREEN_PATHS['co-applicant-kyc'],
    SCREEN_PATHS['co-applicant-address'],
    SCREEN_PATHS['bre-check'],
    SCREEN_PATHS['upload-images'],
    SCREEN_PATHS['more-business-images'],
    SCREEN_PATHS['select-loan-amount'],
    SCREEN_PATHS['review-loan-summary'],
  ]);

  if (authSession?.role === 'RO' && !roAllowedPaths.has(location.pathname)) {
    return <Navigate to="/applications" replace />;
  }

  if (
    authSession?.role === 'AO' &&
    ((location.pathname !== SCREEN_PATHS['aocpv-verification'] &&
      location.pathname !== SCREEN_PATHS['personal-info'] &&
      location.pathname !== SCREEN_PATHS['post-aocpv-loan-summary']) ||
      (!hydrating &&
        Boolean(state.applicationId) &&
        (state.status !== 'PENDING_AOCPV' || Boolean(state.aocpv?.completedAt))))
  ) {
    return <Navigate to="/applications" replace />;
  }

  const bmAllowedPaths = new Set([
    SCREEN_PATHS['bm-review'],
    SCREEN_PATHS['personal-info'],
    SCREEN_PATHS['bank-method'],
    SCREEN_PATHS['open-savings-account'],
    SCREEN_PATHS['select-bank-account'],
    SCREEN_PATHS['account-verification'],
    SCREEN_PATHS['enable-auto-debit'],
    SCREEN_PATHS['kfs-sanction-agreement'],
    SCREEN_PATHS['leegality-identity'],
    SCREEN_PATHS['leegality-preview'],
    SCREEN_PATHS['leegality-method'],
    SCREEN_PATHS['protean-aadhaar'],
    SCREEN_PATHS['protean-otp'],
    SCREEN_PATHS['leegality-signed'],
    SCREEN_PATHS['application-review'],
    SCREEN_PATHS['loan-disbursed'],
  ]);

  if (authSession?.role === 'BM' && !bmAllowedPaths.has(location.pathname)) {
    return <Navigate to="/applications" replace />;
  }

  const guard = (allowed: boolean, element: React.ReactElement) => {
    if (hydrating) {
      return (
        <div className="min-h-[420px] flex items-center justify-center text-xs text-slate-500">
          Restoring your application...
        </div>
      );
    }
    if (!allowed) {
      return <Navigate to={SCREEN_PATHS['contact-verification']} replace />;
    }
    return element;
  };

  const hasApp = !!state.applicationId;
  const hasApplicantKyc =
    (state.aadhaar.verified || !!state.faceAuth?.verified) && state.panVerified;
  const hasApplicantAddress = !!state.currentAddress.pincode && !!state.currentAddress.line1;
  const hasCoApplicantKyc =
    (state.coApplicant.aadhaar.verified || !!state.coApplicant.faceAuth?.verified) &&
    state.coApplicant.panVerified;
  const hasCoApplicantAddress =
    !!state.coApplicant.currentAddress.pincode && !!state.coApplicant.currentAddress.line1;
  const hasBreApproved = !!state.breResult?.eligible;
  const hasBasicImages = !!state.documents.customer_selfie && !!state.documents.business_image;
  // Temporarily commented out while More Business Images screen is bypassed:
  // const hasMoreImages =
  //   !!state.documents.storefront &&
  //   !!state.documents.stock_inventory &&
  //   !!state.documents.selfie_with_merchant &&
  //   !!state.documents.business_qr;
  const hasBankStageReady =
    hasBasicImages &&
    ((state.bmDecision?.decision === 'APPROVED' && state.status !== 'REJECTED') ||
      Boolean(
        state.personalInfo.fatherName &&
          state.personalInfo.occupationType &&
          state.personalInfo.purposeOfLoan
      ) ||
      Boolean(state.bankDetails.pennyDropRef) ||
      Boolean(state.savingsAccount?.submitted) ||
      state.vkycCompleted);
  const hasBankVerified = !!state.bankDetails.pennyDropRef;
  const stageNoticeMeta = state.stageNotice
    ? RO_ROLLBACK_STAGES.find((s) => s.step === state.stageNotice?.targetStep)
    : undefined;

  return (
    <div className="min-h-screen flex flex-col items-center py-0 sm:py-6 px-0 sm:px-4 bg-[#F7F9FC] sm:bg-[linear-gradient(172deg,#EC8C74_0%,#B8618E_36%,#5E3DA8_72%,#2B1A9B_100%)]">
      <main
        ref={viewportRef}
        className="w-full sm:max-w-[440px] min-h-dvh sm:min-h-[800px] sm:max-h-[860px] sm:rounded-3xl bg-[#F7F9FC] sm:shadow-[0_24px_60px_rgba(12,8,55,0.36)] sm:border sm:border-white/25 overflow-x-clip sm:overflow-y-auto flex flex-col relative"
      >
        <UserMenuProvider
          value={{
            isAuthenticated,
            userName: authSession?.displayName || state.applicantName || null,
            userMobile: state.mobile.value || null,
            applicationId: state.applicationId || null,
            userRole: authSession?.role || null,
            roleLabel: authSession?.roleLabel || 'NTBIL Express Loan',
            onLogout,
            onResetApp: handleReset,
          }}
        >

        {state.stageNotice && state.status !== 'DISBURSED' && state.status !== 'UNDER_CREDIT_REVIEW' && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-start justify-between gap-2"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold">
                  {state.stageNotice.sentBackBy
                    ? `Sent Back by ${state.stageNotice.sentBackBy}: `
                    : 'Action Required: '}
                  {stageNoticeMeta?.label || state.stageNotice.targetStep}
                </p>
                <p className="text-amber-800 leading-snug">{state.stageNotice.reason}</p>
              </div>
            </div>
            {location.pathname !== SCREEN_PATHS[state.stageNotice.targetStep] && (
              <button
                type="button"
                onClick={() => navigate(SCREEN_PATHS[state.stageNotice!.targetStep])}
                className="shrink-0 px-2 py-1 rounded bg-amber-600 text-white text-[10px] font-bold hover:bg-amber-700 cursor-pointer min-h-0"
              >
                Go to Stage
              </button>
            )}
          </div>
        )}

        <div className="flex-1 flex flex-col">
          <Routes>
            {/* 1. Mobile & Email Contact Verification */}
            <Route
              path={SCREEN_PATHS['contact-verification']}
              element={
                <ContactVerificationScreen
                  state={state}
                  onChange={setState}
                  onBack={() => navigate('/applications')}
                  onResumeFound={(resumed) => {
                    localStorage.setItem(STORAGE_KEY, resumed.id);
                    const docsMap: OnboardingState['documents'] = {};
                    for (const doc of resumed.documents || []) {
                      docsMap[doc.slot] = doc;
                    }
                    const nextState: OnboardingState = {
                      ...createEmptyOnboardingState(),
                      ...resumed.data,
                      applicationId: resumed.id,
                      status: resumed.status,
                      utrRef: resumed.utrRef || '',
                      documents: docsMap,
                    };
                    setState(nextState);
                    const rawStep =
                      resumed.currentStep === 'more-business-images'
                        ? 'select-loan-amount'
                        : resumed.currentStep === 'vkyc-verification'
                          ? 'bank-method'
                          : resumed.currentStep;
                    const stepId = (rawStep as ScreenId) || 'applicant-kyc';
                    navigate(SCREEN_PATHS[stepId] || SCREEN_PATHS['applicant-kyc']);
                  }}
                  onContinue={(appId) => {
                    localStorage.setItem(STORAGE_KEY, appId);
                    const updated: OnboardingState = {
                      ...state,
                      applicationId: appId,
                    };
                    setState(updated);
                    goTo('applicant-kyc', updated);
                  }}
                />
              }
            />

            {/* 2. Applicant KYC Details */}
            <Route
              path={SCREEN_PATHS['applicant-kyc']}
              element={guard(
                hasApp,
                <PersonKycScreen
                  key="applicant-kyc"
                  role="applicant"
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('contact-verification')}
                  onNext={() => goTo('applicant-address')}
                />
              )}
            />

            {/* 3. Applicant Address Details */}
            <Route
              path={SCREEN_PATHS['applicant-address']}
              element={guard(
                hasApp && hasApplicantKyc,
                <PersonAddressScreen
                  key="applicant-address"
                  role="applicant"
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('applicant-kyc')}
                  onNext={() => goTo('co-applicant-kyc')}
                />
              )}
            />

            {/* 4. Co-Applicant KYC Details */}
            <Route
              path={SCREEN_PATHS['co-applicant-kyc']}
              element={guard(
                hasApp && hasApplicantAddress,
                <PersonKycScreen
                  key="coApplicant-kyc"
                  role="coApplicant"
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('applicant-address')}
                  onNext={() => goTo('co-applicant-address')}
                />
              )}
            />

            {/* 5. Co-Applicant Address Details */}
            <Route
              path={SCREEN_PATHS['co-applicant-address']}
              element={guard(
                hasApp && hasCoApplicantKyc,
                <PersonAddressScreen
                  key="coApplicant-address"
                  role="coApplicant"
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('co-applicant-kyc')}
                  onNext={() => goTo('bre-check')}
                />
              )}
            />

            {/* 6. BRE Eligibility Check */}
            <Route
              path={SCREEN_PATHS['bre-check']}
              element={guard(
                hasApp && hasCoApplicantAddress,
                <BreCheckScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('co-applicant-address')}
                  onProceed={(approvedLimit) => {
                    const capped = Math.min(105000, approvedLimit || 105000);
                    const updated: OnboardingState = {
                      ...state,
                      approvedLimit: capped,
                      loanAmount: capped,
                      status: 'PRE_APPROVED',
                    };
                    setState(updated);
                    goTo('upload-images', updated);
                  }}
                />
              )}
            />

            {/* 7. Upload Images */}
            <Route
              path={SCREEN_PATHS['upload-images']}
              element={guard(
                hasApp && hasBreApproved,
                <UploadImagesScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('bre-check')}
                  onNext={() => goTo('select-loan-amount')}
                />
              )}
            />

            {/* 8. More Business Images (temporarily commented out per request)
            <Route
              path={SCREEN_PATHS['more-business-images']}
              element={guard(
                hasApp && hasBasicImages,
                <MoreBusinessImagesScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('upload-images')}
                  onNext={() => goTo('select-loan-amount')}
                />
              )}
            />
            */}

            {/* 9. Select Loan Amount */}
            <Route
              path={SCREEN_PATHS['select-loan-amount']}
              element={guard(
                hasApp && hasBasicImages,
                <SelectLoanAmountScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('upload-images')}
                  onNext={() => {
                    const synced: OnboardingState = {
                      ...state,
                      downsizeDetails: {
                        originalAmount: state.loanAmount,
                        revisedAmount: state.loanAmount,
                        isDownsized: false,
                        reason: '',
                        remarks: '',
                      },
                    };
                    setState(synced);
                    goTo('review-loan-summary', synced);
                  }}
                />
              )}
            />

            {/* 10. Review Loan Summary */}
            <Route
              path={SCREEN_PATHS['review-loan-summary']}
              element={guard(
                hasApp &&
                  hasBasicImages &&
                  (authSession?.role !== 'RO' ||
                    (state.status !== 'PENDING_AOCPV' &&
                      state.status !== 'PENDING_BM' &&
                      state.status !== 'UNDER_CREDIT_REVIEW' &&
                      state.status !== 'DISBURSED' &&
                      state.status !== 'REJECTED' &&
                      !state.aocpv?.completedAt &&
                      !state.bmDecision)),
                <ReviewLoanSummaryScreen
                  state={state}
                  onBack={() => goTo('select-loan-amount')}
                  onNext={async () => {
                    const submittedId = state.applicationId;
                    const handoffState: OnboardingState = {
                      ...state,
                      status: 'PENDING_AOCPV',
                      stageNotice: null,
                    };
                    if (handoffState.applicationId) {
                      try {
                        await api.sendToAocpv(handoffState.applicationId, handoffState);
                      } catch {
                        // Fall back cleanly via navigate
                      }
                    }
                    if (authSession?.role === 'RO') {
                      localStorage.removeItem(STORAGE_KEY);
                      navigate(
                        submittedId
                          ? `/applications?submittedAocpv=${encodeURIComponent(submittedId)}`
                          : '/applications',
                        { replace: true }
                      );
                      return;
                    }
                    setState(handoffState);
                    viewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    navigate(SCREEN_PATHS['aocpv-verification']);
                  }}
                />
              )}
            />

            {/* 10b. AOCPV Field Verification (AO-only capture; RO views status until AO completes) */}
            <Route
              path={SCREEN_PATHS['aocpv-verification']}
              element={guard(
                hasApp && hasBasicImages,
                <AocpvVerificationScreen
                  state={state}
                  userRole={authSession?.role}
                  aoDisplayName={authSession?.displayName}
                  onChange={setState}
                  onBack={() =>
                    authSession?.role === 'AO'
                      ? navigate('/applications')
                      : goTo('review-loan-summary')
                  }
                  onBackToApps={() => navigate('/applications')}
                  onSentBackToRo={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    navigate('/applications', { replace: true });
                  }}
                  onNext={(updatedState) => {
                    if (authSession?.role === 'AO') {
                      viewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      navigate(SCREEN_PATHS['personal-info']);
                    } else {
                      goTo('personal-info', updatedState);
                    }
                  }}
                />
              )}
            />

            {/* 10c. Personal Information (entered by AO inside AOCPV workflow) */}
            <Route
              path={SCREEN_PATHS['personal-info']}
              element={guard(
                hasApp &&
                  hasBasicImages &&
                  (Boolean(state.aocpv?.completedAt) ||
                    (authSession?.role === 'AO' &&
                      Boolean(state.documents.aocpv_customer_selfie) &&
                      Boolean(state.documents.aocpv_home_image)) ||
                    state.stageNotice?.targetStep === 'personal-info'),
                <PersonalInfoScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('aocpv-verification')}
                  onSubmit={() => {
                    if (state.applicationId) {
                      api.saveProgress(state.applicationId, state, 'post-aocpv-loan-summary').catch(() => {});
                    }
                    if (authSession?.role === 'AO') {
                      viewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                      navigate(SCREEN_PATHS['post-aocpv-loan-summary']);
                    } else {
                      goTo('post-aocpv-loan-summary');
                    }
                  }}
                />
              )}
            />

            {/* 10d. Post-AOCPV Loan Summary & Downsize (inside AO workflow; RO reviews/proceeds after AO finishes) */}
            <Route
              path={SCREEN_PATHS['post-aocpv-loan-summary']}
              element={guard(
                hasApp &&
                  hasBasicImages &&
                  (Boolean(state.aocpv?.completedAt) ||
                    (authSession?.role === 'AO' &&
                      Boolean(state.documents.aocpv_customer_selfie) &&
                      Boolean(state.documents.aocpv_home_image)) ||
                    state.stageNotice?.targetStep === 'post-aocpv-loan-summary'),
                <PostAocpvLoanSummaryScreen
                  state={state}
                  userRole={authSession?.role}
                  aoDisplayName={authSession?.displayName}
                  onChange={setState}
                  onBack={() => goTo('personal-info')}
                  onSentBackToRo={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    navigate('/applications', { replace: true });
                  }}
                  onNext={(updatedState) => {
                    if (authSession?.role === 'AO') {
                      const doneId = updatedState.applicationId || state.applicationId;
                      localStorage.removeItem(STORAGE_KEY);
                      navigate(
                        doneId
                          ? `/applications?completedAocpv=${encodeURIComponent(doneId)}`
                          : '/applications',
                        { replace: true }
                      );
                      return;
                    }
                    goTo('bm-review', updatedState);
                  }}
                />
              )}
            />

            {/* 10e. Branch Manager (BM) Read-Only Review, Loan Up/Downsize & Approve/Reject */}
            <Route
              path={SCREEN_PATHS['bm-review']}
              element={guard(
                hasApp &&
                  hasBasicImages &&
                  (Boolean(state.aocpv?.completedAt) ||
                    state.status === 'PENDING_BM' ||
                    state.status === 'REJECTED' ||
                    state.stageNotice?.targetStep === 'bm-review'),
                <BmReviewScreen
                  state={state}
                  userRole={authSession?.role}
                  bmDisplayName={authSession?.displayName}
                  onChange={setState}
                  onBack={() =>
                    authSession?.role === 'BM'
                      ? navigate('/applications')
                      : goTo('post-aocpv-loan-summary')
                  }
                  onBackToApps={() => navigate('/applications')}
                  onSentBackToAo={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    navigate('/applications', { replace: true });
                  }}
                  onNext={(updatedState) => goTo('bank-method', updatedState)}
                />
              )}
            />

            {/* Legacy VKYC path redirect (VKYC stage removed) */}
            <Route
              path="/apply/vkyc"
              element={<Navigate to={SCREEN_PATHS['bank-method']} replace />}
            />

            {/* 12. Bank & Disbursal Account Method (Open Suryoday Savings vs Existing Account) */}
            <Route
              path={SCREEN_PATHS['bank-method']}
              element={guard(
                hasApp && hasBankStageReady,
                <BankMethodScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('bm-review')}
                  onOpenSuryoday={() => goTo('open-savings-account')}
                  onOtherBank={() => goTo('select-bank-account')}
                />
              )}
            />

            {/* 13. Open Suryoday Savings Account */}
            <Route
              path={SCREEN_PATHS['open-savings-account']}
              element={guard(
                hasApp && hasBankStageReady,
                <OpenSavingAccountScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('bank-method')}
                  onProceed={(updatedState) => goTo('select-bank-account', updatedState)}
                />
              )}
            />

            {/* 14. Select Bank Account */}
            <Route
              path={SCREEN_PATHS['select-bank-account']}
              element={guard(
                hasApp && hasBankStageReady,
                <SelectBankAccountScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('bank-method')}
                  onAddNew={() => goTo('account-verification')}
                  onOpenSavings={() => goTo('open-savings-account')}
                  onProceed={() => goTo('enable-auto-debit')}
                />
              )}
            />

            {/* 15. Account Verification */}
            <Route
              path={SCREEN_PATHS['account-verification']}
              element={guard(
                hasApp && hasBankStageReady,
                <AccountVerificationScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('select-bank-account')}
                  onProceed={() => goTo('enable-auto-debit')}
                />
              )}
            />

            {/* 17. Enable EMI Auto Debit */}
            <Route
              path={SCREEN_PATHS['enable-auto-debit']}
              element={guard(
                hasApp && hasBankVerified,
                <EnableAutoDebitScreen
                  state={state}
                  onChange={setState}
                  onBack={() => goTo('select-bank-account')}
                  onComplete={() => goTo('kfs-sanction-agreement')}
                />
              )}
            />

            {/* 17. KFS & Loan Agreement */}
            <Route
              path={SCREEN_PATHS['kfs-sanction-agreement']}
              element={guard(
                hasApp && state.autoDebitEnabled,
                <KfsSanctionAgreementScreen
                  state={state}
                  onBack={() => goTo('enable-auto-debit')}
                  onReadAndSign={() => goTo('leegality-identity')}
                />
              )}
            />

            {/* 18-23. Leegality / Protean eSign */}
            {(
              [
                'leegality-identity',
                'leegality-preview',
                'leegality-method',
                'protean-aadhaar',
                'protean-otp',
                'leegality-signed',
              ] as const
            ).map((esignScreen) => (
              <Route
                key={esignScreen}
                path={SCREEN_PATHS[esignScreen]}
                element={guard(
                  hasApp && state.autoDebitEnabled,
                  <LeegalityEsignFlow
                    screen={esignScreen}
                    state={state}
                    onChange={setState}
                    onNavigate={(next, overrideState) => goTo(next, overrideState)}
                    onFinish={() => goTo('application-review')}
                  />
                )}
              />
            ))}

            {/* 24. Application Under Review */}
            <Route
              path={SCREEN_PATHS['application-review']}
              element={guard(
                hasApp && state.esign.signed,
                <ApplicationReviewScreen
                  state={state}
                  userRole={authSession?.role}
                  bmDisplayName={authSession?.displayName}
                  onChange={setState}
                  onBack={() => goTo('leegality-signed')}
                  onDisbursed={() => navigate(SCREEN_PATHS['loan-disbursed'])}
                  onSentBack={(targetStep) => navigate(SCREEN_PATHS[targetStep])}
                  onBackToMain={handleReset}
                  onBackToApps={() => navigate('/applications')}
                />
              )}
            />

            {/* 25. Loan Approved & Disbursed */}
            <Route
              path={SCREEN_PATHS['loan-disbursed']}
              element={guard(
                hasApp && state.status === 'DISBURSED',
                <LoanDisbursedScreen
                  state={state}
                  onChange={setState}
                  onSentBack={(targetStep) => navigate(SCREEN_PATHS[targetStep])}
                  onBack={() => goTo('application-review')}
                  onDone={() =>
                    authSession?.role === 'BM' ? navigate('/applications') : handleReset()
                  }
                />
              )}
            />

            <Route
              path="*"
              element={<Navigate to={SCREEN_PATHS['contact-verification']} replace />}
            />
          </Routes>
        </div>
        </UserMenuProvider>
      </main>
    </div>
  );
}

function AppRoutes() {
  const navigate = useNavigate();
  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    parseStoredAuthSession()
  );
  const isAuthenticated = Boolean(authSession);

  const handleLogin = useCallback(
    (session: AuthSession) => {
      localStorage.setItem(AUTH_KEY, JSON.stringify(session));
      setAuthSession(session);
      if (canAccessExecutiveDashboard(session.role)) {
        navigate('/dashboard');
      } else if (session.role === 'CREDIT_UNDERWRITER') {
        navigate('/underwriter');
      } else {
        navigate('/applications');
      }
    },
    [navigate]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem(AUTH_KEY);
    setAuthSession(null);
    navigate('/login');
  }, [navigate]);

  const goToLogin = useCallback(() => {
    navigate('/login');
  }, [navigate]);

  const handleStartNewFromHub = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    navigate(SCREEN_PATHS['contact-verification']);
  }, [navigate]);

  const handleSelectFromHub = useCallback(
    (app: ApplicationSummary, targetStep: ScreenId) => {
      localStorage.setItem(STORAGE_KEY, app.id);
      navigate(SCREEN_PATHS[targetStep] || SCREEN_PATHS['applicant-kyc']);
    },
    [navigate]
  );

  const nonExecHome =
    authSession?.role === 'CREDIT_UNDERWRITER' ? '/underwriter' : '/applications';

  return (
    <Routes>
      <Route
        path="/"
        element={
          <LoginLandingScreen
            isAuthenticated={isAuthenticated}
            userName={authSession?.displayName}
            session={authSession}
            onLogin={handleLogin}
            onLogout={handleLogout}
          />
        }
      />
      <Route
        path="/login"
        element={
          <LoginLandingScreen
            isAuthenticated={isAuthenticated}
            userName={authSession?.displayName}
            session={authSession}
            onLogin={handleLogin}
            onLogout={handleLogout}
          />
        }
      />
      <Route
        path="/dashboard"
        element={
          !isAuthenticated ? (
            <Navigate to="/login" replace />
          ) : canAccessExecutiveDashboard(authSession?.role) ? (
            <ExecutiveDashboardScreen
              isAuthenticated={isAuthenticated}
              userName={authSession?.displayName}
              userRole={authSession?.role}
              roleLabel={authSession?.roleLabel}
              onLogin={goToLogin}
              onLogout={handleLogout}
              onStartNew={authSession?.role === 'CBO' ? undefined : handleStartNewFromHub}
            />
          ) : (
            <Navigate to={nonExecHome} replace />
          )
        }
      />
      <Route
        path="/applications"
        element={
          !isAuthenticated ? (
            <Navigate to="/login" replace />
          ) : authSession?.role === 'CBO' ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <ApplicationsDashboardScreen
              isAuthenticated={isAuthenticated}
              userName={authSession?.displayName}
              userRole={authSession?.role}
              roleLabel={authSession?.roleLabel}
              onLogin={goToLogin}
              onLogout={handleLogout}
              onStartNew={handleStartNewFromHub}
              onSelectApplication={handleSelectFromHub}
            />
          )
        }
      />
      <Route
        path="/underwriter"
        element={
          !isAuthenticated ? (
            <Navigate to="/login" replace />
          ) : authSession?.role === 'CBO' ? (
            <Navigate to="/dashboard" replace />
          ) : authSession?.role === 'AO' ||
            authSession?.role === 'BM' ||
            authSession?.role === 'RO' ? (
            <Navigate to="/applications" replace />
          ) : (
            <UnderwriterDashboard
              isAuthenticated={isAuthenticated}
              userName={authSession?.displayName}
              userRole={authSession?.role}
              roleLabel={authSession?.roleLabel}
              onLogin={goToLogin}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/*"
        element={
          <OnboardingShell
            isAuthenticated={isAuthenticated}
            authSession={authSession}
            onLogout={handleLogout}
          />
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
