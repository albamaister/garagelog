import React, { ReactNode, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Keyboard,
  LayoutChangeEvent,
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

  const baseHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const [overlayHeight, setOverlayHeight] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Track keyboard height on Android and compensate only for whatever the OS did not resize
  useEffect(() => {
    if (!IS_ANDROID) return;
    if (!visible) {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
      baseHeightRef.current = 0;
      setOverlayHeight(0);
      return;
    }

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
    };
  }, [visible]);

  const handleOverlayLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setOverlayHeight(nextHeight);
    if (keyboardHeightRef.current === 0 || nextHeight > baseHeightRef.current) {
      baseHeightRef.current = nextHeight;
    }
  };

  const androidShrink =
    baseHeightRef.current > 0 && overlayHeight > 0
      ? Math.max(0, baseHeightRef.current - overlayHeight)
      : 0;
  const effectiveKeyboardOffset =
    IS_ANDROID && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidShrink)
      : 0;
  const keyboardOpen = IS_ANDROID && keyboardHeight > 0;

  const topMargin = insets.top + 16;
  const availableSheetHeight =
    overlayHeight > 0 ? overlayHeight - topMargin - effectiveKeyboardOffset : 0;

  const sheetStyle = {
    paddingBottom: keyboardOpen
      ? Math.max(48, insets.bottom + theme.spacing.xl)
      : Math.max(theme.spacing.lg, insets.bottom + theme.spacing.md),
    ...(IS_ANDROID && overlayHeight > 0
      ? {
          maxHeight: keyboardOpen
            ? Math.max(220, availableSheetHeight)
            : Math.round(overlayHeight * 0.85),
        }
      : null),
  };

  const overlayStyle = [
    styles.overlay,
    isSheet ? styles.overlaySheet : styles.overlayCenter,
    // Keep sheet and lifted centered modals clear of the status bar
    (isSheet || keyboardOpen) && { paddingTop: topMargin },
    effectiveKeyboardOffset > 0 && { paddingBottom: effectiveKeyboardOffset },
  ];

  const content = isBare ? (
    children
  ) : (
    <View
      style={[
        styles.container,
        isSheet ? styles.sheet : styles.card,
        isSheet && sheetStyle,
      ]}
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
        <View style={overlayStyle} onLayout={handleOverlayLayout}>
          {content}
        </View>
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