import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import api from '../services/api'
import ConfigUpload from '../components/ConfigUpload'
import { checkConfigFile, isAllowedConfigName, isAllowedSourceName } from '../utils/files'
import { renderWithProviders } from './utils'

const file = (name, content = 'A=1', type = 'text/plain') => new File([content], name, { type })

describe('file name rules', () => {
  it('accepts env and json config names only', () => {
    for (const ok of ['.env', '.env.production', '.env.example', 'prod.env', 'config.json', 'C:\\x\\.env']) expect(isAllowedConfigName(ok)).toBe(true)
    for (const bad of ['notes.txt', 'run.exe', 'envfile', 'a.yaml']) expect(isAllowedConfigName(bad)).toBe(false)
    expect(isAllowedSourceName('App.tsx')).toBe(true)
    expect(isAllowedSourceName('main.py')).toBe(false)
  })
  it('rejects empty and oversized files', () => {
    expect(checkConfigFile(file('.env', ''))).toMatch(/empty/)
    expect(checkConfigFile(file('.env', 'x'.repeat(300 * 1024)))).toMatch(/too large/)
    expect(checkConfigFile(file('.env'))).toBeNull()
  })
})

describe('ConfigUpload', () => {
  afterEach(() => vi.restoreAllMocks())

  it('blocks an invalid extension before any request is made', async () => {
    const post = vi.spyOn(api, 'post')
    const onUploaded = vi.fn()
    renderWithProviders(<ConfigUpload environmentId="e1" onUploaded={onUploaded} />)
    await userEvent.upload(screen.getByLabelText('Configuration file'), file('notes.txt'), { applyAccept: false })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Unsupported file type/)
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    expect(post).not.toHaveBeenCalled()
    expect(onUploaded).not.toHaveBeenCalled()
  })

  it('uploads a valid file as multipart form data', async () => {
    const cfg = { fileName: '.env', keyCount: 3, version: 1, duplicateKeys: [], warnings: [] }
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { configuration: cfg } } })
    const onUploaded = vi.fn()
    renderWithProviders(<ConfigUpload environmentId="e1" onUploaded={onUploaded} />)
    await userEvent.upload(screen.getByLabelText('Configuration file'), file('.env'), { applyAccept: false })
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith(cfg))
    const [url, body] = post.mock.calls[0]
    expect(url).toBe('/environments/e1/configurations')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('file').name).toBe('.env')
  })

  it('shows the server error (e.g. invalid JSON)', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 400, data: { message: 'Invalid JSON near line 1, column 9' } } })
    renderWithProviders(<ConfigUpload environmentId="e1" onUploaded={() => {}} />)
    await userEvent.upload(screen.getByLabelText('Configuration file'), file('c.json', '{bad'), { applyAccept: false })
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid JSON near line 1, column 9')
  })

  it('supports pasting configuration text', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { configuration: { fileName: '.env', keyCount: 1, version: 2, duplicateKeys: [], warnings: [] } } } })
    renderWithProviders(<ConfigUpload environmentId="e9" onUploaded={() => {}} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Paste text' }))
    await userEvent.type(screen.getByLabelText('Contents'), 'A=1')
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/environments/e9/configurations', { fileName: '.env', content: 'A=1' }))
  })
})
