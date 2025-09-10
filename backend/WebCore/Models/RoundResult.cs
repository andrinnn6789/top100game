namespace WebCore.Models;

public class RoundResult
{
    public int ThemeIndex { get; set; }
    public int Round { get; set; }
    public RankingItem Item { get; set; } = new();
    public List<PlayerGuess> PlayerGuesses { get; set; } = new();
    public DateTime CompletedAt { get; set; }
}