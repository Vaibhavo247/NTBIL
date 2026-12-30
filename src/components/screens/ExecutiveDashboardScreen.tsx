import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderOpen,
  LayoutGrid,
  Menu,
  RefreshCw,
  SearchCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { DashboardSummary, UserRole } from '../../types/onboarding';
import { SuryodayLogo } from '../common/SuryodayLogo';
import { UserMenuButton } from '../common/UserMenuButton';
import {
  ExecutiveDrilldownContext,
  ExecutiveDrilldownModal,
} from '../common/ExecutiveDrilldownModal';

interface ExecutiveDashboardScreenProps {
  isAuthenticated: boolean;
  userName?: string;
  userMobile?: string;
  userRole?: UserRole | null;
  roleLabel?: string;
  onLogin: () => void;
  onLogout: () => void;
  onStartNew?: () => void;
}

const PERIOD_OPTIONS = ['Jan–Jun 2026', 'Last 30 Days', 'Today'] as const;
const BRANCH_OPTIONS = [
  'All branches',
  'Mumbai - Fort',
  'Pune',
  'Navi Mumbai',
  'Surat',
] as const;

export const ExecutiveDashboardScreen: React.FC<ExecutiveDashboardScreenProps> = ({
  isAuthenticated,
  userName,
  userMobile,
  userRole,
  roleLabel,
  onLogin,
  onLogout,
  onStartNew,
}) => {
  const navigate = useNavigate();
  const isCboRole = userRole === 'CBO';
  const canCreateLoan = Boolean(onStartNew) && !isCboRole;
  const [period, setPeriod] = useState<string>('Jan–Jun 2026');
  const [branch, setBranch] = useState<string>('All branches');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bannerText, setBannerText] = useState('');
  const [drilldown, setDrilldown] = useState<ExecutiveDrilldownContext | null>(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getDashboardSummary({ period, branch });
      setSummary(data);
    } catch {
      // Keep previous data if transient fetch error occurs
    } finally {
      setLoading(false);
    }
  }, [period, branch]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const kpis = summary?.kpis ?? {
    disbursedCrores: 87,
    applicationsCount: 2456,
    sanctionsCount: 1842,
    withinSlaPct: 96,
  };
  const liveStats = summary?.liveStats ?? {
    total: 0,
    draft: 0,
    preApproved: 0,
    underReview: 0,
    disbursed: 0,
    rejected: 0,
    actionNeeded: 0,
    docsTotal: 0,
    liveDisbursedAmount: 0,
  };
  const monthly = summary?.sanctionVsDisbursement ?? [
    { month: 'Jan', sanction: 12, disbursement: 8 },
    { month: 'Feb', sanction: 15, disbursement: 11 },
    { month: 'Mar', sanction: 16, disbursement: 13 },
    { month: 'Apr', sanction: 19, disbursement: 16 },
    { month: 'May', sanction: 21, disbursement: 18 },
    { month: 'Jun', sanction: 24, disbursement: 21 },
  ];
  const pipeline = summary?.pipeline ?? [
    { label: 'Leads', count: 3200, color: '#065F63' },
    { label: 'Applications', count: 2456, color: '#0E7490' },
    { label: 'Credit review', count: 1980, color: '#0D9488' },
    { label: 'Sanctioned', count: 1842, color: '#14B8A6' },
    { label: 'Disbursed', count: 1650, color: '#5EEAD4' },
  ];
  const sla = summary?.sla ?? { withinPct: 96, atRiskPct: 3, breachedPct: 1 };
  const states = summary?.stateDisbursement ?? [
    { state: 'Maharashtra', crores: 28, color: '#0A2E6E' },
    { state: 'Karnataka', crores: 22, color: '#0E7490' },
    { state: 'Gujarat', crores: 16, color: '#14B8A6' },
    { state: 'Other states', crores: 21, color: '#6EE7B7' },
  ];
  const actionCentre = summary?.actionCentre ?? {
    creditReviewsPending: liveStats.underReview,
    documentsPending: liveStats.draft,
    approvalsPending: liveStats.preApproved + liveStats.underReview,
  };

  const maxMonthlyVal = Math.max(
    30,
    ...monthly.map((m) => Math.max(m.sanction, m.disbursement))
  );
  const yAxisMax = Math.ceil(maxMonthlyVal / 6) * 6;
  const yTicks = [0, 1, 2, 3, 4, 5].map((n) => Math.round((yAxisMax / 5) * n));

  const maxPipeline = Math.max(1, ...pipeline.map((p) => p.count));
  const maxStateCr = Math.max(30, ...states.map((s) => s.crores));

  // Donut SVG math (r=42, circumference ~ 263.89)
  const r = 40;
  const c = 2 * Math.PI * r;
  const withinLen = (sla.withinPct / 100) * c;
  const atRiskLen = (sla.atRiskPct / 100) * c;
  const breachedLen = (sla.breachedPct / 100) * c;

  const totalActionAlerts =
    actionCentre.creditReviewsPending +
    actionCentre.documentsPending +
    actionCentre.approvalsPending;

  const allNavItems: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    active?: boolean;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutGrid className="w-4 h-4" />,
      active: true,
      onClick: () => setDrawerOpen(false),
    },
    {
      id: 'applications',
      label: 'Applications',
      icon: <FileText className="w-4 h-4" />,
      badge: liveStats.total || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/applications');
      },
    },
    {
      id: 'applicants',
      label: 'Applicants',
      icon: <Users className="w-4 h-4" />,
      badge: liveStats.total || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/applications');
      },
    },
    {
      id: 'ntbil',
      label: 'NTBIL Express',
      icon: <Briefcase className="w-4 h-4" />,
      onClick: () => {
        setDrawerOpen(false);
        onStartNew?.();
      },
    },
    {
      id: 'documents',
      label: 'Documents',
      icon: <FolderOpen className="w-4 h-4" />,
      badge: liveStats.docsTotal || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/applications?status=DRAFT');
      },
    },
    {
      id: 'credit-review',
      label: 'Credit Review',
      icon: <SearchCheck className="w-4 h-4" />,
      badge: actionCentre.creditReviewsPending || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/applications?status=UNDER_CREDIT_REVIEW');
      },
    },
    {
      id: 'approvals',
      label: 'Approvals',
      icon: <BadgeCheck className="w-4 h-4" />,
      badge: actionCentre.approvalsPending || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/underwriter');
      },
    },
    {
      id: 'disbursement',
      label: 'Disbursement',
      icon: <Wallet className="w-4 h-4" />,
      badge: liveStats.disbursed || undefined,
      onClick: () => {
        setDrawerOpen(false);
        navigate('/applications?status=DISBURSED');
      },
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: <BarChart3 className="w-4 h-4" />,
      onClick: () => {
        setDrawerOpen(false);
        setBannerText(
          `Snapshot exported view: ${kpis.applicationsCount.toLocaleString('en-IN')} applications · ₹${kpis.disbursedCrores} Cr disbursed (${period}, ${branch}).`
        );
      },
    },
  ];

  const navItems = isCboRole
    ? allNavItems.filter((item) => item.id === 'overview' || item.id === 'reports')
    : allNavItems;

  const renderSidebarContent = (showClose = false) => (
    <div className="flex flex-col h-full bg-[#091C3E] text-white">
      <div className="p-3.5 pb-2">
        <div className="rounded-xl bg-white px-3 py-2.5 shadow-sm flex items-center justify-center">
          <SuryodayLogo />
        </div>
        <div className="mt-2.5 px-1 flex items-center justify-between gap-2">
          <p className="text-[10.5px] font-medium text-slate-300/85">
            Small Finance Bank
          </p>
          {showClose && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer min-h-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 px-2.5 py-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={`w-full px-3 py-2.5 rounded-xl text-[12.5px] font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer min-h-10 ${
              item.active
                ? 'bg-[#F5A623] text-[#091C3E] shadow-xs'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {item.icon}
              <span className="truncate">{item.label}</span>
            </span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  item.active
                    ? 'bg-[#091C3E]/15 text-[#091C3E]'
                    : 'bg-white/12 text-slate-200'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {canCreateLoan && (
        <div className="p-3 border-t border-white/10 space-y-2">
          <p className="text-[10px] font-semibold text-slate-400 px-1">
            NTBIL Loan Origination
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="w-full py-2 px-3 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-9 shadow-sm transition-colors"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Loan Application
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col items-center py-0 sm:py-6 px-0 sm:px-4 overflow-x-clip bg-[#F7F9FC] sm:bg-[linear-gradient(172deg,#EC8C74_0%,#B8618E_36%,#5E3DA8_72%,#2B1A9B_100%)]">
      <div className="w-full sm:max-w-[440px] min-h-dvh sm:min-h-[800px] sm:max-h-[860px] sm:rounded-3xl bg-[#F3F6FB] text-[#0F172A] sm:shadow-[0_24px_60px_rgba(12,8,55,0.36)] sm:border sm:border-white/25 overflow-hidden flex flex-col relative">
        {/* Slide-Over Navigation Drawer (always hidden behind Menu button until tapped) */}
        {drawerOpen && (
          <div
            className="absolute inset-0 z-50 flex"
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard menu"
          >
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
              onClick={() => setDrawerOpen(false)}
            />
            <aside className="relative z-10 w-64 max-w-[82%] h-full shadow-2xl">
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Scrollable Mobile Viewport */}
        <div className="flex-1 overflow-y-auto overflow-x-clip flex flex-col bg-[#F7F9FC]">
          {/* Suryoday Gradient Top Header (matching normal Applications Dashboard) */}
          <header
            className="px-4 pt-3.5 pb-5 text-white shrink-0 relative"
            style={{
              background: 'linear-gradient(110deg, #E88673 0%, #9E5593 52%, #34219F 100%)',
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open menu"
                  className="w-[34px] h-[34px] rounded-full bg-white/[0.16] hover:bg-white/25 border border-white/30 flex items-center justify-center text-white cursor-pointer min-h-0 transition-colors shrink-0"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <SuryodayLogo compact inverted />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={fetchSummary}
                  aria-label="Refresh dashboard"
                  className="w-[34px] h-[34px] rounded-full bg-white/[0.16] hover:bg-white/25 border border-white/30 flex items-center justify-center text-white cursor-pointer min-h-0 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    isCboRole
                      ? setBannerText(
                          `Alerts: ${actionCentre.creditReviewsPending} credit reviews pending · ${actionCentre.documentsPending} drafts · ${actionCentre.approvalsPending} approvals pending.`
                        )
                      : navigate('/applications')
                  }
                  aria-label="Notifications and pending queue"
                  className="w-[34px] h-[34px] rounded-full bg-white/[0.16] hover:bg-white/25 border border-white/30 flex items-center justify-center text-white relative cursor-pointer min-h-0 transition-colors"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {totalActionAlerts > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF6B00] text-white text-[9.5px] font-extrabold flex items-center justify-center tabular-nums">
                      {totalActionAlerts}
                    </span>
                  )}
                </button>

                <UserMenuButton
                  isAuthenticated={isAuthenticated}
                  userName={userName || 'SURY-NTBIL'}
                  userMobile={userMobile}
                  userRole={userRole}
                  roleLabel={roleLabel || 'NTBIL Desk'}
                  onLoginClick={onLogin}
                  onLogout={onLogout}
                  onResetApp={canCreateLoan ? onStartNew : undefined}
                />
              </div>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[1.1px] text-white/80">
                  NTBVIL Portal
                </p>
                <h1 className="text-[20px] font-extrabold text-white tracking-tight leading-7 mt-0.5">
                  Executive Dashboard
                </h1>
                <p className="text-[12px] text-white/85 mt-0.5">
                  Portfolio sanctions, disbursements &amp; SLA overview
                </p>
              </div>
              <div className="px-2.5 py-1 rounded-full bg-white/[0.18] border border-white/25 text-[11px] font-bold text-white tabular-nums shrink-0">
                {liveStats.total} Total
              </div>
            </div>
          </header>

          {/* Compact Filter Strip */}
          <div className="px-3.5 pt-3 pb-0.5 flex items-center justify-between gap-2">
            <select
              aria-label="Select time period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="flex-1 h-9 px-2.5 rounded-xl border border-[#D9E2F1] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer min-h-9"
            >
              {PERIOD_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Select branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="flex-1 h-9 px-2.5 rounded-xl border border-[#D9E2F1] bg-white text-xs font-semibold text-[#0F172A] cursor-pointer min-h-9"
            >
              {BRANCH_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <main className="p-3.5 space-y-3.5 flex-1">
            {/* Status Strip + Quick Actions (hidden for view-only CBO role) */}
            <div className="rounded-xl bg-[#EAF7EC] border border-[#B8F0CB] px-3.5 py-2.5 flex flex-col gap-2">
              <p className="text-xs font-semibold text-[#0D8A4E] leading-relaxed">
                {bannerText ||
                  `Live NTBIL pipeline active — ${liveStats.total} applications synced (${liveStats.disbursed} disbursed, ${liveStats.draft} in progress).`}
              </p>
              {!isCboRole && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/applications')}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-[#B8F0CB] hover:bg-emerald-50 text-[#0A2E6E] text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer min-h-8"
                  >
                    <span>Search Applications</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {canCreateLoan && (
                    <button
                      type="button"
                      onClick={onStartNew}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#E85D00] text-white text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer min-h-8 shadow-xs"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Start New Loan</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 4 KPI Cards Row (Interactive Drill-Down) */}
            <section aria-label="Key Performance Indicators" className="grid grid-cols-2 gap-2.5">
              {/* 1. Disbursed Amount */}
              <button
                type="button"
                onClick={() =>
                  setDrilldown({
                    category: 'KPI',
                    title: 'Disbursed Portfolio',
                    subtitle: `${period} • ${branch}`,
                    primaryMetricLabel: 'Total Disbursed Volume',
                    primaryMetricValue: `₹${kpis.disbursedCrores} Cr`,
                    statusFilter: 'DISBURSED',
                    metrics: [
                      { label: 'Live Disbursed Cases', value: String(liveStats.disbursed), tone: 'green' },
                      { label: 'Avg Ticket Size', value: '₹ 92,500', tone: 'blue' },
                      { label: 'Disbursement Conversion', value: '89.6%', tone: 'green' },
                      { label: 'Within SLA', value: `${kpis.withinSlaPct}%`, tone: 'default' },
                    ],
                    branchBreakdown: [
                      { branch: 'Mumbai - Fort', sharePct: 36, valueLabel: `₹${Math.round(kpis.disbursedCrores * 0.36)} Cr` },
                      { branch: 'Pune', sharePct: 24, valueLabel: `₹${Math.round(kpis.disbursedCrores * 0.24)} Cr` },
                      { branch: 'Navi Mumbai', sharePct: 22, valueLabel: `₹${Math.round(kpis.disbursedCrores * 0.22)} Cr` },
                      { branch: 'Surat', sharePct: 18, valueLabel: `₹${Math.round(kpis.disbursedCrores * 0.18)} Cr` },
                    ],
                  })
                }
                className="bg-white rounded-2xl border border-[#D9E2F1] border-b-[3px] border-b-[#F5A623] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2.5 text-left hover:border-[#BFD3EE] transition-colors cursor-pointer min-h-0"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FFF7E6] text-[#D97706] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#5B6B82] truncate">
                    Disbursed amt
                  </p>
                  <p className="text-[18px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
                    ₹{kpis.disbursedCrores} Cr
                  </p>
                </div>
              </button>

              {/* 2. Applications */}
              <button
                type="button"
                onClick={() =>
                  setDrilldown({
                    category: 'KPI',
                    title: 'All Applications',
                    subtitle: `${period} • ${branch}`,
                    primaryMetricLabel: 'Total Applications',
                    primaryMetricValue: kpis.applicationsCount.toLocaleString('en-IN'),
                    statusFilter: 'ALL',
                    metrics: [
                      { label: 'Live Total Cases', value: String(liveStats.total), tone: 'blue' },
                      { label: 'Draft / In Progress', value: String(liveStats.draft), tone: 'default' },
                      { label: 'Pre-Approved / Queue', value: String(liveStats.preApproved), tone: 'amber' },
                      { label: 'Under Review', value: String(liveStats.underReview), tone: 'amber' },
                    ],
                    branchBreakdown: [
                      { branch: 'Mumbai - Fort', sharePct: 36, valueLabel: `${Math.round(kpis.applicationsCount * 0.36)}` },
                      { branch: 'Pune', sharePct: 24, valueLabel: `${Math.round(kpis.applicationsCount * 0.24)}` },
                      { branch: 'Navi Mumbai', sharePct: 22, valueLabel: `${Math.round(kpis.applicationsCount * 0.22)}` },
                      { branch: 'Surat', sharePct: 18, valueLabel: `${Math.round(kpis.applicationsCount * 0.18)}` },
                    ],
                  })
                }
                className="bg-white rounded-2xl border border-[#D9E2F1] border-b-[3px] border-b-[#1D6CF2] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2.5 text-left hover:border-[#BFD3EE] transition-colors cursor-pointer min-h-0"
              >
                <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#1D6CF2] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#5B6B82] truncate">
                    Applications
                  </p>
                  <p className="text-[18px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
                    {kpis.applicationsCount.toLocaleString('en-IN')}
                  </p>
                </div>
              </button>

              {/* 3. Sanctions */}
              <button
                type="button"
                onClick={() =>
                  setDrilldown({
                    category: 'KPI',
                    title: 'Sanctions & Approvals',
                    subtitle: `${period} • ${branch}`,
                    primaryMetricLabel: 'Total Sanctioned',
                    primaryMetricValue: kpis.sanctionsCount.toLocaleString('en-IN'),
                    statusFilter: 'PRE_APPROVED',
                    metrics: [
                      { label: 'Approval Rate', value: `${Math.round((kpis.sanctionsCount / Math.max(1, kpis.applicationsCount)) * 100)}%`, tone: 'green' },
                      { label: 'Pre-Approved Queue', value: String(liveStats.preApproved), tone: 'blue' },
                      { label: 'Disbursed', value: String(liveStats.disbursed), tone: 'green' },
                      { label: 'Rejected', value: String(liveStats.rejected), tone: 'amber' },
                    ],
                    branchBreakdown: [
                      { branch: 'Mumbai - Fort', sharePct: 36, valueLabel: `${Math.round(kpis.sanctionsCount * 0.36)}` },
                      { branch: 'Pune', sharePct: 24, valueLabel: `${Math.round(kpis.sanctionsCount * 0.24)}` },
                      { branch: 'Navi Mumbai', sharePct: 22, valueLabel: `${Math.round(kpis.sanctionsCount * 0.22)}` },
                      { branch: 'Surat', sharePct: 18, valueLabel: `${Math.round(kpis.sanctionsCount * 0.18)}` },
                    ],
                  })
                }
                className="bg-white rounded-2xl border border-[#D9E2F1] border-b-[3px] border-b-[#16A34A] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2.5 text-left hover:border-[#BFD3EE] transition-colors cursor-pointer min-h-0"
              >
                <div className="w-9 h-9 rounded-xl bg-[#EAF7EC] text-[#0D8A4E] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#5B6B82] truncate">Sanctions</p>
                  <p className="text-[18px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
                    {kpis.sanctionsCount.toLocaleString('en-IN')}
                  </p>
                </div>
              </button>

              {/* 4. Within SLA */}
              <button
                type="button"
                onClick={() =>
                  setDrilldown({
                    category: 'SLA',
                    title: 'SLA Compliance',
                    subtitle: `${period} • ${branch}`,
                    primaryMetricLabel: 'Within SLA Rate',
                    primaryMetricValue: `${kpis.withinSlaPct}%`,
                    statusFilter: 'ACTION_NEEDED',
                    metrics: [
                      { label: 'Within SLA', value: `${sla.withinPct}%`, tone: 'green' },
                      { label: 'At Risk', value: `${sla.atRiskPct}%`, tone: 'amber' },
                      { label: 'Breached', value: `${sla.breachedPct}%`, tone: 'amber' },
                      { label: 'Action Needed Cases', value: String(liveStats.actionNeeded), tone: 'blue' },
                    ],
                  })
                }
                className="bg-white rounded-2xl border border-[#D9E2F1] border-b-[3px] border-b-[#0EA5E9] p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2.5 text-left hover:border-[#BFD3EE] transition-colors cursor-pointer min-h-0"
              >
                <div className="w-9 h-9 rounded-xl bg-[#ECFEFF] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#5B6B82] truncate">Within SLA</p>
                  <p className="text-[18px] font-extrabold text-[#0F172A] tabular-nums leading-tight mt-0.5">
                    {kpis.withinSlaPct}%
                  </p>
                </div>
              </button>
            </section>

            {/* Sanction vs Disbursement Grouped Bar Chart */}
            <section className="bg-white rounded-2xl border border-[#D9E2F1] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <h2 className="text-[14px] font-extrabold text-[#0F172A] mb-3">
                Sanction vs Disbursement
              </h2>
              <div className="flex gap-2">
                <div className="flex flex-col justify-between text-[10px] font-semibold text-[#64759A] pb-6 pr-1 text-right h-48 select-none">
                  {[...yTicks].reverse().map((tick) => (
                    <span key={tick}>{tick}</span>
                  ))}
                </div>
                <div className="flex-1 flex flex-col">
                  <div className="relative h-44 border-b border-[#E2E8F0] flex items-end justify-between gap-1.5 px-1">
                    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                      {yTicks.map((t) => (
                        <div key={t} className="border-t border-dashed border-[#EEF2F8] w-full" />
                      ))}
                    </div>

                    {monthly.map((m) => {
                      const sPct = Math.max(8, (m.sanction / yAxisMax) * 100);
                      const dPct = Math.max(6, (m.disbursement / yAxisMax) * 100);
                      const convPct = Math.round((m.disbursement / Math.max(1, m.sanction)) * 100);
                      return (
                        <button
                          key={m.month}
                          type="button"
                          onClick={() =>
                            setDrilldown({
                              category: 'MONTHLY',
                              title: `${m.month} 2026`,
                              subtitle: `Sanction vs Disbursement • ${branch}`,
                              primaryMetricLabel: `${m.month} Disbursement`,
                              primaryMetricValue: `₹${m.disbursement} Cr`,
                              statusFilter: 'DISBURSED',
                              metrics: [
                                { label: 'Sanctioned', value: `₹${m.sanction} Cr`, tone: 'blue' },
                                { label: 'Disbursed', value: `₹${m.disbursement} Cr`, tone: 'green' },
                                { label: 'Conversion Rate', value: `${convPct}%`, tone: 'green' },
                                { label: 'Undisbursed Gap', value: `₹${Math.max(0, m.sanction - m.disbursement)} Cr`, tone: 'amber' },
                              ],
                              branchBreakdown: [
                                { branch: 'Mumbai - Fort', sharePct: 36, valueLabel: `₹${(m.disbursement * 0.36).toFixed(1)} Cr` },
                                { branch: 'Pune', sharePct: 24, valueLabel: `₹${(m.disbursement * 0.24).toFixed(1)} Cr` },
                                { branch: 'Navi Mumbai', sharePct: 22, valueLabel: `₹${(m.disbursement * 0.22).toFixed(1)} Cr` },
                                { branch: 'Surat', sharePct: 18, valueLabel: `₹${(m.disbursement * 0.18).toFixed(1)} Cr` },
                              ],
                            })
                          }
                          className="relative z-10 flex-1 h-full flex flex-col items-center justify-end hover:bg-[#EEF4FF]/60 rounded-lg transition-colors cursor-pointer min-h-0"
                          title={`Drill down into ${m.month}`}
                        >
                          <div className="w-full h-full flex items-end justify-center gap-1">
                            <div className="flex flex-col items-center justify-end h-full w-3.5">
                              <span className="text-[9px] font-bold text-[#0F172A] mb-0.5 tabular-nums">
                                {m.sanction}
                              </span>
                              <div
                                className="w-full rounded-t-md bg-[#0A214A] transition-all duration-300"
                                style={{ height: `${sPct * 0.8}%` }}
                              />
                            </div>
                            <div className="flex flex-col items-center justify-end h-full w-3.5">
                              <span className="text-[9px] font-bold text-[#B45309] mb-0.5 tabular-nums">
                                {m.disbursement}
                              </span>
                              <div
                                className="w-full rounded-t-md bg-[#FBBF24] transition-all duration-300"
                                style={{ height: `${dPct * 0.8}%` }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-1.5 px-1 pt-2">
                    {monthly.map((m) => (
                      <span
                        key={m.month}
                        className="flex-1 text-center text-[10.5px] font-semibold text-[#5B6B82]"
                      >
                        {m.month}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-center gap-5 text-[11px] font-semibold text-[#3D4E68]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0A214A]" />
                  Sanction (₹ Cr)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#FBBF24]" />
                  Disbursement (₹ Cr)
                </span>
              </div>
            </section>

            {/* Application Pipeline */}
            <section className="bg-white rounded-2xl border border-[#D9E2F1] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[14px] font-extrabold text-[#0F172A]">
                  Application Pipeline
                </h2>
                <span className="text-[10px] font-semibold text-[#64759A]">Tap stage to drill down</span>
              </div>
              <div className="flex items-end justify-between gap-0.5 pt-3 pb-1">
                {pipeline.map((stage, idx) => {
                  const hPct = Math.max(24, (stage.count / maxPipeline) * 100);
                  const stageStatusMap: Record<string, string> = {
                    Leads: 'ALL',
                    Applications: 'ALL',
                    'Credit review': 'UNDER_CREDIT_REVIEW',
                    Sanctioned: 'PRE_APPROVED',
                    Disbursed: 'DISBURSED',
                  };
                  const prevCount = idx > 0 ? pipeline[idx - 1].count : stage.count;
                  const stepConv = Math.round((stage.count / Math.max(1, prevCount)) * 100);
                  return (
                    <React.Fragment key={stage.label}>
                      <button
                        type="button"
                        onClick={() =>
                          setDrilldown({
                            category: 'PIPELINE',
                            title: `Pipeline: ${stage.label}`,
                            subtitle: `${period} • ${branch}`,
                            primaryMetricLabel: `${stage.label} Volume`,
                            primaryMetricValue: stage.count.toLocaleString('en-IN'),
                            statusFilter: stageStatusMap[stage.label] || 'ALL',
                            metrics: [
                              { label: 'Stage Conversion', value: `${stepConv}%`, tone: 'green' },
                              { label: 'Funnel Share', value: `${Math.round((stage.count / Math.max(1, pipeline[0].count)) * 100)}%`, tone: 'blue' },
                              { label: 'Live Cases', value: String(liveStats.total), tone: 'default' },
                              { label: 'Action Needed', value: String(liveStats.actionNeeded), tone: 'amber' },
                            ],
                          })
                        }
                        className="flex-1 min-w-0 h-40 flex flex-col items-center justify-end hover:bg-[#EEF4FF]/60 rounded-xl p-1 transition-colors cursor-pointer min-h-0"
                        title={`Drill down into ${stage.label}`}
                      >
                        <span className="text-[9.5px] font-extrabold text-[#0F172A] tabular-nums mb-1">
                          {stage.count.toLocaleString('en-IN')}
                        </span>
                        <div
                          className="w-7 rounded-t-md transition-all duration-300"
                          style={{
                            height: `${hPct * 0.75}%`,
                            backgroundColor: stage.color,
                          }}
                        />
                        <span className="mt-1.5 text-[9.5px] font-semibold text-[#5B6B82] text-center leading-tight">
                          {stage.label}
                        </span>
                      </button>
                      {idx < pipeline.length - 1 && (
                        <div className="self-center pb-5 text-[#14B8A6] shrink-0">
                          <ArrowRight className="w-3 h-3" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </section>

            {/* SLA Performance Donut */}
            <section className="bg-white rounded-2xl border border-[#D9E2F1] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <h2 className="text-[14px] font-extrabold text-[#0F172A] mb-3">SLA Performance</h2>
              <div className="flex items-center justify-around gap-4 py-1">
                <div className="relative w-24 h-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="13"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#149B8E"
                      strokeWidth="13"
                      strokeDasharray={`${withinLen} ${c}`}
                      strokeDashoffset="0"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="13"
                      strokeDasharray={`${atRiskLen} ${c}`}
                      strokeDashoffset={-withinLen}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="13"
                      strokeDasharray={`${breachedLen} ${c}`}
                      strokeDashoffset={-(withinLen + atRiskLen)}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                      {sla.withinPct}%
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  {[
                    { label: 'Within SLA', pct: sla.withinPct, color: '#149B8E', status: 'ALL' },
                    { label: 'At risk', pct: sla.atRiskPct, color: '#F59E0B', status: 'ACTION_NEEDED' },
                    { label: 'Breached', pct: sla.breachedPct, color: '#F97316', status: 'ACTION_NEEDED' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        setDrilldown({
                          category: 'SLA',
                          title: `SLA: ${item.label}`,
                          subtitle: `${period} • ${branch}`,
                          primaryMetricLabel: `${item.label} Share`,
                          primaryMetricValue: `${item.pct}%`,
                          statusFilter: item.status,
                          metrics: [
                            { label: 'Within SLA', value: `${sla.withinPct}%`, tone: 'green' },
                            { label: 'At Risk', value: `${sla.atRiskPct}%`, tone: 'amber' },
                            { label: 'Breached', value: `${sla.breachedPct}%`, tone: 'amber' },
                            { label: 'Action Needed', value: String(liveStats.actionNeeded), tone: 'blue' },
                          ],
                        })
                      }
                      className="w-full flex items-center justify-between gap-4 px-2 py-1 rounded-lg hover:bg-[#EEF4FF]/70 transition-colors cursor-pointer min-h-0"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-[#3D4E68]">
                        <span
                          className="w-2.5 h-2.5 rounded-xs"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                      </span>
                      <span className="font-extrabold text-[#0F172A] tabular-nums">
                        {item.pct}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* State-wise Disbursement Horizontal Bars */}
            <section className="bg-white rounded-2xl border border-[#D9E2F1] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[14px] font-extrabold text-[#0F172A]">
                  State-wise Disbursement
                </h2>
                <span className="text-[10px] font-semibold text-[#64759A]">Tap state to drill down</span>
              </div>
              <div className="space-y-2">
                {states.map((row) => {
                  const pct = Math.min(100, Math.max(8, (row.crores / maxStateCr) * 100));
                  const stateShare = Math.round((row.crores / Math.max(1, kpis.disbursedCrores)) * 100);
                  return (
                    <button
                      key={row.state}
                      type="button"
                      onClick={() =>
                        setDrilldown({
                          category: 'STATE',
                          title: `State: ${row.state}`,
                          subtitle: `${period} • Regional Disbursement`,
                          primaryMetricLabel: `${row.state} Disbursed`,
                          primaryMetricValue: `₹${row.crores} Cr`,
                          statusFilter: 'DISBURSED',
                          metrics: [
                            { label: 'Portfolio Share', value: `${stateShare}%`, tone: 'blue' },
                            { label: 'Est. Accounts', value: `${Math.round(row.crores * 108)}`, tone: 'green' },
                            { label: 'Avg Ticket Size', value: '₹ 92,500', tone: 'default' },
                            { label: 'SLA Compliance', value: `${kpis.withinSlaPct}%`, tone: 'green' },
                          ],
                          branchBreakdown:
                            row.state === 'Maharashtra'
                              ? [
                                  { branch: 'Mumbai - Fort', sharePct: 45, valueLabel: `₹${(row.crores * 0.45).toFixed(1)} Cr` },
                                  { branch: 'Pune', sharePct: 30, valueLabel: `₹${(row.crores * 0.3).toFixed(1)} Cr` },
                                  { branch: 'Navi Mumbai', sharePct: 25, valueLabel: `₹${(row.crores * 0.25).toFixed(1)} Cr` },
                                ]
                              : row.state === 'Gujarat'
                                ? [
                                    { branch: 'Surat', sharePct: 60, valueLabel: `₹${(row.crores * 0.6).toFixed(1)} Cr` },
                                    { branch: 'Ahmedabad', sharePct: 40, valueLabel: `₹${(row.crores * 0.4).toFixed(1)} Cr` },
                                  ]
                                : undefined,
                        })
                      }
                      className="w-full grid grid-cols-[84px_1fr_48px] items-center gap-2 py-1 px-1 rounded-lg hover:bg-[#EEF4FF]/70 transition-colors cursor-pointer min-h-0 text-left"
                    >
                      <span className="text-[11.5px] font-semibold text-[#3D4E68] truncate">
                        {row.state}
                      </span>
                      <div className="h-2.5 rounded-full bg-[#EEF2F8] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: row.color }}
                        />
                      </div>
                      <span className="text-[11.5px] font-extrabold text-[#0F172A] text-right tabular-nums">
                        ₹{row.crores} Cr
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 pl-[92px] pr-[56px] flex justify-between text-[9.5px] font-semibold text-[#64759A] tabular-nums">
                <span>0</span>
                <span>{Math.round(maxStateCr * 0.25)}</span>
                <span>{Math.round(maxStateCr * 0.5)}</span>
                <span>{Math.round(maxStateCr * 0.75)}</span>
                <span>{maxStateCr} ₹ Cr</span>
              </div>
            </section>

            {/* Action Centre */}
            <section
              aria-label="Action Centre"
              className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A]">
                <FileCheck2 className="w-4 h-4 text-[#0A2E6E]" />
                <span>Action Centre</span>
              </div>

              <div className="space-y-2">
                {[
                  {
                    label: 'Credit reviews pending',
                    count: actionCentre.creditReviewsPending,
                    status: 'UNDER_CREDIT_REVIEW',
                    target: '/applications?status=UNDER_CREDIT_REVIEW',
                  },
                  {
                    label: 'Documents pending',
                    count: actionCentre.documentsPending,
                    status: 'DRAFT',
                    target: '/applications?status=DRAFT',
                  },
                  {
                    label: 'Approvals pending',
                    count: actionCentre.approvalsPending,
                    status: 'PENDING_BM',
                    target: '/underwriter',
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      setDrilldown({
                        category: 'ACTION',
                        title: item.label,
                        subtitle: `${period} • ${branch}`,
                        primaryMetricLabel: 'Pending Queue',
                        primaryMetricValue: String(item.count),
                        statusFilter: item.status,
                        metrics: [
                          { label: 'Queue Count', value: String(item.count), tone: 'amber' },
                          { label: 'Live Total', value: String(liveStats.total), tone: 'blue' },
                          { label: 'Disbursed', value: String(liveStats.disbursed), tone: 'green' },
                          { label: 'SLA Target', value: `${kpis.withinSlaPct}%`, tone: 'default' },
                        ],
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#BFD3EE] hover:bg-[#EEF4FF]/60 flex items-center justify-between gap-2 transition-colors cursor-pointer min-h-10"
                  >
                    <span className="text-xs font-semibold text-[#3D4E68] truncate">
                      {item.label}
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-extrabold tabular-nums">
                        {item.count}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#64759A]" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </main>
        </div>
      </div>

      <ExecutiveDrilldownModal
        context={drilldown}
        isCboRole={isCboRole}
        onClose={() => setDrilldown(null)}
        onNavigateStatus={(status) => {
          setDrilldown(null);
          navigate(status && status !== 'ALL' ? `/applications?status=${status}` : '/applications');
        }}
      />
    </div>
  );
};
