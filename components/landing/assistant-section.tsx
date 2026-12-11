import { Arrow } from '@/components/landing/arrow';
import { CLAUDE } from '@/lib/brand/landing-content';
import { ConfirmCard } from '@/components/landing/confirm-card';
import { SectionHeading } from '@/components/landing/section-heading';

/** The right half: everything the assistant would receive. Names, never values. */
function VisibleToAssistant() {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-8 bg-l-panel px-6 py-7 lg:px-10 lg:py-[34px]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] font-semibold text-ink">{CLAUDE.visibleTitle}</p>
          <p className="flex items-center gap-1.5 text-[12.5px] text-sealed-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
            {CLAUDE.visibleBadge}
          </p>
        </div>
        <dl className="rounded-[10px] border border-line bg-l-raised px-[18px] py-1.5">
          {CLAUDE.visible.map(([label, value], i) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 border-b border-line py-3"
            >
              <dt className="text-[13px] text-faint">{label}</dt>
              <dd className={`text-[13.5px] text-ink ${i === 0 ? 'font-medium' : ''}`}>{value}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[13px] text-faint">{CLAUDE.valuesLabel}</dt>
            <dd className="cipher-chip">{CLAUDE.valuesValue}</dd>
          </div>
        </dl>
      </div>
      <p className="text-[13px] text-faint">{CLAUDE.footnote}</p>
    </div>
  );
}

/**
 * Chapter 5 (Figma 13:27, mobile 14:169): plain-language requests through an AI assistant.
 * Next, and it says so first: the badge and the lead. One frame holds both halves of the
 * interlock: what you see (the request and the card you confirm) and what the assistant
 * receives (names only).
 */
export function AssistantSection() {
  return (
    <section
      id="assistant"
      aria-labelledby="assistant-title"
      className="wrap flex flex-col gap-4 pt-[72px] md:gap-[52px] md:pt-32 lg:pt-[168px]"
    >
      <SectionHeading
        id="assistant-title"
        title={CLAUDE.title}
        continuation={CLAUDE.continuation}
        status={CLAUDE.status}
        lead={CLAUDE.lead}
        align="center"
        airy
        titleWidth="md:max-w-[1080px]"
        leadWidth="md:max-w-[640px]"
      />

      {/* Phone: the request, the proposal in one line, and what the assistant sees. */}
      <div
        data-reveal
        className="flex flex-col overflow-hidden rounded-[12px] border border-line bg-l-raised font-inter leading-[normal] md:hidden"
      >
        <div className="flex flex-col gap-3 p-4">
          <p className="rounded-[8px] border border-line bg-l-raised-2 px-3 py-[9px] text-[13px] leading-5 text-ink">
            {CLAUDE.request}
          </p>
          <p className="text-[13px] leading-5 text-muted">
            {CLAUDE.mobileProposed[0]} <Arrow /> {CLAUDE.mobileProposed[1]}
          </p>
        </div>
        <div className="flex flex-col gap-2 border-t border-line bg-inset p-4 text-[12.5px]">
          <p className="font-medium text-sealed-ink">{CLAUDE.mobileVisibleTitle}</p>
          <div className="leading-[19px] text-muted">
            {CLAUDE.mobileVisible.map((line) => (
              <p key={line} className="break-words">
                {line}
              </p>
            ))}
          </div>
        </div>
      </div>

      <div
        data-reveal
        className="hidden overflow-hidden rounded-[16px] border border-line bg-inset font-inter leading-[normal] md:grid lg:h-[396px] lg:grid-cols-[minmax(0,600fr)_minmax(0,560fr)]"
      >
        <div className="flex min-w-0 flex-col justify-center gap-[18px] border-b border-line px-6 py-7 lg:border-r lg:border-b-0 lg:px-9 lg:py-[30px]">
          <div className="flex justify-end">
            <p className="rounded-full border border-line bg-l-raised-2 px-4 py-2.5 text-[13.5px] text-ink">
              {CLAUDE.request}
            </p>
          </div>
          <ConfirmCard />
        </div>
        <VisibleToAssistant />
      </div>
    </section>
  );
}
