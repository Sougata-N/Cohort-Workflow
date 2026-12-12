import { useCallback, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'

/** Success confirmation. role=status so screen readers announce it; disappears after 3 seconds. */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? null : x)), 3000) }, [])
  const node = msg ? (
    <div role="status" className="fixed bottom-4 right-4 z-40 card !p-3 flex items-center gap-2 shadow-3 no-print"><CheckCircle2 size={16} className="text-success" aria-hidden />{msg}</div>
  ) : null
  return { toast, node }
}
