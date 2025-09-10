using System.Text.Json;
using WebCore.Models;

public class StaticThemeService
{
    private readonly IWebHostEnvironment _environment;
    private readonly string _dataPath;
    private readonly string _collectionFilePath;
    private ThemeCollection? _cachedThemeCollection;
    private readonly Dictionary<string, RankingList> _cachedRankingLists = new();

    public StaticThemeService(IWebHostEnvironment environment)
    {
        _environment = environment;
        _dataPath = Path.Combine(_environment.ContentRootPath, "Data", "Top100List");
        _collectionFilePath = Path.Combine(_dataPath, "top100-collection.json");
        
        // Stelle sicher, dass der Data-Ordner existiert
        if (!Directory.Exists(_dataPath))
        {
            Directory.CreateDirectory(_dataPath);
            Console.WriteLine($"📁 Created Top100List directory: {_dataPath}");
        }
    }

    public async Task<List<ThemeOption>> GenerateRandomThemesAsync()
    {
        try
        {
            // Lade die Theme Collection
            var themeCollection = await LoadThemeCollectionAsync();
            
            if (themeCollection?.Themes == null || themeCollection.Themes.Count == 0)
            {
                Console.WriteLine("⚠️ No themes found in collection");
                return new List<ThemeOption>();
            }

            // Wähle 6 zufällige Themen aus
            var random = new Random();
            var selectedThemes = themeCollection.Themes
                .OrderBy(x => random.Next())
                .Take(6)
                .Select(theme => new ThemeOption
                {
                    Id = theme.ThemeId,
                    Title = theme.Title,
                    Description = theme.Description,
                    Category = theme.Category,
                    RankingCriteria = theme.RankingCriteria
                })
                .ToList();

            Console.WriteLine($"✅ Selected {selectedThemes.Count} random themes from {themeCollection.Themes.Count} available");
            return selectedThemes;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error loading themes: {ex.Message}");
            return new List<ThemeOption>();
        }
    }

    public async Task<RankingList> GenerateTop100ListAsync(string themeId, string themeTitle, string description, string rankingCriteria)
    {
        try
        {
            // Prüfe Cache
            if (_cachedRankingLists.ContainsKey(themeId))
            {
                Console.WriteLine($"📋 Loading cached ranking list for: {themeTitle}");
                return _cachedRankingLists[themeId];
            }

            // Lade aus der Theme Collection
            var themeCollection = await LoadThemeCollectionAsync();
            
            if (themeCollection?.Themes == null)
            {
                throw new Exception("Theme Collection konnte nicht geladen werden");
            }

            var themeData = themeCollection.Themes.FirstOrDefault(t => t.ThemeId == themeId);
            
            if (themeData?.Items == null || themeData.Items.Count == 0)
            {
                throw new Exception($"Theme '{themeTitle}' nicht in Collection gefunden oder hat keine Items");
            }

            var rankingList = new RankingList
            {
                ThemeId = themeData.ThemeId,
                Title = themeData.Title,
                RankingCriteria = themeData.RankingCriteria,
                Items = themeData.Items
            };

            // Cache das Ergebnis
            _cachedRankingLists[themeId] = rankingList;
            
            Console.WriteLine($"✅ Loaded {rankingList.Items.Count} items for theme: {themeTitle}");
            return rankingList;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error loading ranking list: {ex.Message}");
            throw new Exception($"Fehler beim Laden der Top 100 Liste: {ex.Message}");
        }
    }

