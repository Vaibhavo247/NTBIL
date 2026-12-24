import React from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FileText,
  Landmark,
  MapPin,
  ShieldCheck,
  User,
  Users,
  ZoomIn,
} from 'lucide-react';
import {
  OnboardingState,
  PersonAddress,
  UploadedDocMeta,
} from '../../types/onboarding';
import { calculateEmi, calculateProcessingFee, formatINR } from '../../utils/loanCalculator';
import { maskAadhaarDisplay } from '../../utils/validators';

export const DOC_SLOT_LABELS: Record<string, string> = {
  customer_selfie: 'Customer Selfie',
  business_image: 'Business Premises Photo',
  storefront: 'Storefront Photo',
  stock_inventory: 'Stock & Inventory',
  cash_counter: 'Cash Counter & Billing',
  selfie_with_merchant: 'Selfie with Merchant',
  business_qr: 'Business QR Code',
  vkyc_snapshot: 'Video KYC Snapshot',
  ro_field_image: 'RO Field Photo',
  aocpv_customer_selfie: 'AOCPV Customer Selfie',
  aocpv_home_image: 'AOCPV Home Photo',
  aocpv_other_image: 'AOCPV Premises / Other Photo',
  aocpv_extra_image: 'AOCPV Additional Photo',
};

const SLOT_ORDER = Object.keys(DOC_SLOT_LABELS);

export function getSlotLabel(slot: string): string {
  return DOC_SLOT_LABELS[slot] || slot.replace(/_/g, ' ');
}

export function isImageDocument(doc: UploadedDocMeta): boolean {
  if (doc.mimeType?.toLowerCase().startsWith('image/')) return true;
  if (/\.(png|jpe?g|webp|gif|bmp|heic|svg)(\?|$)/i.test(doc.fileName || doc.fileUrl || '')) {
    return true;
  }
  return (
    doc.slot !== 'kfs_pdf' &&
    doc.slot !== 'sanction_letter' &&
    doc.slot !== 'agreement_pdf' &&
    Boolean(doc.fileUrl)
  );
}

export function mergeApplicationDocuments(
  dbDocs: UploadedDocMeta[] | undefined,
  stateDocs: Record<string, UploadedDocMeta> | undefined
): UploadedDocMeta[] {
  const bySlot = new Map<string, UploadedDocMeta>();
  for (const doc of Object.values(stateDocs || {})) {
    if (doc && doc.slot && doc.fileUrl) {
      bySlot.set(doc.slot, doc);
    }
  }
  for (const doc of dbDocs || []) {
    if (doc && doc.slot && doc.fileUrl) {
      bySlot.set(doc.slot, doc);
    }
  }
  return Array.from(bySlot.values()).sort((a, b) => {
    const ia = SLOT_ORDER.indexOf(a.slot);
    const ib = SLOT_ORDER.indexOf(b.slot);
    const rankA = ia === -1 ? 999 : ia;
    const rankB = ib === -1 ? 999 : ib;
    if (rankA !== rankB) return rankA - rankB;
    return a.slot.localeCompare(b.slot);
  });
}

function formatAddress(addr?: PersonAddress): string {
  if (!addr) return '';
  return [addr.line1, addr.line2, addr.line3, addr.city, addr.pincode]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN');
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface FieldItemProps {
  label: string;
  value?: React.ReactNode;
  badge?: string;
  badgeTone?: 'green' | 'amber' | 'blue' | 'slate';
  mono?: boolean;
  fullWidth?: boolean;
}

const FieldItem: React.FC<FieldItemProps> = ({
  label,
  value,
  badge,
  badgeTone = 'slate',
  mono = false,
  fullWidth = false,
}) => {
  const badgeClasses =
    badgeTone === 'green'
      ? 'bg-emerald-50 text-[#0D8A4E] border-emerald-200'
      : badgeTone === 'amber'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : badgeTone === 'blue'
          ? 'bg-blue-50 text-[#1D6CF2] border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

  const display =
    value === undefined || value === null || value === '' ? '—' : value;

  return (
    <div
      className={`rounded-xl bg-[#F8FAFC] border border-[#E6EEF8] px-3 py-2 ${
        fullWidth ? 'col-span-full sm:col-span-2 lg:col-span-3' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] truncate">
          {label}
        </dt>
        {badge && (
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0 ${badgeClasses}`}
          >
            {badge}
          </span>
        )}
      </div>
      <dd
        className={`mt-0.5 text-[12px] font-semibold text-[#0F172A] break-words ${
          mono ? 'font-mono' : ''
        }`}
      >
        {display}
      </dd>
    </div>
  );
};

