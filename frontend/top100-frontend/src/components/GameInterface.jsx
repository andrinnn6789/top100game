import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Users, 
  Target, 
  Clock,
  Star,
  CheckCircle,
  Crown,
  TrendingUp,
  Search,
  Award,
  Zap,
  SkipForward,
  User,
  Timer,
  Crosshair,
  WifiOff,
  Wifi
} from 'lucide-react';

export default function GameInterface({ 
  gameData, 
  playerId, 
  signalRConnection,
  onGameEnd 
}) {
  const [currentRound, setCurrentRound] = useState(1);
  const [currentThemeIndex, setCurrentThemeIndex] = useState(0);
  const [playerGuess, setPlayerGuess] = useState('');
  const [guessedItems, setGuessedItems] = useState(new Set());
  const [playerScores, setPlayerScores] = useState({});
  const [timeLeft, setTimeLeft] = useState(20);
  const [gamePhase, setGamePhase] = useState('waiting');
  const [roundResults, setRoundResults] = useState(null);
  const [recentGuesses, setRecentGuesses] = useState([]);
  const [inputError, setInputError] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  
  // NEU: Zielzahl State
  const [targetNumber, setTargetNumber] = useState(null);
  const [showTargetAnimation, setShowTargetAnimation] = useState(false);
  
  // Turn-Based States
  const [currentPlayerId, setCurrentPlayerId] = useState(gameData?.currentPlayerId || '');
  const [turnOrder] = useState(gameData?.turnOrder || []);
  const [isMyTurn, setIsMyTurn] = useState(false);
  const [currentPlayerName, setCurrentPlayerName] = useState('');
  const [, setTurnsInRound] = useState(0);
  const [totalThemes] = useState(gameData?.gameSettings?.totalThemes || 3);
  const [currentTheme, setCurrentTheme] = useState(gameData?.rankingList);

  const currentPlayer = gameData?.players?.find(p => p.id === playerId);
  const isHost = currentPlayer?.isHost || false;
  const roundsPerTheme = gameData?.gameSettings?.roundsPerTheme || 8;

  // Initialize player scores
  useEffect(() => {
    if (gameData?.players && Object.keys(playerScores).length === 0) {
      const initialScores = {};
      gameData.players.forEach(player => {
        initialScores[player.id] = 0;
      });
      setPlayerScores(initialScores);
    }
  }, [gameData?.players]);

  // Recovery useEffect - Prüfe ob wir recovered game data haben
  useEffect(() => {
    if (gameData?.currentState) {
      console.log('🔄 Applying recovered game state on mount');
      setIsRecovering(true);
      
      const { currentState } = gameData;
      setCurrentRound(currentState.currentRound);
      setCurrentThemeIndex(currentState.currentThemeIndex);
      setGuessedItems(new Set(currentState.guessedItems.map(item => item.name.toLowerCase())));
      setPlayerScores(currentState.playerScores);
      setCurrentPlayerId(currentState.currentPlayerId);
      setCurrentPlayerName(currentState.currentPlayerName || '');
      setTargetNumber(currentState.targetNumber);
      setTurnsInRound(currentState.turnsInRound || 0);
      
      // Setze Game Phase
      if (currentState.isRoundActive) {
        setGamePhase('playing');
        // Prüfe ob ich dran bin
        const myTurn = currentState.currentPlayerId === playerId;
        setIsMyTurn(myTurn);
        if (myTurn) {
          setTimeout(() => {
            document.getElementById('guess-input')?.focus();
          }, 100);
        }
      } else {
        setGamePhase('waiting');
      }
      
      // Setze Theme
      if (gameData.rankingList) {
        setCurrentTheme(gameData.rankingList);
      }
      
      // Recovery erfolgreich
      setTimeout(() => {
        setIsRecovering(false);
      }, 1000);
    }
  }, []); // Nur beim ersten Mount

  // Update turn status
  useEffect(() => {
    const myTurn = currentPlayerId === playerId;
    setIsMyTurn(myTurn);
    
    const player = gameData?.players?.find(p => p.id === currentPlayerId);
    setCurrentPlayerName(player?.name || 'Unbekannt');
  }, [currentPlayerId, playerId, gameData?.players]);

  // Timer for current player
  useEffect(() => {
    if (isMyTurn && gamePhase === 'playing' && timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
      return () => clearTimeout(timer);
    } else if (isMyTurn && timeLeft === 0 && gamePhase === 'playing') {
      skipTurn();
    }
  }, [timeLeft, isMyTurn, gamePhase]);

  // SignalR Event Listeners
  useEffect(() => {
    if (!signalRConnection) {
      console.log('No SignalR connection available');
      return;
    }

    console.log('Setting up Turn-Based SignalR event listeners');

    // NEU: Handler für Game Recovery nach Refresh
    const handleGameRecovered = (data) => {
      console.log('🔄 Game recovered in GameInterface:', data);
      setIsRecovering(true);
      
      const { currentState } = data;
      if (currentState) {
        // Stelle den Spielzustand wieder her
        setCurrentRound(currentState.currentRound);
        setCurrentThemeIndex(currentState.currentThemeIndex);
        setGuessedItems(new Set(currentState.guessedItems.map(item => item.name.toLowerCase())));
        setPlayerScores(currentState.playerScores);
        setCurrentPlayerId(currentState.currentPlayerId);
        setCurrentPlayerName(currentState.currentPlayerName);
        setTargetNumber(currentState.targetNumber);
        setTurnsInRound(currentState.turnsInRound || 0);
        
        // Setze Game Phase basierend auf State
        if (currentState.isRoundActive) {
          setGamePhase('playing');
        } else {
          setGamePhase('waiting');
        }
        
        // Update Recent Guesses mit den erratenen Items
        const recoveredGuesses = currentState.guessedItems.map(item => ({
          playerName: 'Wiederhergestellt',
          item: item,
          points: Math.max(0, 100 - Math.abs(item.rank - currentState.targetNumber)),
          timestamp: Date.now(),
          success: true,
          targetRank: currentState.targetNumber,
          guessedRank: item.rank,
          distance: Math.abs(item.rank - currentState.targetNumber),
          isPerfectMatch: item.rank === currentState.targetNumber
        }));
        setRecentGuesses(recoveredGuesses.slice(-5));
        
        console.log('✅ Game state fully restored');
        setTimeout(() => {
          setIsRecovering(false);
        }, 1000);
      }
    };

    const handleTurnStatusUpdate = (turnData) => {
      console.log('📍 Turn status update:', turnData);
      
      if (turnData.isActive) {
        setTimeLeft(turnData.timeLeft || 20);
        setCurrentRound(turnData.round);
        
        // Prüfe ob es mein Turn ist
        const myTurn = turnData.currentPlayerId === playerId;
        setIsMyTurn(myTurn);
        
        if (myTurn) {
          setGamePhase('playing');
          // Focus auf Input wenn es mein Turn ist
          setTimeout(() => {
            document.getElementById('guess-input')?.focus();
          }, 100);
        }
      }
    };

    // NEU: Zielzahl empfangen
    const handleTargetNumberRevealed = (data) => {
      console.log('🎯 Target number revealed:', data);
      const { targetNumber } = data;
      setTargetNumber(targetNumber);
      setShowTargetAnimation(true);
      
      // Animation nach 3 Sekunden ausblenden
      setTimeout(() => {
        setShowTargetAnimation(false);
      }, 3000);
    };

    const handlePlayerTurnStarted = (data) => {
      console.log('Player turn started:', data);
      const { playerId: turnPlayerId, playerName, round, timeLimit, turnsInRound: turns } = data;
      
      setCurrentPlayerId(turnPlayerId);
      setCurrentPlayerName(playerName);
      setCurrentRound(round);
      setTimeLeft(timeLimit || 20);
      setTurnsInRound(turns);
      setGamePhase('playing');
      setInputError('');
      
      if (turnPlayerId === playerId) {
        setTimeout(() => {
          document.getElementById('guess-input')?.focus();
        }, 100);
      }
    };

    // AKTUALISIERT: Correct Guess mit neuen Feldern
    const handleCorrectGuess = (data) => {
      console.log('Correct guess received:', data);
      const { 
        playerId: guessingPlayerId, 
        playerName, 
        item, 
        points, 
        totalScore, 
        continuesTurn,
        targetRank,
        guessedRank,
        distance,
        isPerfectMatch
      } = data;
      
      setGuessedItems(prev => {
        const newSet = new Set([...prev, item.name.toLowerCase()]);
        return newSet;
      });
      
      setPlayerScores(prev => ({
        ...prev,
        [guessingPlayerId]: totalScore
      }));

      setRecentGuesses(prev => [{
        playerName,
        item,
        points,
        timestamp: Date.now(),
        success: true,
        targetRank,
        guessedRank,
        distance,
        isPerfectMatch
      }, ...prev.slice(0, 4)]);

      if (guessingPlayerId === playerId) {
        setPlayerGuess('');
        setInputError('');
        
        if (continuesTurn) {
          console.log('✅ Richtig! Du darfst weiter raten.');
          setTimeout(() => {
            document.getElementById('guess-input')?.focus();
          }, 100);
        } else {
          console.log('✅ Richtig! Aber Turn endet trotzdem.');
          setGamePhase('waiting');
        }
      }
    };

    const handleWrongGuess = (data) => {
      console.log('Wrong guess received:', data);
      const { playerId: guessingPlayerId, playerName, guess, turnEnds } = data;
      
      setRecentGuesses(prev => [{
        playerName,
        guess,
        points: 0,
        timestamp: Date.now(),
        success: false
      }, ...prev.slice(0, 4)]);
      
      if (guessingPlayerId === playerId && turnEnds) {
        setInputError('❌ Falsch! Dein Zug endet.');
        setGamePhase('waiting');
      }
    };

    const handleTurnSkipped = (data) => {
      console.log('Turn skipped:', data);
      const { playerName } = data;
      
      setRecentGuesses(prev => [{
        playerName,
        action: 'übersprungen',
        timestamp: Date.now(),
        skipped: true
      }, ...prev.slice(0, 4)]);
    };

    const handleRoundEnded = (data) => {
      console.log('Round ended:', data);
      const { round, guessedItems: items, playerScores: scores, totalItemsFound, theme } = data;
      
      setRoundResults({
        round,
        guessedItems: items || [],
        playerScores: scores || {},
        totalItemsFound,
        theme
      });
      
      setPlayerScores(scores || {});
      setGamePhase('round-results');
    };

    // AKTUALISIERT: Theme Ended mit targetItem
    const handleThemeEnded = (data) => {
      console.log('Theme ended:', data);
      const { themeIndex, themeName, guessedItems: items, playerScores: scores, targetItem } = data;
      
      setGamePhase('theme-results');
      setRoundResults({
        themeIndex,
        themeName,
        guessedItems: items || [],
        playerScores: scores || {},
        isThemeEnd: true,
        targetItem // Das war das Ziel-Item!
      });
    };

    // AKTUALISIERT: Next Theme mit targetNumber
    const handleNextThemeStarted = (data) => {
      console.log('Next theme started:', data);
      const { theme, themeIndex, targetNumber } = data;
      
      setCurrentTheme(theme);
      setCurrentThemeIndex(themeIndex);
      setGuessedItems(new Set());
      setRecentGuesses([]);
      setCurrentRound(1);
      setGamePhase('playing');
      
      // Neue Zielzahl setzen
      if (targetNumber) {
        setTargetNumber(targetNumber);
        setShowTargetAnimation(true);
        setTimeout(() => setShowTargetAnimation(false), 3000);
      }
    };

    const handleGameEnded = (data) => {
      console.log('Game ended:', data);
      if (onGameEnd) {
        onGameEnd(data.finalScores || playerScores);
      }
    };

    // Register event listeners
    signalRConnection.on('GameRecovered', handleGameRecovered);
    signalRConnection.on('TurnStatusUpdate', handleTurnStatusUpdate);
    signalRConnection.on('TargetNumberRevealed', handleTargetNumberRevealed);
    signalRConnection.on('PlayerTurnStarted', handlePlayerTurnStarted);
    signalRConnection.on('CorrectGuess', handleCorrectGuess);
    signalRConnection.on('WrongGuess', handleWrongGuess);
    signalRConnection.on('TurnSkipped', handleTurnSkipped);
    signalRConnection.on('RoundEnded', handleRoundEnded);
    signalRConnection.on('ThemeEnded', handleThemeEnded);
    signalRConnection.on('NextThemeStarted', handleNextThemeStarted);
    signalRConnection.on('GameEnded', handleGameEnded);
    signalRConnection.on('GuessError', (error) => {
      setInputError(error);
      setTimeout(() => setInputError(''), 3000);
    });

    return () => {
      signalRConnection.off('GameRecovered');
      signalRConnection.off('TurnStatusUpdate');
      signalRConnection.off('TargetNumberRevealed');
      signalRConnection.off('PlayerTurnStarted');
      signalRConnection.off('CorrectGuess');
      signalRConnection.off('WrongGuess');
      signalRConnection.off('TurnSkipped');
      signalRConnection.off('RoundEnded');
      signalRConnection.off('ThemeEnded');
      signalRConnection.off('NextThemeStarted');
      signalRConnection.off('GameEnded');
      signalRConnection.off('GuessError');
    };
  }, [signalRConnection, playerId, isHost, onGameEnd, playerScores]);

  const submitGuess = async () => {
    if (!playerGuess.trim() || !isMyTurn || gamePhase !== 'playing' || !signalRConnection) {
      return;
    }

    const guess = playerGuess.trim();
    
    if (guessedItems.has(guess.toLowerCase())) {
      setInputError('Bereits erraten!');
      setTimeout(() => setInputError(''), 3000);
      return;
    }

    try {
      console.log('Submitting guess:', guess);
      await signalRConnection.invoke('SubmitNameGuess', guess);
    } catch (error) {
      console.error('Failed to submit guess:', error);
      setInputError('Fehler beim Senden');
      setTimeout(() => setInputError(''), 3000);
    }
  };

  const skipTurn = async () => {
    if (!isMyTurn || !signalRConnection) return;
    
    try {
      console.log('Skipping turn');
      await signalRConnection.invoke('SkipTurn');
      setGamePhase('waiting');
    } catch (error) {
      console.error('Failed to skip turn:', error);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Connection Status Component
  const ConnectionStatus = () => {
    const isConnected = signalRConnection?.state === 'Connected';
    
    if (isConnected && !isRecovering) return null;
    
    return (
      <div className={`fixed top-4 right-4 z-50 px-4 py-2 rounded-lg flex items-center gap-2 ${
        isRecovering 
          ? 'bg-blue-500/20 border border-blue-500/30' 
          : !isConnected
          ? 'bg-red-500/20 border border-red-500/30'
          : ''
      }`}>
        {isRecovering ? (
          <>
            <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-blue-400 text-sm">Stelle Spielzustand wieder her...</span>
          </>
        ) : !isConnected ? (
          <>
            <WifiOff className="w-4 h-4 text-red-400" />
            <span className="text-red-400 text-sm">Verbindung unterbrochen</span>
          </>
        ) : null}
      </div>
    );
  };

  if (!gameData || !currentTheme) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 flex items-center justify-center">
        <div className="text-white text-center">
          <div className="w-16 h-16 border-4 border-white border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p>Lade Spieldaten...</p>
        </div>
      </div>
    );
  }

  // Show results screens
  if (gamePhase === 'round-results' || gamePhase === 'theme-results') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-4">
        <ConnectionStatus />
        <div className="max-w-4xl mx-auto">
          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20">
            <div className="text-center mb-8">
              <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-4" />
              <h2 className="text-3xl font-bold text-white mb-4">
                {gamePhase === 'theme-results' 
                  ? `Thema "${roundResults?.themeName}" abgeschlossen!`
                  : `Runde ${currentRound} beendet!`}
              </h2>
              
              {/* Zeige das Ziel-Item am Ende des Themas */}
              {gamePhase === 'theme-results' && roundResults?.targetItem && (
                <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-xl p-4 mb-6">
                  <h3 className="text-white font-semibold mb-2">Das Ziel war:</h3>
                  <div className="text-2xl font-bold text-yellow-400">
                    #{roundResults.targetItem.rank} - {roundResults.targetItem.name}
                  </div>
                  <div className="text-white/60 text-sm mt-1">
                    {roundResults.targetItem.value}
                  </div>
                </div>
              )}
            </div>

            {/* Guessed Items */}
            <div className="mb-8">
              <h3 className="text-white font-semibold text-xl mb-4">
                Erratene Items ({roundResults?.guessedItems?.length || 0}):
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                {(roundResults?.guessedItems || [])
                  .sort((a, b) => a.rank - b.rank)
                  .map((item, index) => (
                    <div key={index} className="bg-green-500/20 border border-green-500/30 rounded-lg p-3">
                      <div className="flex justify-between items-center">
                        <span className="text-white font-medium">#{item.rank}</span>
                        <span className="text-green-400 text-sm">
                          {targetNumber && `Abstand: ${Math.abs(item.rank - targetNumber)}`}
                        </span>
                      </div>
                      <div className="text-white text-sm font-medium">{item.name}</div>
                      <div className="text-white/60 text-xs">{item.value}</div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Player Scores */}
            <div className="mb-6">
              <h3 className="text-white font-semibold text-xl mb-4">
                {gamePhase === 'theme-results' ? 'Zwischenstand:' : 'Punkte:'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Object.entries(roundResults?.playerScores || playerScores)
                  .sort(([,a], [,b]) => b - a)
                  .map(([pId, score], index) => {
                    const player = gameData.players?.find(p => p.id === pId);
                    return (
                      <div 
                        key={pId}
                        className={`flex justify-between items-center p-4 rounded-xl ${
                          pId === playerId 
                            ? 'bg-yellow-500/20 border border-yellow-500/30' 
                            : 'bg-white/5'
                        }`}
                      >
                        <div className="flex items-center">
                          {index === 0 && <Crown className="w-5 h-5 text-yellow-400 mr-2" />}
                          <span className="text-white font-medium">
                            {player?.name || 'Unbekannt'}
                            {pId === playerId && ' (Du)'}
                          </span>
                        </div>
                        <span className="text-white font-bold text-lg">
                          {score}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="text-center text-white/60">
              Nächste Runde startet automatisch...
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main game screen
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-4">
      <ConnectionStatus />
      
      <div className="max-w-6xl mx-auto">
        
        {/* Zielzahl Animation */}
        {showTargetAnimation && targetNumber && (
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
            <div className="bg-black/50 backdrop-blur-sm rounded-3xl p-12 animate-bounce">
              <h2 className="text-4xl font-bold text-yellow-400 mb-4 text-center">
                Neue Zielzahl!
              </h2>
              <div className="text-8xl font-bold text-white text-center">
                #{targetNumber}
              </div>
            </div>
          </div>
        )}
        
        {/* Header with Target Info */}
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-6 border border-white/20">
          {/* Target Number Display - PROMINENT */}
          {targetNumber && (
            <div className="bg-gradient-to-r from-yellow-500/30 to-orange-500/30 border-2 border-yellow-400 rounded-xl p-4 mb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <Crosshair className="w-8 h-8 text-yellow-400 mr-3" />
                  <div>
                    <div className="text-sm text-yellow-200">Ziel-Platzierung:</div>
                    <div className="text-3xl font-bold text-yellow-400">#{targetNumber}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-white/60">Perfekter Treffer</div>
                  <div className="text-2xl font-bold text-green-400">200 Punkte</div>
                  <div className="text-xs text-white/60 mt-1">Sonst: 100 - Abstand</div>
                </div>
              </div>
            </div>
          )}
          
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold text-white mb-1">
                {currentTheme?.title} / {currentTheme?.rankingCriteria}
              </h1>
              <p className="text-white/80 text-sm">
                Thema {currentThemeIndex + 1}/{totalThemes} • 
                Runde {currentRound}/{roundsPerTheme} • 
                {guessedItems.size} erraten
              </p>
            </div>
            
            <div className="text-right">
              <div className="text-white/80 text-sm">Deine Punkte</div>
              <div className="text-3xl font-bold text-yellow-400">
                {playerScores[playerId] || 0}
              </div>
            </div>
          </div>

          {/* Turn Indicator */}
          <div className={`p-4 rounded-xl mt-4 ${
            isMyTurn 
              ? 'bg-green-500/20 border border-green-500/30' 
              : 'bg-blue-500/20 border border-blue-500/30'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <User className="w-5 h-5 mr-2 text-white" />
                <span className="text-white font-medium">
                  {isMyTurn ? '🎯 Du bist dran!' : `${currentPlayerName} ist am Zug`}
                </span>
              </div>
              
              {isMyTurn && (
                <div className="flex items-center">
                  <Timer className={`w-5 h-5 mr-2 ${timeLeft < 5 ? 'text-red-400' : 'text-white'}`} />
                  <span className={`text-lg font-bold ${timeLeft < 5 ? 'text-red-400' : 'text-white'}`}>
                    {formatTime(timeLeft)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Main Game Area */}
          <div className="lg:col-span-2">
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20">
              
              {isMyTurn ? (
                <>
                  <div className="text-center mb-8">
                    <Target className="w-16 h-16 text-green-400 mx-auto mb-4" />
                    <h2 className="text-3xl font-bold text-white mb-4">
                      Du bist dran!
                    </h2>
                    <p className="text-white/80">
                      Rate Items die möglichst nah an Platz #{targetNumber} sind!
                    </p>
                  </div>

                  {/* Input Area */}
                  <div className="max-w-md mx-auto mb-8">
                    {inputError && (
                      <div className="mb-4 p-3 bg-red-500/20 border border-red-500/30 rounded-lg text-center">
                        <span className="text-red-400 text-sm">{inputError}</span>
                      </div>
                    )}
                    
                    <div className="relative mb-4">
                      <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-white/50 w-5 h-5" />
                      <input
                        id="guess-input"
                        type="text"
                        value={playerGuess}
                        onChange={(e) => {
                          setPlayerGuess(e.target.value);
                          setInputError('');
                        }}
                        onKeyPress={(e) => e.key === 'Enter' && submitGuess()}
                        placeholder="z.B. Russland, Kanada, USA..."
                        className="w-full bg-white/10 border-2 border-green-400/50 rounded-xl py-4 pl-12 pr-4 text-white text-lg placeholder-white/50 focus:outline-none focus:border-green-400 transition-all duration-300"
                        autoComplete="off"
                        autoFocus
                      />
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={submitGuess}
                        disabled={!playerGuess.trim()}
                        className="flex-1 bg-gradient-to-r from-green-500 to-teal-600 hover:from-green-600 hover:to-teal-700 disabled:from-gray-500 disabled:to-gray-600 disabled:cursor-not-allowed text-white py-4 rounded-xl font-bold text-lg transition-all duration-300 transform hover:scale-105 disabled:hover:scale-100"
                      >
                        <Zap className="w-5 h-5 inline mr-2" />
                        Raten!
                      </button>
                      
                      <button
                        onClick={skipTurn}
                        className="px-6 bg-red-500/20 border border-red-500/30 hover:bg-red-500/30 text-red-400 rounded-xl transition-all duration-300"
                        title="Zug überspringen"
                      >
                        <SkipForward className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-12">
                  <Clock className="w-16 h-16 text-blue-400 mx-auto mb-4 animate-pulse" />
                  <h2 className="text-2xl font-bold text-white mb-4">
                    {currentPlayerName} ist am Zug
                  </h2>
                  <p className="text-white/60">
                    Gleich bist du wieder dran!
                  </p>
                  
                  <div className="mt-8 flex justify-center items-center gap-2">
                    {turnOrder.map((pId) => {
                      const player = gameData.players?.find(p => p.id === pId);
                      const isCurrent = pId === currentPlayerId;
                      const isMe = pId === playerId;
                      
                      return (
                        <div
                          key={pId}
                          className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                            isCurrent 
                              ? 'bg-green-500 text-white scale-110' 
                              : isMe
                              ? 'bg-yellow-500/30 text-yellow-400 border border-yellow-500/30'
                              : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {player?.name || 'Spieler'}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recent Attempts */}
              {recentGuesses.length > 0 && (
                <div className="bg-white/5 rounded-xl p-4 mt-8">
                  <h4 className="text-white font-semibold mb-3 flex items-center">
                    <Award className="w-4 h-4 mr-2 text-yellow-400" />
                    Letzte Aktionen:
                  </h4>
                  <div className="space-y-2">
                    {recentGuesses.map((attempt) => (
                      <div 
                        key={attempt.timestamp} 
                        className={`flex justify-between items-center py-2 px-3 rounded-lg border transition-all duration-300 ${
                          attempt.skipped
                            ? 'bg-gray-500/10 border-gray-500/20'
                            : attempt.success 
                            ? attempt.isPerfectMatch
                              ? 'bg-yellow-500/20 border-yellow-500/30 animate-pulse'
                              : 'bg-green-500/10 border-green-500/20'
                            : 'bg-red-500/10 border-red-500/20'
                        }`}
                      >
                        <div className="flex items-center">
                          <span className={`w-2 h-2 rounded-full mr-3 ${
                            attempt.skipped ? 'bg-gray-400' :
                            attempt.isPerfectMatch ? 'bg-yellow-400' :
                            attempt.success ? 'bg-green-400' : 'bg-red-400'
                          }`}></span>
                          <div>
                            <span className={`font-medium ${
                              attempt.skipped ? 'text-gray-400' :
                              attempt.isPerfectMatch ? 'text-yellow-400' :
                              attempt.success ? 'text-green-400' : 'text-red-400'
                            }`}>
                              {attempt.playerName}
                            </span>
                            {attempt.skipped ? (
                              <span className="text-gray-400 ml-2">hat übersprungen</span>
                            ) : attempt.success ? (
                              <span className="text-white ml-2">
                                fand <strong>#{attempt.item.rank} {attempt.item.name}</strong>
                                {attempt.distance !== undefined && (
                                  <span className="text-yellow-400 ml-2">
                                    (Abstand: {attempt.distance})
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-white/80 ml-2">
                                versuchte "<strong>{attempt.guess}</strong>"
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          {attempt.success ? (
                            <div className="flex items-center">
                              {attempt.isPerfectMatch && <span className="text-2xl mr-1">🎯</span>}
                              <span className="text-yellow-400 font-bold">+{attempt.points}</span>
                            </div>
                          ) : attempt.skipped ? (
                            <span className="text-gray-400 text-sm">⏭️</span>
                          ) : (
                            <span className="text-red-400 text-sm">❌</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            
            {/* Player Rankings */}
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20">
              <h3 className="text-white font-semibold text-lg mb-4 flex items-center">
                <TrendingUp className="w-5 h-5 mr-2" />
                Live Rangliste
              </h3>
              
              <div className="space-y-3">
                {Object.entries(playerScores)
                  .sort(([,a], [,b]) => b - a)
                  .map(([pId, score], index) => {
                    const player = gameData.players?.find(p => p.id === pId);
                    const isCurrent = pId === currentPlayerId;
                    
                    return (
                      <div 
                        key={pId} 
                        className={`flex justify-between items-center p-3 rounded-xl transition-all duration-300 ${
                          pId === playerId ? 'bg-yellow-500/20 border border-yellow-500/30' : 
                          isCurrent ? 'bg-green-500/10 border border-green-500/20' :
                          'bg-white/5'
                        }`}
                      >
                        <div className="flex items-center">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold mr-3 ${
                            index === 0 ? 'bg-yellow-400 text-black' :
                            index === 1 ? 'bg-gray-300 text-black' :
                            index === 2 ? 'bg-orange-400 text-black' :
                            'bg-white/20 text-white'
                          }`}>
                            {index + 1}
                          </div>
                          <div>
                            <span className="text-white font-medium block">
                              {player?.name || 'Unbekannt'}
                            </span>
                            {isCurrent && (
                              <span className="text-green-400 text-xs">Am Zug</span>
                            )}
                          </div>
                        </div>
                        <span className="text-white font-bold">
                          {score}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Erratene Items Liste */}
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 border border-white/20">
              <h3 className="text-white font-semibold text-lg mb-4 flex items-center">
                <Trophy className="w-5 h-5 mr-2" />
                Erratene Items ({Array.from(guessedItems).length})
              </h3>
              
              {targetNumber && (
                <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-lg p-3 mb-4">
                  <div className="text-center">
                    <div className="text-sm text-yellow-200">Ziel:</div>
                    <div className="text-2xl font-bold text-yellow-400">#{targetNumber}</div>
                  </div>
                </div>
              )}
              
              <div className="max-h-96 overflow-y-auto space-y-2">
                {recentGuesses
                  .filter(g => g.success && g.item)
                  .sort((a, b) => a.item.rank - b.item.rank)
                  .reduce((acc, current) => {
                    // Dedupliziere basierend auf Rank
                    if (!acc.find(item => item.item.rank === current.item.rank)) {
                      acc.push(current);
                    }
                    return acc;
                  }, [])
                  .map((guess, index) => {
                    const distance = targetNumber ? Math.abs(guess.item.rank - targetNumber) : null;
                    const points = distance === 0 ? 200 : Math.max(0, 100 - distance);
                    
                    return (
                      <div 
                        key={`${guess.item.rank}-${index}`}
                        className={`p-3 rounded-lg border transition-all ${
                          distance === 0 
                            ? 'bg-yellow-500/20 border-yellow-500/30' 
                            : distance <= 5
                            ? 'bg-green-500/15 border-green-500/25'
                            : distance <= 15
                            ? 'bg-blue-500/10 border-blue-500/20'
                            : 'bg-white/5 border-white/10'
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-white font-bold">#{guess.item.rank}</span>
                              {distance === 0 && <span className="text-xl">🎯</span>}
                              {distance !== null && (
                                <span className={`text-xs px-2 py-0.5 rounded-full ${
                                  distance === 0 
                                    ? 'bg-yellow-500/30 text-yellow-300'
                                    : distance <= 5
                                    ? 'bg-green-500/30 text-green-300'
                                    : distance <= 15
                                    ? 'bg-blue-500/30 text-blue-300'
                                    : 'bg-gray-500/30 text-gray-300'
                                }`}>
                                  Abstand: {distance}
                                </span>
                              )}
                            </div>
                            <div className="text-white text-sm font-medium">
                              {guess.item.name}
                            </div>
                            <div className="text-white/60 text-xs mt-1">
                              {guess.item.value}
                            </div>
                          </div>
                          <div className="text-right ml-3">
                            <div className="text-yellow-400 font-bold">
                              +{points}
                            </div>
                            <div className="text-white/40 text-xs">
                              {guess.playerName}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                
                {Array.from(guessedItems).length === 0 && (
                  <div className="text-center py-8 text-white/40">
                    <Trophy className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Noch keine Items erraten</p>
                  </div>
                )}
              </div>
              
              {Array.from(guessedItems).length > 0 && (
                <div className="mt-4 pt-4 border-t border-white/10">
                  <div className="flex justify-between text-sm">
                    <span className="text-white/60">Gesamt erraten:</span>
                    <span className="text-white font-bold">{Array.from(guessedItems).length}/100</span>
                  </div>
                  {targetNumber && (
                    <div className="flex justify-between text-sm mt-2">
                      <span className="text-white/60">Beste Treffer:</span>
                      <span className="text-green-400 font-bold">
                        {recentGuesses
                          .filter(g => g.success && g.item)
                          .reduce((min, curr) => {
                            const dist = Math.abs(curr.item.rank - targetNumber);
                            return dist < min ? dist : min;
                          }, 100)} vom Ziel
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Game Rules */}
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-4 border border-white/20">
              <h4 className="text-white font-semibold text-sm mb-3 flex items-center">
                <Star className="w-4 h-4 mr-2 text-purple-400" />
                Spielregeln
              </h4>
              
              <div className="space-y-2 text-xs text-white/80">
                <div className="flex items-center">
                  <Crosshair className="w-3 h-3 mr-2 text-yellow-400" />
                  <span>Ziel: Treffe Platz #{targetNumber || "??"}</span>
                </div>
                <div>🎯 Perfekter Treffer = 200 Punkte</div>
                <div>📊 Andere = 100 - Abstand zum Ziel</div>
                <div>⏱️ 20 Sekunden pro Zug</div>
                <div>✅ Richtig = Weitermachen</div>
                <div>❌ Falsch = Zug endet</div>
                <div>🔄 {roundsPerTheme} Runden pro Thema</div>
                <div>📚 {totalThemes} verschiedene Themen</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}