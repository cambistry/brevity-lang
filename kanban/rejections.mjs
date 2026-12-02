// A rejected ticket says why (notes/rejection-comments-2026-12-02.md): each rejection is a dated
// `## Rejected <date>` section of the ticket, open until a line `Answered by …` closes it.
// The board writes one and marks a ticket with one open; landing the fix answers it.

const HEADING = /^## /;
const REJECTED = /^## Rejected\b/;
const ANSWERED = /^Answered by /;

// Each `## Rejected` section of `text`: its first line and the line after its last.
function sections(lines) {
  const found = [];
  lines.forEach((l, i) => {
    if (!REJECTED.test(l)) return;
    let end = i + 1;
    while (end < lines.length && !HEADING.test(lines[end])) end++;
    found.push({ start: i, end });
  });
  return found;
}

const isOpen = (lines, { start, end }) => !lines.slice(start + 1, end).some(l => ANSWERED.test(l));

// Whether the ticket has a rejection no fix has answered.
export function openRejection(text) {
  const lines = text.split('\n');
  return sections(lines).some(s => isOpen(lines, s));
}

// The ticket with a rejection appended: `## Rejected <date>`, then the reason.
export function addRejection(text, date, reason) {
  const body = text.endsWith('\n') ? text : `${text}\n`;
  return `${body}\n## Rejected ${date}\n\n${reason.trim()}\n`;
}

// The ticket with each open rejection answered, `Answered by <by>.` at its end.
export function answerRejections(text, by) {
  const lines = text.split('\n');
  // Last first, so the earlier sections' lines stay where they were found.
  for (const s of sections(lines).filter(s => isOpen(lines, s)).reverse()) {
    let at = s.end;
    while (at > s.start + 1 && lines[at - 1] === '') at--;
    lines.splice(at, 0, '', `Answered by ${by}.`);
  }
  return lines.join('\n');
}
