import { OnboardingState } from '../types/onboarding';
import { calculateEmi, calculateProcessingFee, formatINR } from './loanCalculator';
import { maskAadhaarDisplay } from './validators';

/**
 * Replaces any legacy "MSME" references with "NTBIL" across identifiers, headings, and clauses.
 */
export function normalizeNtbilText(input: string): string {
  return String(input || '').replace(/msme/gi, 'NTBIL');
}

const ONES = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] || '';
  const t = TENS[Math.floor(n / 10)] || '';
  const o = ONES[n % 10] || '';
  return o ? `${t} ${o}` : t;
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const hPart = h > 0 ? `${ONES[h]} hundred` : '';
  const rPart = rem > 0 ? twoDigitsToWords(rem) : '';
  return [hPart, rPart].filter(Boolean).join(' ');
}

export function amountToIndianWords(rawAmount: number): string {
  const num = Math.max(0, Math.round(rawAmount));
  if (num === 0) return 'zero';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));
  return parts.join(' ').trim();
}

export function computeApproxApr(
  principal: number,
  feeInclGst: number,
  totalInterest: number,
  tenureMonths: number
): string {
  if (principal <= 0 || tenureMonths <= 0) return '0.00%';
  const approxAnnual = (((feeInclGst + totalInterest) / principal) / (tenureMonths / 12)) * 100;
  return `${approxAnnual.toFixed(2)}%`;
}

export interface AgreementContext {
  refNo: string;
  loanAccountNo: string;
  branchName: string;
  place: string;
  dateStr: string;
  emiStartDateStr: string;
  applicantName: string;
  applicantPan: string;
  applicantAadhaarMasked: string;
  applicantMobile: string;
  applicantEmail: string;
  applicantAddress: string;
  applicantPermanentAddress: string;
  coApplicantName: string;
  coApplicantRelationship: string;
  coApplicantPan: string;
  coApplicantMobile: string;
  coApplicantEmail: string;
  coApplicantAddress: string;
  loanAmount: number;
  loanAmountFormatted: string;
  loanAmountWords: string;
  tenureMonths: number;
  interestRate: number;
  emi: number;
  emiFormatted: string;
  feeExclGst: number;
  feeExclGstFormatted: string;
  feeGst: number;
  feeGstFormatted: string;
  feeInclGst: number;
  feeInclGstFormatted: string;
  totalInterest: number;
  totalInterestFormatted: string;
  totalRepayable: number;
  totalRepayableFormatted: string;
  netDisbursement: number;
  netDisbursementFormatted: string;
  aprStr: string;
  purposeOfLoan: string;
  bankHolderName: string;
  bankAccountNo: string;
  bankAccountType: string;
  bankName: string;
  bankBranch: string;
  bankIfsc: string;
  applicantSigned: boolean;
  coApplicantSigned: boolean;
  applicantTxnId: string;
  coApplicantTxnId: string;
  signedAtStr: string;
}

