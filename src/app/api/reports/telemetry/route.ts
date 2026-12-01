import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { NextRequest } from "next/server";

const execFileAsync = promisify(execFile);

const PERIODS = new Set(["day", "week", "month"]);
const TIMEZONE = "Asia/Shanghai";

function dayOffset(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function rangeFor(period: string, anchor: string): { start: string; end: string } {
  const anchorDate = new Date(`${anchor}T00:00:00Z`);
  if (period === "day") {
    return { start: anchor, end: toIsoDay(dayOffset(anchorDate, 1)) };
  }
  if (period === "week") {
    const weekday = anchorDate.getUTCDay() === 0 ? 7 : anchorDate.getUTCDay();
    const start = dayOffset(anchorDate, -(weekday - 1));
    return { start: toIsoDay(start), end: toIsoDay(dayOffset(start, 7)) };
  }
  const firstOfMonth = new Date(Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth(), 1));
  const nextMonth = new Date(
    Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth() + 1, 1),
  );
  return { start: toIsoDay(firstOfMonth), end: toIsoDay(nextMonth) };
}

type DayAggregation = {
  day: string;
  batches: number;
  accepted: number;
  duplicates: number;
};

async function queryDays(dsn: string, startDay: string, endDay: string): Promise<DayAggregation[]> {
  const sql = `
SELECT to_char((received_at AT TIME ZONE '${TIMEZONE}')::date, 'YYYY-MM-DD') AS day,
       count(*)::int AS batches,
       coalesce(sum(accepted_count), 0)::int AS accepted,
       coalesce(sum(duplicate_count), 0)::int AS duplicates
FROM core.desktop_event_sync_batch
WHERE (received_at AT TIME ZONE '${TIMEZONE}')::date >= '${startDay}'::date
  AND (received_at AT TIME ZONE '${TIMEZONE}')::date < '${endDay}'::date
GROUP BY 1
ORDER BY 1;`;
  const { stdout } = await execFileAsync("psql", [dsn, "-qAt", "-F", "\t", "-c", sql], {
    timeout: 15_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout
    .split("\n")
    .filter((line) => line.includes("\t"))
    .map((line) => {
      const [day, batches, accepted, duplicates] = line.split("\t");
      return {
        day,
        batches: Number(batches),
        accepted: Number(accepted),
        duplicates: Number(duplicates),
      };
    });
}

async function queryAgentCount(dsn: string, startDay: string, endDay: string): Promise<number> {
  const sql = `
SELECT count(DISTINCT agent_id)::int FROM core.desktop_event_sync_batch
WHERE (received_at AT TIME ZONE '${TIMEZONE}')::date >= '${startDay}'::date
  AND (received_at AT TIME ZONE '${TIMEZONE}')::date < '${endDay}'::date;`;
  const { stdout } = await execFileAsync("psql", [dsn, "-qAt", "-c", sql], {
    timeout: 10_000,
  });
  return Number(stdout.trim()) || 0;
}

export async function GET(request: NextRequest): Promise<Response> {
  const dsn = process.env.DC_TELEMETRY_DSN;
  if (!dsn) {
    return Response.json({ error: "telemetry_source_not_configured" }, { status: 503 });
  }
  const params = request.nextUrl.searchParams;
  const period = params.get("period") ?? "day";
  const anchor = params.get("anchor") ?? "";
  if (!PERIODS.has(period) || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
    return Response.json({ error: "invalid_arguments" }, { status: 400 });
  }
  const range = rangeFor(period, anchor);
  const trendStart = toIsoDay(
    dayOffset(new Date(`${range.start}T00:00:00Z`), period === "day" ? -6 : 0),
  );
  try {
    const [days, agents] = await Promise.all([
      queryDays(dsn, trendStart, range.end),
      queryAgentCount(dsn, range.start, range.end),
    ]);
    return Response.json({
      period,
      anchor,
      range,
      trendStart,
      agents,
      days,
    });
  } catch {
    return Response.json({ error: "telemetry_source_unavailable" }, { status: 502 });
  }
}
