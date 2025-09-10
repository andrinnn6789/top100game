namespace WebCore.Models;

public class GameStartData
{
    public string Theme { get; set; } = string.Empty;
    public string ThemeId { get; set; } = string.Empty;
    public List<Player> Players { get; set; } = new();
    public string LobbyCode { get; set; } = string.Empty;
    public RankingList RankingList { get; set; } = new();
    public GameSettings GameSettings { get; set; } = new();
    public int CurrentThemeIndex { get; set; } = 0;
    public int CurrentRound { get; set; } = 1;
    
    // NEU: Turn-Based Properties
    public string CurrentPlayerId { get; set; } = string.Empty;
    public List<string> TurnOrder { get; set; } = new();
}