import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import {
  createCompanySchema,
  createProductSchema,
  type CompanyDto,
  type CreateCompanyInput,
  type CreateProductInput,
  type ProductDto,
  type UpdateCompanyInput,
  type UserDto,
  updateCompanySchema,
  updateProductSchema,
} from '@avantcrm/contracts';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BaseService, type ExportEntity } from './base.service.js';

const exportEntitySchema = z.enum(['contacts', 'deals']);

@Controller()
@UseGuards(AuthGuard)
export class BaseController {
  constructor(private readonly base: BaseService) {}

  @Get('companies')
  async listCompanies(@CurrentUser() actor: UserDto): Promise<CompanyDto[]> {
    return this.base.listCompanies(actor);
  }

  @Post('companies')
  @UseGuards(OriginGuard)
  async createCompany(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createCompanySchema)) input: CreateCompanyInput,
  ): Promise<CompanyDto> {
    return this.base.createCompany(actor, input);
  }

  @Patch('companies/:id')
  @UseGuards(OriginGuard)
  async updateCompany(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCompanySchema)) input: UpdateCompanyInput,
  ): Promise<CompanyDto> {
    return this.base.updateCompany(actor, id, input);
  }

  @Get('products')
  listProducts(@CurrentUser() actor: UserDto): ProductDto[] {
    return this.base.listProducts(actor);
  }

  @Post('products')
  @UseGuards(OriginGuard)
  createProduct(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createProductSchema)) input: CreateProductInput,
  ): ProductDto {
    return this.base.createProduct(actor, input);
  }

  @Patch('products/:id')
  @UseGuards(OriginGuard)
  updateProduct(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateProductSchema)) input: z.infer<typeof updateProductSchema>,
  ): ProductDto {
    return this.base.updateProduct(actor, id, input);
  }

  @Get('export/csv')
  exportCsv(
    @CurrentUser() actor: UserDto,
    @Query('entity', new ZodValidationPipe(exportEntitySchema)) entity: ExportEntity,
    @Res({ passthrough: true }) response: Response,
  ): string {
    const result = this.base.exportCsv(actor, entity);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    return result.content;
  }
}
