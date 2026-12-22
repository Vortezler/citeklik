import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';
import { loadEnv } from 'vite';

export default defineConfig({
  vite: () => ({ plugins: [preact()] }),
  // e2e builds get their own folder so they can never be shipped by accident.
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}{{modeSuffix}}',
  zip: {
    excludeSources: ['.output/**', 'tests/**', 'screenshots/**'],
  },
  hooks: {
    // default_area is Firefox-only; Chrome would flag it as an unknown key.
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.browser !== 'firefox') delete (manifest.action as { default_area?: string } | undefined)?.default_area;
    },
    'build:before': (wxt) => {
      const env = loadEnv(wxt.config.mode, process.cwd(), 'WXT_');
      if (wxt.config.command === 'build' && !(env.WXT_CONTACT_EMAIL || process.env.WXT_CONTACT_EMAIL)) {
        wxt.logger.warn(
          'WXT_CONTACT_EMAIL is not set. The build works, but free-copy lookup stays off until the user enters an email in Settings.',
        );
      }
    },
  },
  manifest: ({ browser, mode }) => ({
    name: 'CiteKlik',
    description: 'One click on a journal article copies a finished citation.',
    permissions: ['activeTab', 'scripting', 'storage', 'clipboardWrite'],
    ...(mode === 'e2e' ? { host_permissions: ['http://127.0.0.1/*'] } : {}),
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'citeklik@citeklik.app',
              strict_min_version: '140.0',
              data_collection_permissions: { required: ['browsingActivity'] },
            },
          },
        }
      : {}),
  }),
});
