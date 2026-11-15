import { describe, expect, it } from 'vitest';
import { BUDDY_KNOWLEDGE_PACKS, lookupBuddyKnowledge, matchBuddyKnowledgePack, type BuddyKnowledgeContext } from './buddyKnowledge';
import { WOW_335_KNOWLEDGE } from './buddyKnowledgeData/wow335';
import { MW4_DMZ_KNOWLEDGE } from './buddyKnowledgeData/mw4dmz';

const wow = (overrides: Partial<BuddyKnowledgeContext> = {}): BuddyKnowledgeContext => ({ gameTitle: 'World of Warcraft', version: '3.3.5a', playerClass: 'Hunter', playerLevel: 22, ...overrides });
const dmz = (overrides: Partial<BuddyKnowledgeContext> = {}): BuddyKnowledgeContext => ({ gameTitle: 'Call of Duty: Modern Warfare 4 DMZ', version: '2026 / Season 1 DMZ', ...overrides });

describe('versioned local knowledge selection', () => {
  it('exposes usable preset metadata and exact edition identities', () => {
    expect(BUDDY_KNOWLEDGE_PACKS).toHaveLength(2);
    for (const manifest of BUDDY_KNOWLEDGE_PACKS) {
      expect(manifest.gameTitle).toBeTruthy();expect(manifest.version).toBeTruthy();expect(manifest.revision).toBeTruthy();expect(manifest.coverage).toBeTruthy();
      expect(matchBuddyKnowledgePack({ gameTitle: manifest.gameTitle, version: manifest.version, packId: manifest.id })?.id).toBe(manifest.id);
    }
  });
  it.each([
    { gameTitle: 'Factorio', version: '3.3.5a' },
    { gameTitle: 'World of Warcraft', version: 'Retail' },
    { gameTitle: 'World of Warcraft', version: 'Wrath Classic 3.4.3' },
    { gameTitle: 'World of Warcraft', version: 'unknown' },
    { gameTitle: 'Modern Warfare II DMZ', version: '2022' },
    { gameTitle: 'Call of Duty DMZ', version: 'unknown' },
    { gameTitle: 'Modern Warfare 4 DMZ', version: '2026 / Season 2' },
    { gameTitle: 'Modern Warfare 4 DMZ', version: '2026 / Season 10' },
    { gameTitle: 'Modern Warfare 4 DMZ', version: '2027' },
  ])('does not leak a pack into another or ambiguous edition: %j', context => {
    expect(lookupBuddyKnowledge('Help me escape and find loot', context)).toEqual({ pack: null, hits: [], text: '' });
  });
  it('explicit pack choice cannot override a contradictory game/version', () => {
    expect(matchBuddyKnowledgePack(wow({ packId: 'cod-mw4-dmz-2026' }))).toBeNull();
    expect(matchBuddyKnowledgePack(dmz({ packId: 'wow-3.3.5a' }))).toBeNull();
  });
  it('custom rules require an explicit decision to consult baseline facts', () => {
    expect(matchBuddyKnowledgePack(wow({ ruleset: 'Living Azeroth custom' }))).toBeNull();
    const result=lookupBuddyKnowledge('Disengage', wow({ ruleset: 'Living Azeroth custom', allowBaselineRuleset: true }));
    expect(result.pack?.id).toBe('wow-3.3.5a');expect(result.text).toContain('custom-realm changes are unverified');
  });
});

