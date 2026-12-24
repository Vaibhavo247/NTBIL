import { jsPDF } from 'jspdf';
import { OnboardingState } from '../types/onboarding';
import {
  AGREEMENT_CONTENTS_LIST,
  END_USE_PROHIBITED_PURPOSES,
  KFS_OTHER_CHARGES,
  SANCTION_OTHER_TERMS,
  SMA_NPA_TABLES,
  UNSECURED_LOAN_AGREEMENT_SECTIONS,
  buildAgreementContext,
  normalizeNtbilText,
} from './agreementTemplate';

const MARGIN_X = 40;
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const FOOTER_LIMIT = PAGE_HEIGHT - 64;

function drawSuryodayBanner(doc: jsPDF, subtitle = 'A BANK OF SMILES'): number {
  doc.setFillColor(242, 125, 32);
  doc.rect(0, 0, PAGE_WIDTH, 6, 'F');

  doc.setFillColor(10, 46, 110);
  doc.circle(PAGE_WIDTH / 2 - 76, 38, 12, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('SURYODAY', PAGE_WIDTH / 2 - 54, 41);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, PAGE_WIDTH / 2 - 54, 53);
  doc.setDrawColor(203, 213, 225);
  doc.line(MARGIN_X, 64, PAGE_WIDTH - MARGIN_X, 64);
  return 80;
}