interface DossierSectionProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

const DossierSection: React.FC<DossierSectionProps> = ({ title, icon, children }) => (
  <section className="rounded-xl border border-[#E2EAF4] bg-white p-3.5">
    <div className="flex items-center gap-1.5 mb-2.5 pb-1.5 border-b border-[#F1F5F9]">
      <span className="text-[#0A2E6E]">{icon}</span>
      <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F1E3D]">
        {title}
      </h3>
    </div>
    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{children}</dl>
  </section>
);

interface UnderwriterApplicationDossierProps {
  appId: string;
  mobile: string;
  utrRef: string | null;
  data: OnboardingState;
  documents: UploadedDocMeta[];
  actionBusy: boolean;
  onRoImageUpload: (id: string, file: File) => void;
  onPreviewDoc: (doc: UploadedDocMeta) => void;
}

export const UnderwriterApplicationDossier: React.FC<UnderwriterApplicationDossierProps> = ({
  appId,
  mobile,
  utrRef,
  data: d,
  documents,
  actionBusy,
  onRoImageUpload,
  onPreviewDoc,
}) => {
  const mergedDocs = mergeApplicationDocuments(documents, d.documents);
  const loanPrincipal = d.loanAmount || d.approvedLimit || 105000;
  const tenure = d.tenureMonths || 36;
  const rate = d.interestRate || d.breResult?.interestRate || 20;
  const emi = calculateEmi(loanPrincipal, rate, tenure);
  const processingFee =
    d.breResult?.processingFee ?? calculateProcessingFee(loanPrincipal, true);

  const applicantMobile = d.mobile?.value || mobile;
  const applicantAddr = formatAddress(d.currentAddress);
  const coApplicantAddr = formatAddress(d.coApplicant?.currentAddress);
  const nomineeAddr = d.savingsAccount
    ? [
        d.savingsAccount.nomineeStreetName,
        d.savingsAccount.nomineeAddressLine,
        d.savingsAccount.nomineeLandmark,
        d.savingsAccount.nomineeCity,
        d.savingsAccount.nomineeState,
        d.savingsAccount.nomineePostCode,
      ]
        .map((v) => (v || '').trim())
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <div className="py-4 space-y-3">
      {/* 1. Uploaded Images & Geo-Tagged Captures */}
      <section className="rounded-xl border border-[#DCE6F5] bg-[#F7FAFF] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F1E3D]">
              Uploaded Images &amp; Geo-Tagged Captures ({mergedDocs.length})
            </p>
            <p className="text-[10.5px] text-[#5B6B82]">
              Click any captured photo to inspect full resolution, GPS coordinates &amp; timestamp
            </p>
          </div>
          <label className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[#0A2E6E] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 shadow-2xs">
            Upload RO Photo
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={actionBusy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onRoImageUpload(appId, f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {mergedDocs.length === 0 ? (
          <p className="text-xs text-slate-400">No images or documents uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {mergedDocs.map((doc) => {
              const isImg = isImageDocument(doc);
              return (
                <div
                  key={`${doc.slot}-${doc.id}`}
                  className="rounded-xl border border-[#DEE7F6] bg-white p-2.5 flex flex-col justify-between hover:border-[#1D6CF2] transition-colors"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => (isImg ? onPreviewDoc(doc) : window.open(doc.fileUrl, '_blank', 'noreferrer'))}
                      className="group relative w-full h-28 rounded-lg overflow-hidden bg-[#EEF4FF] mb-2 cursor-pointer block"
                      title={isImg ? 'Click to view full image' : 'Open file'}
                    >
                      {isImg ? (
                        <>
                          <img
                            src={doc.fileUrl}
                            alt={getSlotLabel(doc.slot)}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <span className="opacity-0 group-hover:opacity-100 px-2 py-1 rounded-full bg-white/95 text-[#0A2E6E] text-[10px] font-bold inline-flex items-center gap-1 shadow">
                              <ZoomIn className="w-3 h-3" />
                              Inspect
                            </span>
                          </span>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#0A2E6E]">
                          <FileText className="w-7 h-7" />
                        </div>
                      )}
                    </button>

                    <p className="text-[11px] font-extrabold text-[#0F172A] truncate">
                      {getSlotLabel(doc.slot)}
                    </p>
                    <p className="text-[10px] text-[#64748B] truncate" title={doc.fileName}>
                      {doc.fileName}
                      {formatBytes(doc.sizeBytes) ? ` • ${formatBytes(doc.sizeBytes)}` : ''}
                    </p>
                    {doc.gpsLat != null && doc.gpsLng != null && (
                      <p className="text-[10px] text-[#0D8A4E] inline-flex items-center gap-0.5 mt-0.5 font-semibold">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        {doc.gpsLat}, {doc.gpsLng}
                      </p>
                    )}
                    {doc.capturedAt && (
                      <p className="text-[9.5px] text-[#64748B] mt-0.5 truncate">
                        {formatDateTime(doc.capturedAt)}
                      </p>
                    )}
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[10px] font-bold">
                    {isImg && (
                      <button
                        type="button"
                        onClick={() => onPreviewDoc(doc)}
                        className="text-[#0A2E6E] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <ZoomIn className="w-3 h-3" />
                        Preview
                      </button>
                    )}
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1D6CF2] hover:underline inline-flex items-center gap-0.5 ml-auto"
                    >
                      Open
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Applicant Contact, KYC & Address Inputs */}
      <DossierSection
        title="Applicant Contact, KYC &amp; Address Inputs"
        icon={<User className="w-3.5 h-3.5" />}
      >
        <FieldItem label="Applicant Full Name" value={d.applicantName} />
        <FieldItem
          label="Primary Mobile"
          value={applicantMobile ? `+91 ${applicantMobile}` : ''}
          badge={d.mobile?.verified ? 'OTP Verified' : 'Unverified'}
          badgeTone={d.mobile?.verified ? 'green' : 'amber'}
          mono
        />
        <FieldItem
          label="Email Address"
          value={d.email?.value}
          badge={d.email?.verified ? 'OTP Verified' : d.email?.value ? 'Unverified' : undefined}
          badgeTone={d.email?.verified ? 'green' : 'amber'}
        />
        <FieldItem
          label="PAN Number"
          value={d.panNumber}
          badge={d.panVerified ? 'Verified' : undefined}
          badgeTone={d.panVerified ? 'green' : 'slate'}
          mono
        />
        <FieldItem
          label="Aadhaar / VID (Masked)"
          value={d.aadhaar?.value ? maskAadhaarDisplay(d.aadhaar.value) : ''}
          badge={
            d.aadhaar?.verified
              ? 'eKYC Verified'
              : d.aadhaarConsent
                ? 'Consent Given'
                : undefined
          }
          badgeTone={d.aadhaar?.verified ? 'green' : 'blue'}
          mono
        />
        <FieldItem
          label="DOB &amp; Gender"
          value={[d.dob, d.gender || d.personalInfo?.gender].filter(Boolean).join(' • ')}
        />
        <FieldItem
          label="Permanent Address"
          value={d.permanentAddress}
          fullWidth
        />
        <FieldItem
          label="Current Address"
          value={applicantAddr}
          badge={d.sameAsPermanent ? 'Same as Permanent' : 'Custom Address'}
          badgeTone="slate"
          fullWidth
        />
      </DossierSection>

      {/* 3. Co-Applicant KYC & Address Inputs */}
      <DossierSection
        title="Co-Applicant KYC &amp; Address Inputs"
        icon={<Users className="w-3.5 h-3.5" />}
      >
        <FieldItem label="Co-Applicant Name" value={d.coApplicant?.name} />
        <FieldItem label="Relationship" value={d.coApplicant?.relationship} />
        <FieldItem label="Co-Applicant Mobile" value={d.coApplicant?.mobile ? `+91 ${d.coApplicant.mobile}` : ''} mono />
        <FieldItem label="Co-Applicant Email" value={d.coApplicant?.email} />
        <FieldItem
          label="Co-Applicant PAN"
          value={d.coApplicant?.panNumber}
          badge={d.coApplicant?.panVerified ? 'Verified' : undefined}
          badgeTone={d.coApplicant?.panVerified ? 'green' : 'slate'}
          mono
        />
        <FieldItem
          label="Co-Applicant Aadhaar (Masked)"
          value={
            d.coApplicant?.aadhaar?.value
              ? maskAadhaarDisplay(d.coApplicant.aadhaar.value)
              : ''
          }
          badge={d.coApplicant?.aadhaar?.verified ? 'Verified' : undefined}
          badgeTone={d.coApplicant?.aadhaar?.verified ? 'green' : 'slate'}
          mono
        />
        <FieldItem
          label="Co-Applicant DOB &amp; Gender"
          value={[d.coApplicant?.dob, d.coApplicant?.gender].filter(Boolean).join(' • ')}
        />
        <FieldItem
          label="Co-Applicant Permanent Address"
          value={d.coApplicant?.permanentAddress}
          fullWidth
        />
        <FieldItem
          label="Co-Applicant Current Address"
          value={coApplicantAddr}
          badge={
            d.coApplicant?.sameAsApplicantAddress
              ? 'Same as Applicant'
              : d.coApplicant?.sameAsPermanent
                ? 'Same as Permanent'
                : undefined
          }
          badgeTone="slate"
          fullWidth
        />
      </DossierSection>

      {/* 4. Personal, Family & Business Occupation Inputs */}
      <DossierSection
        title="Personal, Family &amp; Occupation Inputs"
        icon={<Building2 className="w-3.5 h-3.5" />}
      >
        <FieldItem
          label="Title &amp; Gender"
          value={[d.personalInfo?.title, d.personalInfo?.gender || d.gender]
            .filter(Boolean)
            .join(' • ')}
        />
        <FieldItem label="Father's Name" value={d.personalInfo?.fatherName} />
        <FieldItem label="Mother's Name" value={d.personalInfo?.motherName} />
        <FieldItem label="Marital Status" value={d.personalInfo?.maritalStatus} />
        <FieldItem label="Occupation Type" value={d.personalInfo?.occupationType} />
        <FieldItem label="Employment Status" value={d.personalInfo?.employeeStatus} />
        <FieldItem label="Annual Income" value={d.personalInfo?.annualIncome} />
        <FieldItem label="Purpose of Loan" value={d.personalInfo?.purposeOfLoan} />
      </DossierSection>

      {/* 5. BRE Eligibility, Loan Terms & AOCPV */}
      <DossierSection
        title="Loan Terms, BRE Evaluation &amp; AOCPV"
        icon={<ShieldCheck className="w-3.5 h-3.5" />}
      >
        <FieldItem
          label="Requested / Sanction Amount"
          value={`₹ ${formatINR(loanPrincipal)}`}
          badge={d.downsizeDetails?.isDownsized ? 'Downsized' : undefined}
          badgeTone={d.downsizeDetails?.isDownsized ? 'amber' : 'slate'}
        />
        <FieldItem
          label="Approved BRE Limit"
          value={d.approvedLimit || d.breResult?.approvedLimit ? `₹ ${formatINR(d.breResult?.approvedLimit || d.approvedLimit)}` : ''}
        />
        <FieldItem
          label="Tenure, Rate &amp; Monthly EMI"
          value={`${tenure} mo @ ${rate}% p.a. • EMI ₹ ${formatINR(emi)}`}
        />
        <FieldItem label="Processing Fee (incl. GST)" value={`₹ ${formatINR(processingFee)}`} />
        <FieldItem
          label="BRE Decision &amp; Bureau Score"
          value={
            d.breResult
              ? `${d.breResult.decision} (CRIF: ${d.breResult.bureauScore})`
              : d.termsAccepted
                ? 'Consent Accepted (Pending BRE)'
                : ''
          }
          badge={d.breResult?.decision}
          badgeTone={
            d.breResult?.decision === 'APPROVED'
              ? 'green'
              : d.breResult?.decision === 'DECLINED'
                ? 'amber'
                : 'slate'
          }
        />
        <FieldItem
          label="AOCPV Field Verification (AO Desk)"
          value={
            d.aocpv?.completedAt
              ? `${d.aocpv.completedBy || 'AO Field Officer'} • ${
                  d.aocpv.remarks || 'Verified with live photos'
                }`
              : d.aocpv?.verifiedRoImages
                ? `RO Images Verified — ${d.aocpv.remarks || 'Pending AO submission'}`
                : 'Pending AO Verification'
          }
          badge={d.aocpv?.completedAt ? 'AO Verified' : undefined}
          badgeTone={d.aocpv?.completedAt ? 'green' : 'amber'}
        />
        <FieldItem
          label="Home Image GPS (Lat, Lng)"
          value={(() => {
            const homeDoc = mergedDocs.find((doc) => doc.slot === 'aocpv_home_image');
            const lat = d.aocpv?.homeGpsLat ?? homeDoc?.gpsLat;
            const lng = d.aocpv?.homeGpsLng ?? homeDoc?.gpsLng;
            return lat != null && lng != null ? `${lat}, ${lng}` : '';
          })()}
          badge={
            d.aocpv?.homeGpsLat != null ||
            mergedDocs.some((doc) => doc.slot === 'aocpv_home_image' && doc.gpsLat != null)
              ? 'Geo-Tagged'
              : undefined
          }
          badgeTone="green"
          mono
        />
        {d.downsizeDetails?.isDownsized && (
          <FieldItem
            label="Loan Downsize Reason &amp; Remarks"
            value={`From ₹${formatINR(d.downsizeDetails.originalAmount)} to ₹${formatINR(
              d.downsizeDetails.revisedAmount
            )} • ${d.downsizeDetails.reason}${
              d.downsizeDetails.remarks ? ` (${d.downsizeDetails.remarks})` : ''
            }`}
            badgeTone="amber"
            fullWidth
          />
        )}
        {d.bmDecision && (
          <FieldItem
            label="Branch Manager (BM) Decision"
            value={`${d.bmDecision.decision} by ${d.bmDecision.decidedBy} • Final ₹${formatINR(
              d.bmDecision.bmFinalAmount
            )} (RO ₹${formatINR(d.bmDecision.roSelectedAmount)} → AO ₹${formatINR(
              d.bmDecision.aoApprovedAmount
            )}) • ${d.bmDecision.reason}`}
            badge={d.bmDecision.decision}
            badgeTone={d.bmDecision.decision === 'APPROVED' ? 'green' : 'amber'}
            fullWidth
          />
        )}
        {d.breResult?.rules && d.breResult.rules.length > 0 && (
          <div className="col-span-full rounded-xl bg-[#F8FAFC] border border-[#E6EEF8] px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
              BRE Rule Breakdown ({d.breResult.rules.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {d.breResult.rules.map((r) => (
                <span
                  key={r.id}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                    r.passed
                      ? 'bg-emerald-50 text-[#0D8A4E] border-emerald-200'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {r.label.replace(/cibil/gi, 'CRIF')}: {r.detail.replace(/cibil/gi, 'CRIF')}
                </span>
              ))}
            </div>
          </div>
        )}
      </DossierSection>

      {/* 6. Bank, Savings Account & Auto-Debit (e-NACH) Inputs */}
      <DossierSection
        title="Bank Details, Savings Account &amp; Auto-Debit (e-NACH)"
        icon={<Landmark className="w-3.5 h-3.5" />}
      >
        <FieldItem
          label="Disbursal Account Mode"
          value={
            d.savingsAccount?.mode === 'open_suryoday'
              ? 'New Suryoday Digital Savings Account'
              : 'Existing Bank Account'
          }
        />
        <FieldItem label="Bank Name" value={d.bankDetails?.bankName} />
        <FieldItem label="Account Type" value={d.bankDetails?.accountType} />
        <FieldItem label="Account Number" value={d.bankDetails?.accountNumber} mono />
        <FieldItem label="IFSC Code" value={d.bankDetails?.ifscCode} mono />
        <FieldItem label="Branch Name" value={d.bankDetails?.branchName} />
        <FieldItem label="Penny Drop Reference" value={d.bankDetails?.pennyDropRef} mono />
        <FieldItem
          label="e-NACH Auto-Debit"
          value={
            d.autoDebitEnabled
              ? d.mandateId
                ? `Enabled (Mandate: ${d.mandateId})`
                : 'Enabled'
              : 'Not enabled'
          }
          badge={d.autoDebitEnabled ? 'Active' : 'Pending'}
          badgeTone={d.autoDebitEnabled ? 'green' : 'amber'}
          mono={Boolean(d.mandateId)}
        />
        {d.savingsAccount && (
          <>
            <FieldItem
              label="Savings Product &amp; Request Ref"
              value={`${d.savingsAccount.productCode} — ${d.savingsAccount.productName}${
                d.savingsAccount.accountRequestRef
                  ? ` (${d.savingsAccount.accountRequestRef})`
                  : ''
              }`}
            />
            <FieldItem
              label="Created Suryoday Account No."
              value={d.savingsAccount.createdAccountNumber}
              mono
            />
            <FieldItem
              label="Banking Channels Selected"
              value={[
                d.savingsAccount.debitCardRequired ? 'Debit Card' : null,
                d.savingsAccount.internetBanking ? 'Internet Banking' : null,
                d.savingsAccount.mobileBanking ? 'Mobile Banking' : null,
              ]
                .filter(Boolean)
                .join(', ')}
            />
            {d.savingsAccount.addNominee && (
              <>
                <FieldItem
                  label="Nominee Name, Age &amp; Relation"
                  value={[
                    d.savingsAccount.nomineeName,
                    d.savingsAccount.nomineeAge ? `Age ${d.savingsAccount.nomineeAge}` : '',
                    d.savingsAccount.nomineeRelationship,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                />
                {d.savingsAccount.appointeeName && (
                  <FieldItem
                    label="Appointee Details"
                    value={[
                      d.savingsAccount.appointeeName,
                      d.savingsAccount.appointeeAge ? `Age ${d.savingsAccount.appointeeAge}` : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  />
                )}
                <FieldItem label="Nominee Address" value={nomineeAddr} fullWidth />
              </>
            )}
          </>
        )}
      </DossierSection>

      {/* 7. eSign (Leegality / Protean) & Disbursal Inputs */}
      <DossierSection
        title="eSign (Leegality / Protean) &amp; Disbursal Status"
        icon={<FileCheck2 className="w-3.5 h-3.5" />}
      >
        <FieldItem
          label="Sign Method &amp; Gateway"
          value={[
            d.esign?.signMethod ? d.esign.signMethod.toUpperCase() : '',
            d.esign?.proteanGatewayMode ? `Protean (${d.esign.proteanGatewayMode})` : '',
          ]
            .filter(Boolean)
            .join(' • ')}
        />
        <FieldItem label="Signer Name" value={d.esign?.signerName} />
        <FieldItem
          label="Protean Aadhaar (Masked)"
          value={
            d.esign?.proteanAadhaar
              ? maskAadhaarDisplay(d.esign.proteanAadhaar)
              : ''
          }
          mono
        />
        <FieldItem
          label="Applicant eSign"
          value={d.esign?.applicantSigned ? d.esign.applicantTxnId || 'Signed' : 'Pending'}
          badge={d.esign?.applicantSigned ? 'Signed' : 'Pending'}
          badgeTone={d.esign?.applicantSigned ? 'green' : 'amber'}
          mono={Boolean(d.esign?.applicantTxnId)}
        />
        <FieldItem
          label="Co-Applicant eSign"
          value={d.esign?.coApplicantSigned ? d.esign.coApplicantTxnId || 'Signed' : 'Pending'}
          badge={d.esign?.coApplicantSigned ? 'Signed' : 'Pending'}
          badgeTone={d.esign?.coApplicantSigned ? 'green' : 'amber'}
          mono={Boolean(d.esign?.coApplicantTxnId)}
        />
        <FieldItem
          label="Agreement eSign TXN &amp; UIDAI Code"
          value={[d.esign?.esignTxnId || d.esign?.proteanEspTxnId, d.esign?.uidaiAuthCode]
            .filter(Boolean)
            .join(' • ')}
          badge={d.esign?.signed ? 'Dual Signed' : undefined}
          badgeTone={d.esign?.signed ? 'green' : 'slate'}
          mono
        />
        <FieldItem
          label="Disbursal UTR Reference"
          value={utrRef || d.utrRef}
          badge={utrRef || d.utrRef ? 'Disbursed' : undefined}
          badgeTone="green"
          mono
        />
        <FieldItem
          label="Consent Checkboxes"
          value={[
            d.aadhaarConsent ? 'Aadhaar eKYC Consent' : null,
            d.termsAccepted ? 'BRE Terms' : null,
            d.esign?.consentChecked ? 'eSign Consent' : null,
          ]
            .filter(Boolean)
            .join(', ')}
        />
        <FieldItem
          label="Mandate / Card Preview"
          value={
            <span className="inline-flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-[#0A2E6E]" />
              {d.bankDetails?.bankName || '—'}
            </span>
          }
        />
      </DossierSection>
    </div>
  );
};
