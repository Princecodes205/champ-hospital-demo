import { useEffect, useState } from 'react';
import { Button, Input, LoadingSpinner, useToast } from '../../components/ui';
import {
  useHospitalSettings,
  useUpdateHospitalSettings,
} from './useBillingActions';

export const HospitalSettingsPage = () => {
  const { data, isLoading } = useHospitalSettings();
  const updateSettings = useUpdateHospitalSettings();
  const { addToast } = useToast();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [footer, setFooter] = useState('');
  const [dayCountRule, setDayCountRule] = useState<string>('calendar_days');
  const [settingsId, setSettingsId] = useState<string | null>(null);

  // Populate form from loaded settings (runs once after data arrives)
  useEffect(() => {
    if (data) {
      setName(data.name);
      setAddress(data.address || '');
      setPhone(data.phone || '');
      setFooter(data.receipt_footer || '');
      setDayCountRule(data.day_count_rule ?? 'calendar_days');
      setSettingsId(data.id);
    }
  }, [data]);

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <LoadingSpinner />
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsId) return;
    try {
      await updateSettings.mutateAsync({
        id: settingsId,
        updates: {
          name: name.trim(),
          address: address.trim() || null,
          phone: phone.trim() || null,
          receipt_footer: footer.trim() || null,
          day_count_rule: dayCountRule,
        },
      });
      addToast('Hospital settings saved.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to save settings.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Hospital Settings</h1>
        <p className="text-sm text-muted-foreground">
          These details appear on printed receipts.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-4 p-4 border rounded-card bg-card">
        <Input
          label="Hospital name"
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
        <Input
          label="Address"
          value={address}
          onChange={e => setAddress(e.target.value)}
        />
        <Input
          label="Phone"
          value={phone}
          onChange={e => setPhone(e.target.value)}
        />
        <Input
          label="Receipt footer"
          value={footer}
          onChange={e => setFooter(e.target.value)}
          placeholder="e.g. Thank you for visiting Champ Hospital"
        />
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-foreground/80">Day counting rule (admission billing)</label>
          <select
            className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
            value={dayCountRule}
            onChange={e => setDayCountRule(e.target.value as string)}
          >
            <option value="calendar_days">Calendar days (admission and discharge day each count)</option>
            <option value="elapsed_24h">24-hour periods (rounded up, min 1)</option>
            <option value="nights">Nights (min 1)</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Applies to new admissions. Changing it does not alter already-admitted visits' frozen rate or rule.
          </p>
        </div>
        <Button type="submit" className="w-full" isLoading={updateSettings.isPending}>
          Save Settings
        </Button>
      </form>
    </div>
  );
};
