// Копия на время сеанса защищает и от WebView, в котором чтение разрешено,
// а запись запрещена. null сохраняет факт удаления до перезагрузки.
const memory = new Map<string, string | null>();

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
        memory.set(key, value);
        try {
            window.localStorage.setItem(key, value);
        } catch { /* Изменение уже сохранено в памяти. */ }
    },

    removeItem(key: string): void {
        memory.set(key, null);
        try {
            window.localStorage.removeItem(key);
        } catch { /* В памяти значение уже удалено. */ }
    },
};
