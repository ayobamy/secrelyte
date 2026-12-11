import { Inter } from 'next/font/google';

/**
 * Inter, for the product mocks and ledgers the Figma frames set in it. Self-hosted by
 * next/font at build time, so the page makes no request to a font host. Only the landing and
 * /security load it: the variable is set on their .landing root, never on the app screens.
 */
export const inter = Inter({
  variable: '--font-inter-sans',
  subsets: ['latin'],
});
