import { storage } from '../../utils/storage';

const MUTE_KEY = 'showman_muted';

export class AudioSystem {
    private static ctx: AudioContext | null = null;
    private static warmedUp = false;
    private static output: GainNode | null = null;
    private static suspended = false;
    private static muted = storage.getItem(MUTE_KEY) === '1';

    static get isMuted(): boolean {
        return this.muted;
    }

    static syncMutedFromStorage(): void {
        this.muted = storage.getItem(MUTE_KEY) === '1';
        if (this.output && this.ctx) {
            this.output.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.005);
        }
    }
    static toggleMute(): void {
        this.muted = !this.muted;
        storage.setItem(MUTE_KEY, this.muted ? '1' : '0');
        if (!this.muted && !this.suspended) this.warmup();
        if (this.output && this.ctx) {
            this.output.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.005);
        }
    }

    private static getCtx(): AudioContext {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            this.output = this.ctx.createGain();
            this.output.gain.value = this.muted ? 0 : 1;
            this.output.connect(this.ctx.destination);
        }
        if (!this.suspended && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    static warmup(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            if (this.warmedUp) return;
            this.warmedUp = true;

            const buffer = ctx.createBuffer(1, 1, 22050);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            src.onended = () => src.disconnect();
            src.start(0);
        } catch {}
    }

    static suspend(): void {
        this.suspended = true;
        this.ctx?.suspend().catch(() => {});
    }

    static resume(): void {
        this.suspended = false;
        this.ctx?.resume().catch(() => {});
    }

    static kick(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.setValueAtTime(140, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(35, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.25, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
            osc.connect(gain);
            gain.connect(this.output!);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
            osc.start();
            osc.stop(ctx.currentTime + 0.12);
        } catch {}
    }

    static tambourine(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(850, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(this.output!);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
            osc.start();
            osc.stop(ctx.currentTime + 0.08);
        } catch {}
    }

    static perfectChime(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            [587.33, 880.0, 1174.66].forEach((f, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, ctx.currentTime + i * 0.04);
                gain.gain.setValueAtTime(0.11 / (1 + i * 0.4), ctx.currentTime + i * 0.04);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
                osc.connect(gain);
                gain.connect(this.output!);
                osc.onended = () => { osc.disconnect(); gain.disconnect(); };
                osc.start(ctx.currentTime + i * 0.04);
                osc.stop(ctx.currentTime + 0.3);
            });
        } catch {}
    }

    static spotlightChime(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            [659.25, 987.77, 1318.51].forEach((f, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(f, ctx.currentTime + i * 0.045);
                gain.gain.setValueAtTime(0.11 / (1 + i * 0.4), ctx.currentTime + i * 0.045);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
                osc.connect(gain);
                gain.connect(this.output!);
                osc.onended = () => { osc.disconnect(); gain.disconnect(); };
                osc.start(ctx.currentTime + i * 0.045);
                osc.stop(ctx.currentTime + 0.35);
            });
        } catch {}
    }

    static damageSound(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(160, ctx.currentTime);
            osc.frequency.linearRampToValueAtTime(55, ctx.currentTime + 0.25);
            gain.gain.setValueAtTime(0.25, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
            osc.connect(gain);
            gain.connect(this.output!);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
        } catch {}
    }

    static bonusChime(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.05);
                gain.gain.setValueAtTime(0.12 / (1 + i * 0.4), ctx.currentTime + i * 0.05);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.05 + 0.25);
                osc.connect(gain);
                gain.connect(this.output!);
                osc.onended = () => { osc.disconnect(); gain.disconnect(); };
                osc.start(ctx.currentTime + i * 0.05);
                osc.stop(ctx.currentTime + i * 0.05 + 0.25);
            });
        } catch {}
    }

    static slowMoSound(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(320, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.45);
            gain.gain.setValueAtTime(0.28, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
            osc.connect(gain);
            gain.connect(this.output!);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
            osc.start();
            osc.stop(ctx.currentTime + 0.45);
        } catch {}
    }

    static shockwaveSound(): void {
        if (this.suspended || this.muted) return;
        try {
            const ctx = this.getCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(180, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.3);
            gain.gain.setValueAtTime(0.35, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(this.output!);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
        } catch {}
    }
}