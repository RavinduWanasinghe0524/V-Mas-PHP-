import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import { useD, useTheme } from '../context/ThemeContext'
import { vehiclePassAPI } from '../services/api'
import {
  Ticket, CheckCircle, XCircle, Clock, Search, Printer,
  RefreshCw, Check, X, AlertCircle, Trash2,
  Mail, RotateCcw, Send, Archive
} from 'lucide-react'

const StatCard = ({ icon, label, value, colorDim, colorHex, onClick, active }) => (
  <div
    onClick={onClick}
    style={{
      background: 'var(--surface)',
      borderRadius: 24,
      border: active ? `1.5px solid ${colorHex}` : '1px solid var(--surface-border)',
      boxShadow: active
        ? `0 12px 32px rgba(0,0,0,0.3), 0 0 20px ${colorHex}25`
        : '0 4px 24px rgba(0,0,0,0.2)',
      overflow: 'hidden',
      padding: '24px 28px',
      display: 'flex',
      alignItems: 'center',
      gap: 20,
      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      cursor: onClick ? 'pointer' : 'default',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      minWidth: 0,
    }}
    onMouseEnter={e => {
      e.currentTarget.style.transform = 'translateY(-6px)'
      e.currentTarget.style.borderColor = colorHex + '60'
      e.currentTarget.style.boxShadow = `0 16px 40px rgba(0,0,0,0.35), 0 0 24px ${colorHex}22`
    }}
    onMouseLeave={e => {
      e.currentTarget.style.transform = 'translateY(0)'
      e.currentTarget.style.borderColor = active ? colorHex : 'var(--surface-border)'
      e.currentTarget.style.boxShadow = active
        ? `0 12px 32px rgba(0,0,0,0.3), 0 0 20px ${colorHex}25`
        : '0 4px 24px rgba(0,0,0,0.2)'
    }}
  >
    <div style={{
      width: 56, height: 56, borderRadius: 18, background: colorDim,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: `1px solid ${colorHex}30`, flexShrink: 0,
      boxShadow: `0 4px 12px ${colorHex}20`,
    }}>
      {icon}
    </div>
    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
      <div style={{
        fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {label}
      </div>
      <div style={{
        fontSize: '1.5rem', fontWeight: 900, color: 'var(--text-primary)',
        fontFamily: "'Plus Jakarta Sans', sans-serif", lineHeight: 1.2,
      }}>
        {value}
      </div>
    </div>
  </div>
)

const SectionHeader = ({ title }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20, marginTop: 10 }}>
    <h2 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 700 }}>{title}</h2>
    <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
  </div>
)

