namespace WebCore.Models;

public class PlayerTurnData
{
    public string PlayerId { get; set; } = string.Empty;
    public string PlayerName { get; set; } = string.Empty;
    public int TurnIndex { get; set; }
    public DateTime TurnStarted { get; set; }
    public List<string> GuessesThisTurn { get; set; } = new();
    public int PointsEarnedThisTurn { get; set; }
    public bool IsActive { get; set; }
}