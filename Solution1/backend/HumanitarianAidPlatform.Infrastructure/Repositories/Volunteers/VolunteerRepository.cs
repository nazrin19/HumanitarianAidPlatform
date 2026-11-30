using HumanitarianAidPlatform.Application.Volunteers;
using HumanitarianAidPlatform.Domain.Entities.Volunteers;
using HumanitarianAidPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HumanitarianAidPlatform.Infrastructure.Repositories.Volunteers;

public class VolunteerRepository : IVolunteerRepository
{
    private readonly AppDbContext _db;

    public VolunteerRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task AddAsync(Volunteer volunteer)
    {
        _db.Volunteers.Add(volunteer);
        await _db.SaveChangesAsync();
    }

    public async Task<Volunteer?> GetByIdAsync(Guid id) =>
        await _db.Volunteers.FirstOrDefaultAsync(v => v.Id == id);
    public async Task<Volunteer?> GetByUserIdAsync(Guid userId, CancellationToken cancellationToken)
{
    return await _db.Volunteers
        .FirstOrDefaultAsync(
            v => v.UserId == userId,
            cancellationToken);
}

    public async Task<Volunteer?> GetByUserIdAsync(Guid userId) =>
        await _db.Volunteers.AsNoTracking().FirstOrDefaultAsync(v => v.UserId == userId);

    public async Task<List<Volunteer>> GetAllAsync() =>
        await _db.Volunteers.AsNoTracking().OrderBy(v => v.FullName).ToListAsync();

    public async Task UpdateAsync(Volunteer volunteer)
    {
        _db.Volunteers.Update(volunteer);
        await _db.SaveChangesAsync();
    }

    public async Task DeleteAsync(Volunteer volunteer)
    {
        _db.Volunteers.Remove(volunteer);
        await _db.SaveChangesAsync();
    }

    public async Task<bool> EmailExistsAsync(
    string email,
    Guid? excludeId = null) =>
    await _db.Volunteers.AnyAsync(v =>
        v.Email == email &&
        (excludeId == null || v.Id != excludeId));
}