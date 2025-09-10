namespace WebCore.Models;

public class GameEndData
{
    public Dictionary<string, int> FinalScores { get; set; } = new();
    public List<Player> PlayerRanking { get; set; } = new();
    public string WinnerId { get; set; } = string.Empty;
    public string WinnerName { get; set; } = string.Empty;
    public DateTime GameEndTime { get; set; }
    public int TotalThemesPlayed { get; set; }
    public int TotalRoundsPlayed { get; set; }
}