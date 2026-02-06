import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Simple in-memory rate limiting for edge runtime
// For production, consider using Redis or a dedicated service
const rateLimitMap = new Map<string, { count: number; timestamp: number }>();

const RATE_LIMITS: Record<string, { maxRequests: number; windowMs: number }> = {
  "/api/auth/callback/credentials": { maxRequests: 5, windowMs: 15 * 60 * 1000 },
  "/login": { maxRequests: 10, windowMs: 15 * 60 * 1000 },
  "/register": { maxRequests: 5, windowMs: 60 * 60 * 1000 },
  "/forgot-password": { maxRequests: 3, windowMs: 60 * 60 * 1000 },
  "/api/chat": { maxRequests: 60, windowMs: 60 * 1000 },
};

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return realIp;
  }
  return "unknown";
}

function checkRateLimit(
  ip: string,
  pathname: string
): { allowed: boolean; remaining: number; resetAt: Date } {
  const config = RATE_LIMITS[pathname];
  if (!config) {
    return { allowed: true, remaining: 100, resetAt: new Date() };
  }

  const key = `${ip}:${pathname}`;
  const now = Date.now();
  const existing = rateLimitMap.get(key);

  // Clean up old entries periodically
  if (Math.random() < 0.01) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (now - v.timestamp > 3600000) {
        rateLimitMap.delete(k);
      }
    }
  }

  if (!existing || now - existing.timestamp > config.windowMs) {
    rateLimitMap.set(key, { count: 1, timestamp: now });
    return {
      allowed: true,
      remaining: config.maxRequests - 1,
      resetAt: new Date(now + config.windowMs),
    };
  }

  if (existing.count >= config.maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(existing.timestamp + config.windowMs),
    };
  }

  existing.count++;
  rateLimitMap.set(key, existing);

  return {
    allowed: true,
    remaining: config.maxRequests - existing.count,
    resetAt: new Date(existing.timestamp + config.windowMs),
  };
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Only apply rate limiting to POST requests on specific endpoints
  if (request.method === "POST" && RATE_LIMITS[pathname]) {
    const ip = getClientIp(request);
    const { allowed, remaining, resetAt } = checkRateLimit(ip, pathname);

    if (!allowed) {
      return NextResponse.json(
        {
          code: "rate_limit:auth",
          message: "Too many requests. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": resetAt.toISOString(),
            "Retry-After": Math.ceil(
              (resetAt.getTime() - Date.now()) / 1000
            ).toString(),
          },
        }
      );
    }

    // Add rate limit headers to response
    const response = NextResponse.next();
    response.headers.set("X-RateLimit-Remaining", remaining.toString());
    response.headers.set("X-RateLimit-Reset", resetAt.toISOString());

    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/auth/callback/credentials",
    "/login",
    "/register",
    "/forgot-password",
    "/api/chat",
  ],
};