export function buildAgreementContext(state: OnboardingState): AgreementContext {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const dateStr = `${dd}-${mm}-${yyyy}`;

  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 5);
  const emiStartDateStr = `${String(nextMonth.getDate()).padStart(2, '0')}-${String(
    nextMonth.getMonth() + 1
  ).padStart(2, '0')}-${nextMonth.getFullYear()}`;

  const rawRef = state.applicationId || `NTBIL-${yyyy}-0001`;
  const refNo = normalizeNtbilText(rawRef);

  const loanAmount = Number(state.loanAmount || 105000);
  const tenureMonths = Number(state.tenureMonths || 36);
  const interestRate = Number(state.interestRate || 20);
  const emi = calculateEmi(loanAmount, interestRate, tenureMonths);
  const feeExclGst = calculateProcessingFee(loanAmount, false);
  const feeInclGst = calculateProcessingFee(loanAmount, true);
  const feeGst = Math.max(0, feeInclGst - feeExclGst);
  const totalRepayable = emi * tenureMonths;
  const totalInterest = Math.max(0, totalRepayable - loanAmount);
  const netDisbursement = Math.max(0, loanAmount - feeInclGst);

  const applicantAddress =
    [
      state.currentAddress?.line1,
      state.currentAddress?.line2,
      state.currentAddress?.line3,
      state.currentAddress?.city,
      state.currentAddress?.pincode,
    ]
      .filter(Boolean)
      .join(', ') ||
    state.permanentAddress ||
    'Mumbai, Maharashtra';

  const coAddress =
    [
      state.coApplicant?.currentAddress?.line1,
      state.coApplicant?.currentAddress?.line2,
      state.coApplicant?.currentAddress?.line3,
      state.coApplicant?.currentAddress?.city,
      state.coApplicant?.currentAddress?.pincode,
    ]
      .filter(Boolean)
      .join(', ') ||
    state.coApplicant?.permanentAddress ||
    applicantAddress;

  const bankAccountNo =
    state.savingsAccount?.createdAccountNumber || state.bankDetails?.accountNumber || '—';

  return {
    refNo,
    loanAccountNo: bankAccountNo,
    branchName: state.bankDetails?.branchName || 'RAC Mumbai',
    place: state.currentAddress?.city || 'Mumbai',
    dateStr,
    emiStartDateStr,
    applicantName: state.applicantName || 'Applicant',
    applicantPan: state.panNumber || '—',
    applicantAadhaarMasked: state.aadhaar?.value
      ? maskAadhaarDisplay(state.aadhaar.value)
      : 'xxxx-xxxx-xxxx',
    applicantMobile: state.mobile?.value || '—',
    applicantEmail: state.email?.value || '—',
    applicantAddress,
    applicantPermanentAddress: state.permanentAddress || applicantAddress,
    coApplicantName: state.coApplicant?.name || 'NA',
    coApplicantRelationship: state.coApplicant?.relationship || '',
    coApplicantPan: state.coApplicant?.panNumber || '—',
    coApplicantMobile: state.coApplicant?.mobile || '—',
    coApplicantEmail: state.coApplicant?.email || '—',
    coApplicantAddress: state.coApplicant?.name ? coAddress : '—',
    loanAmount,
    loanAmountFormatted: formatINR(loanAmount),
    loanAmountWords: amountToIndianWords(loanAmount),
    tenureMonths,
    interestRate,
    emi,
    emiFormatted: formatINR(emi),
    feeExclGst,
    feeExclGstFormatted: formatINR(feeExclGst),
    feeGst,
    feeGstFormatted: formatINR(feeGst),
    feeInclGst,
    feeInclGstFormatted: formatINR(feeInclGst),
    totalInterest,
    totalInterestFormatted: formatINR(totalInterest),
    totalRepayable,
    totalRepayableFormatted: formatINR(totalRepayable),
    netDisbursement,
    netDisbursementFormatted: formatINR(netDisbursement),
    aprStr: computeApproxApr(loanAmount, feeInclGst, totalInterest, tenureMonths),
    purposeOfLoan: normalizeNtbilText(state.personalInfo?.purposeOfLoan || 'Business loan'),
    bankHolderName: state.applicantName || 'Applicant',
    bankAccountNo,
    bankAccountType:
      state.bankDetails?.accountType ||
      state.savingsAccount?.productName ||
      'Savings Account',
    bankName: state.bankDetails?.bankName || 'SURYODAY SMALL FINANCE BANK LTD',
    bankBranch: state.bankDetails?.branchName || 'RAC Mumbai',
    bankIfsc: state.bankDetails?.ifscCode || 'SURY0000011',
    applicantSigned: Boolean(state.esign?.applicantSigned || state.esign?.signed),
    coApplicantSigned: Boolean(state.esign?.coApplicantSigned || state.esign?.signed),
    applicantTxnId: state.esign?.applicantTxnId || 'Pending',
    coApplicantTxnId: state.esign?.coApplicantTxnId || state.esign?.esignTxnId || 'Pending',
    signedAtStr: now.toLocaleString('en-IN'),
  };
}

export const AGREEMENT_CONTENTS_LIST = [
  '1. Schedule I to Agreement for Unsecured Business Loan',
  '2. Combined Declaration (Vernacular Language Declaration)',
  '3. DPN (Individual / Demand Promissory Note)',
  '4. End use declaration by Borrowers',
  '5. SMA/ NPA Classification',
  '6. Agreement for Unsecured Business Loan (NTBIL)',
  '7. Sanction Letter & Annexure F: Key Fact Statement',
];

