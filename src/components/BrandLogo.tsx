/**
 * Logos of the tools Viva is built with, for the onboarding "Built with" slide.
 * Solana, Supabase, ElevenLabs and Expo marks: Simple Icons (https://simpleicons.org, CC0 path data; the marks
 * remain trademarks of their owners and are shown only to credit the technology used).
 * Firecrawl isn't in Simple Icons, so it's shown as a flame icon + name rather than a re-drawn logo.
 */
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const PATHS = {
  solana:
    'm23.8764 18.0313-3.962 4.1393a.9201.9201 0 0 1-.306.2106.9407.9407 0 0 1-.367.0742H.4599a.4689.4689 0 0 1-.2522-.0733.4513.4513 0 0 1-.1696-.1962.4375.4375 0 0 1-.0314-.2545.4438.4438 0 0 1 .117-.2298l3.9649-4.1393a.92.92 0 0 1 .3052-.2102.9407.9407 0 0 1 .3658-.0746H23.54a.4692.4692 0 0 1 .2523.0734.4531.4531 0 0 1 .1697.196.438.438 0 0 1 .0313.2547.4442.4442 0 0 1-.1169.2297zm-3.962-8.3355a.9202.9202 0 0 0-.306-.2106.941.941 0 0 0-.367-.0742H.4599a.4687.4687 0 0 0-.2522.0734.4513.4513 0 0 0-.1696.1961.4376.4376 0 0 0-.0314.2546.444.444 0 0 0 .117.2297l3.9649 4.1394a.9204.9204 0 0 0 .3052.2102c.1154.049.24.0744.3658.0746H23.54a.469.469 0 0 0 .2523-.0734.453.453 0 0 0 .1697-.1961.4382.4382 0 0 0 .0313-.2546.4444.4444 0 0 0-.1169-.2297zM.46 6.7225h18.7815a.9411.9411 0 0 0 .367-.0742.9202.9202 0 0 0 .306-.2106l3.962-4.1394a.4442.4442 0 0 0 .117-.2297.4378.4378 0 0 0-.0314-.2546.453.453 0 0 0-.1697-.196.469.469 0 0 0-.2523-.0734H4.7596a.941.941 0 0 0-.3658.0745.9203.9203 0 0 0-.3052.2102L.1246 5.9687a.4438.4438 0 0 0-.1169.2295.4375.4375 0 0 0 .0312.2544.4512.4512 0 0 0 .1692.196.4689.4689 0 0 0 .2518.0739z',
  supabase:
    'M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z',
  elevenlabs: 'M4.6035 0v24h4.9317V0zm9.8613 0v24h4.9317V0z',
  expo: 'M0 20.084c.043.53.23 1.063.718 1.778.58.849 1.576 1.315 2.303.567.49-.505 5.794-9.776 8.35-13.29a.761.761 0 011.248 0c2.556 3.514 7.86 12.785 8.35 13.29.727.748 1.723.282 2.303-.567.57-.835.728-1.42.728-2.046 0-.426-8.26-15.798-9.092-17.078-.8-1.23-1.044-1.498-2.397-1.542h-1.032c-1.353.044-1.597.311-2.398 1.542C8.267 3.991.33 18.758 0 19.77Z',
} as const;

export type Brand = 'solana' | 'supabase' | 'elevenlabs' | 'expo' | 'firecrawl' | 'solana-mobile';

export const BRAND_NAMES: Record<Brand, string> = {
  solana: 'Solana',
  supabase: 'Supabase',
  elevenlabs: 'ElevenLabs',
  expo: 'Expo',
  firecrawl: 'Firecrawl',
  'solana-mobile': 'Solana Mobile',
};

export function BrandLogo({ brand, size = 28 }: { brand: Brand; size?: number }) {
  if (brand === 'firecrawl') return <Ionicons name="flame" size={size} color="#FF6A00" />;
  if (brand === 'solana-mobile') return <Ionicons name="phone-portrait-outline" size={size} color="#14F195" />;
  if (brand === 'solana') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <LinearGradient id="sol" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#9945FF" />
            <Stop offset="1" stopColor="#14F195" />
          </LinearGradient>
        </Defs>
        <Path d={PATHS.solana} fill="url(#sol)" />
      </Svg>
    );
  }
  const fill = brand === 'supabase' ? '#3FCF8E' : '#FFFFFF';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={PATHS[brand]} fill={fill} />
    </Svg>
  );
}
