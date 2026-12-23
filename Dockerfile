# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.24.0 --activate

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM base AS builder
WORKDIR /app
ARG SECRELYTE_EDITION=community
ARG NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_build_placeholder
ARG NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
ENV SECRELYTE_EDITION=${SECRELYTE_EDITION}
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL}
ENV NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Pure AGPL-3.0 community builds remove the proprietary ee/ folder before compiling.
RUN if [ "$SECRELYTE_EDITION" = "community" ]; then rm -rf ee; fi
RUN pnpm build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV SECRELYTE_EDITION=community

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 secrelyte

COPY --from=builder --chown=secrelyte:nodejs /app/.next ./.next
COPY --from=builder --chown=secrelyte:nodejs /app/public ./public
COPY --from=builder --chown=secrelyte:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=secrelyte:nodejs /app/package.json ./package.json
COPY --from=builder --chown=secrelyte:nodejs /app/next.config.ts ./next.config.ts

USER secrelyte
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["pnpm", "start"]
