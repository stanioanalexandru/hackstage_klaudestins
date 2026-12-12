import { useState } from 'react'
import { looksLikeCode } from './api'
import { Sheet } from './ui'

interface Props {
  current: string | null
  onSave: (code: string | null) => void
  onClose: () => void
}

// "Got a festival code?": the wristband code makes the vote count as a festival vote.
export default function CodeSheet({ current, onSave, onClose }: Props) {
  const [value, setValue] = useState(current ?? '')
  const valid = looksLikeCode(value)
  const wrong = value.length === 8 && !valid

  return (
    <Sheet title="Got a festival code?" onClose={onClose}>
      <form
        className="pf-code-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSave(value)
        }}
      >
        <p className="pf-code-text">
          It's printed on your wristband. With it, your vote counts as a festival vote. Without it, you vote from home.
        </p>
        <label className="pf-code-field">
          <span className="pf-code-label">Wristband code</span>
          <input
            className="pf-code-input"
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase().replace(/\s/g, ''))}
            maxLength={8}
            placeholder="K7MXR2QP"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            aria-invalid={wrong}
            aria-describedby="pf-code-hint"
          />
          <small id="pf-code-hint" className={wrong ? 'err' : 'pf-code-hint'}>
            8 characters. No 0, O, 1, I or L.
          </small>
        </label>
        <button type="submit" className="pl-btn" disabled={!valid}>Save code</button>
        {current && (
          <button type="button" className="pl-btn pl-btn-ghost" onClick={() => onSave(null)}>
            Remove code (vote from home)
          </button>
        )}
      </form>
    </Sheet>
  )
}
