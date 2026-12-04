import './style.css';
import { createGame } from './game/config';

async function bootstrap() {
    // Ждём загрузку шрифта Jost (но не дольше 1 секунды, если вдруг плохой интернет)
    try {
        await Promise.race([
            document.fonts.ready,
            new Promise((resolve) => setTimeout(resolve, 1000)),
        ]);
    } catch {}

    const game = createGame('game');
    game.events.once('menu-ready', () => {
        const loader = document.getElementById('loader');
        if (loader) {
            loader.classList.add('hidden');
            setTimeout(() => loader.remove(), 300);
        }
    });
}

bootstrap();

async function enterLandscapeFullscreen(): Promise<void> {
    try {
        const el = document.documentElement;
        if (!document.fullscreenElement && el.requestFullscreen) {
            await el.requestFullscreen();
        }
    } catch {
        // Игнорируем на браузерах без поддержки Fullscreen API (например, iOS Safari)
    }

    try {
        await (screen.orientation as any)?.lock?.('landscape');
    } catch {
        // Игнорируем, если браузер не позволяет заблокировать ориентацию
    }
}

document.getElementById('force-landscape-btn')?.addEventListener('click', () => {
    enterLandscapeFullscreen();
});

window.addEventListener('resize', () => {
    const isPortraitMobile =
        window.innerHeight > window.innerWidth &&
        window.matchMedia?.('(pointer: coarse)').matches;

    if (isPortraitMobile) {
        window.dispatchEvent(new Event('blur'));
    }
});
