import React from 'react';
import { Check } from 'lucide-react';

const STEPS = [
  { num: 1, label: 'KYC' },
  { num: 2, label: 'Business' },
  { num: 3, label: 'Loan' },
  { num: 4, label: 'Bank' },
  { num: 5, label: 'Review' },
];

interface StepProgressBarProps {
  currentStep: number; // 1..5
  onStepClick?: (step: number) => void;
}

export const StepProgressBar: React.FC<StepProgressBarProps> = ({ currentStep, onStepClick }) => {
  return (
    <nav
      aria-label="Onboarding progress"
      className="bg-white border-b border-[#D9E2F1] px-2.5 py-2.5"
    >
      <div className="grid grid-cols-5 items-start">
        {STEPS.map((step, idx) => {
          const isCompleted = step.num < currentStep;
          const isActive = step.num === currentStep;
          const isFirst = idx === 0;
          const isLast = idx === STEPS.length - 1;

          return (
            <div
              key={step.num}
              className="relative flex flex-col items-center min-w-0"
              aria-current={isActive ? 'step' : undefined}
            >
              {!isFirst && (
                <div
                  aria-hidden="true"
                  className={`absolute left-0 right-1/2 top-[12px] h-[3px] rounded-l-full ${
                    step.num <= currentStep ? 'bg-[#0A2E6E]' : 'bg-[#E2E8F0]'
                  }`}
                />
              )}
              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`absolute left-1/2 right-0 top-[12px] h-[3px] rounded-r-full ${
                    isCompleted ? 'bg-[#0A2E6E]' : 'bg-[#E2E8F0]'
                  }`}
                />
              )}

              <button
                type="button"
                onClick={() => onStepClick?.(step.num)}
                className="relative z-10 flex flex-col items-center w-full group cursor-pointer bg-transparent border-0 p-0 min-h-0"
              >
                <div
                  className={`w-[26px] h-[26px] rounded-full border-2 border-white flex items-center justify-center text-[11px] font-bold transition-colors shadow-xs ${
                    isCompleted
                      ? 'bg-[#0D8A4E] text-white'
                      : isActive
                        ? 'bg-[#0A2E6E] text-white'
                        : 'bg-[#F1F5F9] text-[#64759A]'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : step.num}
                </div>
                <span
                  className={`mt-1 text-[10px] leading-tight text-center px-1.5 py-0.5 rounded-full whitespace-nowrap max-w-full truncate ${
                    isActive
                      ? 'bg-[#EEF4FF] text-[#0A2E6E] font-bold'
                      : isCompleted
                        ? 'text-[#0F172A] font-semibold'
                        : 'text-[#64759A] font-medium'
                  }`}
                >
                  {step.label}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
