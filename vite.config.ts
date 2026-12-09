/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// Every VITE_ variable is copied into the JavaScript that visitors download.
// A Supabase secret key (or the legacy service_role key) there would give
// anyone full access to the database, so refuse to build with one.
const refuseSecretKey = (mode: string) => {
  const key = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
  const legacyRole = (() => {
    try {
      return JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role as string | undefined;
    } catch {
      return undefined;
    }
  })();
  if (key.startsWith('sb_secret_') || legacyRole === 'service_role') {
    throw new Error(
      'VITE_SUPABASE_PUBLISHABLE_KEY holds a Supabase SECRET key. It would be published in the site. ' +
        'Use the publishable key (sb_publishable_...) from Project Settings, API Keys, and rotate the secret key.',
    );
  }
};

export default defineConfig(({ mode }) => {
  refuseSecretKey(mode);
  return {
    plugins: [react()],
    test: {
      include: ['src/**/*.test.ts'],
    },
  };
});
