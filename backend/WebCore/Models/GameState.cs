namespace WebCore.Models;

public class GameState
{
    public string LobbyCode { get; set; } = string.Empty;
    public List<RankingList> AllThemes { get; set; } = new();
    public int CurrentThemeIndex { get; set; } = 0;
    public int CurrentRound { get; set; } = 1;
    public GameSettings Settings { get; set; } = new();
    public Dictionary<string, int> PlayerScores { get; set; } = new();
    
    // Name Guessing Properties
    public List<RankingItem> GuessedItems { get; set; } = new();
    public DateTime RoundStartTime { get; set; }
    public bool IsRoundActive { get; set; } = false;
    
    // NEU: Turn-Based Properties
    public int CurrentPlayerIndex { get; set; } = 0;
    public List<string> TurnOrder { get; set; } = new();
    public DateTime CurrentTurnStartTime { get; set; }
    public int TurnsInCurrentRound { get; set; } = 0;
    
    // Legacy Properties
    public List<RoundResult> RoundHistory { get; set; } = new();
    public RankingItem? CurrentItem { get; set; }
    public Dictionary<string, PlayerGuess> CurrentRoundGuesses { get; set; } = new();
}