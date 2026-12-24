import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.eval.ts'], testTimeout: 180_000, reporters: ['verbose'], silent: false },
});
