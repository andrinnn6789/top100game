using System.Text.Json.Serialization;

namespace WebCore.Models;

public class ThemeData
{
    [JsonPropertyName("themeId")]
    public string ThemeId { get; set; } = string.Empty;
    
    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;
    
    [JsonPropertyName("description")]
    public string Description { get; set; } = string.Empty;
    
    [JsonPropertyName("category")]
    public string Category { get; set; } = string.Empty;
    
    [JsonPropertyName("rankingCriteria")]
    public string RankingCriteria { get; set; } = string.Empty;
    
    [JsonPropertyName("items")]
    public List<RankingItem> Items { get; set; } = new();
}