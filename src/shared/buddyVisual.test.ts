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
    'What should I do next?',
    'What does this talent do?',
  ])('requests source detail for %s', text => expect(buddyNeedsVisualDetail(text)).toBe(true));
  it.each([
    'Ask me a trivia question',
    'What is your favorite game?',
    'Tell me about the history of weapons',
    'Who invented this weapon?',
    'I had a busy day at work',
    "Let's chat",
  ])('does not upload detailed pixels for %s', text => expect(buddyNeedsVisualDetail(text)).toBe(false));
});

describe('Buddy detail image geometry', () => {
  it('keeps a 1080p source native and needs no extra tiles', () => {
    expect(buddyDetailPlan(1920, 1080, true)).toEqual({width:1920,height:1080,tiles:[]});
  });
  it('keeps referent views bounded to one overview', () => {
    expect(buddyDetailPlan(3840,2160,false)).toEqual({width:2560,height:1440,tiles:[]});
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
