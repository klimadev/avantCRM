import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  createInviteSchema,
  createRoleSchema,
  createTeamSchema,
  updateMemberSchema,
  updateRoleSchema,
  type CreateInviteInput,
  type CreateRoleInput,
  type CreateTeamInput,
  type EquipeOverviewDto,
  type InviteDto,
  type MemberDto,
  type RoleDto,
  type TeamDto,
  type UpdateMemberInput,
  type UpdateRoleInput,
  type UserDto,
} from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EquipeService } from './equipe.service.js';

@Controller('equipe')
@UseGuards(AuthGuard)
export class EquipeController {
  constructor(private readonly equipe: EquipeService) {}

  @Get()
  overview(@CurrentUser() actor: UserDto): EquipeOverviewDto {
    return this.equipe.overview(actor);
  }

  @Post('teams')
  @UseGuards(OriginGuard)
  createTeam(@CurrentUser() actor: UserDto, @Body(new ZodValidationPipe(createTeamSchema)) input: CreateTeamInput): TeamDto {
    return this.equipe.createTeam(actor, input);
  }

  @Patch('members/:id')
  @UseGuards(OriginGuard)
  updateMember(@CurrentUser() actor: UserDto, @Param('id') id: string, @Body(new ZodValidationPipe(updateMemberSchema)) input: UpdateMemberInput): MemberDto {
    return this.equipe.updateMember(actor, id, input);
  }

  @Get('roles')
  roles(@CurrentUser() actor: UserDto): RoleDto[] {
    return this.equipe.roles(actor);
  }

  @Post('roles')
  @UseGuards(OriginGuard)
  createRole(@CurrentUser() actor: UserDto, @Body(new ZodValidationPipe(createRoleSchema)) input: CreateRoleInput): RoleDto {
    return this.equipe.createRole(actor, input);
  }

  @Patch('roles/:id')
  @UseGuards(OriginGuard)
  updateRole(@CurrentUser() actor: UserDto, @Param('id') id: string, @Body(new ZodValidationPipe(updateRoleSchema)) input: UpdateRoleInput): RoleDto {
    return this.equipe.updateRole(actor, id, input);
  }

  @Post('invites')
  @UseGuards(OriginGuard)
  createInvite(@CurrentUser() actor: UserDto, @Body(new ZodValidationPipe(createInviteSchema)) input: CreateInviteInput): InviteDto {
    return this.equipe.createInvite(actor, input);
  }

  @Get('invites')
  invites(@CurrentUser() actor: UserDto): InviteDto[] {
    return this.equipe.listInvites(actor);
  }

  @Delete('invites/:id')
  @HttpCode(204)
  @UseGuards(OriginGuard)
  deleteInvite(@CurrentUser() actor: UserDto, @Param('id') id: string): void {
    this.equipe.deleteInvite(actor, id);
  }
}
