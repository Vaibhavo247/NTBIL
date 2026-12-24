import React, { useEffect, useRef, useState } from 'react';
import { FileText, LayoutDashboard, LogIn, LogOut, RotateCcw, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUserMenu } from '../../context/UserMenuContext';
import { UserRole, canAccessExecutiveDashboard } from '../../types/onboarding';

interface UserMenuButtonProps {
  isAuthenticated: boolean;
  userName?: string;
  userMobile?: string;
  userRole?: UserRole | null;
  roleLabel?: string;
  variant?: 'gradient' | 'light';
  size?: 'sm' | 'md';
  onLoginClick?: () => void;
  onLogout?: () => void;
  onResetApp?: () => void;
}

export const UserMenuButton: React.FC<UserMenuButtonProps> = ({
  isAuthenticated,
  userName,
  userMobile,
  userRole,
  roleLabel = 'Borrower Portal',
  variant = 'gradient',
  size = 'md',
  onLoginClick,
  onLogout,
  onResetApp,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const userMenuCtx = useUserMenu();
  const effectiveRole = userRole ?? userMenuCtx?.userRole;
  const showExecutiveDashboard = isAuthenticated && canAccessExecutiveDashboard(effectiveRole);

  const displayName = userName?.trim() || (isAuthenticated ? 'Suryoday Customer' : 'Guest User');
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')
      );
      if (items.length === 0) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="User account menu"
        onClick={() => setOpen((v) => !v)}
        className={`${size === 'sm' ? 'w-[34px] h-[34px]' : 'w-[38px] h-[38px]'} rounded-full flex items-center justify-center shadow-xs transition-colors cursor-pointer min-h-0 ${
          variant === 'light'
            ? 'bg-[#EEF4FF] hover:bg-blue-100 border border-[#D5E4FF] text-[#131B70]'
            : 'bg-white/[0.16] hover:bg-white/25 border border-white/30 text-white'
        }`}
      >
        {isAuthenticated && initials ? (
          <span className={`${size === 'sm' ? 'text-[10.5px]' : 'text-[11.5px]'} font-bold tracking-tight`}>
            {initials}
          </span>
        ) : (
          <User className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="User account options"
          className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#D9E2F1] shadow-[0_12px_32px_rgba(15,23,42,0.14)] py-2 z-50 text-left"
        >
          <div className="px-3.5 py-2.5 border-b border-[#EEF2F8]">
            <p className="text-xs font-bold text-[#131B70] truncate">{displayName}</p>
            <p className="text-[11px] text-[#64759A] mt-0.5 truncate">
              {userMobile ? `+91 ${userMobile}` : roleLabel}
            </p>
          </div>

          <div className="py-1">
            {!isAuthenticated && onLoginClick && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLoginClick();
                }}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#FF6B00]" />
                Login to Portal
              </button>
            )}

            {isAuthenticated && (
              <>
                {showExecutiveDashboard && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      navigate('/dashboard');
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#0A2E6E]" />
                    Executive Dashboard
                  </button>
                )}
                {effectiveRole !== 'CBO' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      navigate('/applications');
                    }}
                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#FF6B00]" />
                    My Applications
                  </button>
                )}
              </>
            )}

            {effectiveRole !== 'AO' &&
              effectiveRole !== 'BM' &&
              effectiveRole !== 'RO' &&
              effectiveRole !== 'CBO' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    navigate('/underwriter');
                  }}
                  className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#131B70]" />
                  RO / Underwriter Desk
                </button>
              )}

            {isAuthenticated &&
              onResetApp &&
              effectiveRole !== 'AO' &&
              effectiveRole !== 'BM' &&
              effectiveRole !== 'CBO' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onResetApp();
                  }}
                  className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  Start New Application
                </button>
              )}

            {isAuthenticated && onLogout && (
              <>
                <hr className="my-1 border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