export const END_USE_PROHIBITED_PURPOSES = [
  'a) purposes / activities or creation of assets other than those for which the loan was sanctioned;',
  'b) acquisition of small savings instruments (including KVP & NSC);',
  'c) purchase of gold in any form, including primary gold, gold bullion, gold jewellery, gold coins, units of gold Exchange Traded Funds (ETF) and units of gold Mutual Funds;',
  "d) financing of promoters' contribution towards the equity capital of any company or to finance the activities related to such acquisitions like payment of non-compete fee, etc;",
  'e) any speculation, illegal activities, speculation in capital market / real estate, litigation or any other nefarious activities.',
];

export const SMA_NPA_TABLES = {
  classification1A: [
    ['31-Mar-21 (Due Date)', '1', 'SMA-0'],
    ['30-Apr-21', '31', 'SMA-1'],
    ['30-May-21', '61', 'SMA-2'],
    ['29-Jun-21', '91', 'NPA'],
  ],
  upgradation1B: [
    ['31-Mar-21 (Due Date)', '10000', '1', 'SMA-0'],
    ['30-Apr-21', '10000', '31', 'SMA-1'],
    ['30-May-21', '-', '61', 'SMA-2'],
    ['31-May-21', '10000', '-', '-'],
    ['29-Jun-21', '-', '91', 'NPA'],
    ['30-Jun-21', '10000', '-', '-'],
    ['1-Jul-21', '-', '-', 'Upgradation*'],
  ],
  borrowerWise2A: [
    ['A', 'Term Loan 1', '29-Jun-21', 'NPA Classified as per above Example'],
    ['A', 'Term Loan 2', '29-Jun-21', "NPA Classified Due to Customer A's Term Loan 1 is classified NPA"],
    ['A', 'Cash Credit/Overdraft', '29-Jun-21', "NPA Classified Due to Customer A's Term Loan 1 is classified NPA"],
  ],
  borrowerUpgrade2B: [
    ['A', 'Term Loan 1', '29-Jun-21', 'NPA Classified as per above Example'],
    ['A', 'Term Loan 1', '29-Jun-21', 'NPA Classified Due to Customer A Term Loan 1 is classified NPA'],
    ['A', 'Cash Credit/Overdraft', '29-Jun-21', 'NPA Classified Due to Customer A Term Loan 1 is classified NPA'],
    ['A', 'Term Loan 1', '15-Jul-21', 'Upgrade*'],
    ['A', 'Term Loan 1', '15-Jul-21', 'Upgrade*'],
    ['A', 'Cash Credit/Overdraft', '15-Jul-21', 'Upgrade*'],
  ],
};

export interface AgreementClauseSection {
  title: string;
  paragraphs: string[];
}

