import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  MapPin,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { ApplicationSummary, OnboardingState, UploadedDocMeta } from '../../types/onboarding';
import { formatINR } from '../../utils/loanCalculator';

export interface ExecutiveDrilldownContext {
  category: 'KPI' | 'MONTHLY' | 'PIPELINE' | 'SLA' | 'STATE' | 'ACTION';
  title: string;
  subtitle: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  statusFilter?: string;
  metrics: Array<{
    label: string;
    value: string;
    tone?: 'default' | 'green' | 'amber' | 'blue';
  }>;
  branchBreakdown?: Array<{ branch: string; sharePct: number; valueLabel: string }>;
}

interface ExecutiveDrilldownModalProps {
  context: ExecutiveDrilldownContext | null;
  isCboRole?: boolean;
  onClose: () => void;
  onNavigateStatus?: (statusFilter?: string) => void;
}

export const ExecutiveDrilldownModal: React.FC<ExecutiveDrilldownModalProps> = ({
  context,
  isCboRole = false,
  onClose,
  onNavigateStatus,
}) => {
  const [cases, setCases] = useState<ApplicationSummary[]>([]);
  const [loadingCases, setLoadingCases] = useState(false);
  const [selectedCase, setSelectedCase] = useState<{
    id: string;
    status: string;
    utrRef: string | null;
    data: OnboardingState;
    documents: UploadedDocMeta[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!context) {
      setCases([]);
      setSelectedCase(null);
      return;
    }
    let active = true;
    setSelectedCase(null);
    setLoadingCases(true);
    api
      .listApplications({
        status: context.statusFilter || 'ALL',
        sort: 'desc',
      })
      .then((res) => {
        if (!active) return;
        setCases(res.applications || []);
      })
      .catch(() => {
        if (active) setCases([]);
      })
      .finally(() => {
        if (active) setLoadingCases(false);
      });
    return () => {
      active = false;
    };
  }, [context]);

  if (!context) return null;

  const openCaseDetail = async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await api.getApplication(id);
      setSelectedCase({
        id: res.id,
        status: res.status,
        utrRef: res.utrRef,
        data: res.data,
        documents: res.documents || [],
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-[#F3F6FB] rounded-t-3xl sm:rounded-3xl max-w-[440px] w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-[#DEE7F6]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Breadcrumb */}
        <div
          className="px-4 py-3.5 text-white shrink-0 flex items-center justify-between gap-2"
          style={{
            background: 'linear-gradient(110deg, #E88673 0%, #9E5593 52%, #34219F 100%)',
          }}
        >
          <div className="min-w-0 flex items-center gap-2">
            {selectedCase && (
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                aria-label="Back to drill-down list"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer min-h-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">
                Overview &rsaquo; {context.title}
                {selectedCase ? ` › ${selectedCase.id}` : ''}
              </p>
              <h3 className="text-sm font-extrabold truncate">
                {selectedCase
                  ? selectedCase.data?.applicantName || selectedCase.id
                  : context.subtitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drill-down"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer min-h-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto flex-1">
          {loadingDetail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#64759A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#131B70]" />
              Loading case dossier...
            </div>
          ) : selectedCase ? (
            /* Level 3: Read-Only Executive Case Dossier */
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#64759A]">
                      Application ID
                    </p>
                    <p className="text-xs font-extrabold text-[#0F172A] tabular-nums">
                      {selectedCase.id}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] border border-[#D5E4FF] text-[#131B70] text-[10px] font-extrabold">
                    {selectedCase.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EEF2F8] text-xs">
                  <div className="rounded-xl bg-[#F7F9FC] p-2.5">
                    <p className="text-[10px] text-[#64759A] font-semibold">Loan Amount</p>
                    <p className="font-extrabold text-[#0F172A] tabular-nums">
                      ₹ {formatINR(selectedCase.data?.loanAmount || 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] p-2.5">
                    <p className="text-[10px] text-[#64759A] font-semibold">CRIF Score</p>
                    <p className="font-extrabold text-[#0D8A4E] tabular-nums">
                      {selectedCase.data?.breResult?.bureauScore || '—'}
                    </p>
                  </div>
                </div>

                {selectedCase.utrRef && (
                  <div className="rounded-xl bg-[#EAF7EC] border border-[#B8F0CB] px-3 py-2 text-[11px] text-[#0D8A4E] font-bold flex items-center justify-between">
                    <span>Disbursed UTR</span>
                    <span className="font-mono">{selectedCase.utrRef}</span>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 space-y-2 text-xs">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#131B70]">
                  KYC &amp; Governance Trail
                </p>
                <div className="flex items-center justify-between py-1 border-b border-[#EEF2F8]">
                  <span className="text-[#64759A]">Applicant Aadhaar</span>
                  <span className="font-bold text-[#0D8A4E]">
                    {selectedCase.data?.faceAuth?.verified
                      ? 'Face RD Verified'
                      : selectedCase.data?.aadhaar?.verified
                        ? 'OTP Verified'
                        : 'Pending'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#EEF2F8]">
                  <span className="text-[#64759A]">Co-Applicant</span>
                  <span className="font-bold text-[#0F172A]">
                    {selectedCase.data?.coApplicant?.name || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-[#EEF2F8]">
                  <span className="text-[#64759A]">AO AOCPV</span>
                  <span className="font-bold text-[#0F172A] inline-flex items-center gap-1">
                    {selectedCase.data?.aocpv?.completedAt ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0D8A4E]" />
                        {selectedCase.data.aocpv.completedBy || 'Completed'}
                      </>
                    ) : (
                      'Pending'
                    )}
                  </span>
                </div>
                {selectedCase.data?.aocpv?.homeGpsLat != null && (
                  <div className="flex items-center justify-between py-1 border-b border-[#EEF2F8]">
                    <span className="text-[#64759A]">Home GPS</span>
                    <span className="font-mono text-[11px] text-[#0D8A4E] inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {selectedCase.data.aocpv.homeGpsLat}, {selectedCase.data.aocpv.homeGpsLng}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between py-1 border-b border-[#EEF2F8]">
                  <span className="text-[#64759A]">BM Decision</span>
                  <span className="font-bold text-[#0F172A] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#131B70]" />
                    {selectedCase.data?.bmDecision
                      ? `${selectedCase.data.bmDecision.decision} (₹${formatINR(selectedCase.data.bmDecision.bmFinalAmount)})`
                      : 'Pending'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#64759A]">BM Video PD</span>
                  <span className="font-bold text-[#0F172A] inline-flex items-center gap-1">
                    <Video className="w-3.5 h-3.5 text-[#131B70]" />
                    {selectedCase.data?.videoPd?.completed ? 'Recorded & Verified' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#3D4E68] inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#1D6CF2]" />
                  Geo-Tagged Documents Captured
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] text-[#131B70] font-extrabold tabular-nums">
                  {selectedCase.documents.length}
                </span>
              </div>
            </div>
          ) : (
            /* Level 2: Slice Breakdown + Live Cases */
            <>
              <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64759A]">
                    {context.primaryMetricLabel}
                  </span>
                  <span className="text-lg font-extrabold text-[#131B70] tabular-nums">
                    {context.primaryMetricValue}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {context.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl bg-[#F7F9FC] border border-[#EEF2F8] p-2.5"
                    >
                      <p className="text-[10px] font-semibold text-[#64759A] truncate">
                        {m.label}
                      </p>
                      <p
                        className={`text-xs font-extrabold tabular-nums mt-0.5 ${
                          m.tone === 'green'
                            ? 'text-[#0D8A4E]'
                            : m.tone === 'amber'
                              ? 'text-[#B45309]'
                              : m.tone === 'blue'
                                ? 'text-[#1D6CF2]'
                                : 'text-[#0F172A]'
                        }`}
                      >
                        {m.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {context.branchBreakdown && context.branchBreakdown.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 space-y-2">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#131B70] inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    Branch Breakdown
                  </p>
                  <div className="space-y-2">
                    {context.branchBreakdown.map((b) => (
                      <div key={b.branch} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#3D4E68]">{b.branch}</span>
                          <span className="font-extrabold text-[#0F172A] tabular-nums">
                            {b.valueLabel} ({b.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#EEF2F8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1D6CF2]"
                            style={{ width: `${b.sharePct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Cases in this Drill-Down */}
              <div className="bg-white rounded-2xl border border-[#D9E2F1] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#131B70]">
                    Live Cases ({cases.length})
                  </p>
                  {!isCboRole && onNavigateStatus && (
                    <button
                      type="button"
                      onClick={() => onNavigateStatus(context.statusFilter)}
                      className="text-[11px] font-bold text-[#1D6CF2] hover:underline cursor-pointer min-h-0"
                    >
                      Open Queue &rsaquo;
                    </button>
                  )}
                </div>

                {loadingCases ? (
                  <div className="py-5 flex items-center justify-center gap-2 text-xs text-[#64759A]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Fetching live cases...
                  </div>
                ) : cases.length === 0 ? (
                  <p className="text-xs text-[#64759A] text-center py-4 bg-[#F7F9FC] rounded-xl border border-dashed border-[#CBD5E1]">
                    No live cases in this filter yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {cases.slice(0, 8).map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => openCaseDetail(app.id)}
                        className="w-full text-left rounded-xl border border-[#DEE7F6] bg-[#F7F9FC] hover:border-[#1D6CF2] hover:bg-[#EEF4FF]/60 p-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] truncate">
                            {app.applicantName || app.enterpriseName || app.mobile}
                          </p>
                          <p className="text-[10.5px] text-[#64759A] truncate tabular-nums">
                            {app.id} &bull; ₹{formatINR(app.loanAmount || app.approvedLimit || 0)}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#D9E2F1] text-[9.5px] font-bold text-[#3D4E68] inline-flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            {app.status}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#64759A]" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
