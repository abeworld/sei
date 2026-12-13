import React from 'react';
import { campaign, matchesCampaign, rangerChoice, setReward, unconfirmed } from '@shared/poeCampaign';
import type { PoeState } from '@shared/poe2';
import { useBuddyStore } from '../../lib/stores/useBuddyStore';

type Props = {
  id:string; state:PoeState; version:string; act:number;
  save:(patch:Partial<PoeState>)=>void;
};

export function PoeCampaign({id,state,version,act,save}:Props) {
  const config=useBuddyStore(s=>s.configs[id]);
  const count=config?.conquerorsChallenges;
  const earlier=unconfirmed(state,act-1);
  const claims=campaign.filter(c=>state.completed.includes(c.id));
  const order=[1,2,3,4,5,6].sort((a,b)=>Number(b===act)-Number(a===act));
  const challenges=(value:string)=>{
    if(config)void useBuddyStore.getState().save(id,{...config,conquerorsChallenges:value===''?undefined:Number(value)});
  };
  return <details className="poe-campaign">
    <summary>Campaign rewards · {claims.length}/{campaign.length} confirmed{earlier.length?' · '+earlier.length+' earlier to check':''}</summary>
    <p>Tick a reward after claiming it or using its item. A blank box means SEI hasn’t heard yet.</p>
    <p>Say “What did I miss?”, “Mark Crowbell done” or “Undo Crowbell”. After a spoken reward hint you can say “I already got that one”.</p>
    {!matchesCampaign(version)&&<p role="alert">This checklist is for 1.0. Check rewards against your version.</p>}
    {earlier.length>0&&<p className="poe-tip">Check first · Act {earlier[0].act} · {earlier[0].zone} · {earlier[0].objective} · {earlier[0].reward}</p>}
    {order.map(n=>{
      const rows=campaign.filter(c=>c.act===n);
      return <details key={n} open={n===act}>
        <summary>Act {n} · {claims.filter(c=>c.act===n).length}/{rows.length}</summary>
        {rows.map(c=>{
          const done=state.completed.includes(c.id);
          const tip=state.guide&&matchesCampaign(version)&&rangerChoice(c.id);
          return <div key={c.id} className="poe-reward">
            <label>
              <input type="checkbox" checked={done} onChange={e=>save(setReward(state,c.id,e.target.checked))}/>
              <strong>{c.objective}</strong> · {c.zone} · {c.reward}
            </label>
            {!done&&<p>{c.step} {tip}</p>}
            {c.choices&&<label>Reward taken
              <select aria-label={'Reward taken for '+c.objective}
                value={done?state.rewardChoices?.[c.id]??'':''}
                onChange={e=>save(setReward(state,c.id,true,e.target.value===''?null:Number(e.target.value)))}>
                <option value="">{done?'Claimed · choice unknown':'Choose after claiming'}</option>
                {c.choices.map((choice,i)=><option key={i} value={i}>{choice}</option>)}
              </select>
            </label>}
          </div>;
        })}
      </details>;
    })}
    <details>
      <summary>League challenges{count===undefined?' · optional':' · '+count+'/8'}</summary>
      <p>Conquerors of Wraeclast · Check H in game. This count is shared across this companion’s characters.</p>
      <label>Challenges completed
        <select value={count??''} onChange={e=>challenges(e.target.value)}>
          <option value="">Off</option>
          {Array.from({length:9},(_,i)=><option key={i} value={i}>{i} / 8</option>)}
        </select>
      </label>
      {count!==undefined&&<p>{count===8?'All four Lordsworn pieces unlocked.':'Next Lordsworn piece at '+(2+2*Math.floor(count/2))+'/8.'}</p>}
    </details>
  </details>;
}
