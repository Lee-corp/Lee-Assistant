import { Controller, Get, Post, Body, Param, Patch, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReminderService } from './reminder.service';

interface AuthRequest {
  user: { userId: string };
}

@Controller('reminders')
export class ReminderController {
  constructor(private readonly reminderService: ReminderService) {}

  /** GET /reminders — returns all active (non-dismissed) reminders for the authenticated user */
  @UseGuards(JwtAuthGuard)
  @Get()
  async getReminders(@Request() req: AuthRequest) {
    return this.reminderService.getRemindersForUser(req.user.userId);
  }

  /** POST /reminders — creates a new reminder explicitly confirmed by the user */
  @UseGuards(JwtAuthGuard)
  @Post()
  async createReminder(
    @Request() req: AuthRequest,
    @Body() body: { opportunityId: string; title: string; description: string; date: string }
  ) {
    const { opportunityId, title, description, date } = body;
    return this.reminderService.createReminder(
      req.user.userId,
      opportunityId,
      title,
      description,
      date
    );
  }

  /** PATCH /reminders/:id/dismiss — marks a reminder as dismissed */
  @UseGuards(JwtAuthGuard)
  @Patch(':id/dismiss')
  async dismissReminder(@Param('id') id: string, @Request() req: AuthRequest) {
    await this.reminderService.dismissReminder(id, req.user.userId);
    return { success: true };
  }
}
