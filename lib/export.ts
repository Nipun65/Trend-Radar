import type { Report } from './types';

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const toMarkdown = (r: Report) => [
  `# ${r.topic}`, r.summary,
  '## Pain points', ...r.painPoints.map((p) => `- **${p.title}** (severity ${p.severity}/5): ${p.detail} Opportunity: ${p.opportunity}`),
  '## Themes', ...r.themes.map((t) => `- **${t.name}**: ${t.detail}`),
  '## Content ideas', ...r.ideas.map((i) => `- **${i.title}** (${i.platform}, ${i.format}): ${i.outline}`),
  '## Sources', ...r.items.filter((i) => i.url).map((i) => `- [${i.title.replace(/[[\]]/g, '')}](${i.url})`),
].join('\n\n');

// The leading quote stops spreadsheet apps from running a cell as a formula
const cell = (v: unknown) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
export const toCsv = (r: Report) => [['Day', 'Title', 'Platform', 'Goal'], ...r.calendar.map((d) => [d.day, d.title, d.platform, d.goal])].map((row) => row.map(cell).join(',')).join('\n');
