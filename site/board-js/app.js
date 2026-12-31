/* global document, location, history, addEventListener, IntersectionObserver */
import { REPO, BRANCH, snapshot, board, claims, loadTicket, limiter } from './board.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
};

const tabs = $('#tabs');
const panes = $('#columns');
const filter = $('#filter');
const sheet = $('#ticket');

let snap = null;
let columns = [];
let claimed = new Map();
let statusOf = new Map(); // slug → its column's status
let current = 0;
const queue = limiter(8);

const DEFAULT = 'active';
const parseHash = () => {
  const [status, slug] = decodeURIComponent(location.hash.slice(1)).split('/');
  return { status: status || DEFAULT, slug: slug || null };
};

// ---- Loading ----

// Each column's scroll, by its status, kept for the tab's session: a reload puts it back.
const SCROLLS = 'board-js:scroll';
const scrolls = () => { try { return JSON.parse(sessionStorage.getItem(SCROLLS)) ?? {}; } catch { return {}; } };
let loading = false;

async function load() {
  // Where it is, read before "Loading…" empties the row and its scroll goes back to the start.
  const { status, slug } = parseHash();
  loading = true;
  panes.replaceChildren(el('p', { className: 'status', textContent: 'Loading…' }));
  try {
    snap = await snapshot();
    [columns, claimed] = await Promise.all([board(snap), claims(snap)]);
  } catch (err) {
    panes.replaceChildren(el('p', { className: 'status', textContent: `Couldn't read the board: ${err.message}` }));
    loading = false;
    return;
  }
  statusOf = new Map(columns.flatMap(c => c.cards.map(s => [s, c.status])));
  render();
  const kept = scrolls();
  panes.querySelectorAll('.column').forEach((pane, i) => { pane.scrollTop = kept[columns[i].status] ?? 0; });
  // The ticket opens first, so placing the board under it leaves its address as it is.
  if (slug) openTicket(slug);
  show(Math.max(0, columns.findIndex(c => c.status === status)), false);
  loading = false;
}

// ---- The board ----

const observer = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    observer.unobserve(e.target);
    fill(e.target);
  }
}, { rootMargin: '800px 0px' });

function render() {
  tabs.replaceChildren(...columns.map((c, i) => el('button', {
    type: 'button', onclick: () => show(i, true),
  }, c.name, el('span', { className: 'n', textContent: c.cards.length }))));

  const when = snap.date ? new Date(snap.date).toLocaleString() : 'the branch head';
  const note = snap.limited ? ` (GitHub's API is rate-limited: Inbox shows only its list)` : '';
  panes.replaceChildren(...columns.map(c => {
    const cards = c.cards.map(slug => {
      const a = el('a', { className: 'card', href: `#${c.status}/${encodeURIComponent(slug)}` },
        el('div', { className: 'title pending', textContent: slug }),
        el('div', { className: 'meta' }));
      a.dataset.slug = slug;
      observer.observe(a);
      return a;
    });
    return el('section', { className: 'column' },
      el('h2', {}, c.name, el('span', { className: 'n', textContent: c.cards.length })),
      ...(cards.length ? cards : [el('p', { className: 'empty', textContent: 'Nothing here.' })]),
      el('p', { className: 'empty', textContent: `As of ${when}${note}.` }));
  }));
  applyFilter();
}

// A card's title and tags, once its ticket is read.
async function fill(card) {
  const t = await queue(() => loadTicket(snap.ref, card.dataset.slug));
  const title = card.querySelector('.title');
  const meta = card.querySelector('.meta');
  if (!t) { title.textContent = `${card.dataset.slug} (no ticket file)`; return; }
  title.replaceChildren(...bang(card.dataset.slug, t), ...inlineCode(t.title ?? card.dataset.slug));
  title.classList.remove('pending');
  card.dataset.title = (t.title ?? '').toLowerCase();
  meta.replaceChildren(...tags(card.dataset.slug, t));
  if (filter.value) applyFilter();
}

// A title's `code` spans, as code.
const inlineCode = s => s.split('`').map((part, i) => (i % 2 ? el('code', { textContent: part }) : part));

function tags(slug, t) {
  const out = [];
  const chip = (cls, text) => el('span', { className: `chip ${cls}`, textContent: text });
  if (t.meta.blocked) out.push(chip('blocked', t.meta.blocked));
  if (openRejection(t.body)) out.push(chip('rejected', 'rejected'));
  const who = claimed.get(slug)?.station ?? t.meta.assigned;
  if (who) out.push(chip('who', who));
  if (t.meta.created) out.push(el('span', { textContent: t.meta.created }));
  return out;
}

const afterOf = t => (t.meta.after ?? '').split(',').map(d => d.trim()).filter(Boolean);

// A ticket that comes after others has a bold `!`, red in Queued while one of them won't
// land before it's reached: one neither in WIP, Review or Accepted nor above it in Queued
// (kanban/bv/__main__.bv `unmet`).
function bang(slug, t) {
  const after = afterOf(t);
  if (!after.length) return [];
  const queued = columns.find(c => c.status === 'queued')?.cards ?? [];
  const at = queued.indexOf(slug);
  const late = statusOf.get(slug) === 'queued' && after.some(d => {
    const st = statusOf.get(d);
    const q = queued.indexOf(d);
    return !(st === 'active' || st === 'review' || st === 'accepted' || (st === 'queued' && q >= 0 && q < at));
  });
  return [el('b', { className: late ? 'bang late' : 'bang', textContent: '!' })];
}

