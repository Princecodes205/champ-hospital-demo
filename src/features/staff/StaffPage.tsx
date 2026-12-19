import React, { useState, useCallback } from 'react';
import { Button, Input, Table, Badge, Dialog, LoadingSpinner, PasswordInput, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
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
  const [resetError, setResetError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const { addToast } = useToast();

  // Delete staff state (GitHub-style confirmation modal).
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; username: string } | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const ROLE_LABELS: Record<string, string> = {
    owner: 'Owner',
    doctor: 'Doctor',
    nurse: 'Nurse',
    pharmacist: 'Pharmacist',
  };

  const MIN_PASSWORD_LENGTH = 8;

  const LOWER = 'abcdefghijklmnopqrstuvwxyz';
  const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const DIGITS = '0123456789';
  // Supabase Auth password policy requires at least one symbol; avoid look-alikes.
  const SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?/';
  const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

  const generatePassword = useCallback((): string => {
    // Guarantee one character from each class required by Supabase Auth policy,
    // then fill the rest from the combined look-alike-free alphabet.
    const pw = [
      LOWER[Math.floor(Math.random() * LOWER.length)],
      UPPER[Math.floor(Math.random() * UPPER.length)],
      DIGITS[Math.floor(Math.random() * DIGITS.length)],
      SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
    ];
    for (let i = pw.length; i < 12; i++) {
      pw.push(ALL[Math.floor(Math.random() * ALL.length)]);
    }
    // Shuffle so the required classes are not always in fixed positions.
    return pw.sort(() => Math.random() - 0.5).join('');
  }, []);

  // supabase-js wraps non-2xx Edge Function responses in a generic
  // "Edge Function returned a non-2xx status code" error. The function's real
  // JSON body ({ error: "..." }) can arrive as err.body (object OR raw string),
  // err.data, err.error, or err.error.context. Parse all of them so users see
  // the actual reason rather than the generic wrapper.
  const extractEdgeFunctionError = useCallback(
    async (err: any): Promise<string> => {
      const candidates: any[] = [];
      if (err?.body) candidates.push(err.body);
      if (err?.data) candidates.push(err.data);
      if (err?.error) candidates.push(err.error);
      if (err?.error?.context) candidates.push(err.error.context);

      for (const c of candidates) {
        if (c == null) continue;

        if (typeof c.json === 'function') {
          try {
            const parsed = await c.json();
            if (parsed && typeof parsed === 'object') {
              if (parsed.error) return String(parsed.error);
              if (parsed.message) return String(parsed.message);
              return String(parsed);
            }
            return String(parsed);
          } catch {
            /* not parseable JSON, try next candidate */
          }
        }

        if (typeof c === 'string') {
          try {
            const parsed = JSON.parse(c);
            if (parsed && typeof parsed === 'object') {
              if (parsed.error) return String(parsed.error);
              if (parsed.message) return String(parsed.message);
              return String(parsed);
            }
            return c;
          } catch {
            return c;
          }
        }

        if (typeof c === 'object' && !Array.isArray(c)) {
          if (c.error) return String(c.error);
          if (c.message) return String(c.message);
          const asText = JSON.stringify(c);
          if (asText && asText !== '{}' && asText.length > 2) {
            return asText;
          }
        }

        if (typeof c === 'string' || typeof c === 'number') {
          return String(c);
        }
      }

      const status = err?.status;
      const fallback = err?.message || 'Failed.';
      return status ? `[${status}] ${fallback}` : fallback;
    },
    [],
  );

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
    setAddError(null);
    setIsAdding(true);

    // Client-side validation matching the Edge Function policy (≥ 8 chars).
    if (newStaff.password.length < MIN_PASSWORD_LENGTH) {
      setAddError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      setIsAdding(false);
      return;
    }
    if (!newStaff.username || !newStaff.full_name || !newStaff.role) {
      setAddError('Username, full name and role are required.');
      setIsAdding(false);
      return;
    }

    try {
      const { error } = await supabase.functions.invoke('create-staff', {
        body: newStaff,
      });
      if (error) throw error;
      await fetchStaff();
      setIsAddOpen(false);
      setNewStaff({ username: '', password: '', full_name: '', role: 'doctor' });
      setGeneratedPassword(null);
      addToast('Staff member added successfully.', 'success');
    } catch (err: any) {
      setAddError(await extractEdgeFunctionError(err));
    } finally {
      setIsAdding(false);
    }
  };

  const openResetPassword = (id: string) => {
    setResetError(null);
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
    setResetError(null);

    if (!resetPasswordTarget) return;
    if (resetPassword.length < MIN_PASSWORD_LENGTH) {
      setResetError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setResettingPwdId(resetPasswordTarget);
    try {
      const { error } = await supabase.functions.invoke('reset-staff-password', {
        body: { userId: resetPasswordTarget, password: resetPassword },
      });
      if (error) throw error;
      setResetPasswordOpen(false);
      setResetPasswordTarget(null);
      setGeneratedPassword(null);
      setResetPassword('');
      addToast('Password reset successfully.', 'success');
    } catch (err: any) {
      setResetError(await extractEdgeFunctionError(err));
    } finally {
      setResettingPwdId(null);
    }
  };

  const handleCloseResetDialog = () => {
    setResetPasswordOpen(false);
    setResetPasswordTarget(null);
    setResetPassword('');
    setGeneratedPassword(null);
    setResetError(null);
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
    try {
      const { error } = await supabase.functions.invoke('toggle-staff-status', {
        body: { userId: id, is_active: newStatus },
      });
      if (error) throw error;
      await fetchStaff();
      addToast(`Account ${newStatus ? 'deactivated' : 'activated'} successfully.`, 'success');
    } catch (err: any) {
      addToast(await extractEdgeFunctionError(err), 'error');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const openDelete = (id: string, username: string) => {
    setDeleteError(null);
    setDeleteConfirmInput('');
    setDeleteTarget({ id, username });
  };

  const closeDelete = () => {
    setDeleteTarget(null);
    setDeleteConfirmInput('');
    setDeletingId(null);
    setDeleteError(null);
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    if (deletingId === target.id) return; // double-click guard
    setDeleteError(null);
    setDeletingId(target.id);
    try {
      const { error } = await supabase.functions.invoke('delete-staff', {
        body: { userId: target.id },
      });
      if (error) throw error;
      closeDelete();
      await fetchStaff();
      addToast(`Staff member "${target.username}" deleted successfully.`, 'success');
    } catch (err: any) {
      setDeleteError(await extractEdgeFunctionError(err));
    } finally {
      setDeletingId(null);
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
          {addError && (
            <div className="p-3 rounded-control bg-red-50 text-red-600 text-xs font-medium border border-red-100">
              {addError}
            </div>
          )}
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
            minLength={MIN_PASSWORD_LENGTH}
            value={newStaff.password}
            onValueChange={(e) => setNewStaff({ ...newStaff, password: e })}
            required
            className="w-full"
          />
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
          <p className="text-xs text-muted-foreground">
            Password must be at least {MIN_PASSWORD_LENGTH} characters.
          </p>
          <Button type="submit" className="w-full" isLoading={isAdding}>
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
          {resetError && (
            <div className="p-3 rounded-control bg-red-50 text-red-600 text-xs font-medium border border-red-100">
              {resetError}
            </div>
          )}
          <PasswordInput
            label="New password"
            minLength={MIN_PASSWORD_LENGTH}
            value={resetPassword}
            onValueChange={(e) => setResetPassword(e)}
            required
            className="w-full"
          />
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
            <p className="text-xs text-muted-foreground">
              Password must be at least {MIN_PASSWORD_LENGTH} characters.
            </p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={handleCloseResetDialog} disabled={resettingPwdId === resetPasswordTarget}>
              Cancel
            </Button>
            <Button type="submit" className="w-full" isLoading={resettingPwdId === resetPasswordTarget}>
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
          {deleteError && (
            <div className="p-3 rounded-control bg-red-50 text-red-600 text-xs font-medium border border-red-100">
              {deleteError}
            </div>
          )}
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
