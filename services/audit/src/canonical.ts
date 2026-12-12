function canonicalize(value: unknown): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new RangeError('canonicalJson cannot serialize non-finite numbers');
    }
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : canonicalize(item)));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record).sort()) {
      const next = record[key];
      if (next !== undefined) {
        out[key] = canonicalize(next);
      }
    }
    return out;
  }
  throw new TypeError(`canonicalJson cannot serialize type ${typeof value}`);
}

/** Deterministic, compact, sorted-key JSON string matching SQL commitment inputs. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

const UTC_MICROS_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(?:Z|[+-]00:00)$/;

/** Normalizes a UTC timestamp string to exact microsecond precision (YYYY-MM-DDTHH:MM:SS.uuuuuuZ). */
export function normalizeUtcMicros(iso: string): string {
  const match = UTC_MICROS_RE.exec(iso.trim());
  if (match) {
    const frac = (match[3] ?? '').padEnd(6, '0').slice(0, 6);
    return `${match[1]}T${match[2]}.${frac}Z`;
  }
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    throw new RangeError(`invalid UTC timestamp: ${iso}`);
  }
  const d = new Date(ms).toISOString();
  return d.replace(/\.(\d{3})Z$/, '.$1000Z');
}
