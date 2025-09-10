import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  RefreshCw, 
  Play, 
  ArrowLeft, 
  Brain, 
  Target,
  Trophy,
  Users,
  Zap,
  CheckCircle,
  ListOrdered
} from 'lucide-react';

export default function ThemeSelectionScreen({ 
  lobby, 
  playerId, 
  signalRConnection, 
  onBackToLobby,
  onGameStart 
}) {
  const [themes, setThemes] = useState([]);
  const [selectedThemes, setSelectedThemes] = useState([]); // Array für 3 Themen
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingTop100, setIsGeneratingTop100] = useState(false);
  const [generatingMessage, setGeneratingMessage] = useState('');
  const [error, setError] = useState('');
  const [currentThemeIndex, setCurrentThemeIndex] = useState(0);

  const currentPlayer = lobby?.players?.find(p => p.id === playerId);
  const isHost = currentPlayer?.isHost || false;
  const MAX_THEMES = 3; // 3 Themen müssen ausgewählt werden

  console.log('ThemeSelectionScreen rendered - isHost:', isHost, 'selectedThemes:', selectedThemes.length);

  // SignalR Event Listener
  useEffect(() => {
    if (!signalRConnection) {
      console.log('No SignalR connection in theme selection');
      return;
    }

    console.log('Setting up theme selection event listeners');

    const handleThemeGenerationStarted = () => {
      console.log('Theme generation started');
      setIsGenerating(true);
      setError('');
      setGeneratingMessage('Lade Themen aus der Sammlung...');
    };

    const handleThemesGenerated = (generatedThemes) => {
      console.log('Themes generated:', generatedThemes);
      setIsGenerating(false);
      setGeneratingMessage('');
      setError('');
      
      if (Array.isArray(generatedThemes) && generatedThemes.length > 0) {
        setThemes(generatedThemes);
        // Automatisch die ersten 3 Themen vorauswählen
        if (selectedThemes.length === 0 && generatedThemes.length >= 3) {
          setSelectedThemes(generatedThemes.slice(0, 3));
        }
      } else {
        console.error('Invalid themes received:', generatedThemes);
        setError('Ungültige Themen erhalten. Versuche es erneut.');
      }
    };

    const handleTop100GenerationStarted = (themeTitle) => {
      console.log('Top 100 generation started for:', themeTitle);
      setIsGeneratingTop100(true);
      setError('');
      setGeneratingMessage(`Lade Top 100 Liste für "${themeTitle}"...`);
      setCurrentThemeIndex(prev => prev + 1);
    };

    const handleGameStarted = (gameData) => {
      console.log('Game started from theme selection:', gameData);
      setIsGeneratingTop100(false);
      setGeneratingMessage('');
      setError('');
      
      if (gameData && onGameStart) {
        onGameStart(gameData);
      } else {
        console.error('Invalid game data received:', gameData);
        setError('Ungültige Spieldaten erhalten.');
      }
    };

    const handleThemeError = (error) => {
      console.error('Theme error:', error);
      setIsGenerating(false);
      setIsGeneratingTop100(false);
      setGeneratingMessage('');
      setError('Themen-Fehler: ' + error);
    };

    const handleGameStartError = (error) => {
      console.error('Game start error:', error);
      setIsGeneratingTop100(false);
      setGeneratingMessage('');
      setError('Spielstart-Fehler: ' + error);
    };

    // NEU: Event für erfolgreiche Themen-Speicherung
    const handleThemesSelected = (themeNames) => {
      console.log('Themes successfully selected:', themeNames);
      setIsGeneratingTop100(false);
      setGeneratingMessage('');
      // Navigation zur Lobby wird durch startGameWithSelectedThemes gehandelt
    };

    const handleThemeSelectionError = (error) => {
      console.error('Theme selection error:', error);
      setIsGeneratingTop100(false);
      setGeneratingMessage('');
      setError('Fehler: ' + error);
    };

    // Event Listener registrieren
    signalRConnection.on('ThemeGenerationStarted', handleThemeGenerationStarted);
    signalRConnection.on('ThemesGenerated', handleThemesGenerated);
    signalRConnection.on('Top100GenerationStarted', handleTop100GenerationStarted);
    signalRConnection.on('GameStarted', handleGameStarted);
    signalRConnection.on('ThemeError', handleThemeError);
    signalRConnection.on('GameStartError', handleGameStartError);
    signalRConnection.on('ThemesSelected', handleThemesSelected);
    signalRConnection.on('ThemeSelectionError', handleThemeSelectionError);

    return () => {
      signalRConnection.off('ThemeGenerationStarted', handleThemeGenerationStarted);
      signalRConnection.off('ThemesGenerated', handleThemesGenerated);
      signalRConnection.off('Top100GenerationStarted', handleTop100GenerationStarted);
      signalRConnection.off('GameStarted', handleGameStarted);
      signalRConnection.off('ThemeError', handleThemeError);
      signalRConnection.off('GameStartError', handleGameStartError);
      signalRConnection.off('ThemesSelected', handleThemesSelected);
      signalRConnection.off('ThemeSelectionError', handleThemeSelectionError);
    };
  }, [signalRConnection, onGameStart]);

  // Automatisch Themen generieren beim ersten Laden (nur Host)
  useEffect(() => {
    if (isHost && themes.length === 0 && signalRConnection && !isGenerating && !isGeneratingTop100) {
      console.log('Auto-generating themes for host');
      generateThemes();
    }
  }, [isHost, signalRConnection]);

  const generateThemes = async () => {
    if (!signalRConnection || !isHost) {
      console.log('Cannot generate themes - no connection or not host');
      return;
    }
    
    console.log('Requesting themes from backend');
    setError('');
    setSelectedThemes([]); // Reset selection
    
    try {
      await signalRConnection.invoke('RequestThemes');
      console.log('RequestThemes invoked successfully');
    } catch (error) {
      console.error('Theme generation failed:', error);
      setError('Fehler bei der Themen-Generierung: ' + error.message);
      setIsGenerating(false);
      setGeneratingMessage('');
    }
  };

  const toggleThemeSelection = (theme) => {
    if (!isHost) return;
    
    setSelectedThemes(prev => {
      const isSelected = prev.some(t => t.id === theme.id);
      
      if (isSelected) {
        // Entfernen
        return prev.filter(t => t.id !== theme.id);
      } else if (prev.length < MAX_THEMES) {
        // Hinzufügen (max 3)
        return [...prev, theme];
      } else {
        // Ersetze das älteste ausgewählte Thema
        return [...prev.slice(1), theme];
      }
    });
  };

