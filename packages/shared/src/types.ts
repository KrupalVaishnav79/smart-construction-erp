import type { Permission, UserRole } from "./roles.js";

export interface RoleDefinition {
  id: string;
  code: string;
  name: string;
  description: string;
  permissions: Permission[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  phone: string;
  department?: string;
  designation?: string;
  role: UserRole;
  permissions?: Permission[];
  assignedSiteIds: string[];
  active: boolean;
  createdAt: string;
}

export interface Site {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  clientName: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  status: "ACTIVE" | "COMPLETED" | "ON_HOLD";
  budgetAmount: number;
  startDate: string;
  createdAt: string;
}

export interface UploadedFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Vendor {
  id: string;
  name: string;
  gstin: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  createdAt: string;
}

export interface BoqItem {
  id: string;
  siteId: string;
  itemCode: string;
  category: string;
  materialName: string;
  unit: string;
  approvedQty: number;
  approvedRate: number;
  purchasedQty: number;
  consumedQty: number;
  alertThresholdPct: number;
  createdAt: string;
  updatedAt: string;
}

export type GstMode = "CGST_SGST" | "IGST";

export interface PurchaseLineItem {
  boqItemId?: string;
  materialCode: string;
  materialName: string;
  unit: string;
  qty: number;
  rate: number;
  gstRatePct: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface PurchaseEntry {
  id: string;
  siteId: string;
  vendorId: string;
  vendorName: string;
  vendorGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  gstMode: GstMode;
  invoiceFileId?: string;
  invoiceFileName?: string;
  notes?: string;
  items: PurchaseLineItem[];
  subtotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalGst: number;
  grandTotal: number;
  status: "DRAFT" | "SUBMITTED" | "POSTED" | "REJECTED";
  syncedRegisters: boolean;
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  postedAt?: string;
}

export interface PurchaseRegisterRecord {
  id: string;
  purchaseId: string;
  siteId: string;
  vendorId: string;
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxableAmount: number;
  totalGst: number;
  grandTotal: number;
  postedAt: string;
}

export interface GstRegisterRecord {
  id: string;
  purchaseId: string;
  siteId: string;
  vendorName: string;
  vendorGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  gstMode: GstMode;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalItcGst: number;
  postedAt: string;
}

export interface InventoryStock {
  id: string;
  siteId: string;
  boqItemId?: string;
  materialCode: string;
  materialName: string;
  unit: string;
  currentQty: number;
  totalPurchasedQty: number;
  totalConsumedQty: number;
  lastUpdatedAt: string;
}

export interface InventoryMovement {
  id: string;
  siteId: string;
  stockId: string;
  materialCode: string;
  materialName: string;
  movementType: "PURCHASE_IN" | "CONSUMPTION_OUT";
  qty: number;
  referenceType: "PURCHASE" | "CONSUMPTION" | "DPR";
  referenceId: string;
  remarks?: string;
  createdBy: string;
  createdAt: string;
}

export interface AccountsLedgerEntry {
  id: string;
  voucherNo: string;
  siteId: string;
  referenceType: "PURCHASE" | "CONTRACTOR_BILL";
  referenceId: string;
  accountHead: string;
  accountCategory: "EXPENSE" | "TAX_INPUT" | "LIABILITY" | "ADVANCE_ASSET";
  debit: number;
  credit: number;
  narration: string;
  postedAt: string;
}

export interface MaterialConsumptionEntry {
  id: string;
  siteId: string;
  boqItemId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  qtyConsumed: number;
  consumptionDate: string;
  workArea: string;
  dprId?: string;
  recordedBy: string;
  createdAt: string;
}

export interface Contractor {
  id: string;
  name: string;
  trade: string;
  phone: string;
  pan: string;
  gstin?: string;
  defaultRetentionPct: number;
  defaultTdsPct: number;
  mobilizationAdvanceBalance: number;
  createdAt: string;
}

export interface ContractorWorkOrder {
  id: string;
  siteId: string;
  contractorId: string;
  boqItemId?: string;
  itemCode: string;
  description: string;
  unit: string;
  approvedRate: number;
  retentionPct: number;
  tdsPct: number;
  advanceRecoveryPct: number;
  createdAt: string;
}

export interface SiteMeasurement {
  id: string;
  siteId: string;
  contractorId: string;
  workOrderId: string;
  measurementDate: string;
  locationDesc: string;
  length?: number;
  breadth?: number;
  height?: number;
  directQty?: number;
  computedQty: number;
  unit: string;
  photoFileId?: string;
  notes?: string;
  status: "SUBMITTED" | "BILLED";
  billId?: string;
  submittedBy: string;
  createdAt: string;
}

export interface ContractorBillLine {
  measurementId: string;
  workOrderId: string;
  itemCode: string;
  description: string;
  unit: string;
  quantity: number;
  approvedRate: number;
  amount: number;
}

export interface ContractorBill {
  id: string;
  billNumber: string;
  siteId: string;
  contractorId: string;
  contractorName: string;
  periodStart: string;
  periodEnd: string;
  lines: ContractorBillLine[];
  grossAmount: number;
  advanceDeduction: number;
  securityDeposit: number;
  tdsDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netPayable: number;
  status: "GENERATED" | "APPROVED" | "PAID";
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  approvedAt?: string;
}

export interface TenderChecklistItem {
  id: string;
  documentName: string;
  required: boolean;
  uploadedFileId?: string;
  uploadedFileName?: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
}

export interface Tender {
  id: string;
  tenderNo: string;
  title: string;
  authority: string;
  location: string;
  estimatedValue: number;
  submissionDeadline: string;
  status: "PREPARATION" | "SUBMITTED" | "WON" | "LOST";
  checklist: TenderChecklistItem[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BgEmdRecord {
  id: string;
  tenderId: string;
  tenderNo: string;
  instrumentType: "BG" | "EMD";
  instrumentNumber: string;
  bankName: string;
  amount: number;
  issueDate: string;
  expiryDate: string;
  claimExpiryDate?: string;
  status: "ACTIVE" | "RELEASED" | "EXPIRED";
  createdAt: string;
}

export interface StaffAttendance {
  id: string;
  userId: string;
  userName: string;
  employeeCode: string;
  siteId: string;
  siteName: string;
  attendanceDate: string;
  punchInAt: string;
  punchOutAt?: string;
  punchInLat: number;
  punchInLng: number;
  punchOutLat?: number;
  punchOutLng?: number;
  distanceFromSiteMeters: number;
  withinGeofence: boolean;
  workedHours: number;
  overtimeHours: number;
  status: "CHECKED_IN" | "PRESENT" | "HALF_DAY" | "ABSENT";
  notes?: string;
}

export interface LocationLog {
  id: string;
  attendanceId: string;
  userId: string;
  siteId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  withinGeofence: boolean;
  recordedAt: string;
}

export const LABOUR_CATEGORIES = [
  "MASON",
  "HELPER",
  "CARPENTER",
  "BAR_BENDER",
  "ELECTRICIAN",
  "PLUMBER",
  "WELDER",
  "PAINTER",
  "OPERATOR",
] as const;

export type LabourCategory = (typeof LABOUR_CATEGORIES)[number];

export interface LabourAttendanceRecord {
  id: string;
  siteId: string;
  contractorId?: string;
  attendanceDate: string;
  workerName: string;
  category: LabourCategory;
  shift: "FULL_DAY" | "HALF_DAY" | "ABSENT";
  overtimeHours: number;
  dailyWage: number;
  totalWage: number;
  markedBy: string;
  createdAt: string;
}

export interface DprActivity {
  activityName: string;
  locationArea: string;
  quantityDone: number;
  unit: string;
  progressPct: number;
}

export interface DprMaterialUsage {
  boqItemId?: string;
  materialName: string;
  qty: number;
  unit: string;
}

export interface DprReport {
  id: string;
  siteId: string;
  siteName: string;
  reportDate: string;
  weather: "CLEAR" | "CLOUDY" | "RAINY" | "EXTREME_HEAT";
  workSummary: string;
  activities: DprActivity[];
  labourSummary: Record<string, number>;
  totalLabourCount: number;
  materialsUsed: DprMaterialUsage[];
  machineryUsed: string[];
  hindrances?: string;
  photoFileIds: string[];
  status: "SUBMITTED" | "APPROVED" | "RETURNED";
  reviewRemarks?: string;
  submittedBy: string;
  submittedByName: string;
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface InternalNotification {
  id: string;
  targetRoles: UserRole[];
  targetUserId?: string;
  siteId?: string;
  module:
    | "PURCHASE"
    | "BOQ"
    | "BILLING"
    | "TENDER"
    | "HR"
    | "DPR"
    | "AUTOMATION";
  severity: "INFO" | "WARNING" | "CRITICAL";
  title: string;
  message: string;
  referenceId?: string;
  readByUserIds: string[];
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  module: string;
  referenceId: string;
  detail: string;
  createdAt: string;
}

export interface UnitMaster {
  id: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface MaterialMaster {
  id: string;
  materialCode: string;
  name: string;
  category: string;
  unit: string;
  defaultRate: number;
  gstRatePct: number;
  hsnCode?: string;
  active: boolean;
  createdAt: string;
}

export interface LabourTradeMaster {
  id: string;
  code: string;
  name: string;
  defaultDailyWage: number;
  overtimeMultiplier: number;
  active: boolean;
  createdAt: string;
}

export interface WorkerMaster {
  id: string;
  workerCode: string;
  name: string;
  tradeCode: string;
  contractorId?: string;
  siteId?: string;
  phone?: string;
  dailyWage: number;
  active: boolean;
  createdAt: string;
}

export interface MachineryMaster {
  id: string;
  equipmentCode: string;
  name: string;
  category: string;
  ownership: "OWNED" | "RENTED";
  dailyRate: number;
  siteId?: string;
  status: "OPERATIONAL" | "MAINTENANCE";
  createdAt: string;
}

export interface WorkActivityMaster {
  id: string;
  code: string;
  name: string;
  defaultUnit: string;
  category: string;
  active: boolean;
  createdAt: string;
}

export interface CompanySettings {
  id: string;
  companyName: string;
  shortName: string;
  tagline: string;
  certificationBadge: string;
  logoDataUrl: string;
  gstin: string;
  pan: string;
  cin: string;
  pfNumber: string;
  registeredAddress: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  website: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  defaultGstMode: "CGST_SGST" | "IGST";
  defaultRetentionPct: number;
  defaultTdsPct: number;
  defaultAlertThresholdPct: number;
  documentFooterNote: string;
  authorizedSignatoryLabel: string;
  updatedAt: string;
  updatedBy: string;
}

