import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  LayoutChangeEvent,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Car, Globe, Mail, Lock, Eye, EyeOff, MailCheck } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import * as WebBrowser from 'expo-web-browser';
import { GoogleLogo } from '@/components/GoogleLogo';
import { theme } from '@/constants/theme';
import { TranslationDict } from '@/constants/translations';
import { useApp } from '@/context/AppContext';

WebBrowser.maybeCompleteAuthSession();

type Mode = 'signIn' | 'signUp';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const IS_ANDROID = Platform.OS === 'android';

// Maps Supabase Auth failures (and fetch failures) to localized messages
function getAuthErrorMessage(
  error: unknown,
  t: TranslationDict,
  fallback: string = t.login.errorGeneric
): string {
  const err = (error ?? {}) as { code?: string; message?: string; name?: string };
  const code = (err.code ?? '').toLowerCase();
  const message = (err.message ?? '').toLowerCase();

  if (
    err.name === 'AuthRetryableFetchError' ||
    message.includes('network request failed') ||
    message.includes('failed to fetch')
  ) {
    return t.login.errorNetwork;
  }
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) {
    return t.login.errorInvalidCredentials;
  }
  if (code === 'user_already_exists' || message.includes('already registered')) {
    return t.login.errorEmailRegistered;
  }
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return t.login.errorEmailNotConfirmed;
  }
  if (code === 'weak_password' || message.includes('password should be')) {
    return t.login.errorWeakPassword;
  }
  if (code.includes('rate_limit') || message.includes('rate limit')) {
    return t.login.errorRateLimited;
  }
  return fallback;
}

