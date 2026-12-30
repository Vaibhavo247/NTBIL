import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { OnboardingState, PersonAddress } from '../../types/onboarding';
import { isValidPincode } from '../../utils/validators';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface PersonAddressScreenProps {
  role: 'applicant' | 'coApplicant';
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onNext: () => void;
}

const ADDRESS_FIELDS = [
  { key: 'line1', label: 'Address line 1', autoComplete: 'address-line1' },
  { key: 'line2', label: 'Address line 2', autoComplete: 'address-line2' },
  { key: 'line3', label: 'Address line 3', autoComplete: 'address-line3' },
  { key: 'city', label: 'City', autoComplete: 'address-level2' },
  { key: 'pincode', label: 'Pincode', autoComplete: 'postal-code' },
] as const;

export const PersonAddressScreen: React.FC<PersonAddressScreenProps> = ({
  role,
  state,
  onChange,
  onBack,
  onNext,
}) => {
  const isCoApp = role === 'coApplicant';
  const title = isCoApp ? 'Co-Applicant Address Details' : 'Applicant Address Details';

  const permanentAddress = isCoApp ? state.coApplicant.permanentAddress : state.permanentAddress;
  const sameAsPermanent = isCoApp ? state.coApplicant.sameAsPermanent : state.sameAsPermanent;
  const currentAddress = isCoApp ? state.coApplicant.currentAddress : state.currentAddress;

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const clearError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const setCurrentAddress = (patch: Partial<PersonAddress>) => {
    onChange((prev) =>
      isCoApp
        ? {
            ...prev,
            coApplicant: {
              ...prev.coApplicant,
              currentAddress: { ...prev.coApplicant.currentAddress, ...patch },
            },
          }
        : {
            ...prev,
            currentAddress: { ...prev.currentAddress, ...patch },
          }
    );
  };

  const EMPTY_ADDRESS: PersonAddress = {
    line1: '',
    line2: '',
    line3: '',
    city: '',
    pincode: '',
  };

  const handleSameAsPermanent = (checked: boolean) => {
    const filled: PersonAddress = checked
      ? {
          line1: 'Savli 123',
          line2: 'Near Hospital',
          line3: 'Andheri West',
          city: 'Mumbai',
          pincode: '400058',
        }
      : { ...EMPTY_ADDRESS };

    onChange((prev) =>
      isCoApp
        ? {
            ...prev,
            coApplicant: {
              ...prev.coApplicant,
              sameAsPermanent: checked,
              sameAsApplicantAddress: false,
              currentAddress: filled,
            },
          }
        : {
            ...prev,
            sameAsPermanent: checked,
            currentAddress: filled,
          }
    );
    ADDRESS_FIELDS.forEach((f) => clearError(f.key));
    setFormError('');
  };

  const handleSameAsApplicant = (checked: boolean) => {
    onChange((prev) => ({
      ...prev,
      coApplicant: {
        ...prev.coApplicant,
        sameAsApplicantAddress: checked,
        sameAsPermanent: false,
        currentAddress: checked ? { ...prev.currentAddress } : { ...EMPTY_ADDRESS },
      },
    }));
    ADDRESS_FIELDS.forEach((f) => clearError(f.key));
    setFormError('');
  };

  const isLockedByCheckbox =
    sameAsPermanent || (isCoApp && state.coApplicant.sameAsApplicantAddress);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const errors: Record<string, string> = {};

    if (!currentAddress.line1.trim()) errors.line1 = 'Address line 1 is required.';
    if (!currentAddress.line2.trim()) errors.line2 = 'Address line 2 is required.';
    if (!currentAddress.line3.trim()) errors.line3 = 'Address line 3 is required.';
    if (!currentAddress.city.trim()) errors.city = 'City is required.';
    if (!isValidPincode(currentAddress.pincode)) {
      errors.pincode = 'Enter a valid 6-digit pincode.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fill all required address fields.');
      return;
    }

    onNext();
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title={title}
        onBack={onBack}
        helpText={`Confirm ${isCoApp ? 'Co-Applicant' : 'Applicant'} permanent and current residential address details.`}
      />
      <StepProgressBar currentStep={1} />

      <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-4 flex-1">
          <div className="apk-card space-y-4">
            <div>
              <span className="apk-eyebrow">
                {isCoApp ? 'CO-APPLICANT RESIDENCE' : 'APPLICANT RESIDENCE'}
              </span>
              <h2 className="mt-0.5 apk-title">{title}</h2>
              <p className="mt-1 apk-subtitle">
                {isCoApp
                  ? 'Confirm Co-Applicant permanent and current residential address.'
                  : 'Confirm your permanent address and enter your current residential address.'}
              </p>
            </div>

            {/* Permanent Address */}
            <div>
              <label
                htmlFor={`${role}-perm-addr`}
                className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
              >
                {isCoApp ? 'Co-Applicant Permanent Address' : 'Applicant Permanent Address'}
              </label>
              <input
                id={`${role}-perm-addr`}
                type="text"
                readOnly
                placeholder="Auto-fetched from KYC"
                value={permanentAddress}
                className="apk-field bg-[#F1F5F9] text-[#334155]"
              />
            </div>

            {/* Checkboxes */}
            <div className="apk-callout-info space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameAsPermanent}
                  onChange={(e) => handleSameAsPermanent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#1D6CF2] shrink-0"
                />
                <span className="text-[12.5px] font-medium text-[#334155] leading-snug">
                  Current address is same as permanent address
                </span>
              </label>

              {isCoApp && (
                <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1.5 border-t border-[#DBEAFE]">
                  <input
                    type="checkbox"
                    checked={state.coApplicant.sameAsApplicantAddress}
                    onChange={(e) => handleSameAsApplicant(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#1D6CF2] shrink-0"
                  />
                  <span className="text-[12.5px] font-medium text-[#334155] leading-snug">
                    Same as Applicant&apos;s current address
                  </span>
                </label>
              )}
            </div>

            {/* Current Address Fields */}
            <div className="space-y-3.5">
              {ADDRESS_FIELDS.map((field, idx) => {
                const prevKey = idx > 0 ? ADDRESS_FIELDS[idx - 1].key : null;
                const isDisabled =
                  isLockedByCheckbox || (prevKey ? !currentAddress[prevKey].trim() : false);
                return (
                  <div key={field.key}>
                    <label
                      htmlFor={`${role}-addr-${field.key}`}
                      className="block text-[13px] font-semibold text-[#0F172A] mb-1.5"
                    >
                      {field.label} <span className="text-red-500">*</span>
                    </label>
                    <input
                      id={`${role}-addr-${field.key}`}
                      type="text"
                      autoComplete={field.autoComplete}
                      inputMode={field.key === 'pincode' ? 'numeric' : 'text'}
                      maxLength={field.key === 'pincode' ? 6 : 120}
                      readOnly={isLockedByCheckbox}
                      disabled={isDisabled}
                      placeholder={
                        !isLockedByCheckbox && isDisabled && prevKey
                          ? `Fill ${ADDRESS_FIELDS[idx - 1].label} first`
                          : undefined
                      }
                      aria-invalid={!!fieldErrors[field.key]}
                      value={currentAddress[field.key]}
                      onChange={(e) => {
                        if (isLockedByCheckbox) return;
                        clearError(field.key);
                        setCurrentAddress({
                          [field.key]:
                            field.key === 'pincode'
                              ? e.target.value.replace(/\D/g, '').slice(0, 6)
                              : e.target.value,
                        });
                      }}
                      className={`apk-field ${
                        isLockedByCheckbox
                          ? 'bg-[#F1F5F9] text-[#475467] cursor-not-allowed'
                          : 'bg-white'
                      }`}
                    />
                    {fieldErrors[field.key] && (
                      <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                        {fieldErrors[field.key]}
                      </p>
                    )}
                  </div>
                );
              })}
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
            disabled={
              !currentAddress.line1.trim() ||
              !currentAddress.line2.trim() ||
              !currentAddress.line3.trim() ||
              !currentAddress.city.trim() ||
              !isValidPincode(currentAddress.pincode)
            }
            className="apk-btn-primary"
          >
            Save &amp; Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
