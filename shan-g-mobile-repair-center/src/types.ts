export type JobStatus = 'received' | 'diagnosing' | 'repaired' | 'not_repaired' | 'closed';
export type LikelihoodLabel = 'Very Likely' | 'Less Likely' | 'Least Likely';
export type PricingTier = 'normal' | 'near_original';

export interface DiagnosisResult {
  name: string;
  likelihood_label: LikelihoodLabel;
  percentage: number;
  troubleshooting_steps?: string[];
  technical_notes?: string[];
  user_suggestions?: string[];
}

export interface RepairJob {
  id: string;
  jobId: string;
  userId: string;
  status: JobStatus;
  deviceModel: string;
  brand: string;
  problemCategory: string;
  followUpAnswers: Record<string, string>;
  diagnosis: {
    possible_issues: DiagnosisResult[];
  };
  pricingTier?: PricingTier;
  amount?: number;
  paymentVerified: boolean;
  createdAt: any;
  updatedAt: any;
  notes?: string;
  customerName: string;
  customerPhone: string;
}

export interface AdminSettings {
  dailyLimit: number;
  currentJobCount: number;
  qrImageUrl: string;
  easyPaisaNumber: string;
  jazzCashNumber: string;
}
