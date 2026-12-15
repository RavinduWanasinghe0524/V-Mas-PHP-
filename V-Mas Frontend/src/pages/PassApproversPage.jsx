import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Plus, Pencil, Trash2, RotateCcw, History, X } from 'lucide-react'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import { useD } from '../context/ThemeContext'
import { passApproverAPI, passDirectoryAPI, vehiclePassAPI } from '../services/api'

const emptyForm = { stage: 'HOD', faculty: '', department: '', email: '' }

export default function PassApproversPage() {
  const { user } = useAuth()
  const D = useD()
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
  const panel = { background: D.surface, border: `1px solid ${D.border}`, borderRadius: 16, padding: '1.25rem' }
  const input = { width: '100%', boxSizing: 'border-box', padding: '0.7rem', borderRadius: 9, border: `1px solid ${D.border}`, background: D.surfaceHi, color: D.text }
  const button = { padding: '0.55rem 0.85rem', borderRadius: 9, border: `1px solid ${D.border}`, background: D.surfaceHi, color: D.text, cursor: 'pointer' }

  const load = async (showDeleted = deleted) => {
    const response = await passApproverAPI.list(showDeleted)
    setRecords(response.data?.data || [])
  }
  const loadDirectory = async (showDeleted = showDeletedDirectory) => {
    const [facultyResponse, departmentResponse, publicResponse] = await Promise.all([passDirectoryAPI.faculties(showDeleted), passDirectoryAPI.departments(showDeleted), vehiclePassAPI.getFaculties()])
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
    Promise.all([passDirectoryAPI.faculties(showDeletedDirectory), passDirectoryAPI.departments(showDeletedDirectory)]).then(([f, d]) => { setFacultyRows(f.data?.data || []); setDepartmentRows(d.data?.data || []) }).catch(() => setError('Could not load faculty directory'))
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
    try { const response = await passApproverAPI.history(record.id); setHistory({ record, events: response.data?.data || [] }) }
    catch (err) { setError(err.response?.data?.message || 'Could not load history') }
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

  if (user?.role !== 'ADMIN') return <div style={{ padding: 32 }}>Admin access required. <Link to="/dashboard">Back to dashboard</Link></div>
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: D.bg, color: D.text }}>
      <Sidebar />
      <div style={{ flex: 1, minWidth: 0, paddingLeft: 'var(--sidebar-w, 290px)' }}>
        <Topbar title="Approver Emails" subtitle="Admin / Vehicle Passes / Approver Emails" />
        <main style={{ maxWidth: 1400, margin: '0 auto', padding: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center', marginBottom: 24 }}>
            <div><h1 style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'center' }}><Mail /> HOD & Dean Emails</h1><p style={{ color: D.textSub }}>Manage pass approval recipients for each faculty and department.</p></div>
            <Link to="/vehicle-passes" style={{ ...button, textDecoration: 'none' }}>Vehicle Passes</Link>
          </div>
          {error && <p role="alert" style={{ color: '#ef4444' }}>{error}</p>}
          {notice && <p role="status" style={{ color: '#10b981' }}>{notice}</p>}
          {!deleted && <form onSubmit={save} style={{ ...panel, marginBottom: 20 }}>
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>{editing ? 'Edit address' : 'Add address'}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <label>Approver<select style={input} disabled={!!editing} value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value, department: '' })}><option value="HOD">Head of Department</option><option value="DEAN">Dean</option></select></label>
              <label>Faculty<select style={input} disabled={!!editing} required value={form.faculty} onChange={e => setForm({ ...form, faculty: e.target.value, department: '' })}><option value="">Select faculty</option>{Object.keys(faculties).map(name => <option key={name}>{name}</option>)}</select></label>
              {form.stage === 'HOD' && <label>Department<select style={input} disabled={!!editing} required value={form.department} onChange={e => setForm({ ...form, department: e.target.value })}><option value="">Select department</option>{(faculties[form.faculty] || []).map(name => <option key={name}>{name}</option>)}</select></label>}
              <label>Email address<input style={input} required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@university.edu" /></label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}><button type="submit" disabled={busy} style={{ ...button, background: '#2563eb', color: '#fff' }}><Plus size={15} /> {editing ? 'Save changes' : 'Add address'}</button>{editing && <button type="button" onClick={reset} style={button}>Cancel</button>}</div>
          </form>}
          <section style={panel}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}><h2 style={{ margin: 0, fontSize: '1.1rem' }}>{deleted ? 'Deleted addresses' : 'Active addresses'} ({records.length})</h2><button type="button" onClick={() => { setDeleted(!deleted); setHistory(null); reset() }} style={button}>{deleted ? 'Show active' : 'Show deleted'}</button></div>
            <div style={{ overflowX: 'auto', marginTop: 16 }}><table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}><thead><tr>{['Approver', 'Faculty', 'Department', 'Email', deleted ? 'Deleted by / at' : 'Last changed by / at', 'Actions'].map(label => <th key={label} style={{ padding: 12, borderBottom: `1px solid ${D.border}` }}>{label}</th>)}</tr></thead><tbody>{records.map(record => <tr key={record.id}><td style={{ padding: 12 }}>{record.stage === 'HOD' ? 'HOD' : 'Dean'}</td><td style={{ padding: 12 }}>{record.faculty}</td><td style={{ padding: 12 }}>{record.department || '—'}</td><td style={{ padding: 12 }}>{record.email}</td><td style={{ padding: 12 }}>{deleted ? `${record.deletedBy || '—'} / ${record.deletedAt || '—'}` : `${record.updatedBy || record.createdBy} / ${record.updatedAt || record.createdAt}`}</td><td style={{ padding: 12, whiteSpace: 'nowrap' }}><button type="button" title="View history" onClick={() => showHistory(record)} style={button}><History size={15} /></button> {deleted ? <button type="button" disabled={busy} onClick={() => changeStatus(record, true)} style={button}><RotateCcw size={15} /> Restore</button> : <><button type="button" onClick={() => { setEditing(record.id); setForm({ stage: record.stage, faculty: record.faculty, department: record.department, email: record.email }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} style={button}><Pencil size={15} /> Edit</button> <button type="button" disabled={busy} onClick={() => changeStatus(record, false)} style={button}><Trash2 size={15} /> Delete</button></>}</td></tr>)}</tbody></table>{records.length === 0 && <p style={{ color: D.textSub }}>No addresses in this view.</p>}</div>
          </section>
          <section style={{ ...panel, marginTop: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><div><h2 style={{ margin: 0, fontSize: '1.1rem' }}>Faculties & Departments</h2><p style={{ color: D.textSub }}>These choices appear in the public pass application.</p></div><button type="button" style={button} onClick={() => setShowDeletedDirectory(!showDeletedDirectory)}>{showDeletedDirectory ? 'Show active' : 'Show deleted'}</button></div>
            {!showDeletedDirectory && <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}><form onSubmit={e => changeDirectory(e, 'addFaculty')} style={{ display: 'flex', gap: 8 }}><input aria-label="New faculty" required maxLength={100} style={input} value={newFaculty} onChange={e => setNewFaculty(e.target.value)} placeholder="New faculty" /><button disabled={busy} style={button}>Add faculty</button></form><form onSubmit={e => changeDirectory(e, 'addDepartment')} style={{ display: 'flex', gap: 8 }}><select aria-label="Faculty for new department" required style={input} value={departmentFacultyId} onChange={e => setDepartmentFacultyId(e.target.value)}><option value="">Select faculty</option>{facultyRows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select><input aria-label="New department" required maxLength={150} style={input} value={newDepartment} onChange={e => setNewDepartment(e.target.value)} placeholder="New department" /><button disabled={busy} style={button}>Add department</button></form></div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
              <div><h3>Faculties ({facultyRows.length})</h3>{facultyRows.map(row => <div key={row.id} style={{ borderBottom: `1px solid ${D.border}`, padding: '10px 0' }}><strong>{row.name}</strong><div style={{ color: D.textSub, fontSize: '0.8rem' }}>{showDeletedDirectory ? `Deleted by ${row.deletedBy} on ${row.deletedAt}` : `Added by ${row.createdBy} on ${row.createdAt}`}</div><button disabled={busy} type="button" style={button} onClick={e => changeDirectory(e, showDeletedDirectory ? 'restoreFaculty' : 'removeFaculty', row)}>{showDeletedDirectory ? 'Restore' : 'Delete'}</button></div>)}</div>
              <div><h3>Departments ({departmentRows.length})</h3>{departmentRows.map(row => <div key={row.id} style={{ borderBottom: `1px solid ${D.border}`, padding: '10px 0' }}><strong>{row.name}</strong> · {row.faculty}<div style={{ color: D.textSub, fontSize: '0.8rem' }}>{showDeletedDirectory ? `Deleted by ${row.deletedBy} on ${row.deletedAt}` : `Added by ${row.createdBy} on ${row.createdAt}`}</div><button disabled={busy} type="button" style={button} onClick={e => changeDirectory(e, showDeletedDirectory ? 'restoreDepartment' : 'removeDepartment', row)}>{showDeletedDirectory ? 'Restore' : 'Delete'}</button></div>)}</div>
            </div>
          </section>
          {history && <section style={{ ...panel, marginTop: 20 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><h2 style={{ margin: 0, fontSize: '1.1rem' }}>History: {history.record.stage} · {history.record.faculty}{history.record.department ? ` / ${history.record.department}` : ''}</h2><button type="button" onClick={() => setHistory(null)} style={button} aria-label="Close history"><X size={16} /></button></div>{history.events.map(event => <div key={event.id} style={{ padding: '12px 0', borderBottom: `1px solid ${D.border}` }}><strong>{event.action}</strong> by {event.changedBy} on {event.changedAt}<div style={{ color: D.textSub }}>{event.oldEmail || '—'} → {event.newEmail || '—'}</div></div>)}</section>}
        </main>
      </div>
    </div>
  )
}
