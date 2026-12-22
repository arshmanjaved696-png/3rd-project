import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const output = join(root, 'public');
const files = [
  'index.html', 'admin.html', 'payment.html', 'start-project.html',
  'admin.js', 'payment.js', 'project.js', 'project.css', 'site.css', 'site.js',
];
mkdirSync(output, { recursive: true });
for (const file of files) copyFileSync(join(root, file), join(output, file));