const startGameWithSelectedThemes = async () => {
  if (!isHost || !signalRConnection || selectedThemes.length !== MAX_THEMES) {
    console.log('Cannot start game - requirements not met');
    return;
  }
  
  console.log('Starting game with themes:', selectedThemes.map(t => t.title));
  setError('');
  setCurrentThemeIndex(0);
  
  try {
    // Erst alle 3 Themen an das Backend senden
    console.log('Sending selected themes to backend...');
    await signalRConnection.invoke('SelectThemes', selectedThemes);
    
    // Dann das Spiel mit den ausgewählten Themen starten
    console.log('Starting game with selected themes...');
    await signalRConnection.invoke('StartGameWithSelectedThemes');
    
  } catch (error) {
    console.error('Theme selection failed:', error);
    setError('Fehler bei der Themen-Auswahl: ' + error.message);
    setIsGeneratingTop100(false);
    setGeneratingMessage('');
  }
};

  const getCategoryIcon = (category) => {
    const icons = {
      'Geography': '🌍',
      'Business': '💼', 
      'Sports': '⚽',
      'Entertainment': '🎬',
      'Science': '🔬',
      'Technology': '💻',
      'Architecture': '🏗️',
      'Automotive': '🚗',
      'Music': '🎵',
      'Food': '🍕',
      'Animals': '🦁',
      'Gaming': '🎮'
    };
    return icons[category] || '🎯';
  };

  const getCategoryColor = (category) => {
    const colors = {
      'Geography': 'from-green-500 to-emerald-600',
      'Business': 'from-blue-500 to-cyan-600',
      'Sports': 'from-orange-500 to-red-600',
      'Entertainment': 'from-purple-500 to-pink-600',
      'Science': 'from-teal-500 to-blue-600',
      'Technology': 'from-indigo-500 to-purple-600',
      'Architecture': 'from-gray-500 to-slate-600',
      'Automotive': 'from-red-500 to-orange-600',
      'Music': 'from-pink-500 to-rose-600',
      'Food': 'from-yellow-500 to-orange-600',
      'Animals': 'from-amber-500 to-yellow-600',
      'Gaming': 'from-violet-500 to-purple-600'
    };
    return colors[category] || 'from-gray-500 to-gray-600';
  };

  // Loading/Generating Screen
  if (isGenerating || isGeneratingTop100) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="relative mb-8">
            <div className="w-24 h-24 border-4 border-purple-400 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <Brain className="w-12 h-12 text-purple-400 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">
            Bereite Spiel vor...
          </h2>
          <p className="text-purple-200 text-lg mb-8">
            {generatingMessage || 'Einen Moment bitte...'}
          </p>
          
          {isGeneratingTop100 && (
            <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 max-w-md mx-auto">
              <div className="flex items-center justify-center mb-4">
                <div className="flex space-x-2">
                  {[1, 2, 3].map((num) => (
                    <div
                      key={num}
                      className={`w-12 h-12 rounded-full flex items-center justify-center font-bold ${
                        num <= currentThemeIndex 
                          ? 'bg-green-500 text-white' 
                          : 'bg-white/20 text-white/50'
                      }`}
                    >
                      {num <= currentThemeIndex ? <CheckCircle className="w-6 h-6" /> : num}
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-white/80 text-sm">
                Lade Thema {currentThemeIndex} von 3...
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Error Screen
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 flex items-center justify-center p-4">
        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 max-w-md mx-auto text-center border border-red-500/30">
          <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <span className="text-3xl">❌</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">Fehler aufgetreten</h2>
          <p className="text-red-400 mb-6">{error}</p>
          <div className="space-y-3">
            {isHost && (
              <button
                onClick={() => {
                  setError('');
                  generateThemes();
                }}
                className="w-full bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl font-semibold transition-all duration-300"
              >
                Erneut versuchen
              </button>
            )}
            <button
              onClick={onBackToLobby}
              className="w-full bg-white/10 border border-white/20 text-white py-3 rounded-xl font-semibold hover:bg-white/20 transition-all duration-300"
            >
              Zurück zur Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 p-4">
      {/* Background Animation */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-500 rounded-full opacity-20 animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-blue-500 rounded-full opacity-20 animate-pulse delay-1000"></div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={onBackToLobby}
            className="flex items-center text-white/80 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5 mr-2" />
            Zurück zur Lobby
          </button>
          
          <div className="text-center">
            <h1 className="text-3xl font-bold text-white mb-2 flex items-center justify-center">
              <ListOrdered className="w-8 h-8 mr-3 text-purple-400" />
              Wähle 3 Themen
            </h1>
            <p className="text-purple-200">
              Lobby: {lobby?.code || 'N/A'} • {lobby?.players?.length || 0} Spieler
            </p>
          </div>

          {isHost && themes.length > 0 && (
            <button
              onClick={generateThemes}
              disabled={isGenerating || isGeneratingTop100}
              className="flex items-center bg-purple-500 hover:bg-purple-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${isGenerating ? 'animate-spin' : ''}`} />
              Neue Themen
            </button>
          )}
        </div>

        {/* Host/Player unterschiedliche Ansichten */}
        {!isHost ? (
          <div className="text-center">
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 max-w-md mx-auto">
              <Target className="w-16 h-16 text-purple-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-white mb-4">
                Warte auf Host
              </h2>
              <p className="text-white/80 mb-6">
                Der Host wählt gerade 3 Themen für das Spiel aus.
              </p>
              <div className="flex items-center justify-center space-x-4 text-sm text-white/60">
                <Users className="w-4 h-4" />
                <span>Host: {lobby?.players?.find(p => p.isHost)?.name || 'Unbekannt'}</span>
              </div>
            </div>
          </div>
        ) : themes.length === 0 ? (
          <div className="text-center">
            <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-8 max-w-md mx-auto">
              <Sparkles className="w-16 h-16 text-purple-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-white mb-4">
                Bereit für die Themen?
              </h2>
              <p className="text-white/80 mb-6">
                Lade verschiedene Quiz-Themen aus der Sammlung!
              </p>
              <button
                onClick={generateThemes}
                disabled={isGenerating || isGeneratingTop100}
                className="bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-600 hover:to-pink-700 disabled:from-gray-500 disabled:to-gray-600 disabled:cursor-not-allowed text-white px-8 py-4 rounded-xl font-semibold transition-all duration-300 transform hover:scale-105 disabled:hover:scale-100 flex items-center justify-center mx-auto"
              >
                <Brain className="w-6 h-6 mr-2" />
                Themen laden
              </button>
            </div>
          </div>
        ) : (
          // Themen-Auswahl Grid
          <div>
            {/* Selection Status */}
            <div className="text-center mb-8">
              <h2 className="text-2xl font-bold text-white mb-4">
                Wähle {MAX_THEMES} Themen für das Spiel
              </h2>
              
              {/* Theme Counter */}
              <div className="flex items-center justify-center space-x-4 mb-4">
                {[1, 2, 3].map((num) => {
                  const theme = selectedThemes[num - 1];
                  return (
                    <div
                      key={num}
                      className={`px-4 py-2 rounded-xl font-medium transition-all ${
                        theme 
                          ? 'bg-green-500/20 border border-green-500/30 text-green-400'
                          : 'bg-white/10 border border-white/20 text-white/50'
                      }`}
                    >
                      {theme ? (
                        <span className="flex items-center">
                          <CheckCircle className="w-4 h-4 mr-2" />
                          Thema {num}: {theme.title}
                        </span>
                      ) : (
                        <span>Thema {num}: Nicht gewählt</span>
                      )}
                    </div>
                  );
                })}
              </div>
              
              <p className="text-white/60 text-sm">
                {selectedThemes.length === MAX_THEMES 
                  ? '✅ Alle 3 Themen ausgewählt - Bereit zum Start!' 
                  : `Noch ${MAX_THEMES - selectedThemes.length} Thema${MAX_THEMES - selectedThemes.length !== 1 ? 's' : ''} auswählen`}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              {themes.map((theme) => {
                const isSelected = selectedThemes.some(t => t.id === theme.id);
                const selectionIndex = selectedThemes.findIndex(t => t.id === theme.id) + 1;
                
                return (
                  <div
                    key={theme.id}
                    onClick={() => toggleThemeSelection(theme)}
                    className={`bg-white/10 backdrop-blur-lg rounded-2xl p-6 border-2 cursor-pointer transition-all duration-300 transform hover:scale-105 hover:shadow-2xl relative ${
                      isSelected 
                        ? 'border-green-400 bg-green-500/20' 
                        : 'border-white/20 hover:bg-white/15'
                    }`}
                  >
                    {/* Selection Badge */}
                    {isSelected && (
                      <div className="absolute -top-3 -right-3 w-12 h-12 bg-green-500 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-lg">
                        {selectionIndex}
                      </div>
                    )}
                    
                    {/* Category Badge */}
                    <div className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold mb-4 bg-gradient-to-r ${getCategoryColor(theme.category)}`}>
                      <span className="mr-1">{getCategoryIcon(theme.category)}</span>
                      {theme.category}
                    </div>

                    {/* Theme Title */}
                    <h3 className="text-xl font-bold text-white mb-3">
                      {theme.title}
                    </h3>

                    {/* Description */}
                    <p className="text-white/80 text-sm mb-4 leading-relaxed">
                      {theme.description}
                    </p>

                    {/* Ranking Criteria */}
                    <div className="flex items-start space-x-2 text-sm">
                      <Target className="w-4 h-4 text-purple-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <span className="text-white/60">Ranking nach:</span>
                        <br />
                        <span className="text-white font-medium">{theme.rankingCriteria}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="flex justify-center space-x-4">
              <button
                onClick={generateThemes}
                disabled={isGenerating || isGeneratingTop100}
                className="bg-purple-500/20 border border-purple-500/30 text-purple-300 hover:bg-purple-500/30 px-6 py-3 rounded-xl transition-all duration-300 flex items-center"
              >
                <RefreshCw className={`w-5 h-5 mr-2 ${isGenerating ? 'animate-spin' : ''}`} />
                Neue Themen laden
              </button>

              <button
                onClick={startGameWithSelectedThemes}
                disabled={selectedThemes.length !== MAX_THEMES || isGeneratingTop100}
                className={`px-8 py-3 rounded-xl font-semibold transition-all duration-300 transform flex items-center shadow-lg ${
                  selectedThemes.length === MAX_THEMES
                    ? 'bg-gradient-to-r from-green-500 to-teal-600 hover:from-green-600 hover:to-teal-700 text-white hover:scale-105'
                    : 'bg-gray-500 text-gray-300 cursor-not-allowed'
                }`}
              >
                <Play className="w-5 h-5 mr-2" />
                Themen speichern ({selectedThemes.length}/{MAX_THEMES})
              </button>
            </div>
          </div>
        )}

        {/* Info Card */}
        <div className="mt-12">
          <div className="bg-white/5 backdrop-blur-lg rounded-2xl p-6 border border-white/10">
            <h3 className="text-white font-semibold mb-3 flex items-center">
              <Brain className="w-5 h-5 mr-2 text-purple-400" />
              Spielablauf:
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-white/80">
              <div>
                <strong className="text-white">🎯 3 Themen:</strong>
                <br />
                Wähle 3 verschiedene Top-100 Listen aus
              </div>
              <div>
                <strong className="text-white">🔄 8 Runden pro Thema:</strong>
                <br />
                Jeder Spieler kommt 8x pro Liste dran
              </div>
              <div>
                <strong className="text-white">⏱️ 20 Sekunden pro Zug:</strong>
                <br />
                Rate so viele Items wie möglich!
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}