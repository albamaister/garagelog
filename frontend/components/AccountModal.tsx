import React, { useState } from 'react';
import { StyleSheet, View, Text, Pressable, ActivityIndicator } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { AppModal } from './AppModal';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AccountModal({ visible, onClose }: AccountModalProps) {
  const { t, user, tier, logout } = useApp();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      onClose();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      variant="center"
      title={t.account.accountTitle}
      disableClose={signingOut}
    >
      <View style={styles.rows}>
        <View style={styles.row}>
          <Text style={styles.label}>{t.account.signedInAs}</Text>
          <Text style={styles.value} numberOfLines={1}>
            {user?.email}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>{t.account.planLabel}</Text>
          <Text style={styles.value}>
            {tier === 'premium' ? t.account.premiumPlan : t.account.freePlan}
          </Text>
        </View>
      </View>

      <Pressable
        style={[styles.signOutButton, signingOut && styles.disabled]}
        onPress={handleSignOut}
        disabled={signingOut}
      >
        {signingOut ? (
          <ActivityIndicator color={theme.colors.error} size="small" />
        ) : (
          <>
            <LogOut color={theme.colors.error} size={18} strokeWidth={2} />
            <Text style={styles.signOutText}>{t.account.signOut}</Text>
          </>
        )}
      </Pressable>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  rows: {
    marginBottom: theme.spacing.lg,
  },
  row: {
    gap: 2,
    paddingVertical: theme.spacing.sm + 2,
  },
  label: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.error,
  },
  disabled: {
    opacity: 0.7,
  },
  signOutText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.error,
  },
});
