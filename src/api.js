export async function api(action, { params = {}, body, csrf, signal } = {}) {
  const url = new URL('api.php', window.location.href);
  url.search = new URLSearchParams({ action, ...params });
  const headers = { Accept: 'application/json' };
  const options = { headers, signal, cache: 'no-store' };
  if (body !== undefined) {
    options.method = 'POST';
    headers['X-CSRF-Token'] = csrf;
    if (body instanceof FormData) {
      options.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'The calendar service could not be reached. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function readPreference(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function storePreference(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The calendar also works when storage is disabled for this browser.
  }
}
