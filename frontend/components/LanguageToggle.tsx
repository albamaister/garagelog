import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { Languages } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

export function LanguageToggle() {
  const { lang, toggleLang } = useApp();

  return (
    <Pressable style={styles.button} onPress={toggleLang}>
      <Languages color={theme.colors.gray600} size={16} strokeWidth={2} />
      <Text style={styles.text}>{lang.toUpperCase()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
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
  text: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: 11,
    color: theme.colors.gray700,
  },
});
