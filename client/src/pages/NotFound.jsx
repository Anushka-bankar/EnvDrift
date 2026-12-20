import { Link } from 'react-router-dom'
export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div><h1 className="text-2xl font-semibold">Page not found</h1><p className="mt-1 text-slate-500">That page doesn’t exist or has moved.</p>
        <Link to="/dashboard" className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white">Go to dashboard</Link></div>
    </div>
  )
}
