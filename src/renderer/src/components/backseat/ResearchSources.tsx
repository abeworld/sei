import React from 'react';
import type {BuddyResearch} from '@shared/buddyPolicy';
import {sei} from '../../lib/ipcClient';
export function ResearchSources({research}:{research:BuddyResearch|undefined}) {
  if(!research||research.status==='idle')return null;
  return <section aria-label="Latest web lookup"><p>{research.status==='searching'?'Checking online…':research.status==='failed'?'Lookup could not be completed.':research.status==='partial'?'Search results only; page verification is incomplete.':'Latest web lookup · sources read'}</p>
    <ul>{research.sources.map(source=>{
      let valid=false;try{valid=['http:','https:'].includes(new URL(source.url).protocol);}catch{}
      return valid?<li key={source.url}><a href={source.url} onClick={e=>{e.preventDefault();void sei.openExternal(source.url);}} style={{color:'#9ddbff'}}>{source.title}</a> · {source.read?'page read':'search result only'}</li>:null;
    })}</ul>
  </section>;
}
