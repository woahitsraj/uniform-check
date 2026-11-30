import { execFileSync } from 'node:child_process';

if (process.platform === 'darwin') {
  const source = 'electron/speech-mac.swift';
  const binary = 'electron/speech-mac';
  const target = process.env.UNIFORM_TARGET_ARCH || process.arch;
  if (!['arm64', 'x64'].includes(target)) throw new Error('Mac target must be arm64 or x64.');
  const arch = target === 'arm64' ? 'arm64' : 'x86_64';
  execFileSync('swiftc', ['-O', '-target', `${arch}-apple-macosx14.0`, source, '-o', binary], { stdio: 'inherit' });
}
