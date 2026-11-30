import { execFileSync } from 'node:child_process';
import path from 'node:path';

try {
  if (process.platform !== 'darwin') throw new Error('Signed Mac releases must be built on macOS.');
  const arch = process.argv[2] || process.arch;
  if (!['arm64', 'x64'].includes(arch)) throw new Error('Mac target must be arm64 or x64.');
  const output = path.resolve('release-signed', arch);
  if (process.env.CSC_IDENTITY_AUTO_DISCOVERY === 'false') throw new Error('Code signing is disabled by CSC_IDENTITY_AUTO_DISCOVERY.');
  const identities = execFileSync('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' });
  const certificates = [...identities.matchAll(/"(Developer ID Application: [^"]+)"/g)].map((m) => m[1]);
  const selected = process.env.CSC_NAME;
  if (!certificates.length) throw new Error('Install the Developer ID Application certificate and its private key first.');
  if (selected && !certificates.some((name) => name.includes(selected))) throw new Error('CSC_NAME does not match an installed Developer ID Application certificate.');
  if (!selected && certificates.length !== 1) throw new Error('Several Developer ID certificates are installed. Set CSC_NAME to choose the signer.');

  const profile = process.env.APPLE_KEYCHAIN_PROFILE || 'uniform-check-notary';
  const keychain = process.env.APPLE_KEYCHAIN;
  const historyArgs = ['notarytool', 'history', '--keychain-profile', profile];
  if (keychain) historyArgs.push('--keychain', keychain);
  try { execFileSync('/usr/bin/xcrun', historyArgs, { stdio: 'pipe' }); }
  catch { throw new Error(`Notarization profile "${profile}" is unavailable. Store notarization credentials in Keychain first.`); }

  const signer = (selected || certificates[0]).replace(/^Developer ID Application:\s*/, '');
  const env = { ...process.env, UNIFORM_TARGET_ARCH: arch, CSC_NAME: signer, APPLE_KEYCHAIN_PROFILE: profile };
  for (const key of ['APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER']) delete env[key];
  execFileSync('npm', ['run', 'build'], { stdio: 'inherit', env });
  execFileSync(process.execPath, ['node_modules/electron-builder/cli.js', '--mac', 'dmg', 'zip', `--${arch}`, '--publish', 'never', '--config', 'electron-builder.signed.cjs', `-c.directories.output=${output}`], {
    stdio: 'inherit',
    env
  });
  const app = path.join(output, arch === 'arm64' ? 'mac-arm64' : 'mac', 'Uniform Check.app');
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  execFileSync('/usr/bin/xcrun', ['stapler', 'validate', app], { stdio: 'inherit' });
  execFileSync('/usr/sbin/spctl', ['--assess', '--type', 'execute', '--verbose=2', app], { stdio: 'inherit' });
  console.log(`Signed, notarized, stapled, and verified. Installers are in ${output}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
