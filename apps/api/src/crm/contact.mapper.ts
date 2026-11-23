import type { ContactDto } from '@avantcrm/contracts';
import type { companies, contacts } from '../database/schema.js';

type ContactRow = typeof contacts.$inferSelect;
type CompanyRow = typeof companies.$inferSelect;

export function toContactDto(contact: ContactRow, company: CompanyRow): ContactDto {
  return {
    id: contact.id,
    name: contact.name,
    roleTitle: contact.roleTitle,
    email: contact.email,
    phone: contact.phone,
    type: contact.type,
    ownerId: contact.ownerId,
    companyPjId: contact.companyPjId,
    company: {
      id: company.id,
      razao: company.razao,
      cnpj: company.cnpj,
      segment: company.segment,
    },
  };
}
