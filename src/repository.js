import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

export function inspectRepository(directory) {
  const cwd = resolve(directory);
  const git = (...args) =>
    execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', cwd, ...args], {
      encoding: 'utf8',
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }).trim();
  const root = git('rev-parse', '--show-toplevel');
  let head = null;
  try {
    head = git('rev-parse', '--verify', 'HEAD');
  } catch {}
  let branch = null;
  try {
    branch = git('symbolic-ref', '--short', 'HEAD');
  } catch {}
  const status = git('status', '--porcelain=v1', '--untracked-files=normal');
  return {
    observation: 'Git state observed locally; file contents were not inspected.',
    observedAt: new Date().toISOString(),
    root,
    head,
    branch,
    dirty: status.length > 0,
    status: status.slice(0, 16000),
    truncated: status.length > 16000,
  };
}