    private async Task<ThemeCollection?> LoadThemeCollectionAsync()
    {
        if (_cachedThemeCollection != null)
        {
            return _cachedThemeCollection;
        }

        try
        {
            if (!File.Exists(_collectionFilePath))
            {
                Console.WriteLine($"❌ Collection file not found: {_collectionFilePath}");
                await CreateSampleCollectionFile();
            }

            var jsonContent = await File.ReadAllTextAsync(_collectionFilePath);
            var themeCollection = JsonSerializer.Deserialize<ThemeCollection>(jsonContent, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });

            _cachedThemeCollection = themeCollection;
            Console.WriteLine($"✅ Loaded theme collection with {themeCollection?.Themes?.Count ?? 0} themes");
            
            return themeCollection;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error loading theme collection: {ex.Message}");
            return null;
        }
    }

    private async Task CreateSampleCollectionFile()
    {
        Console.WriteLine($"🚀 Creating sample collection file at: {_collectionFilePath}");
        
        var sampleCollection = new ThemeCollection
        {
            Themes = new List<ThemeData>
            {
                new ThemeData
                {
                    ThemeId = "sample-countries",
                    Title = "Größte Länder (Beispiel)",
                    Description = "Beispiel-Top 5 der größten Länder",
                    Category = "Geography",
                    RankingCriteria = "Fläche in km²",
                    Items = new List<RankingItem>
                    {
                        new RankingItem { Rank = 1, Name = "Russland", Value = "17.098.242 km²" },
                        new RankingItem { Rank = 2, Name = "Kanada", Value = "9.984.670 km²" },
                        new RankingItem { Rank = 3, Name = "USA", Value = "9.833.517 km²" },
                        new RankingItem { Rank = 4, Name = "China", Value = "9.596.960 km²" },
                        new RankingItem { Rank = 5, Name = "Brasilien", Value = "8.514.877 km²" }
                    }
                }
            }
        };

        var jsonContent = JsonSerializer.Serialize(sampleCollection, new JsonSerializerOptions
        {
            WriteIndented = true,
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        });

        await File.WriteAllTextAsync(_collectionFilePath, jsonContent);
        Console.WriteLine("✅ Sample collection file created successfully");
    }

    // Hilfsmethoden für Debugging und Management
    public async Task<List<string>> GetAvailableThemeIds()
    {
        var collection = await LoadThemeCollectionAsync();
        var themeIds = collection?.Themes?.Select(t => t.ThemeId).ToList() ?? new List<string>();
        
        Console.WriteLine($"📂 Available theme IDs: {string.Join(", ", themeIds)}");
        return themeIds;
    }

    public async Task<int> GetTotalThemeCount()
    {
        var collection = await LoadThemeCollectionAsync();
        var count = collection?.Themes?.Count ?? 0;
        
        Console.WriteLine($"📊 Total themes in collection: {count}");
        return count;
    }

    // Methode zum Hinzufügen neuer Themen zur Collection
    public async Task<bool> AddThemeToCollection(ThemeData newTheme)
    {
        try
        {
            var collection = await LoadThemeCollectionAsync();
            
            if (collection?.Themes == null)
            {
                collection = new ThemeCollection { Themes = new List<ThemeData>() };
            }

            // Prüfe ob Theme bereits existiert
            if (collection.Themes.Any(t => t.ThemeId == newTheme.ThemeId))
            {
                Console.WriteLine($"⚠️ Theme with ID '{newTheme.ThemeId}' already exists");
                return false;
            }

            collection.Themes.Add(newTheme);

            var jsonContent = JsonSerializer.Serialize(collection, new JsonSerializerOptions
            {
                WriteIndented = true,
                PropertyNamingPolicy = JsonNamingPolicy.CamelCase
            });

            await File.WriteAllTextAsync(_collectionFilePath, jsonContent);
            
            // Cache invalidieren
            _cachedThemeCollection = null;
            _cachedRankingLists.Clear();

            Console.WriteLine($"✅ Successfully added theme '{newTheme.Title}' to collection");
            return true;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error adding theme to collection: {ex.Message}");
            return false;
        }
    }

    // Validierung der Collection
    public async Task<bool> ValidateCollection()
    {
        try
        {
            var collection = await LoadThemeCollectionAsync();
            
            if (collection?.Themes == null)
            {
                Console.WriteLine("❌ Collection is null or has no themes");
                return false;
            }

            var isValid = true;
            
            foreach (var theme in collection.Themes)
            {
                if (string.IsNullOrEmpty(theme.ThemeId))
                {
                    Console.WriteLine($"❌ Theme missing ThemeId: {theme.Title}");
                    isValid = false;
                }
                
                if (string.IsNullOrEmpty(theme.Title))
                {
                    Console.WriteLine($"❌ Theme missing Title: {theme.ThemeId}");
                    isValid = false;
                }
                
                if (theme.Items == null || theme.Items.Count == 0)
                {
                    Console.WriteLine($"❌ Theme has no items: {theme.Title}");
                    isValid = false;
                }
                else
                {
                    // Prüfe Ranking-Reihenfolge
                    var expectedRank = 1;
                    foreach (var item in theme.Items.OrderBy(i => i.Rank))
                    {
                        if (item.Rank != expectedRank)
                        {
                            Console.WriteLine($"❌ Invalid rank sequence in theme '{theme.Title}': expected {expectedRank}, got {item.Rank}");
                            isValid = false;
                        }
                        expectedRank++;
                    }
                }
            }

            if (isValid)
            {
                Console.WriteLine($"✅ Collection validation passed - {collection.Themes.Count} themes are valid");
            }

            return isValid;
        }
        catch (Exception ex)
        {
            Console.WriteLine($"❌ Error validating collection: {ex.Message}");
            return false;
        }
    }
}