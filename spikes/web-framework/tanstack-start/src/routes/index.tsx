import { createFileRoute, redirect } from '@tanstack/react-router'
import { DEFAULT_LANG } from '@spike/shared'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: '/$lang/explore', params: { lang: DEFAULT_LANG } })
  },
})
