namespace WebCore.Models;

public class PlayerStatistics
{
    public string PlayerId { get; set; } = string.Empty;
    public string PlayerName { get; set; } = string.Empty;
    public int TotalScore { get; set; }
    public int CorrectGuesses { get; set; }
    public int TotalGuesses { get; set; }
    public double AccuracyRate => TotalGuesses > 0 ? (double)CorrectGuesses / TotalGuesses : 0;
    public int BestSingleScore { get; set; } // Höchster Punktwert pro Item
    public List<RankingItem> ItemsFound { get; set; } = new();
    public TimeSpan TotalPlayTime { get; set; }
}