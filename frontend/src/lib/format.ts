import type { CosmeticConditionType } from '../types/api';

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCondition(condition: 'NEW' | 'PRE_OWNED'): string {
  return condition === 'NEW' ? 'Brand New' : 'Pre-Owned';
}

export function formatCosmetic(cosmetic?: CosmeticConditionType | null): string {
  switch (cosmetic) {
    case 'LIKE_NEW':
      return 'Like New';
    case 'EXCELLENT':
      return 'Excellent';
    case 'GOOD':
      return 'Good';
    case 'FAIR':
      return 'Fair';
    default:
      return 'Inspected';
  }
}

export function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function buildWhatsAppLink(whatsappNumber: string, message: string): string {
  const digits = whatsappNumber.replace(/\D/g, '') || '919999999999';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatDate(iso: string | Date): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
