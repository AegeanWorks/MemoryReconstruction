/**
 * Empty-state copy for the Reliquary art. The caption must never claim that a
 * relic waits on the shrine when the vault is empty or nothing is attuned.
 */
export function reliquaryCaption(attuned: string | null, vaultCount = 0): string {
  if (attuned) return 'The attuned relic waits on the shrine.';
  if (vaultCount > 0)
    return `${vaultCount} relic${vaultCount === 1 ? '' : 's'} wait${vaultCount === 1 ? 's' : ''} in the vault. Attune one to bring it on every expedition.`;
  return 'No relic waits on the shrine yet.';
}
