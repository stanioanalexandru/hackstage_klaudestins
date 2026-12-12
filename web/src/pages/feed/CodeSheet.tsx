import { useState } from 'react'
import { looksLikeCode } from './api'

interface Props {
  current: string | null
  onSave: (code: string | null) => void
  onClose: () => void
}

// „Ai cod de festival?”: codul de pe brățară face votul să conteze ca vot de festival.
export default function CodeSheet({ current, onSave, onClose }: Props) {
  const [value, setValue] = useState(current ?? '')
  const valid = looksLikeCode(value)

  return (
    <div className="pf-sheet-backdrop" onClick={onClose}>
      <form
        className="pf-sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSave(value)
        }}
      >
        <span className="pf-sheet-grip" />
        <h2>Ai cod de festival?</h2>
        <p>Codul de pe brățară face ca votul tău să conteze ca vot de festival. Fără cod votezi de acasă.</p>
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase().replace(/\s/g, ''))}
          maxLength={8}
          placeholder="ex. K7MXR2QP"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
        />
        {value.length === 8 && !valid && <p className="pf-error">Codul are 8 caractere, fără 0, O, 1, I sau L.</p>}
        <button type="submit" className="pl-btn" disabled={!valid}>Salvează codul</button>
        {current && (
          <button type="button" className="pf-link" onClick={() => onSave(null)}>
            Șterge codul (votez de acasă)
          </button>
        )}
      </form>
    </div>
  )
}
