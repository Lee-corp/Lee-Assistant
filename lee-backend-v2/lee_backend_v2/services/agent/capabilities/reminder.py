from datetime import datetime
from pydantic import BaseModel
from sqlalchemy import select
from pydantic_ai import FunctionToolset

from .base import BaseCapability
from ..dependencies import AgentContext, AgentDeps
from lee_shared.models import UserOpportunity

from lee_backend_v2.services.reminder import (
    create_reminder,
    get_reminders_for_opportunity,
    get_reminders_after_last_message,
    dismiss_reminder,
    update_reminder,
)


class ReminderInput(BaseModel):
    """Input for creating a reminder on an opportunity."""
    title: str
    description: str
    reminder_date: str  # ISO date string, must be in the future

class UpdateReminderInput(BaseModel):
    """Input for updating an existing reminder."""
    reminder_id: str
    title: str
    description: str
    reminder_date: str  # ISO date string, must be in the future


class ReminderCapability(BaseCapability):
    @staticmethod
    def is_used(deps: AgentDeps) -> bool:
        return deps.opportunity_id is not None

    def get_toolset(self):
        def _get_toolset(ctx: AgentContext) -> FunctionToolset:
            if not self.is_used(ctx.deps):
                return FunctionToolset()
            if not ctx.deps.todo_mode:
                return FunctionToolset()
            return self.toolset
        return _get_toolset

    @BaseCapability.instructions
    async def get_reminder_context(self, ctx: AgentContext) -> str:
        opportunity_id = ctx.deps.opportunity_id
        if opportunity_id is None:
            return ""

        reminders = await get_reminders_for_opportunity(
            ctx.deps.session, ctx.deps.user_id, opportunity_id
        )

        time_context = (
            "When setting/updating a todo, ALWAYS set the date strictly in the future "
            "relative to the current time."
        )

        # Check for reminders completed since the last message
        recent_context = ""
        recent_reminders = await get_reminders_after_last_message(
            ctx.deps.session, ctx.deps.user_id, opportunity_id
        )
        if recent_reminders:
            lines = []
            for r in recent_reminders:
                status = "completed" if r.is_dismissed else "active"
                desc = f" - Description: \"{r.description}\"" if r.description else ""
                lines.append(
                    f"  - Title: \"{r.title}\" - Description: {desc}\n"
                    f"    Status: {status}, "
                    f"Set for: {r.reminder_date.isoformat()}, "
                    f"Last updated: {r.updated_at.isoformat()}"
                )
            recent_context = (
                "\nThe following todos were completed since your last message, include them in the conversation when applicable:\n"
                + "\n".join(lines)
            )

        mode_label = "TODO MODE" if ctx.deps.todo_mode else "DISCUSS MODE"
        mode_instruction = (
            "You are in TODO MODE. You can create, update, and dismiss todos when the user asks."
            if ctx.deps.todo_mode else
            "You are in DISCUSS MODE. You can only view existing todos. "
            "Tell the user to switch to Todo mode if they want to create or manage todos."
        )

        if reminders:
            reminder_lines = []
            for r in reminders:
                reminder_lines.append(
                    f"  - ID: {r.id}, Title: \"{r.title}\", "
                    f"Description: \"{r.description}\", "
                    f"Date: {r.reminder_date.isoformat()}"
                )
            active_context = "\n".join(reminder_lines)
            return f"""
[{mode_label}] {mode_instruction}

There are active todos set for this opportunity:
{active_context}

You can update or dismiss existing todos if the user asks. Note that you have the precise IDs mapped right here!
Do NOT ask the user for the Todo ID if it is provided in the list above. You can silently extract the ID for the matching todo by yourself.
Do NOT suggest a new todo for the same upcoming follow-up action unless the user wants to reschedule.
You can create new todos for different purposes.
{recent_context}"""
        else:
            return f"""
[{mode_label}] {mode_instruction}

{time_context}

This opportunity does not have any non-completed todos yet.
When you feel it's the right time (e.g. after discussing next steps, follow-ups, or deadlines),
you can proactively suggest creating a todo using the create_todo tool.
The user will always be asked to approve before the todo is created.

{recent_context}"""

    @BaseCapability.tool(requires_approval=True)
    async def create_todo(self, ctx: AgentContext, reminder: ReminderInput) -> str:
        """
        Create a todo for the current opportunity. Use this when the user asks to
        set a todo, or when you identify a follow-up action that should be tracked.
        The reminder_date must be an ISO date string strictly in the future.
        """
        opportunity_id = ctx.deps.opportunity_id
        if not opportunity_id:
            return "Cannot create todo: no opportunity context."

        try:
            result = await create_reminder(
                ctx.deps.session,
                user_id=ctx.deps.user_id,
                opportunity_id=opportunity_id,
                title=reminder.title,
                description=reminder.description,
                reminder_date=reminder.reminder_date,
            )
            return f"Todo '{result.title}' created successfully for {result.reminder_date.isoformat()}."
        except Exception:
            return "Failed to create todo"

    @BaseCapability.tool
    async def dismiss_todo(self, ctx: AgentContext, reminder_id: str) -> str:
        """
        Dismiss (complete/remove) an active todo by its ID.
        Use this when the user says they've completed a task or no longer need a todo.
        """
        try:
            await dismiss_reminder(
                ctx.deps.session,
                reminder_id=reminder_id,
                user_id=ctx.deps.user_id,
            )
            return "Todo has been dismissed."
        except ValueError:
            return "Todo not found."
        except PermissionError:
            return "You don't have permission to dismiss this todo."

    @BaseCapability.tool(requires_approval=True)
    async def update_todo(self, ctx: AgentContext, reminder: UpdateReminderInput) -> str:
        """
        Update an existing todo without creating a new duplicate. Use this when the user asks to push a date or alter the details of an existing todo.
        """
        try:
            result = await update_reminder(
                ctx.deps.session,
                user_id=ctx.deps.user_id,
                reminder_id=reminder.reminder_id,
                title=reminder.title,
                description=reminder.description,
                reminder_date=reminder.reminder_date,
            )
            return f"Todo '{result.title}' updated successfully for {result.reminder_date.isoformat()}."
        except ValueError:
            return "Todo not found or invalid"
        except PermissionError:
            return "You don't have permission to update this todo."
        except Exception:
            return "Failed to update todo"
