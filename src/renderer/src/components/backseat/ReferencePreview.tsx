import React from 'react';
import type { BuddyConfig } from '@shared/buddyPolicy';
import { lookupBuddyReferences } from '@shared/buddyReferences';

export function ReferencePreview({config, query}: {config: BuddyConfig; query: string}): React.ReactElement {
  const hits = lookupBuddyReferences(config, query);
  return <details><summary>Preview matching local references ({hits.length})</summary>
    <p>Matches for the inspection question, from this profile’s notes only. Next-step questions also use your saved goal. No web search or model call. Supplied sources have not been verified.</p>
    {!hits.length && <p>No matching notes. Add relevant facts and sources, or make the question more specific.</p>}
    {hits.map(hit => <blockquote key={hit.line} style={{margin: '8px 0', padding: 8, borderLeft: '2px solid #687080', overflowWrap: 'anywhere'}}>
      <p>{hit.title} · {hit.version} · note line {hit.line}{hit.heading ? ` · ${hit.heading}` : ''}</p>
      <p style={{whiteSpace: 'pre-wrap'}}>{hit.text}</p>
      <p>User-supplied source: {hit.sources.join(' ; ') || 'none supplied'}</p>
    </blockquote>)}
  </details>;
}
