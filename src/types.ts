export interface PlayerInfo {
  id: string;
  name: string;
  role: 'hider' | 'picker' | null;
}

export interface ChatMessage {
  sender: string;
  text: string;
  timestamp: number;
}

export type ItemType = 'flower' | 'chocolate' | 'seashell';

export interface GameState {
  id: string;
  gameState: 'waiting' | 'hiding' | 'picking' | 'revealing';
  scores: Record<string, number>;
  messages: ChatMessage[];
  players: PlayerInfo[];
  hiderChoice: 'left' | 'right' | 'both' | null;
  pickerChoice: 'left' | 'right' | null;
  itemType: ItemType;
}

export type ServerMessage = 
  | { type: 'ROOM_STATE'; payload: GameState }
  | { type: 'ERROR'; payload: string };

export type ClientMessage =
  | { type: 'JOIN_ROOM'; payload: { roomId: string; playerName: string; playerId: string } }
  | { type: 'HIDE_ITEM'; payload: { choice: 'left' | 'right' | 'both', itemType: ItemType } }
  | { type: 'PICK_HAND'; payload: { choice: 'left' | 'right' } }
  | { type: 'SEND_CHAT'; payload: { text: string } };
