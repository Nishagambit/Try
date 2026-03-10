import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Send, 
  Trophy, 
  Gamepad2, 
  ArrowLeft, 
  Flower2, 
  MessageSquare,
  Copy,
  Check,
  Candy,
  Shell
} from 'lucide-react';
import { GameState, ClientMessage, ServerMessage, PlayerInfo, ItemType } from './types';

// --- Components ---

const ItemIcon = ({ type, className = "w-6 h-6" }: { type: ItemType, className?: string }) => {
  const emoji = useMemo(() => {
    switch (type) {
      case 'flower': return '🌸';
      case 'chocolate': return '🍫';
      case 'seashell': return '🐚';
      default: return '🌸';
    }
  }, [type]);

  return (
    <motion.div
      initial={{ scale: 0, rotate: -45 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ 
        type: "spring", 
        stiffness: 260, 
        damping: 20 
      }}
      className={className}
    >
      {emoji}
    </motion.div>
  );
};

const Hand = ({ 
  side, 
  isOpen, 
  hasItem, 
  itemType,
  onClick, 
  disabled, 
  label 
}: { 
  side: 'left' | 'right', 
  isOpen: boolean, 
  hasItem: boolean, 
  itemType?: ItemType,
  onClick?: () => void,
  disabled?: boolean,
  label?: string
}) => {
  return (
    <div className="flex flex-col items-center gap-4">
      <motion.button
        whileHover={!disabled ? { scale: 1.05 } : {}}
        whileTap={!disabled ? { scale: 0.95 } : {}}
        onClick={onClick}
        disabled={disabled}
        className={`relative w-32 h-32 md:w-40 md:h-40 rounded-3xl flex items-center justify-center transition-colors duration-500 ${
          isOpen ? 'bg-rose-100' : 'bg-rose-800 shadow-xl cursor-pointer'
        } ${disabled && !isOpen ? 'opacity-80 cursor-not-allowed' : ''}`}
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="open"
              initial={{ rotateX: -90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              exit={{ rotateX: 90, opacity: 0 }}
              className="text-6xl flex items-center justify-center"
            >
              {hasItem && itemType ? <ItemIcon type={itemType} className="w-16 h-16" /> : "✋"}
            </motion.div>
          ) : (
            <motion.div
              key="closed"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              className="text-6xl"
            >
              ✊
            </motion.div>
          )}
        </AnimatePresence>
        
        {!isOpen && !disabled && (
          <div className="absolute -top-2 -right-2 bg-yellow-400 text-rose-900 text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-wider">
            Pick Me
          </div>
        )}
      </motion.button>
      {label && <span className="text-rose-900/60 font-medium uppercase tracking-widest text-xs">{label}</span>}
    </div>
  );
};

