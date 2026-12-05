import type { ComponentType } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import Dashboard from './pages/Dashboard'
import ToolsPage from './pages/ToolsPage'
import SettingsPage from './pages/SettingsPage'
import ComingSoon from './pages/ComingSoon'
import IntakeTool from './tools/IntakeTool'
import TubeFeedTool from './tools/TubeFeedTool'
import TitrationTool from './tools/TitrationTool'
import RefeedingTool from './tools/RefeedingTool'
import IddsiTool from './tools/IddsiTool'
import { SettingsProvider } from './state/settings'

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

export default function App() {
  return (
    <SettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="tools" element={<ToolsPage />} />
            <Route path="tools/:toolId" element={<ToolRoute />} />
            <Route path="news" element={<ComingSoon section="news" />} />
            <Route path="ceu" element={<ComingSoon section="ceu" />} />
            <Route path="contacts" element={<ComingSoon section="contacts" />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SettingsProvider>
  )
}
