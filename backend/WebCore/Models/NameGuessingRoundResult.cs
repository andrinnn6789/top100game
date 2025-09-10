namespace WebCore.Models;

public class NameGuessingRoundResult
{
    public int Round { get; set; }
    public int ThemeIndex { get; set; }
    public string ThemeName { get; set; } = string.Empty;
    public List<RankingItem> GuessedItems { get; set; } = new();
    public Dictionary<string, int> PlayerScores { get; set; } = new();
    public Dictionary<string, List<string>> PlayerGuesses { get; set; } = new(); // Alle Versuche pro Spieler
    public DateTime StartedAt { get; set; }
    public DateTime CompletedAt { get; set; }
    public TimeSpan Duration => CompletedAt - StartedAt;
    public int TotalItemsFound => GuessedItems.Count;
    public int TotalPointsAwarded => GuessedItems.Sum(item => 101 - item.Rank);
}