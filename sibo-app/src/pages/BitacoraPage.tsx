import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Card, EmptyState, PageHeader, Table } from '@/components/ui';
import type { BitacoraEvento } from '@/types/domain';

export function BitacoraPage() {
  const [eventos, setEventos] = useState<BitacoraEvento[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await api.get<BitacoraEvento[]>('/bitacora');
      setEventos(data);
      setCargando(false);
    })();
  }, []);

  return (
    <div>
      <PageHeader title="Bitácora de Auditoría" subtitle="Registro inmutable de eventos del sistema (solo lectura)." />
      <Card>
        {cargando ? (
          <p className="p-6 text-sm text-slate-500">Cargando...</p>
        ) : eventos.length === 0 ? (
          <EmptyState message="No hay eventos registrados." />
        ) : (
          <Table>
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Entidad</th>
                <th className="px-4 py-3">Descripción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eventos.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{new Date(ev.createdAt).toLocaleString('es-CR')}</td>
                  <td className="px-4 py-3 text-slate-700">{ev.accion}</td>
                  <td className="px-4 py-3 text-slate-600">{ev.entidad}</td>
                  <td className="px-4 py-3 text-slate-600">{ev.descripcion}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