describe('class mechanics and honest ability eligibility', () => {
  it('finds escape/control by intent without requiring the user to name a spell', () => {
    const result=lookupBuddyKnowledge('Help me get away and slow the enemy',wow());
    expect(result.hits.map(hit=>hit.title)).toEqual(expect.arrayContaining(['Concussive Shot','Wing Clip','Disengage','Freezing Trap']));
    expect(result.text).not.toContain('Feign Death');expect(result.text).not.toContain('Deterrence');expect(result.text).not.toContain('Frost Trap:');
    expect(result.hits.every(hit=>hit.status==='eligible-to-learn')).toBe(true);
    expect(result.text).toContain('learned and usable now are UNKNOWN');expect(result.text).toContain('Leaps backward and requires being in combat');
  });
  it('answers an explicit above-level ability with a warning rather than recommending it', () => {
    const result=lookupBuddyKnowledge('Can I use Feign Death?',wow());
    expect(result.hits[0]).toMatchObject({abilityId:'5384',status:'ineligible-warning'});
    expect(result.hits[0].text).toContain('level 30');expect(result.hits[0].text).toContain('confirmed level 22');expect(result.hits[0].text).toContain('do not recommend');
  });
  it('covers the live Steady Shot regression with the pinned level-50 training gate',()=>{
    const result=lookupBuddyKnowledge('Can I use Steady Shot?',wow());
    expect(result.hits[0]).toMatchObject({abilityId:'56641',title:'Steady Shot',status:'ineligible-warning'});
    expect(result.hits[0].text).toContain('Stock unlock is level 50, above the confirmed level 22');
    expect(lookupBuddyKnowledge('SteadyShot',wow()).hits[0].status).toBe('ineligible-warning');
    expect(lookupBuddyKnowledge('Which ability should I use in combat?',wow()).hits.some(hit=>hit.abilityId==='56641')).toBe(false);
    expect(lookupBuddyKnowledge('Steady Shot',wow({playerLevel:50})).hits[0].status).toBe('eligible-to-learn');
  });
  it('excludes explicitly unavailable options from general recommendations', () => {
    const context=wow({unavailableAbilityIds:[781,5116]});
    const general=lookupBuddyKnowledge('Help me get away',context);
    expect(general.hits.some(hit=>hit.abilityId==='781'||hit.abilityId==='5116')).toBe(false);
    expect(lookupBuddyKnowledge('Why can I not Disengage?',context).hits[0].status).toBe('unavailable-warning');
  });
  it('unknown class never floods generic advice with other classes spells', () => {
    expect(lookupBuddyKnowledge('How can I escape?',wow({playerClass:undefined,playerLevel:undefined})).hits).toEqual([]);
    const specific=lookupBuddyKnowledge('What is Disengage?',wow({playerClass:undefined,playerLevel:undefined}));
    expect(specific.hits[0].status).toBe('eligibility-unknown');expect(specific.text).toContain('not an available action');
    const subject=lookupBuddyKnowledge('How can a Hunter escape?',wow({playerClass:undefined,playerLevel:undefined}));
    expect(subject.hits.length).toBeGreaterThan(0);expect(subject.hits.every(hit=>hit.status==='eligibility-unknown')).toBe(true);
  });
  it('known class but unknown level remains conditional, not confirmed available', () => {
    const result=lookupBuddyKnowledge('Help me escape',wow({playerLevel:undefined}));
    expect(result.hits.length).toBeGreaterThan(0);expect(result.hits.every(hit=>hit.status==='eligibility-unknown')).toBe(true);
  });
  it('explicit learned confirmation never establishes present castability', () => {
    const result=lookupBuddyKnowledge('Disengage',wow({knownAbilityIds:[781]}));
    expect(result.hits[0].status).toBe('learned-usability-unknown');expect(result.hits[0].text).toContain('current cooldown, resources, form and target legality are unconfirmed');
  });
  it('filters to the confirmed class and handles French aliases without guessing identity', () => {
    const result=lookupBuddyKnowledge('Comment fuir et ralentir ?',wow({playerClass:'Chasseur'}));
    expect(result.hits.length).toBeGreaterThan(0);expect(result.hits.some(hit=>hit.title==='Blink')).toBe(false);
    expect(lookupBuddyKnowledge('Blink',wow()).hits).toEqual([]);
    const druid=lookupBuddyKnowledge('Dash',wow({playerClass:'Druid',playerLevel:26}));
    expect(druid.hits[0].text).toContain('Cat Form is a cast prerequisite');
  });
});

