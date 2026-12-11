'use client';

import Link from 'next/link';
import { useState } from 'react';
import { V53_PRIVATE_TODAY } from '@/lib/brand/landing-content';
import { repoHref } from '@/components/landing/evidence';

const SEALED_DOTS = '••••••••••••••••••••';

/**
 * Promoted v5.3 Chapter 2 (`166:2964` desktop, `167:2516` tablet, `167:2700` mobile):
 * interactive product switcher paired with recovery kit verification and public CI verification
 * links (distinguishing internal CI from unscheduled independent audit).
 */
export function PrivateToday() {
  const [selected, setSelected] = useState(0);
  const activeProduct = V53_PRIVATE_TODAY.products[selected] ?? V53_PRIVATE_TODAY.products[0];

  return (
    <section
      id="how"
      aria-labelledby="private-today-title"
      className="border-t border-line py-14 md:py-[72px] xl:py-[104px]"
    >
      <div className="wrap flex flex-col gap-10 xl:gap-12">
        <div className="flex max-w-[680px] flex-col gap-3.5">
          <h2 id="private-today-title" className="l-chapter">
            {V53_PRIVATE_TODAY.title}
          </h2>
          <p className="text-[15px] leading-[23px] text-muted md:text-[16px] md:leading-[25px]">
            {V53_PRIVATE_TODAY.lead}
          </p>
        </div>

        {/* Product Switcher + Description Split */}
        <div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-12 xl:gap-12">
          <div className="rounded-[12px] border border-line bg-l-raised p-4 md:p-5 xl:col-span-6">
            <div role="tablist" aria-label="Vault products" className="flex flex-wrap gap-2">
              {V53_PRIVATE_TODAY.products.map((product, idx) => {
                const isSelected = idx === selected;
                return (
                  <button
                    key={product.name}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => setSelected(idx)}
                    className={`inline-flex h-8 items-center rounded-[7px] border px-3 font-jmono text-[12px] transition-colors duration-150 ${
                      isSelected
                        ? 'border-signal bg-canvas text-ink'
                        : 'border-line bg-inset text-muted hover:text-ink'
                    }`}
                  >
                    {product.name} · {product.count}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 divide-y divide-line border-t border-line">
              {activeProduct.rows.map((row) => (
                <div
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 font-jmono text-[12px]"
                >
                  <span className="font-medium text-ink">{row.key}</span>
                  <span className="truncate text-sealed-ink">
                    {SEALED_DOTS} · {row.version} · {row.cipher}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3.5 xl:col-span-6">
            <h3 className="font-display text-[22px] leading-[28px] font-medium tracking-[-0.015em] text-ink md:text-[26px] md:leading-[32px] xl:text-[28px] xl:leading-[34px]">
              {V53_PRIVATE_TODAY.featureTitle}
            </h3>
            <p className="text-[14.5px] leading-[22px] text-muted md:text-[15.5px] md:leading-[24px]">
              {V53_PRIVATE_TODAY.featureBody}
            </p>
          </div>
        </div>

        {/* Recovery Kit + Public CI Split */}
        <div className="grid grid-cols-1 gap-8 border-t border-line pt-9 md:grid-cols-2 md:gap-10 xl:pt-10">
          <div className="flex flex-col gap-3.5">
            <h3 className="font-display text-[18px] leading-[24px] font-medium tracking-[-0.01em] text-ink md:text-[20px] md:leading-[26px]">
              {V53_PRIVATE_TODAY.recoveryTitle}
            </h3>
            <p className="text-[14px] leading-[21px] text-muted md:text-[14.5px] md:leading-[22px]">
              {V53_PRIVATE_TODAY.recoveryBody}
            </p>
            <div className="mt-1 flex flex-wrap gap-2.5">
              {V53_PRIVATE_TODAY.recoveryWords.map((item) => (
                <span
                  key={item.index}
                  className="inline-flex items-center gap-2 rounded-[7px] border border-line-strong bg-l-raised px-3 py-1.5 font-jmono text-[12px]"
                >
                  <span className="text-signal-ink">{item.index}</span>
                  <span className="text-ink">{item.word}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-display text-[18px] leading-[24px] font-medium tracking-[-0.01em] text-ink md:text-[20px] md:leading-[26px]">
              {V53_PRIVATE_TODAY.ciTitle}
            </h3>
            <p className="text-[14px] leading-[21px] text-muted md:text-[14.5px] md:leading-[22px]">
              Zero-plaintext egress (
              <a
                href={repoHref('e2e/no-plaintext-egress.spec.ts')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-jmono text-[12.5px] text-sealed-ink no-underline hover:underline"
              >
                e2e/no-plaintext-egress.spec.ts
              </a>
              ), 105 RLS tests as a second user (
              <a
                href={repoHref('supabase/tests/02_rls.sql')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-jmono text-[12.5px] text-sealed-ink no-underline hover:underline"
              >
                supabase/tests/02_rls.sql
              </a>
              ), 63 crypto tests at 100% branch coverage (
              <a
                href={repoHref('services/crypto/')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-jmono text-[12.5px] text-sealed-ink no-underline hover:underline"
              >
                services/crypto/
              </a>
              ), and strict CSP (
              <a
                href={repoHref('lib/security-headers.ts')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-jmono text-[12.5px] text-sealed-ink no-underline hover:underline"
              >
                lib/security-headers.ts
              </a>
              ).
            </p>
            <p className="text-[13px] leading-[20px] text-signal-ink">
              {V53_PRIVATE_TODAY.auditNote}
            </p>
            <div>
              <Link
                prefetch
                href="/security"
                className="inline text-[13.5px] font-medium text-signal-ink no-underline hover:underline"
              >
                {V53_PRIVATE_TODAY.securityLink}{' '}
                <span aria-hidden className="whitespace-nowrap">
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
