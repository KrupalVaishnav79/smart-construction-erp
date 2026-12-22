import React, { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, Lock, Plus, ShieldCheck } from "lucide-react";
import { USER_ROLES, type Site, type User, type UserRole } from "@erp/shared";
import { apiRequest } from "../api";

interface SystemStatus {
  databaseMode: "sqlite" | "mongodb";
  externalApisUsed: {
    gstApi: boolean;
    eWayBillApi: boolean;
    bankApi: boolean;
    smsOrWhatsappApi: boolean;
  };
  phase3Ai: {
    phase1Complete: boolean;
    phase2Complete: boolean;
    aiEnabled: boolean;
    mode: string;
    note: string;
    modules: Array<{
      key: string;
      name: string;
      phase: string;
      status: string;
      description: string;
    }>;
  };
}

export function AdminSystemPage({
  sites,
  onSitesUpdated,
}: {
  sites: Site[];
  onSitesUpdated: () => void;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // New user form
  const [employeeCode, setEmployeeCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+91 98250 ");
  const [password, setPassword] = useState("Construction@2026");
  const [role, setRole] = useState<UserRole>("SITE_ENGINEER");

  async function loadAll() {
    const [sRes, uRes] = await Promise.all([
      apiRequest<SystemStatus>("/api/system/status"),
      apiRequest<{ users: User[] }>("/api/auth/users").catch(() => ({ users: [] })),
    ]);
    setStatus(sRes);
    setUsers(uRes.users);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiRequest("/api/auth/users", {
        method: "POST",
        body: JSON.stringify({
          employeeCode,
          name,
          email,
          phone,
          password,
          role,
          assignedSiteIds: sites[0] ? [sites[0].id] : [],
        }),
      });
      setEmployeeCode("");
      setName("");
      setEmail("");
      setMsg("User account created with RBAC permissions.");
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "User creation failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Users, RBAC Security & Phase 1-3 Architecture Status
        </h2>
        <p className="text-sm text-slate-500">
          Centralized database status, role permissions, zero external API compliance, and Phase 3 optional AI readiness.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {/* System Compliance & DB Card */}
      {status && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Database className="h-5 w-5 text-amber-600" /> Centralized Architecture & Compliance
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Active Database Mode:{" "}
                <strong className="uppercase">{status.databaseMode}</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                GST / E-Way Bill External API: <strong>Not Used (Internal Only)</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Bank API Integration: <strong>Not Used</strong>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                SMS / WhatsApp API: <strong>Not Used (In-App Notifications)</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Cpu className="h-5 w-5 text-indigo-600" /> Phase 3 AI Integration (Optional)
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {status.phase3Ai.mode}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{status.phase3Ai.note}</p>
            <div className="mt-3 space-y-1.5">
              {status.phase3Ai.modules.map((m) => (
                <div
                  key={m.key}
                  className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{m.name}</span>
                  <span className="text-slate-500">{m.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* User Management */}
      {users.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
            <Lock className="h-4 w-4 text-amber-600" /> User Accounts & Role Matrix
          </div>
          <form onSubmit={handleCreateUser} className="mb-4 grid gap-2.5 md:grid-cols-6">
            <input
              placeholder="Emp Code (EMP-009)"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              placeholder="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Add User
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-mono text-xs">{u.employeeCode}</td>
                    <td className="px-3 py-2 font-medium">{u.name}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">{u.email}</td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        {u.active ? "Active" : "Suspended"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
