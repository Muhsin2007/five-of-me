/** The bytes are not what they should be. */
export class LinkError extends Error {
  override name = 'LinkError';
}

/** Five groups of seven bits hold every number of a run. */
const MOST_GROUPS = 5;

/** Collects the bytes of a link. */
export class ByteWriter {
  private readonly bytes: number[] = [];

  byte(value: number): void {
    this.bytes.push(value);
  }

  /** A whole number that is not negative. */
  number(value: number): void {
    let rest = value;
    for (; rest >= 0x80; rest = Math.floor(rest / 0x80)) this.bytes.push((rest % 0x80) | 0x80);
    this.bytes.push(rest);
  }

  /** Bytes together with their length. */
  block(bytes: Uint8Array): void {
    this.number(bytes.length);
    for (const byte of bytes) this.bytes.push(byte);
  }

  text(text: string): void {
    this.block(new TextEncoder().encode(text));
  }

  finish(): Uint8Array<ArrayBuffer> {
    return Uint8Array.from(this.bytes);
  }
}

/** Reads bytes that anybody may have written. Whatever is missing or does not fit throws a LinkError. */
export class ByteReader {
  private at = 0;

  constructor(private readonly bytes: Uint8Array) {}

  get atEnd(): boolean {
    return this.at === this.bytes.length;
  }

  byte(): number {
    const byte = this.bytes[this.at];
    if (byte === undefined) throw new LinkError('The link ends too early');
    this.at += 1;
    return byte;
  }

  number(): number {
    let value = 0;
    let unit = 1;
    for (let i = 0; i < MOST_GROUPS; i++, unit *= 0x80) {
      const byte = this.byte();
      value += (byte & 0x7f) * unit;
      if (byte < 0x80) return value;
    }
    throw new LinkError('The link contains a number that is too large');
  }

  block(): Uint8Array {
    const length = this.number();
    if (length > this.bytes.length - this.at) throw new LinkError('The link ends too early');
    this.at += length;
    return this.bytes.slice(this.at - length, this.at);
  }

  text(): string {
    return new TextDecoder().decode(this.block());
  }
}
