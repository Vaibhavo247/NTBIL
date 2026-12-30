export type ScreenId =
  | 'contact-verification'
  | 'applicant-kyc'
  | 'applicant-address'
  | 'co-applicant-kyc'
  | 'co-applicant-address'
  | 'bre-check'
  | 'upload-images'
  | 'more-business-images'
  | 'select-loan-amount'
  | 'review-loan-summary'
  | 'aocpv-verification'
  | 'post-aocpv-loan-summary'
  | 'bm-review'
  | 'personal-info'
  | 'bank-method'
  | 'open-savings-account'
  | 'select-bank-account'
  | 'account-verification'
  | 'enable-auto-debit'
  | 'kfs-sanction-agreement'
  | 'leegality-identity'
  | 'leegality-preview'
  | 'leegality-method'
  | 'protean-aadhaar'
  | 'protean-otp'
  | 'leegality-signed'
  | 'application-review'
  | 'loan-disbursed';

export const SCREEN_PATHS: Record<ScreenId, string> = {
  'contact-verification': '/apply/contact',
  'applicant-kyc': '/apply/applicant-kyc',
  'applicant-address': '/apply/applicant-address',
  'co-applicant-kyc': '/apply/co-applicant-kyc',
  'co-applicant-address': '/apply/co-applicant-address',
  'bre-check': '/apply/bre',
  'upload-images': '/apply/images',
  'more-business-images': '/apply/business-images',
  'select-loan-amount': '/apply/loan-offer',
  'review-loan-summary': '/apply/loan-summary',
  'aocpv-verification': '/apply/aocpv',
  'post-aocpv-loan-summary': '/apply/aocpv-loan-summary',
  'bm-review': '/apply/bm-review',
  'personal-info': '/apply/personal-info',
  'bank-method': '/apply/bank-method',
  'open-savings-account': '/apply/open-savings-account',
  'select-bank-account': '/apply/bank-select',
  'account-verification': '/apply/bank-verify',
  'enable-auto-debit': '/apply/auto-debit',
  'kfs-sanction-agreement': '/apply/agreement',
  'leegality-identity': '/apply/esign/identity',
  'leegality-preview': '/apply/esign/preview',
  'leegality-method': '/apply/esign/method',
  'protean-aadhaar': '/apply/esign/protean',
  'protean-otp': '/apply/esign/protean-otp',
  'leegality-signed': '/apply/esign/signed',
  'application-review': '/apply/status',
  'loan-disbursed': '/apply/disbursed',
};

export interface OtpFieldState {
  value: string;
  otpSent: boolean;
  sessionId: string;
  sandboxOtp?: string;
  otp: string;
  verified: boolean;
}

export interface FaceAuthState {
  verified: boolean;
  txnId: string;
  mode?: 'native-rd' | 'sandbox';
  verifiedAt?: string;
}

export interface PersonAddress {
  line1: string;
  line2: string;
  line3: string;
  city: string;
  pincode: string;
}

export interface PersonKycProfile {
  aadhaarConsent: boolean;
  aadhaar: OtpFieldState;
  aadhaarAuthMethod?: 'otp' | 'face';
  faceAuth?: FaceAuthState;
  panNumber: string;
  panVerified: boolean;
  name: string;
  permanentAddress: string;
  sameAsPermanent: boolean;
  currentAddress: PersonAddress;
  dob: string;
  gender: 'Male' | 'Female' | 'Other' | '';
}

export interface CoApplicantProfile extends PersonKycProfile {
  relationship: string;
  mobile: string;
  email: string;
  sameAsApplicantAddress: boolean;
}

export interface BreRuleItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface BreEvaluationResult {
  eligible: boolean;
  decision: 'APPROVED' | 'DECLINED';
  bureauScore: number;
  approvedLimit: number;
  minLoan: number;
  processingFee: number;
  interestRate: number;
  rules: BreRuleItem[];
  evaluatedAt: string;
}

