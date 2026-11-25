// Portfolio records: content/portfolio.json is the only file to edit. This module checks it, sorts
// records newest first, fills the <!-- portfolio:... --> markers in portfolio.html and the recent-records
// block (<!--RSTAT-->, <!--RECENT-->) of index.html.
// The dev server renders on every request with drafts; npm run build writes static HTML without drafts.
// Run directly (npm run check:portfolio [file]) to check the records without building.
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const project = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
export const portfolioDataFile = path.join(project, 'content', 'portfolio.json');
const templateFile = path.join(project, 'portfolio.html');
const homeFile = path.join(project, 'index.html');

const topKeys = ['$schema', '$comment', 'categories', 'records'];
const recordKeys = ['date', 'category', 'title', 'org', 'note', 'link', 'linkLabel', 'icon', 'photos', 'draft'];
const photoKeys = ['src', 'alt', 'caption'];
const maxPhotos = 12;
const largePhotoBytes = 1024 * 1024;
const textLabels = { org: '주최·기관(org)', note: '비고(note)', linkLabel: '링크 문구(linkLabel)' };
const datePattern = /^(\d{4})\.(\d{2})(?:\.(\d{2}))?$/;
// Site links are relative (./) like the rest of the site, so pages also work below a sub-path.
const linkPattern = /^(?:https?:\/\/\S+|\.\/\S*)$/;
const iconPattern = /^assets\/[A-Za-z0-9_./-]+\.(?:png|svg|jpe?g|webp)$/;
const photoPattern = /^assets\/[A-Za-z0-9_./-]+\.(?:jpe?g|png|webp)$/;
const isAssetPath = (value, pattern) => typeof value === 'string' && pattern.test(value) && !value.split('/').includes('..');

const projectPath = (file) => path.relative(project, file).replaceAll('\\', '/');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
// "2025.11" sorts after every "2025.11.DD" of the same month.
const sortKey = (date) => (date.length === 7 ? `${date}.00` : date);

