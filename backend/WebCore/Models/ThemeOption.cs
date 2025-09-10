using System.Text.Json.Serialization;

namespace WebCore.Models;

public class ThemeOption
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = string.Empty;
        
    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;
        
    [JsonPropertyName("description")]
    public string Description { get; set; } = string.Empty;
        
    [JsonPropertyName("category")]
    public string Category { get; set; } = string.Empty;
        
    [JsonPropertyName("rankingCriteria")]
    public string RankingCriteria { get; set; } = string.Empty;
}