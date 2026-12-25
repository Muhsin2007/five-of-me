import type { Run } from '../board/types';
import { isRunLink, unpackLink } from './link';

/** The run of a friend, or null if the link could not be used. */
type Invitation = Promise<Run | null>;

let waiting: Invitation | null = null;

/** Reads the link that the page was opened with, and takes it out of the address. */
export function receiveInvitation(): void {
  const { hash, pathname, search } = location;
  if (isRunLink(hash)) {
    history.replaceState(null, '', pathname + search);
    waiting = unpackLink(hash).catch((error: unknown) => {
      console.warn('The link cannot be used.', error);
      return null;
    });
  }
  // Another link, opened in the same tab, changes only this part of the address.
  addEventListener('hashchange', () => {
    if (isRunLink(location.hash)) location.reload();
  });
}

/** Null if the page was opened without a link, or somebody has already asked. */
export function takeInvitation(): Invitation | null {
  const invitation = waiting;
  waiting = null;
  return invitation;
}

export function hasInvitation(): boolean {
  return waiting !== null;
}
