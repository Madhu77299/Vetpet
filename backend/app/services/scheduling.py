from datetime import UTC, datetime
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.domain import (
    Appointment,
    AppointmentStatus,
    DoctorAvailability,
    NotificationType,
    Pet,
)
from app.services.notifications import make_notification

def complete_and_shift_subsequent_appointments(db: Session, appointment: Appointment) -> None:
    # Update status to completed
    appointment.status = AppointmentStatus.COMPLETED
    
    now = datetime.now(UTC)
    scheduled_end_utc = appointment.scheduled_end.astimezone(UTC)
    
    if now > scheduled_end_utc:
        delay = now - scheduled_end_utc
        
        # Get all future confirmed or requested appointments for the same doctor
        upcoming_appointments = db.scalars(
            select(Appointment)
            .where(
                Appointment.doctor_id == appointment.doctor_id,
                Appointment.status.in_([AppointmentStatus.CONFIRMED, AppointmentStatus.REQUESTED]),
                Appointment.scheduled_start >= appointment.scheduled_end
            )
            .order_by(Appointment.scheduled_start)
        ).all()
        
        for upcoming in upcoming_appointments:
            # Shift the appointment times
            upcoming.scheduled_start += delay
            upcoming.scheduled_end += delay
            
            # Shift the corresponding availability slot
            slot = db.get(DoctorAvailability, upcoming.availability_id)
            if slot is not None:
                slot.starts_at += delay
                slot.ends_at += delay
                
            # Send notification to the owner about the reschedule delay
            pet = db.get(Pet, upcoming.pet_id)
            if pet is not None:
                new_time_str = upcoming.scheduled_start.astimezone(UTC).strftime("%d/%m/%Y %H:%M")
                make_notification(
                    db,
                    pet.owner_id,
                    NotificationType.APPOINTMENT,
                    "Appointment Rescheduled",
                    f"Your consultation for {pet.name} has been rescheduled to {new_time_str} because the doctor is running overtime.",
                    {"appointment_id": upcoming.id}
                )
        
        # Update the completed appointment's end time to the actual end time
        appointment.scheduled_end = now
