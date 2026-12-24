import React, { useState } from 'react';
import { ChevronLeft, HelpCircle, X } from 'lucide-react';
import { useUserMenu } from '../../context/UserMenuContext';
import { UserMenuButton } from './UserMenuButton';

interface AppHeaderProps {
  title: string;
  onBack?: () => void;
  showHelp?: boolean;
  helpText?: string;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  onBack,
  showHelp = true,
  helpText = 'Need help with your NTBIL Loan application? Call Suryoday Bank Customer Care at 1800 266 7711 or keep your PAN and Aadhaar details handy.',
}) => {
  const [helpOpen, setHelpOpen] = useState(false);
  const userMenu = useUserMenu();

  return (
    <>
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#D9E2F1] shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <div className="h-[52px] px-3.5 flex items-center justify-between gap-2">
          <div className="w-[72px] shrink-0 flex items-center justify-start">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Go back"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-[#D9E2F1] bg-[#F7F9FC] text-[#0F172A] hover:bg-[#EEF4FF] hover:border-[#C8D8FA] transition-colors cursor-pointer min-h-0"
              >
                <ChevronLeft className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>

          <h1 className="flex-1 text-[15px] font-bold text-[#0F172A] tracking-tight text-center truncate px-1">
            {title}
          </h1>

          <div className="w-[72px] shrink-0 flex items-center justify-end gap-1.5">
            {showHelp && (
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Help and support"
                className="w-[34px] h-[34px] inline-flex items-center justify-center rounded-full border border-[#D5E4FF] bg-[#EEF4FF] text-[#0A2E6E] hover:bg-blue-100 transition-colors cursor-pointer min-h-0"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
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
      </header>

      {helpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-dialog-title"
        >
          <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-[#D9E2F1]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between mb-2">
              <h2 id="help-dialog-title" className="text-[16px] font-bold text-[#0F172A]">
                Application Assistance
              </h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close help dialog"
                className="w-8 h-8 rounded-full bg-slate-100 inline-flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer min-h-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[#475467] leading-5 mb-4">{helpText}</p>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="apk-btn-primary"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
