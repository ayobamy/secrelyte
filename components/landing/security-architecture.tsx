import Link from 'next/link';
import { V53_SECURITY_ARCH } from '@/lib/brand/landing-content';

/**
 * Promoted v5.3 Chapter 3 (`172:2703` desktop, `173:2494` tablet, `173:2558` mobile, `173:2622`
 * 320px): unified Trust Boundary schematic separating browser-side key derivation & sealing from
 * server-side ciphertext + readable Postgres RLS metadata.
 */
export function SecurityArchitecture() {
  return (
    <section
      id="architecture"
      aria-labelledby="security-arch-title"
      className="border-t border-line py-14 md:py-[72px] xl:py-[104px]"
    >
      <div className="wrap flex flex-col gap-7 md:gap-9">
        <div className="flex max-w-[680px] flex-col gap-3.5">
          <h2 id="security-arch-title" className="l-chapter">
            {V53_SECURITY_ARCH.title}
          </h2>
          <p className="text-[15px] leading-[23px] text-muted md:text-[16px] md:leading-[25px]">
            {V53_SECURITY_ARCH.lead}
          </p>
        </div>

        {/* Unified Trust-Boundary Schematic */}
        <div className="overflow-hidden rounded-[12px] border border-line bg-l-raised">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 border-b border-line bg-inset px-4 py-3 font-jmono text-[12px] md:px-6 md:py-3.5">
            <span className="text-ink">{V53_SECURITY_ARCH.boundaryLeft}</span>
            <span className="hidden font-medium text-signal-ink xl:inline">
              {V53_SECURITY_ARCH.boundaryCenter}
            </span>
            <span className="text-sealed-ink xl:hidden">Local memory</span>
            <span className="hidden text-muted xl:inline">{V53_SECURITY_ARCH.boundaryRight}</span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12">
            {/* Client Encryption Pipeline */}
            <div className="flex flex-col divide-y divide-line px-4 py-2 md:px-7 xl:col-span-7 xl:border-r xl:border-l-signal-line">
              {V53_SECURITY_ARCH.stages.map((stage) => (
                <div key={stage.num} className="flex gap-3 py-5 md:gap-4 md:py-6">
                  <span className="shrink-0 pt-0.5 font-jmono text-[12px] font-medium text-signal-ink md:text-[13px]">
                    {stage.num}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-[15.5px] leading-[22px] font-medium tracking-[-0.015em] text-ink md:text-[17px] md:leading-[24px]">
                        {stage.title}
                      </h3>
                      <span
                        className={`hidden font-jmono text-[12px] xl:inline ${
                          stage.tone === 'exposed' ? 'text-exposed-ink' : 'text-sealed-ink'
                        }`}
                      >
                        {stage.trace}
                      </span>
                    </div>
                    <p className="text-[13.5px] leading-[20px] text-muted md:text-[14px] md:leading-[21px]">
                      {stage.desc}
                    </p>
                    <p
                      className={`pt-0.5 font-jmono text-[12px] xl:hidden ${
                        stage.tone === 'exposed' ? 'text-exposed-ink' : 'text-sealed-ink'
                      }`}
                    >
                      {stage.trace}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Compact Trust Boundary Divider (< xl) */}
            <div className="flex items-center justify-between border-y border-l-signal-line bg-canvas px-4 py-2.5 font-jmono text-[12px] md:px-7 xl:hidden">
              <span className="font-medium text-signal-ink">
                <span className="hidden min-[390px]:inline">
                  {V53_SECURITY_ARCH.boundaryCenter}
                </span>
                <span className="min-[390px]:hidden">{V53_SECURITY_ARCH.boundaryCenterShort}</span>
              </span>
              <span className="hidden text-muted md:inline">{V53_SECURITY_ARCH.boundaryRight}</span>
            </div>

            {/* Right / Bottom Server Storage Ledger */}
            <div className="grid grid-cols-1 gap-5 bg-inset p-4 md:grid-cols-2 md:gap-6 md:p-7 xl:col-span-5 xl:grid-cols-1 xl:gap-6">
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="text-[13px] font-medium text-sealed-ink">
                    {V53_SECURITY_ARCH.encryptedGroup.title}
                  </h3>
                  <p className="text-[12px] text-faint">
                    {V53_SECURITY_ARCH.encryptedGroup.subtitle}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {V53_SECURITY_ARCH.encryptedGroup.rows.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-center justify-between gap-3 rounded-[6px] border border-line bg-canvas px-2.5 py-2 font-jmono text-[11px] min-[390px]:px-3 min-[390px]:text-[12px]"
                    >
                      <span className="shrink-0 text-faint">{row.key}</span>
                      <span
                        className={`min-w-0 truncate text-right ${row.sealed ? 'text-sealed-ink' : 'text-faint'}`}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-line pt-5 md:border-t-0 md:pt-0 xl:border-t xl:pt-6">
                <div>
                  <h3 className="text-[13px] font-medium text-ink">
                    {V53_SECURITY_ARCH.metadataGroup.title}
                  </h3>
                  <p className="text-[12px] text-faint">
                    {V53_SECURITY_ARCH.metadataGroup.subtitle}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {V53_SECURITY_ARCH.metadataGroup.rows.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-center justify-between gap-3 rounded-[6px] border border-line bg-canvas px-2.5 py-2 font-jmono text-[11px] min-[390px]:px-3 min-[390px]:text-[12px]"
                    >
                      <span className="shrink-0 text-faint">{row.key}</span>
                      <span
                        className={`min-w-0 truncate text-right ${row.primary ? 'text-ink' : 'text-muted'}`}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-center md:gap-6">
          <p className="max-w-[780px] text-[13px] leading-[20px] text-faint">
            {V53_SECURITY_ARCH.footnote}
          </p>
          <Link
            prefetch
            href="/security#evidence"
            className="inline shrink-0 text-[13px] font-medium text-signal-ink no-underline hover:underline"
          >
            {V53_SECURITY_ARCH.linkLabel}{' '}
            <span aria-hidden className="whitespace-nowrap">
              →
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
