import { useState } from 'react'
import { useNavigate } from 'react-router'
import { apiGet, ApiError } from '../api/client'
import { ShuffleIcon } from './Icons'

/** "Surprise me!": asks the server for a random show and opens it. Says so if that fails. */
export function SurpriseButton() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)

  async function pick() {
    setBusy(true)
    setFailed(null)
    try {
      const { id } = await apiGet<{ id: number }>('/api/anime/random')
      navigate(`/anime/${id}`)
    } catch (error) {
      setFailed(error instanceof ApiError ? error.message : 'Could not pick one.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="surprise">
      <button type="button" className="surprise-btn" onClick={() => void pick()} disabled={busy}>
        <ShuffleIcon /> Surprise me!
      </button>
      <span className="surprise-error" role="status">
        {failed}
      </span>
    </span>
  )
}