// A `## Rejected` section no fix has answered yet.
function openRejection(body) {
  const parts = body.split(/^## /m).filter(p => p.startsWith('Rejected'));
  return parts.length > 0 && !/Answered by/.test(parts.at(-1));
}

function applyFilter() {
  const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
  panes.querySelectorAll('.column').forEach((pane, i) => {
    let n = 0;
    pane.querySelectorAll('.card').forEach(card => {
      const hay = `${card.dataset.slug} ${card.dataset.title ?? ''}`.toLowerCase();
      card.hidden = !words.every(w => hay.includes(w));
      if (!card.hidden) n++;
    });
    const total = columns[i].cards.length;
    const shown = words.length ? `${n} / ${total}` : `${total}`;
    pane.querySelector('h2 .n').textContent = shown;
    tabs.children[i].querySelector('.n').textContent = shown;
  });
}

// ---- Which column ----

function show(i, smooth) {
  current = i;
  panes.scrollTo({ left: i * panes.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  mark(i);
}

function mark(i) {
  [...tabs.children].forEach((b, j) => b.classList.toggle('on', j === i));
  tabs.children[i]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  if (sheet.hidden && columns[i]) history.replaceState(null, '', `#${columns[i].status}`);
}

panes.addEventListener('scroll', () => {
  if (loading) return;
  const i = Math.round(panes.scrollLeft / panes.clientWidth);
  if (i !== current && columns[i]) { current = i; mark(i); }
}, { passive: true });

// A column scrolled: kept (a column's scroll doesn't bubble, so it's heard on its way down).
panes.addEventListener('scroll', (e) => {
  if (loading || !e.target.classList?.contains('column')) return;
  const i = [...panes.children].indexOf(e.target);
  if (!columns[i]) return;
  try { sessionStorage.setItem(SCROLLS, JSON.stringify({ ...scrolls(), [columns[i].status]: e.target.scrollTop })); } catch { /* storage refused: nothing kept */ }
}, { passive: true, capture: true });

addEventListener('resize', () => panes.scrollTo({ left: current * panes.clientWidth, behavior: 'instant' }));

// ---- A ticket ----

let fromBoard = false;
let md = null;
const markdown = () => md ??= Promise.all([
  import('https://cdn.jsdelivr.net/npm/marked@15/lib/marked.esm.js'),
  import('https://cdn.jsdelivr.net/npm/dompurify@3/dist/purify.es.mjs'),
]).then(([m, p]) => s => p.default.sanitize(m.marked.parse(s)));

async function openTicket(slug) {
  const status = statusOf.get(slug);
  const col = columns.find(c => c.status === status);
  $('#ticket-column').textContent = col ? col.name : '';
  $('#ticket-source').href = `https://github.com/${REPO}/blob/${BRANCH}/tickets/${slug}.md`;
  const body = $('#ticket-body');
  body.replaceChildren(el('p', { className: 'status', textContent: 'Loading…' }));
  sheet.hidden = false;

  const [t, render] = await Promise.all([loadTicket(snap.ref, slug), markdown().catch(() => null)]);
  if (!t) { body.replaceChildren(el('p', { className: 'status', textContent: `No ticket file for ${slug}.` })); return; }

  const front = el('div', { className: 'front' });
  const row = (k, v) => front.append(el('b', { textContent: k }), v);
  row('slug', el('span', { textContent: slug }));
  for (const [k, v] of Object.entries(t.meta)) {
    if (k === 'commit') row(k, el('a', { href: v, target: '_blank', rel: 'noopener', textContent: v.replace(/^https:\/\/github\.com\/[^/]+\/[^/]+\//, '') }));
    else if (k === 'after') row(k, el('span', {}, ...v.split(',').map(s => s.trim()).flatMap((s, i) => [i ? ', ' : null, slugLink(s)])));
    else row(k, el('span', { textContent: v }));
  }
  const claim = claimed.get(slug);
  if (claim) row('claimed', el('span', { textContent: `${claim.station}, since ${new Date(claim.since).toLocaleString()}` }));

  const article = el('div');
  if (render) article.innerHTML = render(t.body);
  else article.append(el('pre', { textContent: t.body }));
  // A ticket's slug written as code links to that ticket.
  article.querySelectorAll('code').forEach(code => {
    if (code.closest('pre') || !statusOf.has(code.textContent)) return;
    const a = slugLink(code.textContent);
    code.replaceWith(a);
    a.replaceChildren(code);
  });
  // The title and front matter stay at the top; the markdown scrolls beneath them.
  body.replaceChildren(
    el('div', { className: 'head' }, el('h1', {}, ...bang(slug, t), ...inlineCode(t.title ?? slug)), front),
    el('div', { className: 'md' }, article));
}

function slugLink(slug) {
  const s = statusOf.get(slug);
  return s ? el('a', { href: `#${s}/${encodeURIComponent(slug)}`, textContent: slug }) : el('span', { textContent: slug });
}

function closeTicket() {
  sheet.hidden = true;
  mark(current);
}

addEventListener('hashchange', () => {
  const { status, slug } = parseHash();
  if (slug) {
    fromBoard = fromBoard || sheet.hidden;
    const i = columns.findIndex(c => c.status === statusOf.get(slug));
    if (i >= 0 && i !== current) show(i, false);
    openTicket(slug);
  } else {
    fromBoard = false;
    closeTicket();
    const i = columns.findIndex(c => c.status === status);
    if (i >= 0 && i !== current) show(i, false);
  }
});

$('#back').onclick = () => {
  const column = `#${columns[current]?.status ?? DEFAULT}`;
  if (!fromBoard) {
    history.replaceState(null, '', column);
    closeTicket();
    return;
  }
  const at = location.hash;
  history.back();
  // Should going back move nowhere, the ticket closes here.
  setTimeout(() => {
    if (sheet.hidden || location.hash !== at) return;
    fromBoard = false;
    history.replaceState(null, '', column);
    closeTicket();
  }, 400);
};

filter.addEventListener('input', applyFilter);
$('#reload').onclick = load;

load();
