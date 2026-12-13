import type { BuddyConfig } from './buddyPolicy';
import {buddyQuickIntent} from './buddySession';

export interface BuddyReferenceHit {
  title: string;
  version: string;
  heading: string;
  line: number;
  text: string;
  sources: string[];
}
const STOP_WORDS = new Set('the and for this that what which where when how can could should would have having with from about please tell help does are you your my best next after then'.split(' '));
const urls = (text: string): string[] => [...new Set(text.match(/https?:\/\/[^\s<>"\[\]]+/giu) ?? [])].map(u => u.replace(/[).,;]+$/, '')).filter(u => {
  try { return ['http:', 'https:'].includes(new URL(u).protocol); } catch { return false; }
}).slice(0, 3).map(u => u.slice(0, 500));

/** Local notes only. Sources are supplied by the user, never fetched or verified. */
export function lookupBuddyReferences(config: BuddyConfig, query: string, maxChars = 4000): BuddyReferenceHit[] {
  const budget = Number.isFinite(maxChars) ? Math.max(0, Math.min(4000, Math.floor(maxChars))) : 0;
  const profile = config.profiles.find(p => p.id === config.selectedProfileId);
  if (!profile) return [];
  const plainQuery = query.trim().replace(/^(?:(?:hint only|full solution|think it through|look this up online):\s*|inspect this view\.\s*)+/i, '');
  const question = buddyQuickIntent(query)==='next'?`${plainQuery} ${profile.currentGoal??''}`:plainQuery;
  const terms = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter(t => !STOP_WORDS.has(t));
  if (!terms.length) return [];
  const sections: Array<{heading: string; lines: Array<{text: string; line: number}>; sources: string[]}> = [];
  let section = {heading: '', lines: [] as Array<{text:string;line:number}>, sources: [] as string[]};
  sections.push(section);
  profile.notes.split(/\r?\n/).forEach((text, index) => {
    const heading = text.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      section = {heading: heading[1].slice(0, 160), lines: [], sources: []};
      sections.push(section);
    } else if (/^\s*source\s*:/i.test(text)) {
      section.sources.push(...urls(text));
    } else if (text.trim()) section.lines.push({text, line: index + 1});
  });
  const matches = sections.flatMap(s => s.lines.map(l => ({
    ...l, heading: s.heading, sources: [...new Set([...s.sources, ...urls(l.text)])].slice(0, 3),
    score: terms.filter(t => l.text.toLowerCase().includes(t)).length,
  }))).filter(l => l.score > 0).sort((a, b) => b.score - a.score || a.line - b.line);
  const hits: BuddyReferenceHit[] = [];
  for (const match of matches.slice(0, 8)) {
    const hit = {title: profile.title, version: profile.version || 'version unknown', heading: match.heading,
      line: match.line, text: match.text.slice(0, 1000), sources: match.sources};
    if (formatBuddyReferences([...hits, hit]).length > budget) break;
    hits.push(hit);
  }
  return hits;
}

export function formatBuddyReferences(hits: BuddyReferenceHit[]): string {
  return hits.map(h => `[${h.title}, ${h.version}, note line ${h.line}${h.heading ? `, ${h.heading}` : ''}] ${h.text}\nUser-supplied source: ${h.sources.length ? h.sources.join(' ; ') : 'none supplied'}. Not independently verified.`).join('\n');
}
