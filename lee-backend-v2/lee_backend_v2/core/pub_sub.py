from contextlib import asynccontextmanager
import asyncio
from datetime import datetime
from typing import Dict, Set, TypeVar, Generic, Any, Type
from pydantic import BaseModel, Field


class BaseEvent(BaseModel):
    timestamp: datetime = Field(default_factory=datetime.now)


T = TypeVar('T', bound=BaseEvent)


class PubSub(Generic[T]):
    def __init__(self, model_class: Type[T]):
        # Maps a topic name to a set of subscriber queues
        self._subscribers: Dict[str, Set[asyncio.Queue[T]]] = {}

        self.model_class = model_class

    async def subscribe(self, topic: str) -> asyncio.Queue[T]:
        """Creates a new queue for a subscriber on a specific topic."""
        queue: asyncio.Queue[T] = asyncio.Queue()
        if topic not in self._subscribers:
            self._subscribers[topic] = set()
        self._subscribers[topic].add(queue)
        return queue

    async def unsubscribe(self, topic: str, queue: asyncio.Queue[T]):
        """Removes a subscriber's queue from a topic."""
        if topic in self._subscribers:
            self._subscribers[topic].discard(queue)
            if not self._subscribers[topic]:
                del self._subscribers[topic]

    async def publish(self, topic: str, message: T | Dict[str, Any]):
        """Broadcasts a message to all queues subscribed to a topic."""

        validated_message: T = self.model_class.model_validate(message)

        if topic in self._subscribers:
            for queue in self._subscribers[topic]:
                # Put the message in the queue without blocking
                await queue.put(validated_message)

    @asynccontextmanager
    async def listen(self, topic: str):
        """
        Maintains a continuous subscription for the duration of the context block.
        """
        queue = await self.subscribe(topic)
        try:
            # Yield the queue to allow continuous reading
            yield queue
        finally:
            # Cleans up the subscriber when the code exits the 'async with' block
            await self.unsubscribe(topic, queue)
