import { useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Button, Input, Textarea, cx } from './ui'
import api, { errorMessage } from '../services/api'
import { checkConfigFile, isAllowedConfigName } from '../utils/files'
import { useToast } from '../context/ToastContext'

export default function ConfigUpload({ environmentId, onUploaded }) {
  const toast = useToast()
  const input = useRef(null)
  const [mode, setMode] = useState('file')
  const [file, setFile] = useState(null)
  const [paste, setPaste] = useState({ fileName: '.env', content: '' })
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [loading, setLoading] = useState(false)

  function pick(f) {
    setFile(f || null)
    setError(f ? checkConfigFile(f) || '' : '')
  }

  async function submit() {
    setError('')
    let request
    if (mode === 'file') {
      const problem = checkConfigFile(file)
      if (problem) return setError(problem)
      const fd = new FormData()
      fd.append('file', file)
      request = () => api.post(`/environments/${environmentId}/configurations`, fd)
    } else {
      if (!isAllowedConfigName(paste.fileName)) return setError('File name must look like .env, .env.production or config.json')
      if (!paste.content.trim()) return setError('Paste some configuration first')
      request = () => api.post(`/environments/${environmentId}/configurations`, paste)
    }
    setLoading(true)
    try {
      const res = await request()
      const cfg = res.data.data.configuration
      toast.success(`Uploaded ${cfg.fileName}: ${cfg.keyCount} variables (v${cfg.version})`)
      setFile(null); setPaste((p) => ({ ...p, content: '' })); if (input.current) input.current.value = ''
      onUploaded(cfg)
    } catch (err) { setError(errorMessage(err)) } finally { setLoading(false) }
  }

  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium" role="tablist">
        {[['file', 'Upload file'], ['paste', 'Paste text']].map(([k, label]) => (
          <button key={k} role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError('') }}
            className={cx('rounded-md px-3 py-1.5', mode === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500')}>{label}</button>
        ))}
      </div>

      {mode === 'file' ? (
        <label onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]) }}
          className={cx('flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition-colors', drag ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 hover:bg-slate-50')}>
          <FileUp className="h-5 w-5 text-slate-400" aria-hidden />
          <span className="mt-2 font-medium text-slate-700">{file ? file.name : 'Drop a file or click to browse'}</span>
          <span className="text-xs text-slate-500">.env, .env.example, .env.&lt;name&gt; or .json · max 256 KB</span>
          <input ref={input} type="file" className="sr-only" aria-label="Configuration file" onChange={(e) => pick(e.target.files[0])} />
        </label>
      ) : (
        <div className="space-y-3">
          <Input label="File name" value={paste.fileName} onChange={(e) => setPaste((p) => ({ ...p, fileName: e.target.value }))} />
          <Textarea label="Contents" rows={6} className="font-mono text-xs" placeholder={'NODE_ENV=production\nAPI_URL=https://api.example.com'} value={paste.content} onChange={(e) => setPaste((p) => ({ ...p, content: e.target.value }))} />
        </div>
      )}

      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">Values are read in memory. Only variable names and safe metadata are saved.</p>
        <Button onClick={submit} loading={loading}>Upload</Button>
      </div>
    </div>
  )
}
