export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  for (const part of cookieHeader.split(';')) {
    const separatorIndex = part.indexOf('=');
    if (separatorIndex === -1) continue;
    const name = part.slice(0, separatorIndex).trim();
    const rawValue = part.slice(separatorIndex + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }

  return cookies;
}

export function sessionCookieOptions(authConfig, { clear = false } = {}) {
  const options = {
    httpOnly: true,
    secure: Boolean(authConfig.cookieSecure),
    sameSite: authConfig.cookieSameSite || 'lax',
    path: '/'
  };

  if (!clear) {
    options.maxAge = authConfig.sessionTtlMs;
  }

  return options;
}
