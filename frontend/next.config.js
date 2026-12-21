const createNextIntlPlugin = require('next-intl/plugin');
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
module.exports = withNextIntl({
  // `npm run build:check` sets DIST_DIR so a production build can be verified without
  // overwriting the running dev server's .next — doing so breaks it with
  // "Cannot find module './vendor-chunks/...'" until the cache is cleared.
  distDir: process.env.DIST_DIR || '.next',
});
