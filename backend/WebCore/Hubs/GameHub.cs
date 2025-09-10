using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.DependencyInjection;
using WebCore.Models;

namespace WebCore.Hubs;

public class GameHub : Hub
{
    private static readonly ConcurrentDictionary<string, Lobby> Lobbies = new();
    private static readonly ConcurrentDictionary<string, string> PlayerConnections = new();
    private static readonly ConcurrentDictionary<string, Player> Players = new();
    private static readonly ConcurrentDictionary<string, CancellationTokenSource> LobbyTimers = new();

    private readonly StaticThemeService _staticThemeService;
    private readonly IServiceProvider _serviceProvider;

    public GameHub(StaticThemeService staticThemeService, IServiceProvider serviceProvider)
    {
        _staticThemeService = staticThemeService;
        _serviceProvider = serviceProvider;
    }

    public override async Task OnConnectedAsync()
    {
        Console.WriteLine($"Client connected: {Context.ConnectionId}");
        
        // Prüfe ob Client Session-Daten im Query String sendet (optional)
        var httpContext = Context.GetHttpContext();
        if (httpContext != null)
        {
            var lobbyCode = httpContext.Request.Query["lobbyCode"].ToString();
            var playerId = httpContext.Request.Query["playerId"].ToString();
            
            if (!string.IsNullOrEmpty(lobbyCode) && !string.IsNullOrEmpty(playerId))
            {
                Console.WriteLine($"Auto-rejoin attempt for player {playerId} in lobby {lobbyCode}");
                await RejoinLobby(lobbyCode, playerId);
            }
        }
        
        await base.OnConnectedAsync();
    }

    [HubMethodName("RejoinGame")]
    public async Task RejoinGame(string lobbyCode, string playerId)
    {
        try
        {
            Console.WriteLine($"Player {playerId} attempting to rejoin game in lobby {lobbyCode}");

            lobbyCode = lobbyCode.ToUpper().Trim();

            if (!Lobbies.TryGetValue(lobbyCode, out var lobby))
            {
                await Clients.Caller.SendAsync("RejoinGameError", "Lobby nicht gefunden");
                return;
            }

            var existingPlayer = lobby.Players.FirstOrDefault(p => p.Id == playerId);
            if (existingPlayer == null)
            {
                await Clients.Caller.SendAsync("RejoinGameError", "Spieler nicht in dieser Lobby");
                return;
            }

            // Update Connection ID
            existingPlayer.ConnectionId = Context.ConnectionId;
            PlayerConnections[Context.ConnectionId] = playerId;
            Players[playerId] = existingPlayer;

            // Füge zur SignalR Gruppe hinzu
            await Groups.AddToGroupAsync(Context.ConnectionId, lobbyCode);

            if (lobby.IsGameStarted && lobby.GameState != null)
            {
                // Sende kompletten Game State
                await RequestGameState();
            }
            else
            {
                // Sende Lobby State
                await Clients.Caller.SendAsync("RejoinedLobby", lobby, playerId);
            }

            // Informiere andere Spieler
            await Clients.OthersInGroup(lobbyCode).SendAsync("PlayerReconnected", existingPlayer);

            Console.WriteLine($"Player {existingPlayer.Name} successfully rejoined game in lobby {lobbyCode}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error in RejoinGame: {ex.Message}");
            await Clients.Caller.SendAsync("RejoinGameError", $"Fehler beim Wiederbeitreten: {ex.Message}");
        }
    }
    
    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var connectionId = Context.ConnectionId;

        if (PlayerConnections.TryGetValue(connectionId, out var playerId))
        {
            if (Players.TryGetValue(playerId, out var player))
            {
                // Nicht sofort aus Lobby entfernen - markiere als disconnected
                var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
                if (lobby != null)
                {
                    // Informiere andere Spieler über Disconnect
                    await Clients.OthersInGroup(lobby.Code).SendAsync("PlayerDisconnected", player);
                    Console.WriteLine($"Player {player.Name} disconnected from lobby {lobby.Code} (can rejoin)");
                }
            }

            // Entferne Connection Mapping, aber behalte Player in Lobby
            PlayerConnections.TryRemove(connectionId, out _);
        }

