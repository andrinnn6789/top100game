# Dockerfile - .NET 9.0 Version
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /app

# Copy csproj and restore dependencies
COPY *.csproj ./
RUN dotnet restore

# Copy everything else and build
COPY . ./
RUN dotnet publish -c Release -o out

# Build runtime image - auch .NET 9.0!
FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app/out .

# Railway setzt PORT als Umgebungsvariable
ENV ASPNETCORE_URLS=http://+:$PORT

EXPOSE 8080
ENTRYPOINT ["dotnet", "WebCore.dll"]