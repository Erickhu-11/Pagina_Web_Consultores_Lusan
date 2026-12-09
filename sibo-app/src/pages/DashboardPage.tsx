import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Card, PageHeader } from '@/components/ui';
import { RolNombre, type Accidente, type Empresa, type IndicadorPeriodo } from '@/types/domain';

export function DashboardPage() {
  const { usuario } = useAuth();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [accidentes, setAccidentes] = useState<Accidente[]>([]);
  const [indicadores, setIndicadores] = useState<IndicadorPeriodo[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [empresasRes, accidentesRes, indicadoresRes] = await Promise.all([
          api.get<Empresa[]>('/empresas'),
          api.get<Accidente[]>('/accidentes'),
          api.get<IndicadorPeriodo[]>('/reportes/indicadores/historico'),
        ]);
        setEmpresas(empresasRes.data);
        setAccidentes(accidentesRes.data);
        setIndicadores(indicadoresRes.data);
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  const abiertos = accidentes.filter((a) => a.estado !== 'CERRADO').length;
  const cerrados = accidentes.filter((a) => a.estado === 'CERRADO').length;
  const ultimoIndicador = indicadores[0];

  return (
    <div>
      <PageHeader
        title={`Bienvenido, ${usuario?.nombreCompleto ?? ''}`}
        subtitle="Panorama general del sistema de gestión de salud ocupacional."
      />

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando panorama...</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {usuario?.rol === RolNombre.ADMIN_LUSAN && (
            <MetricCard label="Empresas contratistas" value={empresas.length} />
          )}
          <MetricCard label="Accidentes en trámite" value={abiertos} tone="amber" />
          <MetricCard label="Accidentes cerrados" value={cerrados} tone="green" />
          <MetricCard
            label="Índice de frecuencia (último período)"
            value={ultimoIndicador ? ultimoIndicador.indiceFrecuencia.toFixed(1) : '—'}
          />
        </div>
      )}

      <Card className="mt-6 p-5">
        <h2 className="text-sm font-semibold text-slate-800 mb-2">Sobre SIBö</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          SIBö centraliza la gestión de salud ocupacional entre Consultores LUSAN y sus empresas
          contratistas: documentación legal con control de vigencia (M1), registro y seguimiento de
          accidentes laborales (M2), planes de emergencia versionados (M3), auditorías de campo con
          hallazgos y acciones correctivas (M4), indicadores de accidentabilidad (M5) y administración
          de usuarios con permisos delegados (M6).
        </p>
      </Card>
    </div>
  );
}

function MetricCard({ label, value, tone = 'slate' }: { label: string; value: string | number; tone?: 'slate' | 'green' | 'amber' }) {
  const tones: Record<string, string> = {
    slate: 'text-slate-900',
    green: 'text-emerald-600',
    amber: 'text-amber-600',
  };
  return (
    <Card className="p-5">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className={`text-3xl font-bold mt-2 ${tones[tone]}`}>{value}</p>
    </Card>
  );
}
