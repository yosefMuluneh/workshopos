import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { argv, env, loadEnvFile } from 'node:process';

const require = createRequire(import.meta.url);
const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = resolve(appDirectory, '../..');
const envPath = resolve(workspaceRoot, '.env');

const command = argv[2];

env.NODE_ENV = command === 'build' || command === 'start' ? 'production' : 'development';

if (existsSync(envPath)) {
  loadEnvFile(envPath);
}

const nextBin = require.resolve('../node_modules/next/dist/bin/next');

argv[1] = nextBin;
require(nextBin);
