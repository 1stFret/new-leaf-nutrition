import type { ComponentType } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import Dashboard from './pages/Dashboard'
import ToolsPage from './pages/ToolsPage'
import SettingsPage from './pages/SettingsPage'
import ComingSoon from './pages/ComingSoon'
import CeuPage from './pages/CeuPage'
import OpportunitiesPage from './pages/OpportunitiesPage'
import IntakeTool from './tools/IntakeTool'
import TubeFeedTool from './tools/TubeFeedTool'
import TitrationTool from './tools/TitrationTool'
import RefeedingTool from './tools/RefeedingTool'
import IddsiTool from './tools/IddsiTool'
import SignInPage from './pages/SignInPage'
import NamePromptPage from './pages/NamePromptPage'
import RequestAccessPage from './pages/RequestAccessPage'
import RequestsPage from './pages/RequestsPage'
import { SettingsProvider } from './state/settings'
import { AuthProvider, useAuth } from './state/auth'
import { LeafMark } from './components/LeafMark'

const TOOL_COMPONENTS: Record<string, ComponentType> = {
  intake: IntakeTool,
  'tube-feed': TubeFeedTool,
  titration: TitrationTool,
  refeeding: RefeedingTool,
  iddsi: IddsiTool,
}

function ToolRoute() {
  const { toolId = '' } = useParams()
  const Tool = TOOL_COMPONENTS[toolId]
  if (!Tool) return <Navigate to="/tools" replace />
  // `key` remounts the tool when switching between tools, so no inputs carry over.
  return <Tool key={toolId} />
}

/** Everything except /signin needs a signed-in session. */
function RequireAuth() {
  const { status, profileStatus, displayName } = useAuth()
  if (status === 'loading' || (status === 'signedIn' && profileStatus === 'loading')) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <LeafMark className="h-14 w-14 animate-pulse" />
      </div>
    )
  }
  if (status === 'signedOut') return <Navigate to="/signin" replace />
  // First sign-in: ask for a first name once, before showing the app.
  if (profileStatus === 'ready' && displayName === null) return <NamePromptPage />
  return <Outlet />
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <BrowserRouter>
          <Routes>
            <Route path="signin" element={<SignInPage />} />
            <Route path="request-access" element={<RequestAccessPage />} />
            <Route element={<RequireAuth />}>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="tools" element={<ToolsPage />} />
                <Route path="tools/:toolId" element={<ToolRoute />} />
                <Route path="news" element={<ComingSoon section="news" />} />
                <Route path="ceu" element={<CeuPage />} />
                <Route path="ceu/opportunities" element={<OpportunitiesPage />} />
                <Route path="contacts" element={<ComingSoon section="contacts" />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="requests" element={<RequestsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </SettingsProvider>
    </AuthProvider>
  )
}
