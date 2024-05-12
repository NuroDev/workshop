import { atom } from 'nanostores';

import type { LanyardData } from '~/types/lanyard';

export const status = atom<LanyardData | null>(null);
