using System.Text.Json.Serialization;

namespace WebCore.Models;

public class TokenDetails
{
    [JsonPropertyName("cached_tokens")]
    public int CachedTokens { get; set; }
        
    [JsonPropertyName("audio_tokens")]
    public int AudioTokens { get; set; }
        
    [JsonPropertyName("reasoning_tokens")]
    public int ReasoningTokens { get; set; }
        
    [JsonPropertyName("accepted_prediction_tokens")]
    public int AcceptedPredictionTokens { get; set; }
        
    [JsonPropertyName("rejected_prediction_tokens")]
    public int RejectedPredictionTokens { get; set; }
}