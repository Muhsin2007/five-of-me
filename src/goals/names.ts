import { DEFAULT_NICK } from '../board/nick';
import { seconds } from '../board/text';
import type { Run } from '../board/types';
import { GOALS } from '../config';
import { getMap } from '../maps';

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

/** "KAI won Shield Wall with 3 of me in 8.42 s": what the friend reads who opens the link. */
export function describeWin({ nick, mapId, members, timeTicks }: Pick<Run, 'nick' | 'mapId' | 'members' | 'timeTicks'>): string {
  return `${capitalised(friendName(nick))} won ${getMap(mapId).name} with ${members} of me in ${seconds(timeTicks)}`;
}
