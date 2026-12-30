type Doc = { id: string; data: () => any };
const ids = (values: unknown[]) => Array.from(new Set(values.filter((value): value is string => typeof value === 'string' && Boolean(value.trim())).map((value) => value.trim())));

/**
 * Finds the mobile app player behind each registration: first the link staff made by hand,
 * then the registration id saved on the player. Never by name, because two children can share one.
 */
export function matchRegistrationPlayers<Player extends Doc>(registrationIds: string[], players: Player[], manualLinks: Doc[]): Map<string, Player> {
  const byId = new Map(players.map((player) => [player.id, player]));
  const byHand = new Map(manualLinks.map((link) => [link.id, String(link.data().playerId || '').trim()]));
  const bySync = new Map<string, Player[]>();
  for (const player of players) {
    const data = player.data();
    const sync = data.portalSync && typeof data.portalSync === 'object' ? data.portalSync : {};
    for (const id of ids([data.portalRegistrationId, sync.registrationId, ...(Array.isArray(sync.registrationIds) ? sync.registrationIds : [])])) bySync.set(id, [...(bySync.get(id) ?? []), player]);
  }
  const matches = new Map<string, Player>();
  for (const id of registrationIds) {
    const chosen = byHand.get(id);
    const synced = bySync.get(id) ?? [];
    const player = chosen ? byId.get(chosen) : synced.length === 1 ? synced[0] : undefined;
    if (player) matches.set(id, player);
  }
  return matches;
}
