namespace WebCore.Models;

public class PlayerGuess
{
    public string PlayerId { get; set; } = string.Empty;
    public string PlayerName { get; set; } = string.Empty;
    public int Guess { get; set; }
    public int Points { get; set; }
    public int Difference { get; set; }
    public DateTime SubmittedAt { get; set; }
}