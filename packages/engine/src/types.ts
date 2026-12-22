export type LineOrientation = 'h' | 'v';

export interface Move {
  orientation: LineOrientation;
  row: number;
  col: number;
}

export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type GameVariant = 'classic' | 'random-start';

export interface PlayerInfo {
  id: string;
  name: string;
  initial: string;
  color: string;
  isAI?: boolean;
  aiDifficulty?: AIDifficulty;
  connected?: boolean;
}

export interface GameConfig {
  boxRows: number;
  boxCols: number;
  variant: GameVariant;
  blitzSeconds: number | null;
  totalClockSeconds?: number | null;
  players: PlayerInfo[];
}

export interface BoxCell {
  ownerId: string;
  closedAtMove: number;
}

export interface LastMoveInfo extends Move {
  playerId: string;
  closedBoxes: { row: number; col: number }[];
  extraTurn: boolean;
}

export interface GameState {
  boxRows: number;
  boxCols: number;
  variant: GameVariant;
  blitzSeconds: number | null;
  totalClockSeconds?: number | null;
  clockMsByPlayer?: Record<string, number> | null;
  clockUpdatedAt?: number | null;
  players: PlayerInfo[];
  /** Horizontal lines: (boxRows + 1) rows x boxCols cols. Value is playerId, 'neutral', or null */
  hLines: (string | null)[][];
  /** Vertical lines: boxRows rows x (boxCols + 1) cols. Value is playerId, 'neutral', or null */
  vLines: (string | null)[][];
  /** Boxes: boxRows rows x boxCols cols */
  boxes: (BoxCell | null)[][];
  currentPlayerIndex: number;
  moveCount: number;
  currentStreak: number;
  maxStreakByPlayer: Record<string, number>;
  lastMove: LastMoveInfo | null;
  scores: Record<string, number>;
  status: 'playing' | 'finished';
  winnerIds: string[];
}

export type MoveResult =
  | {
      ok: true;
      state: GameState;
      closedBoxes: { row: number; col: number }[];
      extraTurn: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export const PEN_COLORS = [
  { id: 'blue', hex: '#1D4ED8', nameAr: 'أزرق ملكي', nameEn: 'Royal Blue' },
  { id: 'red', hex: '#DC2626', nameAr: 'أحمر ياقوتي', nameEn: 'Ruby Red' },
  { id: 'emerald', hex: '#059669', nameAr: 'أخضر زمردي', nameEn: 'Emerald Ink' },
  { id: 'violet', hex: '#7C3AED', nameAr: 'بنفسجي', nameEn: 'Deep Violet' },
  { id: 'orange', hex: '#EA580C', nameAr: 'برتقالي', nameEn: 'Burnt Orange' },
  { id: 'teal', hex: '#0D9488', nameAr: 'تركواز', nameEn: 'Teal Pen' },
  { id: 'magenta', hex: '#DB2777', nameAr: 'وردي غامق', nameEn: 'Magenta Gel' },
  { id: 'ink', hex: '#1E293B', nameAr: 'أسود حبر', nameEn: 'Charcoal Ink' },
] as const;

export const PRESET_GRIDS = [
  { id: '3x3', boxRows: 3, boxCols: 3, labelAr: '3×3 (سريع)', labelEn: '3×3 (Quick)' },
  { id: '4x4', boxRows: 4, boxCols: 4, labelAr: '4×4 (متوازن)', labelEn: '4×4 (Balanced)' },
  { id: '5x5', boxRows: 5, boxCols: 5, labelAr: '5×5 (كلاسيكي)', labelEn: '5×5 (Classic)' },
  { id: '6x6', boxRows: 6, boxCols: 6, labelAr: '6×6 (تكتيكي)', labelEn: '6×6 (Tactical)' },
] as const;
