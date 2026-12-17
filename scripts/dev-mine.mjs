/**
 * `npm run dev:mine`: my own Ovaro on this computer – with data that stays, unlike the demo of `npm run dev`. One
 * command starts its database (Docker, a volume of its own), the Ovaro server and the app, signed in as the Git user.
 * Every plugin of the repository is there (src/plugins/mine.ts). Everything listens on this computer only.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';

const DB_PORT = '54329';
const SERVER_PORT = '8788';
const APP_PORT = '5291';

const database = spawnSync('docker', ['compose', '-p', 'ovaro-mine', '-f', 'compose.dev.yaml', 'up', '-d', '--wait'], {
  stdio: 'inherit',
  env: { ...process.env, OVARO_DB_PORT: DB_PORT },
});
if (database.status !== 0) {
  console.error('\n  The database did not start. Is Docker running?');
  process.exit(1);
}

const git = (key, otherwise) => {
  try {
    return execFileSync('git', ['config', key], { encoding: 'utf8' }).trim() || otherwise;
  } catch {
    return otherwise;
  }
};
const env = {
  ...process.env,
  DATABASE_URL: `postgres://ovaro:ovaro@127.0.0.1:${DB_PORT}/ovaro`,
  OVARO_HOST: '127.0.0.1',
  OVARO_PORT: SERVER_PORT,
  OVARO_PUBLIC_URL: `http://localhost:${APP_PORT}`,
  OVARO_FILES_DIR: 'files-mine',
  OVARO_DEV_LOGIN: '1',
  OVARO_DEV_USER: `${git('user.name', 'Me')} <${git('user.email', 'me@ovaro.test')}>`,
  OVARO_SERVER_URL: `http://127.0.0.1:${SERVER_PORT}`,
};
const children = [
  ['server/main.ts'],
  // the demo (`npm run dev`) may run at the same time
  ['node_modules/vite/bin/vite.js', '--mode', 'mine', '--port', APP_PORT, '--strictPort', '--bypass-lock'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit', env }));
const stop = (code) => {
  children.forEach((child) => child.kill());
  process.exit(code);
};
children.forEach((child) => child.on('exit', (code) => stop(code ?? 0)));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
