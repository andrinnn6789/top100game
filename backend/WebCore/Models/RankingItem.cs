using System.Text.Json.Serialization;

namespace WebCore.Models;

public class RankingItem
{
    [JsonPropertyName("rank")]
    public int Rank { get; set; }
        
    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;
        
    [JsonPropertyName("value")]
    public string Value { get; set; } = string.Empty;
}