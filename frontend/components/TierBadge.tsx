import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { Crown, Lock } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

interface TierBadgeProps {
  onPress?: () => void;
}

export function TierBadge({ onPress }: TierBadgeProps) {
  const { t, tier, openPaywall } = useApp();

  if (tier === 'premium') {
    return (
      <View style={[styles.badge, styles.premiumBadge]}>
        <Crown color={theme.colors.accent[600]} size={13} strokeWidth={2.2} />
        <Text style={styles.premiumText}>Premium</Text>
      </View>
    );
  }

  return (
    <Pressable
      style={styles.badge}
      onPress={() => {
        onPress?.();
        openPaywall('upgrade');
      }}
    >
      <Lock color={theme.colors.gray500} size={12} strokeWidth={2} />
      <Text style={styles.badgeText}>{t.home.upgradePremium}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
  },
  badgeText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: 11,
    color: theme.colors.gray600,
  },
  premiumBadge: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  premiumText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: 11,
    color: theme.colors.accent[600],
  },
});
