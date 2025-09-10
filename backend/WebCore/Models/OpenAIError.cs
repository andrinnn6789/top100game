using System.Text.Json.Serialization;

namespace WebCore.Models;

public class OpenAiError
{
    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;
        
    [JsonPropertyName("type")]
    public string Type { get; set; } = string.Empty;
        
    [JsonPropertyName("code")]
    public string? Code { get; set; }
}