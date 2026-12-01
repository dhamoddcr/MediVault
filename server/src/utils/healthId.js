/**
 * Health ID Generator
 * Generates unique MediVault Health IDs in format: MV-XXXX-XXXX
 * Uses alphanumeric characters (excluding confusing ones like 0, O, I, L)
 */

const CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 30 characters (no 0, 1, O, I, L)

/**
 * Generate a random segment of given length from CHARSET
 */
function generateSegment(length) {
  let segment = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * CHARSET.length);
    segment += CHARSET[randomIndex];
  }
  return segment;
}

/**
 * Generate a unique MediVault Health ID
 * Format: MV-XXXX-XXXX  (e.g., MV-7K29-84PX)
 */
export function generateHealthId() {
  const part1 = generateSegment(4);
  const part2 = generateSegment(4);
  return `MV-${part1}-${part2}`;
}

/**
 * Validate Health ID format
 */
export function isValidHealthId(healthId) {
  const pattern = /^MV-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/;
  return pattern.test(healthId);
}
