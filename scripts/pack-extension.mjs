import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const rootDir = process.cwd();
const extDir = path.join(rootDir, 'extension');
const outDir = path.join(rootDir, 'downloads');
const outFile = path.join(outDir, 'chudblock-extension.zip');

function addDirToZip(zipFolder, currentDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    if (entry.name === '.DS_Store') continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      addDirToZip(zipFolder.folder(entry.name), fullPath);
    } else if (entry.isFile()) {
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
}

async function main() {
  if (!fs.existsSync(path.join(extDir, 'manifest.json'))) {
    throw new Error('extension/manifest.json not found');
  }

  const manifest = JSON.parse(
    fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8')
  );
  fs.mkdirSync(path.join(rootDir, 'public'), { recursive: true });
  fs.copyFileSync(
    path.join(extDir, 'rules.json'),
    path.join(rootDir, 'public', 'rules.json')
  );
  const zip = new JSZip();
  const rootFolder = zip.folder('chudblock-extension');
  addDirToZip(rootFolder, extDir);

  fs.mkdirSync(outDir, { recursive: true });
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.writeFileSync(outFile, buffer);
  console.log(
    `Packed ChudBlock v${manifest.version} -> ${path.relative(rootDir, outFile)} (${(buffer.length / 1024).toFixed(1)} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
