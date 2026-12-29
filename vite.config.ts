import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Скрипты с --mode имеют приоритет над локальным .env, в том числе при deploy.
  const platforms = ['web', 'vk', 'sber'];
  const platform = platforms.includes(mode) ? mode : loadEnv(mode, '.').VITE_PLATFORM ?? 'web';
  if (!platforms.includes(platform)) throw new Error(`Неизвестная VITE_PLATFORM: ${platform}`);

  return {
    base: './',
    server: { host: true },
    define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify(platform) },
    plugins: [{
      name: 'web-only-html',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          // Удаляем и скрипт, и пиксель noscript до обработки ссылок в Vite.
          return platform !== 'sber' ? html : html.replace(/<!-- web-only -->[\s\S]*?<!-- \/web-only -->/g, '');
        },
      },
    }],
  };
});
