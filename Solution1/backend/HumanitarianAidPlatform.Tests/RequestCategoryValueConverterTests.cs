using HumanitarianAidPlatform.Domain.Entities.Requests;
using HumanitarianAidPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Xunit;

namespace HumanitarianAidPlatform.Tests;

public class RequestCategoryValueConverterTests
{
    [Fact]
    public void ReadsLegacyFoodAssistanceValueAsFood()
    {
        var converter = GetCategoryConverter();

        Assert.Equal(RequestCategory.Food, converter.ConvertFromProvider("Food Assistance"));
    }

    [Theory]
    [InlineData(RequestCategory.Food, "Food")]
    [InlineData(RequestCategory.Medicine, "Medicine")]
    [InlineData(RequestCategory.Shelter, "Shelter")]
    [InlineData(RequestCategory.Transport, "Transport")]
    [InlineData(RequestCategory.Medical, "Medical")]
    [InlineData(RequestCategory.Other, "Other")]
    public void PreservesCanonicalMappingsForRequestCategories(
        RequestCategory category,
        string storedValue)
    {
        var converter = GetCategoryConverter();

        Assert.Equal(storedValue, converter.ConvertToProvider(category));
        Assert.Equal(category, converter.ConvertFromProvider(storedValue));
    }

    private static ValueConverter GetCategoryConverter()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(
                "Server=localhost;Database=ConverterTests;Trusted_Connection=True;TrustServerCertificate=True")
            .Options;

        using var context = new AppDbContext(options);
        var property = context.Model
            .FindEntityType(typeof(AssistanceRequest))!
            .FindProperty(nameof(AssistanceRequest.Category))!;

        return property.GetValueConverter()!;
    }
}
