import { messageOf } from '../api/client'
import { Button } from './Button'

interface Props {
  error: unknown
  retry: () => void
}

export function LoadError({ error, retry }: Props) {
  return (
    <div role="alert" className="mx-auto mt-24 max-w-md text-center">
      <h1 className="text-large">This page didn't load</h1>
      <p className="mt-2 mb-5 text-quiet">{messageOf(error)}</p>
      <Button look="main" onClick={retry}>
        Try again
      </Button>
    </div>
  )
}
