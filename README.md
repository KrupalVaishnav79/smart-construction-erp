# Smart Construction ERP (`smart-construction-erp`)

Integrated Construction Project Management & ERP Software connecting **Head Office (Web Admin Panel)** and **Construction Sites (React Native Expo Mobile App)** through one centralized backend & database.

---

## Core Design Principles
- **Zero AI Required (Phase 1 & 2):** Works 100% deterministically through rule-based software automation.
- **Zero External Financial/Messaging APIs:** No GST API, E-Way Bill API, Bank API, SMS API, or WhatsApp API required. All GST registers are internal record-keeping with CSV export, and all alerts are delivered via internal software/mobile notifications.
- **Dual-Mode Database (Zero-Config Local + Cloud MongoDB):**
  - **Local Mode (`--local` or empty `MONGODB_URI`):** Runs out-of-the-box using Node 22 built-in **SQLite** (`.data/erp.sqlite`) with ACID transactions.
  - **Production / Render Mode:** Set `MONGODB_URI` (e.g., MongoDB Atlas) to persist to MongoDB automatically via Mongoose collections and transactions.

---

## Monorepo Structure

```text
smart-construction-erp/
├── packages/shared/       # Shared TypeScript types, RBAC permissions, deterministic calculation engines
├── apps/api/              # Express 5 + TypeScript REST API, Dual SQLite/MongoDB store, Seed & Automation engine
├── apps/web/              # React 19 + Vite + Tailwind v4 Head Office Web Admin Panel
├── apps/mobile/           # React Native (Expo) Field App (GPS, DPR, Labour, Measurements, Offline Queue)
├── tests/                 # Vitest integration tests + Playwright E2E browser suite
├── Dockerfile             # Production container image
└── render.yaml            # Render Blueprint deployment config
```

---

## Implemented Modules

1. **Purchase Management & Entry (1-Click 4-Register Auto-Sync)**
   - Upload purchase invoices (PDF/image), enter supplier & line items (CGST+SGST / IGST).
   - Posting a single entry atomically updates:
     1. **Purchase Register**
     2. **Internal GST Register** (with CSV export)
     3. **Site Inventory Stock & Movement Log** (+ BOQ `purchasedQty`)
     4. **Accounts Ledger** (balanced Double-Entry Debit = Credit)
2. **Contractor Billing**
   - Site Engineers submit measurements (`Length × Breadth × Height` or direct Qty).
   - Billing engine automatically fetches approved Work Order / BOQ rates, computes `Qty × Rate`, deducts Mobilization Advance (capped at remaining balance), Security Deposit / Retention, TDS, and other deductions, and generates printable Contractor RA Bills.
3. **BOQ vs Actual Material Consumption**
   - Tracks site-wise Approved BOQ vs Purchased vs Consumed vs Remaining Balance & Stock in Hand.
   - Generates automatic internal alerts when utilization crosses threshold or exceeds approved BOQ quantity.
4. **Tender Management & BG/EMD Reminders**
   - Predefined tender document checklists with file uploads and verification.
   - Automatically highlights **missing/unverified documents**.
   - Tracks Bank Guarantees (BG) and EMDs with 30-day, 15-day, 7-day, and expired internal alerts.
5. **Staff Attendance & HR Management**
   - Mobile GPS geofenced Punch-In / Punch-Out (Haversine distance verification).
   - Authorized location tracking strictly during active shift (`CHECKED_IN` to `PUNCHED_OUT`).
   - Automatic status evaluation (`PRESENT`, `HALF_DAY`, `ABSENT`) and overtime hours + Daily / Weekly / Monthly HR Reports.
6. **Labour Attendance & Daily Progress Report (DPR)**
   - Labour-wise & category-wise attendance muster roll with automatic wage calculation.
   - DPR submission from site (auto-linked labour counts, activities, site photos, optional BOQ material usage) immediately visible at Head Office for PM/Admin approval.
7. **Enterprise Governance (Role Master, User Management, Site Master & Audit Trail)**
   - **Role Master & Dynamic Permission Matrix (`/api/roles`):** Create custom roles or customize built-in role permissions across 34 granular module actions.
   - **User Management (`/api/auth/users`):** Onboard staff, filter/search, edit multi-site access, suspend/reactivate, and admin password resets.
   - **Project & Site Master (`/api/sites`):** Configure project budgets, status, and GPS geofence coordinates/radius.
   - **Audit Trail (`/api/audit-logs`):** Filterable history of Role, User, Site, Purchase, Billing, BOQ, DPR & Automation actions.
8. **Phase 2 Automation & Phase 3 Optional AI Readiness**
   - Rule-based automation runner (`POST /api/automation/run-checks`) for BOQ excess, BG/EMD expiry, missing tender docs, and missing daily DPR reminders.
   - Phase 3 AI capabilities (`AI_ENABLED=false` by default) isolated cleanly for future opt-in.

---

## Quick Start (Local Mode — No MongoDB URL Needed)

```bash
npm install
npm run build
npm run start:local
```

Open `http://localhost:4000` in your browser.

### Demo Accounts (Password: `Construction@2026`)
- **Director / Admin:** `admin@constructionerp.in`
- **Project Manager:** `pm@constructionerp.in`
- **Accounts Head:** `accounts@constructionerp.in`
- **Purchase Manager:** `purchase@constructionerp.in`
- **Site Engineer:** `engineer@constructionerp.in`
- **Site Supervisor:** `supervisor@constructionerp.in`
- **HR Manager:** `hr@constructionerp.in`
- **Tender Executive:** `tender@constructionerp.in`

---

## Running with MongoDB Atlas / Production

Copy `.env.example` to `.env` and set:
```env
NODE_ENV=production
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=smart_construction_erp
JWT_SECRET=<32-plus-character-random-secret>
```
Then run:
```bash
npm run build
npm start
```

---

## Mobile App (`apps/mobile` — React Native + Expo)

```bash
cd apps/mobile
npm install
npx expo start
```
Set the Server URL in the Mobile Login screen (e.g. `http://10.0.2.2:4000` for Android Emulator or your machine/Render HTTPS URL for physical devices). Includes AsyncStorage offline queue for DPR & Labour Muster submissions in low-network site areas.

---

## Testing & Verification

```bash
npm run lint
npm test
npm run test:e2e
```
