import { TruckItem, PartnerStore, AuditLog } from '../types';

export interface PlatformMetrics {
  totalListings: number;
  publishedCount: number;
  pendingCount: number;
  rejectedCount: number;
  soldCount: number;
  verifiedCount: number;
  featuredCount: number;
  totalViews: number;
  totalWhatsappClicks: number;
  whatsappConversionRate: number;
  inventoryValue: number;
  activePartnersCount: number;
}

export function computePlatformMetrics(
  trucks: TruckItem[],
  partners: PartnerStore[]
): PlatformMetrics {
  const totalListings = trucks.length;
  const publishedCount = trucks.filter(t => t.status_publicacao === 'aprovado' && !t.vendido).length;
  const pendingCount = trucks.filter(t => t.status_publicacao === 'pendente').length;
  const rejectedCount = trucks.filter(t => t.status_publicacao === 'reprovado').length;
  const soldCount = trucks.filter(t => t.vendido).length;
  const verifiedCount = trucks.filter(t => t.verificado).length;
  const featuredCount = trucks.filter(t => t.destaque).length;

  const totalViews = trucks.reduce((sum, t) => sum + (t.views || 0), 0);
  const totalWhatsappClicks = trucks.reduce((sum, t) => sum + (t.cliques_whatsapp || 0), 0);
  const whatsappConversionRate =
    totalViews > 0 ? Number(((totalWhatsappClicks / totalViews) * 100).toFixed(2)) : 0;

  const inventoryValue = trucks
    .filter(t => t.status_publicacao === 'aprovado' && !t.vendido)
    .reduce((sum, t) => sum + (t.preco || 0), 0);

  const activePartnersCount = partners.filter(p => p.ativo).length;

  return {
    totalListings,
    publishedCount,
    pendingCount,
    rejectedCount,
    soldCount,
    verifiedCount,
    featuredCount,
    totalViews,
    totalWhatsappClicks,
    whatsappConversionRate,
    inventoryValue,
    activePartnersCount,
  };
}

export function getTopPerformingTrucks(trucks: TruckItem[], limit = 5): TruckItem[] {
  return [...trucks]
    .sort((a, b) => (b.views + b.cliques_whatsapp * 10) - (a.views + a.cliques_whatsapp * 10))
    .slice(0, limit);
}

export function createAuditEntry(userId: string, acao: string, detalhes: string): AuditLog {
  return {
    id: 'log-' + Math.random().toString(36).substring(2, 9),
    user_id: userId,
    acao,
    detalhes,
    ip: '127.0.0.1',
    created_at: new Date().toISOString(),
  };
}
