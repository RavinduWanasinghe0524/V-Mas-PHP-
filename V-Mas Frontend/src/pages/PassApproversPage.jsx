import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Mail, Plus, Pencil, Trash2, RotateCcw, History, X,
  ArrowLeft, AlertCircle, CheckCircle, Building2, Archive
} from 'lucide-react'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import { useD, useTheme } from '../context/ThemeContext'
import { passApproverAPI, passDirectoryAPI, vehiclePassAPI } from '../services/api'

const emptyForm = { stage: 'HOD', faculty: '', department: '', email: '' }

const SectionHeader = ({ title }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, marginTop: 10 }}>
    <h2 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 700 }}>{title}</h2>
    <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
  </div>
)

export default function PassApproversPage() {
  const { user } = useAuth()
  const D = useD()
  const { theme } = useTheme()
  const isDark = theme === 'blue'

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [faculties, setFaculties] = useState({})
  const [records, setRecords] = useState([])
  const [deleted, setDeleted] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [history, setHistory] = useState(null)
  const [facultyRows, setFacultyRows] = useState([])
  const [departmentRows, setDepartmentRows] = useState([])
  const [showDeletedDirectory, setShowDeletedDirectory] = useState(false)
  const [newFaculty, setNewFaculty] = useState('')
  const [newDepartment, setNewDepartment] = useState('')
  const [departmentFacultyId, setDepartmentFacultyId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const panel = {
    background: 'var(--surface)',
    border: '1px solid var(--surface-border)',
    borderRadius: 24,
    padding: '28px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
  }

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 14px',
    borderRadius: 10,
    border: `1px solid ${D.inputBorder}`,
    background: D.inputBg,
    color: D.text,
    fontSize: '0.86rem',
    fontFamily: 'inherit',
    outline: 'none',
  }

  const labelStyle = {
    display: 'block',
    marginBottom: 6,
    fontSize: '0.74rem',
    fontWeight: 700,
    color: D.textSub,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  }

  const buttonStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    borderRadius: 10,
    border: `1px solid ${D.border}`,
    background: D.surfaceHi,
    color: D.text,
    fontSize: '0.82rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.2s',
  }

  const primaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    padding: '10px 20px',
    borderRadius: 12,
    border: 'none',
    background: 'linear-gradient(135deg, var(--primary-dark), var(--primary))',
    color: '#fff',
    fontSize: '0.85rem',
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: 'inherit',
    boxShadow: '0 4px 16px var(--primary-glow)',
    transition: 'all 0.2s',
  }

  const load = async (showDeleted = deleted) => {
    const response = await passApproverAPI.list(showDeleted)
    setRecords(response.data?.data || [])
  }

  const loadDirectory = async (showDeleted = showDeletedDirectory) => {
    const [facultyResponse, departmentResponse, publicResponse] = await Promise.all([
      passDirectoryAPI.faculties(showDeleted),
      passDirectoryAPI.departments(showDeleted),
      vehiclePassAPI.getFaculties(),
    ])
    setFacultyRows(facultyResponse.data?.data || [])
    setDepartmentRows(departmentResponse.data?.data || [])
    setFaculties(publicResponse.data?.data || {})
  }

  useEffect(() => {
    if (user?.role !== 'ADMIN') return
    vehiclePassAPI.getFaculties().then(response => setFaculties(response.data?.data || {})).catch(() => setError('Could not load faculties'))
  }, [user?.role])

  useEffect(() => {
    if (user?.role !== 'ADMIN') return
    passApproverAPI.list(deleted).then(response => setRecords(response.data?.data || [])).catch(() => setError('Could not load approver addresses'))
  }, [deleted, user?.role])

  useEffect(() => {
    if (user?.role !== 'ADMIN') return
    Promise.all([passDirectoryAPI.faculties(showDeletedDirectory), passDirectoryAPI.departments(showDeletedDirectory)])
      .then(([f, d]) => { setFacultyRows(f.data?.data || []); setDepartmentRows(d.data?.data || []) })
      .catch(() => setError('Could not load faculty directory'))
  }, [showDeletedDirectory, user?.role])

  const reset = () => { setEditing(null); setForm(emptyForm) }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (editing) await passApproverAPI.edit(editing, form.email.trim())
      else await passApproverAPI.add({ ...form, email: form.email.trim() })
      await load(false)
      setNotice(editing ? 'Address updated' : 'Address added')
      reset()
    } catch (err) { setError(err.response?.data?.message || 'Could not save the address') }
    finally { setBusy(false) }
  }

  const changeStatus = async (record, restore) => {
    if (!restore && !window.confirm(`Delete the ${record.stage} address for ${record.faculty}${record.department ? ` / ${record.department}` : ''}?`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (restore) await passApproverAPI.restore(record.id)
      else await passApproverAPI.remove(record.id)
      await load()
      setNotice(restore ? 'Address restored' : 'Address moved to deleted records')
    } catch (err) { setError(err.response?.data?.message || 'Could not change the address') }
    finally { setBusy(false) }
  }

  const showHistory = async (record) => {
    setError('')
    try {
      const response = await passApproverAPI.history(record.id)
      setHistory({ record, events: response.data?.data || [] })
    } catch (err) { setError(err.response?.data?.message || 'Could not load history') }
  }

  const changeDirectory = async (event, action, record) => {
    event?.preventDefault()
    if (action.startsWith('remove') && !window.confirm(`Delete ${record.name}? It will disappear from new pass applications.`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (action === 'addFaculty') { await passDirectoryAPI.addFaculty(newFaculty.trim()); setNewFaculty('') }
      if (action === 'addDepartment') { await passDirectoryAPI.addDepartment(Number(departmentFacultyId), newDepartment.trim()); setNewDepartment('') }
      if (action === 'removeFaculty') await passDirectoryAPI.removeFaculty(record.id)
      if (action === 'restoreFaculty') await passDirectoryAPI.restoreFaculty(record.id)
      if (action === 'removeDepartment') await passDirectoryAPI.removeDepartment(record.id)
      if (action === 'restoreDepartment') await passDirectoryAPI.restoreDepartment(record.id)
      await loadDirectory()
      setNotice('Faculty directory updated')
    } catch (err) { setError(err.response?.data?.message || 'Could not update faculty directory') }
    finally { setBusy(false) }
  }

  if (user?.role !== 'ADMIN') {
    return <div style={{ padding: 32 }}>Admin access required. <Link to="/dashboard">Back to dashboard</Link></div>
  }

  return (
    <div className="app-shell" style={{ background: D.bg }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="main-content" style={{ background: D.bg }}>
        <Topbar
          title="Approver Emails"
          subtitle="Home / Vehicle Passes / Approver Emails"
          onMenuToggle={() => setSidebarOpen(o => !o)}
        />

        <div className="page-body">
          {/* Hero Banner */}
          <div style={{
            background: 'linear-gradient(135deg, var(--primary-dark) 0%, var(--primary) 45%, var(--primary-light) 100%)',
            borderRadius: 28,
            padding: '40px',
            marginBottom: 32,
            position: 'relative',
            overflow: 'hidden',
            boxShadow: isDark
              ? '0 20px 60px rgba(0,0,0,0.7), 0 0 80px var(--primary-glow), inset 0 1px 0 rgba(255,255,255,0.04)'
              : '0 16px 48px rgba(0,0,0,0.15), 0 8px 32px var(--primary-glow)',
            border: '1px solid var(--border-strong)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 20,
          }}>
            {/* Decorative circles */}
            {[['80%', '-20px', '220px', 'rgba(255,255,255,0.03)'], ['20%', '60%', '150px', 'rgba(255,255,255,0.03)'], ['55%', '80%', '100px', 'rgba(255,255,255,0.02)']].map(([t, l, s, bg], i) => (
              <div key={i} style={{ position: 'absolute', top: t, left: l, width: s, height: s, borderRadius: '50%', background: bg, pointerEvents: 'none' }} />
            ))}
            {isDark && (
              <div style={{ position: 'absolute', top: '50%', left: '30%', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, var(--primary-light) 0.06%, transparent 70%)', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            )}

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 20 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: '#fff', letterSpacing: '-0.02em', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                    HOD & Dean Emails
                  </h1>
                  <span style={{
                    background: 'rgba(255,255,255,0.18)',
                    color: '#fff',
                    padding: '3px 11px',
                    borderRadius: 999,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    backdropFilter: 'blur(4px)',
                    border: '1px solid rgba(255,255,255,0.25)',
                  }}>
                    {records.length} {deleted ? 'deleted' : 'active'}
                  </span>
                </div>
                <p style={{ margin: '6px 0 0', color: '#f8fafc', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} />
                  Manage pass approval recipients for each faculty and department.
                </p>
              </div>
            </div>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => { setDeleted(!deleted); setHistory(null); reset() }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '11px 20px', borderRadius: 999,
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.14)', color: '#fff',
                  fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer',
                  backdropFilter: 'blur(8px)', transition: 'all 0.25s',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.24)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; e.currentTarget.style.transform = 'translateY(0)' }}
              >
                <Archive size={15} /> {deleted ? 'Show active' : 'Show deleted'}
              </button>
              <Link
                to="/vehicle-passes"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '11px 22px', borderRadius: 999, border: 'none',
                  background: '#fff', color: 'var(--primary-dark)',
                  fontSize: '0.86rem', fontWeight: 800, textDecoration: 'none',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
                  transition: 'all 0.25s', whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 12px 32px rgba(255,255,255,0.3)' }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)' }}
              >
                <ArrowLeft size={15} /> Vehicle Passes
              </Link>
            </div>
          </div>

          {error && (
            <div role="alert" style={{ padding: '14px 20px', borderRadius: 14, background: D.redDim, color: D.red, border: `1px solid ${D.red}30`, marginBottom: 24, fontSize: '0.86rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}
          {notice && (
            <div role="status" style={{ padding: '14px 20px', borderRadius: 14, background: D.greenDim, color: D.green, border: `1px solid ${D.green}30`, marginBottom: 24, fontSize: '0.86rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle size={16} /> {notice}
            </div>
          )}

          {/* Add / Edit Approver Form */}
          {!deleted && (
            <>
              <SectionHeader title={editing ? 'Edit Approver Address' : 'Add Approver Address'} />
              <form onSubmit={save} style={{ ...panel, marginBottom: 32 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                  <label style={{ display: 'block' }}>
                    <span style={labelStyle}>Approver</span>
                    <select style={inputStyle} disabled={!!editing} value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value, department: '' })}>
                      <option value="HOD">Head of Department</option>
                      <option value="DEAN">Dean</option>
                    </select>
                  </label>
                  <label style={{ display: 'block' }}>
                    <span style={labelStyle}>Faculty</span>
                    <select style={inputStyle} disabled={!!editing} required value={form.faculty} onChange={e => setForm({ ...form, faculty: e.target.value, department: '' })}>
                      <option value="">Select faculty</option>
                      {Object.keys(faculties).map(name => <option key={name}>{name}</option>)}
                    </select>
                  </label>
                  {form.stage === 'HOD' && (
                    <label style={{ display: 'block' }}>
                      <span style={labelStyle}>Department</span>
                      <select style={inputStyle} disabled={!!editing} required value={form.department} onChange={e => setForm({ ...form, department: e.target.value })}>
                        <option value="">Select department</option>
                        {(faculties[form.faculty] || []).map(name => <option key={name}>{name}</option>)}
                      </select>
                    </label>
                  )}
                  <label style={{ display: 'block' }}>
                    <span style={labelStyle}>Email address</span>
                    <input style={inputStyle} required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@university.edu" />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                  <button type="submit" disabled={busy} style={primaryBtnStyle}>
                    <Plus size={15} /> {editing ? 'Save changes' : 'Add address'}
                  </button>
                  {editing && (
                    <button type="button" onClick={reset} style={buttonStyle}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </>
          )}

          {/* Approver Addresses Table */}
          <SectionHeader title={deleted ? `Deleted Addresses (${records.length})` : `Active Addresses (${records.length})`} />
          <section style={{ ...panel, padding: 0, overflow: 'hidden', marginBottom: 32 }}>
            <div style={{ padding: '18px 24px', borderBottom: `1px solid ${D.border}`, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Mail size={16} />
                </div>
                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: D.text }}>
                  {deleted ? 'Deleted addresses' : 'Active addresses'} ({records.length})
                </h2>
              </div>
              <button type="button" onClick={() => { setDeleted(!deleted); setHistory(null); reset() }} style={buttonStyle}>
                {deleted ? 'Show active' : 'Show deleted'}
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${D.border}`, background: D.surfaceHi, color: D.textSub, fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {['Approver', 'Faculty', 'Department', 'Email', deleted ? 'Deleted by / at' : 'Last changed by / at', 'Actions'].map((label, idx) => (
                      <th key={label} style={{ padding: '1rem 1.25rem', textAlign: idx === 5 ? 'right' : 'left' }}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map(record => (
                    <tr
                      key={record.id}
                      style={{ borderBottom: `1px solid ${D.border}`, transition: 'background 0.15s' }}
                      onMouseEnter={e => { e.currentTarget.style.background = D.surfaceHi }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                    >
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 800,
                          background: record.stage === 'HOD' ? D.blueDim : D.purpleDim,
                          color: record.stage === 'HOD' ? D.blue : D.purple,
                        }}>
                          {record.stage === 'HOD' ? 'HOD' : 'Dean'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem 1.25rem', fontWeight: 600 }}>{record.faculty}</td>
                      <td style={{ padding: '1rem 1.25rem', color: D.textSub }}>{record.department || '—'}</td>
                      <td style={{ padding: '1rem 1.25rem', fontWeight: 600, color: 'var(--primary)' }}>{record.email}</td>
                      <td style={{ padding: '1rem 1.25rem', fontSize: '0.82rem', color: D.textSub }}>
                        {deleted
                          ? `${record.deletedBy || '—'} / ${record.deletedAt || '—'}`
                          : `${record.updatedBy || record.createdBy} / ${record.updatedAt || record.createdAt}`}
                      </td>
                      <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" title="View history" onClick={() => showHistory(record)} style={buttonStyle}>
                            <History size={14} />
                          </button>
                          {deleted ? (
                            <button type="button" disabled={busy} onClick={() => changeStatus(record, true)} style={buttonStyle}>
                              <RotateCcw size={14} /> Restore
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(record.id)
                                  setForm({ stage: record.stage, faculty: record.faculty, department: record.department, email: record.email })
                                  window.scrollTo({ top: 0, behavior: 'smooth' })
                                }}
                                style={buttonStyle}
                              >
                                <Pencil size={14} /> Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => changeStatus(record, false)}
                                style={{ ...buttonStyle, background: D.redDim, color: D.red, borderColor: `${D.red}35` }}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {records.length === 0 && (
                <p style={{ color: D.textSub, padding: '2rem', textAlign: 'center', margin: 0 }}>
                  No addresses in this view.
                </p>
              )}
            </div>
          </section>

          {/* Audit History Panel */}
          {history && (
            <>
              <SectionHeader title="Approval Address History" />
              <section style={{ ...panel, marginBottom: 32 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                    History: {history.record.stage} · {history.record.faculty}{history.record.department ? ` / ${history.record.department}` : ''}
                  </h2>
                  <button type="button" onClick={() => setHistory(null)} style={buttonStyle} aria-label="Close history">
                    <X size={16} />
                  </button>
                </div>
                {history.events.map(event => (
                  <div key={event.id} style={{ padding: '12px 0', borderBottom: `1px solid ${D.border}` }}>
                    <strong>{event.action}</strong> by {event.changedBy} on {event.changedAt}
                    <div style={{ color: D.textSub, fontSize: '0.85rem', marginTop: 4 }}>
                      {event.oldEmail || '—'} → {event.newEmail || '—'}
                    </div>
                  </div>
                ))}
              </section>
            </>
          )}

          {/* Faculties & Departments Directory */}
          <SectionHeader title="Faculties & Departments Directory" />
          <section style={panel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Faculties & Departments</h2>
                  <p style={{ color: D.textSub, margin: '2px 0 0', fontSize: '0.82rem' }}>These choices appear in the public pass application.</p>
                </div>
              </div>
              <button type="button" style={buttonStyle} onClick={() => setShowDeletedDirectory(!showDeletedDirectory)}>
                {showDeletedDirectory ? 'Show active' : 'Show deleted'}
              </button>
            </div>

            {!showDeletedDirectory && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 24, padding: 16, borderRadius: 16, background: D.surfaceHi, border: `1px solid ${D.border}` }}>
                <form onSubmit={e => changeDirectory(e, 'addFaculty')} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input aria-label="New faculty" required maxLength={100} style={inputStyle} value={newFaculty} onChange={e => setNewFaculty(e.target.value)} placeholder="New faculty" />
                  <button disabled={busy} style={{ ...primaryBtnStyle, whiteSpace: 'nowrap', padding: '10px 16px' }}>Add faculty</button>
                </form>
                <form onSubmit={e => changeDirectory(e, 'addDepartment')} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select aria-label="Faculty for new department" required style={{ ...inputStyle, flex: '1 1 150px' }} value={departmentFacultyId} onChange={e => setDepartmentFacultyId(e.target.value)}>
                    <option value="">Select faculty</option>
                    {facultyRows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
                  </select>
                  <input aria-label="New department" required maxLength={150} style={{ ...inputStyle, flex: '1 1 150px' }} value={newDepartment} onChange={e => setNewDepartment(e.target.value)} placeholder="New department" />
                  <button disabled={busy} style={{ ...primaryBtnStyle, whiteSpace: 'nowrap', padding: '10px 16px' }}>Add department</button>
                </form>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 24 }}>
              <div>
                <h3 style={{ margin: '0 0 12px', fontSize: '0.95rem', fontWeight: 800, color: D.text }}>
                  Faculties ({facultyRows.length})
                </h3>
                {facultyRows.map(row => (
                  <div key={row.id} style={{ borderBottom: `1px solid ${D.border}`, padding: '12px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{row.name}</strong>
                      <div style={{ color: D.textSub, fontSize: '0.78rem', marginTop: 2 }}>
                        {showDeletedDirectory ? `Deleted by ${row.deletedBy} on ${row.deletedAt}` : `Added by ${row.createdBy} on ${row.createdAt}`}
                      </div>
                    </div>
                    <button
                      disabled={busy}
                      type="button"
                      style={showDeletedDirectory ? buttonStyle : { ...buttonStyle, background: D.redDim, color: D.red, borderColor: `${D.red}30` }}
                      onClick={e => changeDirectory(e, showDeletedDirectory ? 'restoreFaculty' : 'removeFaculty', row)}
                    >
                      {showDeletedDirectory ? 'Restore' : 'Delete'}
                    </button>
                  </div>
                ))}
              </div>
              <div>
                <h3 style={{ margin: '0 0 12px', fontSize: '0.95rem', fontWeight: 800, color: D.text }}>
                  Departments ({departmentRows.length})
                </h3>
                {departmentRows.map(row => (
                  <div key={row.id} style={{ borderBottom: `1px solid ${D.border}`, padding: '12px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{row.name}</strong> <span style={{ color: D.textSub, fontSize: '0.82rem' }}>· {row.faculty}</span>
                      <div style={{ color: D.textSub, fontSize: '0.78rem', marginTop: 2 }}>
                        {showDeletedDirectory ? `Deleted by ${row.deletedBy} on ${row.deletedAt}` : `Added by ${row.createdBy} on ${row.createdAt}`}
                      </div>
                    </div>
                    <button
                      disabled={busy}
                      type="button"
                      style={showDeletedDirectory ? buttonStyle : { ...buttonStyle, background: D.redDim, color: D.red, borderColor: `${D.red}30` }}
                      onClick={e => changeDirectory(e, showDeletedDirectory ? 'restoreDepartment' : 'removeDepartment', row)}
                    >
                      {showDeletedDirectory ? 'Restore' : 'Delete'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