export interface UploadedDocMeta {
  id: string;
  slot: string;
  fileName: string;
  mimeType: string;
  fileUrl: string;
  sizeBytes: number;
  gpsLat: number | null;
  gpsLng: number | null;
  capturedAt: string;
}

export interface OnboardingState {
  applicationId: string;
  status:
    | 'DRAFT'
    | 'PRE_APPROVED'
    | 'PENDING_AOCPV'
    | 'PENDING_BM'
    | 'UNDER_CREDIT_REVIEW'
    | 'DISBURSED'
    | 'REJECTED';
  utrRef: string;
  approvedLimit: number;

  // Screen 1: Mobile & Email Contact Verification
  mobile: OtpFieldState;
  email: OtpFieldState;

  // Screen 2 & 3: Applicant KYC & Address
  aadhaarConsent: boolean;
  aadhaar: OtpFieldState;
  aadhaarAuthMethod?: 'otp' | 'face';
  faceAuth?: FaceAuthState;
  panNumber: string;
  panVerified: boolean;
  applicantName: string;
  permanentAddress: string;
  sameAsPermanent: boolean;
  currentAddress: PersonAddress;
  dob: string;
  gender: 'Male' | 'Female' | 'Other' | '';

  // Screen 4 & 5: Co-Applicant KYC & Address
  coApplicant: CoApplicantProfile;

  // Screen 6: BRE & Consent
  termsAccepted: boolean;
  breResult: BreEvaluationResult | null;

  // Step 2: Business Images
  documents: Record<string, UploadedDocMeta>;

  // Step 3: Loan Details & Personal Info
  loanAmount: number;
  tenureMonths: 24 | 36;
  interestRate: number;
  personalInfo: {
    title: 'Mr.' | 'Mrs.' | 'Ms.' | 'Dr.';
    gender: 'Male' | 'Female' | 'Other';
    fatherName: string;
    motherName: string;
    occupationType: string;
    maritalStatus: string;
    annualIncome: string;
    employeeStatus: string;
    purposeOfLoan: string;
  };

  // Step 4: VKYC
  vkycCompleted: boolean;

  // Step 5: Bank Details & Auto Debit
  savingsAccount?: SavingsAccountDetails;
  bankDetails: {
    bankName: string;
    accountType: string;
    ifscCode: string;
    branchName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    pennyDropRef: string;
  };
  autoDebitEnabled: boolean;
  mandateId: string;

  // Step 6: eSign & Review (Applicant & Co-Applicant)
  esign: {
    activeSigner: 'applicant' | 'coApplicant';
    leegalitySessionId: string;
    leegalitySandboxOtp?: string;
    leegalityOtp: string;
    leegalityVerified: boolean;
    signMethod: 'otp' | 'biometric';
    signerName: string;
    consentChecked: boolean;
    proteanAuthorized: boolean;
    proteanAadhaar: string;
    proteanSessionId: string;
    proteanEspTxnId?: string;
    proteanGatewayMode?: 'live' | 'sandbox';
    proteanSandboxOtp?: string;
    proteanOtp: string;
    applicantSigned: boolean;
    applicantTxnId: string;
    coApplicantSigned: boolean;
    coApplicantTxnId: string;
    signed: boolean;
    esignTxnId: string;
    uidaiAuthCode?: string;
  };
  aocpv?: AocpvDetails;
  downsizeDetails?: DownsizeDetails;
  bmDecision?: BmDecisionDetails | null;
  videoPd?: VideoPdState | null;
  stageNotice?: StageSendBackNotice | null;
}

export interface VideoPdState {
  completed: boolean;
  completedAt?: string;
  conductedBy?: string;
  remarks?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  videoUrl?: string;
  durationSec?: number;
  checklist?: {
    identityConfirmed: boolean;
    termsExplained: boolean;
    businessConfirmed: boolean;
  };
}

export interface BmDecisionDetails {
  decision: 'APPROVED' | 'REJECTED';
  roSelectedAmount: number;
  aoApprovedAmount: number;
  bmFinalAmount: number;
  reason: string;
  decidedBy: string;
  decidedAt: string;
}