export const UNSECURED_LOAN_AGREEMENT_SECTIONS: AgreementClauseSection[] = [
  {
    title: 'AGREEMENT FOR UNSECURED BUSINESS LOAN (NTBIL)',
    paragraphs: [
      'This LOAN AGREEMENT is made at the place and on the date as mentioned in Schedule I.',
      'BETWEEN: The BORROWER(S), whose details are given in Schedule I, and hereinafter referred to as the "Borrower(s)" of the One Part AND Suryoday Small Finance Bank Ltd., a company incorporated under the Companies Act, 1956 and a Banking Company under the Banking Regulation Act 1949 and having its Registered office at 1101, Sharda Terraces, Plot 65, Sector 11, CBD Belapur, Navi Mumbai - 400 614, acting through its Branch as mentioned in Schedule I and hereinafter referred to as the "Bank" (which expression shall, unless repugnant to the context or meaning thereof, be deemed to include, its successors and assigns) of the Other Part.',
      'WHEREAS relying upon the representations and information provided by the Borrower, the Bank has agreed to provide financial assistance to the Borrower on the terms and conditions hereinafter appearing to enable the Borrower to utilize the Loan for the purposes set out in Clause 2.1 of Schedule I.',
      'a. The Borrower(s) has/have approached the Bank for a loan (hereinafter referred to as "Loan") for the purpose declared by the Borrower(s) in his/their application and set out in Clause 2.1 of Schedule I.',
      'b. The Borrower(s) agrees and declares the due performance and observance of all the clauses, covenants, terms and conditions of this Agreement.',
      'c. The Co-Borrower(s) in consideration of the Bank agreeing to grant the said loan to the Borrower(s) agrees, declares, and undertakes to the Bank the due performance and observance by the Borrower(s) of all clauses, covenants and terms and conditions of this agreement and agrees to pay on demand any money due or which may become due and payable to the Bank under this agreement (not paid by the Borrower(s)) either by way of principal, interest, Penal charges, expenses, damages, repairs, replacements or other compensation and other costs.',
      'd. Relying upon the representations made by the Borrower(s) and the Co-Borrower(s) the Bank has agreed to make available the loan to the Borrower(s) upon the terms and conditions mentioned hereunder.',
    ],
  },
  {
    title: 'DEFINITIONS AND INTERPRETATION',
    paragraphs: [
      'Application Form shall mean and include any application submitted in the prescribed form by the Borrower(s) and Co-Borrower(s) to the Bank for seeking the Loan.',
      'Borrower(s) means one or more individual(s), a sole proprietorship concern, limited/unlimited partnership firm, or a limited company whose name(s) is/are stated in the schedule executing the Agreement as Borrower(s), including their respective heirs, executors, administrators, legal representatives and permitted assigns.',
      'Business Day(s) shall mean a business day in Mumbai, India in terms of Section 25 of the Negotiable Instruments Act, 1881.',
      'Business Loan (NTBIL) means a loan provided to the Borrower(s) by the Bank on the terms and conditions of this Agreement, to provide funding to the Business of the Borrower(s) for purpose as per the Sanction Letter.',
      "Co-Borrower(s) shall mean the person who is availing the loan along with the Borrower(s) and agrees for repayment and due performance; liability of the Co-Borrower(s) is co-extensive, joint and several with that of the Borrower(s).",
      'Dues means any principal amount along with interest, penal charges, expenses, cheque bounce charges, outstation cheque charges, travel expenses, prepayment charges and other charges payable by the Borrower(s).',
      'External Benchmark Lending Rate (EBLR) means reference rate linked to Government of India Treasury Bill / Repo Rate published by FBIL or RBI from time to time. Effective Date means the date stated in Schedule I. EMI / Instalments mean Equated Monthly Instalment specified in Schedule I.',
      'Non-Performing Asset (NPA) means any loan including interest/principal remaining overdue for a period more than 90 days categorized per RBI guidelines. Special Mention Account (SMA) means SMA as per RBI prudential norms on Income Recognition, Asset Classification and Provisioning.',
      'Sanction Letter means a letter issued by the Bank conveying the sanctioning of the Loan to the Borrower(s). Schedule means Schedule I and any other Schedules executed by the parties herein.',
    ],
  },
  {
    title: '1. INTERPRETATION',
    paragraphs: [
      '(a) The General Clauses Act, 1897 applies wherever terms are not specifically defined herein. (b) Singular includes plural and one gender includes all genders. (c) Opinion of the Bank as to materiality shall be final and binding. (d) References to Person include individuals, proprietorships, firms, LLPs, companies, successors and authorised representatives. (e) Statutory references include amendments, re-enactments and delegated rules.',
    ],
  },
  {
    title: '2. LOAN AMOUNT & DISBURSEMENT',
    paragraphs: [
      '2.1 The Bank agrees to grant and the Borrower(s) and Co-Borrower(s) agree to avail the loan amount mentioned in Schedule I for the business purpose declared by the Borrower(s). Any additional facility may be granted at the sole discretion of the Bank via fresh or supplemental agreement.',
      '2.2-2.5 The Co-Borrower(s) confirms disbursement to Borrower(s) is valid consideration. Loan may be disbursed in one lump sum or suitable tranches subject to pre-disbursal conditions in the Sanction Letter, and the Bank decision shall be final and binding.',
      '2.6 Mode of Disbursement: Disbursement is made per Schedule I directly to the verified bank account or as decided by the Bank. If the declared loan purpose becomes illegal during subsistence of the Agreement, the Agreement terminates forthwith and the entire outstanding becomes repayable immediately. Borrower shall provide end-use evidence satisfactory to the Bank.',
    ],
  },
  {
    title: '3. INTEREST AND BANK CHARGES',
    paragraphs: [
      '3.1-3.3 Rate of Interest is determined using the specified T-Bill/Repo benchmark (rounded to 5 bps) plus credit spread as stated in Schedule I, charged monthly on actual daily outstanding balance. Benchmark changes are notified within 30 days via Letter/Email/SMS/Statement.',
      '3.4 Repricing, Capitalisation, Taxes & Regulatory Costs: Overdue interest and charges carry interest at the same applicable rate. All stamp duty, GST, taxes, duties and levies on this Agreement and loan documentation are borne by the Borrower(s). Defaulted interest may be capitalised and added to principal.',
    ],
  },
  {
    title: '4. TENOR OF THE LOAN & 5. REPAYMENT, MODE OF REPAYMENT & PREPAYMENT',
    paragraphs: [
      '4.1 Tenor and Recall: Agreement remains in force from Effective Date per Schedule I. Upon any Event of Default, or by serving 30 days notice, the Bank may terminate and recall the Loan.',
      '5.1-5.2 Repayment & Mode: Repayment of Principal and Interest shall be made by Monthly EMI through NACH/SI/ECS/PDC on the due date (preceding working day if bank holiday). Time is the essence of the contract. Any dispute regarding amount due does not entitle Borrower to withhold EMI.',
      '5.3 Appropriation of Payments: The Bank may appropriate payments towards (a) Prepayment premium, (b) Costs/legal charges, (c) Interest on costs, (d) Service charges, (e) Interest & penal charges, (f) Principal instalments, (g) Other fees.',
      '5.4 Prepayment: Borrower(s) may make part or full prepayment on the conditions and 4% + applicable taxes prepayment charge set out in Schedule I / Sanction Letter.',
    ],
  },
  {
    title: '6. REPRESENTATIONS, COVENANTS & NEGATIVE COVENANTS',
    paragraphs: [
      '6.1 Affirmative Covenants (a)-(w): The Borrower(s) shall utilize funds strictly for the sanctioned business purpose, maintain all required business licenses, notify change of business/address/email/mobile within 7 days, maintain KYC accuracy (and authorize RBI/UIDAI verification), allow auditor/end-use certification, create security if requested, and bear stamp duty.',
      '6.2 Representations and warranties are deemed repeated each day until full repayment.',
      '6.3 Negative Covenants (a)-(i): Unless previously approved in writing by the Bank, the Borrower shall not utilize funds for speculative/illegal purposes, declare dividends while in default, leave India without repaying dues, alter constitution/ownership/shareholding, initiate voluntary liquidation under IBC Sec 59, dissolve or admit new partners, amalgamate, or stand surety for third parties.',
    ],
  },
  {
    title: '7. EVENTS OF DEFAULT, REMEDIES & BANK RIGHTS',
    paragraphs: [
      '7.1 Events of Default (a)-(o): Payment default of EMI/Pre-EMI/dues, covenant breach, misleading information, falsification/forgery, cheque/NACH dishonour, cross default, short payment, Material Adverse Change, death/insolvency, corporate/partnership dissolution, or any just and equitable cause.',
      '7.2-7.3 Notice & Bank Rights: Upon Event of Default, entire principal, interest and charges become due and payable forthwith, and the Bank may levy Penal Charges per instance as stated in Schedule I (1% of default amount or Rs 250/- whichever is higher; Rs 5,000/- for non-adherence of sanction terms).',
    ],
  },
  {
    title: '8. CO-BORROWER COVENANTS & 8.3 JOINT AND SEVERAL LIABILITY',
    paragraphs: [
      '8.1-8.3 The Co-Borrower(s) undertakes co-extensive, joint and several liability as principal debtor with the Borrower(s), agrees not to be exonerated by any variance or compromise with the Borrower(s), indemnifies the Bank, confirms KYC accuracy, and accepts arbitration under this Agreement.',
    ],
  },
  {
    title: '9–16. ASSIGNMENT, INSPECTION, DISCLOSURE, RECORDS, INDEMNITY, WAIVER & AGENT',
    paragraphs: [
      '9. Assignment: The Bank may assign its rights/benefits freely; Borrower(s)/Co-Borrower(s) may not assign.',
      '10. Inspection: The Bank and RBI/authorities may inspect Borrower business premises/warehouses/records.',
      '11. Disclosure: Borrower/Co-Borrower consents to disclosure of credit information and default data to RBI, CICs (CIBIL/CRIF) and Credit Agencies.',
      '12–16. Annual Income Statements on demand; Bank records/system certificates serve as conclusive proof; full indemnity by Borrowers; waivers must be in writing; Bank may appoint third-party collection/recovery agents.',
    ],
  },
  {
    title: '17. SET-OFF & LIEN, 18. NOTICES, 19. PARTIAL INVALIDITY, 20. LAW & ARBITRATION',
    paragraphs: [
      '17. Set-Off & Lien: Bank holds lien and right of set-off across all accounts and assets of Borrower(s)/Co-Borrower(s) in Bank custody.',
      '18. Notices: Bank address — 1101, Sharda Terrace, Plot 65, Sector 11, CBD Belapur, Navi Mumbai - 400 614; Borrower address — Residential address stated in Schedule I.',
      '19. Partial Invalidity: Any invalid/unenforceable clause is separable and replaced without affecting remaining provisions.',
      '20. Law, Jurisdiction & Arbitration (22.1-22.9): Disputes shall be resolved by sole Arbitrator nominated by the Bank under the Arbitration and Conciliation Act, 1996 with venue at Mumbai in English. Courts and tribunals at Mumbai hold exclusive jurisdiction.',
    ],
  },
  {
    title: '21. TERM & TERMINATION, 22. MISCELLANEOUS, GRIEVANCE REDRESSAL & 23. ACCEPTANCE',
    paragraphs: [
      '21. Agreement takes effect on disbursement date and terminates upon full repayment and issuance of No Dues Certificate.',
      '22.1-22.5 English language governs; amendments only in writing; remedies are cumulative. Grievance Redressal (9:30 AM – 6:00 PM): Level 1 Smile Center (18001020210, smile@suryodaybank.com); Level 2 Nodal Officer (nodalofficer@suryodaybank.com, 022-40941556); Level 3 Principal Nodal Officer (pno@suryodaybank.com, 022-40941555); CBD Belapur, Navi Mumbai - 400614.',
      '23. Acceptance (26.1-26.6): Borrower(s) and Co-Borrower(s) confirm having read and understood the Agreement, Schedule I, Sanction Letter and Key Fact Statement, consent to electronic execution (Leegality / Aadhaar eSign), and acknowledge receipt.',
    ],
  },
];