const VehiclePassAdminPage = () => {
  const { user } = useAuth()
  const D = useD()
  const { theme } = useTheme()
  const isDark = theme === 'blue'

  const [passes, setPasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [formTypeFilter, setFormTypeFilter] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [showDeleted, setShowDeleted] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Reject modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [selectedPass, setSelectedPass] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [processingId, setProcessingId] = useState(null)

  // Fetch Passes
  const fetchPasses = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await (showDeleted ? vehiclePassAPI.getDeleted() : vehiclePassAPI.getAll())
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setPasses(res.data.data)
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load vehicle pass applications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPasses()
  }, [showDeleted])

  // Approve Pass
  const handleApprove = async (pass) => {
    setProcessingId(pass.id)
    try {
      await vehiclePassAPI.updateStatus(pass.id, { status: 'APPROVED' })
      await fetchPasses()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to approve pass')
    } finally {
      setProcessingId(null)
    }
  }

  const handleResendApproval = async (pass) => {
    setProcessingId(pass.id)
    try {
      await vehiclePassAPI.resendApproval(pass.id)
      alert('Approval email sent')
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to send approval email')
    } finally {
      setProcessingId(null)
    }
  }

  // Open Reject Modal
  const openRejectModal = (pass) => {
    setSelectedPass(pass)
    setRejectionReason('')
    setRejectModalOpen(true)
  }

  // Confirm Reject
  const handleConfirmReject = async () => {
    if (!selectedPass) return
    setProcessingId(selectedPass.id)
    try {
      await vehiclePassAPI.updateStatus(selectedPass.id, {
        status: 'REJECTED',
        rejectionReason: rejectionReason.trim() || 'Declined by administration'
      })
      setRejectModalOpen(false)
      setSelectedPass(null)
      await fetchPasses()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reject pass')
    } finally {
      setProcessingId(null)
    }
  }

  // Delete Pass (Admin only)
  const handleDelete = async (id) => {
    if (!window.confirm('Move this pass application to deleted records?')) return
    try {
      await vehiclePassAPI.delete(id)
      await fetchPasses()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete pass application')
    }
  }

  const handleRestore = async (id) => {
    setProcessingId(id)
    try {
      await vehiclePassAPI.restore(id)
      await fetchPasses()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to restore pass application')
    } finally {
      setProcessingId(null)
    }
  }

  // Print single pass slip
  const handlePrintSlip = (pass) => {
    const isOutstation = pass.formType === 'SUSL/GA/TD/01'
    const printWindow = window.open('', '_blank')
    if (!printWindow) return
    const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
    printWindow.document.write(`
      <html>
        <head>
          <title>${safe(pass.formType || 'Pass')} - ${safe(pass.passCode)}</title>
          <style>
            body { font-family: sans-serif; padding: 30px; color: #1e293b; background: #fff; }
            .card { border: 2px solid #1f3a5f; border-radius: 8px; padding: 24px; max-width: 620px; margin: 0 auto; }
            .ref { float: right; font-weight: bold; border: 1.5px solid #000; padding: 2px 8px; font-size: 13px; }
            .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px; clear: both; }
            .uni { font-size: 18px; font-weight: bold; margin: 0; }
            .sub { font-size: 14px; color: #64748b; margin: 2px 0 10px; }
            .title { font-size: 16px; font-weight: bold; text-decoration: underline; margin: 0 0 12px; }
            .code { font-family: monospace; font-size: 22px; font-weight: bold; color: #1f3a5f; letter-spacing: 2px; }
            .row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; border-bottom: 1px dotted #e2e8f0; padding-bottom: 4px; }
            .label { font-weight: bold; color: #475569; }
            .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-weight: bold; font-size: 12px; background: #dcfce7; color: #166534; }
            .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
          </style>
        </head>
        <body>
          <div class="card">
            <span class="ref">${safe(pass.formType || 'SUSL/GA/TD/03')}</span>
            <div class="header">
              <div class="uni">Sabaragamuwa University of Sri Lanka</div>
              <div class="sub">General Administration Division</div>
              <div class="title">${isOutstation ? 'Vehicle Gate Pass for Outstation Travel' : 'Staff Vehicle Identification Permit'}</div>
              <div class="code">${safe(pass.passCode)}</div>
              <div style="margin-top: 6px;"><span class="badge">${safe(pass.status)}</span></div>
            </div>
            <div class="row"><span class="label">Applicant Name:</span><span>${safe(pass.applicantName)}</span></div>
            <div class="row"><span class="label">Phone / Contact:</span><span>${safe(pass.phoneNumber)}</span></div>
            ${pass.nicNumber ? `<div class="row"><span class="label">NIC / ID:</span><span>${safe(pass.nicNumber)}</span></div>` : ''}
            <div class="row"><span class="label">Vehicle Registration:</span><span style="font-weight:bold;">${safe(pass.vehicleRegNumber)}</span></div>
            <div class="row"><span class="label">Vehicle Type:</span><span>${safe(pass.vehicleType)}</span></div>
            <div class="row"><span class="label">Valid Dates:</span><span>${safe(pass.startDate)} ${pass.endDate ? 'to ' + safe(pass.endDate) : ''}</span></div>
            <div class="row"><span class="label">Department / Destination:</span><span>${safe(pass.destination || 'University Premises')}</span></div>
            <div class="row"><span class="label">Purpose / Notes:</span><span>${safe(pass.purpose)}</span></div>
            <div class="row"><span class="label">Authorized By:</span><span>${safe(pass.approvedBy || 'Security Controller')}</span></div>
            <div class="footer">Sabaragamuwa University of Sri Lanka • Official Gate Entry Document</div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  // Filtered passes
  const filteredPasses = passes.filter(p => {
    const matchesStatus = statusFilter === 'ALL'
      || (statusFilter === 'PENDING_ANY' ? p.status?.startsWith('PENDING') : p.status === statusFilter)
    const matchesType = formTypeFilter === 'ALL' || (p.formType || 'SUSL/GA/TD/03') === formTypeFilter
    const term = searchTerm.toLowerCase()
    const matchesSearch = !term ||
      (p.applicantName?.toLowerCase().includes(term)) ||
      (p.vehicleRegNumber?.toLowerCase().includes(term)) ||
      (p.passCode?.toLowerCase().includes(term)) ||
      (p.phoneNumber?.toLowerCase().includes(term)) ||
      (p.destination?.toLowerCase().includes(term))
    return matchesStatus && matchesType && matchesSearch
  })

  // Stat counts
  const totalCount = passes.length
  const pendingCount = passes.filter(p => p.status?.startsWith('PENDING')).length
  const approvedCount = passes.filter(p => p.status === 'APPROVED').length
  const rejectedCount = passes.filter(p => p.status === 'REJECTED').length

  const heroSecondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '11px 20px',
    borderRadius: 999,
    border: '1px solid rgba(255,255,255,0.28)',
    background: 'rgba(255,255,255,0.14)',
    color: '#fff',
    fontSize: '0.86rem',
    fontWeight: 700,
    cursor: 'pointer',
    textDecoration: 'none',
    backdropFilter: 'blur(8px)',
    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
    whiteSpace: 'nowrap',
  }

  const heroPrimaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '11px 22px',
    borderRadius: 999,
    border: 'none',
    background: '#fff',
    color: 'var(--primary-dark)',
    fontSize: '0.86rem',
    fontWeight: 800,
    cursor: 'pointer',
    textDecoration: 'none',
    boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
    whiteSpace: 'nowrap',
  }

  const statusTabs = [
    { id: 'ALL', label: 'All' },
    { id: 'PENDING_HOD', label: 'Pending HOD' },
    { id: 'PENDING_DEAN', label: 'Pending Dean' },
    { id: 'APPROVED', label: 'Approved' },
    { id: 'REJECTED', label: 'Rejected' },
  ]

  return (
    <div className="app-shell" style={{ background: D.bg }}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="main-content" style={{ background: D.bg }}>
        <Topbar
          title="Vehicle Passes"
          subtitle="Home / Vehicle Passes"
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
                    Vehicle Pass Management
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
                    {showDeleted ? `${totalCount} deleted` : `${totalCount} requests`}
                  </span>
                </div>
                <p style={{ margin: '6px 0 0', color: '#f8fafc', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Ticket size={14} />
                  Review and approve public, visitor, contractor, and staff gate access requests.
                </p>
              </div>
            </div>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {user?.role === 'ADMIN' && (
                <Link
                  to="/pass-approvers"
                  style={heroSecondaryBtnStyle}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.24)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; e.currentTarget.style.transform = 'translateY(0)' }}
                >
                  <Mail size={15} /> Approver Emails
                </Link>
              )}
              {user?.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => setShowDeleted(!showDeleted)}
                  style={heroSecondaryBtnStyle}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.24)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; e.currentTarget.style.transform = 'translateY(0)' }}
                >
                  <Archive size={15} /> {showDeleted ? 'Active passes' : 'Deleted passes'}
                </button>
              )}
              <button
                onClick={fetchPasses}
                disabled={loading}
                style={heroPrimaryBtnStyle}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 12px 32px rgba(255,255,255,0.3)' }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)' }}
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" style={{ padding: '14px 20px', borderRadius: 14, background: D.redDim, color: D.red, border: `1px solid ${D.red}30`, marginBottom: 24, fontSize: '0.86rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          {/* Stat Cards */}
          <SectionHeader title="Pass Overview" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, marginBottom: 32 }}>
            <StatCard
              icon={<Ticket size={24} color={isDark ? '#60a5fa' : '#2563eb'} />}
              label="Total Requests"
              value={totalCount}
              colorDim={D.blueDim}
              colorHex={D.blue}
              active={statusFilter === 'ALL'}
              onClick={() => setStatusFilter('ALL')}
            />
            <StatCard
              icon={<Clock size={24} color={D.gold} />}
              label="Pending Review"
              value={pendingCount}
              colorDim={D.goldDim}
              colorHex={D.gold}
              active={statusFilter === 'PENDING_ANY'}
              onClick={() => setStatusFilter(statusFilter === 'PENDING_ANY' ? 'ALL' : 'PENDING_ANY')}
            />
            <StatCard
              icon={<CheckCircle size={24} color={D.green} />}
              label="Approved Passes"
              value={approvedCount}
              colorDim={D.greenDim}
              colorHex={D.green}
              active={statusFilter === 'APPROVED'}
              onClick={() => setStatusFilter(statusFilter === 'APPROVED' ? 'ALL' : 'APPROVED')}
            />
            <StatCard
              icon={<XCircle size={24} color={D.red} />}
              label="Rejected"
              value={rejectedCount}
              colorDim={D.redDim}
              colorHex={D.red}
              active={statusFilter === 'REJECTED'}
              onClick={() => setStatusFilter(statusFilter === 'REJECTED' ? 'ALL' : 'REJECTED')}
            />
          </div>

          {/* Filters & Search */}
          <SectionHeader title={showDeleted ? 'Deleted Applications' : 'Pass Applications'} />
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 14, background: 'var(--surface)',
            padding: '18px 24px', borderRadius: 20, border: '1px solid var(--surface-border)',
            boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            marginBottom: 24,
          }}>
            {/* Status Filter Tabs */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {statusTabs.map(st => {
                const active = statusFilter === st.id
                return (
                  <button
                    key={st.id}
                    onClick={() => setStatusFilter(st.id)}
                    style={{
                      padding: '8px 14px', borderRadius: 10,
                      fontSize: '0.8rem', fontWeight: 700,
                      border: active ? '1px solid var(--primary)' : '1px solid transparent',
                      cursor: 'pointer',
                      background: active ? 'var(--primary)' : 'var(--surface-hi)',
                      color: active ? '#fff' : D.textSub,
                      transition: 'all 0.2s',
                    }}
                  >
                    {st.label}
                  </button>
                )
              })}
            </div>

            {/* Form Type Filter Tabs */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: D.textSub, fontWeight: 800, letterSpacing: '0.06em' }}>FORM:</span>
              {[
                { id: 'ALL', label: 'All' },
                { id: 'SUSL/GA/TD/03', label: 'Form 03 (Staff ID)' },
                { id: 'SUSL/GA/TD/01', label: 'Form 01 (Outstation)' }
              ].map(ft => {
                const active = formTypeFilter === ft.id
                return (
                  <button
                    key={ft.id}
                    onClick={() => setFormTypeFilter(ft.id)}
                    style={{
                      padding: '6px 12px', borderRadius: 8,
                      fontSize: '0.78rem', fontWeight: 700,
                      border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                      cursor: 'pointer',
                      background: active ? 'var(--primary-light)' : 'transparent',
                      color: active ? 'var(--primary)' : D.textSub,
                      transition: 'all 0.2s',
                    }}
                  >
                    {ft.label}
                  </button>
                )
              })}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', minWidth: 260, flex: '1 1 260px', maxWidth: 340 }}>
              <Search size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: D.textSub }} />
              <input
                type="text"
                placeholder="Search plate, code, name..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{
                  width: '100%', padding: '10px 14px 10px 38px',
                  borderRadius: 12, border: `1px solid ${D.inputBorder}`,
                  background: D.inputBg, color: D.text, fontSize: '0.85rem', outline: 'none',
                  fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          {/* Passes List / Table */}
          <div style={{
            background: 'var(--surface)',
            borderRadius: 24,
            border: '1px solid var(--surface-border)',
            boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            overflow: 'hidden',
          }}>
            {loading ? (
              <div style={{ padding: '4rem', textAlign: 'center', color: D.textSub }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px', color: 'var(--primary)' }} />
                <div>Loading vehicle passes...</div>
              </div>
            ) : filteredPasses.length === 0 ? (
              <div style={{ padding: '4rem 2rem', textAlign: 'center', color: D.textSub }}>
                <Ticket size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 6px', color: D.text }}>No vehicle passes found</h3>
                <p style={{ margin: 0, fontSize: '0.88rem' }}>No applications matching your current filter criteria.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${D.border}`, background: D.surfaceHi, color: D.textSub, fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Pass Code</th>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Applicant</th>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Vehicle</th>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Dates</th>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Destination & Purpose</th>
                      <th style={{ padding: '1.05rem 1.25rem' }}>Status</th>
                      <th style={{ padding: '1.05rem 1.25rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPasses.map(pass => (
                      <tr
                        key={pass.id}
                        style={{ borderBottom: `1px solid ${D.border}`, transition: 'background 0.15s' }}
                        onMouseEnter={e => { e.currentTarget.style.background = D.surfaceHi }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                      >
                        {/* Pass Code */}
                        <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)', padding: '4px 9px', borderRadius: 7 }}>
                            {pass.passCode}
                          </span>
                          <div style={{ marginTop: 6, display: 'flex', gap: 4, alignItems: 'center' }}>
                            <span style={{
                              fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                              background: pass.formType === 'SUSL/GA/TD/01' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                              color: pass.formType === 'SUSL/GA/TD/01' ? '#a855f7' : '#3b82f6',
                            }}>
                              {pass.formType || 'SUSL/GA/TD/03'}
                            </span>
                          </div>
                        </td>

                        {/* Applicant */}
                        <td style={{ padding: '1rem 1.25rem' }}>
                          <div style={{ fontWeight: 700, color: D.text }}>{pass.applicantName}</div>
                          <div style={{ fontSize: '0.78rem', color: D.textSub, marginTop: 2 }}>{pass.phoneNumber}</div>
                          {pass.email && <div style={{ fontSize: '0.74rem', color: D.textSub }}>{pass.email}</div>}
                        </td>

                        {/* Vehicle */}
                        <td style={{ padding: '1rem 1.25rem' }}>
                          <div style={{ fontWeight: 800, letterSpacing: '0.04em' }}>{pass.vehicleRegNumber}</div>
                          <div style={{ fontSize: '0.78rem', color: D.textSub }}>
                            {pass.vehicleType} {pass.vehicleModel ? `• ${pass.vehicleModel}` : ''}
                          </div>
                        </td>

                        {/* Dates */}
                        <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                          <div>{pass.startDate}</div>
                          {pass.endDate && <div style={{ fontSize: '0.75rem', color: D.textSub }}>to {pass.endDate}</div>}
                        </td>

                        {/* Purpose */}
                        <td style={{ padding: '1rem 1.25rem', maxWidth: 260 }}>
                          {pass.destination && (
                            <div style={{ fontWeight: 600, color: D.text, fontSize: '0.82rem', marginBottom: 2 }}>
                              {pass.destination}
                            </div>
                          )}
                          <div style={{ fontSize: '0.8rem', color: D.textSub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={pass.purpose}>
                            {pass.purpose}
                          </div>
                        </td>

                        {/* Status */}
                        <td style={{ padding: '1rem 1.25rem', whiteSpace: 'nowrap' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            padding: '4px 11px', borderRadius: 999, fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.03em',
                            background: pass.status === 'APPROVED' ? D.greenDim : pass.status === 'REJECTED' ? D.redDim : D.goldDim,
                            color: pass.status === 'APPROVED' ? D.green : pass.status === 'REJECTED' ? D.red : D.gold,
                            border: `1px solid ${pass.status === 'APPROVED' ? D.green : pass.status === 'REJECTED' ? D.red : D.gold}40`,
                          }}>
                            {pass.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '1rem 1.25rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            {showDeleted && user?.role === 'ADMIN' && (
                              <button
                                type="button"
                                disabled={processingId === pass.id}
                                onClick={() => handleRestore(pass.id)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 5,
                                  padding: '7px 12px', borderRadius: 9,
                                  border: `1px solid ${D.border}`, background: D.surfaceHi,
                                  color: D.text, fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                                }}
                              >
                                <RotateCcw size={13} /> Restore
                              </button>
                            )}
                            {!showDeleted && pass.status?.startsWith('PENDING_') && (
                              <button
                                type="button"
                                disabled={processingId === pass.id}
                                onClick={() => handleResendApproval(pass)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 5,
                                  padding: '7px 12px', borderRadius: 9,
                                  border: `1px solid ${D.border}`, background: D.surfaceHi,
                                  color: D.text, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                                }}
                              >
                                <Send size={13} /> Resend email
                              </button>
                            )}
                            {!showDeleted && pass.status === 'PENDING' && (
                              <>
                                <button
                                  onClick={() => handleApprove(pass)}
                                  disabled={processingId === pass.id}
                                  title="Approve Pass"
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 4,
                                    padding: '7px 12px', borderRadius: 9,
                                    background: D.green, color: '#fff', border: 'none',
                                    fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                                  }}
                                >
                                  <Check size={14} />
                                  <span>Approve</span>
                                </button>

                                <button
                                  onClick={() => openRejectModal(pass)}
                                  disabled={processingId === pass.id}
                                  title="Reject Pass"
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 4,
                                    padding: '7px 12px', borderRadius: 9,
                                    background: D.redDim, color: D.red,
                                    border: `1px solid ${D.red}40`,
                                    fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                                  }}
                                >
                                  <X size={14} />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}

                            {!showDeleted && pass.status === 'APPROVED' && (
                              <button
                                onClick={() => handlePrintSlip(pass)}
                                title="Print Pass Slip"
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 5,
                                  padding: '7px 12px', borderRadius: 9,
                                  background: D.surfaceHi, color: D.text, border: `1px solid ${D.border}`,
                                  fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                                }}
                              >
                                <Printer size={14} />
                                <span>Slip</span>
                              </button>
                            )}

                            {!showDeleted && user?.role === 'ADMIN' && (
                              <button
                                onClick={() => handleDelete(pass.id)}
                                title="Delete Record"
                                style={{
                                  padding: '7px 9px', borderRadius: 9,
                                  background: D.redDim, color: D.red, border: `1px solid ${D.red}25`,
                                  cursor: 'pointer', display: 'inline-flex', alignItems: 'center',
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rejection Reason Modal */}
      {rejectModalOpen && selectedPass && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: isDark ? 'rgba(0,0,0,0.75)' : 'rgba(15,15,26,0.45)',
          backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20,
        }}>
          <div style={{
            background: D.surface, border: `1px solid ${D.border}`,
            borderRadius: 24, width: '100%', maxWidth: 480, padding: 28,
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
          }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0 0 8px', color: D.text, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              Reject Vehicle Pass Application
            </h3>
            <p style={{ fontSize: '0.88rem', color: D.textSub, margin: '0 0 18px' }}>
              Decline vehicle pass request for <strong>{selectedPass.vehicleRegNumber}</strong> ({selectedPass.applicantName}).
            </p>

            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: D.textSub, textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 6 }}>
              Reason for Rejection
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Security clearance denied, unauthorized entry period, invalid vehicle details..."
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              style={{
                width: '100%', padding: '0.75rem', borderRadius: 12,
                border: `1px solid ${D.inputBorder}`, background: D.inputBg,
                color: D.text, fontSize: '0.88rem', fontFamily: 'inherit',
                outline: 'none', resize: 'vertical', boxSizing: 'border-box', marginBottom: 20,
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                style={{
                  padding: '0.65rem 1.2rem', borderRadius: 10,
                  border: `1px solid ${D.border}`, background: 'transparent',
                  color: D.text, fontWeight: 600, fontSize: '0.88rem', cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={processingId === selectedPass.id}
                style={{
                  padding: '0.65rem 1.4rem', borderRadius: 10,
                  border: 'none', background: D.red,
                  color: '#fff', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer',
                }}
              >
                {processingId === selectedPass.id ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default VehiclePassAdminPage
