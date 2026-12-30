import {
  ApplicationStatusCounts,
  ApplicationSummary,
  AuthSession,
  DashboardSummary,
  OnboardingState,
  ScreenId,
  UploadedDocMeta,
  VideoPdState,
} from '../types/onboarding';

const API_BASE = ((import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '').replace(
  /\/+$/,
  ''
);

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(resolveApiUrl(url), options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login(username: string, password: string) {
    return request<{ ok: boolean; user: AuthSession }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  },

  sendOtp(channel: 'mobile' | 'email' | 'aadhaar' | 'protean' | 'leegality', target: string) {
    return request<{
      sessionId: string;
      channel: string;
      target: string;
      expiresInSeconds: number;
      sandboxOtp?: string;
    }>('/api/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, target }),
    });
  },

  verifyOtp(sessionId: string, code: string) {
    return request<{ verified: boolean; sessionId: string }>('/api/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, code }),
    });
  },

  verifyPan(pan: string, role: 'applicant' | 'coApplicant' = 'applicant') {
    return request<{
      valid: boolean;
      pan: string;
      applicantName: string;
      permanentAddress: string;
      dob: string;
      gender: 'Male' | 'Female' | 'Other';
    }>('/api/kyc/verify-pan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pan, role }),
    });
  },

  getFaceRdOptions(aadhaarOrVid: string, role: 'applicant' | 'coApplicant' = 'applicant') {
    return request<{
      txnId: string;
      pidOptionsXml: string;
      env: 'P' | 'PP';
      packageName: string;
      intentAction: string;
    }>('/api/kyc/face-rd/options', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aadhaarOrVid, role }),
    });
  },

  verifyFaceRd(payload: {
    aadhaarOrVid: string;
    txnId: string;
    pidDataXml?: string;
    sandbox?: boolean;
    role?: 'applicant' | 'coApplicant';
  }) {
    return request<{
      verified: boolean;
      txnId: string;
      mode: 'native-rd' | 'sandbox';
      errCode: string;
      errInfo: string;
      verifiedAt: string;
    }>('/api/kyc/face-rd/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  evaluateBre(payload: {
    applicationId: string;
    applicantPan: string;
    applicantAadhaar: string;
    applicantDob: string;
    applicantPincode: string;
    coApplicantPan: string;
    coApplicantAadhaar: string;
    coApplicantDob: string;
    coApplicantPincode: string;
  }) {
    return request<{
      eligible: boolean;
      decision: 'APPROVED' | 'DECLINED';
      bureauScore: number;
      approvedLimit: number;
      minLoan: number;
      processingFee: number;
      interestRate: number;
      rules: Array<{ id: string; label: string; passed: boolean; detail: string }>;
      evaluatedAt: string;
    }>('/api/bre/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  checkEligibility(panNumber: string, aadhaarNumber: string) {
    return request<{
      eligible: boolean;
      approvedLimit: number;
      minLoan: number;
      processingFee: number;
      interestRate: number;
    }>('/api/kyc/check-eligibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ panNumber, aadhaarNumber }),
    });
  },

  verifyUdyam(udyamNumber: string) {
    return request<{
      valid: boolean;
      udyamNumber: string;
      enterpriseName: string;
      entityType: string;
      incorporationDate: string;
      registrationDate: string;
      businessAddress: string;
      businessPincode: string;
    }>('/api/udyam/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ udyamNumber }),
    });
  },

  createApplication(mobile: string, data: Partial<OnboardingState>, currentStep: string) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: string;
      approvedLimit: number;
      data: OnboardingState;
    }>('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile, data, currentStep }),
    });
  },

  listApplications(params?: {
    q?: string;
    status?: string;
    role?: string;
    dateRange?: 'all' | 'today' | '7d' | '30d' | 'custom';
    fromDate?: string;
    toDate?: string;
    sort?: 'asc' | 'desc';
  }) {
    const sp = new URLSearchParams();
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
    if (params?.role) sp.set('role', params.role);
    if (params?.dateRange && params.dateRange !== 'all') sp.set('dateRange', params.dateRange);
    if (params?.fromDate) sp.set('fromDate', params.fromDate);
    if (params?.toDate) sp.set('toDate', params.toDate);
    if (params?.sort) sp.set('sort', params.sort);
    const qs = sp.toString();
    return request<{
      applications: ApplicationSummary[];
      total: number;
      totalAll: number;
      countsByStatus: ApplicationStatusCounts;
    }>(`/api/applications${qs ? `?${qs}` : ''}`);
  },

  getDashboardSummary(params?: { period?: string; branch?: string }) {
    const sp = new URLSearchParams();
    if (params?.period) sp.set('period', params.period);
    if (params?.branch) sp.set('branch', params.branch);
    const qs = sp.toString();
    return request<DashboardSummary>(`/api/dashboard/summary${qs ? `?${qs}` : ''}`);
  },

  lookupApplication(params: { mobile?: string; id?: string }) {
    const query = params.id
      ? `id=${encodeURIComponent(params.id)}`
      : `mobile=${encodeURIComponent(params.mobile || '')}`;
    return request<{
      id: string;
      mobile: string;
      status: OnboardingState['status'];
      currentStep: string;
      utrRef: string | null;
      data: OnboardingState;
      documents: UploadedDocMeta[];
    }>(`/api/applications/lookup?${query}`);
  },

  getApplication(id: string) {
    return request<{
      id: string;
      mobile: string;
      status: OnboardingState['status'];
      currentStep: string;
      utrRef: string | null;
      data: OnboardingState;
      documents: UploadedDocMeta[];
    }>(`/api/applications/${encodeURIComponent(id)}`);
  },

  saveProgress(id: string, data: Partial<OnboardingState>, currentStep?: string) {
    return request<{ id: string; status: OnboardingState['status']; currentStep: string }>(
      `/api/applications/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, currentStep }),
      }
    );
  },

  async uploadDocument(
    applicationId: string,
    slot: string,
    file: File | Blob,
    fileName: string,
    gps?: { lat: number; lng: number; accuracy: number } | null
  ): Promise<UploadedDocMeta> {
    const form = new FormData();
    form.append('file', file, fileName);
    form.append('slot', slot);
    if (gps) {
      form.append('gpsLat', String(gps.lat));
      form.append('gpsLng', String(gps.lng));
      form.append('gpsAccuracy', String(gps.accuracy));
    }
    return request<UploadedDocMeta>(
      `/api/applications/${encodeURIComponent(applicationId)}/documents`,
      {
        method: 'POST',
        body: form,
      }
    );
  },

  lookupIfsc(code: string) {
    return request<{
      ifsc: string;
      bank: string;
      branch: string;
      address: string;
      source: string;
    }>(`/api/bank/ifsc/${encodeURIComponent(code)}`);
  },

  pennyDrop(payload: {
    applicationId: string;
    bankName: string;
    ifscCode: string;
    accountNumber: string;
  }) {
    return request<{
      verified: boolean;
      pennyDropRef: string;
      accountHolderName: string;
      status: string;
    }>('/api/bank/penny-drop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  openSavingsAccount(payload: {
    applicationId: string;
    productCode: '1010' | '1015';
    productName: string;
    addNominee: boolean;
    nomineeName: string;
    nomineeAge: string;
    nomineeRelationship: string;
    appointeeName: string;
    appointeeAge: string;
    nomineeStreetName: string;
    nomineeAddressLine: string;
    nomineeLandmark: string;
    nomineePostCode: string;
    nomineeCity: string;
    nomineeState: string;
    debitCardRequired: boolean;
    internetBanking: boolean;
    mobileBanking: boolean;
  }) {
    return request<{
      created: boolean;
      message: string;
      accountRequestRef: string;
      pennyDropRef: string;
      bankName: string;
      ifscCode: string;
      branchName: string;
      accountType: string;
      accountNumber: string;
      productCode: '1010' | '1015';
      productName: string;
    }>('/api/bank/open-savings-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  registerMandate(payload: { applicationId: string; maxAmount: number; emiAmount: number }) {
    return request<{
      mandateId: string;
      status: string;
      debitDay: string;
      npciApproved: boolean;
    }>('/api/mandate/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  initiateProteanEsign(payload: {
    applicationId: string;
    role: 'applicant' | 'coApplicant';
    signerName: string;
    aadhaarOrVid: string;
    authMethod: 'otp' | 'biometric';
    authorized: boolean;
  }) {
    return request<{
      sessionId: string;
      espTxnId: string;
      aspId: string;
      aadhaarMasked: string;
      docHash: string;
      gatewayMode: 'live' | 'sandbox';
      expiresInSeconds: number;
      sandboxOtp?: string;
    }>('/api/protean/esign/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  resendProteanOtp(payload: { sessionId?: string; espTxnId?: string }) {
    return request<{
      sessionId: string;
      expiresInSeconds: number;
      sandboxOtp?: string;
    }>('/api/protean/esign/resend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  verifyProteanEsign(payload: {
    applicationId: string;
    sessionId: string;
    espTxnId?: string;
    otp: string;
    role?: 'applicant' | 'coApplicant';
    method?: string;
    signerName?: string;
  }) {
    return request<{
      signed: boolean;
      roleSigned?: boolean;
      esignTxnId: string;
      espTxnId: string;
      uidaiAuthCode: string;
      certificateSerial: string;
      gatewayMode: 'live' | 'sandbox';
      status: OnboardingState['status'];
      submittedAt: string;
    }>('/api/protean/esign/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getProteanEsignStatus(applicationId: string) {
    return request<{
      applicationId: string;
      gatewayMode: 'live' | 'sandbox';
      aspId: string;
      transactions: Array<{
        id: string;
        role: string;
        signerName: string;
        aadhaarMasked: string;
        espTxnId: string;
        authMethod: string;
        docHash: string;
        gatewayMode: string;
        status: string;
        uidaiAuthCode?: string;
        certificateSerial?: string;
        createdAt: string;
        signedAt?: string;
      }>;
    }>(`/api/protean/esign/status/${encodeURIComponent(applicationId)}`);
  },

  completeEsign(payload: {
    applicationId: string;
    role?: 'applicant' | 'coApplicant';
    method: string;
    signerName: string;
  }) {
    return request<{
      signed: boolean;
      roleSigned?: boolean;
      esignTxnId: string;
      status: OnboardingState['status'];
      submittedAt: string;
    }>('/api/esign/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  sendToAocpv(id: string, data: Partial<OnboardingState>) {
    return request<{ id: string; status: OnboardingState['status']; currentStep: string }>(
      `/api/applications/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data,
          currentStep: 'aocpv-verification',
          status: 'PENDING_AOCPV',
        }),
      }
    );
  },

  submitAoAocpv(
    id: string,
    payload: {
      verifiedRoImages: boolean;
      remarks: string;
      completedBy?: string;
      homeGpsLat?: number | null;
      homeGpsLng?: number | null;
      homeGpsAccuracy?: number | null;
      finalize?: boolean;
      loanAmount?: number;
      downsizeDetails?: OnboardingState['downsizeDetails'];
    }
  ) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: ScreenId;
      data: OnboardingState;
      updatedAt: string;
    }>(`/api/ao/applications/${encodeURIComponent(id)}/submit-aocpv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  submitBmDecision(
    id: string,
    payload: {
      decision: 'APPROVED' | 'REJECTED';
      finalAmount?: number;
      reason?: string;
      decidedBy?: string;
    }
  ) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: ScreenId;
      data: OnboardingState;
      updatedAt: string;
    }>(`/api/bm/applications/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  sendBackToRo(
    id: string,
    payload: {
      reason: string;
      targetStep?: ScreenId;
      sentBackBy?: string;
    }
  ) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: ScreenId;
      data: OnboardingState;
      updatedAt: string;
    }>(`/api/ao/applications/${encodeURIComponent(id)}/send-back-to-ro`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  sendBackToAo(
    id: string,
    payload: {
      reason: string;
      targetStep?: 'aocpv-verification' | 'post-aocpv-loan-summary';
      sentBackBy?: string;
    }
  ) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: ScreenId;
      data: OnboardingState;
      updatedAt: string;
    }>(`/api/bm/applications/${encodeURIComponent(id)}/send-back-to-ao`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  async submitBmVideoPd(
    id: string,
    payload: {
      blob: Blob;
      fileName: string;
      conductedBy?: string;
      remarks?: string;
      durationSec?: number;
      gps?: { lat: number; lng: number; accuracy: number } | null;
      checklist?: {
        identityConfirmed: boolean;
        termsExplained: boolean;
        businessConfirmed: boolean;
      };
    }
  ): Promise<{ id: string; videoPd: VideoPdState; document: UploadedDocMeta }> {
    const form = new FormData();
    form.append('file', payload.blob, payload.fileName);
    if (payload.conductedBy) form.append('conductedBy', payload.conductedBy);
    if (payload.remarks) form.append('remarks', payload.remarks);
    if (payload.durationSec != null) form.append('durationSec', String(payload.durationSec));
    if (payload.gps) {
      form.append('gpsLat', String(payload.gps.lat));
      form.append('gpsLng', String(payload.gps.lng));
      form.append('gpsAccuracy', String(payload.gps.accuracy));
    }
    if (payload.checklist) {
      form.append('identityConfirmed', String(payload.checklist.identityConfirmed));
      form.append('termsExplained', String(payload.checklist.termsExplained));
      form.append('businessConfirmed', String(payload.checklist.businessConfirmed));
    }

    const res = await fetch(
      resolveApiUrl(`/api/bm/applications/${encodeURIComponent(id)}/video-pd`),
      {
        method: 'POST',
        body: form,
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'Failed to upload Video PD.');
    }
    return data as { id: string; videoPd: VideoPdState; document: UploadedDocMeta };
  },

  listUnderwriterApplications() {
    return request<{
      applications: Array<{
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
      }>;
    }>('/api/underwriter/applications');
  },

  approveApplication(id: string) {
    return request<{ id: string; status: string; utrRef: string }>(
      `/api/underwriter/applications/${encodeURIComponent(id)}/approve`,
      { method: 'POST' }
    );
  },

  rejectApplication(id: string, reason: string) {
    return request<{ id: string; status: string }>(
      `/api/underwriter/applications/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }
    );
  },

  sendBackApplication(
    id: string,
    payload: { targetStep: ScreenId; reason: string; roName?: string }
  ) {
    return request<{
      id: string;
      status: OnboardingState['status'];
      currentStep: ScreenId;
      data: OnboardingState;
      updatedAt: string;
    }>(`/api/underwriter/applications/${encodeURIComponent(id)}/send-back`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
};
