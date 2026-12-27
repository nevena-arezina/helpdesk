import { useEffect, useState } from 'react'

type Health = { status: string }

function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`)
        return res.json() as Promise<Health>
      })
      .then(setHealth)
      .catch((err: Error) => setError(err.message))
  }, [])

  return (
    <main style={{ padding: '2rem' }}>
      <h1>Helpdesk</h1>
      {error && <p>Server is unreachable: {error}</p>}
      {!error && !health && <p>Checking server...</p>}
      {health && <p>Server status: {health.status}</p>}
    </main>
  )
}

export default App
