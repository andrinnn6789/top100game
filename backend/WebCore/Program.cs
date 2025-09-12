using WebCore.Hubs;

var builder = WebApplication.CreateBuilder(args);

// Railway Port Configuration
var port = Environment.GetEnvironmentVariable("PORT") ?? "5062";
builder.WebHost.UseUrls($"http://+:{port}");

// Services registrieren
builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddScoped<StaticThemeService>();
builder.Services.AddHttpClient();

// CORS für Frontend - WICHTIG: Update diese URLs später!
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(
                "http://localhost:3000",
                "http://localhost:5173",
                "https://top100game-virid.vercel.app/" // Deine Frontend-URL
            )
            .AllowAnyMethod()
            .AllowAnyHeader()
            .AllowCredentials();
    });
});

var app = builder.Build();

// Pipeline
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}

app.UseRouting();
app.UseCors();

// Health Check Endpoint (wichtig für Railway)
app.MapGet("/", () => "RankMaster Backend is running!");
app.MapGet("/health", () => Results.Ok(new { status = "healthy", timestamp = DateTime.UtcNow }));

app.MapControllers();
app.MapHub<GameHub>("/gameHub");

// Theme Collection Setup
using (var scope = app.Services.CreateScope())
{
    var themeService = scope.ServiceProvider.GetRequiredService<StaticThemeService>();
    Console.WriteLine("🚀 Starting RankMaster V2 Backend on Railway...");
    
    try
    {
        var totalThemes = await themeService.GetTotalThemeCount();
        Console.WriteLine($"✅ Found {totalThemes} themes in collection");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"⚠️ Theme collection setup: {ex.Message}");
    }
}

app.Run();