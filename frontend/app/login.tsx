import React from 'react';
import { StyleSheet, View, Text, Pressable, SafeAreaView } from 'react-native';
import { Car, Globe } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

export default function LoginScreen() {
  const { t, login, lang, toggleLang } = useApp();
  const router = useRouter();

  const handleLogin = () => {
    login();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.container}>
      <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={12}>
        <Globe color={theme.colors.gray500} size={18} strokeWidth={2} />
        <Text style={styles.langText}>{lang.toUpperCase()}</Text>
      </Pressable>

      <View style={styles.content}>
        <Animated.View entering={FadeIn.duration(800)} style={styles.logoWrap}>
          <View style={styles.logoCircle}>
            <Car color={theme.colors.primary[500]} size={44} strokeWidth={2} />
          </View>
        </Animated.View>

        <Animated.Text
          entering={FadeInDown.delay(200).duration(600)}
          style={styles.appName}
        >
          GarageLog
        </Animated.Text>

        <Animated.Text
          entering={FadeInDown.delay(350).duration(600)}
          style={styles.tagline}
        >
          {t.login.tagline}
        </Animated.Text>

        <Animated.Text
          entering={FadeInDown.delay(500).duration(600)}
          style={styles.subtitle}
        >
          {t.login.subtitle}
        </Animated.Text>
      </View>

      <Animated.View entering={FadeInDown.delay(700).duration(600)} style={styles.actions}>
        <Pressable style={styles.googleBtn} onPress={handleLogin}>
          <GoogleIcon />
          <Text style={styles.googleText}>{t.login.googleButton}</Text>
        </Pressable>

        <Pressable style={styles.appleBtn} onPress={handleLogin}>
          <AppleIcon />
          <Text style={styles.appleText}>{t.login.appleButton}</Text>
        </Pressable>

        <Text style={styles.terms}>{t.login.terms}</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

function GoogleIcon() {
  return (
    <View style={styles.gIcon}>
      <Text style={styles.gIconText}>G</Text>
    </View>
  );
}

function AppleIcon() {
  return (
    <View style={styles.aIcon}>
      <Text style={styles.aIconText}></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  langBtn: {
    position: 'absolute',
    top: 56,
    right: theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  langText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: 12,
    color: theme.colors.gray600,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  logoWrap: {
    marginBottom: theme.spacing.lg,
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.md,
  },
  appName: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.display,
    color: theme.colors.gray900,
    letterSpacing: -1,
  },
  tagline: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.primary[500],
    marginTop: theme.spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
    marginTop: theme.spacing.xs,
    textAlign: 'center',
  },
  actions: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md + 2,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.white,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    ...theme.shadows.sm,
  },
  googleText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray800,
  },
  gIcon: {
    width: 22,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.gray200,
  },
  gIconText: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: 15,
    color: '#4285F4',
  },
  appleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md + 2,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.gray900,
    ...theme.shadows.sm,
  },
  appleText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
  aIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aIconText: {
    fontSize: 22,
    color: theme.colors.white,
  },
  terms: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: 11,
    color: theme.colors.gray400,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
    lineHeight: 16,
  },
});
