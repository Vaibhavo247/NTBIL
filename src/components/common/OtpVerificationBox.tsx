import React, { useEffect, useId, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

interface OtpVerificationBoxProps {
  promptText: string;
  otp: string;
  verified: boolean;
  verifying?: boolean;
  error?: string;
  sandboxOtp?: string;
  changeLabel: string;
  onChangeOtp: (nextOtp: string) => void;
  onChangeTarget: () => void;
  onResend?: () => void;
}

export const OtpVerificationBox: React.FC<OtpVerificationBoxProps> = ({
  promptText,
  otp,
  verified,
  verifying = false,
  error,
  sandboxOtp,
  changeLabel,
  onChangeOtp,
  onChangeTarget,
  onResend,
}) => {
  const inputId = useId();
  const [secondsLeft, setSecondsLeft] = useState(24);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0 || verified) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, verified]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 6);
    onChangeOtp(cleaned);
  };

  const handleResend = () => {
    setSecondsLeft(24);
    onResend?.();
  };

  const digits = Array.from({ length: 6 }, (_, i) => otp[i] ?? '');

  return (
    <div className="mt-3 rounded-2xl bg-[#F6FAFF] border border-[#DBEAFE] p-3.5">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <label htmlFor={inputId} className="text-[11.5px] font-semibold text-[#475467]">
          {promptText}
        </label>
        {secondsLeft > 0 ? (
          <span className="text-[11px] font-bold text-[#1D6CF2] tabular-nums shrink-0">
            Resend in 0:{String(secondsLeft).padStart(2, '0')}s
          </span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            className="text-[11px] font-bold text-[#1D6CF2] hover:underline shrink-0 cursor-pointer min-h-0"
          >
            Resend OTP
          </button>
        )}
      </div>

      {sandboxOtp && !verified && (
        <div className="mb-2.5 flex items-center justify-between text-[11px] bg-white border border-[#DBEAFE] rounded-xl px-3 py-1.5 text-[#475467]">
          <span>OTP sent to your registered contact</span>
          <button
            type="button"
            onClick={() => onChangeOtp(sandboxOtp)}
            className="text-[#1D6CF2] font-bold hover:underline cursor-pointer min-h-0"
          >
            Auto-fill OTP
          </button>
        </div>
      )}

      {/* Single accessible encrypted numeric input overlaid on 6 visual boxes */}
      <div className="relative">
        <input
          id={inputId}
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          onChange={handleInput}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label={promptText}
          className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
        />
        <div className="grid grid-cols-6 gap-2" aria-hidden="true">
          {digits.map((digit, idx) => {
            const isCurrent = focused && (idx === otp.length || (otp.length === 6 && idx === 5));
            return (
              <div
                key={idx}
                className={`h-11 rounded-xl flex items-center justify-center text-[15px] font-bold tabular-nums transition-all ${
                  error
                    ? 'bg-white border-[1.5px] border-red-400 text-red-700'
                    : verified
                      ? 'bg-[#EAF7EC] border-[1.5px] border-[#0D8A4E]/45 text-[#0D8A4E]'
                      : isCurrent
                        ? 'bg-white border-2 border-[#1D6CF2] ring-2 ring-[#1D6CF2]/15 text-[#0F172A]'
                        : digit
                          ? 'bg-white border-[1.5px] border-[#0A2E6E] text-[#0F172A]'
                          : 'bg-white border border-[#D9E2F1] text-slate-400'
                }`}
              >
                {digit ? <span className="w-2.5 h-2.5 rounded-full bg-current" /> : ''}
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-1.5 text-[11px] font-medium text-red-600">
          {error}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={onChangeTarget}
          className="text-[11px] font-medium text-slate-600 underline hover:text-slate-900 cursor-pointer min-h-0"
        >
          {changeLabel}
        </button>

        {verifying ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D6CF2]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Verifying...
          </span>
        ) : verified ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D8A4E]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            OTP Verified
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">Enter 6-digit code</span>
        )}
      </div>
    </div>
  );
};
