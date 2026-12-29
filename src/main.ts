import './style.css';
import { initPlatform } from './platform/platform';

async function bootstrap(): Promise<void> {
    initPlatform();
    const gameModule = import('./game/config');
    // Загружаем обе части Jost до первой отрисовки надписей в canvas.
    try {
        await Promise.race([
            document.fonts.load('bold 18px Jost', 'ШОУ SHOW'),
            new Promise(resolve => setTimeout(resolve, 1000)),
        ]);
    } catch { /* При ошибке шрифта доступен системный sans-serif. */ }

    const { createGame } = await gameModule;
    const game = createGame('game');
    game.events.once('menu-ready', () => {
        const loader = document.getElementById('loader');
        if (loader) {
            loader.classList.add('hidden');
            setTimeout(() => loader.remove(), 300);
        }
    });
}

void bootstrap();

async function enterLandscapeFullscreen(): Promise<void> {
    try {
        if (!document.fullscreenElement && document.fullscreenEnabled) {
            await document.documentElement.requestFullscreen();
        }
    } catch { /* В iframe полноэкранный режим может быть запрещён. */ }

    try {
        const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> };
        await orientation?.lock?.('landscape');
    } catch { /* Пользователь может повернуть устройство вручную. */ }

    const hint = document.getElementById('rotate-hint');
    if (hint && window.innerHeight >= window.innerWidth) {
        hint.textContent = 'Если экран не повернулся, включите автоповорот и поверните телефон вручную.';
    }
}

document.getElementById('force-landscape-btn')?.addEventListener('click', enterLandscapeFullscreen);
