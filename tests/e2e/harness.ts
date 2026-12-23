import { MAPS } from '../../src/maps';
import { ALL_KINDS, digestRuns, type RunDigest } from '../helpers';

declare global {
  interface Window {
    /** Set once every seeded run has been played in this browser. */
    __digests?: RunDigest[];
  }
}

window.__digests = digestRuns([...MAPS, ALL_KINDS]);
