import { z } from 'zod';

export const visitStatusEnum = z.enum([
  'waiting_triage',
  'waiting_doctor',
  'in_consultation',
  'admitted',
  'completed',
  'cancelled',
]);

export type VisitStatus = z.infer<typeof visitStatusEnum>;

export interface Visit {
  id: string;
  patient_id: string;
  status: VisitStatus;
  reason: string;
  assigned_doctor_id: string | null;
  admitted_at: string | null;
  discharged_at: string | null;
  ward: string | null;
  admission_service_id: string | null;
  admission_rate_naira: number | null;
  admission_day_rule: string | null;
  billable_days: number;
  admission_charge_naira: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  payment_status: string | null;
}

export interface VisitWithPatient extends Visit {
  patients: {
    full_name: string;
    patient_number: string;
    date_of_birth: string;
  };
}
