import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  Filter,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import {
  ApplicationStatusCounts,
  ApplicationSummary,
  ScreenId,
  UserRole,
  canAccessExecutiveDashboard,
  getStageLabel,
} from '../../types/onboarding';
import { SuryodayLogo } from '../common/SuryodayLogo';
import { UserMenuButton } from '../common/UserMenuButton';
import { formatINR } from '../../utils/loanCalculator';

interface ApplicationsDashboardScreenProps {
  isAuthenticated: boolean;
  userName?: string;
  userMobile?: string;
  userRole?: UserRole | null;
  roleLabel?: string;
  onLogin: () => void;
  onLogout: () => void;
  onStartNew: () => void;
  onSelectApplication: (app: ApplicationSummary, targetStep: ScreenId) => void;
}

type StatusFilter =
  | 'ALL'
  | 'DRAFT'
  | 'IN_PROGRESS'
  | 'PRE_APPROVED'
  | 'PENDING_AOCPV'
  | 'PENDING_BM'
  | 'UNDER_CREDIT_REVIEW'
  | 'DISBURSED'
  | 'ACTION_NEEDED'
  | 'REJECTED';

type DateRangeFilter = 'all' | 'today' | '7d' | '30d' | 'custom';

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'IN_PROGRESS', label: 'Returned / In Progress' },
  { id: 'PRE_APPROVED', label: 'Pre-Approved' },
  { id: 'PENDING_AOCPV', label: 'Pending AOCPV' },
  { id: 'PENDING_BM', label: 'Pending BM' },
  { id: 'UNDER_CREDIT_REVIEW', label: 'Under Review' },
  { id: 'DISBURSED', label: 'Disbursed' },
  { id: 'ACTION_NEEDED', label: 'Action Needed' },
  { id: 'REJECTED', label: 'Rejected' },
];

const DATE_OPTIONS: Array<{ id: DateRangeFilter; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom' },
];

const STATUS_BADGE_MAP: Record<string, { label: string; badgeClass: string; icon: React.ReactNode }> = {
  DRAFT: {
    label: 'Draft',
    badgeClass: 'bg-[#EEF4FF] text-[#1D6CF2] border-[#D5E4FF]',
    icon: <Clock className="w-3 h-3" />,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: <Clock className="w-3 h-3" />,
  },
  PRE_APPROVED: {
    label: 'Pre-Approved',
    badgeClass: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]',
    icon: <Sparkles className="w-3 h-3" />,
  },
  PENDING_AOCPV: {
    label: 'Pending AO (AOCPV)',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: <Clock className="w-3 h-3" />,
  },
  PENDING_BM: {
    label: 'Pending BM Review',
    badgeClass: 'bg-[#EEF4FF] text-[#131B70] border-[#BFD3EE]',
    icon: <Clock className="w-3 h-3" />,
  },
  UNDER_CREDIT_REVIEW: {
    label: 'Under Review',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: <Clock className="w-3 h-3" />,
  },
  DISBURSED: {
    label: 'Disbursed',
    badgeClass: 'bg-[#EAF7EC] text-[#0D8A4E] border-[#B8F0CB]',
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    icon: <XCircle className="w-3 h-3" />,
  },
};

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const VALID_STATUSES = new Set<StatusFilter>([
  'ALL',
  'DRAFT',
  'PRE_APPROVED',
  'PENDING_AOCPV',
  'PENDING_BM',
  'UNDER_CREDIT_REVIEW',
  'DISBURSED',
  'ACTION_NEEDED',
  'REJECTED',
]);

