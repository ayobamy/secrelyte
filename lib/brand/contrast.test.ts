import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRAND_SWATCHES, LANDING_SWATCHES, contrastRatio } from './contrast';

describe('brand text contrast', () => {
  it('keeps body and status inks at WCAG AA on the light base', () => {
    const { base, ink, muted, signalInk, sealedInk, exposedInk } = BRAND_SWATCHES;
    expect(contrastRatio(ink, base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(muted, base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(signalInk, base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(sealedInk, base)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(exposedInk, base)).toBeGreaterThanOrEqual(4.5);
  });

  it('forbids using fill accents as text on white', () => {
    const { paper, signal, sealed, exposed } = BRAND_SWATCHES;
    expect(contrastRatio(signal, paper)).toBeLessThan(4.5);
    expect(contrastRatio(sealed, paper)).toBeLessThan(4.5);
    expect(contrastRatio(exposed, paper)).toBeLessThan(4.5);
  });
});

describe('landing (dark) text contrast', () => {
  const surfaces = ['canvas', 'inset', 'raised', 'raised2'] as const;
  const tones = ['text', 'text2', 'text3', 'sealed', 'exposed', 'signal'] as const;

  it('keeps every text tone at WCAG AA on every landing surface', () => {
    const failures = surfaces.flatMap((surface) =>
      tones
        .map((tone) => ({
          pair: `${tone} on ${surface}`,
          ratio: contrastRatio(LANDING_SWATCHES[tone], LANDING_SWATCHES[surface]),
        }))
        .filter(({ ratio }) => ratio < 4.5),
    );
    // The Figma palette puts text-3 (#7A808D) at 4.43:1 on raised-2 (#17191F). That pair is
    // the single known miss, so no text-3 is ever set on raised-2: the hero sidebar's active
    // row, the one place the frame did it, uses text-2 instead (components/product-preview.tsx).
    // Any other pair under 4.5:1, or this one getting worse, fails.
    expect(failures.map((f) => f.pair)).toEqual(['text3 on raised2']);
    expect(failures[0].ratio).toBeGreaterThanOrEqual(4.4);
  });

  it('keeps the primary button label readable on amber', () => {
    expect(contrastRatio(LANDING_SWATCHES.canvas, LANDING_SWATCHES.signal)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('keeps the light closing panel at WCAG AA', () => {
    const { closing, lightBase, lightInk, lightMuted } = LANDING_SWATCHES;
    for (const surface of [closing, lightBase]) {
      expect(contrastRatio(lightInk, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(lightMuted, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('mirrors the landing tokens in app/tokens.css exactly', () => {
    const css = readFileSync('app/tokens.css', 'utf8');
    const token: Record<keyof typeof LANDING_SWATCHES, string> = {
      canvas: '--l-canvas',
      inset: '--l-inset',
      raised: '--l-raised',
      raised2: '--l-raised-2',
      text: '--l-text',
      text2: '--l-text-2',
      text3: '--l-text-3',
      sealed: '--l-sealed',
      exposed: '--l-exposed',
      signal: '--signal',
      closing: '--l-closing-bg',
      lightBase: '--l-light-base',
      lightInk: '--l-light-ink',
      lightMuted: '--l-light-muted',
    };
    for (const [key, name] of Object.entries(token)) {
      const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`));
      expect(match?.[1]?.toUpperCase(), name).toBe(
        LANDING_SWATCHES[key as keyof typeof LANDING_SWATCHES],
      );
    }
  });
});
