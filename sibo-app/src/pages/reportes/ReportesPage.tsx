import { useEffect, useState, type FormEvent } from 'react';
import { api, extraerMensajeError } from '@/lib/api';
import { useAuth } from '@/auth/AuthContext';
import { Button, Card, EmptyState, ErrorBanner, Field, PageHeader, Table, inputClass } from '@/components/ui';
import { RolNombre, type IndicadorPeriodo } from '@/types/domain';

const MES_ACTUAL = new Date();

export function ReportesPage() {
  const { usuario } = useAuth();
  const [historico, setHistorico] = useState<IndicadorPeriodo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [form, setForm] = useState({
    anio: MES_ACTUAL.getFullYear(),
    mes: MES_ACTUAL.getMonth() + 1,
    totalHorasHombreTrabajadas: 0,
  });

  const cargar = async () => {
    setCargando(true);
    const { data } = await api.get<IndicadorPeriodo[]>('/reportes/indicadores/historico');
    setHistorico(data);
    setCargando(false);
  };

  useEffect(() => {
    void cargar();
  }, []);

  const registrarHoras = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api.post('/reportes/horas-hombre', form);
      await cargar();
    } catch (err) {
      setError(extraerMensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Reportes e Indicadores de Accidentabilidad"
        subtitle="Módulo M5 — índices de frecuencia y gravedad (fórmulas OIT) y cumplimiento documental."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-800 mb-3">Histórico por período</h2>
          {error && <ErrorBanner message={error} />}
          {cargando ? (
            <p className="text-sm text-slate-500">Cargando...</p>
          ) : historico.length === 0 ? (
            <EmptyState message="Aún no hay indicadores calculados. Registre las horas-hombre del período." />
          ) : (
            <Table>
              <thead className="text-left text-xs text-slate-500 uppercase">
                <tr>
                  <th className="py-2">Período</th>
                  <th className="py-2">Accidentes</th>
                  <th className="py-2">Índice frecuencia</th>
                  <th className="py-2">Índice gravedad</th>
                  <th className="py-2">% Cumplimiento doc.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historico.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 font-medium text-slate-800">{i.mes}/{i.anio}</td>
                    <td className="py-2 text-slate-600">{i.totalAccidentes}</td>
                    <td className="py-2 text-slate-600">{i.indiceFrecuencia.toFixed(2)}</td>
                    <td className="py-2 text-slate-600">{i.indiceGravedad.toFixed(2)}</td>
                    <td className="py-2 text-slate-600">{i.porcentajeCumplimientoDocumental.toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {usuario?.rol !== RolNombre.ADMIN_LUSAN && (
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-3">Registrar horas-hombre del período</h2>
            <form onSubmit={registrarHoras} className="space-y-3">
              <Field label="Año">
                <input
                  type="number"
                  className={inputClass}
                  value={form.anio}
                  onChange={(e) => setForm({ ...form, anio: Number(e.target.value) })}
                />
              </Field>
              <Field label="Mes">
                <input
                  type="number"
                  min={1}
                  max={12}
                  className={inputClass}
                  value={form.mes}
                  onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}
                />
              </Field>
              <Field label="Total de horas-hombre trabajadas">
                <input
                  type="number"
                  min={0}
                  className={inputClass}
                  value={form.totalHorasHombreTrabajadas}
                  onChange={(e) => setForm({ ...form, totalHorasHombreTrabajadas: Number(e.target.value) })}
                />
              </Field>
              <Button type="submit" className="w-full" disabled={enviando}>
                {enviando ? 'Calculando...' : 'Registrar y calcular'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
