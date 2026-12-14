import type { ChatMessage, PlatformNotificationItem, TruckItem, UserProfile } from '../types';
import type { PriceDropAlert } from './priceAlerts';
import { formatBRL } from './massBroadcast';
import { getMissingTruckSpecs } from './truckEdit';
import { buildTruckListingPath } from './smartShare';

export type UserNotificationCategory = 'mensagem' | 'preco' | 'anuncio' | 'oportunidade' | 'admin';

export interface UserNotificationItem {
  id: string;
  category: UserNotificationCategory;
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  actionLabel: string;
  actionRoute: string;
  priceAlertId?: string;
  serverNotificationId?: string;
}

export interface BuildUserNotificationsInput {
  currentUser: UserProfile | null;
  chatMessages: ChatMessage[];
  priceAlerts: PriceDropAlert[];
  trucks: TruckItem[];
  users?: UserProfile[];
  serverNotifications?: PlatformNotificationItem[];
  locallyReadIds?: ReadonlySet<string>;
}

export function buildUserNotifications({
  currentUser,
  chatMessages,
  priceAlerts,
  trucks,
  users = [],
  serverNotifications = [],
  locallyReadIds = new Set<string>(),
}: BuildUserNotificationsInput): UserNotificationItem[] {
  if (!currentUser) return [];

  const items: UserNotificationItem[] = [];
  const truckById = new Map(trucks.map((t) => [t.id, t]));
  const userById = new Map(users.map((u) => [u.id, u]));

  // 0. Server-persisted notifications (similar model matches, repasse alerts, admin workflow, owner correction alerts)
  for (const sn of serverNotifications) {
    const id = `srv:${sn.id}`;
    const category: UserNotificationCategory =
      sn.type === 'novo_anuncio_admin'
        ? 'admin'
        : sn.type === 'modelo_parecido' || sn.type === 'repasse_oportunidade'
          ? 'oportunidade'
          : 'anuncio';
    items.push({
      id,
      category,
      title: sn.title,
      description: sn.message,
      createdAt: sn.created_at,
      read: sn.read || locallyReadIds.has(id),
      actionLabel: sn.action_label || 'Abrir',
      actionRoute: sn.action_route || '/painel?aba=notificacoes',
      serverNotificationId: sn.id,
    });
  }

  // 1. Incoming chat messages
  for (const msg of chatMessages) {
    if (msg.receiver_id !== currentUser.id) continue;
    const sender = userById.get(msg.sender_id);
    const truck = truckById.get(msg.truck_id);
    const id = `msg:${msg.id}`;
    items.push({
      id,
      category: 'mensagem',
      title: sender ? `Nova mensagem de ${sender.nome}` : 'Nova mensagem no chat',
      description: truck
        ? `${truck.titulo}: "${msg.mensagem.slice(0, 110)}${msg.mensagem.length > 110 ? '…' : ''}"`
        : msg.mensagem.slice(0, 120),
      createdAt: msg.created_at,
      read: msg.lida || locallyReadIds.has(id),
      actionLabel: 'Abrir Chat',
      actionRoute: '/painel/mensagens',
    });
  }

  // 2. Price drop alerts on watched vehicles
  for (const alert of priceAlerts) {
    const id = `price:${alert.id}`;
    items.push({
      id,
      category: 'preco',
      title: `Queda de preço: ${alert.titulo}`,
      description: `De ${formatBRL(alert.previous_preco)} por ${formatBRL(alert.new_preco)} (-${alert.drop_percent}%).`,
      createdAt: alert.created_at,
      read: alert.read || locallyReadIds.has(id),
      actionLabel: 'Ver Anúncio',
      actionRoute: `/caminhoes/${alert.truck_id}`,
      priceAlertId: alert.id,
    });
  }

  // 3. Status updates & missing specifications notifications on own listings (for vendedor / revenda / admin)
  const ownTrucks = trucks.filter((t) => t.user_id === currentUser.id);
  for (const truck of ownTrucks) {
    const missingSpecs = getMissingTruckSpecs(truck);
    const missingKeySig = missingSpecs.map((m) => m.key).join(',');
    const id =
      !truck.vendido &&
      truck.status_publicacao !== 'pendente' &&
      truck.status_publicacao !== 'reprovado' &&
      missingSpecs.length > 0
        ? `listing-missing:${truck.id}:${missingKeySig}`
        : `listing:${truck.id}:${truck.status_publicacao}:${truck.vendido ? 'v' : truck.reservado ? 'r' : 'a'}`;

    let title = `Anúncio publicado: ${truck.titulo}`;
    let description = `Seu anúncio está visível no catálogo por ${formatBRL(truck.preco)}.`;
    let actionLabel = 'Ver Anúncio';
    let isDefaultRead = true;

    if (truck.status_publicacao === 'pendente') {
      title = `Anúncio em moderação: ${truck.titulo}`;
      description = 'Aguardando conferência da equipe para publicação pública.';
      isDefaultRead = false;
    } else if (truck.status_publicacao === 'reprovado') {
      title = `Ajuste necessário no anúncio: ${truck.titulo}`;
      description =
        truck.motivo_reprovacao ||
        'Revise fotos ou informações no painel para reenviar à moderação.';
      actionLabel = 'Corrigir e Reenviar';
      isDefaultRead = false;
    } else if (truck.vendido) {
      title = `Veículo marcado como vendido: ${truck.titulo}`;
      description = 'Este anúncio foi encerrado no seu estoque.';
    } else if (missingSpecs.length > 0) {
      title = `Complete seu anúncio: ${truck.titulo}`;
      description = `Informações em branco (${missingSpecs.map((s) => s.label).join(', ')}). Clique em Editar para adicionar.`;
      actionLabel = 'Completar no Editar';
      isDefaultRead = false;
    } else if (truck.reservado) {
      title = `Veículo reservado: ${truck.titulo}`;
      description = 'Anúncio marcado como reservado para negociação em andamento.';
    }

    items.push({
      id,
      category: 'anuncio',
      title,
      description,
      createdAt: truck.created_at,
      read: isDefaultRead || locallyReadIds.has(id),
      actionLabel,
      actionRoute:
        truck.status_publicacao === 'reprovado'
          ? '/painel/anuncios'
          : truck.titulo
            ? buildTruckListingPath(truck)
            : `/caminhoes/${truck.id}`,
    });
  }

  return items.sort((a, b) => {
    if (a.read !== b.read) return a.read ? 1 : -1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function countUnreadUserNotifications(items: UserNotificationItem[]): number {
  return items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
}
