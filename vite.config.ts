import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
    resolve: {
        alias: {
            '@ts': fileURLToPath(new URL('./src/ts', import.meta.url)),
            '@styles': fileURLToPath(new URL('./src/styles', import.meta.url)),
        },
    },
    css: {
        preprocessorOptions: {
            scss: {
                // Allows `@use "tools/tools.mixins"` like in studio-voile
                loadPaths: [fileURLToPath(new URL('./src/styles', import.meta.url))],
            },
        },
    },
    server: {
        // API runs in `wrangler pages dev` (npm run dev:api)
        proxy: { '/api': 'http://localhost:8788' },
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
    },
});
