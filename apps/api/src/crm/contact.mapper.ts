import type { ContactDto } from '@avantcrm/contracts';
import type { companies, contacts } from '../database/schema.js';

type ContactRow = typeof contacts.$inferSelect;
type CompanyRow = typeof companies.$inferSelect;

export interface ContactTouchInfo {
  at: string;
  channel: string;
  summary: string;
}

export interface ContactFollowUpInfo {
  date: string;
  title: string;
}

export function toContactDto(
  contact: ContactRow,
  company: CompanyRow | null,
  ownerName: string | null = null,
  lastTouch: ContactTouchInfo | null = null,
  nextFollowUp: ContactFollowUpInfo | null = null,
): ContactDto {
  return {
    id: contact.id,
    name: contact.name,
    roleTitle: contact.roleTitle,
    email: contact.email,
    phone: contact.phone,
    type: contact.type,
    origin: contact.origin?.trim() ? contact.origin : 'Direto',
    ...(contact.origin === 'Teste' ? { isTest: true } : {}),
    ownerId: contact.ownerId,
    ownerName: ownerName?.trim() ? ownerName.trim() : null,
    documentType: contact.documentType,
    cnpj: contact.cnpj,
    cpf: contact.cpf,
    companyPjId: contact.companyPjId,
    lastTouch,
    nextFollowUp,
    company: company ? {
      id: company.id,
      razao: company.razao,
      documentType: company.documentType,
      cnpj: company.cnpj,
      cpf: company.cpf,
      segment: company.segment,
    } : null,
  };
}
