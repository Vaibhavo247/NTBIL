import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  GlobeLock,
  Landmark,
  Loader2,
  MapPin,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import { OnboardingState, SavingsAccountDetails } from '../../types/onboarding';
import { api } from '../../api/client';
import { isValidPincode, maskAadhaarDisplay } from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface OpenSavingAccountScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onProceed: (updatedState: OnboardingState) => void;
}

const SAVINGS_PRODUCTS: ReadonlyArray<{
  code: '1010' | '1015';
  name: string;
  subtitle: string;
}> = [
  {
    code: '1010',
    name: 'Special SB for Retail Asset',
    subtitle: 'Product Code: 1010 • Linked Loan Servicing & e-NACH',
  },
  {
    code: '1015',
    name: 'Savings Sunrise Account',
    subtitle: 'Product Code: 1015 • Zero-Balance NTBIL Digital Savings',
  },
];

const NOMINEE_RELATIONSHIPS = [
  'Spouse',
  'Son',
  'Daughter',
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Other',
];

export const OpenSavingAccountScreen: React.FC<OpenSavingAccountScreenProps> = ({
  state,
  onChange,
  onBack,
  onProceed,
}) => {
  const defaultSavings: SavingsAccountDetails = state.savingsAccount || {
    mode: 'open_suryoday',
    productCategory: 'Savings',
    productCode: '1010',
    productName: 'Special SB for Retail Asset',
    addNominee: true,
    nomineeName: '',
    nomineeAge: '',
    nomineeRelationship: 'Spouse',
    appointeeName: '',
    appointeeAge: '',
    nomineeStreetName: '',
    nomineeAddressLine: '',
    nomineeLandmark: '',
    nomineePostCode: '',
    nomineeCity: '',
    nomineeState: '',
    debitCardRequired: true,
    internetBanking: true,
    mobileBanking: true,
    termsAccepted: false,
    submitted: false,
    accountRequestRef: '',
    createdAccountNumber: '',
  };

  const [showProfileSummary, setShowProfileSummary] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const updateSavings = (patch: Partial<SavingsAccountDetails>) => {
    setFormError('');
    onChange((prev) => ({
      ...prev,
      savingsAccount: {
        ...(prev.savingsAccount || defaultSavings),
        ...patch,
      },
    }));
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleCopyApplicantAddress = () => {
    updateSavings({
      nomineeStreetName: state.currentAddress.line1 || 'Main Market Road',
      nomineeAddressLine: state.currentAddress.line2 || state.currentAddress.line3 || 'Sector 1',
      nomineeLandmark: state.currentAddress.line3 || 'Near Bank Branch',
      nomineePostCode: state.currentAddress.pincode || '400001',
      nomineeCity: state.currentAddress.city || 'Mumbai',
      nomineeState: 'Maharashtra',
    });
    ['nomineeStreetName', 'nomineeAddressLine', 'nomineeLandmark', 'nomineePostCode', 'nomineeCity', 'nomineeState'].forEach(clearFieldError);
  };

  const isMinorNominee =
    defaultSavings.addNominee &&
    defaultSavings.nomineeAge.trim() !== '' &&
    Number(defaultSavings.nomineeAge) > 0 &&
    Number(defaultSavings.nomineeAge) < 18;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};

    if (defaultSavings.addNominee) {
      if (!defaultSavings.nomineeName.trim()) {
        errs.nomineeName = 'Nominee name is required';
      }
      const ageNum = Number(defaultSavings.nomineeAge);
      if (!defaultSavings.nomineeAge.trim() || !Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120) {
        errs.nomineeAge = 'Nominee age is required';
      }
      if (!defaultSavings.nomineeRelationship.trim()) {
        errs.nomineeRelationship = 'Relationship is required';
      }
      if (ageNum > 0 && ageNum < 18) {
        if (!defaultSavings.appointeeName.trim()) {
          errs.appointeeName = 'Appointee name is required';
        }
        const appAgeNum = Number(defaultSavings.appointeeAge);
        if (!Number.isFinite(appAgeNum) || appAgeNum < 18) {
          errs.appointeeAge = 'Appointee must be at least 18 years old';
        }
      }
      if (!defaultSavings.nomineeStreetName.trim()) {
        errs.nomineeStreetName = 'Street name is required';
      }
      if (!defaultSavings.nomineeAddressLine.trim()) {
        errs.nomineeAddressLine = 'Address line is required';
      }
      if (!defaultSavings.nomineeLandmark.trim()) {
        errs.nomineeLandmark = 'Landmark is required';
      }
      if (!isValidPincode(defaultSavings.nomineePostCode)) {
        errs.nomineePostCode = 'Valid pincode is required';
      }
      if (!defaultSavings.nomineeCity.trim()) {
        errs.nomineeCity = 'City is required';
      }
      if (!defaultSavings.nomineeState.trim()) {
        errs.nomineeState = 'State is required';
      }
    }

    if (!defaultSavings.termsAccepted) {
      errs.termsAccepted = 'Please accept the Suryoday Bank Savings Account Terms & Conditions.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Please complete all highlighted details before submitting.');
      return;
    }

    setFieldErrors({});
    setFormError('');
    setSubmitting(true);

    try {
      const res = await api.openSavingsAccount({
        applicationId: state.applicationId,
        productCode: defaultSavings.productCode,
        productName: defaultSavings.productName,
        addNominee: defaultSavings.addNominee,
        nomineeName: defaultSavings.nomineeName,
        nomineeAge: defaultSavings.nomineeAge,
        nomineeRelationship: defaultSavings.nomineeRelationship,
        appointeeName: defaultSavings.appointeeName,
        appointeeAge: defaultSavings.appointeeAge,
        nomineeStreetName: defaultSavings.nomineeStreetName,
        nomineeAddressLine: defaultSavings.nomineeAddressLine,
        nomineeLandmark: defaultSavings.nomineeLandmark,
        nomineePostCode: defaultSavings.nomineePostCode,
        nomineeCity: defaultSavings.nomineeCity,
        nomineeState: defaultSavings.nomineeState,
        debitCardRequired: defaultSavings.debitCardRequired,
        internetBanking: defaultSavings.internetBanking,
        mobileBanking: defaultSavings.mobileBanking,
      });

      const updatedSavings: SavingsAccountDetails = {
        ...defaultSavings,
        mode: 'open_suryoday',
        productCode: res.productCode,
        productName: res.productName,
        submitted: true,
        accountRequestRef: res.accountRequestRef,
        createdAccountNumber: res.accountNumber,
      };

      const updatedBankDetails: OnboardingState['bankDetails'] = {
        bankName: res.bankName,
        accountType: res.productName,
        ifscCode: res.ifscCode,
        branchName: res.branchName,
        accountNumber: res.accountNumber,
        confirmAccountNumber: res.accountNumber,
        pennyDropRef: res.pennyDropRef,
      };

      const nextState: OnboardingState = {
        ...state,
        savingsAccount: updatedSavings,
        bankDetails: updatedBankDetails,
      };

      onChange((prev) => ({
        ...prev,
        savingsAccount: updatedSavings,
        bankDetails: updatedBankDetails,
      }));
      onProceed(nextState);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to submit savings account request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="apk-screen">
      <AppHeader title="Open Savings Account" onBack={onBack} showHelp={false} />
      <StepProgressBar currentStep={4} />

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-3.5 flex-1">
          <div>
            <span className="apk-eyebrow">STEP 4 &bull; SURYODAY DIGITAL SAVINGS</span>
            <h2 className="mt-0.5 apk-title">Open Savings Account</h2>
            <p className="mt-1 apk-subtitle">
              Verify your KYC profile summary, choose your savings scheme, add nominee details, and
              enable banking services.
            </p>
          </div>

          {/* 1. Customer Personal & Address Summary */}
          <div className="apk-card space-y-3">
            <button
              type="button"
              onClick={() => setShowProfileSummary((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left min-h-0 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <User className="w-4 h-4 text-[#0A2E6E]" />
                Applicant KYC &amp; Address Summary
              </span>
              {showProfileSummary ? (
                <ChevronUp className="w-4 h-4 text-[#64759A]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#64759A]" />
              )}
            </button>

            {showProfileSummary && (
              <div className="pt-2 border-t border-[#EEF2F8] space-y-3">
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64759A]">Full Name</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5">
                      {state.applicantName || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64759A]">Date of Birth</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5 tabular-nums">
                      {state.dob || '-'}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] font-bold uppercase text-[#64759A]">Email Address</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5 break-all">
                      {state.email.value || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64759A]">PAN</p>
                    <p className="font-bold text-[#0F172A] mt-0.5 uppercase tracking-wide">
                      {state.panNumber || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64759A]">Aadhaar</p>
                    <p className="font-bold text-[#0F172A] mt-0.5 tabular-nums">
                      {maskAadhaarDisplay(state.aadhaar.value) || '-'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#EEF2F8] grid grid-cols-2 gap-2 text-xs">
                  <div className="col-span-2 flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#64759A]">
                    <MapPin className="w-3.5 h-3.5 text-[#0A2E6E]" />
                    Communication Address
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] uppercase text-[#64759A]">Address Line 1 / 2 / 3</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5">
                      {[state.currentAddress.line1, state.currentAddress.line2, state.currentAddress.line3]
                        .filter(Boolean)
                        .join(', ') || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#64759A]">City</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5">
                      {state.currentAddress.city || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#64759A]">Pincode</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5 tabular-nums">
                      {state.currentAddress.pincode || '-'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Product Details */}
          <div className="apk-card space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Landmark className="w-4 h-4 text-[#0A2E6E]" />
                Product Details
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#1D6CF2] text-[10px] font-bold">
                Product Category: Savings
              </span>
            </div>

            <div className="space-y-2" role="radiogroup" aria-label="Savings Product Name">
              {SAVINGS_PRODUCTS.map((prod) => {
                const active = defaultSavings.productCode === prod.code;
                return (
                  <button
                    key={prod.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() =>
                      updateSavings({ productCode: prod.code, productName: prod.name })
                    }
                    className={`w-full text-left rounded-xl border p-3 flex items-start gap-2.5 transition-all cursor-pointer ${
                      active
                        ? 'border-[#102647] bg-[#EEF4FF]'
                        : 'border-[#D9E2F1] bg-[#F7F9FC] hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        active ? 'border-[#102647] bg-white' : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-[#102647]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#0F172A]">{prod.name}</p>
                      <p className="text-[11px] text-[#64759A] mt-0.5">{prod.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Nominee Details */}
          <div className="apk-card space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Users className="w-4 h-4 text-[#0A2E6E]" />
                Do you want to add Nominee?
              </span>
              <div className="inline-flex rounded-xl border border-[#D9E2F1] p-0.5 bg-[#F7F9FC]">
                <button
                  type="button"
                  onClick={() => updateSavings({ addNominee: true })}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer min-h-0 ${
                    defaultSavings.addNominee
                      ? 'bg-[#102647] text-white'
                      : 'text-[#64759A] hover:text-[#0F172A]'
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSavings({ addNominee: false });
                    setFieldErrors({});
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer min-h-0 ${
                    !defaultSavings.addNominee
                      ? 'bg-[#102647] text-white'
                      : 'text-[#64759A] hover:text-[#0F172A]'
                  }`}
                >
                  No
                </button>
              </div>
            </div>

            {defaultSavings.addNominee && (
              <div className="pt-2 border-t border-[#EEF2F8] space-y-3">
                <div>
                  <label htmlFor="nominee-name" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                    Nominee Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="nominee-name"
                    type="text"
                    placeholder="Enter nominee full name"
                    value={defaultSavings.nomineeName}
                    onChange={(e) => {
                      clearFieldError('nomineeName');
                      updateSavings({ nomineeName: e.target.value });
                    }}
                    className="apk-field bg-white"
                  />
                  {fieldErrors.nomineeName && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600">{fieldErrors.nomineeName}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="nominee-age" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      Nominee Age <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-age"
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="e.g. 32"
                      value={defaultSavings.nomineeAge}
                      onChange={(e) => {
                        clearFieldError('nomineeAge');
                        updateSavings({ nomineeAge: e.target.value.replace(/\D/g, '') });
                      }}
                      className="apk-field tabular-nums bg-white"
                    />
                    {fieldErrors.nomineeAge && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">{fieldErrors.nomineeAge}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="nominee-relation" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      Relationship <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="nominee-relation"
                      value={defaultSavings.nomineeRelationship}
                      onChange={(e) => {
                        clearFieldError('nomineeRelationship');
                        updateSavings({ nomineeRelationship: e.target.value });
                      }}
                      className="apk-field bg-white"
                    >
                      {NOMINEE_RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.nomineeRelationship && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">
                        {fieldErrors.nomineeRelationship}
                      </p>
                    )}
                  </div>
                </div>

                {isMinorNominee && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2.5">
                    <p className="text-[11px] font-semibold text-amber-900">
                      An adult appointee is required for each nominee under 18.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="appointee-name" className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                          Appointee Name *
                        </label>
                        <input
                          id="appointee-name"
                          type="text"
                          placeholder="Full name"
                          value={defaultSavings.appointeeName}
                          onChange={(e) => {
                            clearFieldError('appointeeName');
                            updateSavings({ appointeeName: e.target.value });
                          }}
                          className="apk-field bg-white"
                        />
                        {fieldErrors.appointeeName && (
                          <p className="mt-1 text-[10.5px] font-semibold text-red-600">
                            {fieldErrors.appointeeName}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="appointee-age" className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                          Appointee Age (18+) *
                        </label>
                        <input
                          id="appointee-age"
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          placeholder="e.g. 35"
                          value={defaultSavings.appointeeAge}
                          onChange={(e) => {
                            clearFieldError('appointeeAge');
                            updateSavings({ appointeeAge: e.target.value.replace(/\D/g, '') });
                          }}
                          className="apk-field tabular-nums bg-white"
                        />
                        {fieldErrors.appointeeAge && (
                          <p className="mt-1 text-[10.5px] font-semibold text-red-600">
                            {fieldErrors.appointeeAge}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#64759A]">
                    Nominee Address
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyApplicantAddress}
                    className="text-[11px] font-bold text-[#1D6CF2] hover:underline cursor-pointer min-h-0"
                  >
                    Same as Applicant Address
                  </button>
                </div>

                <div>
                  <label htmlFor="nominee-street" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                    Street Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="nominee-street"
                    type="text"
                    placeholder="Street / House / Building"
                    value={defaultSavings.nomineeStreetName}
                    onChange={(e) => {
                      clearFieldError('nomineeStreetName');
                      updateSavings({ nomineeStreetName: e.target.value });
                    }}
                    className="apk-field bg-white"
                  />
                  {fieldErrors.nomineeStreetName && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600">
                      {fieldErrors.nomineeStreetName}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="nominee-addr-line" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      Address Line <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-addr-line"
                      type="text"
                      placeholder="Locality / Area"
                      value={defaultSavings.nomineeAddressLine}
                      onChange={(e) => {
                        clearFieldError('nomineeAddressLine');
                        updateSavings({ nomineeAddressLine: e.target.value });
                      }}
                      className="apk-field bg-white"
                    />
                    {fieldErrors.nomineeAddressLine && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">
                        {fieldErrors.nomineeAddressLine}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="nominee-landmark" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      Landmark <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-landmark"
                      type="text"
                      placeholder="Near landmark"
                      value={defaultSavings.nomineeLandmark}
                      onChange={(e) => {
                        clearFieldError('nomineeLandmark');
                        updateSavings({ nomineeLandmark: e.target.value });
                      }}
                      className="apk-field bg-white"
                    />
                    {fieldErrors.nomineeLandmark && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600">
                        {fieldErrors.nomineeLandmark}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="nominee-pincode" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      Pincode <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-pincode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="6 digits"
                      value={defaultSavings.nomineePostCode}
                      onChange={(e) => {
                        clearFieldError('nomineePostCode');
                        updateSavings({
                          nomineePostCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        });
                      }}
                      className="apk-field tabular-nums bg-white"
                    />
                    {fieldErrors.nomineePostCode && (
                      <p className="mt-1 text-[10.5px] font-semibold text-red-600">
                        {fieldErrors.nomineePostCode}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="nominee-city" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      City <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-city"
                      type="text"
                      placeholder="City"
                      value={defaultSavings.nomineeCity}
                      onChange={(e) => {
                        clearFieldError('nomineeCity');
                        updateSavings({ nomineeCity: e.target.value });
                      }}
                      className="apk-field bg-white"
                    />
                    {fieldErrors.nomineeCity && (
                      <p className="mt-1 text-[10.5px] font-semibold text-red-600">
                        {fieldErrors.nomineeCity}
                      </p>
                    )}
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="nominee-state" className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                      State <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="nominee-state"
                      type="text"
                      placeholder="State"
                      value={defaultSavings.nomineeState}
                      onChange={(e) => {
                        clearFieldError('nomineeState');
                        updateSavings({ nomineeState: e.target.value });
                      }}
                      className="apk-field bg-white"
                    />
                    {fieldErrors.nomineeState && (
                      <p className="mt-1 text-[10.5px] font-semibold text-red-600">
                        {fieldErrors.nomineeState}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Account Banking Services */}
          <div className="apk-card space-y-2.5">
            <span className="block apk-eyebrow">ACCOUNT BANKING SERVICES</span>
            {[
              {
                key: 'debitCardRequired' as const,
                label: 'Debit Card',
                desc: 'RuPay / Visa ATM & POS Debit Card',
                icon: CreditCard,
                checked: defaultSavings.debitCardRequired,
              },
              {
                key: 'internetBanking' as const,
                label: 'Net Banking',
                desc: 'Online NEFT / RTGS & e-Statements',
                icon: GlobeLock,
                checked: defaultSavings.internetBanking,
              },
              {
                key: 'mobileBanking' as const,
                label: 'Mobile Banking',
                desc: 'Suryoday Mobile App & instant UPI',
                icon: Smartphone,
                checked: defaultSavings.mobileBanking,
              },
            ].map((svc) => {
              const Icon = svc.icon;
              return (
                <label
                  key={svc.key}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                    svc.checked
                      ? 'border-[#102647] bg-[#EEF4FF]'
                      : 'border-[#D9E2F1] bg-[#F7F9FC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white border border-[#D9E2F1] text-[#0A2E6E] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F172A]">{svc.label}</p>
                      <p className="text-[10.5px] text-[#64759A]">{svc.desc}</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={svc.checked}
                    onChange={(e) => updateSavings({ [svc.key]: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 accent-[#102647] shrink-0"
                  />
                </label>
              );
            })}
          </div>

          {/* 5. Suryoday Declaration */}
          <div className="apk-card space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultSavings.termsAccepted}
                onChange={(e) => {
                  clearFieldError('termsAccepted');
                  updateSavings({ termsAccepted: e.target.checked });
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#102647] shrink-0"
              />
              <span className="text-[11.5px] text-[#334155] leading-relaxed">
                I am not an existing Customer of Suryoday Bank, and I agree to all general Terms
                &amp; Conditions for opening a Savings Account (www.suryodaybank.com).
              </span>
            </label>
            {fieldErrors.termsAccepted && (
              <p className="text-[11px] font-semibold text-red-600">{fieldErrors.termsAccepted}</p>
            )}
          </div>

          {defaultSavings.submitted && defaultSavings.createdAccountNumber && (
            <div className="rounded-xl border border-[#B8F0CB] bg-[#EAF7EC] px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#0D8A4E]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Savings account request submitted successfully (Ref: {defaultSavings.accountRequestRef}).
            </div>
          )}

          {formError && (
            <p
              role="alert"
              className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
            >
              {formError}
            </p>
          )}
        </div>

        <div className="apk-cta-dock">
          <button type="submit" disabled={submitting} className="apk-btn-primary">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Submitting...' : 'Proceed'}
            {!submitting && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </form>
    </div>
  );
};
