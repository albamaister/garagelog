import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import {
  Calendar,
  ChevronRight,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { AlertStatus } from '@/service/api';
import { formatPart, formatAlertSummary } from '@/utils/formatMaintenance';

const STATUS_VISUALS: Record<
  AlertStatus,
  { iconBg: string; iconColor: string; textColor: string }
> = {
  overdue: {
    iconBg: '#FEF2F2',
    iconColor: '#DC2626',
    textColor: '#DC2626',
  },
  due_soon: {
    iconBg: '#FFFBEB',
    iconColor: '#D97706',
    textColor: '#D97706',
  },
  ok: {
    iconBg: '#F0FDF4',
    iconColor: '#16A34A',
    textColor: '#16A34A',
  },
  untracked: {
    iconBg: theme.colors.primary[50],
    iconColor: theme.colors.primary[500],
    textColor: theme.colors.gray500,
  },
};

export function NextServiceCard() {
  const { t, lang, distanceUnit, nextAlert, loadingRecords } = useApp();

  if (loadingRecords && !nextAlert) {
    return (
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Calendar color={theme.colors.primary[500]} size={20} strokeWidth={2} />
        </View>
        <View style={styles.content}>
          <Text style={styles.label}>{t.home.nextService}</Text>
          <Text style={styles.value}>
            {lang === 'es' ? 'Calculando...' : 'Calculating...'}
          </Text>
        </View>
      </View>
    );
  }

  if (!nextAlert) {
    return (
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Calendar color={theme.colors.primary[500]} size={20} strokeWidth={2} />
        </View>
        <View style={styles.content}>
          <Text style={styles.label}>{t.home.nextService}</Text>
          <Text style={styles.value}>
            {lang === 'es' ? 'Sin intervalos activos' : 'No active intervals'}
          </Text>
          <Text style={styles.estimate}>
            {lang === 'es'
              ? 'Toca para ver tu plan de mantenimiento'
              : 'Tap to view your maintenance schedule'}
          </Text>
        </View>
        <ChevronRight color={theme.colors.gray300} size={20} strokeWidth={2} />
      </View>
    );
  }

  const visuals = STATUS_VISUALS[nextAlert.status];
  const labelText =
    nextAlert.status === 'overdue'
      ? lang === 'es'
        ? 'Servicio vencido'
        : 'Overdue service'
      : t.home.nextService;

  const renderIcon = () => {
    if (nextAlert.status === 'overdue') {
      return (
        <AlertTriangle color={visuals.iconColor} size={20} strokeWidth={2.2} />
      );
    }
    if (nextAlert.status === 'due_soon') {
      return <Clock color={visuals.iconColor} size={20} strokeWidth={2.2} />;
    }
    if (nextAlert.status === 'ok') {
      return (
        <CheckCircle2 color={visuals.iconColor} size={20} strokeWidth={2.2} />
      );
    }
    return <Calendar color={visuals.iconColor} size={20} strokeWidth={2} />;
  };

  return (
    <View style={styles.card}>
      <View style={[styles.iconWrap, { backgroundColor: visuals.iconBg }]}>
        {renderIcon()}
      </View>
      <View style={styles.content}>
        <Text style={styles.label}>{labelText}</Text>
        <Text style={styles.value}>{formatPart(nextAlert.part, lang)}</Text>
        <Text style={[styles.estimate, { color: visuals.textColor }]}>
          {formatAlertSummary(nextAlert, lang, distanceUnit)}
        </Text>
      </View>
      <ChevronRight color={theme.colors.gray300} size={20} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md + 2,
    ...theme.shadows.sm,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  estimate: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.accent[600],
  },
});