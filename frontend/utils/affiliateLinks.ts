import { Platform } from 'react-native';
import { Language } from '@/types';

const DEFAULT_AMAZON_DOMAIN = 'www.amazon.com';

// Tolerate values pasted as full URLs: keep only the host
function getAmazonDomain(): string {
  const raw = (process.env.EXPO_PUBLIC_AMAZON_DOMAIN ?? '').trim();
  const cleaned = raw.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return cleaned || DEFAULT_AMAZON_DOMAIN;
}

export function buildAmazonPartUrl(
  vehicle: { year: number; make: string; modelName: string } | undefined,
  part: string
): string {
  const query = vehicle
    ? `${vehicle.year} ${vehicle.make} ${vehicle.modelName} ${part}`
    : part;
  const tag = (process.env.EXPO_PUBLIC_AMAZON_AFFILIATE_TAG ?? '').trim();

  let url = `https://${getAmazonDomain()}/s?k=${encodeURIComponent(query.trim())}`;
  // The affiliate tag is only attached when one is configured
  if (tag) {
    url += `&tag=${encodeURIComponent(tag)}`;
  }
  return url;
}

export function buildNearbyMechanicsUrl(lang: Language): string {
  const query = lang === 'es' ? 'taller mecanico automotriz' : 'auto repair shop';
  const encodedQuery = encodeURIComponent(query);

  // iOS opens Apple Maps natively; other platforms use Google Maps
  if (Platform.OS === 'ios') {
    return `https://maps.apple.com/?q=${encodedQuery}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;
}
