import React, { createContext, useContext } from 'react';
import { UserRole } from '../types/onboarding';

export interface UserMenuContextValue {
  isAuthenticated: boolean;
  userName?: string | null;
  userMobile?: string | null;
  applicationId?: string | null;
  userRole?: UserRole | null;
  roleLabel?: string;
  onLoginClick?: () => void;
  onLogout?: () => void;
  onResetApp?: () => void;
}

const UserMenuContext = createContext<UserMenuContextValue | null>(null);

export const UserMenuProvider: React.FC<{
  value: UserMenuContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <UserMenuContext.Provider value={value}>{children}</UserMenuContext.Provider>
);

export const useUserMenu = (): UserMenuContextValue | null => useContext(UserMenuContext);
