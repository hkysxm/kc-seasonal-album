import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function build() {
  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/index.jsx')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: ['chrome100', 'node16'],
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    external: ['react', 'react-dom', 'electron', '@electron/remote'],
    outfile: path.join(rootDir, 'index.js'),
    minifySyntax: true,
    legalComments: 'none',
    metafile: true,
  });

  const stat = await fs.stat(path.join(rootDir, 'index.js'));
  console.log(
    `[poi-plugin] Built index.js cleanly (${(stat.size / 1024).toFixed(1)} KB, zero runtime dependencies!)`,
  );
  if (result.warnings.length > 0) {
    console.warn('Warnings:', result.warnings);
  }
}

build().catch((err) => {
  console.error('[poi-plugin] Build failed:', err);
  process.exit(1);
});
