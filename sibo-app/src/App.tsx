import { Route, Routes } from 'react-router-dom';
import { RequireAuth } from '@/auth/RequireAuth';
import { AppLayout } from '@/layout/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EmpresasListPage } from '@/pages/empresas/EmpresasListPage';
import { EmpresaDetailPage } from '@/pages/empresas/EmpresaDetailPage';
import { AccidentesListPage } from '@/pages/accidentes/AccidentesListPage';
import { AccidenteDetailPage } from '@/pages/accidentes/AccidenteDetailPage';
import { PlanesListPage } from '@/pages/planes/PlanesListPage';
import { AuditoriasListPage } from '@/pages/auditorias/AuditoriasListPage';
import { ReportesPage } from '@/pages/reportes/ReportesPage';
import { UsuariosPage } from '@/pages/usuarios/UsuariosPage';
import { BitacoraPage } from '@/pages/BitacoraPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/empresas" element={<EmpresasListPage />} />
        <Route path="/empresas/:id" element={<EmpresaDetailPage />} />
        <Route path="/accidentes" element={<AccidentesListPage />} />
        <Route path="/accidentes/:id" element={<AccidenteDetailPage />} />
        <Route path="/planes-emergencia" element={<PlanesListPage />} />
        <Route path="/auditorias" element={<AuditoriasListPage />} />
        <Route path="/reportes" element={<ReportesPage />} />
        <Route path="/usuarios" element={<UsuariosPage />} />
        <Route path="/bitacora" element={<BitacoraPage />} />
      </Route>
    </Routes>
  );
}
