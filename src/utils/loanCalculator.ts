export function calculateEmi(principal: number, annualRatePercent: number, months: number): number {
  const monthlyRate = annualRatePercent / 12 / 100;
  if (monthlyRate === 0) return Math.round(principal / months);
  const factor = Math.pow(1 + monthlyRate, months);
  return Math.round((principal * monthlyRate * factor) / (factor - 1));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.round(amount));
}

export function calculateProcessingFee(principal: number, includeGst = true): number {
  const baseFee = Math.round(principal * 0.04); // 4% matches Rs. 12,000 on Rs. 3,00,000
  return includeGst ? Math.round(baseFee * 1.18) : baseFee; // Rs. 14,160 incl. 18% GST
}
