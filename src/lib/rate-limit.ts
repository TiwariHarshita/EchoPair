import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const hasRedis = !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = hasRedis ? Redis.fromEnv() : null;

const make = (name: string, max: number, window: "1 m" | "1 d") =>
  redis && new Ratelimit({ redis, prefix: `echo:${name}`, limiter: Ratelimit.fixedWindow(max, window) });

const limits = {
  chat: [make("chat-minute", 12, "1 m"), make("chat-day", 100, "1 d")],
  booking: [make("booking-day", 5, "1 d")],
};

/** Returns true when this visitor has gone over a limit. */
export async function isLimited(req: Request, kind: keyof typeof limits): Promise<boolean> {
  if (!redis) {
    if (process.env.NODE_ENV !== "production") return false;
    throw new Error("Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN");
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  for (const limit of limits[kind]) {
    if (limit && !(await limit.limit(ip)).success) return true;
  }
  return false;
}
