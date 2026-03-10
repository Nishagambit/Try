import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Player {
  id: string;
  name: string;
  role: 'hider' | 'picker' | null;
  ws: WebSocket;
}

interface Message {
  sender: string;
  text: string;
  timestamp: number;
}

interface Room {
  id: string;
  players: Player[];
  gameState: 'waiting' | 'hiding' | 'picking' | 'revealing';
  hiderChoice: 'left' | 'right' | 'both' | null;
  pickerChoice: 'left' | 'right' | null;
  itemType: 'flower' | 'chocolate' | 'seashell';
  scores: Record<string, number>;
  messages: Message[];
}

const rooms: Map<string, Room> = new Map();

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  const PORT = 3000;

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // WebSocket Logic
  wss.on('connection', (ws) => {
    let currentPlayer: { roomId: string; playerId: string } | null = null;
    let isAlive = true;

    ws.on('pong', () => {
      isAlive = true;
    });

    const interval = setInterval(() => {
      if (isAlive === false) {
        return ws.terminate();
      }
      isAlive = false;
      ws.ping();
    }, 30000);

    ws.on('message', (data) => {
      const message = JSON.parse(data.toString());
      const { type, payload } = message;

      switch (type) {
        case 'JOIN_ROOM': {
          const { roomId, playerName, playerId } = payload;
          let room = rooms.get(roomId);

          if (!room) {
            room = {
              id: roomId,
              players: [],
              gameState: 'waiting',
              hiderChoice: null,
              pickerChoice: null,
              itemType: 'flower',
              scores: {},
              messages: [],
            };
            rooms.set(roomId, room);
          }

          if (room.players.length >= 2) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: 'Room is full' }));
            return;
          }

          const role = room.players.length === 0 ? 'hider' : 'picker';
          const newPlayer: Player = { id: playerId, name: playerName, role, ws };
          room.players.push(newPlayer);
          room.scores[playerId] = 0;
          currentPlayer = { roomId, playerId };

          if (room.players.length === 2) {
            room.gameState = 'hiding';
          }

          broadcastRoomState(room);
          break;
        }

        case 'HIDE_ITEM': {
          if (!currentPlayer) return;
          const room = rooms.get(currentPlayer.roomId);
          if (!room || room.gameState !== 'hiding') return;

          const player = room.players.find(p => p.id === currentPlayer?.playerId);
          if (player?.role !== 'hider') return;

          room.hiderChoice = payload.choice;
          room.itemType = payload.itemType;
          room.gameState = 'picking';
          broadcastRoomState(room);
          break;
        }

        case 'PICK_HAND': {
          if (!currentPlayer) return;
          const room = rooms.get(currentPlayer.roomId);
          if (!room || room.gameState !== 'picking') return;

          const player = room.players.find(p => p.id === currentPlayer?.playerId);
          if (player?.role !== 'picker') return;

          room.pickerChoice = payload.choice;
          room.gameState = 'revealing';

          // Calculate score
          const isWin = room.hiderChoice === 'both' || room.hiderChoice === room.pickerChoice;
          if (isWin) {
            room.scores[player.id] = (room.scores[player.id] || 0) + 1;
          }

          broadcastRoomState(room);

          // Auto reset after 3 seconds
          setTimeout(() => {
            if (rooms.has(room.id)) {
              room.gameState = 'hiding';
              room.hiderChoice = null;
              room.pickerChoice = null;
              broadcastRoomState(room);
            }
          }, 4000);
          break;
        }

        case 'SEND_CHAT': {
          if (!currentPlayer) return;
          const room = rooms.get(currentPlayer.roomId);
          if (!room) return;

          const player = room.players.find(p => p.id === currentPlayer?.playerId);
          if (!player) return;

          const chatMsg: Message = {
            sender: player.name,
            text: payload.text,
            timestamp: Date.now(),
          };
          room.messages.push(chatMsg);
          if (room.messages.length > 50) room.messages.shift();

          broadcastRoomState(room);
          break;
        }
      }
    });

    ws.on('close', () => {
      clearInterval(interval);
      if (currentPlayer) {
        const room = rooms.get(currentPlayer.roomId);
        if (room) {
          room.players = room.players.filter(p => p.id !== currentPlayer?.playerId);
          if (room.players.length === 0) {
            rooms.delete(room.id);
          } else {
            room.gameState = 'waiting';
            // If hider left, make the remaining player hider? 
            // For simplicity, just reset to waiting
            room.players[0].role = 'hider';
            broadcastRoomState(room);
          }
        }
      }
    });
  });

  function broadcastRoomState(room: Room) {
    const state = {
      id: room.id,
      gameState: room.gameState,
      scores: room.scores,
      messages: room.messages,
      players: room.players.map(p => ({ id: p.id, name: p.name, role: p.role })),
      itemType: room.itemType,
      // Only send choices if revealing
      hiderChoice: room.gameState === 'revealing' ? room.hiderChoice : null,
      pickerChoice: room.pickerChoice,
    };

    const data = JSON.stringify({ type: 'ROOM_STATE', payload: state });
    room.players.forEach(p => {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(data);
      }
    });
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
