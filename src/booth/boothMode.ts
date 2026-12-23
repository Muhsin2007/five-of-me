const KEY = 'five-of-me.booth-mode';

/** While it is on, every new visitor starts the Challenge from the first level. Off by default. */
export function isBoothMode(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

/** Returns false if the choice could not be kept. */
export function setBoothMode(on: boolean): boolean {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
    return true;
  } catch {
    return false;
  }
}
