// Копия на время сеанса защищает и от WebView, в котором чтение разрешено,
// а запись запрещена. null сохраняет факт удаления до перезагрузки.
const memory = new Map<string, string | null>();
type CloudWriter = (key: string, value: string) => void;
let cloudWriter: CloudWriter | null = null;

function writeLocal(key: string, value: string): void {
    memory.set(key, value);
    try { window.localStorage.setItem(key, value); } catch {}
}

export const storage = {
    getItem(key: string): string | null {
        if (memory.has(key)) return memory.get(key) ?? null;
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    },

    setItem(key: string, value: string): void {
        writeLocal(key, value);
        cloudWriter?.(key, value);
    },

    removeItem(key: string): void {
        memory.set(key, null);
        try {
            window.localStorage.removeItem(key);
        } catch { /* В памяти значение уже удалено. */ }
        cloudWriter?.(key, '');
    },

    setCloudWriter(writer: CloudWriter): void {
        cloudWriter = writer;
    },

    hydrateFromCloud(entries: Record<string, string>): void {
        for (const [key, cloudValue] of Object.entries(entries)) {
            if (!cloudValue) continue;
            const localValue = this.getItem(key);
            if (key === 'showman_best_applause') {
                const best = Math.max(parseInt(cloudValue, 10) || 0, parseInt(localValue ?? '0', 10) || 0);
                if (best > 0) writeLocal(key, best.toString());
                continue;
            }
            if (key === 'showman_meta_v1' && localValue) {
                try {
                    const cloudRuns = JSON.parse(cloudValue)?.runsCount ?? 0;
                    const localRuns = JSON.parse(localValue)?.runsCount ?? 0;
                    if (localRuns > cloudRuns) continue;
                } catch {}
            }
            writeLocal(key, cloudValue);
        }
    },
};
