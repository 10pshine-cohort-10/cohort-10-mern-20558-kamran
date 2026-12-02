import { rateLimit } from 'express-rate-limit'

function createAuthRateLimit(limit, windowMs) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
      message: 'Too many authentication attempts. Please try again later.',
    }),
  })
}

export const registerRateLimit = createAuthRateLimit(20, 60 * 60 * 1000)
export const loginRateLimit = createAuthRateLimit(10, 15 * 60 * 1000)
