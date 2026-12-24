import React, { useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import { api } from '../../api/client';
import { AuthSession } from '../../types/onboarding';
import { SuryodayLogo } from '../common/SuryodayLogo';
import { UserMenuButton } from '../common/UserMenuButton';

interface LoginLandingScreenProps {
  isAuthenticated: boolean;
  userName?: string;
  userMobile?: string;
  session?: AuthSession | null;
  onLogin: (session: AuthSession) => void;
  onLogout: () => void;
}

export const LoginLandingScreen: React.FC<LoginLandingScreenProps> = ({
  isAuthenticated,
  userName,
  userMobile,
  session,
  onLogin,
  onLogout,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const usernameInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Please enter both username and password.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login(cleanUser, password);
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 relative"
      style={{
        background:
          'linear-gradient(172deg, #EC8C74 0%, #B8618E 36%, #5E3DA8 72%, #2B1A9B 100%)',
      }}
    >
      <div className="w-full max-w-[440px] min-h-[calc(100dvh-2rem)] sm:min-h-[800px] sm:rounded-3xl flex flex-col justify-between px-6 py-5 relative overflow-hidden sm:shadow-[0_24px_65px_rgba(12,8,55,0.4)] sm:border sm:border-white/20">
        {/* Top Row with Right-Top Corner User Icon */}
        <header className="flex items-center justify-between z-10">
          <div className="w-8" />
          <div className="flex items-center justify-end">
            <UserMenuButton
              isAuthenticated={isAuthenticated}
              userName={session?.displayName || userName}
              userMobile={userMobile}
              userRole={session?.role}
              roleLabel={session?.roleLabel || 'NTBIL Express Loan'}
              onLoginClick={() => usernameInputRef.current?.focus()}
              onLogout={onLogout}
            />
          </div>
        </header>

        {/* Centered White Login Card */}
        <main className="my-auto py-6 flex items-center justify-center z-10">
          <section
            aria-label="Login card"
            className="w-full max-w-[360px] rounded-[28px] bg-white px-6 py-9 text-center shadow-[0_24px_60px_rgba(18,16,66,0.34)] relative overflow-hidden"
          >
            {/* Top-right soft lavender wave matching Suryoday design */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 130"
              className="w-36 h-24 absolute -top-2 -right-3 pointer-events-none"
              fill="none"
            >
              <path
                d="M25 0C55 38 115 44 180 85V0H25Z"
                fill="#EFEBFD"
                opacity="0.85"
              />
            </svg>

            {/* Bottom-left soft lavender wave */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 130"
              className="w-44 h-24 absolute -bottom-2 -left-4 pointer-events-none"
              fill="none"
            >
              <path
                d="M0 130H210C165 88 95 72 0 18V130Z"
                fill="#EFEBFD"
                opacity="0.9"
              />
            </svg>

            <div className="relative z-10 flex flex-col items-center">
              <div className="mb-5">
                <SuryodayLogo />
              </div>

              <span className="mb-2.5 px-3 py-1 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#131B70]">
                NTBIL Portal
              </span>

              <h1 className="text-[24px] font-extrabold text-[#131B70] tracking-tight leading-8">
                Welcome Back
              </h1>
              <p className="mt-1 text-[13px] text-[#64759A] leading-5">
                Sign in with your portal username and password
              </p>

              <form onSubmit={handleSubmit} className="mt-5 w-full space-y-3 text-left" noValidate>
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#475467] mb-1"
                  >
                    User Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#64759A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={usernameInputRef}
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => {
                        setError('');
                        setUsername(e.target.value);
                      }}
                      placeholder="Enter username"
                      className="apk-field !pl-10 !h-11 bg-white text-[13px]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#475467] mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64759A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setError('');
                        setPassword(e.target.value);
                      }}
                      placeholder="Enter password"
                      className="apk-field !pl-10 !pr-10 !h-11 bg-white text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="w-8 h-8 rounded-full hover:bg-slate-100 text-[#64759A] flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer min-h-0"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="text-[11.5px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 w-full min-h-12 py-3 px-6 rounded-2xl bg-[#FF6B00] hover:bg-[#E85D00] disabled:opacity-70 active:scale-[0.99] text-white text-sm font-extrabold tracking-wider uppercase inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(255,107,0,0.35)] transition-all cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'SIGNING IN...' : 'LOGIN'}</span>
                  {!submitting && <ArrowRight className="w-4 h-4 stroke-[2.5]" />}
                </button>
              </form>
            </div>
          </section>
        </main>

        {/* Version Footer */}
        <footer className="text-center pb-2 z-10 flex justify-center">
          <span className="px-3 py-1 rounded-full bg-white/[0.16] border border-white/25 text-[11px] font-semibold text-white/90 tracking-wide tabular-nums">
            v1.0.1
          </span>
        </footer>
      </div>
    </div>
  );
};