function drawPageFooter(doc: jsPDF, ctx: ReturnType<typeof buildAgreementContext>) {
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, PAGE_HEIGHT - 46, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 46);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      ctx.applicantSigned
        ? `eSigned via Aadhaar (Leegality) - ${ctx.applicantName} [${ctx.applicantTxnId}]`
        : 'Applicant eSign (Leegality Aadhaar) Pending',
      MARGIN_X,
      PAGE_HEIGHT - 33
    );
    doc.text(
      ctx.coApplicantSigned && ctx.coApplicantName !== 'NA'
        ? `Co-Applicant Signed [${ctx.coApplicantTxnId}]`
        : `Authenticated / Page ${p} of ${pageCount}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 33,
      { align: 'right' }
    );
    doc.text(
      'SURYODAY SMALL FINANCE BANK LTD. • www.suryodaybank.com • CIN: L65923MH2008PLC261472',
      PAGE_WIDTH / 2,
      PAGE_HEIGHT - 20,
      { align: 'center' }
    );
  }
}

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight = 12,
  fontSize = 9,
  bold = false
): number {
  const clean = normalizeNtbilText(text);
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(clean, maxWidth) as string[];
  let curY = y;
  for (const line of lines) {
    if (curY > FOOTER_LIMIT) {
      doc.addPage();
      curY = 48;
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
    }
    doc.text(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawKeyValueTable(
  doc: jsPDF,
  rows: [string, string][],
  startY: number,
  leftColWidth = 175
): number {
  let y = startY;
  const rightColWidth = CONTENT_WIDTH - leftColWidth;

  for (const [label, value] of rows) {
    const cleanLabel = normalizeNtbilText(label);
    const cleanValue = normalizeNtbilText(value || '—');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const lLines = doc.splitTextToSize(cleanLabel, leftColWidth - 12) as string[];
    doc.setFont('helvetica', 'normal');
    const vLines = doc.splitTextToSize(cleanValue, rightColWidth - 12) as string[];
    const rowHeight = Math.max(lLines.length, vLines.length) * 11 + 10;

    if (y + rowHeight > FOOTER_LIMIT) {
      doc.addPage();
      y = 48;
    }

    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(248, 250, 252);
    doc.rect(MARGIN_X, y, leftColWidth, rowHeight, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X + leftColWidth, y, rightColWidth, rowHeight, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(lLines, MARGIN_X + 6, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.text(vLines, MARGIN_X + leftColWidth + 6, y + 13);

    y += rowHeight;
  }
  return y;
}

function drawGridTable(
  doc: jsPDF,
  headers: string[],
  rows: string[][],
  colWidths: number[],
  startY: number
): number {
  let y = startY;
  const drawRow = (cells: string[], isHeader: boolean) => {
    doc.setFont('helvetica', isHeader ? 'bold' : 'normal');
    doc.setFontSize(8);
    const splitCells = cells.map((c, idx) =>
      doc.splitTextToSize(normalizeNtbilText(c), colWidths[idx] - 10)
    ) as string[][];
    const maxLines = Math.max(...splitCells.map((s) => s.length), 1);
    const h = maxLines * 10 + 10;
    if (y + h > FOOTER_LIMIT) {
      doc.addPage();
      y = 48;
    }
    let cx = MARGIN_X;
    splitCells.forEach((lines, idx) => {
      doc.setDrawColor(148, 163, 184);
      if (isHeader) {
        doc.setFillColor(241, 245, 249);
        doc.rect(cx, y, colWidths[idx], h, 'FD');
      } else {
        doc.rect(cx, y, colWidths[idx], h, 'S');
      }
      doc.setTextColor(15, 23, 42);
      doc.text(lines, cx + 5, y + 12);
      cx += colWidths[idx];
    });
    y += h;
  };

  drawRow(headers, true);
  rows.forEach((r) => drawRow(r, false));
  return y;
}

/**
 * Builds the complete Suryoday Small Finance Bank Ltd. NTBIL Loan Agreement Packet PDF
 * matching the official 25-page sample structure with dynamic application values.
 */
export function buildLoanAgreementPdf(state: OnboardingState): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const ctx = buildAgreementContext(state);

  /* === PAGE 1: COVER & INDEX === */
  let y = drawSuryodayBanner(doc);
  y += 26;

  // Cover graphic card
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(PAGE_WIDTH / 2 - 58, y, 116, 86, 10, 10, 'FD');
  doc.setFillColor(10, 46, 110);
  doc.triangle(
    PAGE_WIDTH / 2 - 42,
    y + 42,
    PAGE_WIDTH / 2,
    y + 14,
    PAGE_WIDTH / 2 + 42,
    y + 42,
    'F'
  );
  doc.setFillColor(255, 255, 255);
  doc.rect(PAGE_WIDTH / 2 - 28, y + 42, 56, 32, 'FD');
  doc.setFillColor(255, 107, 0);
  doc.rect(PAGE_WIDTH / 2 - 8, y + 52, 16, 22, 'F');
  y += 126;

  const coverFields: [string, string][] = [
    ['Customer Name', ctx.applicantName],
    ['Reference No.', ctx.refNo],
    ['Loan Account No.', ctx.loanAccountNo],
  ];
  doc.setFontSize(11.5);
  for (const [label, value] of coverFields) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(label, MARGIN_X + 10, y);
    doc.text(':', MARGIN_X + 145, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, MARGIN_X + 160, y);
    doc.setDrawColor(30, 41, 59);
    doc.line(MARGIN_X + 158, y + 4, PAGE_WIDTH - MARGIN_X - 10, y + 4);
    y += 30;
  }

  y += 8;
  doc.setFillColor(10, 46, 110);
  doc.rect(MARGIN_X + 8, y, CONTENT_WIDTH - 16, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('NTBIL UNSECURED BUSINESS LOAN AGREEMENT PACKET', MARGIN_X + 16, y + 13);
  y += 38;

  doc.setTextColor(15, 23, 42);
  for (const item of AGREEMENT_CONTENTS_LIST) {
    y = addWrappedText(doc, item, MARGIN_X + 12, y, CONTENT_WIDTH - 24, 18, 10.5, false);
  }

  /* === PAGE 2-4: SCHEDULE I TO THE LOAN AGREEMENT === */
  doc.addPage();
  y = 44;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('SCHEDULE I TO THE LOAN AGREEMENT', PAGE_WIDTH / 2, y, { align: 'center' });
  y += 18;

  y = drawKeyValueTable(
    doc,
    [
      ['Branch / Place / Date', `${ctx.branchName} | Place: ${ctx.place} | Date: ${ctx.dateStr}`],
      ['Address', ctx.applicantAddress],
      ['1. Place of execution of this Agreement', ctx.place],
      ['2. Date, month & year of execution', ctx.dateStr],
      ['2.1 Purpose of the Loan', ctx.purposeOfLoan],
      [
        '3. The Bank / Lender',
        'Suryoday Small Finance Bank Ltd., a Bank incorporated under the Companies Act, 1956 and a Banking Company under the Banking Regulation Act 1949 having Registered Office at 1101, Sharda Terraces, Plot 65, Sector 11, CBD Belapur, Navi Mumbai - 400 614.',
      ],
      [
        '(a) Details of the Borrower',
        `Mr./Mrs./Messers ${ctx.applicantName} (PAN: ${ctx.applicantPan}), residing at / office: ${ctx.applicantAddress} | Tel: +91 ${ctx.applicantMobile} | Email: ${ctx.applicantEmail}`,
      ],
      [
        '(b) Details of the Co-Borrower',
        ctx.coApplicantName !== 'NA'
          ? `Mr./Mrs. ${ctx.coApplicantName} (${ctx.coApplicantRelationship || 'Co-Applicant'}, PAN: ${ctx.coApplicantPan}), residing at: ${ctx.coApplicantAddress} | Tel: +91 ${ctx.coApplicantMobile} | Email: ${ctx.coApplicantEmail}`
          : 'Not Applicable',
      ],
      ['(c) & (d) Additional Co-Borrowers', 'Nil (Dual-party individual execution by Applicant & Co-Applicant)'],
      [
        'Inclusions in Borrower & Co-Borrower(s)',
        'The expressions "Borrower(s)" and "Co-borrower(s)" shall mean and include their legal heirs, representatives in interest, executors, administrators and assigns etc.',
      ],
    ],
    y,
    170
  );

  y += 14;
  y = addWrappedText(
    doc,
    `Nature of Facility: Unsecured Business Loan (NTBIL). Loan Amount: Rs. ${ctx.loanAmountFormatted}  |  Repayment: Monthly`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    13,
    9,
    true
  );
  y = addWrappedText(
    doc,
    `(i) Equated Monthly Instalments (EMI) start date: ${ctx.emiStartDateStr} repayable in ${ctx.tenureMonths} monthly EMIs of Rs. ${ctx.emiFormatted} on 5th of every month.`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5
  );
  y = addWrappedText(
    doc,
    `(ii) Repayment amount (excluding penalties/charges): Principal + Interest Rs. ${ctx.totalRepayableFormatted} (Principal: Rs. ${ctx.loanAmountFormatted} and Interest: Rs. ${ctx.totalInterestFormatted}).`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5
  );
  y = addWrappedText(
    doc,
    '(iii) In default of payment of any EMI, entire Principal along with interest and other charges shall immediately become due and payable.',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5
  );
  y = addWrappedText(
    doc,
    `Fixed Rate (for ${ctx.tenureMonths} months): ${ctx.interestRate}% p.a. with monthly rest (linked to RBI Repo / FBIL T-Bill EBLR as published on www.fbil.org.in, www.rbi.org.in & www.suryodaybank.com).`,
    MARGIN_X,
    y + 4,
    CONTENT_WIDTH,
    12,
    8.5
  );

  y += 10;
  y = drawKeyValueTable(
    doc,
    [
      [
        'Prepayment Charges',
        '4% of principal including all dues + applicable taxes; in part disbursement cases, restriction letter applies per Bank policy.',
      ],
      ['Bounce & Swap Charges', 'Bounce of Cheque/NACH charges: Rs. 500/- per instance including GST. Swap Charges: Rs. 500/- per instance incl. GST.'],
      [
        'Penal Charges',
        'On payment default: 1% of amount in default or Rs. 250/- whichever is higher per instance. For non-adherence of loan/sanction terms: Rs. 5,000/- per instance.',
      ],
      ['Processing Fees (Non-Refundable)', `Rs. ${ctx.feeInclGstFormatted} (incl. 18% GST) | Moratorium: NO`],
    ],
    y,
    170
  );

  y += 12;
  y = drawGridTable(
    doc,
    ['Bank Account Details for crediting the Loan Amount', 'Verified Account Particulars'],
    [
      ["Bank Account Holder's Name", ctx.bankHolderName],
      ['Account No.', ctx.bankAccountNo],
      ['Account Type', ctx.bankAccountType],
      ['Bank Name', ctx.bankName],
      ['Branch & IFSC Code', `${ctx.bankBranch} (${ctx.bankIfsc})`],
    ],
    [210, CONTENT_WIDTH - 210],
    y
  );

  /* === PAGE: VERNACULAR LANGUAGE DECLARATION === */
  doc.addPage();
  y = 54;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('DOCUMENT OBTAINED FOR VERNACULAR LANGUAGE DECLARATION', PAGE_WIDTH / 2, y, {
    align: 'center',
  });
  y += 28;
  y = addWrappedText(
    doc,
    `Date: ${ctx.dateStr}\nTo,\nThe Branch Manager\nSuryoday Small Finance Bank Ltd., ${ctx.branchName} Branch\n\nDear Sir / Madam,`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );
  y += 8;
  y = addWrappedText(
    doc,
    `We, the Applicant(s) Mr./Ms. ${ctx.applicantName} have understood the document (AQF/CIF/Loan Agreement) as explained to me and agree to abide by all the terms and conditions of the account opening & NTBIL loan agreement.`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );
  y += 12;
  y = addWrappedText(
    doc,
    `I confirm having read out and explained the contents of this Agreement to Mr./Ms. ${ctx.applicantName}${
      ctx.coApplicantName !== 'NA' ? ` & Co-Applicant ${ctx.coApplicantName}` : ''
    } residing at ${ctx.applicantAddress}, and he/she/they confirmed understanding and acceptance.`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );
  y += 24;
  y = addWrappedText(
    doc,
    `Place: ${ctx.place}    |    Date: ${ctx.dateStr}\n1) Applicant: ${ctx.applicantName} (${
      ctx.applicantSigned ? 'Aadhaar eSigned ✓' : 'Signature'
    })\n2) Co-Applicant 1: ${ctx.coApplicantName} (${
      ctx.coApplicantSigned ? 'Aadhaar eSigned ✓' : 'Signature'
    })`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    16,
    9.5,
    true
  );

  /* === PAGE: DEMAND PROMISSORY NOTE === */
  doc.addPage();
  y = 54;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('DEMAND PROMISSORY NOTE', PAGE_WIDTH / 2, y, { align: 'center' });
  y += 24;
  y = addWrappedText(
    doc,
    `INR ${ctx.loanAmountFormatted}/-                                                     Date: ${ctx.dateStr}  |  Place: ${ctx.place}`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5,
    true
  );
  y += 10;
  y = addWrappedText(
    doc,
    `ON DEMAND, I/We, ${ctx.applicantName}${
      ctx.coApplicantName !== 'NA' ? ` and ${ctx.coApplicantName}` : ''
    }, hereby promise to pay to Suryoday Small Finance Bank Limited or order or wherever demanded, the sum of INR ${ctx.loanAmountFormatted}/- (INR ${ctx.loanAmountWords} Only), for value received, together with the compound interest thereon at ${ctx.interestRate}% p.a. with monthly rests or such other rate as the Bank may fix from time to time, from the date hereof till the date of payment. Presentment for payment and noting and protest of this note are hereby unconditionally waived.`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    15,
    9.5
  );
  y += 18;
  y = drawKeyValueTable(
    doc,
    [
      ['Borrower Name', `${ctx.applicantName}  [Revenue Stamp of Re. 1/- affixed / eSigned]`],
      ['Co-Borrower 1 Name', `${ctx.coApplicantName}  [Revenue Stamp of Re. 1/- affixed / eSigned]`],
      ['Residential / Office Address', ctx.applicantPermanentAddress],
      ['Communication Address', ctx.applicantAddress],
    ],
    y,
    170
  );

  /* === PAGE: DECLARATION BY THE BORROWER ON THE END USE OF FUNDS === */
  doc.addPage();
  y = 54;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('DECLARATION BY THE BORROWER ON THE END USE OF FUNDS', PAGE_WIDTH / 2, y, {
    align: 'center',
  });
  y += 24;
  y = addWrappedText(
    doc,
    `Date: ${ctx.dateStr}\nTo, Suryoday Small Finance Bank Limited, ${ctx.branchName}\nSub: End use of funds`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5,
    true
  );
  y += 10;
  y = addWrappedText(
    doc,
    `I/We, ${ctx.applicantName}${
      ctx.coApplicantName !== 'NA' ? ` & ${ctx.coApplicantName}` : ''
    } refer to the application no. ${ctx.refNo} Dated ${ctx.dateStr} submitted by me/us to Suryoday Small Finance Bank Limited for availing NTBIL Unsecured Business Loan.`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );
  y += 8;
  y = addWrappedText(
    doc,
    'I/We hereby represent, warrant and confirm that the aforesaid purpose is a valid business purpose and is not speculative or illegal/unlawful/antisocial in any manner. I/We further agree and undertake that I/we will not utilize the facility amount for:',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );
  y += 6;
  for (const clause of END_USE_PROHIBITED_PURPOSES) {
    y = addWrappedText(doc, clause, MARGIN_X + 10, y, CONTENT_WIDTH - 14, 13, 9);
  }
  y += 12;
  y = addWrappedText(
    doc,
    'Any breach or default in complying with all or any of the aforesaid undertaking(s) will constitute an Event of Default under the facility documents.',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    14,
    9.5
  );

  /* === PAGE: SMA, NPA CLASSIFICATION EXAMPLES === */
  doc.addPage();
  y = 50;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('Example of SMA, NPA Classification and NPA Upgradation of Term Loan Cases', PAGE_WIDTH / 2, y, {
    align: 'center',
  });
  y += 18;
  y = addWrappedText(
    doc,
    '1.A. IRAC Circular Para No. 2.12(i) — Interest and/or instalment of principal remains overdue for more than 90 days:',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5,
    true
  );
  y = drawGridTable(doc, ['Date', 'DPD', 'Classification'], SMA_NPA_TABLES.classification1A, [190, 140, 185], y + 4);
  y += 14;
  y = addWrappedText(
    doc,
    '1.B. Circular Para No. 4.2.5 — Upgradation of NPA Account on full repayment of arrears:',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5,
    true
  );
  y = drawGridTable(
    doc,
    ['Date', 'Due Amount', 'DPD', 'Classification'],
    SMA_NPA_TABLES.upgradation1B,
    [150, 120, 110, 135],
    y + 4
  );
  y += 14;
  y = addWrappedText(
    doc,
    '2.A & 2.B. IRAC Circular Para No. 4.2.7 — Borrower-wise Asset Classification & Upgradation:',
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12,
    8.5,
    true
  );
  y = drawGridTable(
    doc,
    ['Customer ID', 'Facility Name', 'Date', 'NPA / Upgrade Status'],
    SMA_NPA_TABLES.borrowerUpgrade2B,
    [80, 140, 95, 200],
    y + 4
  );

  /* === PAGES: AGREEMENT FOR UNSECURED BUSINESS LOAN (CLAUSES 1-23) === */
  doc.addPage();
  y = 50;
  for (const sec of UNSECURED_LOAN_AGREEMENT_SECTIONS) {
    if (y > FOOTER_LIMIT - 40) {
      doc.addPage();
      y = 50;
    }
    doc.setTextColor(10, 46, 110);
    y = addWrappedText(doc, sec.title, MARGIN_X, y, CONTENT_WIDTH, 13, 10, true);
    doc.setTextColor(15, 23, 42);
    for (const para of sec.paragraphs) {
      y = addWrappedText(doc, para, MARGIN_X, y, CONTENT_WIDTH, 12, 8.5, false) + 2;
    }
    y += 6;
  }

  /* === PAGE: SANCTION LETTER === */
  doc.addPage();
  y = drawSuryodayBanner(doc, 'SANCTION LETTER — NTBIL UNSECURED BUSINESS LOAN');
  y += 10;
  y = addWrappedText(
    doc,
    `Date: ${ctx.dateStr}    |    Customer Name: ${ctx.applicantName}\nAddress: ${ctx.applicantAddress}`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    13,
    9,
    true
  );
  y += 6;
  y = addWrappedText(
    doc,
    `Please refer to your financial assistance application # ${ctx.refNo} for a loan facility from Suryoday Small Finance Bank Ltd. We have sanctioned a sum of Rs. ${ctx.loanAmountFormatted}/- on the following Terms & Conditions:`,
    MARGIN_X,
    y,
    CONTENT_WIDTH,
    12.5,
    9
  );
  y += 6;
  y = drawGridTable(
    doc,
    ['Sr.', 'Term', 'Sanctioned Particular'],
    [
      ['01', 'Sanction Amount', `Rs. ${ctx.loanAmountFormatted}/-`],
      ['02', 'Rate of Interest % P.A.', `${ctx.interestRate}% (Annualized Reducing Balance)`],
      ['03', 'Nature of Loan', 'Unsecured Business Loan (NTBIL)'],
      ['04', 'Fixed / Floating', 'Fixed Rate of Interest'],
      ['05', 'Repayment Account', ctx.bankAccountNo],
      ['06', 'Primary Repayment Mode', 'NACH / Standing Instruction'],
      ['07', 'Tenor (Months) & No. of EMIs', `${ctx.tenureMonths} Months / ${ctx.tenureMonths} EMIs (Rs. ${ctx.emiFormatted} p.m.)`],
      ['08', 'Processing Fees (incl. GST)', `Rs. ${ctx.feeInclGstFormatted}`],
      ['09', 'Penal & Bounce Charges', 'Penal: 1% or Rs. 250 min; Bounce: Rs. 500 per instance incl. GST'],
      ['10', 'Prepayment Charges', '4% + Applicable Taxes'],
      ['11', 'Jurisdiction & Arbitration', 'Arbitration before sole Arbitrator appointed by Bank at Mumbai'],
    ],
    [34, 175, CONTENT_WIDTH - 209],
    y
  );
  y += 10;
  y = addWrappedText(doc, 'Other Terms and Conditions:', MARGIN_X, y, CONTENT_WIDTH, 13, 9.5, true);
  for (const t of SANCTION_OTHER_TERMS) {
    y = addWrappedText(doc, t, MARGIN_X, y, CONTENT_WIDTH, 11.5, 8.2);
  }

  /* === PAGE: ANNEXURE F - KEY FACT STATEMENT CUM LOAN SCHEDULE === */
  doc.addPage();
  y = 48;
  doc.setTextColor(10, 46, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Annexure F: Key Fact Statement cum Loan Schedule', PAGE_WIDTH / 2, y, {
    align: 'center',
  });
  y += 16;

  y = drawGridTable(
    doc,
    ['KFS Field', 'Customer / Facility Details', 'Key Metric', 'Value'],
    [
      ['Name of Customer', ctx.applicantName, 'PAN #', ctx.applicantPan],
      ['Mobile Number', `+91 ${ctx.applicantMobile}`, 'Loan Amount (A)', `Rs. ${ctx.loanAmountFormatted}`],
      ['Name of Co-Applicant', ctx.coApplicantName, 'Int Rate (Reducing)', `${ctx.interestRate}% p.a.`],
      ['Purpose of Loan', ctx.purposeOfLoan, 'Total Interest (B)', `Rs. ${ctx.totalInterestFormatted}`],
      ['Look-up Period', '7 Days', 'Net Disbursement (A-C)', `Rs. ${ctx.netDisbursementFormatted}`],
      ['Total No of Inst / Tenure', `${ctx.tenureMonths} Monthly EMIs`, 'Total Payable (A+B)', `Rs. ${ctx.totalRepayableFormatted}`],
      ['Aadhaar UID #', ctx.applicantAadhaarMasked, 'APR (%)', ctx.aprStr],
      ['Processing Fees + GST (C)', `Rs. ${ctx.feeExclGstFormatted} + Rs. ${ctx.feeGstFormatted} = Rs. ${ctx.feeInclGstFormatted}`, 'EMI Amount', `Rs. ${ctx.emiFormatted}`],
    ],
    [130, 145, 120, CONTENT_WIDTH - 395],
    y
  );

  y += 12;
  y = addWrappedText(doc, 'Other Charges:', MARGIN_X, y, CONTENT_WIDTH, 12, 9, true);
  y = drawGridTable(
    doc,
    ['Charge Type', 'Value', 'Charge Type', 'Value'],
    KFS_OTHER_CHARGES,
    [185, 65, 195, CONTENT_WIDTH - 445],
    y + 2
  );

  y += 12;
  y = drawKeyValueTable(
    doc,
    [
      ['Loan Service Provider (LSP)', 'Suryoday Small Finance Bank Limited (NTBIL Digital Lending)'],
      [
        'Nodal Grievance Redressal Officer',
        'Address: 1101, Sharda Terraces, Plot No. 65, Sector 11, CBD Belapur, Navi Mumbai - 400614 | Email: nodalofficer@suryodaybank.com | Tel: 022-40941556',
      ],
      [
        'Dual Aadhaar eSign Status',
        `Applicant: ${ctx.applicantSigned ? `Signed (${ctx.applicantTxnId})` : 'Pending'} | Co-Applicant: ${
          ctx.coApplicantName !== 'NA'
            ? ctx.coApplicantSigned
              ? `Signed (${ctx.coApplicantTxnId})`
              : 'Pending'
            : 'N/A'
        }`,
      ],
    ],
    y,
    170
  );

  drawPageFooter(doc, ctx);
  return doc;
}

export function downloadKfsSanctionPdf(state: OnboardingState): void {
  const ctx = buildAgreementContext(state);
  const doc = buildLoanAgreementPdf(state);
  doc.save(`NTBIL_Loan_Agreement_${ctx.refNo}.pdf`);
}
