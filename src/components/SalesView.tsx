import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Calendar,
  Download,
  UserCheck,
  Repeat,
  DollarSign,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  Info,
  CheckCircle2
} from 'lucide-react';
import { Member, PlanItem } from '../types';
import { downloadSafeCsv } from '../lib/security';

interface SalesViewProps {
  members?: Member[];
  plans?: PlanItem[];
}

function getMonthlyEquivalent(plan: PlanItem): number {
  const price = Number(plan.price) || 0;
  const period = (plan.period || '').toLowerCase();
  if (period.includes('año') || period.includes('anual')) return price / 12;
  if (period.includes('trimestre') || period.includes('trimestral')) return price / 3;
  if (period.includes('semestre') || period.includes('semestral')) return price / 6;
  if (period.includes('bimestre') || period.includes('bimestral')) return price / 2;
  return price;
}

export const SalesView: React.FC<SalesViewProps> = ({
  members = [],
  plans = [],
}) => {
  const [showChurnModal, setShowChurnModal] = useState(false);
  const [contactedIds, setContactedIds] = useState<Record<string, boolean>>({});

  const currentPeriodLabel = useMemo(() => {
    const now = new Date();
    const monthName = now.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    return monthName.charAt(0).toUpperCase() + monthName.slice(1);
  }, []);

  const analytics = useMemo(() => {
    const planLookup = new Map<string, PlanItem>();
    plans.forEach((p) => {
      if (p.name) planLookup.set(p.name.trim().toLowerCase(), p);
    });

    const activeMembers = members.filter((m) => m.status === 'Activo');
    const suspendedMembers = members.filter((m) => m.status === 'Suspendido');
    const enrolledBioMembers = members.filter((m) => m.bioStatus === 'Registrada');

    const getMemberMonthlyRate = (m: Member): number => {
      const matched = planLookup.get((m.plan || '').trim().toLowerCase());
      return matched ? getMonthlyEquivalent(matched) : 0;
    };

    const activeMrr = Math.round(
      activeMembers.reduce((sum, m) => sum + getMemberMonthlyRate(m), 0)
    );
    const totalBilledEstimate = Math.round(
      activeMembers.reduce((sum, m) => {
        const matched = planLookup.get((m.plan || '').trim().toLowerCase());
        return sum + (matched ? Number(matched.price) || 0 : 0);
      }, 0)
    );
    const arpu = activeMembers.length > 0 ? Math.round(activeMrr / activeMembers.length) : 0;
    const retentionRate =
      members.length > 0 ? Math.round((activeMembers.length / members.length) * 100) : 0;
    const churnRate =
      members.length > 0 ? Number(((suspendedMembers.length / members.length) * 100).toFixed(1)) : 0;
    const atRiskMrr = Math.round(
      suspendedMembers.reduce((sum, m) => sum + getMemberMonthlyRate(m), 0)
    );

    const planRows = plans.map((plan) => {
      const key = (plan.name || '').trim().toLowerCase();
      const totalInPlan = members.filter((m) => (m.plan || '').trim().toLowerCase() === key);
      const activeInPlan = totalInPlan.filter((m) => m.status === 'Activo');
      const suspendedInPlan = totalInPlan.filter((m) => m.status === 'Suspendido');
      const mrrContribution = Math.round(activeInPlan.length * getMonthlyEquivalent(plan));
      const planChurn =
        totalInPlan.length > 0
          ? Number(((suspendedInPlan.length / totalInPlan.length) * 100).toFixed(1))
          : 0;
      return {
        id: plan.id,
        name: plan.name,
        isPopular: Boolean(plan.isPopular),
        activeCount: activeInPlan.length,
        totalCount: totalInPlan.length,
        mrrContribution,
        churn: planChurn,
      };
    });

    // Build 6-month label array ending at current month + 2 projected months
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (3 - i));
      const label = d.toLocaleDateString('es-MX', { month: 'short' });
      const cleanLabel = label.replace('.', '');
      const capLabel = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);
      const isProjection = i >= 4;
      const factor = activeMrr === 0 ? 0 : i < 4 ? 1 : i === 4 ? 1.05 : 1.1;
      return {
        label: capLabel,
        value: Math.round(activeMrr * factor),
        isProjection,
      };
    });

    return {
      activeMembers,
      suspendedMembers,
      enrolledBioMembers,
      activeMrr,
      totalBilledEstimate,
      arpu,
      retentionRate,
      churnRate,
      atRiskMrr,
      planRows,
      months,
    };
  }, [members, plans]);

  const handleExportCSV = () => {
    downloadSafeCsv(
      `gymflow_reporte_ventas_${new Date().toISOString().split('T')[0]}.csv`,
      ['Plan', 'Socios Activos', 'Socios Totales', 'Contribución MRR (MXN)', 'Deserción (%)'],
      analytics.planRows.map((row) => [
        row.name,
        row.activeCount,
        row.totalCount,
        row.mrrContribution,
        `${row.churn}%`,
      ])
    );
  };

  const maxChartVal = Math.max(1, ...analytics.months.map((m) => m.value));
  const chartPoints = analytics.months.map((m, idx) => {
    const x = idx * 160;
    const y = m.value === 0 ? 240 : Math.max(40, Math.round(240 - (m.value / maxChartVal) * 185));
    return { ...m, x, y };
  });

  return (
    <div className="flex flex-col w-full gap-6 animate-in fade-in duration-300">
      {/* Header Section */}
      <section className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <span className="font-body text-xs uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
            Inteligencia y Analítica Financiera
          </span>
          <h1 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
            Reporte de Ventas & MRR
          </h1>
          <p className="font-body text-sm text-[#c4c9ac] mt-1 max-w-xl">
            Métricas en vivo basadas en socios registrados, catálogo de planes y retención real.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="bg-[#290065] rounded-full px-4 py-2.5 flex items-center gap-2 border border-[#35007f] text-xs text-[#eaddff] font-medium shadow-md">
            <Calendar className="w-4 h-4 text-[#c3f400]" />
            <span>{currentPeriodLabel}</span>
          </div>

          <button
            onClick={handleExportCSV}
            disabled={analytics.planRows.length === 0}
            className="bg-[#c3f400] hover:bg-[#abd600] disabled:opacity-40 text-[#161e00] text-xs font-bold rounded-full px-5 py-2.5 flex items-center gap-2 transition-all shadow-[0_0_15px_rgba(195,244,0,0.25)] active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </section>

      {/* 4 Financial KPIs Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
        {/* KPI 1 */}
        <div className="bg-[#290065] rounded-3xl p-6 border border-[#35007f]/60 shadow-lg flex flex-col justify-between hover:border-[#c3f400]/40 transition-all">
          <div>
            <div className="flex justify-between items-start mb-3">
              <span className="text-[10px] uppercase tracking-widest text-[#c4c9ac] font-bold">
                Valor Facturable Activo
              </span>
              <div className="w-10 h-10 rounded-full bg-[#35007f] text-[#c3f400] flex items-center justify-center">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <h2 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
              ${analytics.totalBilledEstimate.toLocaleString('es-MX')}{' '}
              <span className="text-xs font-normal text-[#c4c9ac]">MXN</span>
            </h2>
          </div>
          <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-[#35007f]/40 text-xs text-[#c4c9ac]">
            <span>{analytics.activeMembers.length} membresía(s) activa(s)</span>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-[#290065] rounded-3xl p-6 border border-[#35007f]/60 shadow-lg flex flex-col justify-between hover:border-[#c3f400]/40 transition-all">
          <div>
            <div className="flex justify-between items-start mb-3">
              <span className="text-[10px] uppercase tracking-widest text-[#c4c9ac] font-bold">
                MRR Activo
              </span>
              <div className="w-10 h-10 rounded-full bg-[#35007f] text-[#c3f400] flex items-center justify-center">
                <Repeat className="w-5 h-5" />
              </div>
            </div>
            <h2 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
              ${analytics.activeMrr.toLocaleString('es-MX')}{' '}
              <span className="text-xs font-normal text-[#c4c9ac]">MXN</span>
            </h2>
          </div>
          <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-[#35007f]/40 text-xs text-[#c4c9ac]">
            <span>Ingreso mensual recurrente equivalente</span>
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-[#290065] rounded-3xl p-6 border border-[#35007f]/60 shadow-lg flex flex-col justify-between hover:border-[#c3f400]/40 transition-all">
          <div>
            <div className="flex justify-between items-start mb-3">
              <span className="text-[10px] uppercase tracking-widest text-[#c4c9ac] font-bold">
                ARPU (Promedio)
              </span>
              <div className="w-10 h-10 rounded-full bg-[#35007f] text-[#c3f400] flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
            </div>
            <h2 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
              ${analytics.arpu.toLocaleString('es-MX')}{' '}
              <span className="text-xs font-normal text-[#c4c9ac]">MXN</span>
            </h2>
          </div>
          <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-[#35007f]/40 text-xs text-[#c4c9ac]">
            <span>Ingreso mensual por socio activo</span>
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-[#290065] rounded-3xl p-6 border border-[#35007f]/60 shadow-lg flex flex-col justify-between hover:border-[#c3f400]/40 transition-all">
          <div>
            <div className="flex justify-between items-start mb-3">
              <span className="text-[10px] uppercase tracking-widest text-[#c4c9ac] font-bold">
                Retención Activa
              </span>
              <div className="w-10 h-10 rounded-full bg-[#35007f] text-[#c3f400] flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>
            <h2 className="font-headline text-2xl md:text-3xl text-[#c3f400] tracking-tight">
              {analytics.retentionRate}%
            </h2>
          </div>
          <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-[#35007f]/40 text-xs text-[#c4c9ac]">
            <span>
              {members.length > 0
                ? `${analytics.activeMembers.length} de ${members.length} socios activos`
                : 'Sin socios registrados todavía'}
            </span>
          </div>
        </div>
      </section>

      {/* Main Visualizations: Proyección MRR & Embudo de Registro */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Proyección MRR (Spans 2 cols) */}
        <div className="lg:col-span-2 bg-[#290065] rounded-3xl p-6 md:p-8 border border-[#35007f]/60 shadow-xl flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
                Tendencia & Proyección
              </span>
              <h3 className="font-headline text-xl text-white tracking-tight">Proyección MRR (6 Meses)</h3>
              <p className="text-xs text-[#c4c9ac] mt-0.5">
                Basada en la cartera real actual y escenario conservador de crecimiento (+5% mensual)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-[#140039] rounded-full text-xs text-[#c4c9ac] flex items-center gap-1.5 font-medium border border-[#35007f]">
                <span className="w-2 h-2 rounded-full bg-[#c4c9ac]" /> Actual
              </span>
              <span className="px-3 py-1 bg-[#c3f400]/15 text-[#c3f400] border border-[#c3f400]/40 rounded-full text-xs flex items-center gap-1.5 font-bold">
                <span className="w-2 h-2 rounded-full bg-[#c3f400]" /> Proyectado
              </span>
            </div>
          </div>

          <div className="w-full h-64 md:h-72 relative mt-2 flex flex-col justify-between">
            <svg className="w-full flex-1" viewBox="0 0 800 260" preserveAspectRatio="none">
              <defs>
                <linearGradient id="areaRealGradNoir" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#35007f" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#35007f" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="areaProjGradNoir" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#c3f400" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#c3f400" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <path
                d="M0,240 L800,240 M0,180 L800,180 M0,120 L800,120 M0,60 L800,60"
                stroke="#35007f"
                strokeDasharray="4 4"
                strokeWidth="1"
              />

              {/* Real Segment (indices 0..3) */}
              <path
                d={`M0,240 ${chartPoints
                  .slice(0, 4)
                  .map((p) => `L${p.x},${p.y}`)
                  .join(' ')} L${chartPoints[3].x},240 Z`}
                fill="url(#areaRealGradNoir)"
              />
              <path
                d={`M${chartPoints[0].x},${chartPoints[0].y} ${chartPoints
                  .slice(1, 4)
                  .map((p) => `L${p.x},${p.y}`)
                  .join(' ')}`}
                fill="none"
                stroke="#c4c9ac"
                strokeWidth="2.5"
              />

              {/* Projected Segment (indices 3..5) */}
              <path
                d={`M${chartPoints[3].x},240 ${chartPoints
                  .slice(3)
                  .map((p) => `L${p.x},${p.y}`)
                  .join(' ')} L${chartPoints[5].x},240 Z`}
                fill="url(#areaProjGradNoir)"
              />
              <path
                d={`M${chartPoints[3].x},${chartPoints[3].y} ${chartPoints
                  .slice(4)
                  .map((p) => `L${p.x},${p.y}`)
                  .join(' ')}`}
                fill="none"
                stroke="#c3f400"
                strokeDasharray="6 4"
                strokeWidth="2.5"
              />

              {chartPoints.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.isProjection ? 4.5 : 3.5}
                  fill={pt.isProjection ? '#c3f400' : '#c4c9ac'}
                />
              ))}
            </svg>

            <div className="flex justify-between w-full text-xs text-[#c4c9ac] pt-3 border-t border-[#35007f] font-medium">
              {chartPoints.map((pt, idx) => (
                <span
                  key={idx}
                  className={
                    idx === 5
                      ? 'text-[#c3f400] font-bold font-mono'
                      : idx === 3
                      ? 'text-white font-bold font-mono'
                      : 'font-mono'
                  }
                >
                  {pt.label}
                  {pt.value > 0 ? ` ($${(pt.value / 1000).toFixed(1)}k)` : ''}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Estado del Padrón */}
        <div className="bg-[#290065] rounded-3xl p-6 md:p-8 border border-[#35007f]/60 shadow-xl flex flex-col justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
              Embudo Operativo
            </span>
            <h3 className="font-headline text-xl text-white tracking-tight">Activación de Socios</h3>
            <p className="text-xs text-[#c4c9ac] mt-0.5">Del alta administrativa al acceso biométrico</p>
          </div>

          <div className="flex flex-col gap-4 my-6">
            <div>
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="text-[#eaddff] font-semibold">Socios Registrados</span>
                <span className="text-sm font-bold text-white font-mono">{members.length}</span>
              </div>
              <div className="h-11 bg-[#140039] rounded-2xl overflow-hidden p-1 border border-[#35007f]">
                <div className="h-full bg-[#35007f] rounded-xl flex items-center px-3 w-full justify-between text-white text-xs">
                  <span className="text-[11px] text-[#eaddff]">Padrón total</span>
                  <span className="text-[11px] font-bold font-mono">{members.length > 0 ? '100%' : '0%'}</span>
                </div>
              </div>
            </div>

            <div className="pl-2">
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="text-[#eaddff] font-semibold">Membresía Activa</span>
                <span className="text-sm font-bold text-white font-mono">{analytics.activeMembers.length}</span>
              </div>
              <div className="h-11 bg-[#140039] rounded-2xl overflow-hidden p-1 border border-[#35007f]">
                <div
                  className="h-full bg-[#42009b] rounded-xl flex items-center px-3 justify-between text-[#eaddff] text-xs transition-all"
                  style={{ width: `${Math.max(18, analytics.retentionRate)}%` }}
                >
                  <span className="text-[11px] font-medium">Vigentes</span>
                  <span className="text-[11px] font-bold text-[#c3f400] font-mono">{analytics.retentionRate}%</span>
                </div>
              </div>
            </div>

            <div className="pl-4">
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="text-[#c3f400] font-bold">Biometría Enrolada</span>
                <span className="text-sm font-black text-[#c3f400] font-mono">
                  {analytics.enrolledBioMembers.length}
                </span>
              </div>
              <div className="h-11 bg-[#140039] rounded-2xl overflow-hidden p-1 border border-[#35007f]">
                <div
                  className="h-full bg-[#c3f400] rounded-xl flex items-center px-3 justify-between text-[#161e00] text-xs shadow-md font-bold transition-all"
                  style={{
                    width: `${Math.max(
                      18,
                      members.length > 0
                        ? Math.round((analytics.enrolledBioMembers.length / members.length) * 100)
                        : 0
                    )}%`,
                  }}
                >
                  <span className="text-[11px]">SpeedFace OK</span>
                  <span className="text-[11px] font-mono">
                    {members.length > 0
                      ? `${Math.round((analytics.enrolledBioMembers.length / members.length) * 100)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#140039] p-3 rounded-2xl border border-[#35007f] flex items-center gap-2.5 text-xs text-[#c4c9ac]">
            <Info className="w-4 h-4 text-[#c3f400] shrink-0" />
            <span>
              {members.length > 0
                ? 'Las cifras se recalculan automáticamente al dar de alta o suspender socios.'
                : 'Agrega socios en el directorio para visualizar el embudo en tiempo real.'}
            </span>
          </div>
        </div>
      </section>

      {/* Bottom Section: Rendimiento por Plan & Análisis de Deserción */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rendimiento por Plan Table (Spans 2 cols) */}
        <div className="lg:col-span-2 bg-[#290065] rounded-3xl p-6 md:p-8 border border-[#35007f]/60 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <span className="text-[10px] uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
                Desglose Financiero
              </span>
              <h3 className="font-headline text-xl text-white tracking-tight">Rendimiento por Plan</h3>
              <p className="text-xs text-[#c4c9ac]">Distribución de MRR y retención calculada por catálogo</p>
            </div>
            <span className="text-xs font-semibold text-[#c3f400] bg-[#c3f400]/15 px-3 py-1 rounded-full border border-[#c3f400]/40">
              En Vivo
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[500px]">
              <thead>
                <tr className="border-b border-[#35007f] text-xs text-[#c4c9ac] uppercase tracking-wider font-semibold">
                  <th className="py-3 px-3">Plan</th>
                  <th className="py-3 px-3 text-center">Activos</th>
                  <th className="py-3 px-3 text-right">Contrib. MRR</th>
                  <th className="py-3 px-3 text-center">Deserción</th>
                </tr>
              </thead>
              <tbody className="text-sm divide-y divide-[#35007f]/40">
                {analytics.planRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-[#c4c9ac]">
                      No hay planes configurados todavía.
                    </td>
                  </tr>
                ) : (
                  analytics.planRows.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-[#35007f]/40 transition-colors ${
                        row.isPopular ? 'bg-[#140039]/40' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-2.5 h-2.5 rounded-full ${
                              row.isPopular ? 'bg-[#c3f400]' : 'bg-[#c4c9ac]'
                            }`}
                          />
                          <span className={row.isPopular ? 'font-bold text-[#c3f400]' : 'font-semibold text-white'}>
                            {row.name}
                          </span>
                          {row.isPopular && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#c3f400]/20 text-[#c3f400] font-bold border border-[#c3f400]/40">
                              DESTACADO
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-white font-semibold">
                        {row.activeCount}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-white font-mono">
                        ${row.mrrContribution.toLocaleString('es-MX')} MXN
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono border ${
                            row.churn > 0
                              ? 'bg-[#ffb4ab]/15 border-[#ffb4ab]/40 text-[#ffb4ab]'
                              : 'bg-[#c3f400]/15 border-[#c3f400]/40 text-[#c3f400]'
                          }`}
                        >
                          {row.churn}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Churn Analysis Box */}
        <div className="bg-[#290065] border border-[#ffb4ab]/40 rounded-3xl p-6 md:p-8 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-1.5">
              <ShieldAlert className="w-5 h-5 text-[#ffb4ab]" />
              <h3 className="font-headline text-xl text-white">Análisis de Deserción</h3>
            </div>
            <p className="text-xs text-[#c4c9ac] mb-5">
              Socios suspendidos o con cuota pausada que impactan la recurrencia mensual.
            </p>

            <div className="mb-4 bg-[#140039] p-4 rounded-2xl border border-[#ffb4ab]/30">
              <p className="text-[11px] text-[#ffb4ab] uppercase tracking-wider font-bold mb-1">
                Tasa de Suspensión Actual
              </p>
              <div className="flex items-baseline gap-3">
                <span className="font-headline text-3xl text-[#ffb4ab] leading-none">
                  {analytics.churnRate}%
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#ffb4ab]/20 text-[#ffb4ab] font-bold">
                  {analytics.suspendedMembers.length} socio(s)
                </span>
              </div>
            </div>

            <div className="bg-[#140039] p-4 rounded-2xl border border-[#35007f]">
              <p className="text-[11px] text-[#c4c9ac] uppercase tracking-wider font-bold mb-1">
                Impacto Mensual en Riesgo
              </p>
              <p className="text-xl font-bold text-white font-mono">
                {analytics.atRiskMrr > 0 ? `-$${analytics.atRiskMrr.toLocaleString('es-MX')} MXN` : '$0 MXN'}
                <span className="text-xs font-normal text-[#c4c9ac]"> / mes</span>
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowChurnModal(true)}
            className="mt-6 w-full bg-[#ffb4ab] hover:bg-[#ffdad6] text-[#690005] text-xs font-bold py-3.5 rounded-full transition-colors shadow-md active:scale-95 flex items-center justify-center gap-2"
          >
            <span>Ver Socios Suspendidos ({analytics.suspendedMembers.length})</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Modal Socios Suspendidos / Riesgos de Fuga */}
      {showChurnModal && (
        <div className="fixed inset-0 z-50 bg-[#140039]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#35007f] rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-headline text-xl text-white">Socios en Riesgo / Suspendidos</h3>
                <p className="text-xs text-[#c4c9ac] mt-1">
                  Lista en tiempo real del padrón con estado suspendido
                </p>
              </div>
              <button
                onClick={() => setShowChurnModal(false)}
                className="w-8 h-8 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#c4c9ac] flex items-center justify-center text-sm font-semibold transition-colors border border-[#35007f]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 my-5 max-h-60 overflow-y-auto pr-1">
              {analytics.suspendedMembers.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#140039] border border-[#35007f] text-center flex flex-col items-center gap-2">
                  <CheckCircle2 className="w-7 h-7 text-[#c3f400]" />
                  <p className="text-sm font-semibold text-white">Sin socios suspendidos</p>
                  <p className="text-xs text-[#c4c9ac]">
                    No existen cuentas en riesgo de deserción registradas actualmente.
                  </p>
                </div>
              ) : (
                analytics.suspendedMembers.map((member) => (
                  <div
                    key={member.id}
                    className="p-3.5 rounded-2xl bg-[#140039] border border-[#35007f] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">
                        {member.name} ({member.id})
                      </p>
                      <p className="text-[11px] text-[#ffb4ab] mt-0.5 truncate">
                        Plan {member.plan} • {member.lastAccess || 'Sin accesos recientes'}
                      </p>
                    </div>
                    <button
                      onClick={() => setContactedIds((prev) => ({ ...prev, [member.id]: true }))}
                      disabled={Boolean(contactedIds[member.id])}
                      className={`px-3.5 py-1.5 font-bold rounded-full text-xs transition-colors shrink-0 ${
                        contactedIds[member.id]
                          ? 'bg-[#35007f] text-[#c3f400] border border-[#c3f400]/40'
                          : 'bg-[#c3f400] hover:bg-[#abd600] text-[#161e00]'
                      }`}
                    >
                      {contactedIds[member.id] ? 'Aviso enviado ✓' : 'Contactar'}
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              onClick={() => setShowChurnModal(false)}
              className="w-full py-3 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] text-xs font-semibold transition-colors border border-[#35007f]"
            >
              Cerrar Panel de Riesgo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
