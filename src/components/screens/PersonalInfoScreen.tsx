import React, { useState } from 'react';
import { Check, CheckCircle2, ChevronDown, GraduationCap } from 'lucide-react';
import { OnboardingState } from '../../types/onboarding';
import { AppHeader } from '../common/AppHeader';
import { StepProgressBar } from '../common/StepProgressBar';

interface PersonalInfoScreenProps {
  state: OnboardingState;
  onChange: (updater: (prev: OnboardingState) => OnboardingState) => void;
  onBack: () => void;
  onSubmit: () => void;
}

const TITLES: ('Mr.' | 'Mrs.' | 'Ms.' | 'Dr.')[] = ['Mr.', 'Mrs.', 'Ms.', 'Dr.'];
const GENDERS: ('Male' | 'Female' | 'Other')[] = ['Male', 'Female', 'Other'];

export const PersonalInfoScreen: React.FC<PersonalInfoScreenProps> = ({
  state,
  onChange,
  onBack,
  onSubmit,
}) => {
  const [error, setError] = useState('');

  const updateInfo = (patch: Partial<OnboardingState['personalInfo']>) => {
    setError('');
    onChange((prev) => ({
      ...prev,
      personalInfo: { ...prev.personalInfo, ...patch },
    }));
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personalInfo;
    if (!p.fatherName.trim() || !p.motherName.trim()) {
      setError("Please enter both Father's Name and Mother's Name.");
      return;
    }
    if (
      !p.occupationType ||
      !p.maritalStatus ||
      !p.annualIncome ||
      !p.employeeStatus ||
      !p.purposeOfLoan
    ) {
      setError('Please select Occupation Type and all profile dropdown fields.');
      return;
    }
    setError('');
    onSubmit();
  };

  return (
    <div className="apk-screen">
      <AppHeader
        title="Personal Information"
        onBack={onBack}
        helpText="Provide your personal, family, occupation, and income details for KYC and underwriting records."
      />
      <StepProgressBar currentStep={3} />

      <form onSubmit={handleFormSubmit} className="flex-1 flex flex-col" noValidate>
        <div className="p-4 space-y-3.5 flex-1">
          {/* Title / Prefix & Gender */}
          <div className="apk-card space-y-4">
            <fieldset>
              <legend className="apk-eyebrow mb-2.5">TITLE / PREFIX</legend>
              <div className="grid grid-cols-4 gap-2">
                {TITLES.map((title) => {
                  const active = state.personalInfo.title === title;
                  return (
                    <button
                      key={title}
                      type="button"
                      onClick={() => updateInfo({ title })}
                      className={`h-11 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer min-h-0 ${
                        active
                          ? 'bg-[#0A2E6E] text-white shadow-sm'
                          : 'bg-[#F7F9FC] border border-[#D9E2F1] text-[#0F172A] hover:bg-[#EEF4FF]'
                      }`}
                    >
                      {title}
                      {active && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="apk-eyebrow mb-2.5">GENDER</legend>
              <div className="grid grid-cols-3 gap-2">
                {GENDERS.map((g) => {
                  const active = state.personalInfo.gender === g;
                  return (
                    <label
                      key={g}
                      className={`h-11 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                        active
                          ? 'bg-[#F6FAFF] border-[#0A2E6E] text-[#0A2E6E]'
                          : 'bg-[#F7F9FC] border-[#D9E2F1] text-[#475467] hover:bg-[#EEF4FF]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="personalGender"
                        value={g}
                        checked={active}
                        onChange={() => updateInfo({ gender: g })}
                        className="sr-only"
                      />
                      <span
                        className={`w-3 h-3 rounded-full border flex items-center justify-center ${
                          active ? 'border-[#0A2E6E]' : 'border-slate-300'
                        }`}
                      >
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#0A2E6E]" />}
                      </span>
                      {g}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Parents' Information */}
          <div className="apk-card space-y-3">
            <h2 className="apk-eyebrow">PARENTS&apos; INFORMATION</h2>

            <div className="rounded-xl bg-[#F7F9FC] border border-[#D9E2F1] p-3 relative">
              <label
                htmlFor="father-name"
                className="block text-[10px] font-bold tracking-wider uppercase text-[#64759A] mb-1"
              >
                FATHER&apos;S NAME <span className="text-red-500">*</span>
              </label>
              <input
                id="father-name"
                type="text"
                placeholder="Enter father's full name"
                value={state.personalInfo.fatherName}
                onChange={(e) => updateInfo({ fatherName: e.target.value })}
                className="w-full bg-transparent text-sm font-bold text-[#0F172A] placeholder:text-slate-400 placeholder:font-normal border-0 p-0 focus:outline-none min-h-0"
              />
              {state.personalInfo.fatherName.trim().length > 2 && (
                <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] absolute right-3 top-3" />
              )}
            </div>

            <div
              className={`rounded-xl border border-[#D9E2F1] p-3 transition-colors ${
                state.personalInfo.fatherName.trim() ? 'bg-[#F7F9FC]' : 'bg-slate-100 opacity-75'
              }`}
            >
              <label
                htmlFor="mother-name"
                className="block text-[10px] font-bold tracking-wider uppercase text-[#64759A] mb-1"
              >
                MOTHER&apos;S NAME <span className="text-red-500">*</span>
              </label>
              <input
                id="mother-name"
                type="text"
                placeholder="Enter mother's full name"
                value={state.personalInfo.motherName}
                disabled={!state.personalInfo.fatherName.trim()}
                onChange={(e) => updateInfo({ motherName: e.target.value })}
                className="w-full bg-transparent text-sm font-semibold text-[#0F172A] placeholder:text-slate-400 border-0 p-0 focus:outline-none min-h-0 disabled:text-slate-400 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Occupation Type */}
          <div className="apk-card">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="occupation-type" className="apk-eyebrow">
                OCCUPATION TYPE
              </label>
              <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[10.5px] font-bold text-[#1D6CF2]">
                Required
              </span>
            </div>
            <div className="relative">
              <GraduationCap className="w-4 h-4 text-[#0A2E6E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="occupation-type"
                value={state.personalInfo.occupationType}
                disabled={!state.personalInfo.motherName.trim()}
                onChange={(e) => updateInfo({ occupationType: e.target.value })}
                className="apk-field pl-10 pr-9 font-semibold appearance-none"
              >
                <option value="">Select Occupation</option>
                <option value="Self-Employed Business">Self-Employed Business</option>
                <option value="Retail / Wholesale Trader">Retail / Wholesale Trader</option>
                <option value="Manufacturer">Manufacturer</option>
                <option value="Service Provider">Service Provider</option>
              </select>
              <ChevronDown className="w-4 h-4 text-[#64759A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Highest Qualification & Profile Dropdowns */}
          <div className="apk-card space-y-3">
            <p className="apk-eyebrow">ADDITIONAL DETAILS</p>

            {(
              [
                {
                  key: 'maritalStatus',
                  label: 'Marital Status',
                  options: ['Single', 'Married', 'Divorced', 'Widowed'],
                  prevFilled: Boolean(state.personalInfo.occupationType),
                },
                {
                  key: 'annualIncome',
                  label: 'Annual Income',
                  options: ['₹3L - ₹6L', '₹6L - ₹12L', '₹12L - ₹25L', 'Above ₹25L'],
                  prevFilled: Boolean(state.personalInfo.maritalStatus),
                },
                {
                  key: 'employeeStatus',
                  label: 'Employee Status',
                  options: ['Proprietor / Owner', 'Partner', 'Director', 'Self-Employed'],
                  prevFilled: Boolean(state.personalInfo.annualIncome),
                },
                {
                  key: 'purposeOfLoan',
                  label: 'Purpose of Loan',
                  options: [
                    'Working Capital',
                    'Inventory Purchase',
                    'Business Expansion',
                    'Machinery & Equipment',
                  ],
                  prevFilled: Boolean(state.personalInfo.employeeStatus),
                },
              ] as const
            ).map((item) => (
              <div className="relative" key={item.key}>
                <label htmlFor={`info-${item.key}`} className="sr-only">
                  {item.label}
                </label>
                <select
                  id={`info-${item.key}`}
                  value={state.personalInfo[item.key]}
                  disabled={!item.prevFilled}
                  onChange={(e) => updateInfo({ [item.key]: e.target.value })}
                  className="apk-field pl-3.5 pr-9 appearance-none"
                >
                  <option value="">{item.label}</option>
                  {item.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#64759A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            ))}
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}
        </div>

        <div className="apk-cta-dock">
          <button
            type="submit"
            disabled={!state.personalInfo.purposeOfLoan}
            className="apk-btn-primary"
          >
            Submit
          </button>
        </div>
      </form>
    </div>
  );
};
