namespace WebCore.Models;

public class GameStatistics
{
    public string LobbyCode { get; set; } = string.Empty;
    public DateTime GameStarted { get; set; }
    public DateTime? GameEnded { get; set; }
    public TimeSpan GameDuration => GameEnded?.Subtract(GameStarted) ?? TimeSpan.Zero;
    
    public int TotalRoundsPlayed { get; set; }
    public int TotalItemsGuessed { get; set; }
    public int TotalPointsScored { get; set; }
    
    public Dictionary<string, PlayerStatistics> PlayerStats { get; set; } = new();
    public List<string> AllGuesses { get; set; } = new(); // Alle Versuche für Analyse
    public Dictionary<int, int> ItemsFoundByRank { get; set; } = new(); // Welche Ränge wurden gefunden
}