
using HumanitarianAidPlatform.Domain.Entities.Requests;

namespace HumanitarianAidPlatform.Domain.Entities.Volunteers;

public class VolunteerRequestApplication
{
    public Guid Id { get; set; }

    public Guid VolunteerId { get; set; }
    public Volunteer Volunteer { get; set; } = default!;

    public Guid AssistanceRequestId { get; set; }
    public AssistanceRequest AssistanceRequest { get; set; } = default!;

    public string Status { get; set; } = "Pending";

    public bool IsAssigned { get; set; }

    public DateTime AppliedAt { get; set; } = DateTime.UtcNow;

    public DateTime? ReviewedAt { get; set; }

    public Guid? ReviewedByUserId { get; set; }

    public DateTime? AssignedAt { get; set; }
}