export interface SavingsAccountDetails {
  mode: 'open_suryoday' | 'other_bank';
  productCategory: 'Savings';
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
  termsAccepted: boolean;
  submitted: boolean;
  accountRequestRef: string;
  createdAccountNumber: string;
}

export interface AocpvDetails {
  verifiedRoImages: boolean;
  remarks: string;
  completedAt?: string;
  completedBy?: string;
  roImagesVerifiedAt?: string;
  homeGpsLat?: number | null;
  homeGpsLng?: number | null;
  homeGpsAccuracy?: number | null;
}

export interface DownsizeDetails {
  originalAmount: number;
  revisedAmount: number;
  isDownsized: boolean;
  reason: string;
  remarks: string;
  updatedAt?: string;
}

export interface StageSendBackNotice {
  targetStep: ScreenId;
  reason: string;
  fromStatus: OnboardingState['status'];
  sentBackBy: string;
  sentBackAt: string;
}

export interface ApplicationSummary {
  id: string;
  mobile: string;
  status: OnboardingState['status'];
  currentStep: ScreenId | string;
  applicantName: string;
  coApplicantName: string;
  panNumber: string;
  enterpriseName: string;
  loanAmount: number;
  approvedLimit: number;
  utrRef: string | null;
  stageNotice: StageSendBackNotice | null;
  documentsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationStatusCounts {
  ALL: number;
  DRAFT: number;
  IN_PROGRESS?: number;
  PRE_APPROVED: number;
  PENDING_AOCPV: number;
  PENDING_BM: number;
  UNDER_CREDIT_REVIEW: number;
  DISBURSED: number;
  REJECTED: number;
  ACTION_NEEDED: number;
}

export const SCREEN_STAGE_LABELS: Partial<Record<ScreenId, string>> = {
  'contact-verification': 'Contact Verification',
  'applicant-kyc': 'Applicant KYC',
  'applicant-address': 'Applicant Address',
  'co-applicant-kyc': 'Co-Applicant KYC',
  'co-applicant-address': 'Co-Applicant Address',
  'bre-check': 'BRE Eligibility Check',
  'upload-images': 'Business Photos Upload',
  'more-business-images': 'More Business Images',
  'select-loan-amount': 'Loan Offer Selection',
  'review-loan-summary': 'Review Loan Summary',
  'aocpv-verification': 'Pending AO Verification (AOCPV)',
  'post-aocpv-loan-summary': 'Final Loan Summary',
  'bm-review': 'Pending BM Approval',
  'personal-info': 'Personal & Business Info',
  'bank-method': 'Bank & Disbursal Method',
  'open-savings-account': 'Open Savings Account',
  'select-bank-account': 'Select Bank Account',
  'account-verification': 'Bank Account Verification',
  'enable-auto-debit': 'e-NACH Auto Debit',
  'kfs-sanction-agreement': 'KFS & Sanction Agreement',
  'leegality-identity': 'eSign Signer Verification',
  'leegality-preview': 'Agreement Preview',
  'leegality-method': 'Aadhaar eSign Method',
  'protean-aadhaar': 'Protean Aadhaar eSign',
  'protean-otp': 'Protean Aadhaar OTP',
  'leegality-signed': 'Dual eSign Complete',
  'application-review': 'Under Credit Review',
  'loan-disbursed': 'Loan Disbursed',
};

export function getStageLabel(step: string): string {
  return SCREEN_STAGE_LABELS[step as ScreenId] || step.replace(/-/g, ' ');
}

export interface DashboardSummary {
  period: string;
  branch: string;
  liveStats: {
    total: number;
    draft: number;
    preApproved: number;
    underReview: number;
    disbursed: number;
    rejected: number;
    actionNeeded: number;
    docsTotal: number;
    liveDisbursedAmount: number;
  };
  kpis: {
    disbursedCrores: number;
    applicationsCount: number;
    sanctionsCount: number;
    withinSlaPct: number;
  };
  sanctionVsDisbursement: Array<{
    month: string;
    sanction: number;
    disbursement: number;
  }>;
  pipeline: Array<{
    label: string;
    count: number;
    color: string;
  }>;
  sla: {
    withinPct: number;
    atRiskPct: number;
    breachedPct: number;
  };
  stateDisbursement: Array<{
    state: string;
    crores: number;
    color: string;
  }>;
  actionCentre: {
    creditReviewsPending: number;
    documentsPending: number;
    approvalsPending: number;
  };
}

export const RO_ROLLBACK_STAGES: ReadonlyArray<{
  step: ScreenId;
  label: string;
  category: string;
  defaultReason: string;
}> = [
  {
    step: 'applicant-address',
    label: 'Applicant Address Change',
    category: 'KYC & Address',
    defaultReason: 'Applicant current address needs correction or update.',
  },
  {
    step: 'co-applicant-address',
    label: 'Co-Applicant Address Change',
    category: 'KYC & Address',
    defaultReason: 'Co-Applicant current address needs correction or update.',
  },
  {
    step: 'bre-check',
    label: 'BRE Re-evaluation',
    category: 'Eligibility',
    defaultReason: 'Re-run BRE eligibility checks after detail revision.',
  },
  {
    step: 'upload-images',
    label: 'Business Images Re-upload',
    category: 'Documents',
    defaultReason: 'Re-capture clear customer selfie & business premises photo.',
  },
  {
    step: 'select-loan-amount',
    label: 'Loan Amount / Tenure Change',
    category: 'Loan Offer',
    defaultReason: 'Revise sanctioned loan amount and/or repayment tenure.',
  },
  {
    step: 'aocpv-verification',
    label: 'AO Field Verification (AOCPV)',
    category: 'Verification',
    defaultReason:
      'Route case to AO Desk to verify RO images and capture AOCPV selfie, home (with Lat/Long) & premises photos.',
  },
  {
    step: 'post-aocpv-loan-summary',
    label: 'Loan Summary & Downsize',
    category: 'Loan Offer',
    defaultReason: 'Review post-AOCPV offer or downsize loan amount with reason.',
  },
  {
    step: 'bm-review',
    label: 'Branch Manager Approval (BM)',
    category: 'Approval',
    defaultReason: 'Route case to Branch Manager (BM) for sanction adjustment and approval.',
  },
  {
    step: 'personal-info',
    label: 'Personal Details Change',
    category: 'Profile',
    defaultReason: 'Update family, occupation, income or loan purpose details.',
  },
  {
    step: 'bank-method',
    label: 'Bank Method Selection',
    category: 'Bank & Mandate',
    defaultReason: 'Re-select Suryoday Savings Account or existing bank account.',
  },
  {
    step: 'open-savings-account',
    label: 'Open Savings Account',
    category: 'Bank & Mandate',
    defaultReason: 'Update savings scheme, nominee, or banking service preferences.',
  },
  {
    step: 'select-bank-account',
    label: 'Bank Account Change',
    category: 'Bank & Mandate',
    defaultReason: 'Select or verify a different bank account for disbursal.',
  },
  {
    step: 'enable-auto-debit',
    label: 'e-NACH Auto Debit Setup',
    category: 'Bank & Mandate',
    defaultReason: 'Re-register e-NACH auto-debit mandate for revised EMI.',
  },
  {
    step: 'leegality-identity',
    label: 'Re-run Dual eSign',
    category: 'Agreement',
    defaultReason: 'Re-sign KFS & Loan Agreement by Applicant and Co-Applicant.',
  },
];

const emptyOtp = (): OtpFieldState => ({
  value: '',
  otpSent: false,
  sessionId: '',
  otp: '',
  verified: false,
});

const emptyFaceAuth = (): FaceAuthState => ({
  verified: false,
  txnId: '',
});

const emptyAddress = (): PersonAddress => ({
  line1: '',
  line2: '',
  line3: '',
  city: '',
  pincode: '',
});

export const createEmptyOnboardingState = (): OnboardingState => ({
  applicationId: '',
  status: 'DRAFT',
  utrRef: '',
  approvedLimit: 105000,

  mobile: emptyOtp(),
  email: emptyOtp(),

  aadhaarConsent: false,
  aadhaar: emptyOtp(),
  aadhaarAuthMethod: 'face',
  faceAuth: emptyFaceAuth(),
  panNumber: '',
  panVerified: false,
  applicantName: '',
  permanentAddress: '',
  sameAsPermanent: false,
  currentAddress: emptyAddress(),
  dob: '',
  gender: '',

  coApplicant: {
    relationship: 'Spouse',
    mobile: '',
    email: '',
    aadhaarConsent: false,
    aadhaar: emptyOtp(),
    aadhaarAuthMethod: 'face',
    faceAuth: emptyFaceAuth(),
    panNumber: '',
    panVerified: false,
    name: '',
    permanentAddress: '',
    sameAsPermanent: false,
    sameAsApplicantAddress: false,
    currentAddress: emptyAddress(),
    dob: '',
    gender: '',
  },

  termsAccepted: false,
  breResult: null,

  documents: {},

  loanAmount: 105000,
  tenureMonths: 36,
  interestRate: 20,
  personalInfo: {
    title: 'Mr.',
    gender: 'Male',
    fatherName: '',
    motherName: '',
    occupationType: '',
    maritalStatus: '',
    annualIncome: '',
    employeeStatus: '',
    purposeOfLoan: '',
  },

  vkycCompleted: false,

  savingsAccount: {
    mode: 'open_suryoday',
    productCategory: 'Savings',
    productCode: '1010',
    productName: 'Special SB for Retail Asset',
    addNominee: true,
    nomineeName: '',
    nomineeAge: '',
    nomineeRelationship: 'Spouse',
    appointeeName: '',
    appointeeAge: '',
    nomineeStreetName: '',
    nomineeAddressLine: '',
    nomineeLandmark: '',
    nomineePostCode: '',
    nomineeCity: '',
    nomineeState: '',
    debitCardRequired: true,
    internetBanking: true,
    mobileBanking: true,
    termsAccepted: false,
    submitted: false,
    accountRequestRef: '',
    createdAccountNumber: '',
  },

  bankDetails: {
    bankName: 'SURYODAY SMALL FINANCE BANK LTD',
    accountType: 'Savings A/C',
    ifscCode: '',
    branchName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    pennyDropRef: '',
  },
  autoDebitEnabled: false,
  mandateId: '',

  esign: {
    activeSigner: 'applicant',
    leegalitySessionId: '',
    leegalityOtp: '',
    leegalityVerified: false,
    signMethod: 'otp',
    signerName: '',
    consentChecked: false,
    proteanAuthorized: false,
    proteanAadhaar: '',
    proteanSessionId: '',
    proteanOtp: '',
    applicantSigned: false,
    applicantTxnId: '',
    coApplicantSigned: false,
    coApplicantTxnId: '',
    signed: false,
    esignTxnId: '',
  },
  aocpv: {
    verifiedRoImages: false,
    remarks: '',
  },
  downsizeDetails: {
    originalAmount: 105000,
    revisedAmount: 105000,
    isDownsized: false,
    reason: '',
    remarks: '',
  },
  bmDecision: null,
  stageNotice: null,
});

export type UserRole =
  | 'CBO'
  | 'BUSINESS_HEAD'
  | 'RO'
  | 'AO'
  | 'BM'
  | 'CREDIT_UNDERWRITER'
  | 'AGENT';

export interface AuthSession {
  username: string;
  displayName: string;
  role: UserRole;
  roleLabel: string;
}

export function canAccessExecutiveDashboard(role?: UserRole | null): boolean {
  return role === 'CBO' || role === 'BUSINESS_HEAD';
}
