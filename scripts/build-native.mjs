import { execFileSync } from 'node:child_process';

if (process.platform === 'darwin') {
  const source = 'electron/speech-mac.swift';
  const binary = 'electron/speech-mac';
  const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
  execFileSync('swiftc', ['-O', '-target', `${arch}-apple-macosx14.0`, source, '-o', binary], { stdio: 'inherit' });
}
