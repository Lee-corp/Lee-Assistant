import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reminder } from '../../entities/reminder.entity';

export interface ParsedReminder {
  action?: 'create' | 'update';
  title: string;
  description: string;
  date: string | null;
}

interface ReminderJson {
  action?: unknown;
  title: unknown;
  description: unknown;
  date: unknown;
}

interface ReminderWrapper {
  reminder: ReminderJson;
}

@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  constructor(
    @InjectRepository(Reminder)
    private reminderRepository: Repository<Reminder>,
  ) {}

  /**
   * Parses a JSON reminder block from an AI message string.
   * The block is expected inside a ```json ... ``` code fence.
   * Returns null if no valid reminder block is found.
   */
  parseReminderFromMessage(content: string): ParsedReminder | null {
    const match = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (!match) return null;

    try {
      const parsed: unknown = JSON.parse(match[1]);
      if (
        parsed !== null &&
        typeof parsed === 'object' &&
        'reminder' in parsed &&
        (parsed as ReminderWrapper).reminder !== null &&
        typeof (parsed as ReminderWrapper).reminder === 'object'
      ) {
        const reminderNode = (parsed as ReminderWrapper).reminder;
        const { action, title, description, date } = reminderNode;
        if (typeof title === 'string' && typeof description === 'string') {
          const parsedDate = typeof date === 'string' ? date : null;
          const parsedAction = typeof action === 'string' ? action : 'update';
          this.logger.log(`[ReminderService] Parsed reminder from AI message: action="${parsedAction}", title="${title}", date="${parsedDate ?? 'null'}"`);
          return { action: parsedAction as 'create' | 'update', title, description, date: parsedDate };
        }
      }
    } catch (e) {
      this.logger.warn(`[ReminderService] Failed to parse reminder JSON: ${String(e)}`);
    }
    return null;
  }

  /**
   * Parses the AI response for a reminder block and upserts it.
   * - If date is null, the existing reminder is dismissed/removed.
   * - If an active reminder already exists and action is 'update', it is updated.
   * - A new reminder is created if none exists or action is 'create'.
   */
  async parseAndUpsertReminderFromMessage(
    content: string,
    userId: string,
    opportunityId: string,
  ): Promise<Reminder | null> {
    const parsed = this.parseReminderFromMessage(content);
    if (!parsed) return null;

    if (parsed.action === 'create') {
      this.logger.log(`[ReminderService] Skipping auto-save for new reminder (frontend Confirm/Cancel flow): ${parsed.title}`);
      return null;
    }

    // If date is null → user asked to remove — dismiss existing reminder
    if (!parsed.date) {
      const existing = await this.getActiveReminderForOpportunity(userId, opportunityId);
      if (existing) {
        existing.isDismissed = true;
        await this.reminderRepository.save(existing);
        this.logger.log(`[ReminderService] Dismissed reminder '${existing.id}' for opportunity '${opportunityId}'`);
      }
      return null;
    }

    // Check for an existing active reminder for this opportunity
    const existing = await this.getActiveReminderForOpportunity(userId, opportunityId);

    if (existing) {
      // Update instead of creating a duplicate
      existing.title = parsed.title;
      existing.description = parsed.description;
      existing.reminderDate = parsed.date;
      const updated = await this.reminderRepository.save(existing);
      this.logger.log(`[ReminderService] Updated existing reminder '${updated.id}' for opportunity '${opportunityId}'`);
      return updated;
    }

    // Create a new reminder fallback if no existing active reminder is found on update 
    // (since true 'create' actions are intercepted above)
    const reminder = this.reminderRepository.create({
      userId,
      opportunityId,
      title: parsed.title,
      description: parsed.description,
      reminderDate: parsed.date,
      isDismissed: false,
    });
    const saved = await this.reminderRepository.save(reminder);
    this.logger.log(`[ReminderService] Created new reminder '${saved.id}' for opportunity '${opportunityId}'`);
    return saved;
  }

  /**
   * Manually creates a new reminder directly from the client (e.g., after Confirm button).
   */
  async createReminder(
    userId: string,
    opportunityId: string,
    title: string,
    description: string,
    reminderDate: string,
  ): Promise<Reminder> {
    const reminder = this.reminderRepository.create({
      userId,
      opportunityId,
      title,
      description,
      reminderDate,
      isDismissed: false,
    });
    const saved = await this.reminderRepository.save(reminder);
    this.logger.log(`\n    [ReminderService] Manually confirmed new reminder '${saved.id}' for opportunity '${opportunityId}'\n  `);
    return saved;
  }

  /**
   * Returns the single active (non-dismissed) reminder for a user + opportunity pair, or null.
   */
  async getActiveReminderForOpportunity(userId: string, opportunityId: string): Promise<Reminder | null> {
    return this.reminderRepository.findOne({
      where: { userId, opportunityId, isDismissed: false },
    });
  }

  /**
   * Returns all active (non-dismissed) reminders for a user.
   */
  async getRemindersForUser(userId: string): Promise<Reminder[]> {
    return this.reminderRepository.find({
      where: { userId, isDismissed: false },
      order: { reminderDate: 'ASC' },
      relations: ['opportunity'],
    });
  }

  /**
   * Marks a reminder as dismissed. Verifies ownership.
   */
  async dismissReminder(reminderId: string, userId: string): Promise<void> {
    const reminder = await this.reminderRepository.findOne({ where: { id: reminderId } });
    if (!reminder) throw new NotFoundException('Reminder not found');
    if (reminder.userId !== userId) throw new ForbiddenException('Not your reminder');
    reminder.isDismissed = true;
    await this.reminderRepository.save(reminder);
    this.logger.log(`[ReminderService] Dismissed reminder '${reminderId}' by user '${userId}'`);
  }
}
