import React, { useEffect, useState } from "react";
import {
  Building2,
  Edit3,
  KeyRound,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import type { RoleDefinition, Site, User } from "@erp/shared";
import { apiRequest } from "../api";
import { Modal, PageHeader, StatusBadge } from "../components/UiKit";

export function UserManagementPage({
  sites,
  quickAction,
}: {
  sites: Site[];
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create Modal
  const [showCreate, setShowCreate] = useState(false);
  const [employeeCode, setEmployeeCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+91 98250 ");
  const [department, setDepartment] = useState("Engineering");
  const [designation, setDesignation] = useState("Site Engineer");
  const [password, setPassword] = useState("Construction@2026");
  const [roleCode, setRoleCode] = useState("SITE_ENGINEER");
  const [assignedSiteIds, setAssignedSiteIds] = useState<string[]>([]);

  // Edit Drawer/Modal
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    department: "",
    designation: "",
    role: "",
    assignedSiteIds: [] as string[],
    active: true,
  });

  // Reset Password Modal
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("Construction@2026");

  async function loadAll() {
    setErr("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const [uRes, rRes] = await Promise.all([
        apiRequest<{ users: User[] }>(`/api/auth/users?${params.toString()}`),
        apiRequest<{ roles: RoleDefinition[] }>("/api/roles").catch(() => ({
          roles: [],
        })),
      ]);
      setUsers(uRes.users);
      setRoles(rRes.roles);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load users");
    }
  }

  useEffect(() => {
    loadAll();
  }, [roleFilter, statusFilter]);

  useEffect(() => {
    if (quickAction?.tab === "users") {
      setShowCreate(true);
    }
  }, [quickAction?.nonce]);

  function openEditModal(u: User) {
    setEditUser(u);
    setEditForm({
      name: u.name,
      phone: u.phone,
      department: u.department ?? "",
      designation: u.designation ?? "",
      role: u.role,
      assignedSiteIds: [...u.assignedSiteIds],
      active: u.active,
    });
  }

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
          department,
          designation,
          password,
          role: roleCode,
          assignedSiteIds,
        }),
      });
      setShowCreate(false);
      setEmployeeCode("");
      setName("");
      setEmail("");
      setAssignedSiteIds([]);
      setMsg(`User '${name}' onboarded under role ${roleCode}.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create user");
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/auth/users/${editUser.id}`, {
        method: "PATCH",
        body: JSON.stringify(editForm),
      });
      setEditUser(null);
      setMsg(`Updated profile, role & site access for ${editForm.name}.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update user");
    }
  }

  async function handleToggleActive(u: User) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/auth/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !u.active }),
      });
      setMsg(
        u.active
          ? `${u.name} suspended (access revoked).`
          : `${u.name} re-activated.`,
      );
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Status update failed");
    }
  }

  async function handleDeleteUser(u: User) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/auth/users/${u.id}`, { method: "DELETE" });
      setMsg(`Deleted user '${u.name}'.`);
      await loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetUser) return;
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/auth/users/${resetUser.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      setMsg(`Password reset successfully for ${resetUser.email}.`);
      setResetUser(null);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Password reset failed");
    }
  }

  const activeCount = users.filter((u) => u.active).length;
  const suspendedCount = users.filter((u) => !u.active).length;
  const siteMap = new Map(sites.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management & Site Access Control"
        subtitle="Onboard Head Office & Site staff, assign dynamic Role Master roles, scope site access, suspend accounts, and reset credentials."
        actions={
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <UserPlus className="h-4 w-4" /> Onboard Staff User
          </button>
        }
      />

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
          {err}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL STAFF</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{users.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ACTIVE ACCOUNTS</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{activeCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>SUSPENDED</span>
            <UserX className="h-4 w-4 text-red-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-red-600">{suspendedCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ROLES CONFIGURED</span>
            <Building2 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{roles.length}</div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadAll()}
            placeholder="Search by name, employee code, email, or department..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">All Roles</option>
          {roles.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name} ({r.code})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active Only</option>
          <option value="SUSPENDED">Suspended Only</option>
        </select>
        <button
          onClick={loadAll}
          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-semibold text-white"
        >
          Filter
        </button>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department & Contact</th>
              <th className="px-4 py-3">Role Master</th>
              <th className="px-4 py-3">Assigned Sites</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-900">{u.name}</div>
                  <div className="font-mono text-xs text-amber-700">
                    {u.employeeCode} · {u.designation || u.role}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div className="font-medium text-slate-800">
                    {u.department || "General"}
                  </div>
                  <div>{u.email}</div>
                  <div>{u.phone}</div>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">
                  {u.assignedSiteIds.length === 0 ? (
                    <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                      All / Head Office
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {u.assignedSiteIds.map((id) => (
                        <span
                          key={id}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700"
                        >
                          {siteMap.get(id)?.code ?? id}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={u.active ? "ACTIVE" : "SUSPENDED"} />
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      onClick={() => {
                        setResetUser(u);
                        setNewPassword("Construction@2026");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3 w-3" /> Reset PW
                    </button>
                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        u.active
                          ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      {u.active ? "Suspend" : "Activate"}
                    </button>
                    <button
                      onClick={() => handleDeleteUser(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Onboard User Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Onboard New ERP Staff User"
        subtitle="Create credentials, assign Role Master role, and restrict access to specific sites."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Employee Code
              </label>
              <input
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="EMP-012"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rajesh Chauhan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Official Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rajesh@constructionerp.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mobile Phone
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Department
              </label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Designation
              </label>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Role Master Role
              </label>
              <select
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Initial Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-700">
              Assigned Construction Sites (leave all unchecked for Head Office / All Sites)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {sites.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={assignedSiteIds.includes(s.id)}
                    onChange={() =>
                      setAssignedSiteIds((prev) =>
                        prev.includes(s.id)
                          ? prev.filter((x) => x !== s.id)
                          : [...prev, s.id],
                      )
                    }
                  />
                  <span>
                    <strong>{s.code}</strong> · {s.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Create Staff Account
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={`Edit Staff Access — ${editUser?.name ?? ""}`}
        subtitle={`Email: ${editUser?.email ?? ""} · Employee Code: ${editUser?.employeeCode ?? ""}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone
              </label>
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Department
              </label>
              <input
                value={editForm.department}
                onChange={(e) =>
                  setEditForm({ ...editForm, department: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Designation
              </label>
              <input
                value={editForm.designation}
                onChange={(e) =>
                  setEditForm({ ...editForm, designation: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assigned Role
              </label>
              <select
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editForm.active}
                  onChange={(e) =>
                    setEditForm({ ...editForm, active: e.target.checked })
                  }
                />
                Account Active (can sign in)
              </label>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-slate-700">
              Site Access Scope (unchecked = all sites for HO roles)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {sites.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={editForm.assignedSiteIds.includes(s.id)}
                    onChange={() =>
                      setEditForm((cur) => ({
                        ...cur,
                        assignedSiteIds: cur.assignedSiteIds.includes(s.id)
                          ? cur.assignedSiteIds.filter((x) => x !== s.id)
                          : [...cur.assignedSiteIds, s.id],
                      }))
                    }
                  />
                  <span>
                    <strong>{s.code}</strong> · {s.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditUser(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title={`Reset Password — ${resetUser?.name ?? ""}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              New Password (minimum 8 characters)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetUser(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Update Password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
