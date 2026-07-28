from typing import List, Callable, ParamSpec, Concatenate, Any, overload

from pydantic_ai import RunContext, FunctionToolset
from pydantic_ai.tools import AgentDepsT
from pydantic_ai.capabilities import AbstractCapability

from ..dependencies import AgentContext, AgentDeps
from lee_shared.services.prompting import get_active_prompt


BaseToolParams = ParamSpec('BaseToolParams', default=...)


class BaseCapability(AbstractCapability[AgentDepsT]):

    prompt_id: str | None
    toolset: FunctionToolset
    instruction_fns: List[Callable] = []

    def __init__(self, prompt_id: str | None = None):
        self.prompt_id = prompt_id
        self.toolset = FunctionToolset()
        for name in dir(self):
            method = getattr(self, name)
            if not callable(method):
                continue

            if getattr(method, '_is_tool', False):
                self.toolset.add_function(
                    method,
                    takes_ctx=True,
                    docstring_format="auto",
                    requires_approval=getattr(method, '_requires_approval', False)
                )
            elif getattr(method, '_is_instruction', False):
                self.instruction_fns.append(method)

    @staticmethod
    def is_used(deps: AgentDepsT) -> bool:
        raise NotImplementedError("Implement is_used() abstract method of BaseToolset.")

    async def _get_instructions_by_prompt_id(self, ctx: AgentContext) -> str:
        if not self.prompt_id:
            return ""
        prompt = await get_active_prompt(ctx.deps.session, self.prompt_id)
        return prompt.content

    def get_instructions(self):
        async def _get_instructions(ctx: RunContext[AgentDepsT]) -> str:
            if not self.is_used(ctx.deps):
                return ""

            prompt_instruction = await self._get_instructions_by_prompt_id(ctx)

            callable_instructions = [await instruction_fn(ctx) for instruction_fn in self.instruction_fns]

            return "\n".join([prompt_instruction, *callable_instructions])

        return _get_instructions

    def get_toolset(self):
        def _get_toolset(ctx: RunContext[AgentDepsT]) -> FunctionToolset:
            if not self.is_used(ctx.deps):
                return FunctionToolset()

            return self.toolset

        return _get_toolset

    @staticmethod
    def instructions(fn):
        """Marker decorator — just tags the method as instructions for later registration."""

        setattr(fn, '_is_instruction', True)
        return fn


    @staticmethod
    @overload
    def tool(func: Callable[Concatenate[AgentContext, BaseToolParams], Any], /) -> Callable[Concatenate[AgentContext, BaseToolParams], Any]: ...

    @staticmethod
    @overload
    def tool(*, requires_approval: bool = False) -> Callable[[Callable[Concatenate[AgentContext, BaseToolParams], Any]], Callable[Concatenate[AgentContext, BaseToolParams], Any]]: ...

    @staticmethod
    def tool(func: Callable[Concatenate[AgentContext, BaseToolParams], Any] | None = None, /, *, requires_approval: bool = False) -> Any:
        """Marker decorator — just tags the method for later registration."""
        def _apply(fn: Callable[Concatenate[AgentContext, BaseToolParams], Any]) -> Callable[Concatenate[AgentContext, BaseToolParams], Any]:
            setattr(fn, '_is_tool', True)
            setattr(fn, '_requires_approval', requires_approval)
            return fn

        if func is not None:
            return _apply(func)
        return _apply
