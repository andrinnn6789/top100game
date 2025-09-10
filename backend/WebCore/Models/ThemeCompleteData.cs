namespace WebCore.Models;

public class ThemeCompleteData
{
    public int CompletedThemeIndex { get; set; }
    public string CompletedThemeName { get; set; } = string.Empty;
    public Dictionary<string, int> CurrentScores { get; set; } = new();
    public bool HasNextTheme { get; set; }
    public int NextThemeIndex { get; set; }
}