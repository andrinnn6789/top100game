import React, { useState, useEffect } from 'react';
import { Users, Plus, LogIn, Trophy, Zap, Star, AlertCircle, Wifi, WifiOff } from 'lucide-react';

// SignalR Service direkt in die Komponente eingebaut
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

class SignalRService {
  constructor() {
    this.connection = null;
    this.isConnected = false;
    this.callbacks = new Map();
  }

  async connect(baseUrl = 'https://brilliant-wholeness-production-5f2b.up.railway.app') {
    try {
      this.connection = new HubConnectionBuilder()
        .withUrl(`${baseUrl}/gameHub`)
        .withAutomaticReconnect()
        .configureLogging(LogLevel.Information)
        .build();

      this.setupEventListeners();
      await this.connection.start();
      this.isConnected = true;
      console.log('✅ SignalR Connected');
      return true;
    } catch (error) {
      console.error('❌ SignalR Connection failed:', error);
      this.isConnected = false;
      return false;
    }
  }

  setupEventListeners() {
    if (!this.connection) return;

    this.connection.on('LobbyCreated', (lobbyCode, playerId) => {
      console.log('🎮 Lobby created:', lobbyCode);
      this.trigger('lobbyCreated', { lobbyCode, playerId });
    });

    this.connection.on('JoinedLobby', (lobby, playerId) => {
      console.log('✅ Successfully joined lobby:', lobby.code);
      this.trigger('joinedLobby', { lobby, playerId });
    });

    this.connection.on('JoinLobbyError', (error) => {
      console.error('❌ Join lobby error:', error);
      this.trigger('joinLobbyError', { error });
    });

    this.connection.onreconnected((connectionId) => {
      console.log('🔄 SignalR Reconnected:', connectionId);
      this.isConnected = true;
      this.trigger('reconnected', { connectionId });
    });

    this.connection.onclose((error) => {
      console.log('🔌 SignalR Connection closed:', error);
      this.isConnected = false;
      this.trigger('disconnected', { error });
    });
  }

  async createLobby(playerName) {
    if (!this.isConnected || !this.connection) {
      throw new Error('SignalR connection not established');
    }
    await this.connection.invoke('CreateLobby', playerName);
  }

  async joinLobby(lobbyCode, playerName) {
    if (!this.isConnected || !this.connection) {
      throw new Error('SignalR connection not established');
    }
    await this.connection.invoke('JoinLobby', lobbyCode.toUpperCase(), playerName);
  }

  on(event, callback) {
    if (!this.callbacks.has(event)) {
      this.callbacks.set(event, []);
    }
    this.callbacks.get(event).push(callback);
  }

  off(event, callback) {
    if (this.callbacks.has(event)) {
      const callbacks = this.callbacks.get(event);
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  trigger(event, data) {
    if (this.callbacks.has(event)) {
      this.callbacks.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`❌ Error in callback for event ${event}:`, error);
        }
      });
    }
  }

  getConnectionState() {
    if (!this.connection) return 'Disconnected';
    return this.connection.state;
  }
}

// Singleton Instance
const signalRService = new SignalRService();

