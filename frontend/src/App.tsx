import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { StudyProvider } from './context/StudyContext';
import { DashboardPage } from './pages/DashboardPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { NotesInputPage } from './pages/NotesInputPage';
import { PromptLabPage } from './pages/PromptLabPage';
import { StudyWorkspacePage } from './pages/StudyWorkspacePage';

export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/input" element={<NotesInputPage />} />
        <Route path="/study" element={<StudyWorkspacePage />} />
        <Route path="/prompt-lab" element={<PromptLabPage />} />
        <Route path="/evaluation" element={<EvaluationPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <StudyProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </StudyProvider>
  );
}

export default App;
