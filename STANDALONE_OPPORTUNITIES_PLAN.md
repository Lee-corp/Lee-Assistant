# Detailed Plan: Standalone Opportunity Support

## Current State Summary

- **Opportunities are imported from Salesforce** via `syncWithSF` endpoint
- **`source_id` column** (mapped to `salesforceOpportunityId`) is already nullable per migration `1768534540657-standalone_opportunity.ts`
- **User-opportunity relationship** is managed via `user_opportunities` join table
- **Frontend** has Salesforce-specific UI elements (View in Salesforce button, SF ID display)

---

## Backend Changes

### 1. Add Create/Update DTOs to Existing File

**File:** `lee-backend/src/dto/opportunity.dto.ts` (already exists with query DTOs)

Add to existing file:
```typescript
// CreateOpportunityDto - fields matching Salesforce structure
- name: string (required)
- description: string (optional)
- stage: string (required)
- clientName: string (optional)
- closeDate: Date (required)
- amount: number (optional)
- type: SalesForceOpportunityType (optional)
- probability: number (optional, 0-100)
- leadSource: string (optional)

// UpdateOpportunityDto - same fields, all optional
```

### 2. Update OpportunityService

**File:** `lee-backend/src/modules/opportunities/opportunity.service.ts`

Add new methods:

| Method | Purpose |
|--------|---------|
| `create(userId, dto)` | Create standalone opportunity with `source_id = null` |
| `update(userId, opportunityId, dto)` | Update opportunity (only if standalone OR user is owner) |
| `delete(userId, opportunityId)` | Soft delete standalone opportunity |
| `getById(userId, opportunityId)` | Get single opportunity details |

**Create Logic:**
1. Create opportunity with `salesforceOpportunityId = null`
2. Set `creationDate` to current date
3. Create `user_opportunity` record with `is_owner = true`
4. Auto-create conversation for the user-opportunity pair

**Update Logic:**
1. Check if opportunity is standalone (`source_id IS NULL`) OR user is owner
2. If Salesforce opportunity, restrict editable fields (or block entirely)
3. Apply updates

**Delete Logic:**
1. Only allow deletion of standalone opportunities (`source_id IS NULL`)
2. Set `is_deleted_from_source = true` in user_opportunities
3. Or hard delete if preferred for standalone

### 3. Update OpportunityController

**File:** `lee-backend/src/modules/opportunities/opportunity.controller.ts`

Add new endpoints:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/opportunities` | POST | Create standalone opportunity |
| `/opportunities/:id` | GET | Get single opportunity |
| `/opportunities/:id` | PUT/PATCH | Update opportunity |
| `/opportunities/:id` | DELETE | Delete standalone opportunity |

### 4. Source Type Indicator

Use `source_id` nullability to differentiate:
- `source_id = null` → Standalone
- `source_id = <value>` → Salesforce

### 5. Update getAllByUserId Query

Add filter option:
- `source?: 'salesforce' | 'standalone' | 'all'`

Modify query to filter by:
```sql
WHERE source_id IS NULL -- standalone
WHERE source_id IS NOT NULL -- salesforce
```

---

## Frontend Changes

### 1. Create Opportunity Form Component

**File:** `lee-extension/src/components/OpportunityForm.tsx` (new)

Fields (matching Salesforce structure):
- Name (text, required)
- Client Name (text)
- Stage (dropdown with predefined stages)
- Close Date (date picker, required)
- Amount (currency input)
- Type (dropdown: New Customer, Upsell, Renewal, etc.)
- Probability (slider 0-100%)
- Lead Source (text)
- Description (textarea)

### 2. Update OpportunityDetails Component

**File:** `lee-extension/src/routes/OpportunityDetails.tsx`

Changes:
- Conditionally show "View in Salesforce" button (only if `salesforceOpportunityId` exists)
- Conditionally show "Salesforce ID" field
- Add "Edit" button for standalone opportunities
- Add "Delete" button for standalone opportunities
- Show source badge: "Salesforce" or "Manual Entry"

### 3. Update Opportunities List

**File:** `lee-extension/src/routes/Opportunities.tsx`

Changes:
- Add "Create Opportunity" button
- Add source filter tab/dropdown (All, Salesforce, Manual)
- Add source indicator icon on opportunity cards
- Update sync button text: "Sync with Salesforce" (clarify it's SF-specific)

### 4. Add API Methods

**File:** `lee-extension/src/Shared/Api/opportunities.api.ts`

```typescript
createOpportunity(data: CreateOpportunityDto): Promise<Opportunity>
updateOpportunity(id: string, data: UpdateOpportunityDto): Promise<Opportunity>
deleteOpportunity(id: string): Promise<void>
getOpportunityById(id: string): Promise<Opportunity>
```

### 5. Update Types

**File:** `lee-extension/src/Shared/Types/all.types.ts`

```typescript
interface Opportunity {
  // ... existing fields
  isStandalone: boolean; // computed from salesforceOpportunityId === null
}
```

---

## Database Considerations

### Migration Already Done
The migration `1768534540657-standalone_opportunity.ts` already makes `source_id` nullable and updates the unique constraint. No additional migration needed.

---

## Business Logic Rules

| Rule | Implementation |
|------|----------------|
| Standalone opportunities have no `source_id` | `salesforceOpportunityId = null` on creation |
| Creator is automatically the owner | Set `is_owner = true` in user_opportunities |
| Only owners can edit/delete standalone | Check `is_owner` before update/delete |
| Salesforce opportunities are read-only | Block updates when `source_id IS NOT NULL` |
| Sync only affects Salesforce opportunities | Existing sync logic unchanged |
| Deletion is soft for Salesforce, hard for standalone | Different delete behaviors |

---

## Implementation Order

### Phase 1: Backend Foundation
1. Create `opportunity.dto.ts` with validation
2. Add `create`, `getById` methods to service
3. Add POST, GET `/opportunities/:id` endpoints
4. Test creation flow

### Phase 2: Backend CRUD Completion
5. Add `update`, `delete` methods to service
6. Add PUT, DELETE endpoints
7. Add source filter to `getAllByUserId`
8. Test full CRUD

### Phase 3: Frontend Creation
9. Create `OpportunityForm` component
10. Add create modal/page to Opportunities list
11. Connect to API
12. Test creation from UI

### Phase 4: Frontend Edit/Delete
13. Update OpportunityDetails with edit/delete
14. Add source indicators throughout UI
15. Conditional Salesforce elements
16. Test full flow

### Phase 5: Polish
17. Add validation messages
18. Add loading states
19. Add confirmation dialogs for delete
20. E2E testing

---

## Files to Create/Modify

| File | Action |
|------|--------|
| `lee-backend/src/dto/opportunity.dto.ts` | **Modify** (add Create/Update DTOs) |
| `lee-backend/src/modules/opportunities/opportunity.service.ts` | **Modify** |
| `lee-backend/src/modules/opportunities/opportunity.controller.ts` | **Modify** |
| `lee-backend/src/modules/opportunities/opportunity.module.ts` | **Modify** (if needed) |
| `lee-extension/src/components/OpportunityForm.tsx` | **Create** |
| `lee-extension/src/routes/OpportunityDetails.tsx` | **Modify** |
| `lee-extension/src/routes/Opportunities.tsx` | **Modify** |
| `lee-extension/src/Shared/Api/opportunities.api.ts` | **Modify** |
| `lee-extension/src/Shared/Types/all.types.ts` | **Modify** |
