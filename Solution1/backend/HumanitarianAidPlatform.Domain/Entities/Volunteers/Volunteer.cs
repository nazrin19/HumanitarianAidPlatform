using System;
using System.Collections.Generic;
using System.Text;
using HumanitarianAidPlatform.Domain.Entities.Users;

namespace HumanitarianAidPlatform.Domain.Entities.Volunteers
{
    public class Volunteer
    {
        public Guid Id { get; set; }
        public string FullName { get; set; } = default!;
        public string Email { get; set; } = default!;
        public string? Phone { get; set; }
        public string? Skills { get; set; }        // e.g. "First aid, Driving"
        public string Availability { get; set; } = "Available"; // Available, Busy, Inactive
        public Guid? UserId { get; set; }
        public User? User { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public List<VolunteerTask> Tasks { get; set; } = new();
        public ICollection<VolunteerRequestApplication> Applications
        { get; set; } = new List<VolunteerRequestApplication>();
    }
}
