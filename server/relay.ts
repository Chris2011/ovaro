/** The relay reaches only https hosts the team allows: Jira Cloud sites and the hosts in OVARO_RELAY_HOSTS. */
export function relayAllowed(target: string, extra: string[]): boolean {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return url.protocol === 'https:' && !url.username && (host.endsWith('.atlassian.net') || extra.includes(host));
}
