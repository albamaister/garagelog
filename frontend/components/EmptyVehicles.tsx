import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { Car, Plus } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

interface EmptyVehiclesProps {
  subtitle: string;
  onAdd: () => void;
}

// Shown on Home and History while the account has no vehicles
export function EmptyVehicles({ subtitle, onAdd }: EmptyVehiclesProps) {
  const { t } = useApp();

  return (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        <Car color={theme.colors.primary[500]} size={36} strokeWidth={2} />
      </View>
      <Text style={styles.title}>{t.empty.noVehiclesTitle}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      <Pressable style={styles.cta} onPress={onAdd}>
        <Plus color={theme.colors.white} size={18} strokeWidth={2.5} />
        <Text style={styles.ctaText}>{t.empty.addFirstVehicle}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xl,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.white,
    ...theme.shadows.sm,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.sm,
  },
  title: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.lg,
    color: theme.colors.gray900,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    alignSelf: 'stretch',
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
  },
  ctaText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
});
