using WebCore.Hubs;

var builder = WebApplication.CreateBuilder(args);

// Services registrieren
builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddScoped<StaticThemeService>();

// WICHTIG: StaticThemeService statt AiThemeService registrieren
builder.Services.AddScoped<StaticThemeService>();

// HTTP Client (optional, falls noch andere Services ihn brauchen)
builder.Services.AddHttpClient();

// CORS für Frontend
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins("http://localhost:3000", "http://localhost:5173") // React/Vite Dev Server
              .AllowAnyMethod()
              .AllowAnyHeader()
              .AllowCredentials();
    });
});

var app = builder.Build();

// Pipeline konfigurieren
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}

app.UseRouting();
app.UseCors();

app.MapControllers();
app.MapHub<GameHub>("/gameHub");

// Theme Collection Setup und Validierung beim App-Start
using (var scope = app.Services.CreateScope())
{
    var themeService = scope.ServiceProvider.GetRequiredService<StaticThemeService>();
    
    Console.WriteLine("🚀 Starting RankMaster Backend...");
    Console.WriteLine("📋 Checking theme collection...");
    
    try
    {
        // Prüfe verfügbare Themes
        var availableThemes = await themeService.GetAvailableThemeIds();
        var totalThemes = await themeService.GetTotalThemeCount();
        
        if (totalThemes == 0)
        {
            Console.WriteLine("⚠️ No themes found - this will create a sample collection file");
            Console.WriteLine("💡 Please replace it with the complete top100-collection.json");
        }
        else
        {
            Console.WriteLine($"✅ Found {totalThemes} themes in collection");
            
            // Validiere Collection
            var isValid = await themeService.ValidateCollection();
            
            if (isValid)
            {
                Console.WriteLine("✅ Theme collection validation passed");
                Console.WriteLine($"📊 Available themes: {string.Join(", ", availableThemes.Take(5))}...");
            }
            else
            {
                Console.WriteLine("❌ Theme collection validation failed - check console for details");
            }
        }
    }
    catch (Exception ex)
    {
        Console.WriteLine($"❌ Error during theme collection setup: {ex.Message}");
        Console.WriteLine("💡 Make sure the top100-collection.json file is in WebCore/Data/Top100List/");
    }
    
    Console.WriteLine("🎯 RankMaster Backend is ready!");
    Console.WriteLine("🌐 Frontend can connect to: http://localhost:5062/gameHub");
}

app.Run();