        Console.WriteLine($"Client disconnected: {connectionId}");
        await base.OnDisconnectedAsync(exception);
    }

    [HubMethodName("CreateLobby")]
    public async Task CreateLobby(string playerName)
    {
        try
        {
            Console.WriteLine($"Creating lobby for player: {playerName}");

            var playerId = Guid.NewGuid().ToString();
            var lobbyCode = GenerateLobbyCode();

            var player = new Player
            {
                Id = playerId,
                Name = playerName.Trim(),
                ConnectionId = Context.ConnectionId,
                IsHost = true
            };

            var lobby = new Lobby
            {
                Code = lobbyCode,
                HostId = playerId,
                CreatedAt = DateTime.UtcNow,
                Players = new List<Player> { player }
            };

            Lobbies[lobbyCode] = lobby;
            Players[playerId] = player;
            PlayerConnections[Context.ConnectionId] = playerId;

            await Groups.AddToGroupAsync(Context.ConnectionId, lobbyCode);
            await Clients.Caller.SendAsync("LobbyCreated", lobbyCode, playerId);

            Console.WriteLine($"Lobby {lobbyCode} created successfully by {playerName}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error creating lobby: {ex.Message}");
            await Clients.Caller.SendAsync("JoinLobbyError", $"Fehler beim Erstellen der Lobby: {ex.Message}");
        }
    }

    [HubMethodName("JoinLobby")]
    public async Task JoinLobby(string lobbyCode, string playerName)
    {
        try
        {
            Console.WriteLine($"Player {playerName} attempting to join lobby {lobbyCode}");

            lobbyCode = lobbyCode.ToUpper().Trim();

            if (!Lobbies.TryGetValue(lobbyCode, out var lobby))
            {
                Console.WriteLine($"Lobby {lobbyCode} not found. Available lobbies: {string.Join(", ", Lobbies.Keys)}");
                await Clients.Caller.SendAsync("JoinLobbyError", "Lobby nicht gefunden");
                return;
            }

            if (lobby.Players.Count >= lobby.MaxPlayers)
            {
                await Clients.Caller.SendAsync("JoinLobbyError", "Lobby ist voll");
                return;
            }

            if (lobby.IsGameStarted)
            {
                await Clients.Caller.SendAsync("JoinLobbyError", "Spiel bereits gestartet");
                return;
            }

            if (lobby.Players.Any(p => p.Name.Equals(playerName.Trim(), StringComparison.OrdinalIgnoreCase)))
            {
                await Clients.Caller.SendAsync("JoinLobbyError", "Name bereits vergeben");
                return;
            }

            var playerId = Guid.NewGuid().ToString();
            var player = new Player
            {
                Id = playerId,
                Name = playerName.Trim(),
                ConnectionId = Context.ConnectionId,
                IsHost = false
            };

            lobby.Players.Add(player);
            Players[playerId] = player;
            PlayerConnections[Context.ConnectionId] = playerId;

            await Groups.AddToGroupAsync(Context.ConnectionId, lobbyCode);
            
            // WICHTIG: Sende die kompletten Lobby-Daten zurück
            await Clients.Caller.SendAsync("JoinedLobby", lobby, playerId);
            
            // Informiere andere Spieler
            await Clients.Group(lobbyCode).SendAsync("PlayerJoined", lobbyCode, player, lobby.Players);

            Console.WriteLine($"Player {playerName} successfully joined lobby {lobbyCode}. Total players: {lobby.Players.Count}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error joining lobby: {ex.Message}");
            Console.WriteLine($"Stack trace: {ex.StackTrace}");
            await Clients.Caller.SendAsync("JoinLobbyError", $"Fehler beim Beitreten: {ex.Message}");
        }
    }

    [HubMethodName("RejoinLobby")]
    public async Task RejoinLobby(string lobbyCode, string playerId)
    {
        try
        {
            Console.WriteLine($"Player {playerId} attempting to rejoin lobby {lobbyCode}");

            lobbyCode = lobbyCode.ToUpper().Trim();

            // Prüfe ob Lobby existiert
            if (!Lobbies.TryGetValue(lobbyCode, out var lobby))
            {
                await Clients.Caller.SendAsync("RejoinLobbyError", "Lobby nicht mehr verfügbar");
                return;
            }

            // Prüfe ob Spieler bereits in der Lobby ist
            var existingPlayer = lobby.Players.FirstOrDefault(p => p.Id == playerId);
            
            if (existingPlayer != null)
            {
                // Update Connection ID
                existingPlayer.ConnectionId = Context.ConnectionId;
                
                // Update Player Connection Mapping
                PlayerConnections[Context.ConnectionId] = playerId;
                Players[playerId] = existingPlayer;
                
                // Füge zur SignalR Gruppe hinzu
                await Groups.AddToGroupAsync(Context.ConnectionId, lobbyCode);
                
                // Sende Lobby Status an Spieler
                await Clients.Caller.SendAsync("RejoinedLobby", lobby, playerId);
                
                // Informiere andere Spieler
                await Clients.OthersInGroup(lobbyCode).SendAsync("PlayerReconnected", existingPlayer);
                
                Console.WriteLine($"Player {existingPlayer.Name} successfully rejoined lobby {lobbyCode}");
            }
            else
            {
                // Spieler war nicht in der Lobby - normaler Join
                if (lobby.Players.Count >= lobby.MaxPlayers)
                {
                    await Clients.Caller.SendAsync("RejoinLobbyError", "Lobby ist voll");
                    return;
                }

                // Finde den Spielernamen aus der Session oder nutze einen Default
                var playerName = Players.ContainsKey(playerId) ? Players[playerId].Name : $"Spieler_{playerId.Substring(0, 4)}";
                
                var player = new Player
                {
                    Id = playerId,
                    Name = playerName,
                    ConnectionId = Context.ConnectionId,
                    IsHost = lobby.Players.Count == 0 // Wird Host wenn Lobby leer ist
                };

                lobby.Players.Add(player);
                Players[playerId] = player;
                PlayerConnections[Context.ConnectionId] = playerId;

                await Groups.AddToGroupAsync(Context.ConnectionId, lobbyCode);
                await Clients.Caller.SendAsync("RejoinedLobby", lobby, playerId);
                await Clients.OthersInGroup(lobbyCode).SendAsync("PlayerJoined", lobbyCode, player, lobby.Players);
                
                Console.WriteLine($"Player {playerName} joined lobby {lobbyCode} during rejoin");
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error in RejoinLobby: {ex.Message}");
            await Clients.Caller.SendAsync("RejoinLobbyError", $"Fehler beim Wiederbeitreten: {ex.Message}");
        }
    }

    [HubMethodName("LeaveLobby")]
    public async Task LeaveLobby()
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
                return;

            if (!Players.TryGetValue(playerId, out var player))
                return;

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby == null)
                return;

            lobby.Players.RemoveAll(p => p.Id == playerId);
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, lobby.Code);

            if (lobby.Players.Count == 0)
            {
                if (LobbyTimers.TryRemove(lobby.Code, out var cts))
                {
                    cts.Cancel();
                    cts.Dispose();
                }
                
                Lobbies.TryRemove(lobby.Code, out _);
                Console.WriteLine($"Lobby {lobby.Code} deleted (empty)");
            }
            else
            {
                if (player.IsHost && lobby.Players.Count > 0)
                {
                    var newHost = lobby.Players.First();
                    newHost.IsHost = true;
                    lobby.HostId = newHost.Id;
                }

                await Clients.Group(lobby.Code).SendAsync("PlayerLeft", lobby.Code, player, lobby.Players);
            }

            Players.TryRemove(playerId, out _);
            PlayerConnections.TryRemove(Context.ConnectionId, out _);

            Console.WriteLine($"Player {player.Name} left lobby {lobby.Code}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error in LeaveLobby: {ex.Message}");
        }
    }

    [HubMethodName("SoftLeaveLobby")]
    public async Task SoftLeaveLobby()
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
                return;

            if (!Players.TryGetValue(playerId, out var player))
                return;

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby == null)
                return;

            // Setze Spiel zurück aber behalte Lobby
            lobby.IsGameStarted = false;
            lobby.GameStartedAt = null;
            lobby.GameState = null;
            lobby.RankingList = null;
            lobby.SelectedThemes = null;
            
            // Informiere alle Spieler über Reset
            await Clients.Group(lobby.Code).SendAsync("LobbyReset", lobby);
            
            Console.WriteLine($"Lobby {lobby.Code} reset after game end");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error in SoftLeaveLobby: {ex.Message}");
        }
    }

    [HubMethodName("RequestThemes")]
    public async Task RequestThemes()
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
            {
                await Clients.Caller.SendAsync("ThemeError", "Spieler nicht gefunden");
                return;
            }

            if (!Players.TryGetValue(playerId, out var player))
            {
                await Clients.Caller.SendAsync("ThemeError", "Spieler nicht gefunden");
                return;
            }

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby == null)
            {
                await Clients.Caller.SendAsync("ThemeError", "Lobby nicht gefunden");
                return;
            }

            if (!player.IsHost)
            {
                await Clients.Caller.SendAsync("ThemeError", "Nur der Host kann Themen anfordern");
                return;
            }

            Console.WriteLine("📋 Loading themes from static collection...");
            await Clients.Group(lobby.Code).SendAsync("ThemeGenerationStarted");

            await Task.Delay(500);

            var themes = await _staticThemeService.GenerateRandomThemesAsync();

            if (themes == null || themes.Count == 0)
            {
                await Clients.Group(lobby.Code).SendAsync("ThemeError",
                    "Keine Themen gefunden. Prüfe ob die top100-collection.json Datei vorhanden ist.");
                return;
            }

            lobby.AvailableThemes = themes;

            await Clients.Group(lobby.Code).SendAsync("ThemesGenerated", themes);

            Console.WriteLine($"✅ Loaded {themes.Count} themes from static collection for lobby {lobby.Code}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Theme loading failed: {ex.Message}");
            await Clients.Caller.SendAsync("ThemeError", $"Fehler beim Laden der Themen: {ex.Message}");
        }
    }

    [HubMethodName("SelectThemes")]
    public async Task SelectThemes(List<ThemeSelection> selectedThemes)
    {
        try
        {
            Console.WriteLine($"Theme selection started with {selectedThemes?.Count ?? 0} themes");

            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
            {
                await Clients.Caller.SendAsync("ThemeSelectionError", "Spieler nicht gefunden");
                return;
            }

            if (!Players.TryGetValue(playerId, out var player))
            {
                await Clients.Caller.SendAsync("ThemeSelectionError", "Spieler nicht gefunden");
                return;
            }

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby == null)
            {
                await Clients.Caller.SendAsync("ThemeSelectionError", "Lobby nicht gefunden");
                return;
            }

            if (!player.IsHost)
            {
                await Clients.Caller.SendAsync("ThemeSelectionError", "Nur der Host kann Themen auswählen");
                return;
            }

            if (selectedThemes == null || selectedThemes.Count != 3)
            {
                await Clients.Caller.SendAsync("ThemeSelectionError", "Es müssen genau 3 Themen ausgewählt werden");
                return;
            }

            lobby.SelectedThemes = selectedThemes;
            Console.WriteLine($"✅ Saved {selectedThemes.Count} themes for lobby {lobby.Code}");

            await Clients.Group(lobby.Code).SendAsync("ThemesSelected", selectedThemes.Select(t => t.Title).ToList());
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Theme selection failed: {ex.Message}");
            await Clients.Caller.SendAsync("ThemeSelectionError", $"Fehler: {ex.Message}");
        }
    }

    [HubMethodName("StartGameWithSelectedThemes")]
    public async Task StartGameWithSelectedThemes()
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
            {
                await Clients.Caller.SendAsync("GameStartError", "Spieler nicht gefunden");
                return;
            }

            if (!Players.TryGetValue(playerId, out var player))
            {
                await Clients.Caller.SendAsync("GameStartError", "Spieler nicht gefunden");
                return;
            }

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby == null)
            {
                await Clients.Caller.SendAsync("GameStartError", "Lobby nicht gefunden");
                return;
            }

            if (!player.IsHost)
            {
                await Clients.Caller.SendAsync("GameStartError", "Nur der Host kann das Spiel starten");
                return;
            }

            if (lobby.SelectedThemes == null || lobby.SelectedThemes.Count != 3)
            {
                await Clients.Caller.SendAsync("GameStartError", "Es wurden noch keine 3 Themen ausgewählt");
                return;
            }

            if (lobby.Players.Count < 2)
            {
                await Clients.Caller.SendAsync("GameStartError", "Mindestens 2 Spieler erforderlich");
                return;
            }

            Console.WriteLine($"📋 Starting game with pre-selected themes for lobby {lobby.Code}");
            await Clients.Group(lobby.Code).SendAsync("Top100GenerationStarted", lobby.SelectedThemes[0].Title);

            var firstTheme = lobby.SelectedThemes[0];
            var rankingList = await _staticThemeService.GenerateTop100ListAsync(
                firstTheme.Id,
                firstTheme.Title,
                firstTheme.Description,
                firstTheme.RankingCriteria
            );

            if (rankingList.Items.Count == 0)
            {
                await Clients.Group(lobby.Code).SendAsync("GameStartError",
                    "Top 100 Liste nicht gefunden oder leer.");
                return;
            }

            lobby.RankingList = rankingList;
            await StartGameWithThemes(lobby, rankingList);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Game start failed: {ex.Message}");
            await Clients.Caller.SendAsync("GameStartError", $"Fehler: {ex.Message}");
        }
    }

    private async Task StartGameWithThemes(Lobby lobby, RankingList rankingList)
    {
        try
        {
            Console.WriteLine($"Starting game for lobby {lobby.Code}");

            lobby.IsGameStarted = true;
            lobby.GameStartedAt = DateTime.UtcNow;

            // Generate target number for first theme (1-100)
            var random = new Random();
            var targetNumber = random.Next(1, 101);
            
            // Find the item with this rank
            var targetItem = rankingList.Items.FirstOrDefault(i => i.Rank == targetNumber);
            if (targetItem == null)
            {
                // Fallback if rank doesn't exist
                targetItem = rankingList.Items[random.Next(0, rankingList.Items.Count)];
                targetNumber = targetItem.Rank;
            }

            lobby.GameState = new GameState
            {
                LobbyCode = lobby.Code,
                Settings = new GameSettings
                {
                    TimePerRound = 20,
                    RoundsPerTheme = 8,
                    TotalThemes = 3,
                    GameMode = GameMode.TurnBased
                },
                CurrentThemeIndex = 0,
                CurrentRound = 1,
                IsRoundActive = true,
                RoundStartTime = DateTime.UtcNow,
                GuessedItems = new List<RankingItem>(),
                PlayerScores = new Dictionary<string, int>(),
                CurrentPlayerIndex = 0,
                TurnOrder = lobby.Players.Select(p => p.Id).ToList(),
                CurrentTurnStartTime = DateTime.UtcNow,
                TurnsInCurrentRound = 0,
                CurrentItem = targetItem // Store target item
            };

            lobby.GameState.AllThemes.Add(rankingList);

            foreach (var p in lobby.Players)
            {
                lobby.GameState.PlayerScores[p.Id] = 0;
            }

            var gameData = new GameStartData
            {
                Theme = rankingList.Title,
                ThemeId = rankingList.ThemeId,
                Players = lobby.Players,
                LobbyCode = lobby.Code,
                RankingList = rankingList,
                GameSettings = lobby.GameState.Settings,
                CurrentThemeIndex = 0,
                CurrentRound = 1,
                CurrentPlayerId = lobby.GameState.TurnOrder[0],
                TurnOrder = lobby.GameState.TurnOrder
            };

            Console.WriteLine($"Sending GameStarted event to {lobby.Players.Count} players");
            await Clients.Group(lobby.Code).SendAsync("GameStarted", gameData);

            // Give frontend time to initialize
            await Task.Delay(2000);

            // Send target number to all players
            Console.WriteLine($"🎯 SENDING Target number for theme '{rankingList.Title}': {targetNumber}");
            await Clients.Group(lobby.Code).SendAsync("TargetNumberRevealed", new
            {
                targetNumber = targetNumber,
                theme = rankingList.Title,
                targetItem = new { rank = targetNumber, name = "???", value = "???" }
            });

            // Another short delay before starting first turn
            await Task.Delay(1000);

            await StartPlayerTurn(lobby);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error starting game: {ex.Message}");
            await Clients.Group(lobby.Code).SendAsync("GameStartError", $"Fehler beim Spielstart: {ex.Message}");
        }
    }

    private async Task StartPlayerTurn(Lobby lobby)
    {
        try
        {
            var gameState = lobby.GameState!;
            
            if (LobbyTimers.TryRemove(lobby.Code, out var existingCts))
            {
                existingCts.Cancel();
                existingCts.Dispose();
                Console.WriteLine($"⏰ Cancelled existing timer for lobby {lobby.Code}");
            }

            var currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex];
            var currentPlayer = lobby.Players.First(p => p.Id == currentPlayerId);

            gameState.CurrentTurnStartTime = DateTime.UtcNow;

            var turnData = new
            {
                playerId = currentPlayerId,
                playerName = currentPlayer.Name,
                playerIndex = gameState.CurrentPlayerIndex,
                round = gameState.CurrentRound,
                theme = gameState.AllThemes[gameState.CurrentThemeIndex].Title,
                timeLimit = gameState.Settings.TimePerRound,
                turnsInRound = gameState.TurnsInCurrentRound,
                totalPlayers = gameState.TurnOrder.Count
            };

            Console.WriteLine($"🎯 Starting turn for {currentPlayer.Name} in round {gameState.CurrentRound}");

            await Clients.Group(lobby.Code).SendAsync("PlayerTurnStarted", turnData);

            // Start timer in background
            var lobbyCode = lobby.Code;
            var turnStartTime = gameState.CurrentTurnStartTime;
            var timeLimit = gameState.Settings.TimePerRound;
            
            _ = Task.Run(async () => await StartTurnTimerWithContext(lobbyCode, timeLimit, turnStartTime));

            Console.WriteLine($"⏰ Timer started for {currentPlayer.Name} - {gameState.Settings.TimePerRound} seconds");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error starting player turn: {ex.Message}");
        }
    }

    private async Task StartTurnTimerWithContext(string lobbyCode, int seconds, DateTime turnStartTime)
    {
        var cts = new CancellationTokenSource();
        LobbyTimers[lobbyCode] = cts;
        
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(seconds), cts.Token);
            
            if (!cts.Token.IsCancellationRequested && Lobbies.TryGetValue(lobbyCode, out var lobby))
            {
                if (lobby.GameState != null && 
                    lobby.GameState.IsRoundActive &&
                    lobby.GameState.CurrentTurnStartTime == turnStartTime)
                {
                    Console.WriteLine($"⏰ Timer expired for lobby {lobbyCode}");
                    
                    using (var scope = _serviceProvider.CreateScope())
                    {
                        var hubContext = scope.ServiceProvider.GetRequiredService<IHubContext<GameHub>>();
                        
                        var currentPlayerId = lobby.GameState.TurnOrder[lobby.GameState.CurrentPlayerIndex];
                        await hubContext.Clients.Group(lobbyCode).SendAsync("TimeUp", new { playerId = currentPlayerId });
                        
                        await EndPlayerTurnFromTimer(lobby, hubContext);
                    }
                }
            }
        }
        catch (TaskCanceledException)
        {
            Console.WriteLine($"⏰ Timer cancelled for lobby {lobbyCode}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error in timer for lobby {lobbyCode}: {ex.Message}");
        }
        finally
        {
            if (LobbyTimers.TryGetValue(lobbyCode, out var currentCts) && currentCts == cts)
            {
                LobbyTimers.TryRemove(lobbyCode, out _);
            }
            cts.Dispose();
        }
    }

    private async Task EndPlayerTurn(Lobby lobby)
    {
        await EndPlayerTurnInternal(lobby, null);
    }

    private async Task EndPlayerTurnFromTimer(Lobby lobby, IHubContext<GameHub> hubContext)
    {
        await EndPlayerTurnInternal(lobby, hubContext);
    }

    private async Task EndPlayerTurnInternal(Lobby lobby, IHubContext<GameHub>? hubContext)
    {
        try
        {
            var gameState = lobby.GameState!;
            
            if (LobbyTimers.TryRemove(lobby.Code, out var cts))
            {
                cts.Cancel();
                cts.Dispose();
                Console.WriteLine($"⏰ Timer cancelled for lobby {lobby.Code}");
            }
            
            var currentPlayer = lobby.Players.FirstOrDefault(p => p.Id == gameState.TurnOrder[gameState.CurrentPlayerIndex]);
            Console.WriteLine($"Ending turn for {currentPlayer?.Name ?? "Unknown"} (index {gameState.CurrentPlayerIndex})");

            gameState.CurrentPlayerIndex = (gameState.CurrentPlayerIndex + 1) % gameState.TurnOrder.Count;
            gameState.TurnsInCurrentRound++;

            if (gameState.TurnsInCurrentRound >= gameState.TurnOrder.Count)
            {
                if (hubContext != null)
                {
                    await EndCurrentRoundWithContext(lobby, hubContext);
                }
                else
                {
                    await EndCurrentRound(lobby);
                }
            }
            else
            {
                if (hubContext != null)
                {
                    await StartPlayerTurnWithContext(lobby, hubContext);
                }
                else
                {
                    await StartPlayerTurn(lobby);
                }
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error ending player turn: {ex.Message}");
        }
    }

    private async Task StartPlayerTurnWithContext(Lobby lobby, IHubContext<GameHub> hubContext)
    {
        try
        {
            var gameState = lobby.GameState!;
            
            if (LobbyTimers.TryRemove(lobby.Code, out var existingCts))
            {
                existingCts.Cancel();
                existingCts.Dispose();
            }

            var currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex];
            var currentPlayer = lobby.Players.First(p => p.Id == currentPlayerId);

            gameState.CurrentTurnStartTime = DateTime.UtcNow;

            var turnData = new
            {
                playerId = currentPlayerId,
                playerName = currentPlayer.Name,
                playerIndex = gameState.CurrentPlayerIndex,
                round = gameState.CurrentRound,
                theme = gameState.AllThemes[gameState.CurrentThemeIndex].Title,
                timeLimit = gameState.Settings.TimePerRound,
                turnsInRound = gameState.TurnsInCurrentRound,
                totalPlayers = gameState.TurnOrder.Count
            };

            Console.WriteLine($"🎯 Starting turn for {currentPlayer.Name} in round {gameState.CurrentRound}");

            await hubContext.Clients.Group(lobby.Code).SendAsync("PlayerTurnStarted", turnData);

            var lobbyCode = lobby.Code;
            var turnStartTime = gameState.CurrentTurnStartTime;
            var timeLimit = gameState.Settings.TimePerRound;
            
            _ = Task.Run(async () => await StartTurnTimerWithContext(lobbyCode, timeLimit, turnStartTime));

            Console.WriteLine($"⏰ Timer started for {currentPlayer.Name} - {gameState.Settings.TimePerRound} seconds");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error starting player turn with context: {ex.Message}");
        }
    }

    [HubMethodName("SubmitNameGuess")]
    public async Task SubmitNameGuess(string guess)
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
            {
                await Clients.Caller.SendAsync("GuessError", "Spieler nicht gefunden");
                return;
            }

            if (!Players.TryGetValue(playerId, out var player))
            {
                await Clients.Caller.SendAsync("GuessError", "Spieler nicht gefunden");
                return;
            }

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby?.GameState == null || !lobby.GameState.IsRoundActive)
            {
                await Clients.Caller.SendAsync("GuessError", "Keine aktive Runde");
                return;
            }

            var gameState = lobby.GameState;

            var currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex];
            if (playerId != currentPlayerId)
            {
                await Clients.Caller.SendAsync("GuessError", "Du bist nicht dran!");
                return;
            }

            var normalizedGuess = NormalizeGuess(guess);

            if (gameState.GuessedItems.Any(g => NormalizeGuess(g.Name) == normalizedGuess))
            {
                await Clients.Caller.SendAsync("GuessError", "Bereits erraten");
                return;
            }

            var currentTheme = gameState.AllThemes[gameState.CurrentThemeIndex];
            var targetItem = gameState.CurrentItem;
            
            if (targetItem == null)
            {
                Console.WriteLine("❌ ERROR: No target item in game state!");
                await Clients.Caller.SendAsync("GuessError", "Kein Ziel-Item gefunden");
                return;
            }

            var matchedItem = FindMatchingItem(currentTheme.Items, normalizedGuess, gameState.GuessedItems);

            if (matchedItem != null)
            {
                var targetRank = targetItem.Rank;
                var guessedRank = matchedItem.Rank;
                var distance = Math.Abs(targetRank - guessedRank);
                
                int points;
                if (distance == 0)
                {
                    points = 200;
                }
                else
                {
                    points = Math.Max(0, 100 - distance);
                }

                gameState.PlayerScores[playerId] = gameState.PlayerScores.GetValueOrDefault(playerId, 0) + points;
                gameState.GuessedItems.Add(matchedItem);

                await Clients.Group(lobby.Code).SendAsync("CorrectGuess", new
                {
                    playerId = playerId,
                    playerName = player.Name,
                    item = matchedItem,
                    points = points,
                    totalScore = gameState.PlayerScores[playerId],
                    guessedCount = gameState.GuessedItems.Count,
                    continuesTurn = true,
                    targetRank = targetRank,
                    guessedRank = guessedRank,
                    distance = distance,
                    isPerfectMatch = distance == 0
                });

                await EndPlayerTurn(lobby);
                
                Console.WriteLine($"✅ {player.Name} guessed #{guessedRank} {matchedItem.Name} - Distance from target #{targetRank}: {distance} - Points: {points}");
            }
            else
            {
                await Clients.Group(lobby.Code).SendAsync("WrongGuess", new
                {
                    playerId = playerId,
                    playerName = player.Name,
                    guess = guess,
                    turnEnds = true
                });

                Console.WriteLine($"❌ {player.Name} guessed '{guess}' - wrong, ending turn");
                
                await EndPlayerTurn(lobby);
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Submit name guess failed: {ex.Message}");
            await Clients.Caller.SendAsync("GuessError", "Fehler beim Raten");
        }
    }

    [HubMethodName("SkipTurn")]
    public async Task SkipTurn()
    {
        try
        {
            if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
                return;

            var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
            if (lobby?.GameState == null)
                return;

            var gameState = lobby.GameState;
            var currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex];
            
            if (playerId != currentPlayerId)
            {
                await Clients.Caller.SendAsync("GuessError", "Du bist nicht dran!");
                return;
            }

            Console.WriteLine($"Player {playerId} skipped turn");
            await Clients.Group(lobby.Code).SendAsync("TurnSkipped", new { playerId, playerName = Players[playerId].Name });
            await EndPlayerTurn(lobby);
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error skipping turn: {ex.Message}");
        }
    }

    private async Task EndCurrentRound(Lobby lobby)
    {
        await EndCurrentRoundInternal(lobby, null);
    }

    private async Task EndCurrentRoundWithContext(Lobby lobby, IHubContext<GameHub> hubContext)
    {
        await EndCurrentRoundInternal(lobby, hubContext);
    }

    private async Task EndCurrentRoundInternal(Lobby lobby, IHubContext<GameHub>? hubContext)
    {
        try
        {
            var gameState = lobby.GameState!;
            gameState.IsRoundActive = false;
            gameState.TurnsInCurrentRound = 0;

            if (LobbyTimers.TryRemove(lobby.Code, out var cts))
            {
                cts.Cancel();
                cts.Dispose();
            }

            var roundEndData = new
            {
                round = gameState.CurrentRound,
                guessedItems = gameState.GuessedItems.OrderBy(i => i.Rank).ToList(),
                playerScores = gameState.PlayerScores,
                totalItemsFound = gameState.GuessedItems.Count,
                theme = gameState.AllThemes[gameState.CurrentThemeIndex].Title
            };

            if (hubContext != null)
            {
                await hubContext.Clients.Group(lobby.Code).SendAsync("RoundEnded", roundEndData);
            }
            else
            {
                await Clients.Group(lobby.Code).SendAsync("RoundEnded", roundEndData);
            }

            Console.WriteLine($"🏁 Round {gameState.CurrentRound} ended in lobby {lobby.Code}");

            await Task.Delay(5000);

            gameState.CurrentRound++;
            
            if (gameState.CurrentRound > gameState.Settings.RoundsPerTheme)
            {
                if (hubContext != null)
                {
                    await EndThemeWithContext(lobby, hubContext);
                }
                else
                {
                    await EndTheme(lobby);
                }
            }
            else
            {
                gameState.IsRoundActive = true;
                gameState.CurrentPlayerIndex = 0;
                
                if (hubContext != null)
                {
                    await StartPlayerTurnWithContext(lobby, hubContext);
                }
                else
                {
                    await StartPlayerTurn(lobby);
                }
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error ending round: {ex.Message}");
        }
    }

    private async Task EndTheme(Lobby lobby)
    {
        await EndThemeInternal(lobby, null);
    }

    private async Task EndThemeWithContext(Lobby lobby, IHubContext<GameHub> hubContext)
    {
        await EndThemeInternal(lobby, hubContext);
    }

    private async Task EndThemeInternal(Lobby lobby, IHubContext<GameHub>? hubContext)
    {
        try
        {
            var gameState = lobby.GameState!;
            
            var themeEndData = new
            {
                themeIndex = gameState.CurrentThemeIndex,
                themeName = gameState.AllThemes[gameState.CurrentThemeIndex].Title,
                guessedItems = gameState.GuessedItems.OrderBy(i => i.Rank).ToList(),
                playerScores = gameState.PlayerScores,
                targetItem = gameState.CurrentItem // Reveal the target item
            };

            if (hubContext != null)
            {
                await hubContext.Clients.Group(lobby.Code).SendAsync("ThemeEnded", themeEndData);
            }
            else
            {
                await Clients.Group(lobby.Code).SendAsync("ThemeEnded", themeEndData);
            }

            gameState.CurrentThemeIndex++;
            
            if (gameState.CurrentThemeIndex < gameState.Settings.TotalThemes)
            {
                if (gameState.CurrentThemeIndex >= gameState.AllThemes.Count)
                {
                    if (lobby.SelectedThemes != null && gameState.CurrentThemeIndex < lobby.SelectedThemes.Count)
                    {
                        var nextTheme = lobby.SelectedThemes[gameState.CurrentThemeIndex];
                        var rankingList = await _staticThemeService.GenerateTop100ListAsync(
                            nextTheme.Id,
                            nextTheme.Title,
                            nextTheme.Description,
                            nextTheme.RankingCriteria
                        );
                        
                        gameState.AllThemes.Add(rankingList);
                        
                        // Generate new target number for next theme
                        var random = new Random();
                        var targetNumber = random.Next(1, 101);
                        var targetItem = rankingList.Items.FirstOrDefault(i => i.Rank == targetNumber);
                        if (targetItem == null)
                        {
                            targetItem = rankingList.Items[random.Next(0, rankingList.Items.Count)];
                            targetNumber = targetItem.Rank;
                        }
                        gameState.CurrentItem = targetItem;
                        
                        gameState.CurrentRound = 1;
                        gameState.GuessedItems.Clear();
                        gameState.IsRoundActive = true;
                        gameState.CurrentPlayerIndex = 0;
                        
                        var nextThemeData = new
                        {
                            theme = rankingList,
                            themeIndex = gameState.CurrentThemeIndex,
                            targetNumber = targetNumber,
                            targetItem = new { rank = targetNumber, name = "???", value = "???" }
                        };

                        if (hubContext != null)
                        {
                            await hubContext.Clients.Group(lobby.Code).SendAsync("NextThemeStarted", nextThemeData);
                            
                            await Task.Delay(1000);
                            
                            await hubContext.Clients.Group(lobby.Code).SendAsync("TargetNumberRevealed", new
                            {
                                targetNumber = targetNumber,
                                theme = rankingList.Title,
                                targetItem = new { rank = targetNumber, name = "???", value = "???" }
                            });
                            
                            await StartPlayerTurnWithContext(lobby, hubContext);
                        }
                        else
                        {
                            await Clients.Group(lobby.Code).SendAsync("NextThemeStarted", nextThemeData);
                            
                            await Task.Delay(1000);
                            
                            await Clients.Group(lobby.Code).SendAsync("TargetNumberRevealed", new
                            {
                                targetNumber = targetNumber,
                                theme = rankingList.Title,
                                targetItem = new { rank = targetNumber, name = "???", value = "???" }
                            });
                            
                            await StartPlayerTurn(lobby);
                        }
                    }
                    else
                    {
                        Console.WriteLine($"❌ No theme available for index {gameState.CurrentThemeIndex}");
                        if (hubContext != null)
                        {
                            await EndGameWithContext(lobby, hubContext);
                        }
                        else
                        {
                            await EndGame(lobby);
                        }
                    }
                }
                else
                {
                    // Generate new target number for existing theme
                    var random = new Random();
                    var targetNumber = random.Next(1, 101);
                    var currentRankingList = gameState.AllThemes[gameState.CurrentThemeIndex];
                    var targetItem = currentRankingList.Items.FirstOrDefault(i => i.Rank == targetNumber);
                    if (targetItem == null)
                    {
                        targetItem = currentRankingList.Items[random.Next(0, currentRankingList.Items.Count)];
                        targetNumber = targetItem.Rank;
                    }
                    gameState.CurrentItem = targetItem;
                    
                    gameState.CurrentRound = 1;
                    gameState.GuessedItems.Clear();
                    gameState.IsRoundActive = true;
                    gameState.CurrentPlayerIndex = 0;
                    
                    var nextThemeData = new
                    {
                        theme = gameState.AllThemes[gameState.CurrentThemeIndex],
                        themeIndex = gameState.CurrentThemeIndex,
                        targetNumber = targetNumber,
                        targetItem = new { rank = targetNumber, name = "???", value = "???" }
                    };

                    if (hubContext != null)
                    {
                        await hubContext.Clients.Group(lobby.Code).SendAsync("NextThemeStarted", nextThemeData);
                        
                        await Task.Delay(1000);
                        
                        await hubContext.Clients.Group(lobby.Code).SendAsync("TargetNumberRevealed", new
                        {
                            targetNumber = targetNumber,
                            theme = currentRankingList.Title,
                            targetItem = new { rank = targetNumber, name = "???", value = "???" }
                        });
                        
                        await StartPlayerTurnWithContext(lobby, hubContext);
                    }
                    else
                    {
                        await Clients.Group(lobby.Code).SendAsync("NextThemeStarted", nextThemeData);
                        
                        await Task.Delay(1000);
                        
                        await Clients.Group(lobby.Code).SendAsync("TargetNumberRevealed", new
                        {
                            targetNumber = targetNumber,
                            theme = currentRankingList.Title,
                            targetItem = new { rank = targetNumber, name = "???", value = "???" }
                        });
                        
                        await StartPlayerTurn(lobby);
                    }
                }
            }
            else
            {
                if (hubContext != null)
                {
                    await EndGameWithContext(lobby, hubContext);
                }
                else
                {
                    await EndGame(lobby);
                }
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error ending theme: {ex.Message}");
        }
    }

    private async Task EndGame(Lobby lobby)
    {
        await EndGameInternal(lobby, null);
    }

    private async Task EndGameWithContext(Lobby lobby, IHubContext<GameHub> hubContext)
    {
        await EndGameInternal(lobby, hubContext);
    }

    private async Task EndGameInternal(Lobby lobby, IHubContext<GameHub>? hubContext)
    {
        try
        {
            var gameState = lobby.GameState!;
            lobby.IsGameStarted = false;

            if (LobbyTimers.TryRemove(lobby.Code, out var cts))
            {
                cts.Cancel();
                cts.Dispose();
            }

            var winner = gameState.PlayerScores.OrderByDescending(kvp => kvp.Value).First();
            var winnerPlayer = lobby.Players.FirstOrDefault(p => p.Id == winner.Key);

            var gameEndData = new GameEndData
            {
                FinalScores = new Dictionary<string, int>(gameState.PlayerScores),
                PlayerRanking = lobby.Players.OrderByDescending(p => gameState.PlayerScores.GetValueOrDefault(p.Id, 0))
                    .ToList(),
                WinnerId = winner.Key,
                WinnerName = winnerPlayer?.Name ?? "Unbekannt",
                GameEndTime = DateTime.UtcNow,
                TotalThemesPlayed = gameState.CurrentThemeIndex,
                TotalRoundsPlayed = gameState.CurrentThemeIndex * gameState.Settings.RoundsPerTheme
            };

            if (hubContext != null)
            {
                await hubContext.Clients.Group(lobby.Code).SendAsync("GameEnded", gameEndData);
            }
            else
            {
                await Clients.Group(lobby.Code).SendAsync("GameEnded", gameEndData);
            }

            Console.WriteLine($"🎊 Game ended in lobby {lobby.Code}. Winner: {winnerPlayer?.Name} with {winner.Value} points");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error ending game: {ex.Message}");
        }
    }

    [HubMethodName("RequestGameState")]
public async Task RequestGameState()
{
    try
    {
        if (!PlayerConnections.TryGetValue(Context.ConnectionId, out var playerId))
        {
            await Clients.Caller.SendAsync("GameStateError", "Spieler nicht gefunden");
            return;
        }

        var lobby = Lobbies.Values.FirstOrDefault(l => l.Players.Any(p => p.Id == playerId));
        if (lobby == null)
        {
            await Clients.Caller.SendAsync("GameStateError", "Keine aktive Lobby gefunden");
            return;
        }

        // Sende kompletten Lobby Status
        if (!lobby.IsGameStarted)
        {
            // Spieler ist in Lobby aber Spiel hat noch nicht begonnen
            await Clients.Caller.SendAsync("LobbyStateUpdate", new
            {
                lobby = lobby,
                playerId = playerId,
                isInLobby = true,
                isGameStarted = false
            });
        }
        else if (lobby.GameState != null)
        {
            // Spiel läuft - sende KOMPLETTE Game Data für Recovery
            var gameState = lobby.GameState;
            var currentTheme = gameState.AllThemes[gameState.CurrentThemeIndex];
            
            // Erstelle komplette GameStartData wie beim ursprünglichen Start
            var gameData = new GameStartData
            {
                Theme = currentTheme.Title,
                ThemeId = currentTheme.ThemeId,
                Players = lobby.Players,
                LobbyCode = lobby.Code,
                RankingList = currentTheme,
                GameSettings = gameState.Settings,
                CurrentThemeIndex = gameState.CurrentThemeIndex,
                CurrentRound = gameState.CurrentRound,
                CurrentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex],
                TurnOrder = gameState.TurnOrder
            };

            // Sende zuerst die kompletten Spieldaten
            await Clients.Caller.SendAsync("GameRecovered", new
            {
                gameData = gameData,
                playerId = playerId,
                currentState = new
                {
                    currentRound = gameState.CurrentRound,
                    currentThemeIndex = gameState.CurrentThemeIndex,
                    guessedItems = gameState.GuessedItems,
                    playerScores = gameState.PlayerScores,
                    isRoundActive = gameState.IsRoundActive,
                    currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex],
                    currentPlayerName = lobby.Players.First(p => p.Id == gameState.TurnOrder[gameState.CurrentPlayerIndex]).Name,
                    turnOrder = gameState.TurnOrder,
                    turnsInRound = gameState.TurnsInCurrentRound,
                    targetNumber = gameState.CurrentItem?.Rank ?? 0,
                    targetItem = gameState.CurrentItem
                }
            });

            // Wenn eine Runde aktiv ist, sende auch den aktuellen Turn-Status
            if (gameState.IsRoundActive)
            {
                var timeElapsed = (DateTime.UtcNow - gameState.CurrentTurnStartTime).TotalSeconds;
                var timeLeft = Math.Max(0, gameState.Settings.TimePerRound - (int)timeElapsed);
                
                await Clients.Caller.SendAsync("TurnStatusUpdate", new
                {
                    isActive = true,
                    currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex],
                    timeLeft = timeLeft,
                    round = gameState.CurrentRound,
                    theme = currentTheme.Title
                });
            }
        }
    }
    catch (Exception ex)
    {
        Console.WriteLine($"❌ Request game state failed: {ex.Message}");
        await Clients.Caller.SendAsync("GameStateError", "Fehler beim Abrufen des Spielstatus");
    }
}

    private async Task SendCurrentGameState(Lobby lobby, string playerId)
    {
        try
        {
            var gameState = lobby.GameState!;
            var timeElapsed = (DateTime.UtcNow - gameState.CurrentTurnStartTime).TotalSeconds;
            var timeLeft = Math.Max(0, gameState.Settings.TimePerRound - (int)timeElapsed);
            
            var currentPlayerId = gameState.TurnOrder[gameState.CurrentPlayerIndex];
            var currentPlayer = lobby.Players.First(p => p.Id == currentPlayerId);

            var playerConnection = Players[playerId].ConnectionId;

            // Include target number in game state
            var targetNumber = gameState.CurrentItem?.Rank ?? 0;

            await Clients.Client(playerConnection).SendAsync("GameStateUpdate", new
            {
                currentRound = gameState.CurrentRound,
                currentThemeIndex = gameState.CurrentThemeIndex,
                timeLeft = timeLeft,
                guessedItems = gameState.GuessedItems,
                playerScores = gameState.PlayerScores,
                isRoundActive = gameState.IsRoundActive,
                theme = gameState.AllThemes[gameState.CurrentThemeIndex],
                currentPlayerId = currentPlayerId,
                currentPlayerName = currentPlayer.Name,
                turnOrder = gameState.TurnOrder,
                turnsInRound = gameState.TurnsInCurrentRound,
                gameSettings = gameState.Settings,
                targetNumber = targetNumber // Include target number
            });
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error sending game state: {ex.Message}");
        }
    }

    // UTILITY METHODS
    private string NormalizeGuess(string guess)
    {
        return guess.ToLowerInvariant()
            .Trim()
            .Replace(".", "")
            .Replace(",", "")
            .Replace("'", "")
            .Replace("\"", "")
            .Replace("-", " ")
            .Replace("_", " ")
            .Replace("  ", " ");
    }

    private RankingItem? FindMatchingItem(List<RankingItem> items, string normalizedGuess, List<RankingItem> alreadyGuessed)
    {
        var availableItems = items.Where(item => 
            !alreadyGuessed.Any(g => NormalizeGuess(g.Name) == NormalizeGuess(item.Name))
        ).ToList();

        // 1. Exact match
        var exactMatch = availableItems.FirstOrDefault(item =>
            NormalizeGuess(item.Name) == normalizedGuess);
        if (exactMatch != null) return exactMatch;

        // 2. Partial match (substring)
        var partialMatch = availableItems.FirstOrDefault(item =>
        {
            var normalizedItemName = NormalizeGuess(item.Name);
            // Minimum 6 characters for partial match
            if (normalizedGuess.Length >= 6)
            {
                return normalizedItemName.Contains(normalizedGuess) ||
                       normalizedGuess.Contains(normalizedItemName);
            }
            return false;
        });
        if (partialMatch != null) return partialMatch;

        // 3. Fuzzy matching - only 1 typo allowed
        var fuzzyMatch = availableItems.FirstOrDefault(item =>
        {
            var normalizedItemName = NormalizeGuess(item.Name);
            var distance = CalculateLevenshteinDistance(normalizedItemName, normalizedGuess);
            
            // Only 1 typo allowed and length difference max 1
            return distance == 1 && 
                   Math.Abs(normalizedItemName.Length - normalizedGuess.Length) <= 1;
        });

        return fuzzyMatch;
    }

    private int CalculateLevenshteinDistance(string s1, string s2)
    {
        if (string.IsNullOrEmpty(s1)) return s2?.Length ?? 0;
        if (string.IsNullOrEmpty(s2)) return s1.Length;

        var matrix = new int[s1.Length + 1, s2.Length + 1];

        for (int i = 0; i <= s1.Length; i++)
            matrix[i, 0] = i;
        for (int j = 0; j <= s2.Length; j++)
            matrix[0, j] = j;

        for (int i = 1; i <= s1.Length; i++)
        {
            for (int j = 1; j <= s2.Length; j++)
            {
                var cost = s1[i - 1] == s2[j - 1] ? 0 : 1;
                matrix[i, j] = Math.Min(
                    Math.Min(matrix[i - 1, j] + 1, matrix[i, j - 1] + 1),
                    matrix[i - 1, j - 1] + cost);
            }
        }

        return matrix[s1.Length, s2.Length];
    }

    private int CalculatePoints(int rank)
    {
        return Math.Max(1, 101 - rank);
    }

    private string GenerateLobbyCode()
    {
        const string chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        var random = new Random();
        string code;

        do
        {
            code = new string(Enumerable.Repeat(chars, 6)
                .Select(s => s[random.Next(s.Length)]).ToArray());
        } while (Lobbies.ContainsKey(code));

        return code;
    }
}