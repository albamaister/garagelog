import React from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
  Easing,
  withDelay,
} from 'react-native-reanimated';
import { Mic } from 'lucide-react-native';
import { theme } from '@/constants/theme';

interface MicButtonProps {
  onPress: () => void;
  label: string;
}

export function MicButton({ onPress, label }: MicButtonProps) {
  const ring1Scale = useSharedValue(1);
  const ring2Scale = useSharedValue(1);
  const ring1Opacity = useSharedValue(0.35);
  const ring2Opacity = useSharedValue(0.2);

  React.useEffect(() => {
    ring1Scale.value = withRepeat(
      withSequence(
        withTiming(1.25, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      true,
    );
    ring2Scale.value = withRepeat(
      withDelay(
        500,
        withSequence(
          withTiming(1.4, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
        ),
      ),
      -1,
      true,
    );

    return () => {
      cancelAnimation(ring1Scale);
      cancelAnimation(ring2Scale);
    };
  }, []);

  const ring1Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring1Scale.value }],
    opacity: ring1Opacity.value,
  }));

  const ring2Style = useAnimatedStyle(() => ({
    transform: [{ scale: ring2Scale.value }],
    opacity: ring2Opacity.value,
  }));

  return (
    <View style={styles.container}>
      <Pressable onPress={onPress} style={styles.pressable}>
        <Animated.View style={[styles.ring, styles.ringOuter, ring2Style]} />
        <Animated.View style={[styles.ring, styles.ringInner, ring1Style]} />
        <View style={styles.core}>
          <Mic color={theme.colors.white} size={40} strokeWidth={2.2} />
        </View>
      </Pressable>
    </View>
  );
}

const BUTTON_SIZE = 180;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressable: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: theme.radius.full,
  },
  ringOuter: {
    backgroundColor: theme.colors.primary[100],
  },
  ringInner: {
    backgroundColor: theme.colors.primary[300],
  },
  core: {
    width: 110,
    height: 110,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.lg,
  },
});
