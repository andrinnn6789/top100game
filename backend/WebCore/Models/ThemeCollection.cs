using System.Text.Json.Serialization;

namespace WebCore.Models;

public class ThemeCollection
{
    [JsonPropertyName("themes")]
    public List<ThemeData> Themes { get; set; } = new();
}