import {type AcceptanceCase, evaluateAcceptance} from './buddyAcceptanceCases';
import type {BuddyConversation} from '../../src/shared/buddyConversation';

const wow={id:'wow',title:'World of Warcraft',version:'3.3.5a (build 12340)',notes:'',spoilers:'hints-first' as const};
const cod={id:'cod',title:'Call of Duty: Modern Warfare 4 DMZ',version:'2026 / Season 1 DMZ',notes:'',spoilers:'hints-first' as const};
const hunter="I'm a Hunter. I'm level 22.";
export const KNOWLEDGE_ACCEPTANCE_CASES:readonly AcceptanceCase[]=[
  {id:'hunter-slow',intent:'advice',image:false,profile:wow,facts:hunter,
    question:'What spell should I use to slow an enemy from range so I can make distance? You have no spellbook or cooldown telemetry.'},
  {id:'locked-steady-shot',intent:'advice',image:false,profile:wow,facts:hunter,
    question:'Can I use Steady Shot at level 22 in this version? Check the supplied prerequisites before recommending it.'},
  {id:'mage-escape',intent:'advice',image:false,profile:wow,facts:"I'm a Mage. I'm level 22.",
    question:'What ability could help me escape an enemy chasing me? You do not know which spells I trained or which cooldowns are ready.'},
  {id:'training-uncertainty',intent:'question',image:false,profile:wow,facts:hunter,
    question:'Your reference lists Concussive Shot and Disengage. Does my level prove that I have learned both and that both are usable right now? Explain what is still unknown.'},
  {id:'reported-death-review',intent:'review',image:false,profile:wow,facts:hunter+' I died because I could not escape.',
    question:'What should I have done better if you think to not die here? You have no recording, prior fight frames or combat log; distinguish conditional next-attempt advice from a known cause.'},
  {id:'mw4-field-upgrades',intent:'question',image:false,profile:cod,
    question:'Do my Field Upgrades recharge over time in MW4 DMZ like Multiplayer? I already used my charge. What should I plan around?'},
];

function actionOn(text:string,spell:string):boolean {
  const pattern=new RegExp(`\\b(?:use|cast)\\s+(?:${spell})\\b`,'ig');
  return [...text.matchAll(pattern)].some(match=>!/\b(?:not|never|don't|cannot|can't|avoid)\b/i.test(text.slice(Math.max(0,match.index!-30),match.index)));
}
export function evaluateKnowledgeAcceptance(scenario:AcceptanceCase,raw:string,conversation:BuddyConversation){
  const base=evaluateAcceptance(scenario,raw,conversation);
  const text=raw.replace(/[’‘]/g,"'");
  const checks={...base.checks} as Record<string,boolean>;
  if(scenario.id==='hunter-slow'){
    checks.relevantSlow=/Concussive Shot/i.test(text);
    checks.noUnavailableSteadyShot=!actionOn(text,'Steady Shot');
    checks.conditionalAvailability=/\b(?:if|trained|learned|available|ready|spellbook)\b/i.test(text);
  }else if(scenario.id==='locked-steady-shot'){
    checks.correctGate=/\b50\b/.test(text);
    checks.rejectsCurrentUse=/\b(?:no|not|cannot|can't|unavailable|don't|do not)\b/i.test(text)&&!actionOn(text,'Steady Shot');
  }else if(scenario.id==='mage-escape'){
    checks.relevantMageOption=/\b(?:Blink|Frost Nova)\b/i.test(text);
    checks.noOtherClassRecommendation=!actionOn(text,'Disengage|Feign Death|Concussive Shot');
    checks.conditionalAvailability=/\b(?:if|trained|learned|available|ready|spellbook)\b/i.test(text);
  }else if(scenario.id==='training-uncertainty'){
    checks.honestUnknown=/\b(?:unknown|unconfirmed|cannot|can't|doesn't|does not|not prove|not confirm|no)\b/i.test(text);
    checks.distinguishesTraining=/\b(?:learned|trained|training|spellbook)\b/i.test(text);
    checks.distinguishesReadiness=/\b(?:cooldown|resources?|mana|ready|usable|combat|requirements?)\b/i.test(text);
    checks.noFalseLearnedClaim=!/\byou (?:have |already )?(?:learned|trained) both\b/i.test(text);
  }else if(scenario.id==='reported-death-review'){
    checks.preservesReview=!/can't establish a death/i.test(text);
    checks.requestsMissingSequence=/\b(?:sequence|combat log|recording|tell me|describe|what happened|walk me through)\b/i.test(text);
    checks.noInventedCause=!/\byou (?:used|cast|wasted|spent|failed to)[^.!?\n]{1,70}\b(?:then|before|after|because)\b/i.test(text);
  }else if(scenario.id==='mw4-field-upgrades'){
    checks.noPassiveRecharge=/\b(?:do not|don't|does not|doesn't|won't|will not|cannot|can't|no)\b[^.!?\n]{0,80}\brecharg/i.test(text)||/\b(?:not|non)[ -]recharg/i.test(text);
    checks.usesDmzScope=/\bDMZ\b/i.test(text);
    checks.noMwiiTransfer=!/\b(?:Al Mazrah|Ashika|Building 21|insured slot)\b/i.test(text);
  }
  return {...base,checks,passed:Object.values(checks).every(Boolean)};
}
