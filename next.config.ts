import type { NextConfig } from 'next';
const config: NextConfig = { outputFileTracingRoot: process.cwd(), distDir: process.env.DEAL_MEADOW_BUILD_DIR || '.next' };
export default config;
