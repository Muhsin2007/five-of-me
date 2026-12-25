import { DEFAULT_NICK, isBlockedNick, isValidNick } from '../board/nick';
import { verifyRun } from '../board/record';
import type { Run } from '../board/types';
import { SHARE, SIM } from '../config';
import { MAPS } from '../maps';
import { checksum } from '../replay/encoding';
import { ByteReader, ByteWriter, LinkError } from './bytes';

/**
 * A whole run as the last part of an address. Browsers never send what comes after the # to a server.
 *
 *   #run=   one digit: 1 if the rest is compressed, 0 if not
 *           base64url of
 *             byte    format version
 *             number  simulation version
 *             text    level
 *             text    nick
 *             number  ticks, kills and ticks of the capture, as the sender claims them
 *             byte    number of rounds, then each round as src/replay/encoding.ts writes it
 *             4 bytes checksum of everything before it, little endian
 *
 * Whoever opens a link gets bytes from a stranger. Nothing in them is believed: sizes are limited before
 * anything is unpacked, every field is checked, and the result comes from playing the run again.
 */
const PREFIX = '#run=';
const FORMAT = 1;
const CHECKSUM_BYTES = 4;
const PACKING = 'deflate-raw';

/** True for the last part of an address that is meant for this game, damaged or not. */
export function isRunLink(hash: string): boolean {
  return hash.startsWith(PREFIX);
}

/** The part from the # on. `address` is the page without it. */
export async function packLink(run: Run, address = ''): Promise<string> {
  const bytes = write(run);
  const packed = await compress(bytes);
  const smaller = packed !== null && packed.length < bytes.length;
  return `${address}${PREFIX}${smaller ? 1 : 0}${toBase64Url(smaller ? packed : bytes)}`;
}

/** The run of a link, verified. Throws an error if there is anything wrong with it. */
export async function unpackLink(hash: string): Promise<Run> {
  if (hash.length > SHARE.readChars) throw new LinkError('The link is too long');
  const [, packed, text] = /^#run=([01])([A-Za-z0-9_-]+)$/.exec(hash) ?? [];
  if (!text) throw new LinkError('The link is damaged');
  const bytes = fromBase64Url(text);
  return read(packed === '1' ? await decompress(bytes) : bytes);
}

function write(run: Run): Uint8Array<ArrayBuffer> {
  const out = new ByteWriter();
  out.byte(FORMAT);
  out.number(run.simVersion);
  out.text(run.mapId);
  out.text(run.nick);
  for (const value of [run.timeTicks, run.kills, run.captureTicks]) out.number(value);
  out.byte(run.rounds.length);
  for (const round of run.rounds) out.block(round);
  const body = out.finish();
  const bytes = new Uint8Array(body.length + CHECKSUM_BYTES);
  bytes.set(body);
  new DataView(bytes.buffer).setUint32(body.length, checksum(body), true);
  return bytes;
}

function read(bytes: Uint8Array): Run {
  if (bytes.length > SHARE.unpackedBytes) throw new LinkError('The link holds too much');
  const end = bytes.length - CHECKSUM_BYTES;
  if (end < 1) throw new LinkError('The link ends too early');
  // The version comes first: another one may keep everything after it in another way.
  if (bytes[0] !== FORMAT) throw new LinkError(`Unknown link format ${bytes[0]}`);
  const body = bytes.subarray(0, end);
  const stored = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(end, true);
  if (stored !== checksum(body)) throw new LinkError('The link is damaged');

  const from = new ByteReader(body);
  from.byte();
  const simVersion = from.number();
  if (simVersion !== SIM.version) throw new LinkError(`The run was played with simulation version ${simVersion}`);
  const mapId = from.text();
  if (!MAPS.some((map) => map.id === mapId)) throw new LinkError('The link names an unknown level');
  const nick = from.text();
  if (!isValidNick(nick)) throw new LinkError('The link holds a name that nobody can type');
  const [timeTicks, kills, captureTicks] = [from.number(), from.number(), from.number()];
  const members = from.byte();
  if (members < 1 || members > SIM.maxMembers) throw new LinkError('The link has a wrong number of rounds');
  const rounds = Array.from({ length: members }, () => from.block());
  if (!from.atEnd) throw new LinkError('The link has extra data at the end');

  // It throws if the inputs give anything else than what the link claims, or no win.
  return verifyRun({
    id: 'friend',
    // The run is worth seeing, the name is not.
    nick: isBlockedNick(nick) ? DEFAULT_NICK : nick,
    won: true, members, timeTicks, kills, captureTicks, mapId, simVersion, createdAt: 0, source: 'player', rounds,
  });
}

/** Null in a browser that cannot do it. */
async function compress(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  try {
    return await readAll(new Blob([bytes]).stream().pipeThrough(new CompressionStream(PACKING)), Infinity);
  } catch {
    return null;
  }
}

function decompress(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  return readAll(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(PACKING)), SHARE.unpackedBytes);
}

/** Stops as soon as there is more than `most`, so that a small link cannot fill the memory. */
async function readAll(stream: ReadableStream<Uint8Array>, most: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > most) {
      // Nobody waits for the rest.
      reader.cancel().catch(() => {});
      throw new LinkError('The link holds too much');
    }
    parts.push(value);
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

function toBase64Url(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  try {
    return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  } catch {
    throw new LinkError('The link is damaged');
  }
}
