import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { GitCompareArrows } from 'lucide-react'
import api, { errorMessage } from '../services/api'
import { Button, Card, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui'
import ReportView from '../components/ReportView'
import { EnvSelect, ProjectSelect, useProjectEnvs, useProjects } from '../components/EnvPicker'
import { useToast } from '../context/ToastContext'

export default function Compare() {
  const toast = useToast()
  const [params] = useSearchParams()
  const [projectId, setProjectId] = useState(params.get('project') || '')
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [running, setRunning] = useState(false)
  const [report, setReport] = useState(null)
  const projects = useProjects()
  const envs = useProjectEnvs(projectId)

  async function run() {
    setRunning(true); setReport(null)
    try {
      const res = await api.post('/comparisons', { sourceEnvironmentId: source, targetEnvironmentId: target })
      setReport(res.data.data.report)
      toast.success('Comparison complete')
    } catch (err) { toast.error(errorMessage(err)) } finally { setRunning(false) }
  }

  if (projects.loading) return <Spinner />
  if (projects.error) return <ErrorState message={projects.error} onRetry={projects.reload} />
  if (projects.data.length === 0) return <><PageHeader title="Compare environments" /><EmptyState icon={GitCompareArrows} title="No projects to compare" action={<Link to="/projects"><Button>Create a project</Button></Link>}>Create a project and upload configuration for at least two environments.</EmptyState></>

  const list = envs.data || []
  return (
    <>
      <PageHeader title="Compare environments" description="Compare a baseline environment with the one you plan to deploy to. The target is the environment that gets audited." />
      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <ProjectSelect value={projectId} onChange={(v) => { setProjectId(v); setSource(''); setTarget(''); setReport(null) }} projects={projects.data} />
          <EnvSelect label="Baseline (source)" value={source} onChange={setSource} envs={list} exclude={target} />
          <EnvSelect label="Target to audit" value={target} onChange={setTarget} envs={list} exclude={source} />
        </div>
        {projectId && !envs.loading && list.filter((e) => e.latestConfig).length < 2 && (
          <p className="mt-3 text-sm text-amber-700">You need configuration uploaded for at least two environments. <Link className="font-medium underline" to={`/projects/${projectId}/environments`}>Upload configuration</Link></p>
        )}
        <div className="mt-4 flex justify-end"><Button onClick={run} loading={running} disabled={!source || !target}><GitCompareArrows className="h-4 w-4" />Run comparison</Button></div>
      </Card>
      {report && <div className="mt-6"><ReportView report={report} /></div>}
    </>
  )
}
