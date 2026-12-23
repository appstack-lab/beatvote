const loopback = (ip: string | undefined) => !!ip && /^(127\.|::1$|::ffff:127\.)/.test(ip.trim());

/**
 * Whether a request comes from the device BeatVote runs on (the host page at 127.0.0.1), not from a guest on the
 * Wi-Fi. The desktop app and the Vite dev server pass requests through a local proxy: every request then arrives
 * from 127.0.0.1, and the proxy appends the real client address to X-Forwarded-For. A guest can put anything into
 * that header, but the proxy's entry is always the last one.
 */
export function fromHostDevice(
  remoteAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
): boolean {
  if (!loopback(remoteAddress)) return false;
  if (forwardedFor === undefined) return true;
  const chain = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor;
  return loopback(chain.split(',').pop());
}
