# Suryoday MSME Self-Onboarding Application

Full-stack React + TypeScript + Tailwind CSS + Express + SQLite (`node:sqlite`) web application implementing the MSME Express Loan Self-Onboarding journey and Underwriter Ops Desk.

## Project Structure

```text
msme-self-onboarding/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server/
│   ├── index.ts                # Express REST API (OTP, KYC, Udyam, uploads, IFSC, eSign, Underwriter)
│   ├── db.ts                   # SQLite schema & initialization (server/data/msme.db)
│   └── services/
│       └── providers.ts        # Verhoeff Aadhaar, PAN, Udyam, and IFSC adapters
└── src/
    ├── App.tsx                 # React Router routes, step guards, and draft hydration
    ├── api/client.ts           # Typed frontend REST API client
    ├── types/onboarding.ts     # Shared application & screen state types
    ├── utils/
    │   ├── loanCalculator.ts   # Reducing-balance EMI & GST processing fee helpers
    │   ├── pdfGenerator.ts     # Key Fact Statement & Sanction Letter PDF generator (jsPDF)
    │   └── validators.ts       # Indian KYC, Verhoeff Aadhaar, PAN, Pincode, Udyam, IFSC checks
    └── components/
        ├── common/             # AppHeader, CameraCaptureModal, LoanApprovalModal, OtpVerificationBox, StepProgressBar, SuryodayLogo
        └── screens/            # All onboarding step screens + UnderwriterDashboard
```

## Quick Start

```bash
npm install
npm run dev:full
```

- **Borrower Onboarding Portal:** `http://localhost:5173/apply/kyc`
- **Underwriter Ops Desk:** `http://localhost:5173/underwriter`
- **Express API:** `http://127.0.0.1:4000`
# NTBIL
