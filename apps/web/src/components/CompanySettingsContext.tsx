import React, { createContext, useContext, useEffect, useState } from "react";
import type { CompanySettings } from "@erp/shared";
import { apiRequest } from "../api";

export const DEFAULT_CLIENT_COMPANY_SETTINGS: CompanySettings = {
  id: "company_profile",
  companyName: "Smart Construction & Infra ERP Pvt. Ltd.",
  shortName: "Smart Construction ERP",
  tagline: "Engineering, Procurement & Construction Control System",
  certificationBadge: "ISO 9001 Project Governance · Head Office Central Ledger",
  logoDataUrl: "",
  gstin: "",
  pan: "",
  cin: "",
  pfNumber: "",
  registeredAddress: "",
  city: "",
  state: "",
  pincode: "",
  phone: "",
  email: "",
  website: "",
  bankName: "",
  accountNumber: "",
  ifscCode: "",
  branchName: "",
  defaultGstMode: "CGST_SGST",
  defaultRetentionPct: 5,
  defaultTdsPct: 2,
  defaultAlertThresholdPct: 90,
  documentFooterNote: "System-generated verified ERP document",
  authorizedSignatoryLabel: "Authorized Signatory",
  updatedAt: "",
  updatedBy: "",
};

interface CompanySettingsContextValue {
  company: CompanySettings;
  refreshSettings: (authenticated?: boolean) => Promise<void>;
}

const CompanySettingsContext = createContext<CompanySettingsContextValue>({
  company: DEFAULT_CLIENT_COMPANY_SETTINGS,
  refreshSettings: async () => {},
});

export function CompanySettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [company, setCompany] = useState<CompanySettings>(
    DEFAULT_CLIENT_COMPANY_SETTINGS,
  );

  async function refreshSettings(authenticated = false) {
    try {
      if (authenticated) {
        const res = await apiRequest<{ settings: CompanySettings }>("/api/settings");
        if (res.settings) {
          setCompany(res.settings);
          return;
        }
      }
      const pub = await apiRequest<{ branding: Partial<CompanySettings> }>(
        "/api/settings/public",
      );
      if (pub.branding) {
        setCompany((prev) => ({ ...prev, ...pub.branding }));
      }
    } catch {
      // Keep current/default branding gracefully if network fails
    }
  }

  useEffect(() => {
    refreshSettings(Boolean(localStorage.getItem("erp_token")));
  }, []);

  return (
    <CompanySettingsContext.Provider value={{ company, refreshSettings }}>
      {children}
    </CompanySettingsContext.Provider>
  );
}

export function useCompanySettings(): CompanySettingsContextValue {
  return useContext(CompanySettingsContext);
}
