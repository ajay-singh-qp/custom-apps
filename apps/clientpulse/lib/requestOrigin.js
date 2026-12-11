/**
 * Resolve the external public origin for OAuth redirect URIs when running behind
 * reverse proxies or Next.js standalone servers bound to 0.0.0.0.
 */
export function getPublicOrigin(request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const hostHeader = request.headers.get('host');
  const rawHost = (forwardedHost || hostHeader || url.host || '').split(',')[0].trim();
  const rawProto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '') || 'http')
    .split(',')[0]
    .trim();

  if (!rawHost) {
    return url.origin.replace(/0\.0\.0\.0/g, 'localhost');
  }
  const safeHost = rawHost.replace(/^0\.0\.0\.0(?=:|$)/, 'localhost');
  return `${rawProto}://${safeHost}`;
}
