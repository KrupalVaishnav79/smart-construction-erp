# Integrated Construction Project Management & ERP Software — Phase & Quotation Reference

## Development Phases Covered in This Repository

### Phase 1 — Complete Construction ERP (Without AI)
- **Web Admin Panel (`apps/web`)**: Head Office Command Dashboard, Purchase & Inventory Management, Internal GST Register, Double-Entry Accounts Ledger, BOQ Management, Tender Checklist & BG/EMD Register, Contractor Billing, Staff HR & GPS Attendance Reports, Labour Muster & DPR Approvals, Role-Based Access Control (8 roles), In-App Notifications.
- **Mobile Field App (`apps/mobile`)**: React Native (Expo) app for Site Engineers & Supervisors featuring GPS Geofence Attendance, Working-Hours Location Pings, 2-Minute Labour Muster Roll, DPR Submission with Site Photos, Site Measurement Entry, Purchase Invoice Camera Upload, and AsyncStorage Offline Queue.
- **Centralized Backend & DB (`apps/api`)**: Express + TypeScript REST API connecting Web & Mobile to one centralized database (zero-config local SQLite or cloud MongoDB Atlas via `MONGODB_URI`).

### Phase 2 — Advanced Automation (Rule-Based, Zero AI)
- **Single-Entry 4-Way Sync**: Posting one purchase invoice atomically updates Purchase Register, Internal GST Register, Site Inventory + BOQ Purchased Qty, and Balanced Double-Entry Accounts Ledger.
- **Automated Contractor Billing**: Fetches approved Work Order/BOQ rates, calculates `Qty × Rate`, automatically deducts Mobilization Advance (capped at balance), Security Deposit/Retention, and TDS.
- **BOQ vs Actual Monitoring**: Real-time remaining balance and automatic `WARNING` / `EXCEEDED` alerts on excess material consumption.
- **Tender & BG/EMD Reminders**: Missing-document highlighting and automated 30 / 15 / 7-day expiry reminders.
- **Attendance Auto-Rules**: Haversine geofence check + automatic `PRESENT` / `HALF_DAY` / `ABSENT` and Overtime calculation.

### Phase 3 — Optional AI Integration (`AI_ENABLED=false` by default)
- Pluggable future capabilities isolated from deterministic Phase 1–2 accounting:
  1. AI Invoice Reader (OCR)
  2. AI Tender Analyzer
  3. AI BOQ Matching
  4. AI Business Assistant
  5. Predictive Project Analysis

---

## Reference Quotation Template (Customize Before Client Submission)

| # | Item | Reference Estimate (INR ₹) |
|---|---|---|
| 1 | Complete Development Cost (Phase 1 + Phase 2) | ₹7,50,000 – ₹12,00,000 |
| 2 | Module-wise Breakdown | Auth/RBAC (₹90k–₹1.2L), Purchase 4-Sync (₹1.8L–₹2.5L), BOQ Control (₹90k–₹1.4L), Contractor Billing (₹1.2L–₹1.8L), Tender & BG/EMD (₹70k–₹1.1L), Staff GPS HR (₹1.1L–₹1.6L), Labour & DPR (₹90k–₹1.4L) |
| 3 | Web Admin + Backend vs Mobile App Split | Web + API + DB (~60%) · Mobile App Android & iOS (~40%) |
| 4 | Estimated Timeline | Phase 1: 12–16 Weeks · Phase 2: +4–5 Weeks (Total ~4–5 Months) |
| 5 | Server & Hosting Charges | ₹3,500 – ₹8,000 / month (Cloud Node + MongoDB Atlas + Object Storage) |
| 6 | Annual Maintenance & Support (AMC) | 15% – 20% of Development Cost / year |
| 7 | Post-Development Warranty | 60 – 90 Days Free Bug-Fix Support post go-live |
| 8 | Phase 3 AI Integration (Optional) | ₹2,50,000 – ₹4,50,000 + AI API usage on actuals |
