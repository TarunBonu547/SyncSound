/**
 * Room code format shared by the mobile and the desktop versions.
 *
 * A room code is always `SS-` followed by exactly six upper case letters or
 * digits, e.g. `SS-A1B2C3`. Keeping the format in one place makes sure both
 * versions validate and generate codes the same way.
 */
export const ROOM_CODE_PREFIX = 'SS-';
export const ROOM_CODE_BODY_LENGTH = 6;
export const ROOM_CODE_LENGTH = ROOM_CODE_PREFIX.length + ROOM_CODE_BODY_LENGTH;
export const ROOM_CODE_RE = /^SS-[A-Z0-9]{6}$/;

/** Upper case and drop everything that is not a letter or a digit. */
export function sanitizeRoomCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Format a value the way it is typed into a room code field.
 *
 * The result always uses the `SS-XXXXXX` shape, with or without the prefix
 * typed by the user. An empty value stays empty so the field can be cleared.
 */
export function formatRoomCodeInput(value: string): string {
  let raw = sanitizeRoomCode(value);
  if (raw.startsWith('SS')) raw = raw.slice(2);
  raw = raw.slice(0, ROOM_CODE_BODY_LENGTH);
  if (!raw) return '';
  return ROOM_CODE_PREFIX + raw;
}

/** Whether a value is a complete, valid room code. */
export function isValidRoomCode(value: string): boolean {
  return ROOM_CODE_RE.test(value.trim().toUpperCase());
}