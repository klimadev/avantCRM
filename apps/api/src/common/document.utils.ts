import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AppDatabase } from '../database/database.js';
import { companies, contacts } from '../database/schema.js';
import { eq } from 'drizzle-orm';
import type { DocumentType } from '@avantcrm/contracts';
export function formatDocument(type: DocumentType, value: string): string {
  const digits = value.replace(/\D/g, '');
  if (type === 'CNPJ' && digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  if (type === 'CPF' && digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  return value;
}

export function normalizeDocument(value: string): { type: DocumentType; digits: string } {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 14) return { type: 'CNPJ', digits };
  if (digits.length === 11) return { type: 'CPF', digits };
  throw new BadRequestException({ statusCode: 400, message: 'Documento deve ter 11 (CPF) ou 14 (CNPJ) dígitos' });
}

export function hasValidCpfCheckDigits(cpf: string): boolean {
  if (!cpf || cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]!, 10) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]!, 10) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d1 === parseInt(cpf[9]!, 10) && d2 === parseInt(cpf[10]!, 10);
}

export function assertUniqueDocument(
  db: Pick<AppDatabase, 'select'>,
  tenantId: string,
  type: DocumentType,
  digits: string,
  excludeId?: string,
): void {
  const rows = db
    .select({ id: companies.id, documentType: companies.documentType, cnpj: companies.cnpj, cpf: companies.cpf })
    .from(companies)
    .where(eq(companies.tenantId, tenantId))
    .all();

  const conflict = rows.some((row) => {
    if (row.id === excludeId) return false;
    if (row.documentType !== type) return false;
    if (type === 'CNPJ') return row.cnpj?.replace(/\D/g, '') === digits;
    return row.cpf?.replace(/\D/g, '') === digits;
  });

  if (conflict) {
    throw new ConflictException({
      statusCode: 409,
      message: `${type} já cadastrado neste tenant`,
      code: `${type}_CONFLICT`,
    });
  }
}

export function assertUniqueContactDocument(
  db: Pick<AppDatabase, 'select'>,
  tenantId: string,
  type: DocumentType,
  digits: string,
  excludeContactId?: string,
): void {
  const rows = db
    .select({ id: contacts.id, documentType: contacts.documentType, cnpj: contacts.cnpj, cpf: contacts.cpf })
    .from(contacts)
    .where(eq(contacts.tenantId, tenantId))
    .all();

  const conflict = rows.some((row) => {
    if (excludeContactId && row.id === excludeContactId) return false;
    if (row.documentType !== type) return false;
    if (type === 'CNPJ') return row.cnpj?.replace(/\D/g, '') === digits;
    return row.cpf?.replace(/\D/g, '') === digits;
  });

  if (conflict) {
    throw new ConflictException({
      statusCode: 409,
      message: `Já existe um contato com este ${type === 'CNPJ' ? 'CNPJ' : 'CPF'} neste tenant`,
      code: `${type}_CONFLICT`,
    });
  }
}

export function getDocumentValue(company: { documentType: DocumentType | null; cnpj: string | null; cpf: string | null }): string | null {
  if (company.documentType === 'CNPJ') return company.cnpj;
  if (company.documentType === 'CPF') return company.cpf;
  return null;
}

export function getDocumentType(company: { documentType: DocumentType | null; cnpj: string | null; cpf: string | null }): DocumentType | null {
  return company.documentType;
}