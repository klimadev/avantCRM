import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createTaskSchema,
  taskSubtaskSchema,
  taskTimerSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type TaskAssigneeDto,
  type TaskDto,
  type UpdateTaskInput,
  type UserDto,
} from '@avantcrm/contracts';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { TasksService } from './tasks.service.js';

const addSubtaskSchema = z.object({ text: z.string().trim().min(1).max(200) });

@Controller('tasks')
@UseGuards(AuthGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  list(@CurrentUser() actor: UserDto, @Query('date') date?: string, @Query('month') month?: string): TaskDto[] {
    return this.tasks.list(actor, date, month);
  }

  @Get('assignees')
  assignees(@CurrentUser() actor: UserDto): TaskAssigneeDto[] {
    return this.tasks.assignees(actor);
  }

  @Get(':id')
  get(@CurrentUser() actor: UserDto, @Param('id') id: string): TaskDto {
    return this.tasks.get(actor, id);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createTaskSchema)) input: CreateTaskInput,
  ): TaskDto {
    return this.tasks.create(actor, input);
  }

  @Patch(':id')
  @UseGuards(OriginGuard)
  update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateTaskSchema)) input: UpdateTaskInput,
  ): TaskDto {
    return this.tasks.update(actor, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(OriginGuard)
  remove(@CurrentUser() actor: UserDto, @Param('id') id: string): void {
    this.tasks.remove(actor, id);
  }

  @Patch(':id/timer')
  @UseGuards(OriginGuard)
  timer(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(taskTimerSchema)) input: z.infer<typeof taskTimerSchema>,
  ): TaskDto {
    return this.tasks.timer(actor, id, input.running);
  }

  @Patch(':id/subtasks/:subtaskId')
  @UseGuards(OriginGuard)
  updateSubtask(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Param('subtaskId') subtaskId: string,
    @Body(new ZodValidationPipe(taskSubtaskSchema)) input: { text?: string | undefined; done?: boolean | undefined },
  ): TaskDto {
    return this.tasks.updateSubtask(actor, id, subtaskId, input);
  }

  @Post(':id/subtasks')
  @UseGuards(OriginGuard)
  addSubtask(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addSubtaskSchema)) input: z.infer<typeof addSubtaskSchema>,
  ): TaskDto {
    return this.tasks.addSubtask(actor, id, input.text);
  }
}
