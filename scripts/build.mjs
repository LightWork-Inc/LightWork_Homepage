import { copyFile, cp, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderHomePage, renderPortfolioPage } from './portfolio.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');

// Check the portfolio records first so a mistake stops the build before dist/ changes. Drafts stay out.
// The home page's recent records come from the same file.
let portfolio;
let home;
try {
  [portfolio, home] = await Promise.all([renderPortfolioPage(), renderHomePage()]);
} catch (error) {
  console.error(error.message);
  console.error('빌드를 중단했습니다. 위 내용을 고친 뒤 다시 실행해 주세요.');
  process.exit(1);
}

await mkdir(output, { recursive: true });
for (const file of ['styles.css', 'app.js', 'theme.js', 'portfolio.css', 'portfolio.js', 'CNAME', 'robots.txt', 'sitemap.xml', 'favicon.ico']) {
  await copyFile(path.join(root, file), path.join(output, file));
}
await writeFile(path.join(output, 'index.html'), home.html);
await writeFile(path.join(output, 'portfolio.html'), portfolio.html);
await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
const { published, drafts } = portfolio.stats;
console.log(`포트폴리오: 공개 기록 ${published}건${drafts ? `, 초안 ${drafts}건 제외` : ''}`);
for (const warning of portfolio.warnings) console.warn(`참고: ${warning}`);
if (!published) console.warn('참고: 공개된 기록이 없어 포트폴리오 페이지에 "아직 공개된 기록이 없습니다."가 표시됩니다.');
console.log('Build complete: dist/');