export const ApplicationsDashboardScreen: React.FC<ApplicationsDashboardScreenProps> = ({
  isAuthenticated,
  userName,
  userMobile,
  userRole,
  roleLabel,
  onLogin,
  onLogout,
  onStartNew,
  onSelectApplication,
}) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStatusParam = String(searchParams.get('status') || '').toUpperCase() as StatusFilter;

  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [counts, setCounts] = useState<ApplicationStatusCounts>({
    ALL: 0,
    DRAFT: 0,
    PRE_APPROVED: 0,
    PENDING_AOCPV: 0,
    PENDING_BM: 0,
    UNDER_CREDIT_REVIEW: 0,
    DISBURSED: 0,
    REJECTED: 0,
    ACTION_NEEDED: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAoRole = userRole === 'AO';
  const isBmRole = userRole === 'BM';
  const isRoRole = userRole === 'RO';
  const isRoleQueueOnly = isAoRole;
  const submittedAocpvId = searchParams.get('submittedAocpv') || '';
  const completedAocpvId = searchParams.get('completedAocpv') || '';
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const defaultStatusForRole: StatusFilter = isAoRole
    ? 'PENDING_AOCPV'
    : isBmRole
      ? 'PENDING_BM'
      : 'ALL';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    !isRoleQueueOnly && VALID_STATUSES.has(initialStatusParam)
      ? initialStatusParam
      : defaultStatusForRole
  );
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [showDateFilters, setShowDateFilters] = useState(false);

  useEffect(() => {
    if (isAoRole) {
      setStatusFilter('PENDING_AOCPV');
      return;
    }
    const paramStatus = String(searchParams.get('status') || '').toUpperCase() as StatusFilter;
    if (paramStatus && VALID_STATUSES.has(paramStatus)) {
      setStatusFilter(paramStatus);
    }
  }, [searchParams, isAoRole]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const effectiveStatus = isAoRole ? 'PENDING_AOCPV' : statusFilter;
      const res = await api.listApplications({
        q: debouncedQuery,
        status: effectiveStatus,
        role: userRole || undefined,
        dateRange,
        fromDate: dateRange === 'custom' ? fromDate : '',
        toDate: dateRange === 'custom' ? toDate : '',
        sort: sortOrder,
      });
      setApplications(res.applications);
      setCounts(res.countsByStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch application list');
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQuery,
    isAoRole,
    isBmRole,
    statusFilter,
    userRole,
    dateRange,
    fromDate,
    toDate,
    sortOrder,
  ]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    (!isRoleQueueOnly && statusFilter !== 'ALL') ||
    dateRange !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const clearAllFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setStatusFilter(defaultStatusForRole);
    setDateRange('all');
    setFromDate('');
    setToDate('');
  };

  const resolveTargetStep = (app: ApplicationSummary): ScreenId => {
    if (app.stageNotice && app.status !== 'DISBURSED' && app.status !== 'REJECTED') {
      return app.stageNotice.targetStep;
    }
    if (app.status === 'PENDING_BM') return 'bm-review';
    if (app.status === 'DISBURSED') return 'loan-disbursed';
    if (app.status === 'UNDER_CREDIT_REVIEW') return 'application-review';
    if (app.currentStep === 'more-business-images') return 'select-loan-amount';
    return (app.currentStep as ScreenId) || 'applicant-kyc';
  };

  const resolveActionLabel = (app: ApplicationSummary): string => {
    if (app.stageNotice && app.status !== 'DISBURSED' && app.status !== 'REJECTED') {
      return 'Fix Returned Stage';
    }
    if (app.status === 'PENDING_AOCPV') {
      return userRole === 'AO' ? 'Perform AOCPV' : 'View AOCPV Status';
    }
    if (app.status === 'PENDING_BM') {
      return userRole === 'BM' ? 'Review & Decide (BM)' : 'View BM Approval Status';
    }
    if (app.status === 'PRE_APPROVED' && userRole === 'BM') {
      return 'Resume Bank & eSign';
    }
    if (app.status === 'DISBURSED' || app.status === 'UNDER_CREDIT_REVIEW') {
      return 'Track Application Status';
    }
    return 'Continue Application';
  };

  return (
    <div className="min-h-screen flex flex-col items-center py-0 sm:py-6 px-0 sm:px-4 overflow-x-clip bg-[#F7F9FC] sm:bg-[linear-gradient(172deg,#EC8C74_0%,#B8618E_36%,#5E3DA8_72%,#2B1A9B_100%)]">
      <main className="w-full sm:max-w-[440px] min-h-dvh sm:min-h-[800px] sm:max-h-[860px] sm:rounded-3xl bg-[#F7F9FC] sm:shadow-[0_24px_60px_rgba(12,8,55,0.36)] sm:border sm:border-white/25 overflow-x-clip sm:overflow-y-auto flex flex-col relative">
        {/* Suryoday Gradient Top Header */}
        <header
          className="px-4 pt-3.5 pb-5 text-white shrink-0 relative"
          style={{
            background: 'linear-gradient(110deg, #E88673 0%, #9E5593 52%, #34219F 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2 min-w-0">
              {canAccessExecutiveDashboard(userRole) && (
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  aria-label="Back to Executive Dashboard"
                  className="w-[34px] h-[34px] rounded-full bg-white/[0.16] hover:bg-white/25 border border-white/30 flex items-center justify-center text-white cursor-pointer min-h-0 transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <SuryodayLogo compact inverted />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchApplications}
                aria-label="Refresh applications"
                className="w-[34px] h-[34px] rounded-full bg-white/[0.16] hover:bg-white/25 border border-white/30 flex items-center justify-center text-white cursor-pointer min-h-0 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <UserMenuButton
                isAuthenticated={isAuthenticated}
                userName={userName}
                userMobile={userMobile}
                userRole={userRole}
                roleLabel={roleLabel || 'NTBIL Portal'}
                onLoginClick={onLogin}
                onLogout={onLogout}
                onResetApp={isRoleQueueOnly ? undefined : onStartNew}
              />
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[1.1px] text-white/80">
                NTBVIL Portal
              </p>
              <h1 className="text-[20px] font-extrabold text-white tracking-tight leading-7 mt-0.5">
                My Applications
              </h1>
              <p className="text-[12px] text-white/85 mt-0.5">
                {isAoRole
                  ? 'Applications pending for AOCPV field verification'
                  : isBmRole
                    ? 'Applications pending for Branch Manager (BM) approval'
                    : isRoRole
                      ? 'Applications in origination prior to AOCPV submission'
                      : 'Search, track and continue loan applications'}
              </p>
            </div>
            <div className="px-2.5 py-1 rounded-full bg-white/[0.18] border border-white/25 text-[11px] font-bold text-white tabular-nums shrink-0">
              {counts.ALL} Total
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="px-4 py-4 flex-1 flex flex-col gap-3.5">
          {submittedAocpvId && (
            <div
              role="status"
              className="rounded-2xl border border-[#B8F0CB] bg-[#EAF7EC] px-3.5 py-3 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A]">
                  RO Journey Complete &bull; {submittedAocpvId}
                </p>
                <p className="text-[11px] text-[#0D8A4E] mt-0.5 leading-relaxed">
                  File handed off to AOCPV (AO). It is no longer accessible from the RO desk.
                </p>
              </div>
            </div>
          )}

          {completedAocpvId && (
            <div
              role="status"
              className="rounded-2xl border border-[#B8F0CB] bg-[#EAF7EC] px-3.5 py-3 flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#0D8A4E] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A]">
                  AOCPV Complete &bull; {completedAocpvId}
                </p>
                <p className="text-[11px] text-[#0D8A4E] mt-0.5 leading-relaxed">
                  Moved to Branch Manager (BM) queue. This file is no longer accessible from the AO desk.
                </p>
              </div>
            </div>
          )}

          {/* Quick Start CTA Card (not available for AO or BM) */}
          {!isRoleQueueOnly && (
            <div className="apk-card-compact flex items-center justify-between gap-3 border-[#FCD9BD] bg-gradient-to-r from-[#FFF7F0] to-white">
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-[#131B70]">
                  Start a Loan Application
                </p>
                <p className="text-[11px] text-[#5B6B82] mt-0.5 truncate">
                  Fresh NTBIL onboarding
                </p>
              </div>
              <button
                type="button"
                onClick={onStartNew}
                className="px-3.5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] active:scale-[0.99] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_6px_16px_rgba(255,107,0,0.28)] cursor-pointer min-h-10 shrink-0 transition-all"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                New Loan
              </button>
            </div>
          )}

          {/* Search & Filters Card */}
          <section aria-label="Search and filter applications" className="apk-card !p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64759A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by Application ID / Mobile No"
                aria-label="Search by Application ID or Mobile Number"
                className="apk-field !pl-10 !pr-9 !h-11 text-[13px]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-full hover:bg-slate-100 text-[#64759A] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer min-h-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Horizontal Status Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {(isAoRole
                ? STATUS_TABS.filter((tab) => tab.id === 'PENDING_AOCPV')
                : isBmRole
                  ? STATUS_TABS.filter(
                      (tab) =>
                        tab.id === 'PENDING_BM' ||
                        tab.id === 'PRE_APPROVED' ||
                        tab.id === 'DISBURSED' ||
                        tab.id === 'REJECTED' ||
                        tab.id === 'ALL'
                    )
                  : isRoRole
                    ? STATUS_TABS.filter(
                        (tab) =>
                          tab.id === 'ALL' ||
                          tab.id === 'DRAFT' ||
                          tab.id === 'IN_PROGRESS' ||
                          tab.id === 'PRE_APPROVED' ||
                          tab.id === 'ACTION_NEEDED'
                      )
                    : STATUS_TABS
              ).map((tab) => {
                const active = statusFilter === tab.id;
                const count = counts[tab.id] ?? 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold border inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-8 transition-colors ${
                      active
                        ? 'bg-[#0A2E6E] border-[#0A2E6E] text-white shadow-xs'
                        : 'bg-[#F7F9FC] border-[#DEE7F6] text-[#3D4E68] hover:border-[#BFD3EE]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#EEF4FF] text-[#131B70]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Date Filter & Sort Controls */}
            <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-[#EEF2F8]">
              <button
                type="button"
                onClick={() => setShowDateFilters((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-8 transition-colors ${
                  showDateFilters || dateRange !== 'all'
                    ? 'bg-[#EEF4FF] text-[#0A2E6E]'
                    : 'text-[#5B6B82] hover:bg-[#F7F9FC]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {dateRange === 'all'
                    ? 'Filter By Date'
                    : DATE_OPTIONS.find((d) => d.id === dateRange)?.label}
                </span>
                <Filter className="w-3 h-3 opacity-75" />
              </button>

              <button
                type="button"
                onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
                className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold text-[#3D4E68] hover:bg-[#F7F9FC] inline-flex items-center gap-1.5 cursor-pointer min-h-8"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#1D6CF2]" />
                <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
              </button>
            </div>

            {showDateFilters && (
              <div className="pt-2 border-t border-[#EEF2F8] space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {DATE_OPTIONS.map((opt) => {
                    const active = dateRange === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDateRange(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer min-h-7 transition-colors ${
                          active
                            ? 'bg-[#EEF4FF] border-[#1D6CF2] text-[#0A2E6E]'
                            : 'bg-white border-[#D9E2F1] text-[#5B6B82] hover:bg-[#F7F9FC]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {dateRange === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="filter-from-date"
                        className="block text-[10px] font-bold uppercase tracking-wider text-[#5B6B82] mb-1"
                      >
                        From Date
                      </label>
                      <input
                        id="filter-from-date"
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="apk-field !h-9 !px-2.5 text-[11.5px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="filter-to-date"
                        className="block text-[10px] font-bold uppercase tracking-wider text-[#5B6B82] mb-1"
                      >
                        To Date
                      </label>
                      <input
                        id="filter-to-date"
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="apk-field !h-9 !px-2.5 text-[11.5px]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {error}
            </div>
          )}

          {/* Application List */}
          {loading ? (
            <div className="apk-card flex flex-col items-center justify-center py-10 text-center">
              <Loader2 className="w-6 h-6 text-[#0A2E6E] animate-spin mb-2" />
              <p className="text-xs font-semibold text-[#5B6B82]">Loading your applications...</p>
            </div>
          ) : applications.length === 0 ? (
            <div className="apk-card flex flex-col items-center justify-center py-10 px-5 text-center">
              <div className="apk-icon-circle w-12 h-12 mb-3">
                <FileText className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-extrabold text-[#0F172A]">
                {hasActiveFilters
                  ? 'No applications found for current filters.'
                  : isAoRole
                    ? 'No applications pending for AOCPV'
                    : isBmRole
                      ? 'No applications pending for BM approval'
                      : 'No loan applications yet'}
              </p>
              <p className="mt-1 text-[12px] text-[#5B6B82] max-w-[260px] leading-relaxed">
                {hasActiveFilters
                  ? 'Try another application ID, mobile number, status, or date range.'
                  : isAoRole
                    ? 'Cases submitted by RO for AOCPV field verification will appear here.'
                    : isBmRole
                      ? 'Cases approved by AO for Branch Manager review will appear here.'
                      : "Let's start your NTBIL loan application in just a few minutes."}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-4 py-2 rounded-xl border border-[#D9E2F1] bg-white hover:bg-[#F7F9FC] text-[#3D4E68] text-xs font-bold cursor-pointer min-h-10"
                  >
                    Clear Filters
                  </button>
                )}
                {!isRoleQueueOnly && (
                  <button
                    type="button"
                    onClick={onStartNew}
                    className="px-4 py-2 rounded-xl bg-[#0A2E6E] hover:bg-[#082458] text-white text-xs font-bold cursor-pointer min-h-10"
                  >
                    Start New Application
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 pb-4">
              {applications.map((app) => {
                const isReturned =
                  Boolean(app.stageNotice) &&
                  app.status !== 'DISBURSED' &&
                  app.status !== 'REJECTED';
                const statusMeta = STATUS_BADGE_MAP[app.status] || STATUS_BADGE_MAP.DRAFT;
                const displayAmount = app.loanAmount || app.approvedLimit || 0;
                const targetStep = resolveTargetStep(app);

                return (
                  <article
                    key={app.id}
                    className="apk-card-compact hover:border-[#BFD3EE] transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[13px] font-extrabold text-[#0A2E6E] truncate">
                          {app.id}
                        </p>
                        <p className="text-[13px] font-bold text-[#0F172A] mt-0.5 truncate">
                          {app.applicantName || 'Applicant Onboarding'}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 ${
                          isReturned
                            ? 'bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]'
                            : statusMeta.badgeClass
                        }`}
                      >
                        {isReturned ? <AlertTriangle className="w-3 h-3" /> : statusMeta.icon}
                        {isReturned ? 'Action Needed' : statusMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#5B6B82]">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Phone className="w-3 h-3 text-[#1D6CF2]" />
                        +91 {app.mobile}
                      </span>
                      {app.panNumber && (
                        <span className="font-mono text-[11px] font-semibold text-[#3D4E68]">
                          PAN: {app.panNumber}
                        </span>
                      )}
                    </div>

                    {/* Metrics Tile */}
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F7F9FC] border border-[#DEE7F6] p-2.5">
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64759A]">
                          Amount
                        </p>
                        <p className="text-[12px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                          {displayAmount > 0 ? `₹${formatINR(displayAmount)}` : 'Pending'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64759A]">
                          Stage
                        </p>
                        <p className="text-[11.5px] font-bold text-[#0F172A] truncate mt-0.5">
                          {getStageLabel(String(targetStep))}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64759A]">
                          Date
                        </p>
                        <p className="text-[11.5px] font-bold text-[#3D4E68] tabular-nums mt-0.5">
                          {formatShortDate(app.createdAt || app.updatedAt)}
                        </p>
                      </div>
                    </div>

                    {isReturned && app.stageNotice && (
                      <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] px-3 py-2 text-[11px] text-[#92400E] flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          <strong>
                            {app.stageNotice.sentBackBy
                              ? `${app.stageNotice.sentBackBy} Remark:`
                              : 'Remark:'}
                          </strong>{' '}
                          {app.stageNotice.reason}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectApplication(app, targetStep)}
                      className={`w-full py-2.5 px-3.5 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-10 transition-colors ${
                        isReturned
                          ? 'bg-[#FF6B00] hover:bg-[#E85D00] text-white'
                          : app.status === 'DISBURSED' || app.status === 'UNDER_CREDIT_REVIEW'
                          ? 'bg-[#EEF4FF] hover:bg-[#DCEAFF] border border-[#BFD3EE] text-[#0A2E6E]'
                          : 'bg-[#0A2E6E] hover:bg-[#082458] text-white'
                      }`}
                    >
                      <span>{resolveActionLabel(app)}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
