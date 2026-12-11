import { describe, expect, it } from 'vitest';
import { HERO_BODY, HERO_EYEBROW, HERO_HEADLINE, HERO_LINES } from './hero-copy';
import { bannedVoiceHits } from './voice';

describe('hero copy', () => {
  it('leads with the v5.3 display headline as two crisp lines', () => {
    expect([...HERO_LINES]).toEqual(['Your secrets.', 'Never our plaintext.']);
    expect(HERO_HEADLINE).toBe('Your secrets. Never our plaintext.');
  });

  it('backs the guarantee with the browser encryption mechanism above the fold', () => {
    expect(HERO_BODY).toMatch(/encrypted in your browser/);
    expect(HERO_BODY).toMatch(/keep plaintext secret values off our servers/);
  });

  it('keeps the name line for closing compatibility', () => {
    expect(HERO_EYEBROW).toBe('Your secrets, in the light.');
  });

  it('never leads with AI', () => {
    expect(`${HERO_EYEBROW} ${HERO_HEADLINE} ${HERO_BODY}`).not.toMatch(
      /\bAI\b|Claude|model|LLM|AI[- ](powered|assistant|agent)/i,
    );
  });

  it('passes the banned-voice gate and uses no em dashes', () => {
    const blob = `${HERO_EYEBROW} ${HERO_HEADLINE} ${HERO_BODY}`;
    expect(bannedVoiceHits(blob)).toEqual([]);
    expect(blob).not.toContain('—');
  });
});
