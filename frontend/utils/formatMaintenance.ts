import { Language } from '@/types';
import { ApiServiceAlert, DistanceUnit } from '@/service/api';

const PART_LABELS: Record<string, { es: string; en: string }> = {
  'engine oil': { es: 'Aceite de motor', en: 'Engine oil' },
  'oil filter': { es: 'Filtro de aceite', en: 'Oil filter' },
  'tire rotation': { es: 'Rotación de llantas', en: 'Tire rotation' },
  'air filter': { es: 'Filtro de aire', en: 'Air filter' },
  'cabin air filter': { es: 'Filtro de cabina', en: 'Cabin air filter' },
  'wiper blades': { es: 'Limpiaparabrisas', en: 'Wiper blades' },
  'brake fluid': { es: 'Líquido de frenos', en: 'Brake fluid' },
  'brake pads': { es: 'Pastillas de freno', en: 'Brake pads' },
  battery: { es: 'Batería', en: 'Battery' },
  tires: { es: 'Llantas', en: 'Tires' },
  'transmission fluid': { es: 'Aceite de transmisión', en: 'Transmission fluid' },
  coolant: { es: 'Anticongelante', en: 'Coolant' },
  'spark plugs': { es: 'Bujías', en: 'Spark plugs' },
};

const ACTION_LABELS: Record<string, { es: string; en: string }> = {
  change: { es: 'Cambio', en: 'Change' },
  'oil change': { es: 'Cambio de aceite', en: 'Oil change' },
  inspection: { es: 'Inspección', en: 'Inspection' },
  repair: { es: 'Reparación', en: 'Repair' },
  rotation: { es: 'Rotación', en: 'Rotation' },
  replacement: { es: 'Reemplazo', en: 'Replacement' },
};

function capitalize(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function formatPart(part: string, lang: Language): string {
  const key = part.trim().toLowerCase();
  return PART_LABELS[key]?.[lang] ?? capitalize(part);
}

export function formatAction(action: string, lang: Language): string {
  const key = action.trim().toLowerCase();
  return ACTION_LABELS[key]?.[lang] ?? capitalize(action);
}

function formatDuration(days: number, lang: Language): string {
  if (days < 60) {
    return lang === 'es'
      ? `${days} ${days === 1 ? 'día' : 'días'}`
      : `${days} ${days === 1 ? 'day' : 'days'}`;
  }

  const totalMonths = Math.round(days / 30);

  // Switch to years when near a whole year or >= 2 years for readability
  if (
    totalMonths >= 22 ||
    (totalMonths >= 11 && totalMonths <= 13)
  ) {
    const years = Math.max(1, Math.round(totalMonths / 12));
    return lang === 'es'
      ? `${years} ${years === 1 ? 'año' : 'años'}`
      : `${years} ${years === 1 ? 'year' : 'years'}`;
  }

  return lang === 'es' ? `${totalMonths} meses` : `${totalMonths} months`;
}

export function formatAlertSummary(
  alert: ApiServiceAlert,
  lang: Language,
  unit: DistanceUnit = 'mi'
): string {
  if (alert.status === 'untracked') {
    const monthsLabel =
      alert.monthsInterval >= 12 && alert.monthsInterval % 12 === 0
        ? lang === 'es'
          ? `${alert.monthsInterval / 12} ${alert.monthsInterval === 12 ? 'año' : 'años'}`
          : `${alert.monthsInterval / 12} ${alert.monthsInterval === 12 ? 'yr' : 'yrs'}`
        : lang === 'es'
          ? `${alert.monthsInterval} meses`
          : `${alert.monthsInterval} mos`;

    return lang === 'es'
      ? `Sin registro previo (cada ${alert.mileageInterval.toLocaleString()} ${unit} / ${monthsLabel})`
      : `No previous record (every ${alert.mileageInterval.toLocaleString()} ${unit} / ${monthsLabel})`;
  }

  const distance = alert.milesRemaining ?? 0;
  const days = alert.daysRemaining ?? 0;

  if (alert.status === 'overdue') {
    if (distance <= 0 && alert.trigger === 'mileage') {
      const over = Math.abs(distance).toLocaleString();
      return lang === 'es'
        ? `Vencido por ${over} ${unit}`
        : `Overdue by ${over} ${unit}`;
    }
    const overDays = Math.abs(days);
    return lang === 'es'
      ? `Vencido hace ${overDays} ${overDays === 1 ? 'día' : 'días'}`
      : `Overdue by ${overDays} ${overDays === 1 ? 'day' : 'days'}`;
  }

  const distanceText =
    lang === 'es'
      ? `en ${distance.toLocaleString()} ${unit}`
      : `in ${distance.toLocaleString()} ${unit}`;

  const timeText = formatDuration(days, lang);

  return alert.trigger === 'time'
    ? lang === 'es'
      ? `en ~${timeText} (${distance.toLocaleString()} ${unit})`
      : `in ~${timeText} (${distance.toLocaleString()} ${unit})`
    : `${distanceText} (~${timeText})`;
}