import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

/** Glowing purple orb. `pulse` makes it breathe (used while the examiner speaks/listens). */
export function Orb({ size = 120, pulse = false, rings = false }: { size?: number; pulse?: boolean; rings?: boolean }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (pulse) {
      scale.value = withRepeat(withTiming(1.08, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true);
    } else {
      scale.value = withTiming(1);
    }
  }, [pulse, scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const orb = (
    <Animated.View
      style={[
        { width: size, height: size, shadowColor: '#8B5CF6', shadowOpacity: 0.6, shadowRadius: 40, elevation: 20 },
        animated,
      ]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="g" cx="35%" cy="30%" r="75%">
            <Stop offset="0%" stopColor="#E4D6FF" />
            <Stop offset="35%" stopColor="#9B6BFF" />
            <Stop offset="72%" stopColor="#4C2499" />
            <Stop offset="100%" stopColor="#1A1030" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill="url(#g)" />
      </Svg>
    </Animated.View>
  );

  if (!rings) return orb;
  const ring = (s: number, c: string) => ({
    width: s,
    height: s,
    borderRadius: s / 2,
    borderWidth: 1,
    borderColor: c,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  });
  return (
    <View style={ring(size * 1.7, '#2E2148')}>
      <View style={ring(size * 1.35, '#4A3480')}>{orb}</View>
    </View>
  );
}
