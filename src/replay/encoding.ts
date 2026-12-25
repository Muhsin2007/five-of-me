import { SIM } from '../config';
import type { Input } from '../sim/types';

/**
 * Compact form of the inputs of one round.
 *
 *   byte      format version
 *   varint    number of ticks
 *   runs of equal inputs, each:
 *     varint  (ticks in the run) * 2 + (1 if firing)
 *     varint  change of x since the previous run, zigzag
 *     varint  change of y since the previous run, zigzag
 *   4 bytes   FNV-1a checksum of everything before it, little endian
 *
 * The checksum finds damage. It is not a protection against editing.
 */
const FORMAT = 1;
const CHECKSUM_BYTES = 4;
/** Far larger than any map, and small enough for exact 32-bit arithmetic. */
const MAX_COORDINATE = 0xffff;

/** The bytes are not a recording this version of the game can read. */
export class RecordingError extends Error {
  override name = 'RecordingError';
}

export function encodeRound(inputs: readonly Input[]): Uint8Array {
  if (inputs.length > SIM.roundTicks) throw new RecordingError('The recording is longer than a round');
  const bytes: number[] = [FORMAT];
  writeVarint(bytes, inputs.length);

  let x = 0;
  let y = 0;
  for (let i = 0; i < inputs.length; ) {
    const input = inputs[i]!;
    if (!isCoordinate(input.x) || !isCoordinate(input.y)) {
      throw new RecordingError(`Input ${i} is not a whole number of map units`);
    }
    let end = i + 1;
    while (end < inputs.length && sameInput(inputs[end]!, input)) end += 1;
    writeVarint(bytes, (end - i) * 2 + (input.fire ? 1 : 0));
    writeVarint(bytes, zigzag(input.x - x));
    writeVarint(bytes, zigzag(input.y - y));
    ({ x, y } = input);
    i = end;
  }

  const out = new Uint8Array(bytes.length + CHECKSUM_BYTES);
  out.set(bytes);
  new DataView(out.buffer).setUint32(bytes.length, checksum(out.subarray(0, bytes.length)), true);
  return out;
}

/** Throws a RecordingError if the bytes are damaged in any way. */
export function decodeRound(bytes: Uint8Array): Input[] {
  const end = bytes.length - CHECKSUM_BYTES;
  if (end < 2) throw new RecordingError('The recording is too short');
  const stored = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(end, true);
  if (stored !== checksum(bytes.subarray(0, end))) throw new RecordingError('The recording is damaged');
  if (bytes[0] !== FORMAT) throw new RecordingError(`Unknown recording format ${bytes[0]}`);

  let at = 1;
  const readVarint = (): number => {
    let value = 0;
    // Three groups of seven bits are enough for every number written above.
    for (let shift = 0; shift < 21; shift += 7) {
      if (at >= end) throw new RecordingError('The recording ends too early');
      const byte = bytes[at++]!;
      value |= (byte & 0x7f) << shift;
      if (byte < 0x80) return value;
    }
    throw new RecordingError('The recording contains a number that is too large');
  };

  const count = readVarint();
  if (count > SIM.roundTicks) throw new RecordingError('The recording is longer than a round');
  const inputs: Input[] = [];
  let x = 0;
  let y = 0;
  while (inputs.length < count) {
    const head = readVarint();
    const ticks = head >> 1;
    if (ticks < 1 || inputs.length + ticks > count) throw new RecordingError('The recording has a wrong length');
    x += unzigzag(readVarint());
    y += unzigzag(readVarint());
    if (!isCoordinate(x) || !isCoordinate(y)) throw new RecordingError('The recording leaves the map');
    const input: Input = { x, y, fire: (head & 1) === 1 };
    for (let i = 0; i < ticks; i++) inputs.push(input);
  }
  if (at !== end) throw new RecordingError('The recording has extra data at the end');
  return inputs;
}

function sameInput(a: Input, b: Input): boolean {
  return a.x === b.x && a.y === b.y && a.fire === b.fire;
}

function isCoordinate(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_COORDINATE;
}

function writeVarint(bytes: number[], value: number): void {
  for (; value >= 0x80; value >>>= 7) bytes.push((value & 0x7f) | 0x80);
  bytes.push(value);
}

/** Small numbers of either sign become small positive numbers. */
function zigzag(value: number): number {
  return value >= 0 ? value * 2 : -value * 2 - 1;
}

function unzigzag(value: number): number {
  return value & 1 ? -((value + 1) >> 1) : value >> 1;
}

/** FNV-1a. */
export function checksum(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return hash >>> 0;
}
