import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { WorkspaceProvider } from "./hooks/useEventWorkspace";
import { Layout } from "./components/common/Layout";
import { LandingPage } from "./pages/LandingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EventsPage } from "./pages/EventsPage";
import { GuestsPage } from "./pages/GuestsPage";
import { CsvImportPage } from "./pages/CsvImportPage";
import { TablesPage } from "./pages/TablesPage";
import { ConstraintsPage } from "./pages/ConstraintsPage";
import { SeatingChartPage } from "./pages/SeatingChartPage";
import { AssignmentEditPage } from "./pages/AssignmentEditPage";
import { ArrangementsPage } from "./pages/ArrangementsPage";
import { ExportPage } from "./pages/ExportPage";

export function AppRoutes() {
  return (
    <WorkspaceProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/guests" element={<GuestsPage />} />
          <Route path="/guests/import" element={<CsvImportPage />} />
          <Route path="/tables" element={<TablesPage />} />
          <Route path="/constraints" element={<ConstraintsPage />} />
          <Route path="/seating" element={<SeatingChartPage />} />
          <Route path="/seating/edit" element={<AssignmentEditPage />} />
          <Route path="/arrangements" element={<ArrangementsPage />} />
          <Route path="/export" element={<ExportPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </WorkspaceProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
