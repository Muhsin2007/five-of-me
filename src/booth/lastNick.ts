import { isBlockedNick, isValidNick } from '../board/nick';

const KEY = 'five-of-me.nick';

/** The nick that was saved last on this device, or '' if there is none. */
export function loadLastNick(): string {
  try {
    const nick = localStorage.getItem(KEY) ?? '';
    // Anybody can write into the storage of their own browser.
    return isValidNick(nick) && !isBlockedNick(nick) ? nick : '';
  } catch {
    return '';
  }
}

/** Without storage the next run simply starts with an empty field. */
export function saveLastNick(nick: string): void {
  try {
    localStorage.setItem(KEY, nick);
  } catch {
    // Nothing is lost that the player could not type again.
  }
}

/** For the next visitor of a booth. */
export function forgetLastNick(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // What could not be stored does not have to be removed.
  }
}
