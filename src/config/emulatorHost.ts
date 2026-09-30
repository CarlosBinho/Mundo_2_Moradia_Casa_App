const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

function hostname(value?: string | null): string | undefined {
  if (!value) return;
  const authority = value
    .trim()
    .replace(/^(?:https?|exps?):\/\//i, '')
    .split(/[/?#]/)[0];
  const match = authority.match(/^(\[[\da-f:]+\]|[\w.-]+)(?::\d+)?$/i);
  return match?.[1].toLowerCase();
}

/** Emulator and Metro run on the same PC. A phone cannot use the PC's loopback address. */
export function resolveEmulatorHost({
  configuredHost,
  metroHost,
  platform,
}: {
  configuredHost?: string;
  metroHost?: string | null;
  platform: string;
}): string | undefined {
  const configured = configuredHost?.trim();
  const explicit =
    configured && configured.toLowerCase() !== 'auto' ? hostname(configured) : undefined;
  if (configured && configured.toLowerCase() !== 'auto' && !explicit) return;
  if (explicit && (!loopback.has(explicit) || platform === 'web')) return explicit;
  if (platform === 'web') return '127.0.0.1';
  const metro = hostname(metroHost);
  // Expo tunnels forward Metro only; they do not expose Firebase emulator ports.
  if (!metro || loopback.has(metro) || /\.(exp\.direct|ngrok(?:-free\.app|\.io))$/.test(metro))
    return;
  return metro;
}
