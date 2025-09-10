namespace WebCore.Models;

public class GuessResult
{
    public string PlayerId { get; set; } = string.Empty;
    public string PlayerName { get; set; } = string.Empty;
    public string Guess { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
    public RankingItem? MatchedItem { get; set; }
    public int PointsEarned { get; set; }
    public DateTime GuessedAt { get; set; }
    public string MatchType { get; set; } = string.Empty; // "exact", "partial", "fuzzy"
}