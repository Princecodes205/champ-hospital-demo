import { useState } from 'react';
import { Button, Input, useToast } from '../../../components/ui';
import { useCreateDrug } from '../usePharmacy';

/** Stage 4 Task 14 — Add drug screen (owner).
 * Name, strength, form, selling price, reorder level.
 */
export const AddDrugPage = () => {
  const { addToast } = useToast();
  const useCreate = useCreateDrug();

  const [name, setName] = useState('');
  const [strength, setStrength] = useState('');
  const [form, setForm] = useState('');
  const [unitPriceNaira, setUnitPriceNaira] = useState('');
  const [creating, setCreating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseInt(unitPriceNaira, 10);

    if (!name.trim()) {
      addToast('Drug name is required.', 'error');
      return;
    }
    if (!strength.trim()) {
      addToast('Strength is required.', 'error');
      return;
    }
    if (!form.trim()) {
      addToast('Form is required.', 'error');
      return;
    }
    if (isNaN(price) || price < 0) {
      addToast('Enter a valid selling price.', 'error');
      return;
    }

    setCreating(true);
    try {
      await useCreate.mutateAsync({
        name: name.trim(),
        strength: strength.trim(),
        form: form.trim(),
        unitPriceNaira: price,
        reorderLevel: 0,
      });
      addToast(`“${name.trim()}” added to the drug catalog.`, 'success');
      setName('');
      setStrength('');
      setForm('');
      setUnitPriceNaira('');
    } catch (err: any) {
      addToast(err.message || 'Failed to add drug.', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Add Drug</h1>
        <p className="text-sm text-muted-foreground">
          Owner only. The selling price snapshots onto future invoices; it does not change
          prices on already-issued invoices.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-6 border rounded-card bg-card">
        <Input
          label="Drug name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="e.g. Paracetamol"
        />
        <Input
          label="Strength"
          value={strength}
          onChange={(e) => setStrength(e.target.value)}
          required
          placeholder="e.g. 500mg"
        />
        <Input
          label="Form"
          value={form}
          onChange={(e) => setForm(e.target.value)}
          required
          placeholder="e.g. Tablet"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Input
            label="Selling price (₦)"
            type="number"
            value={unitPriceNaira}
            onChange={(e) => setUnitPriceNaira(e.target.value)}
            required
            placeholder="0"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Stock begins at zero — use <strong>Receive Stock</strong> to add batches once the
          delivery arrives.
        </p>
        <Button type="submit" className="w-full" isLoading={creating}>
          Add drug
        </Button>
      </form>
    </div>
  );
};
