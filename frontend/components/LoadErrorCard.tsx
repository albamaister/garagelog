import React from 'react';
import { StyleSheet, View, Text, Pressable, ActivityIndicator } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

// Shown instead of the empty state when the vehicle list could not be loaded
export function LoadErrorCard() {
  const { t, loadingRecords, refreshMaintenance } = useApp();

  return (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        <WifiOff color={theme.colors.accent[600]} size={32} strokeWidth={2} />
      </View>
      <Text style={styles.title}>{t.empty.loadErrorTitle}</Text>
      <Text style={styles.subtitle}>{t.empty.loadErrorSubtitle}</Text>
      <Pressable
        style={[styles.cta, loadingRecords && styles.ctaDisabled]}
        onPress={() => void refreshMaintenance()}
        disabled={loadingRecords}
      >
        {loadingRecords ? (
          <ActivityIndicator color={theme.colors.white} size="small" />
        ) : (
          <>
            <RefreshCw color={theme.colors.white} size={16} strokeWidth={2.5} />
            <Text style={styles.ctaText}>{t.empty.retryButton}</Text>
          </>
        )}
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
    width: 64,
    height: 64,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.accent[50],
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
  ctaDisabled: {
    opacity: 0.7,
  },
  ctaText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
});
