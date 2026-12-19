import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, Pressable, ActivityIndicator } from 'react-native';
import { Check, Crown } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { PaywallReason, useApp } from '@/context/AppContext';
import { UnauthorizedError } from '@/service/api';
import { AppModal } from './AppModal';

export function PaywallModal() {
  const { t, tier, maxFreeVehicles, paywallVisible, paywallReason, closePaywall, updateTier } =
    useApp();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (paywallVisible) {
      setErrorMsg(null);
      setLoading(false);
    }
  }, [paywallVisible]);

  const copy: Record<PaywallReason, { title: string; subtitle: string }> = {
    vehicles: {
      title: t.paywall.vehiclesTitle,
      subtitle: t.paywall.vehiclesSubtitle.replace('{max}', String(maxFreeVehicles)),
    },
    pdf: { title: t.paywall.pdfTitle, subtitle: t.paywall.pdfSubtitle },
    upgrade: { title: t.paywall.upgradeTitle, subtitle: t.paywall.upgradeSubtitle },
  };
  const { title, subtitle } = copy[paywallReason];

  const benefits = [
    t.paywall.benefitVehicles,
    t.paywall.benefitPdf,
    t.paywall.benefitReminders,
  ];

  const handleUpgrade = async () => {
    if (loading || tier === 'premium') return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await updateTier('premium');
      closePaywall();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        // The context is already signing out; the auth guard takes over
        closePaywall();
        return;
      }
      console.error('Failed to upgrade:', error);
      setErrorMsg(t.paywall.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppModal
      visible={paywallVisible}
      onClose={closePaywall}
      variant="sheet"
      title={title}
      disableClose={loading}
    >
      <View style={styles.iconCircle}>
        <Crown color={theme.colors.accent[600]} size={28} strokeWidth={2} />
      </View>

      <Text style={styles.subtitle}>{subtitle}</Text>

      <View style={styles.benefits}>
        {benefits.map(benefit => (
          <View key={benefit} style={styles.benefitRow}>
            <View style={styles.checkCircle}>
              <Check color={theme.colors.success} size={14} strokeWidth={3} />
            </View>
            <Text style={styles.benefitText}>{benefit}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.price}>{t.paywall.priceLabel}</Text>

      {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

      <Pressable
        style={[styles.cta, loading && styles.ctaDisabled]}
        onPress={handleUpgrade}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={theme.colors.white} size="small" />
        ) : (
          <Text style={styles.ctaText}>{t.paywall.cta}</Text>
        )}
      </Pressable>

      {__DEV__ && <Text style={styles.devNote}>{t.paywall.devNote}</Text>}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.accent[50],
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: theme.spacing.md,
  },
  subtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray600,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  benefits: {
    gap: theme.spacing.sm + 2,
    marginBottom: theme.spacing.md,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm + 2,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: theme.radius.full,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray800,
  },
  price: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.lg,
    color: theme.colors.gray900,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.error,
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  cta: {
    alignItems: 'center',
    justifyContent: 'center',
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
  devNote: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray400,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
  },
});
