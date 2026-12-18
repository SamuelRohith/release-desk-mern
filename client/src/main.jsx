import React, { useEffect, useId, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const severityNames = { low: 'Low', medium: 'Medium', high: 'High' }
const statusNames = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' }
const emptyReport = { title: '', steps: '', severity: 'medium' }
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

async function issueRequest(path = '', { method = 'GET', body, signal } = {}) {
  const response = await fetch('/api/issues' + path, {
    method, signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new Error(data?.error || 'Could not reach Release Desk. Try again.')
  }
  return data
}

function Select({ label, options, value, onChange, all, disabled }) {
  const id = useId()
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
      {all && <option value="">All</option>}
      {Object.entries(options).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </div>
}

function App() {
  const [view, setView] = useState('board')
  const [list, setList] = useState({ data: [], loading: true, error: '' })
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [revision, setRevision] = useState(0)
  const [report, setReport] = useState(emptyReport)
  const [selected, setSelected] = useState(null)
  const [nextStatus, setNextStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (severity) params.set('severity', severity)
    setList({ data: [], loading: true, error: '' })
    issueRequest('?' + params, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setList({ data, loading: false, error: '' })
    }).catch(failure => {
      if (!controller.signal.aborted) setList({ data: [], loading: false, error: failure.message })
    })
    return () => controller.abort()
  }, [status, severity, revision])

  useEffect(() => {
    document.getElementById('view-title')?.focus()
  }, [view])

  function navigate(destination) {
    setError('')
    setNotice('')
    setView(destination)
  }

  function reportIssue() {
    setReport(emptyReport)
    navigate('report')
  }

  function openIssue(issue) {
    setSelected(issue)
    setNextStatus(issue.status)
    navigate('detail')
  }

  function reloadBoard() {
    setList({ data: [], loading: true, error: '' })
    setRevision(value => value + 1)
  }

  async function saveReport(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await issueRequest('', { method: 'POST', body: report })
      setStatus('')
      setSeverity('')
      reloadBoard()
      navigate('board')
      setNotice('Issue reported.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  async function saveStatus(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const issue = await issueRequest('/' + selected.id, { method: 'PATCH', body: { status: nextStatus } })
      setSelected(issue)
      setNextStatus(issue.status)
      setNotice('Status saved.')
      reloadBoard()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <>
    <header className="topbar"><div className="shell brand"><span className="mark" aria-hidden="true">✓</span> Release Desk</div></header>
    <main className="shell">
      {view === 'board' ? <>
        <div className="heading">
          <div><h1 id="view-title" tabIndex="-1">Issue board</h1><p>Track defects from report through verification.</p></div>
          <button className="primary" onClick={reportIssue}>Report issue</button>
        </div>
        {notice && <p role="status" className="notice">{notice}</p>}
        <section className="panel" aria-label="Release issues">
          <div className="filters">
            <Select label="Filter by status" options={statusNames} value={status} onChange={setStatus} all />
            <Select label="Filter by severity" options={severityNames} value={severity} onChange={setSeverity} all />
          </div>
          {list.loading ? <p className="message" role="status">Loading issues…</p> : list.error ? <div className="message">
            <p role="alert">{list.error}</p><button onClick={reloadBoard}>Try again</button>
          </div> : list.data.length ? <ul className="issues">
            {list.data.map(issue => <li className="issue" key={issue.id}>
              <div>
                <button className="issue-link" onClick={() => openIssue(issue)}>{issue.title}</button>
                <div className="date">{dateFormat.format(new Date(issue.createdAt))}</div>
              </div>
              <div className="tags">
                <span className={`tag severity-${issue.severity}`}>{severityNames[issue.severity]}</span>
                <span className={`tag status-${issue.status}`}>{statusNames[issue.status]}</span>
              </div>
            </li>)}
          </ul> : <p className="message">{status || severity ? 'No issues match these filters.' : 'No issues yet. Report a defect to get started.'}</p>}
        </section>
      </> : <>
        <button className="back" onClick={() => navigate('board')} disabled={saving}>Back to board</button>
        <div className="heading"><h1 id="view-title" tabIndex="-1">{view === 'report' ? 'Report a defect' : selected.title}</h1></div>
        <section className="panel form-panel">
          {error && <p role="alert" className="error">{error}</p>}
          {notice && <p role="status" className="notice">{notice}</p>}
          {view === 'report' ? <form onSubmit={saveReport}>
            <label className="field"><span>Title</span>
              <input required minLength={3} maxLength={100} value={report.title} disabled={saving}
                onChange={event => setReport({ ...report, title: event.target.value })} />
            </label>
            <label className="field"><span>Reproduction steps</span>
              <textarea required rows={5} minLength={10} maxLength={2000} value={report.steps} disabled={saving}
                onChange={event => setReport({ ...report, steps: event.target.value })} />
            </label>
            <Select label="Severity" options={severityNames} value={report.severity} disabled={saving}
              onChange={value => setReport({ ...report, severity: value })} />
            <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save issue'}</button>
          </form> : <>
            <span className={`tag severity-${selected.severity}`}>{severityNames[selected.severity]} severity</span>
            <h2>Reproduction steps</h2><p className="steps">{selected.steps}</p>
            <form className="status-form" onSubmit={saveStatus}>
              <Select label="Status" options={statusNames} value={nextStatus} onChange={setNextStatus} disabled={saving} />
              <button className="primary" disabled={saving || nextStatus === selected.status}>{saving ? 'Saving…' : 'Save status'}</button>
            </form>
          </>}
        </section>
      </>}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
