import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Facebook,
  Globe,
  Instagram,
  Link2Off,
  Linkedin,
  MapPin,
  MessageCircle,
  Music2,
  Phone,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  Youtube,
} from 'lucide-react';
import { BRAZILIAN_UFS, buildWhatsappLink } from '../utils/accessControl';
import { getUserInitials } from '../utils/headerNavConfig';
import {
  getGoogleProfileOAuthUrlApi,
  getGoogleProfileStatusApi,
  type GoogleProfileStatusResponse,
} from '../services/authService';

interface UserProfilePanelProps {
  defaultEditing?: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  comprador: 'Comprador',
  vendedor: 'Vendedor',
  revenda: 'Revenda / Loja',
  admin: 'Administrador',
};

async function compressAndCropAvatarFile(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Selecione uma imagem JPEG, PNG ou WebP.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('A imagem original deve ter no máximo 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
      el.src = objectUrl;
    });

    const size = 360;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Seu navegador não suporta processamento de imagem.');
    }

    const srcSize = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - srcSize) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - srcSize) / 2));
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const GoogleGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.27A7.21 7.21 0 0 1 4.89 12c0-.79.14-1.56.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.11Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
    />
  </svg>
);

export const UserProfilePanel: React.FC<UserProfilePanelProps> = ({ defaultEditing = false }) => {
  const {
    currentUser,
    updateCurrentUserProfile,
    uploadCurrentUserAvatar,
    unlinkCurrentUserGoogle,
    refreshSessionFromServer,
    showToast,
  } = useApp();

  const [editingProfile, setEditingProfile] = useState<boolean>(defaultEditing);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const [formNome, setFormNome] = useState(currentUser?.nome || '');
  const [formTelefone, setFormTelefone] = useState(currentUser?.telefone || '');
  const [formWhatsapp, setFormWhatsapp] = useState(
    currentUser?.whatsapp || currentUser?.telefone || ''
  );
  const [formCidade, setFormCidade] = useState(currentUser?.cidade || '');
  const [formEstado, setFormEstado] = useState(currentUser?.estado || 'SP');
  const [formEmpresaNome, setFormEmpresaNome] = useState(currentUser?.empresa_nome || '');
  const [formBio, setFormBio] = useState(currentUser?.bio || '');

  const [formInstagram, setFormInstagram] = useState(currentUser?.instagram_url || '');
  const [formFacebook, setFormFacebook] = useState(currentUser?.facebook_url || '');
  const [formYoutube, setFormYoutube] = useState(currentUser?.youtube_url || '');
  const [formTiktok, setFormTiktok] = useState(currentUser?.tiktok_url || '');
  const [formLinkedin, setFormLinkedin] = useState(currentUser?.linkedin_url || '');
  const [formEmpresaUrl, setFormEmpresaUrl] = useState(currentUser?.empresa_url || '');

  const [googleStatus, setGoogleStatus] = useState<GoogleProfileStatusResponse | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);
  const oauthPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setEditingProfile(defaultEditing);
  }, [defaultEditing]);

  useEffect(() => {
    setFormNome(currentUser?.nome || '');
    setFormTelefone(currentUser?.telefone || '');
    setFormWhatsapp(currentUser?.whatsapp || currentUser?.telefone || '');
    setFormCidade(currentUser?.cidade || '');
    setFormEstado(currentUser?.estado || 'SP');
    setFormEmpresaNome(currentUser?.empresa_nome || '');
    setFormBio(currentUser?.bio || '');
    setFormInstagram(currentUser?.instagram_url || '');
    setFormFacebook(currentUser?.facebook_url || '');
    setFormYoutube(currentUser?.youtube_url || '');
    setFormTiktok(currentUser?.tiktok_url || '');
    setFormLinkedin(currentUser?.linkedin_url || '');
    setFormEmpresaUrl(currentUser?.empresa_url || '');
    setAvatarLoadError(false);
    setProfileError(null);
  }, [currentUser]);

  const loadGoogleStatus = useCallback(async () => {
    const status = await getGoogleProfileStatusApi(null);
    setGoogleStatus(status);
  }, []);

  useEffect(() => {
    void loadGoogleStatus();
  }, [loadGoogleStatus, currentUser?.google_email]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; ok?: boolean; mode?: string; message?: string }
        | undefined;
      if (!data || data.type !== 'cv:google-profile-oauth') return;

      if (oauthPollRef.current) {
        clearInterval(oauthPollRef.current);
        oauthPollRef.current = null;
      }
      setGoogleBusy(false);

      if (data.ok) {
        void refreshSessionFromServer().then(() => loadGoogleStatus());
        showToast(data.message || 'Conta Google conectada com sucesso!', 'success');
      } else {
        setProfileError(data.message || 'Não foi possível vincular a conta Google.');
        showToast(data.message || 'Vínculo com Google cancelado ou recusado.', 'error');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (oauthPollRef.current) {
        clearInterval(oauthPollRef.current);
        oauthPollRef.current = null;
      }
    };
  }, [loadGoogleStatus, refreshSessionFromServer, showToast]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);

    const res = await updateCurrentUserProfile({
      nome: formNome,
      telefone: formTelefone,
      whatsapp: formWhatsapp,
      cidade: formCidade,
      estado: formEstado,
      empresa_nome: formEmpresaNome,
      bio: formBio,
      instagram_url: formInstagram,
      facebook_url: formFacebook,
      youtube_url: formYoutube,
      tiktok_url: formTiktok,
      linkedin_url: formLinkedin,
      empresa_url: formEmpresaUrl,
    });

    setSavingProfile(false);
    if (!res.ok) {
      setProfileError(res.error || 'Não foi possível salvar as alterações do perfil.');
      return;
    }

    if (!defaultEditing) {
      setEditingProfile(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProfileError(null);
    setUploadingAvatar(true);
    try {
      const compressedDataUrl = await compressAndCropAvatarFile(file);
      const res = await uploadCurrentUserAvatar({ imageDataUrl: compressedDataUrl });
      if (!res.ok) {
        setProfileError(res.error || 'Não foi possível enviar a foto de perfil.');
      } else {
        setAvatarLoadError(false);
      }
    } catch (err: any) {
      setProfileError(err?.message || 'Erro ao processar a foto selecionada.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUseGoogleAvatar = async () => {
    setProfileError(null);
    setUploadingAvatar(true);
    const res = await uploadCurrentUserAvatar({ useGoogleAvatar: true });
    setUploadingAvatar(false);
    if (!res.ok) {
      setProfileError(res.error || 'Não foi possível importar a foto do Google.');
    } else {
      setAvatarLoadError(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setProfileError(null);
    setUploadingAvatar(true);
    const res = await uploadCurrentUserAvatar({ remove: true });
    setUploadingAvatar(false);
    if (!res.ok) {
      setProfileError(res.error || 'Não foi possível remover a foto de perfil.');
    }
  };

  const handleStartGoogleLink = async () => {
    setProfileError(null);
    setGoogleBusy(true);

    const resp = await getGoogleProfileOAuthUrlApi('link');
    if (resp.error || !resp.url) {
      setGoogleBusy(false);
      await loadGoogleStatus();
      setProfileError(
        resp.error || 'Não foi possível iniciar o vínculo com o Google no momento.'
      );
      return;
    }

    const width = 520;
    const height = 640;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const popup = window.open(
      resp.url,
      'cv_google_oauth_link',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      setGoogleBusy(false);
      setProfileError(
        'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.'
      );
      return;
    }

    oauthPopupRef.current = popup;
    if (oauthPollRef.current) clearInterval(oauthPollRef.current);
    oauthPollRef.current = setInterval(() => {
      if (!oauthPopupRef.current || oauthPopupRef.current.closed) {
        if (oauthPollRef.current) {
          clearInterval(oauthPollRef.current);
          oauthPollRef.current = null;
        }
        setGoogleBusy(false);
        void refreshSessionFromServer().then(() => loadGoogleStatus());
      }
    }, 500);
  };

  const handleUnlinkGoogle = async () => {
    setProfileError(null);
    setGoogleBusy(true);
    const res = await unlinkCurrentUserGoogle();
    setGoogleBusy(false);
    if (!res.ok) {
      setProfileError(res.error || 'Erro ao desvincular conta Google.');
      return;
    }
    await loadGoogleStatus();
  };

  const handleCopyCallbackUrl = async () => {
    if (!googleStatus?.callbackUrl) return;
    try {
      await navigator.clipboard.writeText(googleStatus.callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      showToast('Copie manualmente a URL de callback exibida.', 'info');
    }
  };

  const whatsappDirectLink = buildWhatsappLink(currentUser?.whatsapp || currentUser?.telefone);
  const userInitials = getUserInitials(currentUser?.nome);
  const hasAvatar = Boolean(currentUser?.avatar_url) && !avatarLoadError;
  const linkedSocialItems = [
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: whatsappDirectLink,
      display: currentUser?.whatsapp || currentUser?.telefone,
      icon: <MessageCircle className="w-4 h-4 text-[#16a34a] dark:text-[#25d366]" />,
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: currentUser?.instagram_url,
      display: currentUser?.instagram_url?.replace(/^https?:\/\//, ''),
      icon: <Instagram className="w-4 h-4 text-pink-600 dark:text-pink-400" />,
    },
    {
      key: 'facebook',
      label: 'Facebook',
      url: currentUser?.facebook_url,
      display: currentUser?.facebook_url?.replace(/^https?:\/\//, ''),
      icon: <Facebook className="w-4 h-4 text-[#1877f2]" />,
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: currentUser?.youtube_url,
      display: currentUser?.youtube_url?.replace(/^https?:\/\//, ''),
      icon: <Youtube className="w-4 h-4 text-red-600 dark:text-red-400" />,
    },
    {
      key: 'tiktok',
      label: 'TikTok',
      url: currentUser?.tiktok_url,
      display: currentUser?.tiktok_url?.replace(/^https?:\/\//, ''),
      icon: <Music2 className="w-4 h-4 text-slate-900 dark:text-cyan-300" />,
    },
    {
      key: 'linkedin',
      label: 'LinkedIn',
      url: currentUser?.linkedin_url,
      display: currentUser?.linkedin_url?.replace(/^https?:\/\//, ''),
      icon: <Linkedin className="w-4 h-4 text-[#0a66c2] dark:text-sky-400" />,
    },
    {
      key: 'empresa',
      label: 'Site / Empresa',
      url: currentUser?.empresa_url,
      display: currentUser?.empresa_url?.replace(/^https?:\/\//, ''),
      icon: <Globe className="w-4 h-4 text-[#1877f2] dark:text-[#38bdf8]" />,
    },
  ];

  return (
    <section
      aria-label="Meu Perfil e Redes Sociais Vinculadas"
      data-testid="panel-social-profile-section"
      className="bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-6 shadow-sm dark:shadow-lg"
    >
      {/* Top Profile Identity Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-blue-500/20">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {/* Avatar Box + Upload Trigger */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-slate-900 dark:bg-[#0b1836] border-2 border-slate-200 dark:border-blue-500/40 flex items-center justify-center shadow-sm">
              {hasAvatar ? (
                <img
                  src={currentUser?.avatar_url}
                  alt={currentUser?.nome || 'Foto de perfil'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {userInitials}
                </span>
              )}
            </div>
            <button
              type="button"
              data-testid="profile-avatar-upload-btn"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Alterar foto de perfil"
              title="Alterar foto de perfil (JPEG, PNG ou WebP)"
              className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 text-white shadow-md flex items-center justify-center border-2 border-white dark:border-[#09132b] cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
              data-testid="profile-avatar-file-input"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white truncate">
                {currentUser?.nome || 'Minha Conta'}
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/35 text-[11px] font-bold text-[#1d4ed8] dark:text-[#7dd3fc]">
                {ROLE_LABELS[currentUser?.role || 'vendedor'] || 'Usuário'}
              </span>
              {currentUser?.google_email && (
                <span
                  data-testid="profile-google-verified-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/35 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Google conectado
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {currentUser?.email}
              {currentUser?.empresa_nome ? ` · ${currentUser.empresa_nome}` : ''}
              {currentUser?.cidade && currentUser?.estado
                ? ` · ${currentUser.cidade}/${currentUser.estado}`
                : ''}
            </p>

            {currentUser?.bio && (
              <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 max-w-xl">
                {currentUser.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer"
              >
                {uploadingAvatar ? 'Enviando foto...' : hasAvatar ? 'Trocar foto' : 'Enviar foto'}
              </button>
              {currentUser?.google_avatar_url &&
                currentUser.avatar_url !== currentUser.google_avatar_url && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={handleUseGoogleAvatar}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                    >
                      Usar foto do Google
                    </button>
                  </>
                )}
              {hasAvatar && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Remover
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="panel-edit-profile-btn"
          onClick={() => setEditingProfile((prev) => !prev)}
          className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-[#0b1836] hover:bg-blue-100 dark:hover:bg-[#10244d] border border-blue-200 dark:border-blue-500/35 text-xs font-extrabold text-[#1877f2] dark:text-[#38bdf8] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors self-start md:self-center"
        >
          <Edit3 className="w-3.5 h-3.5" />
          {editingProfile ? 'Ver Resumo do Perfil' : 'Editar Perfil, Conta & Redes'}
        </button>
      </div>

      {/* Summary Mode: Contact + Google + Social Grid */}
      {!editingProfile && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {linkedSocialItems.map((item) => (
              <div
                key={item.key}
                className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {item.icon} {item.label}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      item.url
                        ? 'text-emerald-700 dark:text-[#4ade80]'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.url ? 'Vinculado' : 'Opcional'}
                  </span>
                </div>
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#1877f2] dark:text-[#38bdf8] hover:underline flex items-center gap-1 truncate font-semibold"
                  >
                    <span className="truncate">{item.display || item.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Clique em editar para adicionar.
                  </p>
                )}
              </div>
            ))}

            {/* Google Account Summary Card */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GoogleGlyph className="w-4 h-4" /> Conta Google
                </span>
                <span
                  className={`text-[10px] font-bold ${
                    currentUser?.google_email
                      ? 'text-emerald-700 dark:text-[#4ade80]'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {currentUser?.google_email ? 'Conectada' : 'Não vinculada'}
                </span>
              </div>
              {currentUser?.google_email ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                  {currentUser.google_email}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={handleStartGoogleLink}
                  className="text-xs font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer"
                >
                  {googleBusy ? 'Abrindo Google...' : 'Vincular conta Google agora →'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Profile Editor Mode */}
      {editingProfile && (
        <div className="space-y-6">
          {/* Google Account Linking Box */}
          <div
            data-testid="profile-google-link-card"
            className="rounded-2xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                <GoogleGlyph className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Vincular Conta Google
                  </h3>
                  {currentUser?.google_email && (
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      · {currentUser.google_email}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {currentUser?.google_email
                    ? 'Sua conta Google verificada permite entrar com 1 clique e importar sua foto de perfil.'
                    : 'Conecte sua conta Google oficial para entrar sem digitar senha e aumentar a confiança no seu perfil.'}
                </p>

                {googleStatus && !googleStatus.configured && (
                  <div className="mt-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-400/35 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-100 space-y-1">
                    <div className="font-bold">
                      Configuração Google OAuth pendente no servidor
                    </div>
                    <p>
                      Adicione <code className="font-mono font-bold">GOOGLE_OAUTH_CLIENT_ID</code> e{' '}
                      <code className="font-mono font-bold">GOOGLE_OAUTH_CLIENT_SECRET</code> nas
                      variáveis do projeto e cadastre esta URL de redirecionamento no Google Cloud Console:
                    </p>
                    {googleStatus.callbackUrl && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <code className="text-[10.5px] font-mono bg-white/80 dark:bg-[#09132b] px-2 py-1 rounded border border-amber-300/70 dark:border-amber-400/30 break-all">
                          {googleStatus.callbackUrl}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyCallbackUrl}
                          className="px-2 py-1 rounded bg-white dark:bg-[#09132b] border border-amber-300 dark:border-amber-400/40 text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedCallback ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copiar URL
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {currentUser?.google_email ? (
                <>
                  {currentUser.google_avatar_url &&
                    currentUser.avatar_url !== currentUser.google_avatar_url && (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={handleUseGoogleAvatar}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#09132b] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                      >
                        Usar Foto do Google
                      </button>
                    )}
                  <button
                    type="button"
                    data-testid="profile-google-unlink-btn"
                    disabled={googleBusy}
                    onClick={handleUnlinkGoogle}
                    className="px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/40 text-xs font-bold text-red-700 dark:text-red-200 inline-flex items-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-950/80 cursor-pointer"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    {googleBusy ? 'Desvinculando...' : 'Desvincular'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="profile-google-link-btn"
                  disabled={googleBusy}
                  onClick={handleStartGoogleLink}
                  className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#0b1836] hover:bg-slate-100 dark:hover:bg-[#10244d] border border-slate-300 dark:border-blue-500/35 text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <GoogleGlyph className="w-4 h-4" />
                  {googleBusy ? 'Conectando com Google...' : 'Conectar Conta Google'}
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-6">
            {/* Section 1: Personal Info & Numbers */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <UserIcon className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
                <span>Dados Pessoais &amp; Contato</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label
                    htmlFor="prof-nome"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Nome Completo / Razão Social *
                  </label>
                  <input
                    id="prof-nome"
                    type="text"
                    value={formNome}
                    onChange={(e) => setFormNome(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-telefone"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Telefone
                    (opcional)
                  </label>
                  <input
                    id="prof-telefone"
                    type="text"
                    placeholder="(11) 4002-8922"
                    value={formTelefone}
                    onChange={(e) => setFormTelefone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="prof-whatsapp"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#16a34a] dark:text-[#25d366]" />{' '}
                      WhatsApp
                    </label>
                    {buildWhatsappLink(formWhatsapp) && (
                      <a
                        href={buildWhatsappLink(formWhatsapp) || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-emerald-700 dark:text-[#4ade80] hover:underline inline-flex items-center gap-0.5"
                      >
                        Testar <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    id="prof-whatsapp"
                    type="text"
                    placeholder="(11) 99999-9999"
                    value={formWhatsapp}
                    onChange={(e) => setFormWhatsapp(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-empresa-nome"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Nome da
                    Empresa / Loja
                  </label>
                  <input
                    id="prof-empresa-nome"
                    type="text"
                    placeholder="Ex: Sul Pesados Ltda"
                    value={formEmpresaNome}
                    onChange={(e) => setFormEmpresaNome(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                  <label
                    htmlFor="prof-cidade"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Cidade / UF
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="prof-cidade"
                      type="text"
                      placeholder="Ex: Curitiba"
                      value={formCidade}
                      onChange={(e) => setFormCidade(e.target.value)}
                      className="flex-1 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      aria-label="UF"
                      value={formEstado}
                      onChange={(e) => setFormEstado(e.target.value)}
                      className="w-24 bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-2.5 py-2.5 text-xs text-slate-900 dark:text-white"
                    >
                      {BRAZILIAN_UFS.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="prof-bio"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      Apresentação / Bio (exibida na sua vitrine e anúncios)
                    </label>
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                      {formBio.length}/280
                    </span>
                  </div>
                  <textarea
                    id="prof-bio"
                    rows={2}
                    maxLength={280}
                    placeholder="Conte brevemente sobre sua frota, revenda, horário de atendimento ou formas de negociação..."
                    value={formBio}
                    onChange={(e) => setFormBio(e.target.value.slice(0, 280))}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Social Networks & Website */}
            <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-blue-500/20">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Globe className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
                <span>Redes Sociais &amp; Página da Empresa</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label
                    htmlFor="prof-instagram"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" /> Instagram
                  </label>
                  <input
                    id="prof-instagram"
                    type="text"
                    placeholder="@suaempresa ou link"
                    value={formInstagram}
                    onChange={(e) => setFormInstagram(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-facebook"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Facebook className="w-3.5 h-3.5 text-[#1877f2]" /> Facebook
                  </label>
                  <input
                    id="prof-facebook"
                    type="text"
                    placeholder="https://facebook.com/suaempresa"
                    value={formFacebook}
                    onChange={(e) => setFormFacebook(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-youtube"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Youtube className="w-3.5 h-3.5 text-red-600 dark:text-red-400" /> YouTube
                  </label>
                  <input
                    id="prof-youtube"
                    type="text"
                    placeholder="@seucanal ou youtube.com/..."
                    value={formYoutube}
                    onChange={(e) => setFormYoutube(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-tiktok"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Music2 className="w-3.5 h-3.5 text-slate-900 dark:text-cyan-300" /> TikTok
                  </label>
                  <input
                    id="prof-tiktok"
                    type="text"
                    placeholder="@suaconta ou tiktok.com/..."
                    value={formTiktok}
                    onChange={(e) => setFormTiktok(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-linkedin"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Linkedin className="w-3.5 h-3.5 text-[#0a66c2] dark:text-sky-400" /> LinkedIn
                  </label>
                  <input
                    id="prof-linkedin"
                    type="text"
                    placeholder="https://linkedin.com/in/voce"
                    value={formLinkedin}
                    onChange={(e) => setFormLinkedin(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="prof-empresa-url"
                    className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" /> Página da
                    Empresa / Site
                  </label>
                  <input
                    id="prof-empresa-url"
                    type="text"
                    placeholder="https://suaempresa.com.br"
                    value={formEmpresaUrl}
                    onChange={(e) => setFormEmpresaUrl(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {profileError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              {!defaultEditing && (
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={savingProfile}
                data-testid="panel-save-profile-btn"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingProfile ? 'Salvando...' : 'Salvar Perfil & Redes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {!editingProfile && profileError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/45 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-100 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{profileError}</span>
        </div>
      )}
    </section>
  );
};
