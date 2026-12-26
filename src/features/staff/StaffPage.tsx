import React, { useState, useCallback } from 'react';
import { Button, Input, Table, Badge, Dialog, LoadingSpinner, PasswordInput, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { invokeStaffFunction } from '../../lib/staffFunctions';
import { checkPasswordRules, generateSecurePassword } from '../../lib/passwordRules';
import type { Profile } from '../../lib/supabase';

export const StaffPage = () => {
  const [staff, setStaff] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({ username: '', password: '', full_name: '', role: 'doctor' });
  const [roleFilter, setRoleFilter] = useState<'all' | 'owner' | 'doctor' | 'nurse' | 'pharmacist'>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [resettingPwdId, setResettingPwdId] = useState<string | null>(null);
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);
  const [confirmToggleId, setConfirmToggleId] = useState<string | null>(null);
  const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
  const [resetPasswordTarget, setResetPasswordTarget] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const { addToast } = useToast();

  // Delete staff state (GitHub-style confirmation modal).
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; username: string } | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const ROLE_LABELS: Record<string, string> = {
    owner: 'Owner',
    doctor: 'Doctor',
    nurse: 'Nurse',
    pharmacist: 'Pharmacist',
  };

  const generatePassword = useCallback((): string => {
    // Cryptographically secure random source (NOT Math.random).
    return generateSecurePassword();
  }, []);

  const fetchStaff = async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (!error && data) setStaff(data);
    setIsLoading(false);
  };

  React.useEffect(() => {
    (async () => {
      setIsLoading(true);
      await fetchStaff();
      const { data } = await supabase.auth.getUser();
      if (data?.user) setCurrentUserId(data.user.id);
    })();
  }, []);

  const handleAddStaff = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsAdding(true);

    // Client-side validation: all password rules must be met before submitting.
    if (!newStaff.username || !newStaff.full_name || !newStaff.role) {
      addToast('Username, full name and role are required.', 'error');
      setIsAdding(false);
      return;
    }
    const { unmet } = checkPasswordRules(newStaff.password);
    if (unmet.length > 0) {
      addToast('Password does not meet all rules. Fix the items marked below.', 'error');
      setIsAdding(false);
      return;
    }

    const result = await invokeStaffFunction('create-staff', {
      username: newStaff.username,
      password: newStaff.password,
      full_name: newStaff.full_name,
      role: newStaff.role,
    });

    if (result.ok) {
      await fetchStaff();
      setIsAddOpen(false);
      setNewStaff({ username: '', password: '', full_name: '', role: 'doctor' });
      setGeneratedPassword(null);
      addToast('Staff member added successfully.', 'success');
    } else {
      addToast(result.message, 'error');
    }
    setIsAdding(false);
  };

  const openResetPassword = (id: string) => {
    setResetPassword('');
    setGeneratedPassword(null);
    setResetPasswordTarget(id);
    setResetPasswordOpen(true);
  };

  const handleGeneratePassword = () => {
    const pw = generatePassword();
    setGeneratedPassword(pw);
    setResetPassword(pw);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast('Copied to clipboard.', 'success');
    } catch {
      addToast('Unable to copy.', 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e?.preventDefault?.();

    if (!resetPasswordTarget) return;
    const { unmet } = checkPasswordRules(resetPassword);
    if (unmet.length > 0) {
      addToast('Password does not meet all rules. Fix the items marked below.', 'error');
      return;
    }

    setResettingPwdId(resetPasswordTarget);
    const result = await invokeStaffFunction('reset-staff-password', {
      userId: resetPasswordTarget,
      password: resetPassword,
    });
    setResettingPwdId(null);

    if (result.ok) {
      setResetPasswordOpen(false);
      setResetPasswordTarget(null);
      setGeneratedPassword(null);
      setResetPassword('');
      addToast('Password reset successfully.', 'success');
    } else {
      addToast(result.message, 'error');
    }
  };

  const handleCloseResetDialog = () => {
    setResetPasswordOpen(false);
    setResetPasswordTarget(null);
    setResetPassword('');
    setGeneratedPassword(null);
  };

  const handleToggleStatus = (id: string) => {
    setConfirmToggleId(id);
  };

  const confirmToggle = async (confirmed: boolean) => {
    const id = confirmToggleId;
    if (!id) return;
    setConfirmToggleId(null);

    if (!confirmed) return;

    const target = staff.find((s) => s.id === id);
    if (!target) return;
    if (togglingStatusId === id) return; // double-click guard

    const newStatus = !target.is_active;
    setTogglingStatusId(id);
    const result = await invokeStaffFunction('toggle-staff-status', {
      userId: id,
      is_active: newStatus,
    });
    setTogglingStatusId(null);

    if (result.ok) {
      await fetchStaff();
      addToast(`Account ${newStatus ? 'deactivated' : 'activated'} successfully.`, 'success');
    } else {
      addToast(result.message, 'error');
    }
  };

  const openDelete = (id: string, username: string) => {
    setDeleteConfirmInput('');
    setDeleteTarget({ id, username });
  };

  const closeDelete = () => {
    setDeleteTarget(null);
    setDeleteConfirmInput('');
    setDeletingId(null);
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    if (deletingId === target.id) return; // double-click guard
    setDeletingId(target.id);
    const result = await invokeStaffFunction('delete-staff', {
      userId: target.id,
    });
    setDeletingId(null);

    if (result.ok) {
      closeDelete();
      await fetchStaff();
      addToast(`Staff member "${target.username}" deleted successfully.`, 'success');
    } else {
      addToast(result.message, 'error');
    }
  };

  const columns = [
    { header: 'Name', accessor: 'full_name' },
    { header: 'Username', accessor: 'username' },
    { header: 'Role', accessor: 'role' },
    { header: 'Status', accessor: 'status' },
    { header: 'Actions', accessor: 'actions' },
  ];

  const tableData = (staff || [])
    .filter((s) => roleFilter === 'all' || s.role === roleFilter)
    .map((s) => {
      if (!s) return {};
      return {
        ...s,
        role: <span className="text-sm text-foreground">{ROLE_LABELS[s.role] ?? s.role}</span>,
        status: <Badge variant={s.is_active ? 'success' : 'error'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>,
        actions: (
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => s.id && openResetPassword(s.id)}
              className="text-xs py-1 px-2"
              isLoading={resettingPwdId === s.id || resetPasswordTarget === s.id}
              disabled={!s.id || resettingPwdId === s.id || resetPasswordTarget === s.id}
            >
              Reset Pwd
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => s.id && handleToggleStatus(s.id)}
              className="text-xs py-1 px-2"
              isLoading={togglingStatusId === s.id}
              disabled={!s.id || togglingStatusId === s.id}
            >
              {s.is_active ? 'Deactivate' : 'Activate'}
            </Button>
            {/* Destructive Delete: hidden for the logged-in user's own account. */}
            {s.id && s.id !== currentUserId && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => openDelete(s.id, s.username)}
                className="text-xs py-1 px-2 text-red-600 hover:bg-red-50"
                isLoading={deletingId === s.id}
                disabled={deletingId === s.id || deletingId !== null}
              >
                Delete
              </Button>
            )}
          </div>
        )
      };
    });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Staff Management</h1>
          <p className="text-sm text-muted-foreground">Manage hospital personnel and access</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setIsAddOpen(true)}>Add Staff</Button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Filter by role:</span>
        {(['all', 'owner', 'doctor', 'nurse', 'pharmacist'] as const).map((r) => (
          <Button
            key={r}
            variant="ghost"
            size="sm"
            onClick={() => setRoleFilter(r)}
            className={`rounded-control ${roleFilter === r ? 'bg-primary text-primary-foreground' : ''}`}
          >
            {r === 'all' ? 'All' : ROLE_LABELS[r]}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <Table columns={columns} data={tableData} />
      )}

      {/* Add Staff dialog */}
      <Dialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add New Staff">
        <form onSubmit={handleAddStaff} className="space-y-4">
          <Input
            label="Full Name"
            value={newStaff.full_name}
            onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
            required
          />
          <Input
            label="Username"
            value={newStaff.username}
            onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })}
            required
          />
          <PasswordInput
            label="Password"
            minLength={8}
            value={newStaff.password}
            onValueChange={(e) => setNewStaff({ ...newStaff, password: e })}
            required
            className="w-full"
          />
          <PasswordRulesChecklist password={newStaff.password} />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                const pw = generatePassword();
                setGeneratedPassword(pw);
                setNewStaff({ ...newStaff, password: pw });
              }}
              disabled={isAdding}
            >
              Generate password
            </Button>
            {generatedPassword && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleCopy(generatedPassword)}
                disabled={isAdding}
              >
                Copy
              </Button>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground/80">Role</label>
            <select
              className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              value={newStaff.role}
              onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as any })}
            >
              <option value="owner">Owner</option>
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse</option>
              <option value="pharmacist">Pharmacist</option>
            </select>
          </div>
          <Button
            type="submit"
            className="w-full"
            isLoading={isAdding}
            disabled={!allAddFieldsValid(newStaff)}
          >
            Create Account
          </Button>
        </form>
      </Dialog>

      {/* Reset password dialog */}
      <Dialog
        isOpen={resetPasswordOpen}
        onClose={handleCloseResetDialog}
        title={resetPasswordTarget ? 'Reset password' : ''}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <PasswordInput
            label="New password"
            minLength={8}
            value={resetPassword}
            onValueChange={(e) => setResetPassword(e)}
            required
            className="w-full"
          />
          <PasswordRulesChecklist password={resetPassword} />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGeneratePassword}
              disabled={resettingPwdId === resetPasswordTarget}
            >
              Generate password
            </Button>
            {generatedPassword && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleCopy(generatedPassword)}
                disabled={resettingPwdId === resetPasswordTarget}
              >
                Copy
              </Button>
            )}
          </div>
          {generatedPassword && (
            <div className="p-3 rounded-control bg-amber-50 text-amber-700 text-xs font-medium border border-amber-100">
              Showing the generated password once. Copy it now — this password will not be shown again.
            </div>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={handleCloseResetDialog} disabled={resettingPwdId === resetPasswordTarget}>
              Cancel
            </Button>
            <Button type="submit" className="w-full" isLoading={resettingPwdId === resetPasswordTarget} disabled={!allResetRulesMet(resetPassword)}>
              Reset password
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Confirm deactivate/reactivate dialog */}
      <Dialog isOpen={confirmToggleId !== null} onClose={() => setConfirmToggleId(null)} title="Confirm action">
        <form onSubmit={(e) => { e.preventDefault(); confirmToggle(true); }} className="space-y-4">
          <p className="text-sm">
            Are you sure you want to{' '}
            <span className="font-medium">
              {staff.find((s) => s.id === confirmToggleId)?.is_active ? 'deactivate' : 'activate'}
            </span>
            this account?
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => confirmToggle(false)} disabled={togglingStatusId === confirmToggleId}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={togglingStatusId === confirmToggleId}>
              {staff.find((s) => s.id === confirmToggleId)?.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete staff confirmation dialog */}
      <Dialog isOpen={deleteTarget !== null} onClose={closeDelete} title="Delete staff account">
        <form onSubmit={(e) => { e.preventDefault(); handleDelete(); }} className="space-y-4">
          <p className="text-sm">
            Deleting a staff account is permanent. This cannot be undone.
          </p>
          <p className="text-sm">
            To confirm, type <span className="font-mono font-bold">{deleteTarget?.username}</span> exactly as shown:
          </p>
          <Input
            label="Confirmation"
            value={deleteConfirmInput}
            onChange={(e) => setDeleteConfirmInput(e.target.value)}
            placeholder={deleteTarget?.username}
            required
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">
            The username must match exactly (case-sensitive). Pressing Enter does not bypass this check.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={closeDelete} disabled={deletingId === deleteTarget?.id}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={
                deletingId === deleteTarget?.id ||
                deleteConfirmInput !== (deleteTarget?.username ?? '')
              }
              isLoading={deletingId === deleteTarget?.id}
            >
              Delete
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};

function PasswordRulesChecklist({ password }: { password: string }): React.ReactNode {
  const { met, unmet } = checkPasswordRules(password);

  return (
    <div className="mt-1 space-y-0.5">
      {[...met, ...unmet].map((rule) => (
        <div key={rule.id} className="flex items-center gap-1.5 text-xs">
          <span className={`w-1.5 h-1.5 rounded-full ${
            rule.check(password) ? 'bg-green-500' : 'bg-red-500'
          }`} />
          <span className={`text-foreground/70 ${
            rule.check(password) ? 'line-through text-green-600' : 'text-red-600'
          }`}>
            {rule.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function allAddFieldsValid(newStaff: { username: string; password: string; full_name: string; role: string }): boolean {
  return Boolean(newStaff.username && newStaff.full_name && newStaff.role)
    && checkPasswordRules(newStaff.password).unmet.length === 0;
}

function allResetRulesMet(password: string): boolean {
  return checkPasswordRules(password).unmet.length === 0;
}
