namespace WebCore.Models;

public class RoundSettings
{
    public int TimeLimit { get; set; } = 120; // Sekunden
    public int MaxItemsToFind { get; set; } = 50; // Maximum Items pro Runde
    public int MinItemsToFind { get; set; } = 10; // Minimum Items um Runde zu beenden
    public bool AllowPartialMatches { get; set; } = true;
    public bool AllowFuzzyMatching { get; set; } = true;
    public int FuzzyMatchThreshold { get; set; } = 2; // Max Levenshtein Distance
    public bool ShowHintsAfterTime { get; set; } = true;
    public int HintShowTime { get; set; } = 60; // Nach wieviel Sekunden Hints anzeigen
}