# MediVault – Unified Lifetime Patient Health Record Platform

**One Patient. One Permanent Health ID. One Complete Lifetime Medical History. Multiple Connected Healthcare Providers. Secure Sharing with Patient Consent.**

## Architecture (PERN Stack)
- **Database**: PostgreSQL + Prisma ORM (UUID primary keys, 20 normalized relational tables)
- **Backend**: Node.js + Express.js (ES Modules, Modular Monolith, JWT + bcrypt, Helmet, Rate Limiting, Multer private storage)
- **Frontend**: React.js + Vite + React Router v6 + Axios + Context API
- **AI (Optional)**: Google Gemini API (privacy-first anonymized summarization with structured clinical fallback)

## Core Features
1. **Permanent Patient Health ID (`MV-XXXX-XXXX`) & Identity QR Code** (non-sensitive verification payload only)
2. **Pan-India Healthcare Provider Onboarding** (Hospitals, Clinics, Diagnostic Labs, Radiology Centres) with Super Admin verification
3. **Role-Based Access Control (RBAC)** across `PATIENT`, `DOCTOR`, `LAB_PROFESSIONAL`, `RADIOLOGY_PROFESSIONAL`, `OTHER_PROFESSIONAL`, `HOSPITAL_ADMIN`, and `SUPER_ADMIN`
4. **Clinical Workflows**: Encounters, Diagnoses (ICD-10), Digital Prescriptions, Structured Lab Reports, Radiology Reports, and Private Document Downloads
5. **Intelligent Lifetime Medical History Timeline** with filtering (Category, Hospital, Doctor, Date) and Lab Value Trend Comparison
6. **Patient Consent & Cross-Hospital Sharing**: Access requests, category-level permissions, expiration, instant revocation, 24h emergency break-glass access, and audit logs
7. **Intelligent Duplicate Test Detection**: Clinical alias matching across authorized records to prevent redundant testing
8. **AI-Assisted Medical Report & History Summarization** with mandatory clinician-review disclaimers

## Quick Start (Local Development)

### 1. Database & Backend Setup
```powershell
cd server
cp .env.example .env   # Configure DATABASE_URL and JWT secrets
npm install
npx prisma migrate dev
node prisma/seed.js    # Seeds Super Admin, Apollo Hospital, and Staff roles
node src/server.js
```

### 2. Frontend Setup
```powershell
cd client
npm install
npm run dev
```

### 3. Docker Deployment
```powershell
docker compose up --build -d
```

## Demo Seed Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `admin@medivault.com` | `Admin@123456` |
| Doctor (Apollo) | `dr.sharma@apollo.com` | `Doctor@123456` |
| Hospital Admin (Apollo) | `hospital.admin@apollo.com` | `Hospital@123456` |
| Lab Professional | `lab.tech@apollo.com` | `LabTech@123456` |
| Radiology Professional | `radio.tech@apollo.com` | `RadioTech@123456` |

## API Endpoints (`/api/v1`)
- `GET /health` — API health check
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET /patients/verify/:healthId`, `GET/PUT /patients/profile`, `GET /patients/search`, `POST /patients/detect-duplicate`
- `POST /organizations/register`, `GET /organizations`, `PATCH /organizations/:id/verify`, `POST/GET /organizations/:id/departments`, `POST/GET /organizations/:id/staff`
- `POST /encounters`, `GET /encounters/hospital`, `GET/PATCH /encounters/:id`
- `POST /diagnoses`, `POST /prescriptions`
- `POST /laboratory`, `PATCH /laboratory/:id/verify`
- `POST /imaging`, `PATCH /imaging/:id/verify`
- `POST /documents`, `GET /documents/:id/download`, `PATCH /documents/:id/verify`
- `GET /medical-records/my-history`, `GET /medical-records/patient/:healthId`, `GET /medical-records/patient/:healthId/compare`
- `POST /medical-records/check-duplicate-test`, `POST /medical-records/patient/:healthId/ai-summary`, `POST /medical-records/lab-reports/:id/ai-summary`
- `POST /access-requests`, `GET /access-requests/my-requests`, `POST /access-requests/:id/respond`, `POST /access-requests/emergency`
- `GET /consents/my-consents`, `PATCH /consents/:id/revoke`, `GET /consents/access-history`
- `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/toggle-status`, `GET /audit`

## Running End-to-End Tests
```powershell
node server/tests/e2e.test.js
```
