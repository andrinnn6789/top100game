import React, { useState, useEffect } from 'react';
import EntryScreen from './components/EntryScreen';
import LobbyScreen from './components/LobbyScreen';
import ThemeSelectionScreen from './components/ThemeSelectionScreen';
import GameInterface from './components/GameInterface';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

// Session Storage Keys
const SESSION_KEYS = {
  CURRENT_SCREEN: 'rankmaster_currentScreen',
  GAME_DATA: 'rankmaster_gameData',
  LOBBY_CODE: 'rankmaster_lobbyCode',
  PLAYER_ID: 'rankmaster_playerId'
};

export default function App() {
  // Initialisiere State aus sessionStorage falls vorhanden
  const [currentScreen, setCurrentScreen] = useState(() => {
    return sessionStorage.getItem(SESSION_KEYS.CURRENT_SCREEN) || 'entry';
  });
  
  const [signalRConnection, setSignalRConnection] = useState(null);
  const [gameData, setGameData] = useState(() => {
    const savedData = sessionStorage.getItem(SESSION_KEYS.GAME_DATA);
    if (savedData) {
      try {
        return JSON.parse(savedData);
      } catch (e) {
        console.error('Failed to parse saved game data:', e);
      }
    }
    return {
      lobby: null,
      playerId: null,
      player: null,
      completeGameData: null
    };
  });

  const [isReconnecting, setIsReconnecting] = useState(false);

  console.log('App render - currentScreen:', currentScreen, 'gameData:', gameData);

  // Speichere State-Änderungen in sessionStorage
  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.CURRENT_SCREEN, currentScreen);
  }, [currentScreen]);

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEYS.GAME_DATA, JSON.stringify(gameData));
    if (gameData.lobby?.code) {
      sessionStorage.setItem(SESSION_KEYS.LOBBY_CODE, gameData.lobby.code);
    }
    if (gameData.playerId) {
      sessionStorage.setItem(SESSION_KEYS.PLAYER_ID, gameData.playerId);
    }
  }, [gameData]);

  // SignalR Verbindung beim App-Start aufbauen
  useEffect(() => {
    const connectSignalR = async () => {
      try {
        const connection = new HubConnectionBuilder()
          .withUrl('https://brilliant-wholeness-production-5f2b.up.railway.app/gameHub')
          .withAutomaticReconnect([0, 1000, 2000, 5000, 10000])
          .configureLogging(LogLevel.Information)
          .build();

        // Reconnection Event Handler
        connection.onreconnecting(() => {
          console.log('🔄 SignalR reconnecting...');
          setIsReconnecting(true);
        });

        connection.onreconnected(async () => {
          console.log('✅ SignalR reconnected');
          setIsReconnecting(false);
          
          // Nach Reconnect: Versuche Spielzustand wiederherzustellen
          await attemptSessionRecovery(connection);
        });

        connection.onclose(() => {
          console.log('❌ SignalR connection closed');
          setIsReconnecting(false);
        });

        await connection.start();
        setSignalRConnection(connection);
        console.log('✅ SignalR Connected in App');

        // NUR Session Recovery versuchen wenn wir tatsächlich eine gespeicherte Session haben
        // und NICHT auf dem Entry Screen sind (normaler Join/Create Flow)
        const savedScreen = sessionStorage.getItem(SESSION_KEYS.CURRENT_SCREEN);
        const savedLobbyCode = sessionStorage.getItem(SESSION_KEYS.LOBBY_CODE);
        
        if (savedScreen && savedScreen !== 'entry' && savedLobbyCode) {
          console.log('Found saved session, attempting recovery...');
          await attemptSessionRecovery(connection);
        } else {
          console.log('No session to recover or on entry screen');
        }
        
      } catch (error) {
        console.error('❌ SignalR Connection failed:', error);
      }
    };

    connectSignalR();

    return () => {
      if (signalRConnection) {
        signalRConnection.stop();
      }
    };
  }, []);

  // Session Recovery Funktion
  const attemptSessionRecovery = async (connection) => {
    const savedLobbyCode = sessionStorage.getItem(SESSION_KEYS.LOBBY_CODE);
    const savedPlayerId = sessionStorage.getItem(SESSION_KEYS.PLAYER_ID);
    const savedScreen = sessionStorage.getItem(SESSION_KEYS.CURRENT_SCREEN);
    
    if (savedLobbyCode && savedPlayerId && savedScreen !== 'entry') {
      console.log('🔄 Attempting session recovery...', {
        screen: savedScreen,
        lobbyCode: savedLobbyCode,
        playerId: savedPlayerId
      });
      
      try {
        // Event Listener für Recovery Responses ZUERST registrieren
        const handleGameRecovered = (data) => {
          console.log('✅ Game fully recovered:', data);
          
          // Setze komplette Game Data
          const { gameData: recoveredGameData, playerId: recoveredPlayerId, currentState } = data;
          
          setGameData(prev => ({
            ...prev,
            playerId: recoveredPlayerId,
            completeGameData: {
              ...recoveredGameData,
              // Füge den aktuellen State hinzu
              currentState: currentState
            }
          }));
          
          // Navigiere zum Game Screen wenn nicht schon dort
          if (currentScreen !== 'game') {
            setCurrentScreen('game');
          }
        };
        
        const handleTurnStatusUpdate = (turnData) => {
          console.log('📍 Turn status update received:', turnData);
          // Turn Status wird im GameInterface verarbeitet
        };
        
        const handleGameStateError = (error) => {
          console.error('Game state recovery error:', error);
          clearSession();
        };
        
        const handleRejoinedLobby = (lobbyData, playerId) => {
          console.log('✅ Rejoined lobby successfully');
          setGameData(prev => ({
            ...prev,
            lobby: lobbyData,
            playerId: playerId,
            player: lobbyData.players.find(p => p.id === playerId)
          }));
        };
        
        const handleRejoinGameError = (error) => {
          console.error('Rejoin game error:', error);
          clearSession();
        };
        
        // Registriere alle Event Listener
        connection.on('GameRecovered', handleGameRecovered);
        connection.on('TurnStatusUpdate', handleTurnStatusUpdate);
        connection.on('GameStateError', handleGameStateError);
        connection.on('RejoinedLobby', handleRejoinedLobby);
        connection.on('RejoinGameError', handleRejoinGameError);
        connection.on('RejoinLobbyError', (error) => {
          console.error('Rejoin lobby error:', error);
          clearSession();
        });
        
        // Jetzt erst die Rejoin-Anfrage senden
        if (savedScreen === 'lobby' || savedScreen === 'theme-selection') {
          await connection.invoke('RejoinLobby', savedLobbyCode, savedPlayerId);
          console.log('Rejoin lobby request sent');
        } else if (savedScreen === 'game' || savedScreen === 'game-end') {
          // Nutze RejoinGame für Spiel-Recovery
          await connection.invoke('RejoinGame', savedLobbyCode, savedPlayerId);
          console.log('Rejoin game request sent');
        }
        
        // Cleanup nach 10 Sekunden (mehr Zeit für Game Recovery)
        setTimeout(() => {
          connection.off('GameRecovered', handleGameRecovered);
          connection.off('TurnStatusUpdate', handleTurnStatusUpdate);
          connection.off('GameStateError', handleGameStateError);
          connection.off('RejoinedLobby', handleRejoinedLobby);
          connection.off('RejoinGameError', handleRejoinGameError);
          connection.off('RejoinLobbyError');
        }, 10000);
      } catch (error) {
        console.error('❌ Session recovery failed:', error);
        clearSession();
      }
    }
  };

  // Session Clear Funktion
  const clearSession = () => {
    sessionStorage.removeItem(SESSION_KEYS.CURRENT_SCREEN);
    sessionStorage.removeItem(SESSION_KEYS.GAME_DATA);
    sessionStorage.removeItem(SESSION_KEYS.LOBBY_CODE);
    sessionStorage.removeItem(SESSION_KEYS.PLAYER_ID);
    
    setCurrentScreen('entry');
    setGameData({
      lobby: null,
      playerId: null,
      player: null,
      completeGameData: null
    });
  };

  // Navigation zu Lobby nach erfolgreichem Join/Create
  const handleNavigateToLobby = (lobbyData, playerId) => {
    console.log('Navigating to lobby with data:', lobbyData, 'playerId:', playerId);
    
    // Stelle sicher dass wir die Session nur speichern wenn wir wirklich in die Lobby navigieren
    const newGameData = {
      lobby: lobbyData,
      playerId: playerId,
      player: lobbyData.players.find(p => p.id === playerId),
      completeGameData: null
    };
    
    setGameData(newGameData);
    setCurrentScreen('lobby');
    
    // Speichere explizit in sessionStorage
    sessionStorage.setItem(SESSION_KEYS.LOBBY_CODE, lobbyData.code);
    sessionStorage.setItem(SESSION_KEYS.PLAYER_ID, playerId);
    sessionStorage.setItem(SESSION_KEYS.GAME_DATA, JSON.stringify(newGameData));
    sessionStorage.setItem(SESSION_KEYS.CURRENT_SCREEN, 'lobby');
  };

  // Zurück zum Entry Screen
  const handleLeaveLobby = () => {
    console.log('Leaving lobby');
    clearSession(); // Session komplett löschen
  };

  // Navigation zur Themen-Auswahl (NUR für Host)
  const handleNavigateToThemeSelection = () => {
    console.log('Host navigating to theme selection');
    setCurrentScreen('theme-selection');
  };

  // Navigation zum Spiel
  const handleStartGame = (gameStartData) => {
    console.log('handleStartGame called with data:', gameStartData);
    
    if (!gameStartData || typeof gameStartData === 'undefined') {
      console.log('No game data - Host navigating to theme selection');
      handleNavigateToThemeSelection();
      return;
    }
    
    console.log('Complete game data received - starting game for all players');
    
    setGameData(prev => ({
      ...prev,
      completeGameData: {
        ...gameStartData,
        players: gameStartData.players || prev.lobby?.players || [],
        rankingList: gameStartData.rankingList || null,
        gameSettings: gameStartData.gameSettings || {
          totalThemes: 3,
          roundsPerTheme: 8,
          timePerRound: 20
        }
      }
    }));
    
    setCurrentScreen('game');
  };

  // Game End Handler
  const handleGameEnd = (finalScores) => {
    console.log('Game ended with scores:', finalScores);
    
    setGameData(prev => ({
      ...prev,
      finalScores: finalScores
    }));
    
    setCurrentScreen('game-end');
  };

  // Zurück zur Lobby nach Spielende - VERBESSERT
  const handleBackToLobby = async () => {
    console.log('Going back to lobby');
    
    // Behalte die Lobby-Daten, aber lösche Spiel-spezifische Daten
    setGameData(prev => ({
      ...prev,
      completeGameData: null,
      finalScores: null
    }));
    
    // Informiere Server dass Spieler zurück in Lobby ist
    if (signalRConnection && gameData.lobby?.code && gameData.playerId) {
      try {
        // Versuche der Lobby wieder beizutreten falls nötig
        await signalRConnection.invoke('RejoinLobby', gameData.lobby.code, gameData.playerId);
      } catch (error) {
        console.log('Could not rejoin lobby:', error);
      }
    }
    
    setCurrentScreen('lobby');
  };

  // Reconnection Overlay
  const ReconnectionOverlay = () => {
    if (!isReconnecting) return null;
    
    return (
      <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center">
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 text-center border border-white/20">
          <div className="w-12 h-12 border-4 border-white border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <h2 className="text-xl font-bold text-white mb-2">Verbindung unterbrochen</h2>
          <p className="text-white/80">Stelle Verbindung wieder her...</p>
        </div>
      </div>
    );
  };

  // Screen Rendering
  const renderCurrentScreen = () => {
    try {
      console.log('Rendering screen:', currentScreen);
      
      switch (currentScreen) {
        case 'entry':
          return (
            <EntryScreen 
              onNavigateToLobby={handleNavigateToLobby}
              signalRConnection={signalRConnection}
            />
          );
        
        case 'lobby':
          if (!gameData.lobby) {
            console.error('No lobby data available for lobby screen');
            clearSession();
            return null;
          }
          return (
            <LobbyScreen
              lobby={gameData.lobby}
              playerId={gameData.playerId}
              onLeaveLobby={handleLeaveLobby}
              onStartGame={handleStartGame}
              signalRConnection={signalRConnection}
            />
          );
        
        case 'theme-selection':
          if (!gameData.lobby || !gameData.playerId) {
            console.error('No lobby/player data available for theme selection');
            clearSession();
            return null;
          }
          return (
            <ThemeSelectionScreen
              lobby={gameData.lobby}
              playerId={gameData.playerId}
              signalRConnection={signalRConnection}
              onBackToLobby={() => setCurrentScreen('lobby')}
              onGameStart={handleStartGame}
            />
          );
        
        case 'game':
          if (!gameData.completeGameData || !gameData.playerId) {
            console.error('No complete game data available for game interface');
            if (gameData.lobby) {
              setCurrentScreen('lobby');
            } else {
              clearSession();
            }
            return null;
          }
          return (
            <GameInterface
              gameData={gameData.completeGameData}
              playerId={gameData.playerId}
              signalRConnection={signalRConnection}
              onGameEnd={handleGameEnd}
            />
          );
        
        case 'game-end':
          return (
            <div className="min-h-screen bg-gradient-to-br from-indigo-900 to-purple-900 flex items-center justify-center p-4">
              <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 max-w-lg mx-auto text-center border border-white/20">
                <div className="w-20 h-20 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-6">
                  <span className="text-3xl">🏆</span>
                </div>
                
                <h1 className="text-3xl font-bold text-white mb-6">
                  Spiel beendet!
                </h1>
                
                {gameData.finalScores && (
                  <div className="bg-white/5 rounded-xl p-6 mb-6">
                    <h3 className="text-white font-semibold mb-4">Endergebnis:</h3>
                    {Object.entries(gameData.finalScores)
                      .sort(([,a], [,b]) => b - a)
                      .map(([pId, score], index) => {
                        const player = gameData.lobby?.players.find(p => p.id === pId);
                        return (
                          <div key={pId} className="flex justify-between items-center mb-2">
                            <div className="flex items-center">
                              {index === 0 && <span className="text-yellow-400 mr-2">👑</span>}
                              <span className="text-white">{player?.name || 'Spieler'}</span>
                            </div>
                            <span className="text-white font-bold">{score} Punkte</span>
                          </div>
                        );
                      })}
                  </div>
                )}
                
                <div className="space-y-3">
                  <button
                    onClick={handleBackToLobby}
                    className="w-full bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white py-3 rounded-xl font-semibold transition-all duration-300"
                  >
                    Zurück zur Lobby
                  </button>
                  
                  <button
                    onClick={handleLeaveLobby}
                    className="w-full bg-white/10 border border-white/20 text-white py-3 rounded-xl font-semibold hover:bg-white/20 transition-all duration-300"
                  >
                    Lobby verlassen
                  </button>
                </div>
              </div>
            </div>
          );
        
        default:
          console.log('Unknown screen, falling back to entry');
          clearSession();
          return null;
      }
    } catch (error) {
      console.error('Error rendering screen:', error);
      return (
        <div className="min-h-screen bg-gradient-to-br from-indigo-900 to-purple-900 flex items-center justify-center p-4">
          <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 max-w-lg mx-auto text-center border border-white/20">
            <h1 className="text-2xl font-bold text-white mb-4">Fehler aufgetreten</h1>
            <p className="text-white/80 mb-6">Die Anwendung wird neu geladen...</p>
            <button
              onClick={clearSession}
              className="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-xl"
            >
              Zurück zum Start
            </button>
          </div>
        </div>
      );
    }
  };

  return (
    <div className="App">
      <ReconnectionOverlay />
      {renderCurrentScreen()}
    </div>
  );
}