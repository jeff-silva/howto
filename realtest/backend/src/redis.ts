import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';

export const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
});

export const CACHE_TTL_SEC = Math.max(Number(process.env.CACHE_TTL_SEC ?? 10), 0);
export const PAYMENT_QUEUE_KEY = 'ticket:payment:queue';

export async function invalidateEventSeatsCache(eventId: string) {
  try {
    await Promise.all([
      redis.incr(`ticket:seats:ver:${eventId}`),
      redis.del(`ticket:stats:${eventId}`),
    ]);
  } catch {
    // Cache invalidation failure should not break writes
  }
}
