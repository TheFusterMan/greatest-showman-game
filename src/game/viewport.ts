import Phaser from 'phaser';

// Все координаты сцены, включая HUD и ввод, измеряются в единицах арены.
export const ARENA = { width: 1024, height: 576 } as const;
const MAX_RENDER_WIDTH = 3840;
const MAX_TOUCH_DPR = 2;

export function renderSize(parent: HTMLElement) {
    const dpr = window.devicePixelRatio || 1;
    const density = window.matchMedia('(pointer: coarse)').matches ? Math.min(dpr, MAX_TOUCH_DPR) : dpr;
    const fit = Math.min(parent.clientWidth / ARENA.width, parent.clientHeight / ARENA.height);
    const scale = Math.min(fit * density, MAX_RENDER_WIDTH / ARENA.width);
    return {
        width: Math.max(1, Math.round(ARENA.width * scale)),
        height: Math.max(1, Math.round(ARENA.height * scale)),
    };
}

export function watchRenderSize(game: Phaser.Game, parent: HTMLElement): void {
    // FIT подгоняет CSS сразу. Буфер и текст обновляем после серии resize-событий.
    let timer = 0;
    const scheduleResize = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
            if (!parent.clientWidth || !parent.clientHeight) return;
            const { width, height } = renderSize(parent);
            if (game.scale.width !== width || game.scale.height !== height) {
                game.scale.setGameSize(width, height);
            }
        }, 100);
    };

    const observer = new ResizeObserver(scheduleResize);
    observer.observe(parent);
    const densityQuery = () => window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    let density = densityQuery();
    const onDensityChange = () => {
        density = densityQuery();
        density.addEventListener('change', onDensityChange, { once: true });
        scheduleResize();
    };
    density.addEventListener('change', onDensityChange, { once: true });
    game.events.once(Phaser.Core.Events.DESTROY, () => {
        observer.disconnect();
        density.removeEventListener('change', onDensityChange);
        window.clearTimeout(timer);
    });
}

export function setupArenaCamera(scene: Phaser.Scene): void {
    let textResolution = 1;
    const sharpen = (obj: Phaser.GameObjects.GameObject) => {
        if (obj instanceof Phaser.GameObjects.Text && obj.style.resolution !== textResolution) {
            obj.setResolution(textResolution);
        } else if (obj instanceof Phaser.GameObjects.Container) {
            obj.list.forEach(sharpen);
        }
    };

    const resize = () => {
        const zoomX = scene.scale.width / ARENA.width;
        const zoomY = scene.scale.height / ARENA.height;
        scene.cameras.main.setSize(scene.scale.width, scene.scale.height)
            .setZoom(zoomX, zoomY).centerOn(ARENA.width / 2, ARENA.height / 2);
        const next = Math.ceil(Math.max(zoomX, zoomY));
        if (next !== textResolution) {
            textResolution = next;
            scene.children.list.forEach(sharpen);
        }
    };

    resize();
    scene.scale.on(Phaser.Scale.Events.RESIZE, resize);
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, sharpen);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        scene.scale.off(Phaser.Scale.Events.RESIZE, resize);
        scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, sharpen);
    });
}

export function shakeArena(scene: Phaser.Scene, duration: number, intensity: number): void {
    const camera = scene.cameras.main;
    // Phaser включает zoom в смещение Shake, затем применяет zoom матрицы камеры.
    camera.shake(duration, intensity / (camera.zoom * camera.zoom));
}