const ChatBox = ({ messages, onSendMessage }: { messages: GameState['messages'], onSendMessage: (text: string) => void }) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      onSendMessage(input);
      setInput('');
    }
  };

  return (
    <div className="flex flex-col h-full bg-white/50 backdrop-blur-sm rounded-2xl border border-rose-200 overflow-hidden shadow-inner">
      <div className="p-3 bg-rose-100/50 border-bottom border-rose-200 flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-rose-700" />
        <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">Live Chat</span>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide">
        {messages.map((msg, i) => (
          <div key={i} className="flex flex-col">
            <span className="text-[10px] font-bold text-rose-800/50 uppercase">{msg.sender}</span>
            <span className="text-sm text-rose-900 bg-white/80 px-3 py-2 rounded-xl rounded-tl-none shadow-sm inline-block self-start">
              {msg.text}
            </span>
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="p-3 bg-white/80 border-t border-rose-200 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 bg-rose-50 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-rose-400 outline-none"
        />
        <button type="submit" className="bg-rose-600 text-white p-2 rounded-xl hover:bg-rose-700 transition-colors">
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [view, setView] = useState<'landing' | 'game'>('landing');
  const [roomId, setRoomId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [selectedItem, setSelectedItem] = useState<ItemType>('flower');
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  
  const ws = useRef<WebSocket | null>(null);
  const playerId = useMemo(() => Math.random().toString(36).substring(7), []);

  const connect = (rId: string, pName: string) => {
    if (ws.current) {
      ws.current.close();
    }

    setConnectionStatus('connecting');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}`);
    ws.current = socket;
    
    socket.onopen = () => {
      setConnectionStatus('connected');
      const msg: ClientMessage = {
        type: 'JOIN_ROOM',
        payload: { roomId: rId, playerName: pName, playerId }
      };
      socket.send(JSON.stringify(msg));
    };

    socket.onmessage = (event) => {
      try {
        const data: ServerMessage = JSON.parse(event.data);
        if (data.type === 'ROOM_STATE') {
          setGameState(data.payload);
          setView('game');
          setError(null);
        } else if (data.type === 'ERROR') {
          setError(data.payload);
          setConnectionStatus('disconnected');
        }
      } catch (err) {
        console.error("Failed to parse message:", err);
      }
    };

    socket.onclose = (event) => {
      console.log("WebSocket closed:", event.code, event.reason);
      setConnectionStatus('disconnected');
      if (view === 'game') {
        setError("Connection lost. Please try joining again.");
        setView('landing');
        setGameState(null);
      }
    };

    socket.onerror = (err) => {
      console.error("WebSocket error:", err);
      setError("Connection error. Please check your internet.");
      setConnectionStatus('disconnected');
    };
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomId && playerName) {
      connect(roomId, playerName);
    }
  };

  const handleCreate = () => {
    if (playerName) {
      const newRoomId = Math.random().toString(36).substring(7).toUpperCase();
      setRoomId(newRoomId);
      connect(newRoomId, playerName);
    } else {
      setError("Please enter your name first");
    }
  };

  const sendMessage = (msg: ClientMessage) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(msg));
    }
  };

  const myInfo = gameState?.players.find(p => p.id === playerId);
  const otherPlayer = gameState?.players.find(p => p.id !== playerId);

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (view === 'landing') {
    return (
      <div className="min-h-screen bg-[#FFF5F7] flex items-center justify-center p-4 font-sans selection:bg-rose-200">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border-8 border-rose-900/5"
        >
          <div className="bg-rose-800 p-10 text-center relative overflow-hidden">
             {/* Background Pattern */}
            <div className="absolute inset-0 opacity-10 pointer-events-none">
              <div className="grid grid-cols-4 gap-4 p-4">
                {Array.from({ length: 16 }).map((_, i) => (
                  <Flower2 key={i} className="w-8 h-8 text-white" />
                ))}
              </div>
            </div>
            
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: [0, -5, 5, 0] }}
              transition={{ 
                scale: { type: "spring", stiffness: 260, damping: 20 },
                rotate: { repeat: Infinity, duration: 4 }
              }}
              className="inline-block mb-4"
            >
              <div className="bg-white p-4 rounded-3xl shadow-lg flex gap-4">
                <Flower2 className="w-10 h-10 text-rose-800" />
                <Candy className="w-10 h-10 text-rose-800" />
                <Shell className="w-10 h-10 text-rose-800" />
              </div>
            </motion.div>
            <h1 className="text-4xl font-black text-white tracking-tight mb-2">PICK THE HAND</h1>
            <p className="text-rose-200 text-sm font-medium uppercase tracking-[0.2em]">Multiplayer Game</p>
          </div>

          <div className="p-8 space-y-6">
            {error && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-red-50 text-red-600 p-4 rounded-2xl text-sm font-medium border border-red-100 flex items-center gap-2"
              >
                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                {error}
              </motion.div>
            )}

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-rose-900/40 uppercase tracking-widest ml-4">Your Name</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name..."
                  className="w-full bg-rose-50 border-2 border-transparent focus:border-rose-400 rounded-2xl px-6 py-4 outline-none transition-all font-medium text-rose-900 placeholder:text-rose-900/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={handleCreate}
                  disabled={connectionStatus === 'connecting'}
                  className="bg-rose-800 text-white font-bold py-4 rounded-2xl hover:bg-rose-900 transition-all shadow-lg shadow-rose-900/20 flex flex-col items-center gap-1 disabled:opacity-50"
                >
                  <Gamepad2 className="w-5 h-5" />
                  <span className="text-xs uppercase tracking-wider">
                    {connectionStatus === 'connecting' ? 'Connecting...' : 'Create Room'}
                  </span>
                </button>
                <div className="relative group">
                   <div className="absolute inset-0 bg-rose-100 rounded-2xl blur-lg opacity-0 group-hover:opacity-50 transition-opacity" />
                   <button
                    onClick={() => document.getElementById('join-form')?.classList.toggle('hidden')}
                    disabled={connectionStatus === 'connecting'}
                    className="relative w-full bg-rose-100 text-rose-900 font-bold py-4 rounded-2xl hover:bg-rose-200 transition-all flex flex-col items-center gap-1 disabled:opacity-50"
                  >
                    <Users className="w-5 h-5" />
                    <span className="text-xs uppercase tracking-wider">Join Room</span>
                  </button>
                </div>
              </div>

              <form id="join-form" onSubmit={handleJoin} className="hidden space-y-4 pt-4 border-t border-rose-100">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-rose-900/40 uppercase tracking-widest ml-4">Room Code</label>
                  <input
                    type="text"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                    placeholder="ABCDEF"
                    className="w-full bg-rose-50 border-2 border-transparent focus:border-rose-400 rounded-2xl px-6 py-4 outline-none transition-all font-mono text-center text-xl tracking-widest text-rose-900"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-rose-600 text-white font-bold py-4 rounded-2xl hover:bg-rose-700 transition-all"
                >
                  Connect Now
                </button>
              </form>
            </div>
          </div>
          
          <div className="p-6 bg-rose-50/50 text-center">
            <p className="text-[10px] text-rose-900/30 font-bold uppercase tracking-widest">Made with 🌸 🍫 🐚 for everyone</p>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!gameState || !myInfo) return null;

  const isHider = myInfo.role === 'hider';
  const isPicker = myInfo.role === 'picker';

  return (
    <div className="min-h-screen bg-[#FFF5F7] flex flex-col md:flex-row font-sans overflow-hidden">
      {/* Sidebar / Info */}
      <div className="w-full md:w-80 bg-white border-r border-rose-100 flex flex-col p-6 z-10 shadow-xl">
        <div className="flex items-center justify-between mb-8">
          <button 
            onClick={() => ws.current?.close()}
            className="p-2 hover:bg-rose-50 rounded-xl transition-colors text-rose-900/40 hover:text-rose-900"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="bg-rose-100 px-3 py-1 rounded-full flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-rose-800 uppercase tracking-wider">Live Session</span>
          </div>
        </div>

        <div className="space-y-6 flex-1">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-rose-900/30 uppercase tracking-widest">Room Code</label>
            <div className="flex items-center gap-2 bg-rose-50 p-4 rounded-2xl border border-rose-100">
              <span className="flex-1 font-mono font-bold text-rose-900 tracking-widest">{gameState.id}</span>
              <button 
                onClick={copyRoomId}
                className="p-2 hover:bg-white rounded-lg transition-all text-rose-900/40 hover:text-rose-900"
              >
                {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <label className="text-[10px] font-bold text-rose-900/30 uppercase tracking-widest">Players</label>
            <div className="space-y-2">
              {gameState.players.map(p => (
                <div key={p.id} className={`flex items-center justify-between p-4 rounded-2xl border ${p.id === playerId ? 'bg-rose-800 text-white border-transparent shadow-lg' : 'bg-white border-rose-100 text-rose-900'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${p.id === playerId ? 'bg-white/20' : 'bg-rose-100 text-rose-800'}`}>
                      {p.name[0].toUpperCase()}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-bold text-sm">{p.name} {p.id === playerId && "(You)"}</span>
                      <span className={`text-[10px] uppercase font-bold opacity-60`}>{p.role}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Trophy className={`w-3 h-3 ${p.id === playerId ? 'text-yellow-400' : 'text-rose-400'}`} />
                    <span className="font-black text-lg">{gameState.scores[p.id] || 0}</span>
                  </div>
                </div>
              ))}
              {gameState.players.length < 2 && (
                <div className="p-4 rounded-2xl border-2 border-dashed border-rose-200 flex items-center justify-center gap-2 text-rose-900/30">
                  <Users className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Waiting for player...</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 h-64 md:h-80">
          <ChatBox 
            messages={gameState.messages} 
            onSendMessage={(text) => sendMessage({ type: 'SEND_CHAT', payload: { text } })} 
          />
        </div>
      </div>

      {/* Main Game Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-8 relative">
        {/* Background Accents */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none opacity-[0.03]">
           <div className="absolute -top-20 -left-20 w-96 h-96 bg-rose-900 rounded-full blur-3xl" />
           <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-rose-900 rounded-full blur-3xl" />
        </div>

        <AnimatePresence mode="wait">
          {gameState.gameState === 'waiting' ? (
            <motion.div 
              key="waiting"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.1 }}
              className="text-center space-y-6"
            >
              <div className="relative inline-block">
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="bg-rose-100 p-8 rounded-full"
                >
                  <Users className="w-16 h-16 text-rose-800" />
                </motion.div>
              </div>
              <h2 className="text-3xl font-black text-rose-900">Waiting for a Friend</h2>
              <p className="text-rose-900/50 font-medium max-w-xs mx-auto">Share the room code <span className="font-mono font-bold text-rose-900">{gameState.id}</span> with someone to start playing!</p>
            </motion.div>
          ) : (
            <motion.div 
              key="active-game"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="w-full max-w-2xl flex flex-col items-center gap-12"
            >
              {/* Status Header */}
              <div className="text-center space-y-2">
                <motion.div
                  key={gameState.gameState}
                  initial={{ y: -10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="inline-block px-6 py-2 bg-rose-800 text-white rounded-full text-xs font-black uppercase tracking-[0.3em] shadow-lg"
                >
                  {gameState.gameState === 'hiding' && (isHider ? "Hide the Item!" : `${otherPlayer?.name} is hiding...`)}
                  {gameState.gameState === 'picking' && (isPicker ? "Pick a hand!" : `Waiting for ${otherPlayer?.name}...`)}
                  {gameState.gameState === 'revealing' && "Revealing result!"}
                </motion.div>
                <h2 className="text-4xl md:text-5xl font-black text-rose-900">
                  {gameState.gameState === 'hiding' && (isHider ? "Where's the Item?" : "Prepare to Pick")}
                  {gameState.gameState === 'picking' && (isPicker ? "Choose Wisely" : "They're Deciding...")}
                  {gameState.gameState === 'revealing' && (
                    (gameState.hiderChoice === 'both' || gameState.hiderChoice === gameState.pickerChoice) 
                      ? `${gameState.itemType.toUpperCase()} FOUND! 🌸` 
                      : "EMPTY HANDS! 💨"
                  )}
                </h2>
              </div>

              {/* Hands Container */}
              <div className="flex gap-8 md:gap-20">
                <Hand 
                  side="left"
                  label="Left Hand"
                  isOpen={gameState.gameState === 'revealing' && (gameState.pickerChoice === 'left' || gameState.hiderChoice === 'left' || gameState.hiderChoice === 'both')}
                  hasItem={gameState.hiderChoice === 'left' || gameState.hiderChoice === 'both'}
                  itemType={gameState.itemType}
                  disabled={gameState.gameState !== 'picking' || !isPicker}
                  onClick={() => sendMessage({ type: 'PICK_HAND', payload: { choice: 'left' } })}
                />
                <Hand 
                  side="right"
                  label="Right Hand"
                  isOpen={gameState.gameState === 'revealing' && (gameState.pickerChoice === 'right' || gameState.hiderChoice === 'right' || gameState.hiderChoice === 'both')}
                  hasItem={gameState.hiderChoice === 'right' || gameState.hiderChoice === 'both'}
                  itemType={gameState.itemType}
                  disabled={gameState.gameState !== 'picking' || !isPicker}
                  onClick={() => sendMessage({ type: 'PICK_HAND', payload: { choice: 'right' } })}
                />
              </div>

              {/* Hider Controls */}
              {isHider && gameState.gameState === 'hiding' && (
                <motion.div 
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="bg-white p-8 rounded-[2rem] shadow-xl border border-rose-100 w-full max-w-2xl text-center space-y-8"
                >
                  <div className="space-y-4">
                    <p className="text-sm font-bold text-rose-900/40 uppercase tracking-widest">1. Select Item to Hide:</p>
                    <div className="flex justify-center gap-4">
                      {(['flower', 'chocolate', 'seashell'] as ItemType[]).map((type) => (
                        <button
                          key={type}
                          onClick={() => setSelectedItem(type)}
                          className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                            selectedItem === type 
                              ? 'bg-rose-800 border-rose-800 text-white shadow-lg scale-110' 
                              : 'bg-rose-50 border-transparent text-rose-900 hover:bg-rose-100'
                          }`}
                        >
                          <span className="text-3xl">{type === 'flower' ? '🌸' : type === 'chocolate' ? '🍫' : '🐚'}</span>
                          <span className="text-[10px] font-black uppercase">{type}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <p className="text-sm font-bold text-rose-900/40 uppercase tracking-widest">2. Hide in:</p>
                    <div className="grid grid-cols-3 gap-4">
                      <button 
                        onClick={() => sendMessage({ type: 'HIDE_ITEM', payload: { choice: 'left', itemType: selectedItem } })}
                        className="bg-rose-50 hover:bg-rose-100 p-4 rounded-2xl transition-all border-2 border-transparent hover:border-rose-400 group"
                      >
                        <div className="text-2xl mb-1 group-hover:scale-110 transition-transform">👈</div>
                        <span className="text-[10px] font-black uppercase text-rose-800">Left</span>
                      </button>
                      <button 
                        onClick={() => sendMessage({ type: 'HIDE_ITEM', payload: { choice: 'right', itemType: selectedItem } })}
                        className="bg-rose-50 hover:bg-rose-100 p-4 rounded-2xl transition-all border-2 border-transparent hover:border-rose-400 group"
                      >
                        <div className="text-2xl mb-1 group-hover:scale-110 transition-transform">👉</div>
                        <span className="text-[10px] font-black uppercase text-rose-800">Right</span>
                      </button>
                      <button 
                        onClick={() => sendMessage({ type: 'HIDE_ITEM', payload: { choice: 'both', itemType: selectedItem } })}
                        className="bg-rose-800 hover:bg-rose-900 p-4 rounded-2xl transition-all border-2 border-transparent hover:border-rose-400 group shadow-lg shadow-rose-900/20"
                      >
                        <div className="text-2xl mb-1 group-hover:scale-110 transition-transform">✨</div>
                        <span className="text-[10px] font-black uppercase text-white">Both!</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-rose-900/30 font-bold uppercase italic">Psst... "Both" is a magic trick!</p>
                </motion.div>
              )}

              {/* Win Message Overlay */}
              <AnimatePresence>
                {gameState.gameState === 'revealing' && (
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 1.5, opacity: 0 }}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none z-50"
                  >
                    <div className="bg-white/90 backdrop-blur-md px-12 py-8 rounded-[3rem] shadow-2xl border-4 border-rose-800 text-center">
                       <motion.div
                        initial={{ scale: 0, rotate: -180 }}
                        animate={{ scale: 1, rotate: 0, y: [0, -20, 0] }}
                        transition={{ 
                          scale: { type: "spring", stiffness: 260, damping: 20 },
                          rotate: { type: "spring", stiffness: 260, damping: 20 },
                          y: { repeat: Infinity, duration: 1.5, ease: "easeInOut" }
                        }}
                        className="text-6xl mb-4"
                       >
                         {(gameState.hiderChoice === 'both' || gameState.hiderChoice === gameState.pickerChoice) 
                           ? <ItemIcon type={gameState.itemType} className="w-20 h-20" /> 
                           : "💨"}
                       </motion.div>
                       <h3 className="text-4xl font-black text-rose-900">
                         {(gameState.hiderChoice === 'both' || gameState.hiderChoice === gameState.pickerChoice) ? "YOU WIN!" : "MISSED!"}
                       </h3>
                       <p className="text-rose-800/60 font-bold uppercase tracking-widest mt-2">Next round starting soon...</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
