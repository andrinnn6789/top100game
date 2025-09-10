import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Crown, 
  Copy, 
  Check, 
  Play, 
  LogOut, 
  UserPlus, 
  Settings,
  Trophy,
  Clock,
  Share2,
  WifiOff,
  Wifi
} from 'lucide-react';

export default function LobbyScreen({ lobby, playerId, onLeaveLobby, onStartGame, signalRConnection }) {
  const [players, setPlayers] = useState(lobby?.players || []);
  const [isHost, setIsHost] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [selectedThemes] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('connected');
  const [isRejoining, setIsRejoining] = useState(false);

  const currentPlayer = players.find(p => p.id === playerId);

  useEffect(() => {
    if (currentPlayer) {
      setIsHost(currentPlayer.isHost);
    }
  }, [currentPlayer]);

  // Monitor SignalR connection status
  useEffect(() => {
    if (!signalRConnection) {
      setConnectionStatus('disconnected');
      return;
    }

    // Set initial connection status
    setConnectionStatus(signalRConnection.state === 'Connected' ? 'connected' : 'disconnected');

    // Monitor connection state changes
    const checkConnectionState = () => {
      if (signalRConnection.state === 'Connected') {
        setConnectionStatus('connected');
      } else if (signalRConnection.state === 'Reconnecting') {
        setConnectionStatus('reconnecting');
      } else {
        setConnectionStatus('disconnected');
      }
    };

    const interval = setInterval(checkConnectionState, 1000);

    return () => clearInterval(interval);
  }, [signalRConnection]);

  // SignalR Event Listener für ALLE Spieler
  useEffect(() => {
    if (!signalRConnection) {
      console.log('No SignalR connection in lobby');
      return;
    }

    console.log('Setting up lobby event listeners for player:', playerId, 'isHost:', isHost);

    const handlePlayerJoined = (lobbyCode, player, allPlayers) => {
      console.log('Player joined lobby:', player.name);
      setPlayers(allPlayers);
    };

    const handlePlayerLeft = (lobbyCode, player, allPlayers) => {
      console.log('Player left lobby:', player.name);
      setPlayers(allPlayers);
      
      // Check if we became host
      const newCurrentPlayer = allPlayers.find(p => p.id === playerId);
      if (newCurrentPlayer && newCurrentPlayer.isHost !== isHost) {
        setIsHost(newCurrentPlayer.isHost);
        if (newCurrentPlayer.isHost) {
          console.log('You are now the host!');
        }
      }
    };

    const handleThemeGenerationStarted = () => {
      console.log('Theme generation started - received in lobby');
      setIsStarting(true);
    };

    const handleThemesGenerated = (themes) => {
      console.log('Themes generated - received in lobby:', themes);
      if (!isHost) {
        setIsStarting(true);
      }
    };

    const handleTop100GenerationStarted = (themeTitle) => {
      console.log('Top 100 generation started for:', themeTitle);
      setIsStarting(true);
    };

    const handleGameStarted = (gameData) => {
      console.log('🎮 GameStarted event received in lobby!', gameData);
      console.log('Current playerId:', playerId);
      console.log('IsHost:', isHost);
      console.log('GameData received:', gameData);
      
      setIsStarting(false);
      
      if (gameData && onStartGame) {
        console.log('Navigating ALL players directly to game with complete data...');
        onStartGame(gameData);
      }
    };

    const handleGameStartError = (error) => {
      console.error('Game start error:', error);
      setIsStarting(false);
      alert(error);
    };

    // NEU: Handler für Rejoin und Lobby Reset
    const handleRejoinedLobby = (lobbyData, rejoiningPlayerId) => {
      console.log('Successfully rejoined lobby');
      setPlayers(lobbyData.players);
      setIsRejoining(false);
      
      // Update Host Status
      const currentPlayer = lobbyData.players.find(p => p.id === rejoiningPlayerId);
      if (currentPlayer) {
        setIsHost(currentPlayer.isHost);
      }
    };

    const handlePlayerReconnected = (player) => {
      console.log('Player reconnected:', player.name);
      setPlayers(prev => {
        const existing = prev.find(p => p.id === player.id);
        if (existing) {
          // Update existing player
          return prev.map(p => p.id === player.id ? { ...player } : p);
        } else {
          // Add new player
          return [...prev, player];
        }
      });
    };

    const handleLobbyReset = (lobbyData) => {
      console.log('Lobby was reset after game');
      setPlayers(lobbyData.players);
      setIsStarting(false);
      
      // Reset any game-related state
      const currentPlayer = lobbyData.players.find(p => p.id === playerId);
      if (currentPlayer) {
        setIsHost(currentPlayer.isHost);
      }
    };

    const handleLobbyStateUpdate = (stateData) => {
      console.log('Lobby state update received:', stateData);
      if (stateData.lobby) {
        setPlayers(stateData.lobby.players);
        const currentPlayer = stateData.lobby.players.find(p => p.id === stateData.playerId);
        if (currentPlayer) {
          setIsHost(currentPlayer.isHost);
        }
      }
      setIsRejoining(false);
    };

    const handleRejoinLobbyError = (error) => {
      console.error('Rejoin lobby error:', error);
      setIsRejoining(false);
      // If rejoin fails, leave lobby
      onLeaveLobby();
    };

    // Event Listener registrieren
    signalRConnection.on('PlayerJoined', handlePlayerJoined);
    signalRConnection.on('PlayerLeft', handlePlayerLeft);
    signalRConnection.on('ThemeGenerationStarted', handleThemeGenerationStarted);
    signalRConnection.on('ThemesGenerated', handleThemesGenerated);
    signalRConnection.on('Top100GenerationStarted', handleTop100GenerationStarted);
    signalRConnection.on('GameStarted', handleGameStarted);
    signalRConnection.on('GameStartError', handleGameStartError);
    
    // NEU: Rejoin und Reset Events
    signalRConnection.on('RejoinedLobby', handleRejoinedLobby);
    signalRConnection.on('PlayerReconnected', handlePlayerReconnected);
    signalRConnection.on('LobbyReset', handleLobbyReset);
    signalRConnection.on('LobbyStateUpdate', handleLobbyStateUpdate);
    signalRConnection.on('RejoinLobbyError', handleRejoinLobbyError);

    console.log('Lobby event listeners registered successfully');

    return () => {
      signalRConnection.off('PlayerJoined', handlePlayerJoined);
      signalRConnection.off('PlayerLeft', handlePlayerLeft);
      signalRConnection.off('ThemeGenerationStarted', handleThemeGenerationStarted);
      signalRConnection.off('ThemesGenerated', handleThemesGenerated);
      signalRConnection.off('Top100GenerationStarted', handleTop100GenerationStarted);
      signalRConnection.off('GameStarted', handleGameStarted);
      signalRConnection.off('GameStartError', handleGameStartError);
      signalRConnection.off('RejoinedLobby', handleRejoinedLobby);
      signalRConnection.off('PlayerReconnected', handlePlayerReconnected);
      signalRConnection.off('LobbyReset', handleLobbyReset);
      signalRConnection.off('LobbyStateUpdate', handleLobbyStateUpdate);
      signalRConnection.off('RejoinLobbyError', handleRejoinLobbyError);
      
      console.log('Lobby event listeners cleaned up');
    };
  }, [signalRConnection, onStartGame, playerId, isHost, onLeaveLobby]);

  // Auto-rejoin attempt on reconnection
  useEffect(() => {
    if (connectionStatus === 'connected' && isRejoining) {
      attemptRejoinLobby();
    }
  }, [connectionStatus]);

  const attemptRejoinLobby = async () => {
    if (!signalRConnection || !lobby?.code || !playerId) return;
    
    try {
      console.log('Attempting to rejoin lobby...');
      setIsRejoining(true);
      await signalRConnection.invoke('RejoinLobby', lobby.code, playerId);
    } catch (error) {
      console.error('Failed to rejoin lobby:', error);
      setIsRejoining(false);
    }
  };

  const copyLobbyCode = async () => {
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  const shareLobby = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'RankMaster Quiz',
          text: `Tritt meiner Quiz-Lobby bei! Code: ${lobby.code}`,
          url: window.location.href
        });
      // eslint-disable-next-line no-unused-vars
      } catch (err) {
        console.log('Share cancelled');
      }
    } else {
      copyLobbyCode();
    }
  };

  const handleStartGame = async () => {
    if (!isHost) return;
    
    console.log('Host starting game - navigating to theme selection');
    onStartGame();
  };

  const handleLeaveLobby = async () => {
    try {
      if (signalRConnection && signalRConnection.state === 'Connected') {
        await signalRConnection.invoke('LeaveLobby');
      }
      onLeaveLobby();
    } catch (error) {
      console.error('Leave lobby failed:', error);
      // Leave anyway even if SignalR call fails
      onLeaveLobby();
    }
  };

  const getPlayerColor = (index) => {
    const colors = [
      'from-blue-500 to-blue-600',
      'from-green-500 to-green-600', 
      'from-purple-500 to-purple-600',
      'from-pink-500 to-pink-600',
      'from-yellow-500 to-yellow-600',
      'from-red-500 to-red-600',
      'from-indigo-500 to-indigo-600',
      'from-teal-500 to-teal-600'
    ];
    return colors[index % colors.length];
  };

  // Connection Status Component
  const ConnectionStatus = () => {
    if (connectionStatus === 'connected') return null;
    
    return (
      <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg flex items-center gap-2 ${
        connectionStatus === 'reconnecting' 
          ? 'bg-yellow-500/20 border border-yellow-500/30' 
          : 'bg-red-500/20 border border-red-500/30'
      }`}>
        {connectionStatus === 'reconnecting' ? (
          <>
            <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-yellow-400 text-sm">Verbindung wird wiederhergestellt...</span>
          </>
        ) : (
          <>
            <WifiOff className="w-4 h-4 text-red-400" />
            <span className="text-red-400 text-sm">Verbindung unterbrochen</span>
          </>
        )}
      </div>
    );
  };

  // Rejoin Overlay
  const RejoinOverlay = () => {
    if (!isRejoining) return null;
    
    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center">
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 text-center border border-white/20">
          <div className="w-12 h-12 border-4 border-white border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <h2 className="text-xl font-bold text-white mb-2">Trete Lobby wieder bei...</h2>
          <p className="text-white/80">Einen Moment bitte</p>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-4">
      <ConnectionStatus />
      <RejoinOverlay />
      
      {/* Animated background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full opacity-20 animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-blue-500 rounded-full opacity-20 animate-pulse delay-1000"></div>
      </div>

      <div className="relative z-10 max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full mb-4 shadow-2xl">
            <Trophy className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            Lobby Warteraum
          </h1>
          <p className="text-purple-200">
            {isStarting 
              ? 'Host bereitet das Spiel vor...' 
              : 'Warte auf weitere Spieler oder starte das Spiel'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Lobby Info Card */}
          <div className="lg:col-span-1">
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 shadow-2xl border border-white/20">
              <h3 className="text-white font-semibold text-lg mb-4 flex items-center">
                <Settings className="w-5 h-5 mr-2" />
                Lobby Info
              </h3>
              
              {/* Connection Indicator */}
              <div className="mb-4 flex items-center justify-between">
                <span className="text-white/80 text-sm">Verbindung:</span>
                <div className="flex items-center gap-2">
                  {connectionStatus === 'connected' ? (
                    <>
                      <Wifi className="w-4 h-4 text-green-400" />
                      <span className="text-green-400 text-sm">Verbunden</span>
                    </>
                  ) : connectionStatus === 'reconnecting' ? (
                    <>
                      <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-yellow-400 text-sm">Verbinde...</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-4 h-4 text-red-400" />
                      <span className="text-red-400 text-sm">Getrennt</span>
                    </>
                  )}
                </div>
              </div>
              
              {/* Lobby Code */}
              <div className="mb-6">
                <label className="text-white/80 text-sm mb-2 block">Lobby Code</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-white/5 border border-white/20 rounded-xl py-3 px-4">
                    <span className="text-white font-mono text-xl tracking-wider">
                      {lobby.code}
                    </span>
                  </div>
                  <button
                    onClick={copyLobbyCode}
                    className="p-3 bg-blue-500 hover:bg-blue-600 rounded-xl transition-colors"
                    title="Code kopieren"
                  >
                    {copied ? (
                      <Check className="w-5 h-5 text-white" />
                    ) : (
                      <Copy className="w-5 h-5 text-white" />
                    )}
                  </button>
                  <button
                    onClick={shareLobby}
                    className="p-3 bg-green-500 hover:bg-green-600 rounded-xl transition-colors"
                    title="Lobby teilen"
                  >
                    <Share2 className="w-5 h-5 text-white" />
                  </button>
                </div>
              </div>

              {/* Statistiken */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-white/80 text-sm">Spieler:</span>
                  <span className="text-white font-medium">
                    {players.length}/{lobby.maxPlayers || 8}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/80 text-sm">Status:</span>
                  <span className={`font-medium ${isStarting ? 'text-yellow-400' : 'text-green-400'}`}>
                    {isStarting ? 'Spiel wird vorbereitet...' : 'Wartet auf Spieler'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/80 text-sm">Erstellt:</span>
                  <span className="text-white/80 text-sm">
                    {new Date(lobby.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                {isHost && (
                  <div className="pt-3 border-t border-white/10">
                    <div className="flex items-center text-yellow-400">
                      <Crown className="w-4 h-4 mr-2" />
                      <span className="text-sm font-medium">Du bist der Host</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-6 space-y-3">
                {isHost ? (
                  <>
                    {selectedThemes.length > 0 && (
                      <div className="mb-2 p-3 bg-green-500/20 border border-green-500/30 rounded-xl">
                        <div className="text-green-400 text-sm font-medium mb-1">
                          ✅ 3 Themen ausgewählt:
                        </div>
                        <div className="text-white/80 text-xs space-y-1">
                          {selectedThemes.map((theme, idx) => (
                            <div key={idx}>• {theme}</div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <button
                      onClick={handleStartGame}
                      disabled={players.length < 2 || isStarting || connectionStatus !== 'connected'}
                      className={`w-full py-3 px-4 rounded-xl font-semibold transition-all duration-300 flex items-center justify-center ${
                        players.length >= 2 && !isStarting && connectionStatus === 'connected'
                          ? 'bg-gradient-to-r from-green-500 to-teal-600 hover:from-green-600 hover:to-teal-700 text-white shadow-lg hover:shadow-xl transform hover:scale-105'
                          : 'bg-gray-600 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      {isStarting ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                          Spiel wird gestartet...
                        </>
                      ) : selectedThemes.length === 0 ? (
                        <>
                          <Play className="w-5 h-5 mr-2" />
                          Themen auswählen
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 mr-2" />
                          Spiel starten
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="w-full py-3 px-4 rounded-xl bg-white/5 border border-white/20 text-center">
                    {isStarting ? (
                      <>
                        <div className="w-5 h-5 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin inline-block mr-2"></div>
                        <span className="text-yellow-400 text-sm">
                          Host startet das Spiel...
                        </span>
                      </>
                    ) : selectedThemes.length > 0 ? (
                      <>
                        <Trophy className="w-5 h-5 inline-block mr-2 text-green-400" />
                        <span className="text-green-400 text-sm">
                          Themen ausgewählt - Bereit!
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-5 h-5 inline-block mr-2 text-yellow-400" />
                        <span className="text-white/80 text-sm">
                          Warte auf Host...
                        </span>
                      </>
                    )}
                  </div>
                )}

                <button
                  onClick={handleLeaveLobby}
                  className="w-full py-3 px-4 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 hover:bg-red-500/30 transition-all duration-300 flex items-center justify-center"
                >
                  <LogOut className="w-5 h-5 mr-2" />
                  Lobby verlassen
                </button>
              </div>
            </div>
          </div>

          {/* Players List */}
          <div className="lg:col-span-2">
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 shadow-2xl border border-white/20">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-white font-semibold text-lg flex items-center">
                  <Users className="w-5 h-5 mr-2" />
                  Spieler ({players.length})
                </h3>
                {players.length < (lobby.maxPlayers || 8) && (
                  <div className="flex items-center text-green-400 text-sm">
                    <UserPlus className="w-4 h-4 mr-1" />
                    {(lobby.maxPlayers || 8) - players.length} Plätze frei
                  </div>
                )}
              </div>

              {/* Players Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {players.map((player, index) => (
                  <div
                    key={player.id}
                    className={`p-4 rounded-xl border transition-all duration-300 ${
                      player.id === playerId
                        ? 'bg-gradient-to-r from-yellow-500/20 to-orange-500/20 border-yellow-500/30 ring-2 ring-yellow-500/50'
                        : 'bg-white/5 border-white/20 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center">
                      {/* Player Avatar */}
                      <div className={`w-12 h-12 rounded-full bg-gradient-to-r ${getPlayerColor(index)} flex items-center justify-center mr-4 shadow-lg`}>
                        <span className="text-white font-bold text-lg">
                          {player.name.charAt(0).toUpperCase()}
                        </span>
                      </div>

                      {/* Player Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-white font-medium truncate">
                            {player.name}
                          </h4>
                          {player.isHost && (
                            <Crown className="w-4 h-4 text-yellow-400" title="Host" />
                          )}
                          {player.id === playerId && (
                            <span className="text-xs bg-blue-500 text-white px-2 py-1 rounded-full">
                              Du
                            </span>
                          )}
                        </div>
                        <p className="text-white/60 text-sm">
                          {player.isHost ? 'Lobby-Host' : 'Spieler'}
                        </p>
                      </div>

                      {/* Player Status */}
                      <div className="w-3 h-3 bg-green-400 rounded-full shadow-lg animate-pulse" title="Online"></div>
                    </div>
                  </div>
                ))}

                {/* Empty Slots */}
                {Array.from({ length: Math.max(0, (lobby.maxPlayers || 8) - players.length) }).map((_, index) => (
                  <div
                    key={`empty-${index}`}
                    className="p-4 rounded-xl border-2 border-dashed border-white/20 flex items-center justify-center"
                  >
                    <div className="text-center">
                      <UserPlus className="w-8 h-8 text-white/30 mx-auto mb-2" />
                      <span className="text-white/50 text-sm">Warte auf Spieler...</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Game Rules Preview */}
              <div className="mt-6 p-4 bg-white/5 rounded-xl border border-white/10">
                <h4 className="text-white font-medium mb-2 flex items-center">
                  <Trophy className="w-4 h-4 mr-2 text-yellow-400" />
                  Spielregeln:
                </h4>
                <ul className="text-white/80 text-sm space-y-1">
                  <li>• Errate die Namen aus der Top 100 Liste</li>
                  <li>• Treffe die Zielplatzierung für maximale Punkte</li>
                  <li>• 20 Sekunden pro Spielerzug</li>
                  <li>• Höchste Gesamtpunktzahl gewinnt</li>
                  <li>• Mindestens 2 Spieler erforderlich</li>
                </ul>
              </div>

              {/* Loading Overlay wenn Spiel startet */}
              {isStarting && (
                <div className="mt-4 p-4 bg-yellow-500/20 rounded-xl border border-yellow-500/30">
                  <div className="flex items-center">
                    <div className="w-5 h-5 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin mr-3"></div>
                    <div>
                      <p className="text-yellow-400 font-medium">Spiel wird vorbereitet...</p>
                      <p className="text-yellow-400/80 text-sm">
                        {isHost ? 'Wähle ein Thema aus...' : 'Der Host wählt gerade ein Thema aus...'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}