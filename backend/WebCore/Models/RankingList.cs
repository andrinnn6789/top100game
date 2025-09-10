using System.Text.Json.Serialization;

namespace WebCore.Models;

public class RankingList
{
    [JsonPropertyName("themeId")]
    public string ThemeId { get; set; } = string.Empty;
        
    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;
    
    [JsonPropertyName("rankingCriteria")]
    public string RankingCriteria { get; set; } = string.Empty;
        
    [JsonPropertyName("items")]
    public List<RankingItem> Items { get; set; } = new();
}