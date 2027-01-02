// Writes the music beside the game, so play never stalls while it is made.
import { song } from './music.js';

const { calm, tense, jobs } = song();
for (const job of jobs) job();
postMessage({ calm, tense }, [...calm, ...tense].map(d => d.buffer));
