import { DEFAULT_NICK } from '../board/nick';
import type { Run } from '../board/types';
import { GOALS } from '../config';

/** A nick may have any length. Inside a sentence it must not push the rest off the screen. */
export function shortNick(nick: string): string {
  return nick.length <= GOALS.nickChars ? nick : `${nick.slice(0, GOALS.nickChars)}...`;
}

/** Who a run belongs to, in the middle of a sentence. */
export function whose({ id, nick }: Pick<Run, 'id' | 'nick'>, ownId?: string): string {
  if (id === ownId) return 'your best';
  return nick === DEFAULT_NICK ? 'an earlier run' : shortNick(nick);
}

/** The sender of a link. Without a name it is simply a friend. */
export function friendName(nick: string): string {
  return nick === DEFAULT_NICK ? 'your friend' : shortNick(nick);
}

export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
