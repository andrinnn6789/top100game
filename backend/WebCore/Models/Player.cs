namespace WebCore.Models;

public class Player
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ConnectionId { get; set; } = string.Empty;
    public bool IsHost { get; set; }
    public int Score { get; set; }
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
}