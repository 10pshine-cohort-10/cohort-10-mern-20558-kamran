import { rateLimit } from 'express-rate-limit'

/**
 * @param {number} limit
 * @param {number} windowMs
 * @param {boolean} [skipSuccessfulRequests=false]
 * @returns {import('express-rate-limit').RateLimitRequestHandler}
 */
function createAuthRateLimit(limit, windowMs, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req, res) => res.status(429).json({
      message: 'Too many authentication attempts. Please try again later.',
    }),
  })
}

// The default in-memory store is per process; use a shared store before running multiple instances.
export const registerRateLimit = createAuthRateLimit(20, 60 * 60 * 1000)
export const loginRateLimit = createAuthRateLimit(10, 15 * 60 * 1000, true)
