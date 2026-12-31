import { Link } from 'react-router'
import { Page } from './Page'

interface Props {
  title?: string
  message?: string
  to?: string
  back?: string
}

export function NotFound({
  title = 'Page not found',
  message = "There's nothing at this address.",
  to = '/',
  back = 'Go to the dashboard',
}: Props) {
  return (
    <Page title={title}>
      <div className="mt-24 text-center">
        <h1 className="text-title tracking-tight">{title}</h1>
        <p className="mt-2 mb-5 text-quiet">{message}</p>
        <Link to={to} className="font-semibold text-cerulean-deep hover:underline">
          {back}
        </Link>
      </div>
    </Page>
  )
}
