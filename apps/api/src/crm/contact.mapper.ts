import type { ContactDto } from '@avantcrm/contracts';
import type { companies, contacts } from '../database/schema.js';

type ContactRow = typeof contacts.$inferSelect;
type CompanyRow = typeof companies.$inferSelect;

export function toContactDto(contact: ContactRow, company: CompanyRow | null, ownerName: string | null = null): ContactDto {
  return {
    id: contact.id,
    name: contact.name,
    roleTitle: contact.roleTitle,
    email: contact.email,
    phone: contact.phone,
    type: contact.type,
    ownerId: contact.ownerId,
    ownerName: ownerName?.trim() ? ownerName.trim() : null,
    documentType: contact.documentType,
    cnpj: contact.cnpj,
    cpf: contact.cpf,
    companyPjId: contact.companyPjId,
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
