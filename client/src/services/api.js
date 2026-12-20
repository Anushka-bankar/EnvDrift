import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true, // send the HTTP-only auth cookie
})

// A 401 on any protected call means the session ended; tell the auth context.
api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err?.config?.url || ''
    if (err?.response?.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new Event('auth:expired'))
    return Promise.reject(err)
  }
)

export const errorMessage = (err) =>
  err?.response?.data?.message ||
  (err?.request && !err?.response ? 'Cannot reach the server. Check your connection and try again.' : err?.message) ||
  'Something went wrong'

export const fieldErrors = (err) =>
  Object.fromEntries((err?.response?.data?.details || []).map((d) => [d.path, d.message]))

export async function downloadReport(id, format) {
  const res = await api.get(`/reports/${id}/export`, { params: { format }, responseType: 'blob' })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `envdrift-report-${id}.${format}`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export default api
