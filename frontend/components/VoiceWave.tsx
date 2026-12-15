import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { theme } from '@/constants/theme';

const BAR_COUNT = 5;
const BAR_WIDTH = 5;
const BAR_SPACING = 8;
const MAX_HEIGHT = 50;
const MIN_HEIGHT = 8;

export function VoiceWave() {
  const bars = Array.from({ length: BAR_COUNT }, (_, i) => i);

  return (
    <View style={styles.container}>
      {bars.map(i => (
        <Bar key={i} index={i} />
      ))}
    </View>
  );
}

function Bar({ index }: { index: number }) {
  const height = useSharedValue(MIN_HEIGHT);

  useEffect(() => {
    const durations = [600, 800, 500, 700, 650];
    const delays = [0, 120, 240, 360, 480];

    height.value = withDelay(
      delays[index],
      withRepeat(
        withSequence(
          withTiming(MAX_HEIGHT, {
            duration: durations[index],
            easing: Easing.inOut(Easing.ease),
          }),
          withTiming(MIN_HEIGHT, {
            duration: durations[index],
            easing: Easing.inOut(Easing.ease),
          }),
        ),
        -1,
        true,
      ),
    );

    return () => cancelAnimation(height);
  }, [index]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  return <Animated.View style={[styles.bar, animatedStyle]} />;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: BAR_SPACING,
    height: MAX_HEIGHT,
  },
  bar: {
    width: BAR_WIDTH,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.white,
  },
});
