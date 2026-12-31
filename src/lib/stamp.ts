/** Time from the web server, so changing the phone's clock does not change the stamp. */
export async function serverNow() {
  try {
    const d = (await fetch(window.location.pathname, { method: 'HEAD', cache: 'no-store' })).headers.get('date');
    if (d) return new Date(d);
  } catch { /* offline: fall back to the phone */ }
  return new Date();
}
