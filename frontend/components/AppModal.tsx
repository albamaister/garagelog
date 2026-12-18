import React, { ReactNode, useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  variant?: 'center' | 'sheet' | 'bare';
  disableClose?: boolean;
  children: ReactNode;
}

const IS_ANDROID = Platform.OS === 'android';

export function AppModal({
  visible,
  onClose,
  title,
  variant = 'center',
  disableClose = false,
  children,
}: AppModalProps) {
  const isSheet = variant === 'sheet';
  const isBare = variant === 'bare';
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Android already resizes the modal window above the keyboard, so no keyboard offset is
  // applied there. Visibility alone decides how much bottom padding the sheet needs.
  useEffect(() => {
    if (!IS_ANDROID) return;
    if (!visible) {
      setKeyboardVisible(false);
      return;
    }

    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  const keyboardOpen = IS_ANDROID && keyboardVisible;

  const sheetStyle = {
    paddingBottom: keyboardOpen
      ? theme.spacing.md
      : Math.max(theme.spacing.lg, insets.bottom + theme.spacing.md),
  };

  const overlayStyle = [
    styles.overlay,
    isSheet ? styles.overlaySheet : styles.overlayCenter,
    // Keep the sheet clear of the status bar when it grows tall
    isSheet && { paddingTop: insets.top + 16 },
  ];

  const content = isBare ? (
    children
  ) : (
    <View
      style={[styles.container, isSheet ? styles.sheet : styles.card, isSheet && sheetStyle]}
    >
      {title && (
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12} disabled={disableClose}>
            <X color={theme.colors.gray500} size={22} strokeWidth={2} />
          </Pressable>
        </View>
      )}
      {children}
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isSheet ? 'slide' : 'fade'}
      onRequestClose={() => {
        if (!disableClose) onClose();
      }}
    >
      {IS_ANDROID ? (
        <View style={overlayStyle}>{content}</View>
      ) : (
        <KeyboardAvoidingView style={overlayStyle} behavior="padding">
          {content}
        </KeyboardAvoidingView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
  },
  overlayCenter: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  overlaySheet: {
    justifyContent: 'flex-end',
  },
  container: {
    width: '100%',
    backgroundColor: theme.colors.white,
    padding: theme.spacing.lg,
    ...theme.shadows.lg,
  },
  card: {
    borderRadius: theme.radius.xl,
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  title: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.lg,
    color: theme.colors.gray900,
  },
});