export class PortfolioError extends Error {
  constructor(file, problems) {
    super(`${projectPath(file)}에서 확인이 필요한 내용 ${problems.length}건\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    this.name = 'PortfolioError';
    this.file = projectPath(file);
    this.problems = problems;
  }
}

function parseJson(text, file) {
  const source = text.replace(/^﻿/, '');
  try {
    return JSON.parse(source);
  } catch (error) {
    const lineColumn = /line (\d+) column (\d+)/.exec(error.message);
    const position = /position (\d+)/.exec(error.message);
    let where = lineColumn ? `${lineColumn[1]}번째 줄 ${lineColumn[2]}번째 글자 근처` : '';
    if (!where && position) {
      const before = source.slice(0, Number(position[1])).split('\n');
      where = `${before.length}번째 줄 ${before.at(-1).length + 1}번째 글자 근처`;
    }
    throw new PortfolioError(file, [`JSON 형식 오류${where ? ` (${where})` : ''}: 쉼표(,)·따옴표(")·괄호가 빠지거나 남지 않았는지 확인해 주세요. 목록의 마지막 항목 뒤에는 쉼표를 쓰지 않습니다. [${error.message}]`]);
  }
}

function isValidDate(value) {
  const match = datePattern.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 1900 || month < 1 || month > 12) return false;
  if (match[3] === undefined) return true;
  const day = Number(match[3]);
  return day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function checkRecord(record, index, categories, problems) {
  const title = isObject(record) && isText(record.title) ? ` ("${record.title.trim()}")` : '';
  const report = (message) => problems.push(`${index + 1}번째 기록${title}: ${message}`);
  if (!isObject(record)) {
    report('중괄호 { }로 감싼 기록이어야 합니다.');
    return;
  }
  for (const key of Object.keys(record)) {
    if (!recordKeys.includes(key)) report(`"${key}" 항목은 사용할 수 없습니다. 철자를 확인해 주세요. (사용 가능: ${recordKeys.join(', ')})`);
  }
  if (!isText(record.date)) report('날짜(date)를 적어 주세요. 예: "2025.11"');
  else if (!isValidDate(record.date)) report(`날짜(date) "${record.date}": "2025.11" 또는 "2025.11.03"처럼 적어 주세요.`);
  if (!isText(record.category)) report(`구분(category)을 적어 주세요. (사용 가능: ${categories.join(', ')})`);
  else if (categories.length && !categories.includes(record.category)) report(`구분(category) "${record.category}": categories 목록에 없는 이름입니다. (사용 가능: ${categories.join(', ')})`);
  if (!isText(record.title)) report('제목(title)을 적어 주세요.');
  for (const [key, label] of Object.entries(textLabels)) {
    if (key in record && !isText(record[key])) report(`${label}: 내용을 적거나 항목을 지워 주세요.`);
  }
  if ('link' in record) {
    const { link } = record;
    if (typeof link === 'string' && /^\/(?!\/)/.test(link)) report(`관련 링크(link) "${link}": 사이트 안 주소는 ./로 시작해 주세요. 예: "./${link.slice(1)}"`);
    else if (!(typeof link === 'string' && linkPattern.test(link) && !(link.startsWith('./') && link.split(/[?#]/)[0].split('/').includes('..')))) report('관련 링크(link): https://로 시작하는 주소나 ./로 시작하는 사이트 안 주소를 적어 주세요. 예: "./#minwon"');
  }
  if ('linkLabel' in record && !('link' in record)) report('링크 문구(linkLabel)는 관련 링크(link)와 함께 적어 주세요.');
  if ('icon' in record && !isAssetPath(record.icon, iconPattern)) report('아이콘(icon): "assets/brand/파일이름.png"처럼 assets/ 안의 이미지 경로를 적어 주세요.');
  if ('photos' in record) checkPhotos(record.photos, report);
  if ('draft' in record && typeof record.draft !== 'boolean') report('초안(draft): 따옴표 없이 true 또는 false로 적어 주세요.');
}

function checkPhotos(photos, report) {
  if (!Array.isArray(photos) || photos.length === 0) {
    report('사진(photos): 대괄호 [ ] 안에 사진을 한 장 이상 적거나 photos 항목을 지워 주세요.');
    return;
  }
  if (photos.length > maxPhotos) report(`사진(photos): 한 기록에 ${maxPhotos}장까지 넣을 수 있습니다. (지금 ${photos.length}장)`);
  photos.forEach((photo, index) => {
    const label = `${index + 1}번째 사진`;
    if (!isObject(photo)) {
      report(`${label}: 중괄호 { } 안에 src와 alt를 적어 주세요.`);
      return;
    }
    for (const key of Object.keys(photo)) {
      if (!photoKeys.includes(key)) report(`${label}: "${key}" 항목은 사용할 수 없습니다. (사용 가능: ${photoKeys.join(', ')})`);
    }
    if (!isAssetPath(photo.src, photoPattern)) report(`${label}: 파일 경로(src)는 "assets/mf/photo-1.png"처럼 assets/ 아래의 JPG·PNG·WebP 경로로 적어 주세요. 폴더·파일 이름에는 영문·숫자·-·_만 씁니다.`);
    if (!isText(photo.alt)) report(`${label}: 사진 설명(alt)을 적어 주세요. 예: "시상식에서 상장을 받는 팀원들"`);
    if ('caption' in photo && !isText(photo.caption)) report(`${label}: 짧은 설명(caption)을 적거나 항목을 지워 주세요.`);
  });
}

// Returns { categories, records, warnings } with records sorted newest first, or throws PortfolioError.
export async function loadPortfolio(file = portfolioDataFile) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') throw new PortfolioError(file, ['파일을 찾을 수 없습니다.']);
    throw error;
  }
  const data = parseJson(text, file);
  if (!isObject(data)) throw new PortfolioError(file, ['파일 전체를 중괄호 { }로 감싸 주세요.']);

  const problems = [];
  const warnings = [];
  for (const key of Object.keys(data)) {
    if (!topKeys.includes(key)) problems.push(`"${key}" 항목은 사용할 수 없습니다. 맨 바깥에는 categories와 records를 둡니다.`);
  }
  let categories = [];
  if (!Array.isArray(data.categories) || data.categories.length === 0 || !data.categories.every(isText)) {
    problems.push('구분 목록(categories): ["수상", "협업", "서비스", "선정"]처럼 구분 이름을 하나 이상 적어 주세요.');
  } else {
    categories = data.categories;
    const repeated = [...new Set(categories.filter((name, index) => categories.indexOf(name) !== index))];
    if (repeated.length) problems.push(`구분 목록(categories): 같은 이름이 두 번 이상 있습니다. (${repeated.join(', ')})`);
  }
  if (!Array.isArray(data.records)) {
    problems.push('기록 목록(records): 대괄호 [ ]로 감싼 목록이어야 합니다.');
  } else {
    data.records.forEach((record, index) => checkRecord(record, index, categories, problems));
    // Referenced files must exist; large photos only warn so a build can still finish.
    const icons = new Set(data.records.map((record) => record?.icon).filter((icon) => isAssetPath(icon, iconPattern)));
    const photos = new Set(data.records.flatMap((record) => (Array.isArray(record?.photos) ? record.photos : []))
      .map((photo) => photo?.src).filter((src) => isAssetPath(src, photoPattern)));
    for (const [label, files] of [['아이콘(icon)', icons], ['사진(src)', photos]]) {
      for (const asset of files) {
        try {
          const { size } = await stat(path.join(project, asset));
          if (files === photos && size > largePhotoBytes) warnings.push(`사진 "${asset}"이 ${(size / 1024 / 1024).toFixed(1)}MB입니다. 페이지가 느려지지 않도록 1MB 이하(권장 500KB 안팎)로 줄여 주세요.`);
        } catch {
          problems.push(`${label} "${asset}": 파일을 찾을 수 없습니다.`);
        }
      }
    }
  }
  if (problems.length) throw new PortfolioError(file, problems);

  const records = data.records
    .map((record, order) => ({ ...record, order }))
    .sort((a, b) => {
      const [left, right] = [sortKey(a.date), sortKey(b.date)];
      return left === right ? a.order - b.order : left < right ? 1 : -1;
    });
  return { categories, records, warnings };
}

// Each category keeps the colour of its place in `categories` (c0–c5 in the stylesheets, repeating after six).
const colorClass = (categories, name) => `c${Math.max(0, categories.indexOf(name)) % 6}`;
const subline = (record) => [record.org, record.note].filter(Boolean).map(escapeHtml).join(' · ');
const usedCategories = (records, categories) => categories
  .map((name) => ({ name, count: records.filter((record) => record.category === name).length }))
  .filter((category) => category.count);

// Gallery below the record: the first photo large, the next two beside it, the rest counted as +N on the last tile.
// Each tile links to its own photo, so it still opens without JavaScript; portfolio.js reads data-photos and
// opens the viewer on the pressed photo.
const zoomIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M11 8v6M8 11h6"/></svg>';
const gridIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>';

function renderPhotos(record) {
  const photos = record.photos ?? [];
  if (!photos.length) return '';
  const data = escapeHtml(JSON.stringify(photos.map((photo) => ({ src: photo.src, alt: photo.alt, caption: photo.caption ?? '' }))));
  const shown = photos.slice(0, 3);
  const rest = photos.length - shown.length;
  const tiles = shown.map((photo, index) => {
    const src = escapeHtml(photo.src);
    const last = rest > 0 && index === shown.length - 1;
    const badge = last
      ? `<span class="shot-more" aria-hidden="true">+${rest}</span>`
      : `<span class="shot-zoom" aria-hidden="true">${zoomIcon}크게 보기</span>`;
    const position = photos.length > 1 ? `사진 ${index + 1}/${photos.length}` : '사진';
    const label = `${position} 크게 보기: ${escapeHtml(photo.alt)}${last ? ` (외 ${rest}장)` : ''}`;
    return `<a class="shot${index === 0 ? ' shot-main' : ''}" href="${src}" data-index="${index}" aria-label="${label}"><img src="${src}" loading="lazy" decoding="async" alt="">${badge}</a>`;
  }).join('');
  const all = photos.length > 1
    ? `<a class="gallery-all" href="${escapeHtml(photos[0].src)}" data-index="0">${gridIcon}사진 ${photos.length}장 모두 보기<span class="visually-hidden">: ${escapeHtml(record.title)}</span></a>`
    : '';
  return `<div class="rec-media" data-title="${escapeHtml(record.title)}" data-photos="${data}"><div class="gallery gallery-${shown.length}">${tiles}</div>${all}</div>`;
}

// `index` is the record's place in the shown list; the home page links to portfolio.html#rec-<index>.
function renderRecord(record, index, categories) {
  const external = /^https?:\/\//.test(record.link ?? '');
  const title = escapeHtml(record.title);
  const sub = subline(record);
  const icon = record.icon ? `<span class="rec-icon"><img src="${escapeHtml(record.icon)}" width="24" height="24" alt=""></span>` : '';
  const draft = record.draft ? '<span class="draft-badge">초안</span>' : '';
  const link = record.link
    ? `<a class="rec-link" href="${escapeHtml(record.link)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHtml(record.linkLabel ?? '관련 링크')}<span class="visually-hidden">: ${title}${external ? ' (새 창)' : ''}</span> <span aria-hidden="true">${external ? '↗' : '→'}</span></a>`
    : '';
  const photos = renderPhotos(record);
  return [
    `<li class="rec ${colorClass(categories, record.category)}" id="rec-${index}" data-cat="${escapeHtml(record.category)}" tabindex="-1">`,
    `  <p class="rec-meta"><time class="rec-date" datetime="${record.date.replaceAll('.', '-')}">${record.date}</time><span class="rec-cat">${escapeHtml(record.category)}</span></p>`,
    `  <h3 class="rec-title">${icon}<span>${title}</span>${draft}</h3>`,
    sub && `  <p class="rec-sub">${sub}</p>`,
    link && `  ${link}`,
    photos && `  ${photos}`,
    '</li>',
  ].filter(Boolean).map((line) => `        ${line}`).join('\n');
}

function renderYears(records, categories) {
  const years = [...new Set(records.map((record) => record.date.slice(0, 4)))];
  return years.map((year) => {
    const items = records.map((record, index) => ({ record, index })).filter(({ record }) => record.date.startsWith(year));
    return `<section class="year" aria-labelledby="year-${year}">
      <div class="year-side"><h2 class="year-num" id="year-${year}">${year}</h2><p class="year-count">${items.length}건</p></div>
      <div class="recs"><span class="spine" aria-hidden="true"><i></i></span>
        <ol class="rec-list">
${items.map(({ record, index }) => renderRecord(record, index, categories)).join('\n')}
        </ol>
      </div>
    </section>`;
  }).join('\n    ');
}

function renderStats(records, categories) {
  if (!records.length) return '';
  const rows = usedCategories(records, categories).map(({ name, count }, index) => `<div class="${colorClass(categories, name)}"><dt><i aria-hidden="true"></i>${escapeHtml(name)}</dt><dd class="bar" aria-hidden="true"><i style="--w:${Number((count / records.length * 100).toFixed(3))}%;--i:${index}"></i></dd><dd>${count}건</dd></div>`).join('');
  return `<div class="stats">
        <p class="stats-total"><b>${records.length}</b><span>개의 기록</span></p>
        <dl class="stats-rows">${rows}</dl>
      </div>`;
}

// Timeline: every month from January of the first year to December of the last, one dot per record.
// Records of the same month stack upwards in list order.
function renderRibbon(records, categories) {
  if (!records.length) return '';
  const years = records.map((record) => Number(record.date.slice(0, 4)));
  const first = Math.min(...years);
  const months = (Math.max(...years) - first + 1) * 12;
  const monthOf = (date) => (Number(date.slice(0, 4)) - first) * 12 + Number(date.slice(5, 7)) - 1;
  const percent = (month) => ((month + 0.5) / months) * 100;
  const left = (month) => `${percent(month).toFixed(3)}%`;
  const ticks = Array.from({ length: months }, (_, month) => (month % 12 === 0
    ? `<span class="tick tick-y" style="left:${left(month)}" aria-hidden="true"></span><span class="tick-label" style="left:${left(month)}" aria-hidden="true">${first + month / 12}</span>`
    : `<span class="tick" style="left:${left(month)}" aria-hidden="true"></span>`)).join('');
  const oldestFirst = records.map((record, index) => ({ record, index })).sort((a, b) => {
    const [older, newer] = [sortKey(a.record.date), sortKey(b.record.date)];
    return older === newer ? a.index - b.index : older < newer ? -1 : 1;
  });
  const stacked = new Map();
  const dots = oldestFirst.map(({ record, index }, order) => {
    const month = monthOf(record.date);
    const level = stacked.get(month) ?? 0;
    stacked.set(month, level + 1);
    // Tips open towards the middle near either end, so even a 320px screen keeps them inside.
    const side = percent(month) < 30 ? ' tip-l' : percent(month) > 70 ? ' tip-r' : '';
    const category = escapeHtml(record.category);
    const title = escapeHtml(record.title);
    return `<a class="dot ${colorClass(categories, record.category)}${side}" href="#rec-${index}" data-cat="${category}" style="left:${left(month)};--s:${level};--i:${order}" aria-label="${record.date} ${category}: ${title}"><span class="tip" aria-hidden="true"><b>${record.date} · <span class="ko">${category}</span></b>${title}</span></a>`;
  }).join('');
  const legend = usedCategories(records, categories).map(({ name }) => `<span class="${colorClass(categories, name)}"><i></i>${escapeHtml(name)}</span>`).join('');
  return `<div class="wrap ribbon">
      <div class="ribbon-head"><span>TIMELINE</span><span class="legend" aria-hidden="true">${legend}</span></div>
      <div class="axis" role="group" aria-label="기록 연표. 점을 누르면 해당 기록으로 이동합니다.">
        <span class="axis-line" aria-hidden="true"></span>
        ${ticks}
        ${dots}
      </div>
    </div>`;
}

// The buttons start hidden; portfolio.js shows them, so without JavaScript every record is simply listed.
function renderFilters(records, categories) {
  if (!records.length) return '';
  const buttons = [
    `<button type="button" data-filter="" aria-pressed="true">전체 <span class="n">${records.length}<span class="visually-hidden">건</span></span></button>`,
    ...usedCategories(records, categories).map(({ name, count }) => `<button type="button" class="${colorClass(categories, name)}" data-filter="${escapeHtml(name)}" aria-pressed="false"><i aria-hidden="true"></i>${escapeHtml(name)} <span class="n">${count}<span class="visually-hidden">건</span></span></button>`),
  ].join('');
  return `<div class="filters-bar">
    <div class="wrap filters-inner">
      <div class="filters" role="group" aria-label="구분별로 보기" hidden>${buttons}</div>
      <p class="f-total" aria-live="polite">기록 ${records.length}건</p>
    </div>
  </div>`;
}

function fillMarkers(html, parts, file) {
  let result = html;
  for (const [name, value] of Object.entries(parts)) {
    const marker = `<!-- portfolio:${name} -->`;
    if (!result.includes(marker)) throw new Error(`${file}에 ${marker} 표시가 없어 기록을 넣을 수 없습니다.`);
    result = result.replace(marker, () => value);
  }
  return result;
}

export async function renderPortfolioPage({ includeDrafts = false, file = portfolioDataFile } = {}) {
  const [template, portfolio] = await Promise.all([readFile(templateFile, 'utf8'), loadPortfolio(file)]);
  const { categories } = portfolio;
  const drafts = portfolio.records.filter((record) => record.draft).length;
  const records = includeDrafts ? portfolio.records : portfolio.records.filter((record) => !record.draft);
  const html = fillMarkers(template, {
    notice: includeDrafts && drafts
      ? `<div class="dev-notice" role="note"><div class="wrap"><strong>LOCAL PREVIEW</strong>초안 ${drafts}건은 개발 서버에서만 보이고 빌드 결과에는 빠집니다. 공개하려면 <code>content/portfolio.json</code>에서 <code>"draft": true</code>를 지워 주세요.</div></div>`
      : '',
    range: records.length ? ` · ${records.at(-1).date.slice(0, 7)} — ${records[0].date.slice(0, 7)}` : '',
    stats: renderStats(records, categories),
    ribbon: renderRibbon(records, categories),
    filters: renderFilters(records, categories),
    records: records.length ? renderYears(records, categories) : '<p class="records-empty">아직 공개된 기록이 없습니다.</p>',
  }, 'portfolio.html');
  return { html, warnings: portfolio.warnings, stats: { total: portfolio.records.length, published: portfolio.records.length - drafts, drafts, shown: records.length } };
}

// Home page: the record count line and the three newest records, between <!--RSTAT-->…<!--/RSTAT--> and
// <!--RECENT-->…<!--/RECENT--> in index.html. The file keeps the last rendered content, so it also reads on its own.
function renderRecent(records, categories) {
  return records.slice(0, 3).map((record, index) => {
    const icon = record.icon ? `<span class="recent-icon"><img src="${escapeHtml(record.icon)}" width="20" height="20" alt=""></span>` : '';
    const sub = subline(record);
    const draft = record.draft ? '<span class="draft-badge">초안</span>' : '';
    const photos = record.photos?.length ? `사진 ${record.photos.length}장` : '';
    return `<li data-reveal${index ? ` data-delay="${index * 90}"` : ''}><a class="recent ${colorClass(categories, record.category)}" href="portfolio.html#rec-${index}">
            <span class="recent-meta"><span>${record.date}</span><span class="recent-cat">${escapeHtml(record.category)}</span>${draft}</span>
            <h3 class="recent-title">${icon}<span>${escapeHtml(record.title)}</span></h3>
            ${sub ? `<span class="recent-sub">${sub}</span>\n            ` : ''}<span class="recent-foot"><span class="ph">${photos}</span><span>포트폴리오에서 보기 <span class="go" aria-hidden="true">→</span></span></span>
          </a></li>`;
  }).join('\n        ');
}

function fillBetween(html, name, value) {
  const pattern = new RegExp(`(<!--${name}-->)[\\s\\S]*?(<!--/${name}-->)`);
  if (!pattern.test(html)) throw new Error(`index.html에 <!--${name}-->…<!--/${name}--> 표시가 없어 최근 기록을 넣을 수 없습니다.`);
  return html.replace(pattern, (_, open, close) => `${open}${value}${close}`);
}

export async function renderHomePage({ includeDrafts = false, file = portfolioDataFile } = {}) {
  const [template, portfolio] = await Promise.all([readFile(homeFile, 'utf8'), loadPortfolio(file)]);
  const { categories } = portfolio;
  const records = includeDrafts ? portfolio.records : portfolio.records.filter((record) => !record.draft);
  const stat = records.length
    ? [`지금까지 ${records.length}건`, ...usedCategories(records, categories).map(({ name, count }) => `${escapeHtml(name)} ${count}`)].join(' · ')
    : '아직 공개된 기록이 없습니다.';
  let html = fillBetween(template, 'RSTAT', stat);
  html = fillBetween(html, 'RECENT', records.length ? `\n        ${renderRecent(records, categories)}\n        ` : '\n        ');
  return { html };
}

// Development-only page that lists what to fix; it reloads itself once the file is saved again.
export function renderPortfolioError(error) {
  const problems = error instanceof PortfolioError ? error.problems : [error.message];
  const file = error instanceof PortfolioError ? error.file : 'portfolio.html';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>포트폴리오 기록 확인 필요 | 라이트워크</title>
  <style>
    body { margin: 0; padding: 48px 20px; background: #fafbf8; color: #132e48; font: 15px/1.8 "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
    main { max-width: 760px; margin: auto; }
    .label { margin: 0; color: #50716f; font: 600 11px/1.6 Arial, sans-serif; letter-spacing: 1.8px; }
    h1 { margin: 12px 0 8px; font-size: 26px; line-height: 1.5; }
    ul { margin: 24px 0 0; padding: 0; list-style: none; }
    li { margin-top: 10px; padding: 12px 16px; border-left: 3px solid #b45309; border-radius: 4px; background: #fdf3e7; }
    code { font-family: Consolas, "SFMono-Regular", monospace; }
    @media (prefers-color-scheme: dark) { body { background: #091827; color: #e7eff5; } .label { color: #a0bdbb; } li { border-color: #f0a35c; background: #2b2113; } }
  </style>
</head>
<body>
  <main>
    <p class="label">LOCAL PREVIEW</p>
    <h1>포트폴리오 기록을 확인해 주세요</h1>
    <p><code>${escapeHtml(file)}</code> 파일을 고쳐 저장하면 이 화면이 자동으로 새로고침됩니다. 같은 내용이 남아 있으면 빌드도 멈춥니다.</p>
    <ul>${problems.map((problem) => `<li>${escapeHtml(problem)}</li>`).join('')}</ul>
  </main>
</body>
</html>`;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isCli) {
  const file = process.argv[2] ? path.resolve(process.argv[2]) : portfolioDataFile;
  try {
    const { records, warnings } = await loadPortfolio(file);
    const drafts = records.filter((record) => record.draft).length;
    console.log(`${projectPath(file)} 확인 완료: 기록 ${records.length}건 (공개 ${records.length - drafts}건, 초안 ${drafts}건)`);
    for (const record of records) console.log(`  ${record.date.padEnd(10)} ${record.category}  ${record.title}${record.photos ? `  사진 ${record.photos.length}장` : ''}${record.draft ? '  [초안]' : ''}`);
    for (const warning of warnings) console.warn(`참고: ${warning}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
