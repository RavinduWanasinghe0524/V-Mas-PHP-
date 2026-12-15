import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach JWT token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Global 401/403 handler — but NOT for the login/register/profile endpoints
// (those 401s should be handled by the calling code to show error messages)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || ''
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/forgot-password') || url.includes('/auth/reset-password')
    const isProfileEndpoint = url.includes('/users/me')

    if (!isAuthEndpoint && !isProfileEndpoint && error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const authAPI = {
  register:        (data)                => api.post('/auth/register', data),
  login:           (data)                => api.post('/auth/login', data),
  logout:          ()                    => api.post('/auth/logout'),
  forgotPassword:  (email)               => api.post('/auth/forgot-password', { email }),
  resetPassword:   (token, newPassword)  => api.post('/auth/reset-password', { token, newPassword }),
}

export const userAPI = {
  getAllUsers:     ()         => api.get('/users'),
  getUserById:    (id)       => api.get(`/users/${id}`),
  createUser:     (data)     => api.post('/users', data),
  updateUser:     (id, data) => api.put(`/users/${id}`, data),
  deleteUser:     (id)       => api.delete(`/users/${id}`),
  // ── Admin approval workflow ─────────────────────────────────────────
  getPendingUsers: ()        => api.get('/users/pending'),
  approveUser:    (id)       => api.patch(`/users/${id}/approve`),
  rejectUser:     (id)       => api.patch(`/users/${id}/reject`),
  getAllDrivers:   ()         => api.get('/users/drivers'),
  getDeletedUsers: ()        => api.get('/users/deleted'),
  restoreUser:    (id)       => api.patch(`/users/${id}/restore`),
  uploadDocument: (id, docType, file, expiryDate) => {
    const form = new FormData()
    form.append('file', file)
    if (expiryDate) {
      form.append('expiryDate', expiryDate)
    }
    return api.post(`/users/${id}/document/${docType}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  getDocumentUrl: (id, docType) => `${API_BASE_URL}/users/${id}/document/${docType}`,
}

export const profileAPI = {
  getMyProfile:    ()     => api.get('/users/me'),
  updateMyProfile: (data) => api.put('/users/me', data),
  changePassword:  (data) => api.put('/users/me/password', data),
}

export const vehicleAPI = {
  getAllVehicles:    ()                  => api.get('/vehicles'),
  getVehicleById:   (id)                => api.get(`/vehicles/${id}`),
  getVehicleByRegNo: (regNo)             => api.get(`/vehicles/registration/${encodeURIComponent(regNo)}`),
  updateVehicle:    (id, data)          => api.put(`/vehicles/${id}`, data),
  deleteVehicle:    (id)                => api.delete(`/vehicles/${id}`),
  registerVehicle:  (data)              => api.post('/vehicles', data),
  uploadDocument: (id, docType, file, expiryDate) => {
    const form = new FormData()
    form.append('file', file)
    if (expiryDate) {
      form.append('expiryDate', expiryDate)
    }
    return api.post(`/vehicles/${id}/document/${docType}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  getDocumentUrl: (id, docType) => `${API_BASE_URL}/vehicles/${id}/document/${docType}`,
  getDeletedVehicles: () => api.get('/vehicles/deleted'),
  restoreVehicle: (id) => api.patch(`/vehicles/${id}/restore`),
  updateBulkMileage: (payload) => api.post('/vehicles/bulk-mileage', payload),
  assignDriver:   (id, driverUsername) => api.patch(`/vehicles/${id}/assign-driver`, { driverUsername: driverUsername ?? null }),
  unassignDriver: (id)                 => api.patch(`/vehicles/${id}/assign-driver`, { driverUsername: null }),
  getMyVehicle:   ()                   => api.get('/vehicles/my-vehicle'),
}

export const fuelAPI = {
  // ── Driver-scoped (uses /api/fuel/add & /api/fuel/my-logs) ──────────────
  addFuelLog:           (data)           => api.post('/fuel/add', data),
  getMyLogs:            ()               => api.get('/fuel/my-logs'),
  getMyLogById:         (id)             => api.get(`/fuel/my-logs/${id}`),
  updateMyLog:          (id, data)       => api.put(`/fuel/my-logs/${id}`, data),

  // ── Analytics / shared ──────────────────────────────────────────────────
  getSummary:           ()               => api.get('/fuel/summary'),
  getChartData:         ()               => api.get('/fuel/chart'),
  getVehicleStats:      ()               => api.get('/fuel/stats'),
  getFuelLogById:       (id)             => api.get(`/fuel/log/${id}`),
  getLogsByVehicle:     (reg)            => api.get(`/fuel/vehicle/${reg}`),

  // ── Controller / Admin (uses /api/fuel/controller/*) ────────────────────
  getAllFuelLogs:        async ()          => {
    const logs = []
    for (let page = 1; ; page++) {
      const response = await api.get('/fuel/all', { params: { page } })
      const batch = response.data?.data || []
      logs.push(...batch)
      if (batch.length < 200) return { ...response, data: { ...response.data, data: logs } }
    }
  },
  controllerAddLog:     (data)           => api.post('/fuel/controller/add', data),
  controllerSearchById: (id)             => api.get(`/fuel/controller/search/${id}`),
  controllerUpdateLog:  (id, data)       => api.put(`/fuel/controller/${id}`, data),
  controllerDeleteLog:  (id)             => api.delete(`/fuel/controller/${id}`),
  getDeletedLogs:       ()               => api.get('/fuel/controller/deleted'),
  restoreLog:           (id)             => api.patch(`/fuel/controller/restore/${id}`),
  approveLog:           (id)             => api.patch(`/fuel/controller/${id}/approve`),
  rejectLog:            (id)             => api.patch(`/fuel/controller/${id}/reject`),

  // ── Efficiency Report ───────────────────────────────────────────────────
  getFuelEfficiencyReport: ()            => api.get('/fuel/efficiency'),
}

export const serviceAPI = {
  getAllServices:       ()               => api.get('/services'),
  getDeletedServices:   ()               => api.get('/services/deleted'),
  getServiceById:       (id)             => api.get(`/services/${id}`),
  createService:        (data)           => api.post('/services', data),
  updateService:        (id, data)       => api.put(`/services/${id}`, data),
  deleteService:        (id)             => api.delete(`/services/${id}`),
  restoreService:       (id)             => api.patch(`/services/${id}/restore`),
  approveService:       (id)             => api.patch(`/services/${id}/approve`),
  rejectService:        (id)             => api.patch(`/services/${id}/reject`),
  getServiceHistory:    (id)             => api.get(`/services/${id}/history`),
  getServiceStats:      ()               => api.get('/services/stats'),
  getUpcomingServices:  ()               => api.get('/services/upcoming'),
  getRecentServices:    ()               => api.get('/services/recent'),
  uploadAttachment:     (id, file)       => {
    const form = new FormData()
    form.append('file', file)
    return api.post(`/services/${id}/attachment`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  getAttachmentBlob:    (id)             => api.get(`/services/${id}/attachment`, { responseType: 'blob' }),
  getServicesByVehicle: (regNo)          => api.get(`/services/vehicle/${encodeURIComponent(regNo)}`),
  getAllIntervals:      ()               => api.get('/services/intervals'),
  getIntervalsByVehicleType: (type)      => api.get(`/services/intervals/vehicle-type/${type}`),
  updateIntervalsBulk:  (payload)        => api.put('/services/intervals', payload),
}

export const tripAPI = {
  // ── Controller / Admin ──────────────────────────────────────────────────
  assignTrip:   (data)     => api.post('/trips', data),
  getAllTrips:  ()         => api.get('/trips'),
  updateTrip:   (id, data) => api.put(`/trips/${id}`, data),
  cancelTrip:   (id)       => api.delete(`/trips/${id}`),
  deleteTrip:   (id)       => api.delete(`/trips/${id}/delete`),
  restoreTrip:  (id)       => api.patch(`/trips/${id}/restore`),
  getDeletedTrips: ()      => api.get('/trips/deleted'),

  // ── Shared ──────────────────────────────────────────────────────────────
  getTripById:  (id)       => api.get(`/trips/${id}`),

  // ── Driver ──────────────────────────────────────────────────────────────
  getMyTrips:   ()         => api.get('/trips/my'),
  startTrip:    (id)       => api.patch(`/trips/${id}/start`),
  declineTrip:  (id, reason) => api.patch(`/trips/${id}/decline`, { reason }),
  completeTrip: (id)       => api.patch(`/trips/${id}/complete`),
}

export const notificationAPI = {
  create:               (data)           => api.post('/notifications', data),
  getUnread:            ()               => api.get('/notifications/unread'),
  getAll:               ()               => api.get('/notifications'),
  markAsRead:           (id)             => api.patch(`/notifications/${id}/read`),
  markAllAsRead:        ()               => api.patch('/notifications/read-all'),
}

export const alertAPI = {
  getDashboardAlerts:   ()               => api.get('/alerts/dashboard'),
}

export const vehiclePassAPI = {
  getFaculties: () => api.get('/vehicle-passes/faculties'),
  getApproval: (token) => api.get(`/vehicle-passes/approval/${encodeURIComponent(token)}`),
  decideApproval: (token, decision) => api.post(`/vehicle-passes/approval/${encodeURIComponent(token)}`, { decision }),
  resendApproval: (id) => api.post(`/vehicle-passes/${id}/resend-approval`),
  apply:        (data)       => api.post('/vehicle-passes/apply', data),
  checkStatus:  (code, phone) => api.get(`/vehicle-passes/check/${encodeURIComponent(code)}`, { params: { phone } }),
  getAll:       (status)     => api.get('/vehicle-passes', { params: status ? { status } : {} }),
  getDeleted:   ()           => api.get('/vehicle-passes/deleted'),
  restore:      (id)         => api.patch(`/vehicle-passes/${id}/restore`),
  getById:      (id)         => api.get(`/vehicle-passes/${id}`),
  updateStatus: (id, data)   => api.patch(`/vehicle-passes/${id}/status`, data),
  delete:       (id)         => api.delete(`/vehicle-passes/${id}`),
}

export const passApproverAPI = {
  list: (deleted = false) => api.get('/vehicle-passes/approvers', { params: deleted ? { deleted: 1 } : {} }),
  add: (data) => api.post('/vehicle-passes/approvers', data),
  edit: (id, email) => api.put(`/vehicle-passes/approvers/${id}`, { email }),
  remove: (id) => api.delete(`/vehicle-passes/approvers/${id}`),
  restore: (id) => api.patch(`/vehicle-passes/approvers/${id}/restore`),
  history: (id) => api.get(`/vehicle-passes/approvers/${id}/history`),
}

export const passDirectoryAPI = {
  faculties: (deleted = false) => api.get('/vehicle-passes/faculty-directory', { params: deleted ? { deleted: 1 } : {} }),
  addFaculty: (name) => api.post('/vehicle-passes/faculty-directory', { name }),
  removeFaculty: (id) => api.delete(`/vehicle-passes/faculty-directory/${id}`),
  restoreFaculty: (id) => api.patch(`/vehicle-passes/faculty-directory/${id}/restore`),
  departments: (deleted = false) => api.get('/vehicle-passes/department-directory', { params: deleted ? { deleted: 1 } : {} }),
  addDepartment: (facultyId, name) => api.post('/vehicle-passes/department-directory', { facultyId, name }),
  removeDepartment: (id) => api.delete(`/vehicle-passes/department-directory/${id}`),
  restoreDepartment: (id) => api.patch(`/vehicle-passes/department-directory/${id}/restore`),
}

export default api

