namespace WebCore.Models
{
    public class GameSettings
    {
        public int TotalThemes { get; set; } = 3;      // 3 verschiedene Top-100 Listen
        public int RoundsPerTheme { get; set; } = 8;   // 8 Runden pro Liste
        public int TimePerRound { get; set; } = 20;    // 20 Sekunden pro Spielerzug
        public bool AllowSkipping { get; set; } = true;
        public RoundSettings RoundSettings { get; set; } = new();
        public bool EnableHints { get; set; } = true;
        public bool ShowProgressBar { get; set; } = true;
        public GameMode GameMode { get; set; } = GameMode.TurnBased; // Abwechselnd raten
    }
}