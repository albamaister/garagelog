import React from 'react';
import { StyleSheet, View, Text, Pressable, Linking } from 'react-native';
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  CheckCircle2,
  Sparkles,
} from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { formatPart, formatAlertSummary } from '@/utils/formatMaintenance';

export function MaintenanceAlertCard() {
  const { t, lang, distanceUnit, alerts, selectedVehicle } = useApp();

  const urgentAlerts = alerts.filter(
    a => a.status === 'overdue' || a.status === 'due_soon'
  );
  const topAlert = urgentAlerts[0];
  const trackedCount = alerts.filter(a => a.status !== 'untracked').length;
  const totalCount = alerts.length;

  // Case 1: At least one overdue or upcoming maintenance item
  if (topAlert) {
    const isOverdue = topAlert.status === 'overdue';
    const partLabel = formatPart(topAlert.part, lang);
    const extraCount = urgentAlerts.length - 1;

    const titleText = isOverdue
      ? lang === 'es'
        ? `Mantenimiento vencido: ${partLabel}`
        : `Overdue maintenance: ${partLabel}`
      : lang === 'es'
        ? `Próximo mantenimiento: ${partLabel}`
        : `Upcoming maintenance: ${partLabel}`;

    const summaryText = formatAlertSummary(topAlert, lang, distanceUnit);
    const descText =
      extraCount > 0
        ? lang === 'es'
          ? `${summaryText} · +${extraCount} más en tu plan`
          : `${summaryText} · +${extraCount} more in your schedule`
        : summaryText;

    const handleOpenAmazon = () => {
      const vehicleName = selectedVehicle?.model ?? '';
      const query = encodeURIComponent(`${vehicleName} ${topAlert.part}`.trim());
      Linking.openURL(`https://www.amazon.com/s?k=${query}`);
    };

    const handleFindShops = () => {
      const query = encodeURIComponent(
        lang === 'es' ? 'taller mecánico cerca de mí' : 'auto repair shop near me'
      );
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
    };

    return (
      <View style={[styles.card, isOverdue && styles.cardOverdue]}>
        <View style={styles.header}>
          <View style={[styles.iconBadge, isOverdue && styles.iconBadgeOverdue]}>
            <AlertTriangle
              color={isOverdue ? '#DC2626' : theme.colors.accent[600]}
              size={20}
              strokeWidth={2.2}
            />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>{titleText}</Text>
            <Text style={styles.desc}>{descText}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.affiliateButton} onPress={handleOpenAmazon}>
            <ExternalLink
              color={theme.colors.accent[600]}
              size={15}
              strokeWidth={2}
            />
            <Text style={styles.affiliateText}>{t.home.viewPartsAmazon}</Text>
          </Pressable>
          <Pressable style={styles.shopButton} onPress={handleFindShops}>
            <MapPin color={theme.colors.primary[600]} size={15} strokeWidth={2} />
            <Text style={styles.shopText}>{t.home.findShopsNearby}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // Case 2: Tracked services exist and none are overdue or due soon
  if (trackedCount > 0) {
    const allTracked = trackedCount === totalCount;
    const titleText = allTracked
      ? lang === 'es'
        ? 'Vehículo al día'
        : 'All caught up'
      : lang === 'es'
        ? `${trackedCount} de ${totalCount} servicios monitoreados al día`
        : `${trackedCount} of ${totalCount} tracked services up to date`;

    const descText = allTracked
      ? lang === 'es'
        ? 'No tienes mantenimientos vencidos ni próximos por ahora.'
        : 'You have no overdue or upcoming services right now.'
      : lang === 'es'
        ? 'Registra más mantenimientos o actualiza tu odómetro para ampliar el monitoreo.'
        : 'Log more services or update your odometer to track additional items.';

    return (
      <View style={[styles.card, styles.cardOk]}>
        <View style={styles.statusRow}>
          <View style={[styles.iconBadge, styles.iconBadgeOk]}>
            <CheckCircle2 color="#16A34A" size={20} strokeWidth={2.2} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>{titleText}</Text>
            <Text style={styles.desc}>{descText}</Text>
          </View>
        </View>
      </View>
    );
  }

  // Case 3: No tracked maintenance records yet
  return (
    <View style={[styles.card, styles.cardNeutral]}>
      <View style={styles.statusRow}>
        <View style={[styles.iconBadge, styles.iconBadgeNeutral]}>
          <Sparkles color={theme.colors.primary[500]} size={20} strokeWidth={2} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>
            {lang === 'es' ? 'Alertas automáticas listas' : 'Automatic alerts ready'}
          </Text>
          <Text style={styles.desc}>
            {lang === 'es'
              ? 'Registra tu último cambio de aceite o frenos y calcularemos cuándo toca el siguiente.'
              : 'Log your last oil or brake service and we will calculate when the next one is due.'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.accent[50],
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md + 2,
    borderWidth: 1,
    borderColor: '#FDE68A',
    ...theme.shadows.sm,
  },
  cardOverdue: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  cardOk: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  cardNeutral: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.gray200,
  },
  header: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.md,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeOverdue: {
    backgroundColor: '#FEE2E2',
  },
  iconBadgeOk: {
    backgroundColor: '#DCFCE7',
  },
  iconBadgeNeutral: {
    backgroundColor: theme.colors.primary[50],
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray800,
  },
  desc: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
  },
  actions: {
    gap: theme.spacing.sm,
  },
  affiliateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm + 2,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.accent[400],
    ...theme.shadows.sm,
  },
  affiliateText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: '#5C3D00',
  },
  shopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm + 2,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.primary[100],
  },
  shopText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.primary[600],
  },
});