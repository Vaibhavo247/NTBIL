const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function isValidVerhoeff(num: string): boolean {
  if (!/^\d+$/.test(num)) return false;
  let c = 0;
  const digits = num.split('').reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
  }
  return c === 0;
}

export function isValidMobile(val: string): boolean {
  return /^[6-9]\d{9}$/.test(val.trim());
}

export function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export function isValidAadhaarOrVid(val: string): boolean {
  const clean = val.replace(/\s+/g, '');
  if (/^[2-9]\d{11}$/.test(clean) && !/^(\d)\1{11}$/.test(clean)) return true;
  if (/^\d{16}$/.test(clean) && !/^(\d)\1{15}$/.test(clean)) return true;
  return false;
}

export function maskAadhaarDisplay(val: string): string {
  const clean = val.replace(/\D/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return '•'.repeat(clean.length);
  const maskedPrefix = '•'.repeat(clean.length - 4);
  const combined = `${maskedPrefix}${clean.slice(-4)}`;
  return combined.match(/.{1,4}/g)?.join(' ') || combined;
}

export function isValidPan(val: string): boolean {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(val.trim().toUpperCase());
}

export function isValidPincode(val: string): boolean {
  return /^[1-9]\d{5}$/.test(val.trim());
}

export function isValidUdyam(val: string): boolean {
  return /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(val.trim().toUpperCase());
}

export function isValidIfsc(val: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(val.trim().toUpperCase());
}
