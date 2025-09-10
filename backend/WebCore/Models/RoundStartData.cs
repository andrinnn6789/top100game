namespace WebCore.Models;

public class RoundStartData
{
    public int ThemeIndex { get; set; }
    public int Round { get; set; }
    public RankingItem Item { get; set; } = new();
    public int TimeLimit { get; set; }
    public string ThemeTitle { get; set; } = string.Empty;
}