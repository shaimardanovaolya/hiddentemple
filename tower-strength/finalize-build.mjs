import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
fs.copyFileSync(path.join(root,'dist/index.html'),path.join(root,'index.html'));
console.log('Автономная игра: dist/index.html; копия для Play.cmd обновлена.');
