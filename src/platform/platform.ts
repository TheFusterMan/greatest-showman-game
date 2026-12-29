import { storage } from '../utils/storage';
import { AudioSystem } from '../game/audio/AudioSystem';

export const platform = import.meta.env.VITE_PLATFORM as 'web' | 'vk' | 'sber';
const CLOUD_KEYS = ['showman_meta_v1', 'showman_best_applause', 'showman_tutorial_done', 'showman_muted'];
export const isWeb = platform === 'web';
// Верхний правый угол в мобильных клиентах занят системным меню и кнопкой закрытия.
const isMobileHost = !isWeb && /[?&]vk_platform=mobile_/.test(window.location.search);
export const hudRightInset = isMobileHost ? 140 : 0;

const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
const pauseListeners = new Set<() => void>();
let hiddenByHost = false;

export function isViewHidden(): boolean {
    return hiddenByHost || document.hidden || portrait.matches;
}

export function onPauseRequest(listener: () => void): () => void {
    pauseListeners.add(listener);
    if (isViewHidden()) listener();
    return () => pauseListeners.delete(listener);
}

function pause(): void {
    AudioSystem.suspend();
    pauseListeners.forEach(listener => listener());
}

function syncVisibility(): void {
    if (isViewHidden()) pause();
    else AudioSystem.resume(); // Забег продолжает только сам игрок.
}

async function initVk(): Promise<void> {
    const { default: bridge } = await import('@vkontakte/vk-bridge');
    bridge.subscribe(({ detail }) => {
        if (!detail) return;
        if (detail.type === 'VKWebAppViewHide' || detail.type === 'VKWebAppViewRestore') {
            hiddenByHost = detail.type === 'VKWebAppViewHide';
            syncVisibility();
        }
        if (detail.type === 'VKWebAppUpdateConfig' || detail.type === 'VKWebAppUpdateInsets') {
            const data = detail.data;
            if (!data || typeof data !== 'object' || !('insets' in data) || !data.insets) return;
            for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
                const px = data.insets[edge];
                if (Number.isFinite(px) && px >= 0) {
                    document.documentElement.style.setProperty(`--vk-${edge}`, `${px}px`);
                }
            }
        }
    });
    if (!bridge.isEmbedded()) {
        void bridge.send('VKWebAppInit').catch(() => {});
        return;
    }
    await bridge.send('VKWebAppInit');
    try {
        const res = await bridge.send('VKWebAppStorageGet', { keys: CLOUD_KEYS });
        if (res?.keys) {
            const cloudEntries: Record<string, string> = {};
            for (const item of res.keys) {
                if (item.value) cloudEntries[item.key] = item.value;
            }
            storage.hydrateFromCloud(cloudEntries);
            AudioSystem.syncMutedFromStorage();
            storage.setCloudWriter((key, value) => {
                void bridge.send('VKWebAppStorageSet', { key, value }).catch(() => {});
            });
        }
    } catch { /* В Одноклассниках VKStorage может не поддерживаться — остаётся localStorage. */ }
}

export function initPlatform(): Promise<void> {
    const ready = platform === 'vk'
        ? initVk().catch(error => console.warn('VK Bridge: не удалось выполнить инициализацию', error))
        : Promise.resolve();
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('blur', pause);
    window.addEventListener('focus', syncVisibility);
    portrait.addEventListener('change', syncVisibility);
    syncVisibility();
    return ready;
}
