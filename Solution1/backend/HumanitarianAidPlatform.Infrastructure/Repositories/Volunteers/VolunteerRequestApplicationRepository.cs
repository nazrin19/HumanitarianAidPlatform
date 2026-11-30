using HumanitarianAidPlatform.Application.Volunteers;
using HumanitarianAidPlatform.Domain.Entities.Volunteers;
using HumanitarianAidPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HumanitarianAidPlatform.Infrastructure.Repositories.Volunteers;

public class VolunteerRequestApplicationRepository
    : IVolunteerRequestApplicationRepository
{
    private readonly AppDbContext _db;

    public VolunteerRequestApplicationRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task AddAsync(
        VolunteerRequestApplication application,
        CancellationToken cancellationToken)
    {
        await _db.VolunteerRequestApplications.AddAsync(
            application,
            cancellationToken);

        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<VolunteerRequestApplication?> GetByIdAsync(
        Guid applicationId,
        CancellationToken cancellationToken)
    {
        return await _db.VolunteerRequestApplications
            .Include(a => a.Volunteer)
            .Include(a => a.AssistanceRequest)
            .FirstOrDefaultAsync(
                a => a.Id == applicationId,
                cancellationToken);
    }

    public async Task<VolunteerRequestApplication?>
        GetByVolunteerAndRequestAsync(
            Guid volunteerId,
            Guid requestId,
            CancellationToken cancellationToken)
    {
        return await _db.VolunteerRequestApplications
            .FirstOrDefaultAsync(
                a => a.VolunteerId == volunteerId &&
                     a.AssistanceRequestId == requestId,
                cancellationToken);
    }

    public async Task<List<VolunteerRequestApplication>>
        GetByRequestIdAsync(
            Guid requestId,
            CancellationToken cancellationToken)
    {
        return await _db.VolunteerRequestApplications
            .Include(a => a.Volunteer)
            .Where(a => a.AssistanceRequestId == requestId)
            .OrderBy(a => a.AppliedAt)
            .ToListAsync(cancellationToken);
    }

    public async Task UpdateAsync(
        VolunteerRequestApplication application,
        CancellationToken cancellationToken)
    {
        _db.VolunteerRequestApplications.Update(application);
        await _db.SaveChangesAsync(cancellationToken);
    }
}