import type { ReactNode } from 'react';
import '../app.css';
import { inter, jetbrainsMono } from '@/components/landing/fonts';

/**
 * Authenticated app & auth routes sit inside `.app-dark` (Figma v4.2 tokens & Inter + JetBrains
 * Mono), while `/` and marketing routes load `.landing` independently.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`app-dark ${inter.variable} ${jetbrainsMono.variable} flex min-h-dvh flex-col bg-base font-inter text-ink`}
    >
      {children}
    </div>
  );
}
