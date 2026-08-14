import { CalendarDays, Clipboard, FileText, Download, UploadCloud, X, FileHeart, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../api/client'
import { EmptyBlock, LoadingBlock } from '../components/Feedback'
import type { Pet, MedicalRecord, Appointment } from '../types'

interface Consultation {
  id: string
  diagnosis: string | null
  approved_summary: string | null
  follow_up_date: string | null
}

export function MedicalRecordsPage() {
  const queryClient = useQueryClient()
  const petsQuery = useQuery({ queryKey: ['pets'], queryFn: () => api.get<Pet[]>('/pets') })
  const appointmentsQuery = useQuery({ queryKey: ['appointments'], queryFn: () => api.get<Appointment[]>('/appointments') })

  const [selectedPetId, setSelectedPetId] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'consultations' | 'uploads'>('consultations')
  const [uploading, setUploading] = useState(false)
  const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(null)
  const [loadingConsultation, setLoadingConsultation] = useState(false)

  // Fetch medical records for the selected pet
  const recordsQuery = useQuery({
    queryKey: ['medical-records', selectedPetId],
    queryFn: () => api.get<MedicalRecord[]>(`/pets/${selectedPetId}/medical-records`),
    enabled: Boolean(selectedPetId),
  })

  const pets = petsQuery.data ?? []
  const appointments = appointmentsQuery.data ?? []

  // Initialize selected pet once loaded
  if (!selectedPetId && pets.length > 0) {
    setSelectedPetId(pets[0].id)
  }

  // Filter completed or past confirmed consultations for the selected pet
  const completedConsultations = appointments.filter(
    (app) =>
      app.pet_id === selectedPetId &&
      (app.status === 'completed' ||
        (app.status === 'confirmed' && new Date(app.scheduled_start) < new Date()))
  )

  const records = recordsQuery.data ?? []

  const deleteRecord = useMutation({
    mutationFn: (id: string) => api.delete(`/medical-records/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['medical-records', selectedPetId] }),
  })

  async function openConsultation(appointmentId: string) {
    setLoadingConsultation(true)
    try {
      const data = await api.get<Consultation>(`/appointments/${appointmentId}/consultation`)
      setSelectedConsultation(data)
    } catch {
      alert('Unable to load consultation details.')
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
      alert('No prescription PDF available for this consultation.')
    }
  }

  async function downloadDocument(documentId: string, filename: string) {
    try {
      const blob = await api.blob(`/medical-documents/${documentId}/download`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      alert('Unable to download this document.')
    }
  }

  return (
    <div className="page-content">
      <header className="page-heading split">
        <div>
          <span className="eyebrow">Clinical History</span>
          <h1>Medical Records</h1>
          <p>View diagnosis details, follow-ups, and upload pet medical documents.</p>
        </div>
        {pets.length > 0 && (
          <select
            className="select-input"
            value={selectedPetId}
            onChange={(e) => setSelectedPetId(e.target.value)}
            style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--border)' }}
          >
            {pets.map((pet) => (
              <option key={pet.id} value={pet.id}>
                {pet.name} ({pet.species})
              </option>
            ))}
          </select>
        )}
      </header>

      {petsQuery.isLoading || appointmentsQuery.isLoading ? (
        <LoadingBlock />
      ) : pets.length === 0 ? (
        <EmptyBlock title="No pets registered" text="Please add a pet profile under 'My Pets' to view or manage medical records." />
      ) : (
        <>
          <div className="role-tabs" style={{ marginBottom: '24px' }}>
            <button
              type="button"
              className={activeTab === 'consultations' ? 'active' : ''}
              onClick={() => setActiveTab('consultations')}
            >
              Consultations &amp; Prescriptions
            </button>
            <button
              type="button"
              className={activeTab === 'uploads' ? 'active' : ''}
              onClick={() => setActiveTab('uploads')}
            >
              Uploaded Records
            </button>
          </div>

          {activeTab === 'consultations' && (
            <div>
              {loadingConsultation && <div className="success-banner">Loading care details…</div>}
              {completedConsultations.length === 0 ? (
                <EmptyBlock title="No completed consultations" text="Completed online appointments and veterinarian prescriptions will show up here." />
              ) : (
                <div className="appointment-list">
                  {completedConsultations.map((app) => (
                    <article className="appointment-card" key={app.id}>
                      <div className="appointment-icon">
                        <Clipboard />
                      </div>
                      <div className="appointment-details">
                        <h2>{app.consultation_type === 'video' ? 'Video Consultation' : 'Audio Consultation'}</h2>
                        <p>{app.reason}</p>
                        <div className="appointment-time">
                          <CalendarDays size={15} />
                          {new Date(app.scheduled_start).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="appointment-actions">
                        <button className="button primary" onClick={() => void openConsultation(app.id)}>
                          <FileText size={17} /> View Details &amp; Prescription
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'uploads' && (
            <div>
              <header className="section-heading split" style={{ marginBottom: '16px' }}>
                <h2>Lab Reports &amp; Other Files</h2>
                <button className="button secondary" onClick={() => setUploading(true)}>
                  <UploadCloud size={18} /> Upload New Record
                </button>
              </header>

              {recordsQuery.isLoading ? (
                <LoadingBlock />
              ) : records.length === 0 ? (
                <EmptyBlock title="No records uploaded yet" text="Keep vaccinations, blood tests, and external clinic reports saved here." />
              ) : (
                <div className="appointment-list">
                  {records.map((record) => (
                    <article className="appointment-card" key={record.id}>
                      <div className="appointment-icon">
                        <FileHeart />
                      </div>
                      <div className="appointment-details">
                        <div className="appointment-title">
                          <h2>{record.title}</h2>
                          <span className="status-badge verified">{record.record_type}</span>
                        </div>
                        {record.details && <p>{record.details}</p>}
                        <div className="appointment-time">
                          <CalendarDays size={15} />
                          Occurred on {new Date(record.occurred_on).toLocaleDateString()}
                        </div>
                        {record.documents.length > 0 && (
                          <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            {record.documents.map((doc) => (
                              <button
                                key={doc.id}
                                className="button secondary small-button"
                                onClick={() => void downloadDocument(doc.id, doc.original_filename)}
                                style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', fontSize: '13px', padding: '4px 10px' }}
                              >
                                <Download size={14} /> {doc.original_filename}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="appointment-actions">
                        <button
                          className="button secondary danger-button"
                          onClick={() => {
                            if (window.confirm('Are you sure you want to delete this record?')) {
                              deleteRecord.mutate(record.id)
                            }
                          }}
                        >
                          <Trash2 size={17} /> Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Upload Dialog Modal */}
      {uploading && (
        <UploadRecordModal
          petId={selectedPetId}
          onClose={() => {
            setUploading(false)
            queryClient.invalidateQueries({ queryKey: ['medical-records', selectedPetId] })
          }}
        />
      )}

      {/* Consultation Detail Modal */}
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
                <strong style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Instructions &amp; Notes</strong>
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

function UploadRecordModal({ petId, onClose }: { petId: string; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState('vaccination')
  const [details, setDetails] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const record = await api.post<MedicalRecord>(`/pets/${petId}/medical-records`, {
        record_type: type,
        title,
        details: details || null,
        occurred_on: date,
      })

      if (file) {
        const formData = new FormData()
        formData.append('file', file)
        await api.upload(`/medical-records/${record.id}/documents`, formData)
      }
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to upload record.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true">
        <header>
          <div>
            <span className="eyebrow">New record</span>
            <h2>Upload Medical File</h2>
          </div>
          <button className="icon-button" onClick={onClose}><X /></button>
        </header>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="form-grid">
            <label>Record title<input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Rabies Vaccination, Blood Report" /></label>
            <label>Record type
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="vaccination">Vaccination</option>
                <option value="lab_report">Lab Report</option>
                <option value="medication">Medication</option>
                <option value="allergy">Allergy</option>
                <option value="surgery">Surgery</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>Occurrence date<input type="date" required max={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label>Attachment <small>PDF, PNG, JPG (Max 10MB)</small>
              <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <label className="span-two">Details / Notes<textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Dosage info, lab numbers, or instructions" /></label>
          </div>
          {error && <div className="inline-error">{error}</div>}
          <footer>
            <button type="button" className="button secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving record…' : 'Save record'}</button>
          </footer>
        </form>
      </div>
    </div>
  )
}