export const SANCTION_OTHER_TERMS = [
  '1. Bank reserves the right to amend any of the terms and conditions of the sanction letter or cancel/recall the sanction letter at any time at its sole discretion.',
  '2. The borrower shall execute the Loan Agreement with the Bank and all other documentation as required by the Bank.',
  '3. The borrower(s) shall be deemed to have given their express consent to the Bank to disclose the information and data furnished by them to the bank/regulator and Credit Information Companies (CIBIL / CRIF) as defined by RBI.',
  '4. This sanction letter shall automatically cancel and stand withdrawn at the end of 30 days from issuance unless the borrower complies with all conditions and avails disbursement.',
  '5. The borrower unconditionally agrees that the Bank has an unconditional right to cancel any un-utilized portion of the Facility without prior intimation.',
  '6. The Borrower(s) hereby agree(s) that he/she/we is/are individually, jointly, and severally liable to repay the sanctioned amount along with interest and all other moneys payable under this facility.',
  '7. Bank reserves the right to charge Penalty Charges in case of delay in any payment by the Borrower.',
];

export const KFS_OTHER_CHARGES: [string, string, string, string][] = [
  ['Bounce Charges (+18% Tax)', '500', 'NOC Charges (+18% Tax)', '500'],
  ['Penal Interest (of Principal Outstanding + 18% Tax)', '2%', 'Statement of Account Charges (+18% Tax)', '500'],
  ['EMI Pickup Charges in case of Overdue (Inc 18% Tax)', '250', 'Loan Cancellation (of Principal Outstanding + 18% Tax)', '1%'],
  ['Pre-Closure Charges (of Principal Outstanding + 18% Tax)', '4%', 'Foreclosure Statement Charges (+18% Tax)', '500'],
];
