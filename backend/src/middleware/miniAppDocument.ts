import type { RequestHandler } from 'express'
import helmet from 'helmet'

const documentPolicy = helmet.contentSecurityPolicy({ directives: {
  scriptSrc: ["'self'", 'https://telegram.org', 'https://accounts.google.com/gsi/client'],
  frameSrc: ["'self'", 'https://accounts.google.com/gsi/'],
  connectSrc: ["'self'", 'https://accounts.google.com/gsi/'],
  frameAncestors: ["'self'", 'https://web.telegram.org'],
} })

// The API keeps Helmet's standard frame guard. HTML documents may also be
// embedded by Telegram Web, and use Google's sign-in popup.
export const miniAppDocument: RequestHandler = (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) || req.path.startsWith('/api/') || /\.[^/]+$/.test(req.path) && !req.path.endsWith('.html')) return next()
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
  res.removeHeader('X-Frame-Options')
  return documentPolicy(req, res, next)
}