export default function LoginScreen() {
  const { t, lang, toggleLang, signIn, signUp, signInWithOAuth } = useApp();
  const insets = useSafeAreaInsets();
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const baseHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  const isSignUp = mode === 'signUp';
  const busy = loading || oauthLoading;

  // Auto-detect uncompensated keyboard height on Android (handles edge-to-edge pan and resize)
  useEffect(() => {
    if (!IS_ANDROID) return;

    const showSub = Keyboard.addListener('keyboardDidShow', event => {
      const nextHeight = event.endCoordinates.height;
      keyboardHeightRef.current = nextHeight;
      setKeyboardHeight(nextHeight);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setContainerHeight(nextHeight);
    if (keyboardHeightRef.current === 0 || nextHeight > baseHeightRef.current) {
      baseHeightRef.current = nextHeight;
    }
  };

  const androidShrink =
    baseHeightRef.current > 0 && containerHeight > 0
      ? Math.max(0, baseHeightRef.current - containerHeight)
      : 0;
  const effectiveKeyboardOffset =
    IS_ANDROID && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidShrink)
      : 0;
  const keyboardOpen = IS_ANDROID && keyboardHeight > 0;

  const handlePasswordFocus = () => {
    if (!IS_ANDROID) return;
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  const switchMode = () => {
    setMode(isSignUp ? 'signIn' : 'signUp');
    setErrorMsg(null);
    setConfirmationSent(false);
  };

  const handleSubmit = async () => {
    if (busy) return;

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setConfirmationSent(false);
      setErrorMsg(t.login.errorInvalidEmail);
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setConfirmationSent(false);
      setErrorMsg(t.login.errorPasswordShort);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setConfirmationSent(false);

    try {
      if (isSignUp) {
        const { needsEmailConfirmation } = await signUp(trimmedEmail, password);
        if (needsEmailConfirmation) {
          // No session yet: stay here and ask the user to confirm the address first
          setConfirmationSent(true);
          setMode('signIn');
          setPassword('');
        }
        // Otherwise a session exists and the auth guard in _layout navigates away
      } else {
        await signIn(trimmedEmail, password);
      }
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error, t));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy) return;

    setOauthLoading(true);
    setErrorMsg(null);
    setConfirmationSent(false);

    try {
      // Cancelling is silent; on success the auth guard in _layout navigates away
      await signInWithOAuth('google');
    } catch (error) {
      console.error('Google sign-in failed:', error);
      setErrorMsg(getAuthErrorMessage(error, t, t.login.errorOAuthFailed));
    } finally {
      setOauthLoading(false);
    }
  };

  const screenContent = (
    <>
      {/* Dedicated top bar so scrolled content never passes underneath the toggle */}
      <View style={styles.topBar}>
        <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={12}>
          <Globe color={theme.colors.gray500} size={18} strokeWidth={2} />
          <Text style={styles.langText}>{lang.toUpperCase()}</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scroll,
          keyboardOpen && styles.scrollKeyboardOpen,
          {
            paddingBottom: keyboardOpen
              ? theme.spacing.md
              : insets.bottom + theme.spacing.lg,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Animated.View entering={FadeIn.duration(800)} style={styles.logoWrap}>
            <View style={styles.logoCircle}>
              <Car color={theme.colors.primary[500]} size={26} strokeWidth={2} />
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

        <Animated.View
          entering={FadeInDown.delay(650).duration(600)}
          style={styles.form}
        >
          <Text style={styles.formTitle}>
            {isSignUp ? t.login.createTitle : t.login.signInTitle}
          </Text>

          {confirmationSent && (
            <View style={styles.infoBanner}>
              <MailCheck color={theme.colors.success} size={20} strokeWidth={2} />
              <View style={styles.bannerContent}>
                <Text style={styles.infoTitle}>{t.login.confirmationTitle}</Text>
                <Text style={styles.infoText}>{t.login.confirmationBody}</Text>
              </View>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>{t.login.emailLabel}</Text>
            <View style={styles.inputRow}>
              <Mail color={theme.colors.gray400} size={18} strokeWidth={2} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={t.login.emailPlaceholder}
                placeholderTextColor={theme.colors.gray400}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t.login.passwordLabel}</Text>
            <View style={styles.inputRow}>
              <Lock color={theme.colors.gray400} size={18} strokeWidth={2} />
              <TextInput
                ref={passwordRef}
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder={t.login.passwordPlaceholder}
                placeholderTextColor={theme.colors.gray400}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                textContentType={isSignUp ? 'newPassword' : 'password'}
                returnKeyType="done"
                onFocus={handlePasswordFocus}
                onSubmitEditing={handleSubmit}
                editable={!busy}
              />
              <Pressable
                onPress={() => setShowPassword(prev => !prev)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? t.login.hidePassword : t.login.showPassword
                }
              >
                {showPassword ? (
                  <EyeOff color={theme.colors.gray500} size={18} strokeWidth={2} />
                ) : (
                  <Eye color={theme.colors.gray500} size={18} strokeWidth={2} />
                )}
              </Pressable>
            </View>
          </View>

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <Pressable
            style={[styles.primaryBtn, busy && styles.primaryBtnDisabled]}
            onPress={handleSubmit}
            disabled={busy}
          >
            {loading ? (
              <ActivityIndicator color={theme.colors.white} size="small" />
            ) : (
              <Text style={styles.primaryText}>
                {isSignUp ? t.login.createButton : t.login.signInButton}
              </Text>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{t.login.orDivider}</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            style={[styles.googleBtn, busy && styles.primaryBtnDisabled]}
            onPress={handleGoogleSignIn}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t.login.continueWithGoogle}
          >
            {oauthLoading ? (
              <ActivityIndicator color={theme.colors.primary[500]} size="small" />
            ) : (
              <>
                <GoogleLogo />
                <Text style={styles.googleText}>{t.login.continueWithGoogle}</Text>
              </>
            )}
          </Pressable>

          <View style={styles.switchRow}>
            <Text style={styles.switchText}>
              {isSignUp ? t.login.haveAccount : t.login.noAccount}
            </Text>
            <Pressable onPress={switchMode} disabled={busy} hitSlop={8}>
              <Text style={styles.switchLink}>
                {isSignUp ? t.login.switchToSignIn : t.login.switchToCreate}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.terms}>{t.login.terms}</Text>
        </Animated.View>
      </ScrollView>
    </>
  );

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView
        style={[styles.container, { paddingTop: insets.top }]}
        behavior="padding"
      >
        {screenContent}
      </KeyboardAvoidingView>
    );
  }

  return (
    <View
      onLayout={handleContainerLayout}
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          paddingBottom: effectiveKeyboardOffset,
        },
      ]}
    >
      {screenContent}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 2,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  langText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: 12,
    color: theme.colors.gray600,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
  },
  scrollKeyboardOpen: {
    justifyContent: 'flex-start',
  },
  header: {
    alignItems: 'center',
    marginBottom: theme.spacing.sm + 4,
  },
  logoWrap: {
    marginBottom: theme.spacing.xs + 2,
  },
  logoCircle: {
    width: 52,
    height: 52,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.md,
  },
  appName: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: 28,
    color: theme.colors.gray900,
    letterSpacing: -1,
  },
  tagline: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.primary[500],
    marginTop: 4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
    marginTop: 2,
    textAlign: 'center',
  },
  form: {
    gap: theme.spacing.sm + 4,
  },
  formTitle: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xl,
    color: theme.colors.gray900,
  },
  field: {
    gap: theme.spacing.xs + 2,
  },
  label: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    backgroundColor: theme.colors.white,
  },
  input: {
    flex: 1,
    paddingVertical: theme.spacing.sm + 4,
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.error,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.white,
    borderWidth: 1.5,
    borderColor: theme.colors.success,
  },
  bannerContent: {
    flex: 1,
    gap: 2,
  },
  infoTitle: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray900,
  },
  infoText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray600,
  },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md + 2,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary[500],
    ...theme.shadows.sm,
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  primaryText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.gray200,
  },
  dividerText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray400,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    minHeight: 50,
    borderRadius: theme.radius.lg,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    backgroundColor: theme.colors.white,
  },
  googleText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.xs + 2,
  },
  switchText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  switchLink: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.primary[500],
  },
  terms: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: 11,
    color: theme.colors.gray400,
    textAlign: 'center',
    lineHeight: 16,
  },
});