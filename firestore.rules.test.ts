/**
 * Adversarial "Dirty Dozen" Firestore security rules verification specification.
 * Verifies that invalid/unauthorized payloads are blocked by firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated Room Create', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid Room Code ID', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket Room Scrape (list /rooms)', expected: 'PERMISSION_DENIED' },
  { name: 'Ghost Field Injection on Room', expected: 'PERMISSION_DENIED' },
  { name: 'Non-Host Phase Hijack', expected: 'PERMISSION_DENIED' },
  { name: 'Secret Snooping (other player secret get)', expected: 'PERMISSION_DENIED' },
  { name: 'Secret Collection Dump (list /secrets)', expected: 'PERMISSION_DENIED' },
  { name: 'Secret Forging by non-host', expected: 'PERMISSION_DENIED' },
  { name: 'Action Impersonation (wrong playerId)', expected: 'PERMISSION_DENIED' },
  { name: 'Score Tampering by non-host', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized Name Payload (>32 chars)', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable Field Mutation (code/createdAt)', expected: 'PERMISSION_DENIED' },
] as const;
