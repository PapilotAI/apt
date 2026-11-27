import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const repoRoot = path.resolve(process.argv[2] || '.');
const gpgHomedir = process.env.APT_GNUPGHOME;
const expectedFingerprint = process.env.APT_GPG_FINGERPRINT;

if (!gpgHomedir || !expectedFingerprint) {
  throw new Error('Set APT_GNUPGHOME and APT_GPG_FINGERPRINT before building signed APT metadata.');
}

const metadataPath = path.join(repoRoot, 'metadata', 'packages.json');
const entries = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
if (!Array.isArray(entries) || entries.length === 0) {
  throw new Error('metadata/packages.json must contain at least one package entry.');
}

const compareSemver = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
};

entries.sort((a, b) => compareSemver(a.version, b.version));

const stanzas = entries.map((entry) => {
  const baseControl = entry.control.trimEnd();
  return [
    baseControl,
    `Filename: ${entry.filename}`,
    `Size: ${entry.size}`,
    `MD5sum: ${entry.md5}`,
    `SHA1: ${entry.sha1}`,
    `SHA256: ${entry.sha256}`,
    `SHA512: ${entry.sha512}`,
  ].join('\n');
});

const packagesText = stanzas.join('\n\n') + '\n';
const packagesBuf = Buffer.from(packagesText, 'utf8');
const packagesGzBuf = zlib.gzipSync(packagesBuf, { level: 9, mtime: 0 });

const distDir = path.join(repoRoot, 'dists', 'stable');
const binDir = path.join(distDir, 'main', 'binary-amd64');
const byHashDir = path.join(binDir, 'by-hash', 'SHA256');
fs.mkdirSync(byHashDir, { recursive: true });

const hashOf = (algo, buf) => createHash(algo).update(buf).digest('hex');

fs.writeFileSync(path.join(binDir, 'Packages'), packagesBuf);
fs.writeFileSync(path.join(binDir, 'Packages.gz'), packagesGzBuf);
fs.writeFileSync(path.join(byHashDir, hashOf('sha256', packagesBuf)), packagesBuf);
fs.writeFileSync(path.join(byHashDir, hashOf('sha256', packagesGzBuf)), packagesGzBuf);

const files = [
  { rel: 'main/binary-amd64/Packages', buf: packagesBuf },
  { rel: 'main/binary-amd64/Packages.gz', buf: packagesGzBuf },
];

const formatHashes = (algo) =>
  files.map((f) => ` ${hashOf(algo, f.buf)} ${String(f.buf.length).padStart(16)} ${f.rel}`).join('\n');

const utcDate = new Date().toUTCString().replace('GMT', 'UTC');
const releaseText = [
  'Origin: Papilot',
  'Label: Papilot',
  'Suite: stable',
  'Codename: stable',
  'Architectures: amd64',
  'Components: main',
  'Acquire-By-Hash: yes',
  `Date: ${utcDate}`,
  'MD5Sum:',
  formatHashes('md5'),
  'SHA1:',
  formatHashes('sha1'),
  'SHA256:',
  formatHashes('sha256'),
  'SHA512:',
  formatHashes('sha512'),
  '',
].join('\n');

const releasePath = path.join(distDir, 'Release');
const releaseGpgPath = path.join(distDir, 'Release.gpg');
const inReleasePath = path.join(distDir, 'InRelease');
fs.writeFileSync(releasePath, releaseText);

const fprList = execFileSync('gpg', ['--homedir', gpgHomedir, '--batch', '--with-colons', '--list-secret-keys'], { encoding: 'utf8' });
const actualFpr = fprList.split('\n').find((line) => line.startsWith('fpr:'))?.split(':')[9];
if (actualFpr !== expectedFingerprint) {
  throw new Error(`GPG key fingerprint mismatch: expected ${expectedFingerprint}, got ${actualFpr}`);
}

const commonGpg = ['--homedir', gpgHomedir, '--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase', '', '--digest-algo', 'SHA256', '-u', expectedFingerprint];
execFileSync('gpg', [...commonGpg, '--detach-sign', '--armor', '-o', releaseGpgPath, releasePath]);
execFileSync('gpg', [...commonGpg, '--clearsign', '-o', inReleasePath, releasePath]);
console.log(`Built and signed APT metadata for ${entries.length} release(s); latest=${entries.at(-1).version}`);
