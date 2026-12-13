/** Bounded source-detail policy shared by capture, prompting and tests. */
import {buddyQuickIntent} from './buddySession';
import {buddyIntent} from './buddyConversation';
export const BUDDY_CAPTURE_WIDTH = 3840;
export const BUDDY_CAPTURE_HEIGHT = 2160;
export const BUDDY_DETAIL_EDGE = 2560;
export const BUDDY_TILE_EDGE = 2048;
export const BUDDY_DETAIL_MAX_TILES = 4;
export const BUDDY_DETAIL_MAX_DATA_URL = 8_000_000;

/** Native-crop routing only. Ordinary shared Buddy speech still gets a current overview. */
export function buddyNeedsVisualDetail(text: string): boolean {
  if(buddyIntent(text)==='opinion')return false;
  if(buddyQuickIntent(text))return true;
  const question = text.trim().toLowerCase().replace(/[’‘]/g, "'");
  if (/\b(?:do|can|could) you (?:see|watch|spot)\b|\b(?:on|in) (?:my |the )?screen\b/.test(question)) return true;
  if (/\b(?:(?:can|could) (?:i|we)|(?:think|whether) (?:i|we) (?:can|could)) (?:kill|beat|defeat|win|survive)\b|\bam i doing (?:good|well|okay|ok)\b/.test(question)) return true;
  // An explicit request to inspect/read the shared view wins over topic words.
  if (/\b(?:inspect|look at|on (?:my |the )?screen|tooltip|inventory|quest log|read (?:this|that|the|my)|(?:can|could) you (?:see|read) (?:it|this|that)|(?:see|check|read) (?:it|this|that) (?:now|again))\b/.test(question)) return true;
  if (/\b(?:you can see it|can you check|could you check|check again|and now)\s*[.!?]*$/.test(question)) return true;
  if (/\b(?:trivia|jokes?|banter|favorite|favourite|historically|history of|who invented)\b/.test(question)) return false;
  if (/\b(?:what am i (?:holding|wearing|using)|which (?:of )?(?:these|those|one).*(?:equip|wear|use)|what should i do next)\b/.test(question)) return true;
  if (/\b(?:what(?:'s| is) this|what(?:'s| is) that|this item|this one|who am i (?:targeting|playing as))\b/.test(question)) return true;
  // Include natural/non-native phrasings such as "what weapon am I having?".
  const gameObject = /\b(?:character|characters|char|toon|player|npc|pet|nameplate|level|class|race|stats|statistics|health|mana|weapon|weapons|gear|equipment|item|items|armor|armour|sword|staff|wand|bow|gun|quest|quests|objective|objectives|map|menu|label|labels|talent|talents|spell|spells|ability|abilities|buff|debuff|inventory)\b/;
  const asksAboutObject = /\b(?:what|which|where|how|who|should|can you|could you|tell me|help|identify|read|equip|equipped|wearing|holding|having|do next)\b/;
  if (/\b(?:personnage|perso|niveau|classe|statistiques)\b/.test(question) && /\b(?:quel|quelle|quels|quelles|comment|combien|peux|pourrais|lis|lire|vois)\b/.test(question)) return true;
  return gameObject.test(question) && asksAboutObject.test(question);
}

export interface DetailRect { x: number; y: number; width: number; height: number; }
export interface BuddyDetailPlan {
  width: number;
  height: number;
  tiles: DetailRect[];
}

/** Overview preserves context. Native crops preserve text on 4K sources. */
export function buddyDetailPlan(sourceWidth: number, sourceHeight: number, includeTiles: boolean): BuddyDetailPlan {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
    throw new Error('Invalid detail source dimensions');
  }
  const sw = Math.round(sourceWidth), sh = Math.round(sourceHeight);
  const scale = Math.min(1, BUDDY_DETAIL_EDGE / Math.max(sw, sh));
  const plan: BuddyDetailPlan = { width: Math.max(1, Math.round(sw * scale)), height: Math.max(1, Math.round(sh * scale)), tiles: [] };
  if (!includeTiles || (sw <= BUDDY_TILE_EDGE && sh <= BUDDY_TILE_EDGE)) return plan;
  let cols = Math.ceil(sw / BUDDY_TILE_EDGE), rows = Math.ceil(sh / BUDDY_TILE_EDGE);
  // Unsupported oversized sources keep the overview rather than silently claiming full native coverage.
  if (cols * rows > BUDDY_DETAIL_MAX_TILES) return plan;
  // A 1440p overview can remain native yet still contain tiny HUD text.
  // Split the other axis too so the crops isolate readable portions of it.
  if (cols === 2 && rows === 1 && sh > BUDDY_TILE_EDGE / 2) rows = 2;
  if (rows === 2 && cols === 1 && sw > BUDDY_TILE_EDGE / 2) cols = 2;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // A small overlap makes text crossing a tile boundary readable in one crop.
      const x = Math.max(0, Math.floor(col * sw / cols) - 16);
      const y = Math.max(0, Math.floor(row * sh / rows) - 16);
      const right = Math.min(sw, Math.ceil((col + 1) * sw / cols) + 16);
      const bottom = Math.min(sh, Math.ceil((row + 1) * sh / rows) + 16);
      plan.tiles.push({ x, y, width: right - x, height: bottom - y });
    }
  }
  return plan;
}

/** Normalized coordinates are local UI data; snapshots never widen the shared source. */
export interface InspectionRegion { x: number; y: number; width: number; height: number; }
export function inspectionRect(width: number, height: number, region: InspectionRegion): DetailRect {
  if (![width,height,region.x,region.y,region.width,region.height].every(Number.isFinite) || width < 1 || height < 1 || region.width <= 0 || region.height <= 0) throw new Error('Invalid inspection region');
  const x = Math.max(0, Math.min(width - 1, Math.floor(region.x * width)));
  const y = Math.max(0, Math.min(height - 1, Math.floor(region.y * height)));
  const right = Math.max(x + 1, Math.min(width, Math.ceil((region.x + region.width) * width)));
  const bottom = Math.max(y + 1, Math.min(height, Math.ceil((region.y + region.height) * height)));
  return {x, y, width: right - x, height: bottom - y};
}
export function inspectionTiles(width: number, height: number, region: InspectionRegion): DetailRect[] {
  const rect = inspectionRect(width,height,region);
  const split = buddyDetailPlan(rect.width, rect.height, true);
  return split.tiles.length ? split.tiles.map(t=>({...t,x:t.x+rect.x,y:t.y+rect.y})) : [rect];
}
