import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { queryDefaults } from './api/client'
import { SignInGate } from './auth/SignInGate'
import { ignoreStraySecondPresses } from './lib/secondPress'
import { routes } from './routes'
import './theme.css'

ignoreStraySecondPresses()

const queryClient = new QueryClient({ defaultOptions: queryDefaults })
const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SignInGate>
        <RouterProvider router={router} />
      </SignInGate>
    </QueryClientProvider>
  </StrictMode>,
)
