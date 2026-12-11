import { Arrow } from '@/components/landing/arrow';
import Link from 'next/link';
import { Asset } from '@/components/landing/asset';
import { QuietLive } from '@/components/landing/quiet-live';
import { SectionHeading } from '@/components/landing/section-heading';
import { EVIDENCE, REPO, SECURITY_PAGE } from '@/lib/brand/landing-content';

/** A repository path on GitHub: files open as blobs, directories as trees. */
export function repoHref(file: string) {
  return `${file.endsWith('/') ? REPO.tree : REPO.blob}${file}`;
}

/** An outbound link to the public repo, in a chip, with the Figma external-link arrow. */
function FileChip({ file }: { file: string }) {
  return (
    <a
      href={repoHref(file)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex shrink-0 items-center gap-[7px] rounded-[8px] border border-line bg-inset py-[7px] pr-3 pl-[14px] font-mono text-[12px] whitespace-nowrap text-ink no-underline transition-colors duration-200 hover:border-line-strong"
    >
      {file}
      <Asset name="external-link" width={14} height={14} />
    </a>
  );
}

/**
 * Chapter 6 (Figma 13:82, mobile 14:182): four checks as one ledger, each row linked to the
 * file that runs it in the public repo, then the CI workflow and the way to /security.
 */
export function Evidence() {
  return (
    <section
      id="evidence"
      aria-labelledby="evidence-title"
      className="wrap flex flex-col gap-[18px] pt-[72px] md:gap-11 md:pt-32 lg:pt-[168px]"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <SectionHeading
          id="evidence-title"
          title={EVIDENCE.title}
          titleBreak={EVIDENCE.titleLines}
          lead={EVIDENCE.lead}
          mobileLead={null}
          titleWidth="md:max-w-[720px]"
        />
        <a
          href={REPO.href}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden shrink-0 items-center gap-2 rounded-full border border-line-strong bg-l-raised py-[9px] pr-[14px] pl-4 font-mono text-[12px] text-ink no-underline transition-colors duration-200 hover:bg-l-raised-2 md:inline-flex"
        >
          {REPO.label}
          <Asset name="external-link" width={14} height={14} />
        </a>
      </div>

      <div
        data-reveal
        className="overflow-hidden rounded-[12px] border border-line bg-l-raised font-inter leading-[normal] md:rounded-[14px]"
      >
        <ul>
          {EVIDENCE.cards.map((card) => (
            <li key={card.title} className="border-b border-line max-md:last:border-b-0">
              {/* Phone: the short title and the file. */}
              <div className="flex flex-col gap-1 px-4 py-[14px] md:hidden">
                <p className="text-[14px] font-medium text-ink">{card.mobileTitle}</p>
                <a
                  href={repoHref(card.file)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[12px] text-sealed-ink no-underline"
                >
                  {card.file}{' '}
                  <Asset
                    name="external-link"
                    width={14}
                    height={14}
                    className="inline-block align-[-2px]"
                  />
                </a>
              </div>
              {/* Desktop: badge, the claim, how CI tests it, and the file. */}
              <div className="hidden items-center justify-between gap-6 px-7 py-[26px] md:flex">
                <div className="flex min-w-0 items-start gap-[18px]">
                  <QuietLive />
                  <div className="flex min-w-0 flex-col gap-[5px]">
                    <h3 className="text-[16px] font-semibold text-ink">{card.title}</h3>
                    <p className="max-w-[620px] text-[14px] leading-[22px] text-muted">
                      {card.body}
                    </p>
                  </div>
                </div>
                <FileChip file={card.file} />
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden items-center justify-between gap-4 bg-inset px-7 py-[18px] md:flex">
          <p className="flex items-center gap-2 text-[12px] text-faint">
            <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
            {EVIDENCE.ciLabel}
            <a
              href={repoHref(EVIDENCE.ciFile)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-mono text-ink no-underline hover:underline"
            >
              {EVIDENCE.ciFile}
              <Asset name="external-link" width={14} height={14} />
            </a>
          </p>
          <Link
            prefetch
            href={`${SECURITY_PAGE.href}#evidence`}
            className="text-[13px] font-medium whitespace-nowrap text-ink no-underline hover:underline"
          >
            {SECURITY_PAGE.evidenceLink} <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
