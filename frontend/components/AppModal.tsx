import React, { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { X } from 'lucide-react-native';
import { theme } from '@/constants/theme';

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  variant?: 'center' | 'sheet' | 'bare';
  disableClose?: boolean;
  children: ReactNode;
}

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isSheet ? 'slide' : 'fade'}
      onRequestClose={() => {
        if (!disableClose) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={[styles.overlay, isSheet ? styles.overlaySheet : styles.overlayCenter]}
        behavior={Platform.OS === 'ios' ? 'padding' : isSheet ? undefined : 'height'}
      >
        {isBare ? (
          children
        ) : (
          <View style={[styles.container, isSheet ? styles.sheet : styles.card]}>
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
        )}
      </KeyboardAvoidingView>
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
    maxHeight: '85%',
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