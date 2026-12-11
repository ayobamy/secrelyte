import localFont from 'next/font/local';

/**
 * Inter and JetBrains Mono for the marketing pages and architectural schematics, matching the
 * promoted v5.3 Figma baseline. Self-hosted locally via next/font/local so builds stay 100%
 * offline-reproducible and scoped exclusively to the marketing .landing root.
 */
export const inter = localFont({
  src: '../../app/fonts/inter-latin.woff2',
  variable: '--font-inter-sans',
  weight: '100 900',
  display: 'swap',
});

export const jetbrainsMono = localFont({
  src: '../../app/fonts/jetbrains-mono-latin.woff2',
  variable: '--font-jetbrains-mono',
  weight: '100 800',
  display: 'swap',
});
