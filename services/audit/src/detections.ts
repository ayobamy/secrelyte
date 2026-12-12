import type { AuditDetectionAlert, AuditEntry, AuditVerificationResult } from '@/contracts/audit';

const TEN_MIN_MS = 10 * 60 * 1000;
const FIVE_MIN_MS = 5 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

function ts(entry: AuditEntry): number {
  return Date.parse(entry.createdAt);
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findCountWindow(
  events: readonly AuditEntry[],
  windowMs: number,
  thresholdExclusive: number,
): AuditEntry | null {
  let start = 0;
  for (let end = 0; end < events.length; end += 1) {
    const endTs = ts(events[end]!);
    while (start < end && endTs - ts(events[start]!) > windowMs) {
      start += 1;
    }
    if (end - start + 1 > thresholdExclusive) {
      return events[end]!;
    }
  }
  return null;
}

/** Evaluates all 8 audit detection rules without inspecting any plaintext secret or address. */
export function evaluateDetectionRules(
  entries: readonly AuditEntry[],
  verification?: AuditVerificationResult,
): AuditDetectionAlert[] {
  const alerts: AuditDetectionAlert[] = [];

  if (verification && !verification.ok) {
    alerts.push({
      rule: 'chain_break',
      severity: 'high',
      title: 'Audit hash chain verification failed',
      detail: `Chain mismatch detected at entry #${verification.firstBrokenId ?? 'unknown'} (${verification.reason ?? 'hash_mismatch'}).`,
      occurredAt: new Date().toISOString(),
    });
  }

  const ordered = [...entries].sort((a, b) => ts(a) - ts(b));

  const shareCreated = ordered.filter((e) => e.eventType === 'share.created');
  const burstHit = findCountWindow(shareCreated, TEN_MIN_MS, 10);
  if (burstHit) {
    alerts.push({
      rule: 'share_burst',
      severity: 'medium',
      title: 'Share creation burst detected',
      detail: 'More than 10 shares created within 10 minutes.',
      occurredAt: burstHit.createdAt,
      resourceId: burstHit.resourceId ?? undefined,
    });
  }

  // Distinct recipient domain hashes > 3 within 1 hour.
  let domainStart = 0;
  for (let end = 0; end < shareCreated.length; end += 1) {
    const endTs = ts(shareCreated[end]!);
    while (domainStart < end && endTs - ts(shareCreated[domainStart]!) > ONE_HOUR_MS) {
      domainStart += 1;
    }
    const distinct = new Set<string>();
    for (let i = domainStart; i <= end; i += 1) {
      const h = shareCreated[i]!.payload.recipientDomainHash;
      if (typeof h === 'string' && h.length > 0) distinct.add(h);
    }
    if (distinct.size > 3) {
      alerts.push({
        rule: 'new_domain_burst',
        severity: 'medium',
        title: 'Multiple recipient domains shared within an hour',
        detail: `${distinct.size} distinct recipient domain hashes observed in 60 minutes.`,
        occurredAt: shareCreated[end]!.createdAt,
        resourceId: shareCreated[end]!.resourceId ?? undefined,
      });
      break;
    }
  }

  const otpFailures = ordered.filter((e) => e.eventType === 'share.otp_failed');
  const otpFloodHit = findCountWindow(otpFailures, ONE_HOUR_MS, 20);
  if (otpFloodHit) {
    alerts.push({
      rule: 'failed_otp_flood',
      severity: 'high',
      title: 'Failed OTP flood detected across share links',
      detail: 'More than 20 failed OTP verifications occurred within 1 hour.',
      occurredAt: otpFloodHit.createdAt,
      resourceId: otpFloodHit.resourceId ?? undefined,
    });
  }

  const logins = ordered.filter((e) => e.eventType === 'auth.login');
  for (let i = 1; i < logins.length; i += 1) {
    const prev = logins[i - 1]!;
    const curr = logins[i]!;
    if (ts(curr) - ts(prev) > ONE_HOUR_MS) continue;
    const pLat = prev.payload.lat;
    const pLon = prev.payload.lon;
    const cLat = curr.payload.lat;
    const cLon = curr.payload.lon;
    if (
      typeof pLat === 'number' &&
      typeof pLon === 'number' &&
      typeof cLat === 'number' &&
      typeof cLon === 'number'
    ) {
      const distanceKm = haversineKm(pLat, pLon, cLat, cLon);
      if (distanceKm > 1000) {
        alerts.push({
          rule: 'impossible_travel',
          severity: 'high',
          title: 'Impossible travel across recent sign-ins',
          detail: `Logins separated by ${Math.round(distanceKm)} km within 1 hour.`,
          occurredAt: curr.createdAt,
          resourceId: curr.resourceId ?? undefined,
        });
        break;
      }
    }
  }

  const reveals = ordered.filter((e) => e.eventType === 'vault.secret_revealed');
  const massRevealHit = findCountWindow(reveals, FIVE_MIN_MS, 20);
  if (massRevealHit) {
    alerts.push({
      rule: 'mass_reveal',
      severity: 'high',
      title: 'Rapid mass secret reveal detected',
      detail: 'More than 20 secrets revealed within 5 minutes.',
      occurredAt: massRevealHit.createdAt,
      resourceId: massRevealHit.resourceId ?? undefined,
    });
  }

  const injection = ordered.findLast((e) => e.eventType === 'agent.injection_suspected');
  if (injection) {
    alerts.push({
      rule: 'injection_pattern',
      severity: 'high',
      title: 'Suspected prompt injection marker logged',
      detail: `Flagged pattern class: ${typeof injection.payload.patternClass === 'string' ? injection.payload.patternClass : 'unknown'}.`,
      occurredAt: injection.createdAt,
      resourceId: injection.resourceId ?? undefined,
    });
  }

  const expiredByIp = new Map<string, AuditEntry[]>();
  for (const e of ordered) {
    if (e.eventType !== 'share.expired_access_attempt') continue;
    const bucket = e.actor.ipTrunc ?? 'unknown';
    const list = expiredByIp.get(bucket) ?? [];
    list.push(e);
    expiredByIp.set(bucket, list);
  }
  for (const [ipBucket, list] of expiredByIp.entries()) {
    if (list.length > 5) {
      const latest = list[list.length - 1]!;
      alerts.push({
        rule: 'expired_link_probing',
        severity: 'medium',
        title: 'Repeated probing on expired or revoked links',
        detail: `${list.length} attempts observed from subnet ${ipBucket}.`,
        occurredAt: latest.createdAt,
        resourceId: latest.resourceId ?? undefined,
      });
      break;
    }
  }

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return Date.parse(b.occurredAt) - Date.parse(a.occurredAt);
  });
}
