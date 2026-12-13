import { describe, it, expect } from 'vitest';
import { buddyNeedsVisualDetail, buddyDetailPlan, BUDDY_DETAIL_MAX_TILES, BUDDY_DETAIL_EDGE } from './buddyVisual';

describe('Buddy visual question routing', () => {
  it.each([
    'Hey, what weapon am I having?',
    'Which weapon am I holding?',
    'What am I wearing?',
    'Which of these two should I equip?',
    'What would be the best quest to do after this?',
    'Can you read this tooltip?',
    'Inspect this view',
    'Inspect this view. Tell me about the history of weapons',
    'What should I do next?',
    'What does this talent do?',
    "What's my character's name?",
    'Can you tell me my character name?',
    'What is my char name?',
    'What is the name of my toon?',
    'What level am I?',
    'What class am I playing?',
    'Can you see my stats?',
    'Read the name at the top of the character panel',
    'Can you see this?',
    'Who am I targeting?',
    'Comment s’appelle mon personnage ?',
    'Quel est le nom de mon perso ?',
    'Quel niveau suis-je ?',
    'I think right now you can see it. Can you check?',
    'Can you see it now?',
    'Could you check again?',
    'And now?',
    'All right, do you see my screen, my dude?',
    'Do you see the rogue here?',
    'Do you think I can kill him?',
    "You don't see me in my screen right now?",
    'Can we win this fight?',
  ])('requests source detail for %s', text => expect(buddyNeedsVisualDetail(text)).toBe(true));
  it.each([
    'Ask me a trivia question',
    'What is your favorite game?',
    'Tell me about the history of weapons',
    'Who invented this weapon?',
    'I had a busy day at work',
    "Let's chat",
    "What's your name?",
    'Who is your favorite character?',
    'Tell me a joke about my character',
    'How can I improve my sleep?',
    'Which class would you play?',
  ])('does not request extra native crops for %s', text => expect(buddyNeedsVisualDetail(text)).toBe(false));
});

describe('Buddy detail image geometry', () => {
  it('keeps a 1080p source native and needs no extra tiles', () => {
    expect(buddyDetailPlan(1920, 1080, true)).toEqual({width:1920,height:1080,tiles:[]});
  });
  it('keeps referent views bounded to one overview', () => {
    expect(buddyDetailPlan(3840,2160,false)).toEqual({width:2560,height:1440,tiles:[]});
  });
  it('adds native text crops for a 1440p screen even when the overview is not resized',()=>{
    const plan=buddyDetailPlan(2560,1440,true);
    expect(plan.width).toBe(2560);expect(plan.height).toBe(1440);
    expect(plan.tiles).toHaveLength(4);
    expect(plan.tiles[0]).toEqual({x:0,y:0,width:1296,height:736});
    expect(plan.tiles.some(t=>t.x<=363&&t.y<=150&&t.x+t.width>=445&&t.y+t.height>=168)).toBe(true);
  });
  it('covers a complete 4K source with overlapping native crops, not enlarged thumbnails', () => {
    const plan=buddyDetailPlan(3840,2160,true);
    expect(plan.width).toBe(BUDDY_DETAIL_EDGE);
    expect(plan.height).toBe(1440);
    expect(plan.tiles).toHaveLength(4);
    expect(plan.tiles[0]).toEqual({x:0,y:0,width:1936,height:1096});
    expect(plan.tiles[3]).toEqual({x:1904,y:1064,width:1936,height:1096});
    for(const tile of plan.tiles){
      expect(tile.width).toBeLessThanOrEqual(BUDDY_DETAIL_EDGE);
      expect(tile.height).toBeLessThanOrEqual(BUDDY_DETAIL_EDGE);
      expect(tile.x+tile.width).toBeLessThanOrEqual(3840);
      expect(tile.y+tile.height).toBeLessThanOrEqual(2160);
    }
    // A tooltip crossing either cut is present in the overlapping native pixels.
    expect(plan.tiles[0].x+plan.tiles[0].width).toBeGreaterThan(plan.tiles[1].x);
    expect(plan.tiles[0].y+plan.tiles[0].height).toBeGreaterThan(plan.tiles[2].y);
    for(let y=0;y<2160;y+=32)for(let x=0;x<3840;x+=32){
      expect(plan.tiles.some(t=>x>=t.x&&x<t.x+t.width&&y>=t.y&&y<t.y+t.height)).toBe(true);
    }
  });
  it('never creates an unbounded tile set on oversized input',()=>{
    const plan=buddyDetailPlan(16384,8192,true);
    expect(plan.tiles.length).toBeLessThanOrEqual(BUDDY_DETAIL_MAX_TILES);
    expect(plan.width).toBe(2560);
  });
  it.each([[0,1080],[1920,0],[Infinity,1080],[NaN,1080]])('rejects invalid source dimensions', (w,h)=>{
    expect(()=>buddyDetailPlan(w,h,true)).toThrow('Invalid detail source dimensions');
  });
});

import {inspectionRect,inspectionTiles} from './buddyVisual';
describe('user-selected native regions',()=>{
 it('keeps small tooltip crops at source pixel resolution',()=>{expect(inspectionTiles(3840,2160,{x:.7,y:.7,width:.2,height:.2})).toEqual([{x:2688,y:1512,width:768,height:432}]);});
 it('clamps edge selections and never reads outside the selected source',()=>{const r=inspectionRect(1920,1080,{x:.9,y:.9,width:.5,height:.5});expect(r).toEqual({x:1728,y:972,width:192,height:108});});
 it('splits a full 4K area into at most four native crops',()=>{const tiles=inspectionTiles(3840,2160,{x:0,y:0,width:1,height:1});expect(tiles).toHaveLength(4);for(const t of tiles){expect(t.width).toBeLessThanOrEqual(2048);expect(t.x+t.width).toBeLessThanOrEqual(3840);expect(t.y+t.height).toBeLessThanOrEqual(2160);}});
 it('rejects empty and nonfinite coordinates',()=>{expect(()=>inspectionRect(100,100,{x:0,y:0,width:0,height:1})).toThrow();expect(()=>inspectionRect(100,100,{x:NaN,y:0,width:1,height:1})).toThrow();});
});
