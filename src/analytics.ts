import { platform } from './platform/platform';
import { GAME_CONFIG, GAME_VERSION } from './game/logic/rules';

type Params = Record<string, string | number | boolean>;
type Metrika = (id: number, method: 'reachGoal', goal: string, params: Params) => void;

const COUNTER_ID = 114793212;

export function safeUUID(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const SESSION_ID = safeUUID();
const DEVICE_TYPE: 'mobile' | 'desktop' =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent))
        ? 'mobile'
        : 'desktop';

let sessionRunCount = 0;

export function nextRunNumber(): number {
    sessionRunCount++;
    return sessionRunCount;
}

export function track(event: string, params: Params = {}): void {
    if (platform === 'sber') return;

    const data: Params = {
    ...params,
    game_version: GAME_VERSION,
    session_id: SESSION_ID,
    device: DEVICE_TYPE,
    platform: platform,
}   ;

    if (GAME_CONFIG.DEBUG) {
        console.log('[analytics]', event, data);
    }

    const ym = (window as Window & { ym?: Metrika }).ym;
    if (typeof ym === 'function') {
        try {
            ym(COUNTER_ID, 'reachGoal', event, data);
        } catch (error) {
            console.warn('Analytics error', error);
        }
    }
}