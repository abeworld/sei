import React from 'react';
import type { BuddyConfig } from '@shared/buddyPolicy';
import {buildBuddyLocalContext} from '@shared/buddyLocalContext';
import {buddyIntent} from '@shared/buddyConversation';

export function ReferencePreview({config, query}: {config: BuddyConfig; query: string}): React.ReactElement {
  const local = buildBuddyLocalContext(config, query, buddyIntent(query));
  const hits = local.notes;
  return <details><summary>Preview matching local references ({hits.length + local.hits.length})</summary>
    <p>Matches for the inspection question from the selected game pack and your notes. This preview uses saved player context; confirmed facts from the live conversation may refine the answer. No web search or model call. User-supplied sources have not been verified.</p>
    {local.hits.map(hit=><blockquote key={hit.id} style={{margin:'8px 0',padding:8,borderLeft:'2px solid #687080',overflowWrap:'anywhere'}}>
      <p>{hit.title} · {local.pack?.version}</p><p>{hit.text}</p>
      <p>{hit.sources.map(source=>/^https?:\/\//i.test(source.url)?<a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.title} ({source.checkedAt}) </a>:<span key={source.id}>{source.title} ({source.checkedAt}) </span>)}</p>
    </blockquote>)}
    {!hits.length && !local.hits.length && <p>No matching references. Add relevant facts and sources, or make the question more specific.</p>}
    {hits.map(hit => <blockquote key={hit.line} style={{margin: '8px 0', padding: 8, borderLeft: '2px solid #687080', overflowWrap: 'anywhere'}}>
      <p>{hit.title} · {hit.version} · note line {hit.line}{hit.heading ? ` · ${hit.heading}` : ''}</p>
      <p style={{whiteSpace: 'pre-wrap'}}>{hit.text}</p>
      <p>User-supplied source: {hit.sources.join(' ; ') || 'none supplied'}</p>
    </blockquote>)}
  </details>;
}