describe('MW4 DMZ facts remain isolated and scoped to published evidence', () => {
  it('uses the official 2026 rules for non-recharging Field Upgrades', () => {
    const result=lookupBuddyKnowledge('Will my Field Upgrades recharge?',dmz());
    expect(result.hits[0].id).toBe('mw4-field-upgrades');expect(result.hits[0].text).toContain('do not recharge');
    expect(result.hits[0].sources[0].url).toContain('/2026/06/');expect(result.text).not.toContain('Feign Death');
  });
  it('keeps wounded recovery distinct from full health or a guaranteed self revive', () => {
    const result=lookupBuddyKnowledge('What does the Tourniquet do?',dmz());
    expect(result.hits[0].id).toBe('mw4-tourniquet');expect(result.hits[0].text).toContain('wounded state');expect(result.hits[0].text).toContain('additional medical treatment');
  });
  it('does not invent classified X01 paths or import Building 21 mechanics', () => {
    const result=lookupBuddyKnowledge('How do I escape X01?',dmz());
    const fact=result.hits.find(hit=>hit.id==='mw4-x01')!;
    expect(fact.text).toContain('withholds detailed threats and escape steps');expect(fact.text).toContain('do not invent a route');expect(fact.sources[0].url).toContain('/2026/10/');
  });
});

describe('bounded retrieval and source provenance', () => {
  it('includes every source and limitation inside the caller-supplied hard budget', () => {
    for (const maxChars of [0,100,1000,1800,2800,4000]) {
      const result=lookupBuddyKnowledge('Hunter escape slow fight level training',wow(),{maxHits:3,maxChars});
      expect(result.text.length).toBeLessThanOrEqual(maxChars);expect(result.hits.length).toBeLessThanOrEqual(3);
      for(const hit of result.hits)for(const source of hit.sources)expect(result.text).toContain(source.url);
    }
  });
  it('enforces a six-hit ceiling even for malformed caller limits', () => {
    const result=lookupBuddyKnowledge('Hunter escape slow fight level training',wow({playerLevel:80}),{maxHits:Number.NaN,maxChars:Infinity});
    expect(result.hits.length).toBeLessThanOrEqual(6);expect(result.text.length).toBeLessThanOrEqual(4000);
  });
  it('preserves exact checked sources and local extraction identity per claim', () => {
    for(const pack of [WOW_335_KNOWLEDGE,MW4_DMZ_KNOWLEDGE]) {
      expect(new Set(pack.facts.map(fact=>fact.id)).size).toBe(pack.facts.length);
      for(const fact of pack.facts) {
        expect(fact.sourceIds.length).toBeGreaterThan(0);
        for(const id of fact.sourceIds)expect(pack.manifest.sources.find(source=>source.id===id)).toBeDefined();
      }
    }
    const local=WOW_335_KNOWLEDGE.manifest.sources.find(source=>source.id==='client-spells')!;
    expect(local.artifactSha256).toMatch(/^[a-f0-9]{64}$/);expect(local.url).toBe('local:Spell.dbc');
  });
  it('keeps no mutable player/query cache through profile changes or abandoned results', () => {
    const context=Object.freeze(wow());const before=JSON.stringify(context);
    const first=lookupBuddyKnowledge('Help me escape',context);
    const other=lookupBuddyKnowledge('Help me escape',wow({playerClass:'Mage',playerLevel:5}));
    expect(other.hits.some(hit=>hit.title==='Disengage')).toBe(false);
    expect(lookupBuddyKnowledge('Help me escape',context)).toEqual(first);expect(JSON.stringify(context)).toBe(before);
    expect(lookupBuddyKnowledge('Help me escape',{gameTitle:'Another game',version:'unknown'}).hits).toEqual([]);
  });
});
