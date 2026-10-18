import type { VerificationStatus } from '../../models';

export interface IdentityVerifier {
  readonly provider: string;
  getStatus(user: { verificationStatus: VerificationStatus }): Promise<VerificationStatus>;
}

export const mockIdentityVerifier: IdentityVerifier = {
  provider: 'MOCK',
  async getStatus(user) {
    return user.verificationStatus;
  },
};

export interface PaymentProvider {
  readonly provider: string;
  charge(input: { amount: number; buyerId: string; reference: string }): Promise<{ status: 'PAID' | 'FAILED'; reference: string }>;
  refund(reference: string): Promise<void>;
}

export const simulatedPayment: PaymentProvider = {
  provider: 'SIMULATED',
  async charge({ amount, reference }) {
    return { status: amount > 0 ? 'PAID' : 'FAILED', reference: `SIM-${reference}` };
  },
  async refund() {
  },
};
