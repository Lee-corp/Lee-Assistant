import httpx
from typing import List, Dict, Any, Optional

from lee_backend_v2.services.modjo_config import modjo_config_service
from lee_shared.core.database import get_db_transaction_session
from lee_shared.models import User, Opportunity, UserOpportunity, Document, Conversation
from sqlalchemy import select


class ModjoSyncService:
    BASE_URL = "https://api.modjo.ai/v2"

    def __init__(self, org_id: str):
        self.org_id = org_id
        self.api_key = modjo_config_service.get_api_key(org_id)

    def _get_headers(self) -> Dict[str, str]:
        if not self.api_key:
            raise ValueError(f"No Modjo API key configured for org_id: {self.org_id}")
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json"
        }

    async def _request(self, method: str, path: str, **kwargs) -> httpx.Response:
        """Helper to send HTTP requests to Modjo API with built-in 429 rate-limiting retries."""
        import asyncio
        retries = 5
        backoff = 2.0
        async with httpx.AsyncClient(timeout=30) as client:
            for attempt in range(retries):
                response = await client.request(
                    method,
                    f"{self.BASE_URL}/{path.lstrip('/')}",
                    headers=self._get_headers(),
                    **kwargs
                )
                if response.status_code == 429:
                    try:
                        retry_after = int(response.headers.get("Retry-After", backoff))
                    except (ValueError, TypeError):
                        retry_after = backoff
                    print(f"Modjo API Rate Limited (429). Retrying in {retry_after}s...")
                    await asyncio.sleep(retry_after)
                    backoff *= 2
                    continue
                return response
            # Raise exception if final retry still fails
            response.raise_for_status()
            return response

    async def list_users(self, email: Optional[str] = None) -> List[Dict[str, Any]]:
        """List Modjo users, optionally filtering by email."""
        response = await self._request("GET", "users")
        response.raise_for_status()
        users = response.json().get("data", [])
        if email:
            users = [u for u in users if u.get("email") == email]
        return users

    async def list_accounts(self) -> List[Dict[str, Any]]:
        response = await self._request("GET", "accounts")
        response.raise_for_status()
        return response.json().get("data", [])

    async def list_deals(self, page: int = 1, size: int = 100) -> List[Dict[str, Any]]:
        response = await self._request("GET", "deals", params={"page": page, "size": size})
        response.raise_for_status()
        return response.json().get("data", [])

    async def get_call_summaries(self, call_id: int) -> List[Dict[str, Any]]:
        response = await self._request("GET", f"calls/{call_id}/summaries")
        response.raise_for_status()
        return response.json().get("data", [])

    async def get_call(self, call_id: int) -> Dict[str, Any]:
        response = await self._request("GET", f"calls/{call_id}")
        response.raise_for_status()
        return response.json()

    async def get_deal_summary(self, deal_id: int) -> Dict[str, Any] | None:
        response = await self._request("GET", f"deals/{deal_id}/summary")
        if response.status_code == 404:
            return None  # No calls summarized yet for this deal
        response.raise_for_status()
        return response.json()

    async def get_calls_for_deal(self, deal_id: int | str, max_pages: int = 50) -> List[Dict[str, Any]]:
        """Fetch calls for a specific deal.

        The Modjo API ignores the dealIds query param, so we paginate through
        all recent calls and filter client-side. We cap at max_pages to avoid
        hitting rate limits (each page = 100 calls, default cap = 5000 calls).
        """
        matched_calls = []
        deal_id_str = str(deal_id)
        page = 1
        size = 100
        while page <= max_pages:
            response = await self._request("GET", "calls", params={"page": page, "size": size})
            response.raise_for_status()
            data = response.json()
            calls = data.get("data", [])
            if not calls:
                break

            matched_calls.extend(c for c in calls if str(c.get("dealId")) == deal_id_str)

            pagination = data.get("pagination", {})
            total = pagination.get("total", 0)
            if page * size >= total:
                break
            page += 1
        return matched_calls


    BASE_URL_V2 = "https://api.modjo.ai/v2"

    async def get_recent_calls_with_deals(self, max_pages: int = 20) -> List[Dict[str, Any]]:
        all_calls = []
        page = 1
        per_page = 100
        async with httpx.AsyncClient() as client:
            while page <= max_pages:
                response = await client.get(
                    f"{self.BASE_URL_V2}/calls", 
                    params={"page": page, "size": per_page},
                    headers=self._get_headers()
                )
                response.raise_for_status()
                data = response.json()
                calls = data.get("data", [])
                
                deal_calls = [c for c in calls if c.get("dealId") is not None]
                all_calls.extend(deal_calls)
                
                if not calls or len(calls) < per_page:
                    break
                page += 1
                
        return all_calls

    # --- Sync Processes ---

    async def run_manual_batch_sync(self):
        """
        Iterate through accounts with emails existing in Lee DB using the admin API key.
        Store the Modjo account_ids for these users.
        Retrieve deal IDs and link them to Lee Opportunity records using the crmId.
        Fetch and sync calls only for *already started conversations*.
        """
        modjo_users = await self.list_users()
        
        # Paginate through the last 10,000 deals (100 pages of 100)
        import asyncio
        modjo_deals = []
        page = 1
        size = 100
        max_deals_to_sync = 10000
        while len(modjo_deals) < max_deals_to_sync:
            deals_batch = await self.list_deals(page=page, size=size)
            if not deals_batch:
                break
            modjo_deals.extend(deals_batch)
            if len(deals_batch) < size:
                break
            page += 1
            await asyncio.sleep(0.1)  # Respect Modjo rate limits



        async with get_db_transaction_session() as session:


            # 1. Match Modjo users with Lee DB users by email
            result = await session.execute(select(User).where(User.account.has())) # Assuming user email is somehow matched, or we match via username if username is email
            lee_users = result.scalars().all()
            
            # Since User model doesn't explicitly show 'email', let's assume `username` from `Account` acts as email
            # We'll need to join Account to get the email/username. Let's do it safely.
            from lee_shared.models import Account, UserOpportunity, Document
            user_accounts_result = await session.execute(select(User, Account).join(Account, User.id == Account.user_id))
            for user, account in user_accounts_result:
                email = account.username
                match = next((mu for mu in modjo_users if mu.get('email') == email), None)
                if match:
                    user.modjo_account_id = str(match['id'])

            # 2. Link Deals to Lee Opportunities using crmId
            opp_result = await session.execute(select(Opportunity).where(Opportunity.source_id.isnot(None)))
            lee_opportunities = opp_result.scalars().all()

            for opp in lee_opportunities:
                match = next((md for md in modjo_deals if md.get('crmId') == opp.source_id), None)
                if match:
                    opp.modjo_deal_id = str(match['id'])

            await session.flush()

            # 3. Fetch calls for already started conversations
            # (Fetching summaries just-in-time is preferred over batch syncing historical calls to avoid crashing)
            active_opps_result = await session.execute(
                select(Opportunity).join(UserOpportunity).where(
                    Opportunity.modjo_deal_id.isnot(None),
                    UserOpportunity.conversation_id.isnot(None)
                )
            )
            active_opps = active_opps_result.scalars().unique().all()
            
            recent_calls = await self.get_recent_calls_with_deals(max_pages=20)
            calls_by_deal = {}
            for call in recent_calls:
                did = str(call.get("dealId"))
                calls_by_deal.setdefault(did, []).append(call)
            
            for opp in active_opps:
                deal_id = opp.modjo_deal_id
                if not deal_id or deal_id not in calls_by_deal:
                    continue
                try:
                    calls = calls_by_deal[deal_id]
                    for call in calls:
                        call_id = call.get("id")
                        if not call_id:
                            continue
                        
                        summaries = await self.get_call_summaries(call_id)
                        summary_text = "\n\n".join([s.get("answer", "") for s in summaries if s.get("answer")])
                        
                        if summary_text:
                            existing_doc_result = await session.execute(
                                select(Document).where(
                                    Document.opportunity_id == opp.id,
                                    Document.title == f"Modjo Call Summary {call_id}"
                                )
                            )
                            if not existing_doc_result.scalar_one_or_none():
                                new_doc = Document(
                                    document_type="modjo_summary",
                                    title=f"Modjo Call Summary {call_id}",
                                    content=summary_text,
                                    opportunity_id=opp.id
                                )
                                session.add(new_doc)
                except Exception as e:
                    # Log error and continue to the next opportunity
                    print(f"Failed to fetch calls for deal {deal_id}: {e}")


    async def run_account_creation_sync(self, user_id: str, user_email: str):
        """Event-driven. When a new user is created in Lee."""
        modjo_users = await self.list_users(email=user_email)
        if modjo_users:
            modjo_user_id = str(modjo_users[0].get("id"))
            
            async with get_db_transaction_session() as session:
                result = await session.execute(select(User).where(User.id == user_id))
                user = result.scalar_one_or_none()
                if user:
                    user.modjo_account_id = modjo_user_id

            # (Deal linking usually happens when opportunities are ingested, not just user creation, 
            # but Modjo may fetch relevant deals for the user here)

    async def sync_single_opportunity_jit(self, opportunity_id: str, modjo_deal_id: str):
        """Fetch and save the Modjo deal summary for an opportunity.

        Uses GET /deals/{id}/summary which returns a pre-aggregated deal-level
        summary — one request, no pagination, no rate limit risk.
        Called when a user opens a new conversation. The caller guarantees that
        modjo_deal_id is already set on the opportunity.
        """
        import logging
        logger = logging.getLogger(__name__)

        try:
            logger.info(f"Starting Modjo JIT sync for opp {opportunity_id} (deal={modjo_deal_id})")

            summary_data = await self.get_deal_summary(int(modjo_deal_id))
            if not summary_data:
                logger.info(f"Modjo JIT sync: no summary available yet for deal {modjo_deal_id} (no calls summarized)")
                return

            bullets = summary_data.get("data", [])
            language = summary_data.get("language", "")

            if not bullets:
                logger.info(f"Modjo JIT sync: empty summary for deal {modjo_deal_id}")
                return

            summary_text = "\n".join(
                f"- {item['value']}" for item in bullets if item.get("value")
            )

            if not summary_text:
                return

            doc_title = f"Modjo Deal Summary {modjo_deal_id}"

            async with get_db_transaction_session() as session:
                existing = await session.execute(
                    select(Document).where(
                        Document.opportunity_id == opportunity_id,
                        Document.title == doc_title,
                    )
                )
                existing_doc = existing.scalar_one_or_none()

                if existing_doc:
                    # Update in place with the latest summary
                    existing_doc.content = summary_text
                    logger.info(f"Modjo JIT sync: updated existing deal summary for opp {opportunity_id}")
                else:
                    session.add(Document(
                        document_type="modjo_summary",
                        title=doc_title,
                        content=summary_text,
                        opportunity_id=opportunity_id,
                    ))
                    logger.info(f"Modjo JIT sync: saved new deal summary for opp {opportunity_id} (lang={language})")

        except Exception as e:
            logger.error(f"Failed JIT sync for opportunity {opportunity_id}: {e}", exc_info=True)


def get_modjo_sync_service(org_id: str | None) -> ModjoSyncService:
    return ModjoSyncService(org_id)
