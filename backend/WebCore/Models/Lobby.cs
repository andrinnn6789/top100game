namespace WebCore.Models;

public class Lobby
{
    public string Code { get; set; } = string.Empty;
    public string HostId { get; set; } = string.Empty;
    public List<Player> Players { get; set; } = new();
    public int MaxPlayers { get; set; } = 8;
    public bool IsGameStarted { get; set; }
    public string? CurrentTheme { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? GameStartedAt { get; set; }
    public RankingList? RankingList { get; set; }
    public List<ThemeOption>? AvailableThemes { get; set; }
    public List<ThemeSelection>? SelectedThemes { get; set; } // NEU: Gespeicherte Themen
    public GameState? GameState { get; set; }
}