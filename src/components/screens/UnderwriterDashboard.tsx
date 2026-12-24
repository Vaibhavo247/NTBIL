import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  History,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import {
  OnboardingState,
  RO_ROLLBACK_STAGES,
  ScreenId,
  UploadedDocMeta,
  UserRole,
} from '../../types/onboarding';
import { formatINR } from '../../utils/loanCalculator';
import { SuryodayLogo } from '../common/SuryodayLogo';
import { UserMenuButton } from '../common/UserMenuButton';
import {
  getSlotLabel,
  UnderwriterApplicationDossier,
} from './UnderwriterApplicationDossier';

interface UnderwriterRow {
  id: string;
  mobile: string;
  status: OnboardingState['status'];
  currentStep: string;
  utrRef: string | null;
  data: OnboardingState;
  documents: UploadedDocMeta[];
  auditLogs?: Array<{
    event: string;
    details: Record<string, unknown> | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

const getStageLabel = (step: string): string => {
  const match = RO_ROLLBACK_STAGES.find((s) => s.step === step);
  if (match) return match.label;
  if (step === 'application-review') return 'Credit Review Queue';
  if (step === 'loan-disbursed') return 'Completed & Disbursed';
  return step.replace(/-/g, ' ');
};

interface UnderwriterDashboardProps {
  isAuthenticated?: boolean;
  userName?: string;
  userRole?: UserRole | null;
  roleLabel?: string;
  onLogin?: () => void;
  onLogout?: () => void;
}

export const UnderwriterDashboard: React.FC<UnderwriterDashboardProps> = ({
  isAuthenticated = true,
  userName,
  userRole,
  roleLabel,
  onLogin,
  onLogout,
}) => {
  const [apps, setApps] = useState<UnderwriterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OnboardingState['status']>('ALL');
  const [previewDoc, setPreviewDoc] = useState<UploadedDocMeta | null>(null);

  // RO Send-Back Modal state
  const [sendBackTarget, setSendBackTarget] = useState<UnderwriterRow | null>(null);
  const [selectedStep, setSelectedStep] = useState<ScreenId>('select-loan-amount');
  const [sendBackReason, setSendBackReason] = useState(
    'Revise sanctioned loan amount and/or repayment tenure.'
  );
  const [roName, setRoName] = useState('RO Desk');
  const [submittingSendBack, setSubmittingSendBack] = useState(false);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
      if (!q) return true;
      const d = app.data;
      return (
        app.id.toLowerCase().includes(q) ||
        app.mobile.toLowerCase().includes(q) ||
        (d.applicantName || '').toLowerCase().includes(q) ||
        (d.panNumber || '').toLowerCase().includes(q) ||
        (d.coApplicant?.name || '').toLowerCase().includes(q)
      );
    });
  }, [apps, searchQuery, statusFilter]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const fetchApps = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listUnderwriterApplications();
      setApps(res.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApps();
  }, []);

  const handleApprove = async (id: string) => {
    setActionId(id);
    try {
      await api.approveApplication(id);
      await fetchApps();
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (id: string) => {
    setActionId(id);
    try {
      await api.rejectApplication(id, 'Credit underwriting policy check failed');
      await fetchApps();
    } finally {
      setActionId(null);
    }
  };

  const handleRoImageUpload = async (id: string, file: File) => {
    setActionId(id);
    setError('');
    try {
      await api.uploadDocument(id, 'ro_field_image', file, file.name, null);
      await fetchApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload RO image.');
    } finally {
      setActionId(null);
    }
  };

  const openSendBackModal = (app: UnderwriterRow) => {
    const defaultStage = RO_ROLLBACK_STAGES.find((s) => s.step === 'select-loan-amount')!;
    setSendBackTarget(app);
    setSelectedStep(defaultStage.step);
    setSendBackReason(defaultStage.defaultReason);
    setError('');
  };

  const handleStageSelect = (step: ScreenId) => {
    setSelectedStep(step);
    const meta = RO_ROLLBACK_STAGES.find((s) => s.step === step);
    if (meta) {
      setSendBackReason(meta.defaultReason);
    }
  };

  const handleConfirmSendBack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendBackTarget || !sendBackReason.trim()) return;
    setSubmittingSendBack(true);
    setError('');
    try {
      await api.sendBackApplication(sendBackTarget.id, {
        targetStep: selectedStep,
        reason: sendBackReason.trim(),
        roName: roName.trim() || 'RO Desk',
      });
      setSendBackTarget(null);
      await fetchApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to move case back to stage.');
    } finally {
      setSubmittingSendBack(false);
    }
  };

  return (
    <div
      className="min-h-screen overflow-x-clip"
      style={{
        background:
          'linear-gradient(172deg, #EC8C74 0%, #B8618E 36%, #5E3DA8 72%, #2B1A9B 100%)',
      }}
    >
      <header
        className="border-b border-white/20 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-white shadow-sm"
        style={{
          background: 'linear-gradient(110deg, #E88673 0%, #9E5593 48%, #34219F 100%)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <SuryodayLogo compact inverted />
          <div className="hidden sm:block h-6 w-px bg-white/25 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
              RO &amp; NTBIL Credit Underwriter Desk
            </h1>
            <p className="text-[10.5px] sm:text-[11px] text-white/80 truncate">
              Live Application Review, Stage Rollback &amp; Disbursal Queue
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <button
            type="button"
            onClick={fetchApps}
            className="px-3 py-1.5 rounded-xl border border-white/30 bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer min-h-9"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/apply/contact"
            className="px-3 py-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E85D00] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs min-h-9"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Borrower Portal
          </Link>
          <UserMenuButton
            isAuthenticated={isAuthenticated}
            userName={userName || roName}
            userRole={userRole}
            roleLabel={roleLabel || 'RO / Underwriter'}
            onLoginClick={onLogin}
            onLogout={onLogout}
          />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Filter & Search Bar */}
        {apps.length > 0 && (
          <div className="mb-4 bg-white rounded-2xl border border-[#D9E2F1] p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Application ID, Applicant, Mobile, or PAN..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#D9E2F1] bg-[#F8FAFC] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D6CF2]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'ALL',
                  'PENDING_AOCPV',
                  'PENDING_BM',
                  'UNDER_CREDIT_REVIEW',
                  'DISBURSED',
                  'PRE_APPROVED',
                  'DRAFT',
                  'REJECTED',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-[#0A2E6E] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {st === 'ALL'
                    ? `All (${apps.length})`
                    : `${st.replace(/_/g, ' ')} (${apps.filter((a) => a.status === st).length})`}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setCollapsedIds(
                    collapsedIds.size === 0 ? new Set(filteredApps.map((a) => a.id)) : new Set()
                  )
                }
                className="px-2.5 py-1.5 rounded-lg border border-[#D9E2F1] bg-white hover:bg-[#F8FAFC] text-[#0A2E6E] text-[10.5px] font-bold cursor-pointer"
              >
                {collapsedIds.size === 0 ? 'Collapse All' : 'Expand All'}
              </button>
            </div>
          </div>
        )}

        {loading && apps.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D9E2F1] p-10 text-center text-sm text-[#5B6B82]">
            Loading applications...
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#D9E2F1] p-10 text-center">
            <p className="text-sm font-bold text-[#0F172A]">
              {apps.length === 0
                ? 'No NTBIL applications submitted yet'
                : 'No applications match the active filter'}
            </p>
            <p className="mt-1 text-xs text-[#5B6B82]">
              {apps.length === 0
                ? 'Complete an application in the Borrower Portal to review, roll back stages, or disburse here.'
                : 'Try clearing the search query or switching status tabs.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredApps.map((app) => {
              const d = app.data;
              const isPendingReview = app.status === 'UNDER_CREDIT_REVIEW';
              const isAuditExpanded = expandedAuditId === app.id;
              const isCollapsed = collapsedIds.has(app.id);
              return (
                <article
                  key={app.id}
                  className="bg-white rounded-2xl border border-[#D9E2F1] p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="flex-1 min-w-[260px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-[#0F1E3D] tabular-nums">
                          {app.id}
                        </h2>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            app.status === 'DISBURSED'
                              ? 'bg-emerald-50 text-[#0D8A4E]'
                              : app.status === 'UNDER_CREDIT_REVIEW'
                                ? 'bg-orange-50 text-[#EA580C]'
                                : app.status === 'REJECTED'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-blue-50 text-[#1D6CF2]'
                          }`}
                        >
                          {app.status}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          Stage: {getStageLabel(app.currentStep)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Applicant: <strong className="text-slate-800">{d.applicantName || 'Pending KYC'}</strong>
                        {d.coApplicant?.name && (
                          <>
                            {' '}&bull; Co-Applicant:{' '}
                            <strong className="text-slate-800">
                              {d.coApplicant.name} ({d.coApplicant.relationship})
                            </strong>
                          </>
                        )}{' '}
                        &bull; Mobile: <span className="font-mono">+91 {app.mobile}</span> &bull; PAN:{' '}
                        <strong className="text-slate-800">{d.panNumber || '-'}</strong>
                        {d.breResult && (
                          <>
                            {' '}&bull; CRIF: <strong className="text-[#0D8A4E]">{d.breResult.bureauScore}</strong>
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Created: {new Date(app.createdAt).toLocaleString('en-IN')} &bull; Updated:{' '}
                        {new Date(app.updatedAt).toLocaleString('en-IN')}
                      </p>
                    </div>

                    <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                      <div className="sm:text-right">
                        <p className="text-xs text-slate-400 uppercase font-bold">Sanction Amount</p>
                        <p className="text-lg font-extrabold text-[#0A2E6E] tabular-nums">
                          ₹ {formatINR(d.loanAmount || 105000)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {d.tenureMonths || 36} mo @ {d.interestRate || 20}% p.a.
                        </p>
                        {d.downsizeDetails?.isDownsized && (
                          <p className="mt-1 text-[10.5px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 inline-block">
                            Downsized from ₹{formatINR(d.downsizeDetails.originalAmount)} &bull;{' '}
                            {d.downsizeDetails.reason}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCollapse(app.id)}
                        className="px-2.5 py-1 rounded-lg border border-[#D9E2F1] bg-[#F8FAFC] hover:bg-[#EEF2F8] text-[#0A2E6E] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isCollapsed ? (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            Show All Inputs &amp; Images
                          </>
                        ) : (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Hide Inputs &amp; Images
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {d.stageNotice && (
                    <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Sent Back to {getStageLabel(d.stageNotice.targetStep)} by{' '}
                          {d.stageNotice.sentBackBy}
                        </p>
                        <p className="text-amber-800 mt-0.5">
                          Reason: {d.stageNotice.reason} (Previously {d.stageNotice.fromStatus})
                        </p>
                      </div>
                    </div>
                  )}

                  {!isCollapsed && (
                    <UnderwriterApplicationDossier
                      appId={app.id}
                      mobile={app.mobile}
                      utrRef={app.utrRef}
                      data={d}
                      documents={app.documents}
                      actionBusy={actionId === app.id}
                      onRoImageUpload={handleRoImageUpload}
                      onPreviewDoc={setPreviewDoc}
                    />
                  )}

                  {/* Stage Audit Trail (collapsible) */}
                  {isAuditExpanded && app.auditLogs && app.auditLogs.length > 0 && (
                    <div className="mb-3 rounded-xl bg-[#F7F9FC] border border-[#D9E2F1] p-3.5">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#5B6B82] mb-2">
                        Recent Stage Audit Log
                      </p>
                      <ul className="space-y-1.5 text-[11px] text-[#3D4E68]">
                        {app.auditLogs.map((log, i) => (
                          <li key={i} className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#0F172A]">
                              {log.event}
                              {log.details?.targetStep
                                ? ` → ${String(log.details.targetStep)}`
                                : ''}
                            </span>
                            <span className="text-[10px] text-[#64748B] shrink-0">
                              {new Date(log.createdAt).toLocaleString('en-IN')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Action Footer */}
                  <div className="pt-3 border-t border-[#EEF2F8] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[11.5px] text-[#5B6B82] flex flex-wrap items-center gap-3">
                      <span>
                        Bank: <strong className="text-[#0F172A]">{d.bankDetails?.bankName}</strong> ({d.bankDetails?.ifscCode || '-'})
                      </span>
                      {app.utrRef && (
                        <span className="font-mono font-semibold text-[#0D8A4E]">UTR: {app.utrRef}</span>
                      )}
                      {app.auditLogs && app.auditLogs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedAuditId(isAuditExpanded ? null : app.id)}
                          className="text-[#1D6CF2] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer min-h-0"
                        >
                          <History className="w-3 h-3" />
                          {isAuditExpanded ? 'Hide Stage History' : 'Stage History'}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={actionId === app.id}
                        onClick={() => openSendBackModal(app)}
                        className="px-3.5 py-2.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-10 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Move Back to Stage
                      </button>

                      {app.status !== 'DISBURSED' && app.status !== 'REJECTED' && (
                        <>
                          <button
                            type="button"
                            disabled={actionId === app.id}
                            onClick={() => handleReject(app.id)}
                            className="px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer min-h-10 transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={actionId === app.id}
                            onClick={() => handleApprove(app.id)}
                            className="px-4 py-2.5 rounded-xl bg-[#0D8A4E] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-10 shadow-sm transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isPendingReview ? 'Approve & Disburse' : 'Force Approve & Disburse'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* RO Move Back Stage Modal */}
      {sendBackTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ro-rollback-title"
        >
          <form
            onSubmit={handleConfirmSendBack}
            className="bg-white rounded-t-2xl sm:rounded-2xl border border-[#D9E2F1] max-w-lg w-full p-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 id="ro-rollback-title" className="text-[16px] font-extrabold text-[#0F172A]">
                  Move Case Back to Previous Stage
                </h2>
                <p className="text-xs text-[#5B6B82] mt-0.5">
                  Application <strong className="font-mono text-[#0F172A]">{sendBackTarget.id}</strong> &bull;
                  Current Status: <strong className="text-[#0F172A]">{sendBackTarget.status}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSendBackTarget(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-full border border-[#D9E2F1] bg-[#F7F9FC] inline-flex items-center justify-center text-[#5B6B82] hover:bg-[#EEF2F8] cursor-pointer min-h-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(sendBackTarget.status === 'DISBURSED' ||
              sendBackTarget.status === 'UNDER_CREDIT_REVIEW') && (
              <div className="mb-3 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] p-3 text-[12px] text-[#92400E]">
                Moving back from <strong>{sendBackTarget.status}</strong> will reopen the borrower
                journey at the chosen stage and require fresh dual eSign before final re-submission.
              </div>
            )}

            <div className="mb-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B82] mb-2">
                Select Target Stage
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RO_ROLLBACK_STAGES.map((stage) => {
                  const selected = selectedStep === stage.step;
                  return (
                    <label
                      key={stage.step}
                      className={`rounded-xl border p-3 cursor-pointer flex items-start gap-2.5 transition-colors ${
                        selected
                          ? 'border-[#0A2E6E] bg-[#EEF4FF]'
                          : 'border-[#DEE7F6] bg-[#F7F9FC] hover:border-[#BFD3EE]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="targetStep"
                        checked={selected}
                        onChange={() => handleStageSelect(stage.step)}
                        className="mt-0.5 accent-[#0A2E6E]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F172A]">{stage.label}</p>
                        <p className="text-[10.5px] text-[#5B6B82]">{stage.category}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div>
                <label
                  htmlFor="ro-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#5B6B82] mb-1.5"
                >
                  RO Name / ID
                </label>
                <input
                  id="ro-name"
                  type="text"
                  value={roName}
                  onChange={(e) => setRoName(e.target.value)}
                  placeholder="e.g. RO Desk / Amit V."
                  className="apk-field h-11 text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="ro-reason"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#5B6B82] mb-1.5"
                >
                  Modification Reason <span className="text-red-500">*</span>
                </label>
                <input
                  id="ro-reason"
                  type="text"
                  value={sendBackReason}
                  onChange={(e) => setSendBackReason(e.target.value)}
                  placeholder="Describe what borrower needs to update"
                  className="apk-field h-11 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSendBackTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-[#D9E2F1] bg-white text-[#3D4E68] text-xs font-bold cursor-pointer min-h-11 hover:bg-[#F7F9FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!sendBackReason.trim() || submittingSendBack}
                className="px-5 py-2.5 rounded-xl bg-[#0A2E6E] hover:bg-[#082458] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer min-h-11 shadow-sm"
              >
                {submittingSendBack ? 'Moving Back...' : 'Confirm & Move Back'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Uploaded Image Full-Resolution Preview Lightbox */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-preview-title"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#D9E2F1] max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 bg-[#F8FAFC]">
              <div className="min-w-0">
                <h2 id="doc-preview-title" className="text-sm font-extrabold text-[#0F172A] truncate">
                  {getSlotLabel(previewDoc.slot)}
                </h2>
                <p className="text-[11px] text-[#5B6B82] truncate">
                  {previewDoc.fileName}
                  {previewDoc.capturedAt
                    ? ` • Captured ${new Date(previewDoc.capturedAt).toLocaleString('en-IN')}`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#0A2E6E] hover:bg-[#082458] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  Open Original
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close preview"
                  className="w-8 h-8 rounded-full border border-[#D9E2F1] bg-white inline-flex items-center justify-center text-[#5B6B82] hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-slate-950 flex items-center justify-center p-4 max-h-[75vh]">
              <img
                src={previewDoc.fileUrl}
                alt={getSlotLabel(previewDoc.slot)}
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>

            {previewDoc.gpsLat != null && previewDoc.gpsLng != null && (
              <div className="px-4 py-2.5 bg-emerald-50 border-t border-emerald-100 text-xs font-semibold text-[#0D8A4E] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                Geo-Tagged Coordinates: {previewDoc.gpsLat}, {previewDoc.gpsLng}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
