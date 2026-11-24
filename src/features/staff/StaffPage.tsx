import React, { useState } from 'react';
import { Button, Input, Table, Badge, Dialog, LoadingSpinner, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import type { Profile } from '../../lib/supabase';

export const StaffPage = () => {
  const [staff, setStaff] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({ username: '', password: '', full_name: '', role: 'doctor' });
  const [roleFilter, setRoleFilter] = useState<'all' | 'owner' | 'doctor' | 'nurse' | 'pharmacist'>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [resettingPwdId, setResettingPwdId] = useState<string | null>(null);
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);
  const { addToast } = useToast();

  const ROLE_LABELS: Record<string, string> = {
    owner: 'Owner',
    doctor: 'Doctor',
    nurse: 'Nurse',
    pharmacist: 'Pharmacist',
  };

  // supabase-js wraps non-2xx Edge Function responses in a generic
  // "Edge Function returned a non-2xx status code" error. The function's real
  // JSON body ({ error: "..." }) can arrive as err.body (object OR raw string),
  // err.data, or err.error. Parse all of them so users see the actual reason
  // (username taken, enum violation, missing field, server config error) rather
  // than the generic wrapper.
  const extractCreateStaffError = async (err: any): Promise<string> => {
    // 1. Gather all candidate carriers of the real message.
    const candidates: any[] = [];
    if (err?.body) candidates.push(err.body);
    if (err?.data) candidates.push(err.data);
    if (err?.error) candidates.push(err.error);

    for (const c of candidates) {
      if (c == null) continue;

      // Response-like object with a .json() method — read and parse it.
      if (typeof c.json === 'function') {
        try {
          const parsed = await c.json();
          if (parsed && typeof parsed === 'object' && parsed.error)
            return String(parsed.error);
          return String(parsed);
        } catch {
          /* not parseable JSON, try next candidate */
        }
      }

      // Raw JSON string.
      if (typeof c === 'string') {
        try {
          const parsed = JSON.parse(c);
          if (parsed && typeof parsed === 'object' && parsed.error)
            return String(parsed.error);
          return c;
        } catch {
          return c;
        }
      }

      // Plain object with .error.
      if (typeof c === 'object' && c.error) return String(c.error);

      // Last-resort stringify for any object body.
      if (typeof c === 'object' && !Array.isArray(c)) {
        const asText = JSON.stringify(c);
        if (asText && asText !== '{}' && asText.length > 2) {
          try {
            const parsed = JSON.parse(asText);
            if (parsed && typeof parsed === 'object' && parsed.error)
              return String(parsed.error);
          } catch {
            /* not JSON, ignore */
          }
        }
      }
    }

    // Fallback: the generic wrapper message.
    return err?.message || 'Failed to add staff.';
  };

  const fetchStaff = async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (!error && data) setStaff(data);
    setIsLoading(false);
  };

  React.useEffect(() => {
    (async () => {
      setIsLoading(true);
      await fetchStaff();
    })();
  }, []);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    // Client-side validation so users get a clear message before hitting the
    // Edge Function (Supabase Auth requires passwords ≥ 6 characters).
    if (newStaff.password.length < 6) {
      addToast('Password must be at least 6 characters.', 'error');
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
      addToast('Staff member added successfully.', 'success');
    } catch (err: any) {
      // supabase-js wraps non-2xx Edge Function responses in a generic
      // "Edge Function returned a non-2xx status code" error. The real reason
      // lives in the function's JSON response body, which can arrive in many
      // shapes: err.body (object, raw JSON string, or a Response), err.data,
      // err.error, or nested inside err. Log the full shape for diagnosis.
      console.error('create-staff error:', err);
      console.error('create-staff error body:', JSON.stringify(err?.body, null, 2));
      addToast(await extractCreateStaffError(err), 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: boolean) => {
    setTogglingStatusId(id);
    const confirmMsg = `Are you sure you want to ${currentStatus ? 'deactivate' : 'activate'} this account?`;
    if (!window.confirm(confirmMsg)) {
      setTogglingStatusId(null);
      return;
    }
    try {
      const { error } = await supabase.functions.invoke('toggle-staff-status', {
        body: { userId: id, is_active: !currentStatus },
      });
      if (error) throw error;
      await fetchStaff();
      addToast(`Account ${currentStatus ? 'deactivated' : 'activated'} successfully.`, 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to update account status.', 'error');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleResetPassword = async (id: string) => {
    setResettingPwdId(id);
    const newPassword = window.prompt('Enter new password:');
    if (!newPassword) {
      setResettingPwdId(null);
      return;
    }
    try {
      const { error } = await supabase.functions.invoke('reset-staff-password', {
        body: { userId: id, password: newPassword },
      });
      if (error) throw error;
      addToast('Password reset successfully.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to reset password.', 'error');
    } finally {
      setResettingPwdId(null);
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
    .filter(s => roleFilter === 'all' || s.role === roleFilter)
    .map(s => {
      if (!s) return {};
      return {
        ...s,
        role: <span className="text-sm text-foreground">{ROLE_LABELS[s.role] ?? s.role}</span>,
        status: <Badge variant={s.is_active ? 'success' : 'error'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>,
        actions: (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => s.id && handleResetPassword(s.id)} className="text-xs py-1 px-2" isLoading={resettingPwdId === s.id} disabled={!s.id || resettingPwdId === s.id}>
            Reset Pwd
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => s.id && handleToggleStatus(s.id, s.is_active)}
            className="text-xs py-1 px-2"
            isLoading={togglingStatusId === s.id}
            disabled={!s.id || togglingStatusId === s.id}
          >
            {s.is_active ? 'Deactivate' : 'Activate'}
          </Button>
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
        {(['all', 'owner', 'doctor', 'nurse', 'pharmacist'] as const).map(r => (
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

      <Dialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add New Staff">
        <form onSubmit={handleAddStaff} className="space-y-4">
          <Input
            label="Full Name"
            value={newStaff.full_name}
            onChange={e => setNewStaff({...newStaff, full_name: e.target.value})}
            required
          />
          <Input
            label="Username"
            value={newStaff.username}
            onChange={e => setNewStaff({...newStaff, username: e.target.value})}
            required
          />
          <Input
            label="Password"
            type="password"
            minLength={6}
            value={newStaff.password}
            onChange={e => setNewStaff({...newStaff, password: e.target.value})}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground/80">Role</label>
            <select
              className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              value={newStaff.role}
              onChange={e => setNewStaff({...newStaff, role: e.target.value as any})}
            >
              <option value="owner">Owner</option>
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse</option>
              <option value="pharmacist">Pharmacist</option>
            </select>
          </div>
          <Button type="submit" className="w-full" isLoading={isAdding}>Create Account</Button>
        </form>
      </Dialog>
    </div>
  );
};
