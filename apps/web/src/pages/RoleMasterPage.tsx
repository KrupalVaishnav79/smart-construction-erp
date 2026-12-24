import React, { useEffect, useState } from "react";
import { Check, Lock, Plus, Save, Shield, Trash2, Users } from "lucide-react";
import type { Permission, PermissionGroup, RoleDefinition } from "@erp/shared";
import { apiRequest } from "../api";
import { Modal, PageHeader } from "../components/UiKit";

interface RoleWithCount extends RoleDefinition {
  userCount: number;
}

export function RoleMasterPage({
  onPermissionsChanged,
  quickAction,
}: {
  onPermissionsChanged?: () => void;
  quickAction?: { tab: string; modal: string; nonce: number } | null;
}) {
  const [roles, setRoles] = useState<RoleWithCount[]>([]);
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [totalPermsCount, setTotalPermsCount] = useState(34);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [draftPermissions, setDraftPermissions] = useState<Permission[]>([]);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create new custom role modal
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPerms, setNewPerms] = useState<Permission[]>([
    "sites:read",
    "boq:read",
    "dpr:read",
    "notifications:read",
  ]);

  async function loadRoles(preserveSelection = true) {
    setErr("");
    try {
      const res = await apiRequest<{
        roles: RoleWithCount[];
        permissionGroups: PermissionGroup[];
        allPermissions: Permission[];
      }>("/api/roles");
      setRoles(res.roles);
      setGroups(res.permissionGroups);
      setTotalPermsCount(res.allPermissions.length);

      const target =
        (preserveSelection && res.roles.find((r) => r.id === selectedRoleId)) ||
        res.roles[0];
      if (target) {
        selectRole(target);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to load Role Master");
    }
  }

  useEffect(() => {
    loadRoles(false);
  }, []);

  useEffect(() => {
    if (quickAction?.tab === "roles") {
      setShowCreate(true);
    }
  }, [quickAction?.nonce]);

  function selectRole(role: RoleWithCount) {
    setSelectedRoleId(role.id);
    setDraftPermissions([...role.permissions]);
    setDraftName(role.name);
    setDraftDesc(role.description);
  }

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? null;

  function togglePerm(perm: Permission) {
    setDraftPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  }

  function toggleGroup(group: PermissionGroup) {
    const keys = group.items.map((i) => i.key);
    const allChecked = keys.every((k) => draftPermissions.includes(k));
    if (allChecked) {
      setDraftPermissions((prev) => prev.filter((p) => !keys.includes(p)));
    } else {
      setDraftPermissions((prev) => Array.from(new Set([...prev, ...keys])));
    }
  }

  async function handleSaveRole() {
    if (!selectedRole) return;
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/roles/${selectedRole.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: draftName,
          description: draftDesc,
          permissions: draftPermissions,
        }),
      });
      setMsg(
        `Saved ${draftPermissions.length} permissions for role ${selectedRole.code}. Active users on this role inherit changes immediately.`,
      );
      await loadRoles(true);
      onPermissionsChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update role");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const res = await apiRequest<{ role: RoleDefinition }>("/api/roles", {
        method: "POST",
        body: JSON.stringify({
          code: newCode.trim().toUpperCase().replace(/\s+/g, "_"),
          name: newName,
          description: newDesc,
          permissions: newPerms,
        }),
      });
      setShowCreate(false);
      setNewCode("");
      setNewName("");
      setNewDesc("");
      setMsg(`Created custom role '${res.role.name}' (${res.role.code}).`);
      await loadRoles(false);
      setSelectedRoleId(res.role.id);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to create role");
    }
  }

  async function handleDeleteRole(role: RoleWithCount) {
    setErr("");
    setMsg("");
    try {
      await apiRequest(`/api/roles/${role.id}`, { method: "DELETE" });
      setMsg(`Deleted custom role ${role.code}`);
      await loadRoles(false);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to delete role");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Role Master & Dynamic Permission Matrix"
        subtitle="Configure built-in roles or create custom organizational roles with module-level View, Create, Approve & Export access."
        actions={
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Create Custom Role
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Role Directory */}
        <div className="space-y-2.5 lg:col-span-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Configured Roles ({roles.length})
          </div>
          {roles.map((role) => {
            const active = role.id === selectedRoleId;
            const pct = Math.round(
              (role.permissions.length / Math.max(1, totalPermsCount)) * 100,
            );
            return (
              <button
                key={role.id}
                onClick={() => selectRole(role)}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  active
                    ? "border-amber-500 bg-slate-950 text-white shadow-md"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          active ? "text-amber-400" : "text-amber-700"
                        }`}
                      >
                        {role.code}
                      </span>
                      {role.isSystem ? (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            active
                              ? "bg-slate-800 text-slate-300"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          <Lock className="h-2.5 w-2.5" /> System
                        </span>
                      ) : (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-bold">{role.name}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      active
                        ? "bg-slate-800 text-slate-200"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Users className="h-3 w-3" /> {role.userCount}
                  </span>
                </div>
                <p
                  className={`mt-1.5 line-clamp-2 text-xs ${
                    active ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {role.description}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <div
                    className={`h-1.5 flex-1 overflow-hidden rounded-full ${
                      active ? "bg-slate-800" : "bg-slate-200"
                    }`}
                  >
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold">
                    {role.permissions.length}/{totalPermsCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Permission Matrix Editor */}
        {selectedRole && (
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-amber-600" />
                  <span className="font-mono text-xs font-bold text-amber-700">
                    {selectedRole.code}
                  </span>
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  <input
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-900"
                    placeholder="Role Display Name"
                  />
                  <input
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
                    placeholder="Role Description"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!selectedRole.isSystem && (
                  <button
                    type="button"
                    onClick={() => handleDeleteRole(selectedRole)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveRole}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Matrix"}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {groups.map((grp) => {
                const keys = grp.items.map((i) => i.key);
                const selectedInGroup = keys.filter((k) =>
                  draftPermissions.includes(k),
                ).length;
                const allSelected = selectedInGroup === keys.length;

                return (
                  <div
                    key={grp.group}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          {grp.group}
                        </h4>
                        <span className="text-xs text-slate-500">
                          {selectedInGroup} of {keys.length} permissions enabled
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleGroup(grp)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {allSelected ? "Unselect All" : "Select All"}
                      </button>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {grp.items.map((item) => {
                        const checked = draftPermissions.includes(item.key);
                        return (
                          <label
                            key={item.key}
                            className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                              checked
                                ? "border-amber-300 bg-amber-50/90 text-slate-900"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePerm(item.key)}
                                className="h-4 w-4 rounded border-slate-300 accent-amber-600"
                              />
                              <span className="font-medium">{item.label}</span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-400">
                              {item.key}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create Custom Role Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Custom Role"
        subtitle="Define a new role code and choose starter permissions (customizable anytime)."
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Role Code (Uppercase)
              </label>
              <input
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                placeholder="e.g. STORE_KEEPER"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Role Name
              </label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Site Storekeeper"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Description
            </label>
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Manages inward challans, site inventory, and material issue logs"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-700">
              Starter Permissions ({newPerms.length} selected)
            </div>
            <div className="grid max-h-56 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
              {groups.flatMap((g) => g.items).map((item) => {
                const checked = newPerms.includes(item.key);
                return (
                  <label key={item.key} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewPerms((prev) =>
                          prev.includes(item.key)
                            ? prev.filter((p) => p !== item.key)
                            : [...prev, item.key],
                        )
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              <Check className="h-4 w-4" /> Create Role
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
