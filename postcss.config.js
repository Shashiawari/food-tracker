import { fileURLToPath } from 'node:url';

// Resolve the Tailwind config next to this file so styles build no matter which folder Vite is started from.
export default {
  plugins: {
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.js', import.meta.url)) },
    autoprefixer: {},
  },
};
