import { CalendarDays, CheckCircle2, ClipboardPlus, Clock3, PhoneCall, Video, XCircle, FileText, Download, X } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../components/Feedback'
import { useAuth } from '../auth/AuthContext'
import type { Appointment } from '../types'

interface Consultation {
  id: string
  diagnosis: string | null
  approved_summary: string | null
  follow_up_date: string | null
}

export function AppointmentsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['appointments'], queryFn: () => api.get<Appointment[]>('/appointments') })
  const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(null)
  const [loadingConsultation, setLoadingConsultation] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const decision = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'confirm' | 'reject' }) => api.post<Appointment>(`/appointments/${id}/${action}`, action === 'reject' ? { reason: 'The requested time is unavailable.' } : {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] }),
  })

  async function openConsultation(appointmentId: string) {
    setLoadingConsultation(true)
    setFetchError(null)
    try {
      const data = await api.get<Consultation>(`/appointments/${appointmentId}/consultation`)
      setSelectedConsultation(data)
    } catch (err) {
      setFetchError(err instanceof ApiError ? err.message : 'Unable to load consultation details.')
    } finally {
      setLoadingConsultation(false)
    }
  }

  async function downloadPrescription(consultationId: string) {
    try {
      const blob = await api.blob(`/consultations/${consultationId}/prescription.pdf`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `prescription-${consultationId}.pdf`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      alert('Unable to download prescription PDF. Make sure a prescription has been issued.')
    }
  }

  return (
    <div className="page-content">
      <header className="page-heading">
        <span className="eyebrow">Consultations</span>
        <h1>Appointments</h1>
        <p>{user?.role === 'doctor' ? 'Review requests and meet pet owners online.' : 'Track requests and join confirmed consultations.'}</p>
      </header>

      {decision.isError && <div className="inline-error">{decision.error instanceof ApiError ? decision.error.message : 'Unable to update appointment.'}</div>}
      {fetchError && <div className="inline-error">{fetchError}</div>}
      {loadingConsultation && <div className="success-banner">Fetching care records…</div>}

      {query.isLoading ? (
        <LoadingBlock />
      ) : query.isError ? (
        <ErrorBlock message={query.error instanceof ApiError ? query.error.message : 'Unable to load appointments.'} retry={() => void query.refetch()} />
      ) : query.data?.length === 0 ? (
        <EmptyBlock title="No appointments yet" text={user?.role === 'owner' ? 'Book a verified veterinarian to create your first appointment.' : 'New requests from pet owners will appear here.'} />
      ) : (
        <div className="appointment-list">
          {query.data?.map((appointment) => (
            <article className="appointment-card" key={appointment.id}>
              <div className="appointment-icon">{appointment.consultation_type === 'video' ? <Video /> : <PhoneCall />}</div>
              <div className="appointment-details">
                <div className="appointment-title">
                  <h2>{appointment.consultation_type === 'video' ? 'Video consultation' : 'Audio consultation'}</h2>
                  <span className={`status-badge ${appointment.status === 'confirmed' ? 'verified' : appointment.status === 'rejected' || appointment.status === 'cancelled' ? 'rejected' : ''}`}>{appointment.status}</span>
                </div>
                <p>{appointment.reason}</p>
                <div className="appointment-time">
                  <CalendarDays size={15} />{new Date(appointment.scheduled_start).toLocaleDateString()}
                  <Clock3 size={15} />{new Date(appointment.scheduled_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              <div className="appointment-actions">
                {user?.role === 'doctor' && appointment.status === 'requested' && (
                  <>
                    <button className="button primary" disabled={decision.isPending} onClick={() => decision.mutate({ id: appointment.id, action: 'confirm' })}><CheckCircle2 size={17} />Confirm</button>
                    <button className="button secondary danger-button" disabled={decision.isPending} onClick={() => decision.mutate({ id: appointment.id, action: 'reject' })}><XCircle size={17} />Reject</button>
                  </>
                )}
                {appointment.status === 'confirmed' && (
                  <Link className="button primary" to={`/app/call/${appointment.id}`}>{appointment.consultation_type === 'video' ? <Video size={17} /> : <PhoneCall size={17} />}Join call</Link>
                )}
                {user?.role === 'doctor' && ['confirmed', 'completed'].includes(appointment.status) && (
                  <Link className="button secondary" to={`/app/appointments/${appointment.id}/care`}><ClipboardPlus size={17} />Notes &amp; medicines</Link>
                )}
                {user?.role === 'owner' && (appointment.status === 'completed' || (appointment.status === 'confirmed' && new Date(appointment.scheduled_start) < new Date())) && (
                  <button className="button secondary" onClick={() => void openConsultation(appointment.id)}>
                    <FileText size={17} />View Care Records
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {selectedConsultation && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedConsultation(null) }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="con-dialog-title" style={{ maxWidth: '600px' }}>
            <header>
              <div>
                <span className="eyebrow">Medical Record Details</span>
                <h2 id="con-dialog-title">Consultation Summary</h2>
              </div>
              <button className="icon-button" onClick={() => setSelectedConsultation(null)}><X /></button>
            </header>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <strong style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Diagnosis</strong>
                <p style={{ margin: '4px 0 0 0', fontSize: '16px', fontWeight: '500' }}>{selectedConsultation.diagnosis || 'No formal diagnosis recorded.'}</p>
              </div>
              <div>
                <strong style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Veterinarian Instructions &amp; Notes</strong>
                <p style={{ margin: '4px 0 0 0', fontSize: '15px', lineHeight: '1.5', whiteSpace: 'pre-wrap' }}>{selectedConsultation.approved_summary || 'No care summary recorded.'}</p>
              </div>
              {selectedConsultation.follow_up_date && (
                <div>
                  <strong style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Recommended Follow-up</strong>
                  <p style={{ margin: '4px 0 0 0', fontSize: '15px', fontWeight: '500' }}>{new Date(selectedConsultation.follow_up_date).toLocaleDateString()}</p>
                </div>
              )}
            </div>
            <footer>
              <button type="button" className="button secondary" onClick={() => setSelectedConsultation(null)}>Close</button>
              <button type="button" className="button primary" onClick={() => void downloadPrescription(selectedConsultation.id)}>
                <Download size={17} /> Download Prescription PDF
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}