export default function EntryScreen({ onNavigateToLobby }) {
  const [activeTab, setActiveTab] = useState('join');
  const [playerName, setPlayerName] = useState('');
  const [lobbyCode, setLobbyCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // SignalR Verbindung beim Komponenten-Mount aufbauen
  useEffect(() => {
    const connectSignalR = async () => {
      try {
        const connected = await signalRService.connect();
        setIsConnected(connected);
      } catch (error) {
        console.error('SignalR connection failed:', error);
        setIsConnected(false);
      }
    };

    connectSignalR();

    // Event Listener registrieren
    const handleLobbyCreated = ({ lobbyCode, playerId }) => {
      setIsLoading(false);
      setSuccess(`Lobby ${lobbyCode} wurde erfolgreich erstellt!`);
      setError('');
      
      // Navigation zur Lobby
      const lobby = {
        code: lobbyCode,
        players: [{ id: playerId, name: playerName, isHost: true }],
        maxPlayers: 8,
        createdAt: new Date().toISOString(),
        isGameStarted: false
      };
      onNavigateToLobby(lobby, playerId);
    };

    const handleJoinedLobby = ({ lobby, playerId }) => {
      setIsLoading(false);
      setSuccess(`Erfolgreich Lobby ${lobby.code} beigetreten!`);
      setError('');
      
      // Navigation zur Lobby
      onNavigateToLobby(lobby, playerId);
    };

    const handleJoinLobbyError = ({ error }) => {
      setIsLoading(false);
      setError(error || 'Fehler beim Beitreten der Lobby');
      setSuccess('');
    };

    const handleReconnected = () => {
      setIsConnected(true);
      setError('');
      setSuccess('Verbindung wiederhergestellt!');
    };

    const handleDisconnected = () => {
      setIsConnected(false);
      setError('Verbindung zum Server verloren');
    };

    // Event Listener hinzufügen
    signalRService.on('lobbyCreated', handleLobbyCreated);
    signalRService.on('joinedLobby', handleJoinedLobby);
    signalRService.on('joinLobbyError', handleJoinLobbyError);
    signalRService.on('reconnected', handleReconnected);
    signalRService.on('disconnected', handleDisconnected);

    // Cleanup
    return () => {
      signalRService.off('lobbyCreated', handleLobbyCreated);
      signalRService.off('joinedLobby', handleJoinedLobby);
      signalRService.off('joinLobbyError', handleJoinLobbyError);
      signalRService.off('reconnected', handleReconnected);
      signalRService.off('disconnected', handleDisconnected);
    };
  }, []);

  const handleCreateGame = async () => {
    if (!playerName.trim()) {
      setError('Bitte gib einen Spielernamen ein');
      return;
    }

    if (!isConnected) {
      setError('Keine Verbindung zum Server');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      await signalRService.createLobby(playerName.trim());
    } catch (error) {
      setIsLoading(false);
      setError('Fehler beim Erstellen der Lobby: ' + error.message);
    }
  };

  const handleJoinGame = async () => {
    if (!playerName.trim()) {
      setError('Bitte gib einen Spielernamen ein');
      return;
    }

    if (!lobbyCode.trim()) {
      setError('Bitte gib einen Lobby-Code ein');
      return;
    }

    if (!isConnected) {
      setError('Keine Verbindung zum Server');
      return;
    }

    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      await signalRService.joinLobby(lobbyCode.trim(), playerName.trim());
    } catch (error) {
      setIsLoading(false);
      setError('Fehler beim Beitreten: ' + error.message);
    }
  };

  const isFormValid = () => {
    if (activeTab === 'join') {
      return playerName.trim() && lobbyCode.trim() && isConnected;
    }
    return playerName.trim() && isConnected;
  };

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 flex items-center justify-center p-4">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full opacity-20 animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-blue-500 rounded-full opacity-20 animate-pulse delay-1000"></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-pink-500 rounded-full opacity-10 animate-ping"></div>
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Connection Status */}
        <div className={`flex items-center justify-center mb-4 p-3 rounded-xl transition-all duration-300 ${
          isConnected 
            ? 'bg-green-500/20 border border-green-500/30' 
            : 'bg-red-500/20 border border-red-500/30'
        }`}>
          {isConnected ? (
            <>
              <Wifi className="w-5 h-5 text-green-400 mr-2" />
              <span className="text-green-400 text-sm">Mit Server verbunden</span>
            </>
          ) : (
            <>
              <WifiOff className="w-5 h-5 text-red-400 mr-2" />
              <span className="text-red-400 text-sm">Keine Serververbindung</span>
            </>
          )}
        </div>

        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full mb-6 shadow-2xl">
            <Trophy className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-2 bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">
            RankMaster
          </h1>
          <p className="text-purple-200 text-lg">
            Errate die Top 100 Rankings!
          </p>
        </div>

        {/* Error/Success Messages */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-xl flex items-center">
            <AlertCircle className="w-5 h-5 text-red-400 mr-3 flex-shrink-0" />
            <span className="text-red-400 text-sm">{error}</span>
            <button 
              onClick={clearMessages}
              className="ml-auto text-red-400 hover:text-red-300"
            >
              ×
            </button>
          </div>
        )}

        {success && (
          <div className="mb-6 p-4 bg-green-500/20 border border-green-500/30 rounded-xl flex items-center">
            <div className="w-5 h-5 bg-green-400 rounded-full mr-3 flex-shrink-0"></div>
            <span className="text-green-400 text-sm">{success}</span>
            <button 
              onClick={clearMessages}
              className="ml-auto text-green-400 hover:text-green-300"
            >
              ×
            </button>
          </div>
        )}

        {/* Main Card */}
        <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 shadow-2xl border border-white/20">
          {/* Tab Navigation */}
          <div className="flex bg-white/5 rounded-2xl p-1 mb-8">
            <button
              onClick={() => {
                setActiveTab('join');
                clearMessages();
              }}
              className={`flex-1 flex items-center justify-center py-3 px-4 rounded-xl font-medium transition-all duration-300 ${
                activeTab === 'join'
                  ? 'bg-gradient-to-r from-blue-500 to-purple-600 text-white shadow-lg transform scale-105'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <LogIn className="w-5 h-5 mr-2" />
              Beitreten
            </button>
            <button
              onClick={() => {
                setActiveTab('create');
                clearMessages();
              }}
              className={`flex-1 flex items-center justify-center py-3 px-4 rounded-xl font-medium transition-all duration-300 ${
                activeTab === 'create'
                  ? 'bg-gradient-to-r from-green-500 to-teal-600 text-white shadow-lg transform scale-105'
                  : 'text-white/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Plus className="w-5 h-5 mr-2" />
              Erstellen
            </button>
          </div>

          {/* Form */}
          <div className="space-y-6">
            {/* Player Name Input */}
            <div className="space-y-2">
              <label className="text-white font-medium text-sm">
                Spielername
              </label>
              <div className="relative">
                <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/50 w-5 h-5" />
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    setPlayerName(e.target.value);
                    clearMessages();
                  }}
                  placeholder="Dein Name..."
                  className="w-full bg-white/5 border border-white/20 rounded-xl py-4 pl-12 pr-4 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-300"
                  maxLength={20}
                />
              </div>
            </div>

            {/* Lobby Code Input (only for join) */}
            {activeTab === 'join' && (
              <div className="space-y-2">
                <label className="text-white font-medium text-sm">
                  Lobby Code
                </label>
                <div className="relative">
                  <Star className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/50 w-5 h-5" />
                  <input
                    type="text"
                    value={lobbyCode}
                    onChange={(e) => {
                      setLobbyCode(e.target.value.toUpperCase());
                      clearMessages();
                    }}
                    placeholder="ABCD123"
                    className="w-full bg-white/5 border border-white/20 rounded-xl py-4 pl-12 pr-4 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-300 font-mono text-center text-lg tracking-wider"
                    maxLength={7}
                  />
                </div>
              </div>
            )}

            {/* Action Button */}
            <button
              onClick={activeTab === 'join' ? handleJoinGame : handleCreateGame}
              disabled={!isFormValid() || isLoading}
              className={`w-full py-4 rounded-xl font-bold text-lg transition-all duration-300 transform ${
                !isFormValid() || isLoading
                  ? 'bg-gray-600 text-gray-400 cursor-not-allowed'
                  : activeTab === 'join'
                  ? 'bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white shadow-lg hover:shadow-xl hover:scale-105'
                  : 'bg-gradient-to-r from-green-500 to-teal-600 hover:from-green-600 hover:to-teal-700 text-white shadow-lg hover:shadow-xl hover:scale-105'
              }`}
            >
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mr-3"></div>
                  {activeTab === 'join' ? 'Beitreten...' : 'Erstellen...'}
                </div>
              ) : (
                <div className="flex items-center justify-center">
                  {activeTab === 'join' ? (
                    <>
                      <LogIn className="w-6 h-6 mr-2" />
                      Spiel beitreten
                    </>
                  ) : (
                    <>
                      <Zap className="w-6 h-6 mr-2" />
                      Neues Spiel erstellen
                    </>
                  )}
                </div>
              )}
            </button>
          </div>

          {/* Game Info */}
          <div className="mt-8 p-4 bg-white/5 rounded-2xl border border-white/10">
            <h3 className="text-white font-semibold mb-2 flex items-center">
              <Trophy className="w-5 h-5 mr-2 text-yellow-400" />
              Wie es funktioniert:
            </h3>
            <ul className="text-white/80 text-sm space-y-1">
              <li>• Wähle ein Thema (z.B. größte Länder)</li>
              <li>• Errate die Reihenfolge der Top 100</li>
              <li>• Platz 1 = 100 Punkte, Platz 2 = 99 Punkte...</li>
              <li>• Höchste Gesamtpunktzahl gewinnt!</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-6">
          <p className="text-white/50 text-sm">
            Copyright © 2025 Andrin Portmann. Alle Rechte vorbehalten.
          </p>
        </div>
      </div>
    </div>
  );
}