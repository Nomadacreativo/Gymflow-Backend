import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  UserPlus,
  KeyRound,
  Users,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  RefreshCw,
  X,
  Lock,
  UserCheck,
  UserX
} from 'lucide-react';
import { SystemUser, UserRole } from '../types';
import {
  fetchSystemUsers,
  createSystemUser,
  updateSystemUser,
  deleteSystemUser,
  updateSuperAdminCredentials
} from '../lib/authService';

interface UsersManagementViewProps {
  currentUser: SystemUser;
  onCurrentUserUpdated: (user: SystemUser) => void;
  onUsersChanged?: () => void;
  onUserDeleted?: (id: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: 'Super Administrador',
  admin: 'Administrador',
  user: 'Usuario',
};

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  superadmin: 'Control total: ve y modifica todos los módulos, finanzas, terminales, planes y perfiles.',
  admin: 'Base de datos de socios (ver, agregar y quitar miembros) y consulta de membresías activas (solo lectura).',
  user: 'Base de datos de socios (ver, agregar y quitar miembros) y consulta de membresías activas (solo lectura).',
};

export const UsersManagementView: React.FC<UsersManagementViewProps> = ({
  currentUser,
  onCurrentUserUpdated,
  onUsersChanged,
  onUserDeleted,
}) => {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Super Admin credentials form
  const [credDisplayName, setCredDisplayName] = useState(currentUser.displayName);
  const [credNewUsername, setCredNewUsername] = useState(currentUser.username);
  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [showCredPasswords, setShowCredPasswords] = useState(false);
  const [isSavingCreds, setIsSavingCreds] = useState(false);

  // Create User Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('admin');
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('admin');
  const [editPassword, setEditPassword] = useState('');
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal
  const [userToDelete, setUserToDelete] = useState<SystemUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const loadUsers = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const list = await fetchSystemUsers();
      setUsers(list);
    } catch (err: any) {
      showToast('error', err?.message || 'No se pudo cargar la lista de perfiles.');
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setCredDisplayName(currentUser.displayName);
    setCredNewUsername(currentUser.username);
  }, [currentUser]);

  const handleUpdateSuperAdminCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credCurrentPassword) {
      showToast('error', 'Ingresa tu contraseña actual para confirmar el cambio.');
      return;
    }
    if (credNewPassword.length < 6) {
      showToast('error', 'La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (credNewPassword !== credConfirmPassword) {
      showToast('error', 'La nueva contraseña y su confirmación no coinciden.');
      return;
    }

    setIsSavingCreds(true);
    try {
      const { user: updated } = await updateSuperAdminCredentials({
        currentPassword: credCurrentPassword,
        newUsername: credNewUsername.trim(),
        newPassword: credNewPassword,
        displayName: credDisplayName.trim(),
      });
      onCurrentUserUpdated(updated);
      onUsersChanged?.();
      setCredCurrentPassword('');
      setCredNewPassword('');
      setCredConfirmPassword('');
      showToast('success', `Credenciales del Super Administrador actualizadas (@${updated.username}).`);
      await loadUsers();
    } catch (err: any) {
      showToast('error', err?.message || 'Error al actualizar las credenciales.');
    } finally {
      setIsSavingCreds(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (newUsername.trim().length < 3) {
      setCreateError('El usuario debe tener al menos 3 caracteres.');
      return;
    }
    if (newPassword.length < 6) {
      setCreateError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setIsCreatingUser(true);
    try {
      const created = await createSystemUser({
        displayName: newDisplayName.trim() || newUsername.trim(),
        username: newUsername.trim(),
        ...(newEmail.trim() ? { email: newEmail.trim().toLowerCase() } : {}),
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [...prev, created]);
      onUsersChanged?.();
      setShowCreateModal(false);
      setNewDisplayName('');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('admin');
      showToast('success', `Perfil @${created.username} (${ROLE_LABELS[created.role]}) creado correctamente.`);
    } catch (err: any) {
      setCreateError(err?.message || 'No se pudo crear el perfil.');
    } finally {
      setIsCreatingUser(false);
    }
  };

  const openEditModal = (u: SystemUser) => {
    setEditingUser(u);
    setEditDisplayName(u.displayName);
    setEditUsername(u.username);
    setEditEmail(u.email || '');
    setEditRole(u.role);
    setEditPassword('');
    setEditError(null);
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    if (editPassword && editPassword.length < 6) {
      setEditError('Si cambias la contraseña, debe tener al menos 6 caracteres.');
      return;
    }

    setIsUpdatingUser(true);
    try {
      const updated = await updateSystemUser(editingUser.id, {
        displayName: editDisplayName.trim(),
        username: editUsername.trim(),
        email: editEmail.trim().toLowerCase(),
        role: editRole,
        ...(editPassword ? { password: editPassword } : {}),
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      if (updated.id === currentUser.id) {
        onCurrentUserUpdated(updated);
      }
      onUsersChanged?.();
      setEditingUser(null);
      showToast('success', `Perfil @${updated.username} actualizado.`);
    } catch (err: any) {
      setEditError(err?.message || 'No se pudo actualizar el perfil.');
    } finally {
      setIsUpdatingUser(false);
    }
  };

  const handleToggleUserActive = async (target: SystemUser) => {
    if (target.id === currentUser.id) return;
    try {
      const updated = await updateSystemUser(target.id, { active: !target.active });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      onUsersChanged?.();
      showToast(
        'success',
        `Acceso de @${updated.username} ${updated.active ? 'activado' : 'suspendido'}.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'No se pudo cambiar el estado del perfil.');
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      await deleteSystemUser(userToDelete.id);
      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      onUserDeleted?.(userToDelete.id);
      showToast('success', `Perfil @${userToDelete.username} eliminado del sistema.`);
      setUserToDelete(null);
    } catch (err: any) {
      showToast('error', err?.message || 'No se pudo eliminar el perfil.');
    } finally {
      setIsDeletingUser(false);
    }
  };

  const getRoleBadgeClasses = (role: UserRole) => {
    if (role === 'superadmin') {
      return 'bg-[#c3f400]/15 text-[#c3f400] border-[#c3f400]/40';
    }
    if (role === 'admin') {
      return 'bg-[#00E5FF]/15 text-[#00E5FF] border-[#00E5FF]/40';
    }
    return 'bg-[#35007f] text-[#eaddff] border-[#42009b]';
  };

  return (
    <div className="flex flex-col w-full gap-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <span className="font-body text-xs uppercase tracking-widest text-[#c3f400] font-bold block mb-1">
            Seguridad y Control de Acceso (RBAC)
          </span>
          <h1 className="font-headline text-2xl md:text-3xl text-white tracking-tight">
            Usuarios, Perfiles y Credenciales
          </h1>
          <p className="font-body text-sm text-[#c4c9ac] mt-1 max-w-2xl">
            Panel exclusivo del Super Administrador para actualizar credenciales maestras y gestionar perfiles de acceso al gimnasio.
          </p>
        </div>

        <button
          onClick={() => {
            setCreateError(null);
            setShowCreateModal(true);
          }}
          className="h-11 px-5 rounded-full bg-[#c3f400] text-[#161e00] hover:bg-[#abd600] transition-all flex items-center gap-2 text-xs font-bold shadow-[0_0_15px_rgba(195,244,0,0.25)] active:scale-95 self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Nuevo Perfil de Usuario</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-[#00E676]/10 border-[#00E676]/40 text-[#00E676]'
              : 'bg-[#690005]/50 border-[#ffb4ab]/40 text-[#ffb4ab]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 p-1"
            aria-label="Cerrar mensaje"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Grid: Super Admin Credentials + Role Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Super Admin Credentials Card */}
        <div className="xl:col-span-7 bg-[#290065] rounded-3xl p-6 md:p-7 border border-[#35007f]/70 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5 pb-4 border-b border-[#35007f]/60">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#140039] border border-[#35007f] text-[#c3f400] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-headline text-lg text-white">
                  Credenciales del Super Administrador
                </h2>
                <p className="text-xs text-[#c4c9ac] mt-0.5">
                  Modifica tu nombre de usuario y contraseña de acceso maestro.
                </p>
              </div>
            </div>

            {currentUser.mustChangeCredentials && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFAB00]/15 border border-[#FFAB00]/40 text-[#FFAB00] text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Cambio recomendado</span>
              </span>
            )}
          </div>

          {currentUser.mustChangeCredentials && (
            <div className="mb-5 p-3.5 rounded-2xl bg-[#FFAB00]/10 border border-[#FFAB00]/30 text-xs text-[#eaddff] leading-relaxed">
              Estás utilizando las credenciales iniciales (<span className="font-mono text-[#c3f400]">admin / admin</span>). Define un nuevo usuario y una contraseña segura de al menos 6 caracteres.
            </div>
          )}

          <form onSubmit={handleUpdateSuperAdminCreds} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nombre Visible
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={credDisplayName}
                  onChange={(e) => setCredDisplayName(e.target.value)}
                  placeholder="Super Administrador"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nuevo Usuario
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={40}
                  value={credNewUsername}
                  onChange={(e) => setCredNewUsername(e.target.value)}
                  placeholder="ej. director.gym"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:border-[#c3f400] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                Contraseña Actual
              </label>
              <input
                type={showCredPasswords ? 'text' : 'password'}
                required
                maxLength={128}
                value={credCurrentPassword}
                onChange={(e) => setCredCurrentPassword(e.target.value)}
                placeholder="Ingresa tu contraseña actual"
                className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nueva Contraseña (mín. 6 caracteres)
                </label>
                <input
                  type={showCredPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  value={credNewPassword}
                  onChange={(e) => setCredNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Confirmar Nueva Contraseña
                </label>
                <input
                  type={showCredPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  value={credConfirmPassword}
                  onChange={(e) => setCredConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCredPasswords((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs text-[#c4c9ac] hover:text-white transition-colors"
              >
                {showCredPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{showCredPasswords ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}</span>
              </button>

              <button
                type="submit"
                disabled={isSavingCreds}
                className="px-6 py-2.5 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#c3f400] border border-[#c3f400]/50 font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-50"
              >
                {isSavingCreds ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>Actualizar Mis Credenciales</span>
              </button>
            </div>
          </form>
        </div>

        {/* Role Matrix Summary */}
        <div className="xl:col-span-5 bg-[#290065] rounded-3xl p-6 md:p-7 border border-[#35007f]/70 shadow-xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#35007f]/60">
              <div className="w-11 h-11 rounded-2xl bg-[#140039] border border-[#35007f] text-[#00E5FF] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-headline text-lg text-white">Niveles de Permiso</h2>
                <p className="text-xs text-[#c4c9ac] mt-0.5">
                  Alcance operativo asignado a cada rol del gimnasio.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {(['superadmin', 'admin', 'user'] as UserRole[]).map((roleKey) => (
                <div
                  key={roleKey}
                  className="p-4 rounded-2xl bg-[#140039] border border-[#35007f]/80"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getRoleBadgeClasses(roleKey)}`}
                    >
                      {ROLE_LABELS[roleKey]}
                    </span>
                    <span className="text-[11px] font-mono text-[#c4c9ac]">
                      {users.filter((u) => u.role === roleKey).length} perfil(es)
                    </span>
                  </div>
                  <p className="text-xs text-[#c4c9ac] leading-relaxed">
                    {ROLE_DESCRIPTIONS[roleKey]}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Users Directory Table */}
      <div className="bg-[#290065] rounded-3xl overflow-hidden border border-[#35007f]/70 shadow-xl">
        <div className="px-6 py-4 bg-[#140039] border-b border-[#35007f] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#c3f400]" />
            <h2 className="text-xs uppercase tracking-wider font-bold text-white">
              Perfiles Registrados ({users.length})
            </h2>
          </div>
          <button
            onClick={loadUsers}
            disabled={isLoadingList}
            className="text-xs text-[#c4c9ac] hover:text-white flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="bg-[#140039]/60 text-[11px] text-[#c4c9ac] uppercase tracking-wider border-b border-[#35007f]">
              <tr>
                <th className="py-3.5 px-6 font-semibold">Perfil</th>
                <th className="py-3.5 px-6 font-semibold">Usuario</th>
                <th className="py-3.5 px-6 font-semibold">Rol / Permisos</th>
                <th className="py-3.5 px-6 font-semibold">Estado</th>
                <th className="py-3.5 px-6 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#35007f]/40 text-sm">
              {isLoadingList ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[#c4c9ac]">
                    Cargando perfiles de usuario...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[#c4c9ac]">
                    No hay perfiles registrados.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#35007f]/35 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#35007f] border border-[#c3f400]/50 text-white font-bold text-xs flex items-center justify-center shrink-0">
                            {(u.displayName || u.username).slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white">{u.displayName}</span>
                              {isSelf && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#c3f400]/20 text-[#c3f400] font-bold">
                                  Tú
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[#c4c9ac] font-mono">
                              Alta: {new Date(u.createdAt).toLocaleDateString('es-MX')}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6 font-mono text-xs text-[#eaddff]">
                        <div>@{u.username}</div>
                        {u.email && (
                          <div className="text-[11px] text-[#00E5FF] mt-0.5 truncate max-w-[200px]" title={u.email}>
                            {u.email}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${getRoleBadgeClasses(u.role)}`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        {u.active ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#00E676] font-semibold">
                            <span className="w-2 h-2 rounded-full bg-[#00E676]" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#ffb4ab] font-semibold">
                            <span className="w-2 h-2 rounded-full bg-[#ffb4ab]" />
                            Inactivo
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(u)}
                            className="p-2 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#c4c9ac] hover:text-[#c3f400] border border-[#35007f] transition-colors"
                            title="Editar perfil o restablecer contraseña"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                onClick={() => handleToggleUserActive(u)}
                                className={`p-2 rounded-full bg-[#140039] border border-[#35007f] transition-colors ${
                                  u.active
                                    ? 'text-[#c4c9ac] hover:text-[#FFAB00] hover:bg-[#FFAB00]/15'
                                    : 'text-[#c4c9ac] hover:text-[#00E676] hover:bg-[#00E676]/15'
                                }`}
                                title={u.active ? 'Desactivar acceso' : 'Activar acceso'}
                              >
                                {u.active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => setUserToDelete(u)}
                                className="p-2 rounded-full bg-[#140039] hover:bg-[#FF1744]/20 text-[#c4c9ac] hover:text-[#ffb4ab] border border-[#35007f] transition-colors"
                                title="Eliminar perfil"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create New User Profile */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#35007f] rounded-[2rem] p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-5">
              <div>
                <h3 className="font-headline text-xl text-white">Nuevo Perfil de Usuario</h3>
                <p className="text-xs text-[#c4c9ac] mt-1">
                  Crea cuentas para recepción, staff administrativo o co-administradores.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#c4c9ac] hover:text-white p-1 rounded-lg hover:bg-[#35007f]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 p-3 rounded-xl bg-[#690005]/50 border border-[#ffb4ab]/40 text-xs text-[#ffb4ab]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="ej. Carla Mendoza (Recepción)"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                    Nombre de Usuario *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="ej. carla.recepcion"
                    className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:border-[#c3f400] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                    Contraseña * (mín. 6)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Correo de Google (Opcional — para acceso con Google)
                </label>
                <input
                  type="email"
                  maxLength={100}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="ej. recepcion@gmail.com"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Rol Asignado *
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                >
                  <option value="admin">Administrador (Socios + Membresías solo lectura)</option>
                  <option value="user">Usuario (Socios + Membresías solo lectura)</option>
                  <option value="superadmin">Super Administrador (Acceso total)</option>
                </select>
                <p className="text-[11px] text-[#c4c9ac] mt-1.5 leading-relaxed">
                  {ROLE_DESCRIPTIONS[newRole]}
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreatingUser}
                  className="px-6 py-2.5 rounded-full bg-[#c3f400] hover:bg-[#abd600] text-[#161e00] font-bold shadow-[0_0_15px_rgba(195,244,0,0.3)] disabled:opacity-50"
                >
                  {isCreatingUser ? 'Creando...' : 'Crear Perfil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Existing User Profile */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#35007f] rounded-[2rem] p-6 md:p-8 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-5">
              <div>
                <h3 className="font-headline text-xl text-white">Editar Perfil</h3>
                <p className="text-xs text-[#c4c9ac] mt-1">
                  Actualiza datos, rol o establece una nueva contraseña para @{editingUser.username}.
                </p>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="text-[#c4c9ac] hover:text-white p-1 rounded-lg hover:bg-[#35007f]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 rounded-xl bg-[#690005]/50 border border-[#ffb4ab]/40 text-xs text-[#ffb4ab]">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEditUser} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nombre Visible
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                    Usuario
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm font-mono focus:border-[#c3f400] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                    Rol
                  </label>
                  <select
                    value={editRole}
                    disabled={editingUser.id === currentUser.id}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none disabled:opacity-50"
                  >
                    <option value="admin">Administrador</option>
                    <option value="user">Usuario</option>
                    <option value="superadmin">Super Administrador</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Correo de Google (Opcional — para acceso con Google)
                </label>
                <input
                  type="email"
                  maxLength={100}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="ej. correo@gmail.com"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-[#c4c9ac] mb-1.5">
                  Nueva Contraseña (opcional — dejar vacío para conservar)
                </label>
                <input
                  type="password"
                  maxLength={128}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Solo si deseas restablecerla"
                  className="w-full bg-[#140039] border border-[#35007f] rounded-2xl px-4 py-3 text-white text-sm focus:border-[#c3f400] outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-5 py-2.5 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingUser}
                  className="px-6 py-2.5 rounded-full bg-[#c3f400] hover:bg-[#abd600] text-[#161e00] font-bold shadow-[0_0_15px_rgba(195,244,0,0.3)] disabled:opacity-50"
                >
                  {isUpdatingUser ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete User */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#290065] border border-[#ffb4ab]/40 rounded-[2rem] p-6 md:p-7 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="font-headline text-lg text-white mb-2">¿Eliminar perfil de usuario?</h3>
            <p className="text-xs text-[#c4c9ac] leading-relaxed mb-6">
              Se revocará permanentemente el acceso de <strong className="text-white">{userToDelete.displayName}</strong> (<span className="font-mono text-[#c3f400]">@{userToDelete.username}</span>). Esta acción no se puede deshacer.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="px-5 py-2.5 rounded-full bg-[#140039] hover:bg-[#35007f] text-[#eaddff] text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={handleConfirmDeleteUser}
                className="px-5 py-2.5 rounded-full bg-[#FF1744] hover:bg-[#d50000] text-white text-xs font-bold disabled:opacity-50"
              >
                {isDeletingUser ? 'Eliminando...' : 'Eliminar Perfil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
