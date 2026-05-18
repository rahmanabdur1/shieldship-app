// Common types used across frontend and backend

export interface Merchant {
  id: string;
  shopifyShopId: string;
  shopName: string;
  email: string;
  plan: string;
  isActive: boolean;
  protectionFeeBasis: 'fixed' | 'percentage';
  protectionFeeAmount: number;
  platformCommission: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingProtectionOrder {
  id: string;
  merchantId: string;
  shopifyOrderId: string;
  shopifyOrderNumber: number;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
  protectionFee: number;
  protectionOpted: boolean;
  coverage: string;
  trackingNumber?: string;
  carrier?: string;
  estimatedDelivery?: string;
  status: 'active' | 'claimed' | 'refunded' | 'expired';
  createdAt: string;
  expiresAt: string;
}

export interface ProtectionClaim {
  id: string;
  merchantId: string;
  orderProtectionId: string;
  claimNumber: string;
  status: 'submitted' | 'review' | 'approved' | 'rejected' | 'paid';
  issueType: 'lost' | 'stolen' | 'damaged';
  claimAmount: number;
  description: string;
  submittedAt: string;
  reviewedAt?: string;
  approvedAt?: string;
  payoutAt?: string;
  evidence?: ClaimEvidence[];
  notes?: ClaimNote[];
  fraudSignals?: FraudSignal[];
}

export interface ClaimEvidence {
  id: string;
  claimId: string;
  fileUrl: string;
  fileType: 'image' | 'document' | 'video';
  fileName: string;
  uploadedAt: string;
}

export interface ClaimNote {
  id: string;
  claimId: string;
  note: string;
  author: string;
  createdAt: string;
}

export interface FraudSignal {
  id: string;
  claimId: string;
  signalType: string;
  score: number;
  createdAt: string;
}

export interface FraudAlert {
  id: string;
  merchantId: string;
  alertType: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  isResolved: boolean;
  resolvedAt?: string;
  createdAt: string;
}

export interface BillingAccount {
  id: string;
  merchantId: string;
  stripeCustomerId: string;
  subscriptionId?: string;
  subscriptionStatus: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  nextBillingDate?: string;
  monthlyRevenueCut: number;
  monthlyMerchantEarned: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardOverview {
  totalOrders: number;
  protectedOrders: number;
  optInRate: number;
  totalClaims: number;
  approvedClaims: number;
  approvalRate: number;
  totalRevenue: number;
  totalClaimPayouts: number;
  profit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    pages: number;
  };
}

export interface APIError {
  error: string;
  code?: string;
}
