namespace WebCore.Models;

public class RoundEndData
{
    public RankingItem Item { get; set; } = new();
    public int ActualRank { get; set; }
    public List<PlayerGuess> Results { get; set; } = new();
    public Dictionary<string, int> UpdatedScores { get; set; } = new();
}