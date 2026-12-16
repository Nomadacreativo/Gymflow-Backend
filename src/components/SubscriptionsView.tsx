import React, { useState } from 'react';
import { 
  CreditCard, 
  CheckCircle2, 
  XCircle, 
  Edit, 
  Plus, 
  TrendingUp, 
  Star,
  Lock
} from 'lucide-react';
import { Member, PlanItem } from '../types';
import { clampText, generateSecureId } from '../lib/security';

interface SubscriptionsViewProps {
  plans: PlanItem[];
  members?: Member[];
  onUpdatePlan: (updatedPlan: PlanItem) => void;
  onAddNewPlan: (newPlan: PlanItem) => void;
  readOnly?: boolean;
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

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  plans,
  members = [],
  onUpdatePlan,
  onAddNewPlan,
  readOnly = false,
}) => {
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);
  const [showNewPlanModal, setShowNewPlanModal] = useState(false);

  // New plan state
  const [newName, setNewName] = useState('');
  const [newTag, setNewTag] = useState('ESPECIAL');
  const [newPrice, setNewPrice] = useState('1499');
  const [newPeriod, setNewPeriod] = useState('/bimestre');
  const [newBenefits, setNewBenefits] = useState('Acceso 24/7,Sauna y Vestidores,1 Clase de Prueba');

  const handleSaveNewPlan = () => {
    const cleanName = clampText(newName, 100);
    if (!cleanName) return;
    const parsedPrice = Math.max(0, Math.min(1000000, parseFloat(newPrice) || 0));
    const plan: PlanItem = {
      id: generateSecureId('plan-', 4),
      name: cleanName,
      tag: clampText(newTag || 'ESPECIAL', 50),
      price: parsedPrice,
      period: clampText(newPeriod || '/mes', 50),
      intervalDescription: 'Facturación periódica configurada',
      benefits: newBenefits.split(',').map(s => clampText(s, 200)).filter(Boolean).slice(0, 30),
      excludedBenefits: ['Entrenador personal dedicado'],
      activeMembers: 0
    };
    onAddNewPlan(plan);
    setShowNewPlanModal(false);
    setNewName('');
  };

  const handleSaveEdit = () => {
    if (editingPlan) {
      const sanitizedPlan: PlanItem = {
        ...editingPlan,
        price: Math.max(0, Math.min(1000000, Number(editingPlan.price) || 0)),
        tag: clampText(editingPlan.tag || '', 50),
      };
      onUpdatePlan(sanitizedPlan);
      setEditingPlan(null);
    }
  };

  // Real-time plan membership counts & MRR computed from live members + plans
  const activeMembersList = members.filter((m) => m.status === 'Activo');
  const planMetrics = plans.map((plan) => {
    const planKey = (plan.name || '').trim().toLowerCase();
    const matchedActive = activeMembersList.filter(
      (m) => (m.plan || '').trim().toLowerCase() === planKey
    ).length;
    const count = members.length > 0 ? matchedActive : plan.activeMembers || 0;
    const monthlyMrr = Math.round(count * getMonthlyEquivalent(plan));
    return { plan, count, monthlyMrr };
  });
  const totalMrr = planMetrics.reduce((sum, item) => sum + item.monthlyMrr, 0);
  const totalActiveInPlans = planMetrics.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="flex flex-col w-full gap-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <span className="font-body text-xs uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
            Estrategia Comercial y Membresías
          </span>
          <h1 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
            {readOnly ? 'Membresías y Suscripciones Activas' : 'Gestión de Suscripciones & Planes'}
          </h1>
          <p className="font-body text-sm text-[#c4c9ac] mt-1 max-w-2xl">
            {readOnly
              ? 'Consulta en modo lectura los planes y membresías vigentes del gimnasio.'
              : 'Configura la oferta de valor del gimnasio. Administra tarifas, duraciones y beneficios para maximizar el MRR.'}
          </p>
        </div>

        {readOnly ? (
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#290065] border border-[#35007f] text-xs font-semibold text-[#c4c9ac] self-start sm:self-auto">
            <Lock className="w-3.5 h-3.5 text-[#00E5FF]" />
            <span>Vista de Solo Lectura</span>
          </div>
        ) : (
          <button
            onClick={() => setShowNewPlanModal(true)}
            className="bg-[#c3f400] hover:bg-[#abd600] text-[#161e00] text-xs font-bold px-5 py-3 rounded-full shadow-[0_0_15px_rgba(195,244,0,0.25)] active:scale-95 transition-all flex items-center gap-2 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Plan</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-12 gap-6 w-full items-start">
        {/* Planes Catalog */}
        <div className={`col-span-12 ${readOnly ? '' : 'xl:col-span-8'} flex flex-col gap-5`}>
          <div className="flex justify-between items-center bg-[#290065] px-5 py-3 rounded-2xl border border-[#35007f]/60 shadow-md">
            <h2 className="text-xs uppercase tracking-wider text-[#c4c9ac] font-bold flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#c3f400]" />
              Catálogo Activo ({plans.length} Niveles)
            </h2>
            <span className="text-xs text-[#c4c9ac]/80 font-medium">Precios con IVA incluido</span>
          </div>

          <div className={`grid grid-cols-1 md:grid-cols-2 ${readOnly ? 'xl:grid-cols-3' : ''} gap-5`}>
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`bg-[#290065] rounded-3xl p-6 md:p-7 flex flex-col justify-between relative overflow-hidden group hover:border-[#c3f400]/40 transition-all border ${
                  plan.isPopular ? 'border-[#c3f400]/60 ring-2 ring-[#c3f400]/20' : 'border-[#35007f]/60 shadow-lg'
                }`}
              >
                {/* Header */}
                <div>
                  <div className="flex justify-between items-start w-full relative z-10 mb-3">
                    <div className="flex flex-col">
                      <span className={`text-[11px] uppercase tracking-wider font-bold mb-1 flex items-center gap-1 ${
                        plan.isPopular ? 'text-[#c3f400]' : 'text-[#c4c9ac]'
                      }`}>
                        {plan.isPopular && <Star className="w-3.5 h-3.5 fill-[#c3f400] text-[#c3f400]" />}
                        {plan.tag}
                      </span>
                      <h3 className="font-headline text-xl text-white">{plan.name}</h3>
                    </div>
                    <div className="flex items-center gap-1.5 bg-[#c3f400]/15 border border-[#c3f400]/40 px-3 py-1 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#c3f400]" />
                      <span className="text-[11px] text-[#c3f400] font-bold">Activo</span>
                    </div>
                  </div>

                  {/* Price */}
                  <div className="flex items-baseline gap-1 relative z-10 my-3">
                    <span className="text-lg text-[#c4c9ac] font-bold">$</span>
                    <span className="font-headline text-3xl md:text-4xl text-white tracking-tight">
                      {plan.price.toLocaleString()}
                    </span>
                    <span className="text-xs text-[#c4c9ac] font-medium">{plan.period}</span>
                    {plan.discountNote && (
                      <span className="ml-2 text-[11px] font-bold text-[#c3f400] bg-[#c3f400]/15 border border-[#c3f400]/40 px-2.5 py-0.5 rounded-full">
                        {plan.discountNote}
                      </span>
                    )}
                  </div>

                  {/* Benefits */}
                  <div className="flex flex-col gap-2.5 my-5 relative z-10 text-xs">
                    {plan.benefits.map((b, idx) => (
                      <div key={idx} className="flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#c3f400] shrink-0" />
                        <span className="text-[#eaddff] leading-snug">{b}</span>
                      </div>
                    ))}
                    {plan.excludedBenefits.map((eb, idx) => (
                      <div key={idx} className="flex items-center gap-2.5 opacity-40">
                        <XCircle className="w-4 h-4 text-[#c4c9ac] shrink-0" />
                        <span className="text-[#c4c9ac] line-through leading-snug">{eb}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer / Active count & edit */}
                <div className="pt-4 border-t border-[#35007f]/40 flex justify-between items-center relative z-10 mt-auto">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-wider text-[#c4c9ac] font-bold">Miembros Activos</span>
                    <span className="font-headline text-lg text-white">
                      {planMetrics.find((pm) => pm.plan.id === plan.id)?.count ?? 0}
                    </span>
                  </div>
                  {!readOnly && (
                    <button
                      onClick={() => setEditingPlan(plan)}
                      className="w-10 h-10 rounded-full bg-[#140039] text-[#c4c9ac] hover:text-[#c3f400] hover:bg-[#35007f] transition-colors flex items-center justify-center border border-[#35007f]"
                      title="Editar tarifa y beneficios"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Metrics Sidebar (4 cols on desktop - Super Admin only) */}
        {!readOnly && (
        <div className="col-span-12 xl:col-span-4 flex flex-col gap-5">
          <div className="flex justify-between items-center bg-[#290065] px-5 py-3 rounded-2xl border border-[#35007f]/60 shadow-md">
            <h2 className="text-xs uppercase tracking-wider text-[#c4c9ac] font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#c3f400]" />
              Métricas de Ingresos
            </h2>
          </div>

          {/* MRR Total Card in Kinetic Noir Dark Base */}
          <div className="bg-[#140039] text-white rounded-3xl p-6 md:p-8 flex flex-col gap-4 border border-[#35007f] shadow-xl relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-48 h-48 bg-[#c3f400]/10 rounded-full blur-3xl pointer-events-none" />
            
            <div className="flex justify-between items-start gap-2">
              <span className="text-[10px] uppercase tracking-widest text-[#c4c9ac] font-bold">
                MRR Total (Mensual Recurrente)
              </span>
              <div className="flex items-center text-[#c3f400] bg-[#c3f400]/15 px-2.5 py-0.5 rounded-full text-xs font-bold border border-[#c3f400]/40 shrink-0">
                <span>{totalActiveInPlans} activos</span>
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-headline text-3xl md:text-4xl text-white tracking-tight">
                ${totalMrr.toLocaleString('es-MX')} <span className="text-xs font-normal text-[#c4c9ac]">MXN</span>
              </span>
            </div>

            <p className="text-xs text-[#c4c9ac]">
              {totalMrr > 0
                ? 'Calculado en tiempo real según socios activos por plan.'
                : 'Registra socios activos para calcular el MRR recurrente por plan.'}
            </p>

            {/* Distribution breakdown */}
            <div className="space-y-3 pt-4 border-t border-[#35007f] text-xs">
              {planMetrics.length === 0 ? (
                <p className="text-[#c4c9ac] text-xs">No hay planes configurados en el catálogo.</p>
              ) : (
                planMetrics.map(({ plan, count, monthlyMrr }, idx) => {
                  const pct = totalMrr > 0 ? Math.round((monthlyMrr / totalMrr) * 100) : 0;
                  const barColor =
                    idx === 0
                      ? 'bg-[#c3f400] shadow-[0_0_6px_#c3f400]'
                      : idx === 1
                      ? 'bg-[#00E5FF]'
                      : 'bg-[#eaddff]';
                  return (
                    <div key={plan.id}>
                      <div className="flex justify-between items-center mb-1 gap-2">
                        <span className="text-[#eaddff] font-medium truncate">
                          {plan.name} ({pct}% • {count})
                        </span>
                        <span className="font-bold text-white font-mono shrink-0">
                          ${monthlyMrr.toLocaleString('es-MX')} MXN
                        </span>
                      </div>
                      <div className="w-full bg-[#290065] h-2 rounded-full overflow-hidden">
                        <div
                          className={`${barColor} h-full rounded-full transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
        )}
      </div>

      {/* Edit Plan Modal */}
      {!readOnly && editingPlan && (
        <div className="fixed inset-0 z-50 bg-[#140039]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#35007f] rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="font-headline text-xl text-white mb-1">Editar {editingPlan.name}</h3>
            <p className="text-xs text-[#c4c9ac] mb-6">Ajusta la tarifa comercial y periodicidad de cobro recurrente.</p>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-[#eaddff] font-semibold block mb-1">Precio (MXN)</label>
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  value={editingPlan.price}
                  onChange={(e) => setEditingPlan({ ...editingPlan, price: Math.max(0, parseFloat(e.target.value) || 0) })}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all"
                />
              </div>

              <div>
                <label className="text-[#eaddff] font-semibold block mb-1">Etiqueta</label>
                <input
                  type="text"
                  maxLength={50}
                  value={editingPlan.tag}
                  onChange={(e) => setEditingPlan({ ...editingPlan, tag: e.target.value })}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={() => setEditingPlan(null)}
                className="flex-1 py-3 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] text-xs font-semibold transition-colors border border-[#35007f]"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEdit}
                className="flex-1 py-3 rounded-full bg-[#c3f400] text-[#161e00] text-xs font-bold hover:bg-[#abd600] transition-all shadow-[0_0_12px_rgba(195,244,0,0.25)]"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Plan Modal */}
      {!readOnly && showNewPlanModal && (
        <div className="fixed inset-0 z-50 bg-[#140039]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#35007f] rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="font-headline text-xl text-white mb-1">Crear Nuevo Plan de Suscripción</h3>
            <p className="text-xs text-[#c4c9ac] mb-6">Define un nuevo paquete comercial para ofertar en sede o app.</p>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-[#eaddff] font-semibold block mb-1">Nombre del Plan</label>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="ej. Membresía Crossfit Elite"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all placeholder:text-[#c4c9ac]/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#eaddff] font-semibold block mb-1">Precio (MXN)</label>
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="text-[#eaddff] font-semibold block mb-1">Periodo</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(e.target.value)}
                    placeholder="/mes o /semestre"
                    className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all placeholder:text-[#c4c9ac]/50"
                  />
                </div>
              </div>

              <div>
                <label className="text-[#eaddff] font-semibold block mb-1">Beneficios (separados por coma)</label>
                <textarea
                  rows={3}
                  value={newBenefits}
                  onChange={(e) => setNewBenefits(e.target.value)}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-[#c3f400] outline-none transition-all"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={() => setShowNewPlanModal(false)}
                className="flex-1 py-3 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] text-xs font-semibold transition-colors border border-[#35007f]"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveNewPlan}
                className="flex-1 py-3 rounded-full bg-[#c3f400] text-[#161e00] text-xs font-bold hover:bg-[#abd600] transition-all shadow-[0_0_12px_rgba(195,244,0,0.25)]"
              >
                Crear Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
